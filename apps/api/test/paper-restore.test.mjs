import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';
import { localUrls } from '../scripts/local-db.mjs';
import { academicInventory, paperTables, withTestRestore } from '../scripts/test-restore.mjs';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { withContext } from './db-checks.mjs';

function actor({ user }) {
  const { workspaceId, memberId, role } = user.active;
  return { user: user.id, workspace: workspaceId, member: memberId, role };
}

async function checkProtection(app, audit, counts, teacher, foreign) {
  const scoped = (sql, args) => withContext(app, teacher, db => db.query(sql, args));
  for (const table of paperTables) {
    const read = db => db.query('SELECT FROM ' + table);
    assert.equal((await read(app)).rowCount, 0);
    assert.equal((await withContext(app, foreign, read)).rowCount, 0);
    assert.equal((await withContext(app, teacher, read)).rowCount, counts[table]);
    await assert.rejects(read(audit), { code: '42501' });
    await assert.rejects(scoped('DELETE FROM ' + table), { code: '42501' });
  }
  // Only recipient state and draft content can be updated. Verify effective
  // privileges on every column, including grants restored at table level.
  const { rows } = await app.query(`
    SELECT c.relname AS tab, a.attname AS col
      FROM pg_attribute a JOIN pg_class c ON a.attrelid=c.oid
     WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1::text[])
       AND a.attnum>0 AND NOT a.attisdropped AND has_column_privilege(c.oid,a.attnum,'UPDATE')
  `, [paperTables]);
  assert.deepEqual(rows.map(r => r.tab + '.' + r.col).sort(), [
    'answer_drafts.body', 'answer_drafts.file_ids', 'answer_drafts.revision', 'answer_drafts.updated_at',
    'assignment_recipients.exception', 'assignment_recipients.extra_until',
    'assignment_recipients.started_at', 'assignment_recipients.status',
  ]);
  await assert.rejects(scoped(`
    INSERT INTO paper_versions(workspace_id,owner_id,paper_id,revision,title,source)
    VALUES ($1,$2,gen_random_uuid(),1,'跨校试卷','manual')
  `, [teacher.workspace, foreign.member]), { code: '23503' });
  await assert.rejects(scoped(`
    INSERT INTO assignments(workspace_id,teacher_id,version_id)
    SELECT workspace_id,teacher_id,version_id FROM assignments
  `), { code: '23505' });
  await assert.rejects(scoped(`
    WITH other AS (
      INSERT INTO paper_versions(workspace_id,owner_id,paper_id,revision,title,source)
      SELECT workspace_id,member_id,gen_random_uuid(),1,'其他成员的试卷','manual'
      FROM assignment_recipients LIMIT 1 RETURNING workspace_id,id
    )
    INSERT INTO assignments(workspace_id,teacher_id,version_id) SELECT workspace_id,$1,id FROM other
  `, [teacher.member]), { code: '23503' });
  // The enrollment belongs to a different group in this very workspace.
  await assert.rejects(scoped(`
    INSERT INTO assignment_recipients(workspace_id,target_id,member_id,enrollment_id)
    SELECT e.workspace_id,t.id,e.member_id,e.id FROM assignment_targets t
      JOIN enrollments e ON t.workspace_id=e.workspace_id AND t.group_id<>e.group_id
     WHERE NOT EXISTS (SELECT FROM assignment_recipients r WHERE r.target_id=t.id AND r.member_id=e.member_id)
     LIMIT 1
  `), { code: '23514' });
  await assert.rejects(scoped(`
    WITH other AS (
      INSERT INTO files(workspace_id,owner_id,filename,format,byte_size,sha256,content)
      SELECT workspace_id,$1,filename,format,byte_size,sha256,content FROM files LIMIT 1 RETURNING id
    )
    INSERT INTO answer_files(workspace_id,recipient_id,question_id,file_id)
    SELECT f.workspace_id,f.recipient_id,f.question_id,o.id FROM answer_files f CROSS JOIN other o
  `, [teacher.member]), { code: '23514' });
  await assert.rejects(scoped(`
    INSERT INTO answer_drafts(workspace_id,recipient_id,question_id,part,extension,file_ids)
    SELECT workspace_id,recipient_id,question_id,part,NOT extension,file_ids FROM answer_drafts
  `), { code: '23514' });
  await assert.rejects(scoped(`
    INSERT INTO submission_attempts(workspace_id,recipient_id,attempt,answers)
    SELECT workspace_id,recipient_id,attempt,answers FROM submission_attempts
  `), { code: '23505' });
}

