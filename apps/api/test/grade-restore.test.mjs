import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, gradeTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { withContext } from './db-checks.mjs';

function actor({ user }) {
  const { workspaceId, memberId, role } = user.active;
  return { user: user.id, workspace: workspaceId, member: memberId, role };
}

async function checkScope(app, audit, counts, author, foreign) {
  for (const table of gradeTables) {
    const read = db => db.query('SELECT FROM ' + table);
    assert.equal((await read(app)).rowCount, 0);
    assert.equal((await withContext(app, foreign, read)).rowCount, 0);
    assert.equal((await withContext(app, author, read)).rowCount, counts[table]);
    await assert.rejects(read(audit), { code: '42501' });
    for (const statement of ['DELETE FROM ' + table, 'UPDATE ' + table + ' SET created_at=now()']) {
      await assert.rejects(withContext(app, author, db => db.query(statement)), { code: '42501' });
    }
    const { rows: [acl] } = await app.query(`
      SELECT row_security_active($1::regclass) AS scoped, has_table_privilege($1,'INSERT') AS append,
        has_any_column_privilege($1,'UPDATE') AS mutable, has_table_privilege($1,'TRUNCATE') AS truncate
    `, ['public.' + table]);
    assert.deepEqual(acl, { scoped: true, append: true, mutable: false, truncate: false });
  }
}

test('P08 restores reviews, immutable grade history, preferences and export receipts together', async t =>
  withAcademicDatabase(async ({ db, make, passwords, origin }) => {
    const [teacher, student, foreign] = await Promise.all(
      ['teacher01', 'student01', 'student05'].map(name => signIn(make, passwords, name)));
    const { memberId } = student.user.active;
    const { groups } = await teacher.grade('ledger');
    const groupId = groups.find(g => g.name === '电气 2401').id;
    const group = { groupId };
    const preference = await student.grade('preference', { studyMinutes: 45, revision: 0 });
    const assistant = await teacher.grade('preference', { assist: true, revision: 0 });
    const questionId = randomUUID();
    const { versionId } = await teacher.paper('save', {
      source: 'manual', title: '恢复演练', minutes: 0, revision: 0, extension: false,
      questions: [{ id: questionId, kind: 'text', prompt: '说明电流的参考方向。', points: 100,
        options: [], parts: [], answer: '约定的电流正方向。', rubric: '说明正负号含义', knowledge: '参考方向' }],
    });
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const plan = { versionId, targets: [{ groupId, dueAt: until }] };
    const preview = await teacher.paper('preview', plan);
    await teacher.paper('publish', { ...plan, token: preview.token });
    const { recipientId } = (await student.paper('tasks', group)).items[0];
    const own = { recipientId };
    await student.paper('start', own);
    const bytes = readFileSync(new URL('../../../public/student-assets/avatar-lin.png', import.meta.url));
    const slot = { questionId, part: 0, extension: false };
    const data = new FormData();
    data.append('meta', JSON.stringify({ ...own, ...slot }));
    data.append('file', new Blob([bytes], { type: 'image/png' }), '方向.png');
    const { fileId } = await student.paper('image', data);
    const submit = async (attempt, body, fileIds) => {
      const entries = [{ ...slot, revision: attempt, fileIds, body }];
      const { drafts } = await student.paper('draft', { ...own, attempt, entries });
      return (await student.paper('submit', { ...own, attempt, entries: drafts, allowMissing: false })).receipt;
    };
    const first = await submit(0, '参考方向与实际方向相同。', [fileId]);
    await teacher.grade('review', { ...own, submissionId: first.id, revision: 0, state: 'returned',
      marks: [{ questionId, points: 78, comment: '再考虑负电流' }], reason: '补充方向说明', returnUntil: until });
    const second = await submit(1, '当电流值为负，实际方向与参考方向相反。', []);
    const work = { ...own, submissionId: second.id };
    await teacher.grade('review', { ...work, state: 'confirmed', revision: 0,
      marks: [{ questionId, points: 95, comment: '符号正确' }], feedback: '已核对订正' });
    await teacher.grade('review', { ...work, state: 'published', revision: 1, revealAnswers: false });
    const command = async (action, values) => {
      const { token } = await teacher.grade('ledger', group);
      return teacher.grade(action, { groupId, token, ...values });
    };
    const weights = { classroom: 20, homework: 35, test: 20, exam: 25 };
    await command('rule', { weights, confirmed: true });
    const values = { classroom: 92, test: 80, exam: 88, missingIds: [] };
    await command('record', { memberId, values, status: 'confirmed' });
    await command('release', { memberIds: [memberId] });
    const reason = '核对原始考试记录';
    const correctionKey = randomUUID();
    const correction = { groupId, memberId, values: { ...values, exam: 90 }, status: 'corrected',
      reason, token: (await teacher.grade('ledger', group)).token };
    const revised = await teacher.grade('record', correction, 200, correctionKey);
    const exportKey = randomUUID();
    const request = { groupId, token: revised.token, format: 'csv', status: 'corrected' };
    const exported = await teacher.grade('export', request, 200, exportKey);
    const studentCopy = await student.grade('ledger', group);
    const reviews = await teacher.grade('detail', own);
    assert.deepEqual(studentCopy.rows[0].history.map(h => h.scores.total), [89.65, 90.15]);
    assert.equal(exported.rows.length, 1);
    const before = await academicInventory(db);
    for (const table of gradeTables) assert.ok(before.counts[table] > 0, 'Empty restore fixture: ' + table);
    await withTestRestore(db.database, async target => {
      const urls = localUrls('test', target);
      const [copy, app, audit] = [urls.MIGRATION_DATABASE_URL, urls.DATABASE_URL, urls.AUDIT_DATABASE_URL]
        .map(connectionString => new pg.Client({ connectionString }));
      try {
        for (const client of [copy, app, audit]) await client.connect();
        assert.deepEqual(await academicInventory(copy), before);
        await t.test('all six tables retain row scope and append-only grants', async () => {
          await checkScope(app, audit, before.counts, actor(teacher), actor(foreign));
        });
        const api = await createApp({ databaseUrl: urls.DATABASE_URL, auth: { origin }, port: 0 });
        try {
          const http = await api.listen(0, '127.0.0.1');
          const client = () => make('http://127.0.0.1:' + http.address().port);
          const [author, owner, peer, other] = await Promise.all(
            ['teacher01', 'student01', 'student02', 'teacher04'].map(name => signIn(client, passwords, name)));
          await t.test('new sessions recover both submissions and only authorized marks and images', async () => {
            const restored = await author.grade('detail', own);
            assert.deepEqual(restored.attempts, reviews.attempts);
            assert.deepEqual(restored.attempts.map(a => a.history.at(-1).score), [78, 95]);
            const visible = await owner.grade('detail', own);
            assert.deepEqual(visible.attempts.map(a => a.history.at(-1).score), [null, 95]);
            assert.equal(visible.attempts[1].history[0].feedback, '已核对订正');
            assert.equal(visible.questions[0].answer, undefined);
            const photo = { ...own, submissionId: first.id, fileId };
            assert.deepEqual(await author.grade('photo', photo), bytes);
            await author.grade('photo', { ...work, fileId }, 404);
            for (const denied of [peer, other]) {
              await denied.grade('detail', own, 404);
              await denied.grade('photo', photo, 404);
              await denied.grade('ledger', { ...group, memberId }, 404);
            }
          });
          await t.test('replaying correction and export does not append grades or duplicate audit rows', async () => {
            assert.deepEqual((await owner.grade('ledger', group)).rows, studentCopy.rows);
            assert.deepEqual(await owner.grade('preferences'), preference);
            assert.deepEqual(await author.grade('preferences'), assistant);
            assert.deepEqual((await author.grade('record', correction, 200, correctionKey)).rows, revised.rows);
            assert.deepEqual((await author.grade('export', request, 200, exportKey)).rows, exported.rows);
            const { rows: [record] } = await copy.query(`
              SELECT r.reason,r.teacher_id AS author,p.status AS previous
              FROM grade_records r JOIN grade_records p ON p.id=(r.snapshot->>'previousId')::uuid
              WHERE r.status='corrected'
            `);
            assert.deepEqual(record, { reason, author: teacher.user.active.memberId, previous: 'published' });
            assert.deepEqual(await academicInventory(copy), before);
          });
          await t.test('dropping the class in the restored copy invalidates old links and export scope', async () => {
            await owner.academic('drop', group);
            await owner.grade('detail', own, 404);
            await owner.grade('ledger', group, 404);
            await author.grade('export', request, 409, exportKey);
            assert.equal((await copy.query('SELECT FROM grade_exports')).rowCount, 1);
          });
        } finally {
          await api.close();
        }
      } finally {
        await Promise.all([copy.end(), app.end(), audit.end()]);
      }
    });
    assert.deepEqual(await academicInventory(db), before);
  }));