test('P07 restore preserves the submitted paper, its attachment and the original receipt', async t =>
  withAcademicDatabase(async ({ db, make, passwords, origin }) => {
    const [teacher, student, foreign] = await Promise.all(
      ['teacher01', 'student01', 'student05'].map(name => signIn(make, passwords, name)));
    const { items } = await student.academic('catalog');
    const groupId = items.find(item => item.code === 'CIR101').id;
    const questionId = randomUUID();
    const question = {
      id: questionId, kind: 'text', prompt: '请说明节点电流的关系。', options: [], parts: [],
      points: 10, answer: '流入与流出节点的电流之和相等。', rubric: '说明参考方向和守恒条件。', extension: '',
    };
    const { versionId } = await teacher.paper('save', {
      title: '电路原理练习', revision: 0, minutes: 0, focus: '', extension: false,
      source: 'manual', questions: [question],
    });
    const targets = [{ groupId, dueAt: new Date(Date.now() + 3_600_000).toISOString() }];
    const { token } = await teacher.paper('preview', { versionId, targets });
    const assignment = await teacher.paper('publish', { versionId, targets, token });
    const { items: tasks } = await student.paper('tasks');
    const { recipientId } = tasks.find(task => task.assignmentId === assignment.assignmentId);
    await student.paper('start', { recipientId });
    const bytes = readFileSync(new URL('../../../public/student-assets/avatar-lin.png', import.meta.url));
    const form = new FormData();
    const slot = { questionId, part: 0, extension: false };
    form.append('meta', JSON.stringify({ recipientId, ...slot }));
    form.append('file', new Blob([bytes], { type: 'image/png' }), '电路.png');
    const { fileId } = await student.paper('image', form);
    const entry = { ...slot, revision: 0, body: '先标参考方向，再把各支路的电流按符号求和。', fileIds: [fileId] };
    const { drafts } = await student.paper('draft', { recipientId, entries: [entry] });
    assert.deepEqual(drafts, [{ ...entry, revision: 1 }]);
    const submission = { recipientId, entries: drafts, allowMissing: false };
    const key = randomUUID();
    const { receipt } = await student.paper('submit', submission, 200, key);
    assert.ok(receipt?.id && receipt.submittedAt && !receipt.late);
    const before = await academicInventory(db);
    for (const table of paperTables) assert.ok(before.counts[table] > 0, table + ' needs sample rows');
    assert.equal(before.counts.assignment_recipients, assignment.total);
    assert.equal(before.counts.submission_attempts, 1);
    await withTestRestore(db.database, async target => {
      const urls = localUrls('test', target);
      const [copy, app, audit] = [urls.MIGRATION_DATABASE_URL, urls.DATABASE_URL, urls.AUDIT_DATABASE_URL]
        .map(connectionString => new pg.Client({ connectionString }));
      try {
        for (const client of [copy, app, audit]) await client.connect();
        assert.deepEqual(await academicInventory(copy), before);
        await t.test('immutable submitted answers and attachments match the last saved revision', async () => {
          const { rows } = await copy.query(`
            SELECT id, answers, created_at AS time FROM submission_attempts WHERE recipient_id=$1
          `, [recipientId]);
          assert.deepEqual(rows, [{ id: receipt.id, answers: drafts, time: new Date(receipt.submittedAt) }]);
        });
        await t.test('restored permissions, roster, attachment and publication constraints', async () => {
          await checkProtection(app, audit, before.counts, actor(teacher), actor(foreign));
        });
        await t.test('fresh sessions see only their own answers and can recover the same receipt', async () => {
          const api = await createApp({ databaseUrl: urls.DATABASE_URL, auth: { origin }, port: 0 });
          try {
            const http = await api.listen(0, '127.0.0.1');
            const client = () => make('http://127.0.0.1:' + http.address().port);
            const owner = await signIn(client, passwords, 'student01');
            const other = await signIn(client, passwords, 'student02');
            const author = await signIn(client, passwords, 'teacher01');
            const restored = await author.paper('assignment', { assignmentId: assignment.assignmentId });
            assert.deepEqual(restored.paper, assignment.paper);
            assert.deepEqual(restored.targets, assignment.targets);
            assert.equal(restored.submitted, 1);
            assert.equal(restored.recipients.find(r => r.recipientId === recipientId).submittedAt, receipt.submittedAt);
            const view = await owner.paper('view', { recipientId });
            assert.equal(view.status, 'submitted');
            assert.deepEqual(view.receipt, receipt);
            assert.deepEqual(view.drafts, drafts);
            const { answer, rubric, ...prompt } = question;
            assert.deepEqual(view.questions, [prompt]);
            assert.ok(!JSON.stringify(view).includes(answer) && !JSON.stringify(view).includes(rubric));
            assert.deepEqual(await owner.paper('photo', { recipientId, fileId }), bytes);
            assert.deepEqual((await owner.paper('submit', submission, 200, key)).receipt, receipt);
            await other.paper('view', { recipientId }, 404);
            await other.paper('photo', { recipientId, fileId }, 404);
            assert.equal((await copy.query('SELECT FROM submission_attempts')).rowCount, 1);
          } finally {
            await api.close();
          }
        });
      } finally {
        await Promise.all([copy.end(), app.end(), audit.end()]);
      }
    });
    assert.deepEqual(await academicInventory(db), before);
  }));
