import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { withAcademicDatabase, signIn } from './academic-fixture.mjs';

// Only use the disposable copy. Reassignment and invitation acceptance must
// not change the ten identities or grants used by the local trial.
test('P03 school administration', async t => {
  await withAcademicDatabase(async ({ db, passwords, make }) => {
    const login = account => signIn(make, passwords, account);
    const admin = await login('schooladmin01');
    const alice = await login('teacher02');
    const bob = await login('teacher03');
    const visitingTeacher = await login('teacher04');
    const learner = await login('student01');
    const guest = await login('student05');
    const overview = () => admin.academic('admin-overview', {});
    const foreignGroup = (await visitingTeacher.academic('catalog', {})).items[0].id;
    const ownGroup = (await alice.academic('catalog', {})).items[0].id;
    const assignment = (groupId, memberId, replaceId) => ({ groupId, memberId, replaceId, canPublish: true });
    const offering = {
      code: 'STA301', name: '统计学', groupName: '统计选修 01', weekday: 2,
      startMin: 600, endMin: 690, room: '图书楼 108',
    };

    await t.test('administrative data and grants are scoped to the active school and role', async () => {
      const home = await overview();
      assert.ok(home.groups.some(g => g.id === ownGroup));
      assert.ok(!home.groups.some(g => g.id === foreignGroup));
      assert.ok(!home.teachers.some(m => m.memberId === visitingTeacher.user.active.memberId));
      assert.equal(learner.user.active.number, guest.user.active.number);
      assert.notEqual(learner.user.active.workspaceId, guest.user.active.workspaceId);
      for (const client of [alice, visitingTeacher, learner]) {
        await client.academic('admin-overview', {}, 403);
        await client.academic('admin-class', { college: '校外', major: '校外', name: '校外' }, 403);
      }
      await admin.academic('members', { groupId: ownGroup }, 403);
      await admin.academic('admin-assign', assignment(ownGroup, visitingTeacher.user.active.memberId), 404);
      await admin.academic('admin-assign', assignment(ownGroup, learner.user.active.memberId), 404);
      await admin.academic('admin-assign', assignment(foreignGroup, bob.user.active.memberId), 404);
      await admin.academic('admin-preview', { groupId: foreignGroup, rows: [{ number: 'X', name: '校外' }] }, 404);
      await admin.academic('admin-invite', { number: 'A002', name: '越权', role: 'admin' }, 400);
      assert.deepEqual((await overview()).assignments, home.assignments);
    });

    await t.test('school can define terms and classes, duplicate or overlapping records are rejected', async () => {
      const period = { name: '历史学期', startsOn: '2001-02-01', endsOn: '2001-07-01' };
      const term = await admin.academic('admin-term', period);
      await admin.academic('admin-term', { ...period, startsOn: '2001-02-30' }, 400);
      await admin.academic('admin-term', { ...period, name: '相交', startsOn: period.endsOn, endsOn: '2001-08-15' }, 409);
      const schoolClass = { college: '人文学院', major: '中文', name: '中文 2403' };
      const key = randomUUID();
      const created = await admin.academic('admin-class', schoolClass, 200, key);
      assert.deepEqual(await admin.academic('admin-class', schoolClass, 200, key), created);
      await admin.academic('admin-class', schoolClass, 409);
      await admin.academic('admin-class', { ...schoolClass, name: '中文 2404' }, 409, key);
      const home = await overview();
      assert.ok(home.terms.some(x => x.id === term.id && x.startsOn === period.startsOn));
      assert.equal(home.classes.filter(x => x.id === created.id && x.size === 0).length, 1);
    });

    await t.test('admin can reject a pending group without conferring teacher permissions', async () => {
      const { groupId, status } = await alice.academic('create', { ...offering, groupName: '待驳回班' });
      assert.equal(status, 'pending');
      await alice.academic('invite', { groupId }, 403);
      await alice.academic('members', { groupId }, 403);
      const { id } = (await overview()).assignments.find(a => a.groupId === groupId);
      await alice.academic('admin-review', { id, status: 'approved', canPublish: true }, 403);
      await admin.academic('admin-review', { id, status: 'rejected', canPublish: false });
      await admin.academic('admin-review', { id, status: 'approved', canPublish: true }, 409);
      await alice.academic('detail', { groupId }, 404);
      assert.ok(!(await overview()).assignments.some(a => a.id === id));
    });

    const { groupId } = await alice.academic('create', offering);
    const pending = (await overview()).assignments.find(a => a.groupId === groupId);
    await t.test('approval and publication rights are separate, replacement invalidates teacher links and invites', async () => {
      assert.equal(pending.status, 'pending');
      assert.equal(pending.canPublish, false);
      await admin.academic('admin-review', { id: pending.id, status: 'approved', canPublish: false });
      const before = await alice.academic('detail', { groupId });
      assert.equal(before.status, 'approved');
      assert.equal(before.canPublish, false);
      assert.equal(before.memberCount, 0);
      const { invite } = await alice.academic('invite', { groupId });
      const assign = assignment(groupId, bob.user.active.memberId, pending.id);
      await admin.academic('admin-assign', { ...assign, replaceId: randomUUID() }, 409);
      await admin.academic('admin-assign', assign);
      await admin.academic('admin-assign', assign, 409);
      await alice.academic('members', { groupId }, 404);
      await alice.academic('tool', { name: 'open_course', groupId }, 404);
      await learner.academic('enroll', { invite }, 409);
      const after = await bob.academic('detail', { groupId });
      assert.equal(after.canPublish, true);
      assert.deepEqual(after.teacherNames, [bob.user.name]);
      const history = await db.query('SELECT status, ended_at FROM teaching_assignments WHERE id=$1', [pending.id]);
      assert.equal(history.rows[0].status, 'revoked');
      assert.ok(history.rows[0].ended_at);
    });

    await t.test('preview reports duplicates and cross-school conflicts without writing; signed confirmation is bound to its rows', async () => {
      const student = { number: learner.user.active.number, name: learner.user.name };
      const valid = { groupId, rows: [student, { number: '20240122', name: '陆星辞' }] };
      const count = async () => (await bob.academic('members', { groupId })).total;
      const conflicts = await admin.academic('admin-preview', {
        groupId, rows: [student, student, { name: learner.user.name, number: 'UNKNOWN' }],
      });
      assert.equal(conflicts.valid, false);
      assert.equal(conflicts.version, null);
      assert.deepEqual(conflicts.rows.map(r => r.line), [1, 2, 3]);
      assert.ok(conflicts.rows.every(r => r.reason));
      const mismatch = await admin.academic('admin-preview', { groupId,
        rows: [{ number: guest.user.active.number, name: guest.user.name }] });
      assert.equal(mismatch.valid, false);
      assert.ok(mismatch.rows[0].reason);
      const preview = await admin.academic('admin-preview', valid);
      assert.ok(preview.valid && preview.version);
      assert.equal(await count(), 0);
      const alteredVersion = preview.version.slice(0, -1) + (preview.version.endsWith('1') ? '0' : '1');
      await admin.academic('admin-import', { ...valid, version: alteredVersion }, 409);
      await admin.academic('admin-import', { ...valid, rows: [student], version: preview.version }, 409);
      assert.equal(await count(), 0);
      const key = randomUUID();
      const body = { ...valid, version: preview.version };
      assert.equal((await admin.academic('admin-import', body, 200, key)).imported, 2);
      assert.equal((await admin.academic('admin-import', body, 200, key)).imported, 2);
      await admin.academic('admin-import', body, 409);
      assert.equal(await count(), 2);
      assert.equal((await admin.academic('admin-preview', valid)).valid, false);
      await learner.academic('detail', { groupId });
      await guest.academic('detail', { groupId }, 404);
      const { rows } = await db.query('SELECT result FROM academic_actions WHERE request_key=$1', [key]);
      assert.deepEqual(rows, [{ result: { imported: 2 } }]);
    });

    await t.test('school invitations are revocable and single-use, joining records the intended administrative class', async () => {
      const classId = (await overview()).classes.find(c => c.name === '中文 2403').id;
      const body = { role: 'student', name: '林清晏', number: 'LOCAL003', classId };
      await admin.academic('admin-invite', { ...body, number: learner.user.active.number }, 409);
      await admin.academic('admin-invite', { ...body, classId: randomUUID() }, 404);
      const key = randomUUID();
      const discarded = await admin.academic('admin-invite', body, 200, key);
      const replay = await admin.academic('admin-invite', body, 200, key);
      assert.ok(discarded.invite && replay.invite === discarded.invite && replay.id === discarded.id);
      assert.ok(!JSON.stringify(await overview()).includes(discarded.invite));
      const saved = (await db.query('SELECT result FROM academic_actions WHERE request_key=$1', [key])).rows[0];
      assert.ok(!JSON.stringify(saved).includes(discarded.invite));
      await admin.academic('admin-invite', body, 409);
      await admin.academic('admin-revoke', { id: discarded.id });
      await admin.academic('admin-revoke', { id: discarded.id }, 404);
      await guest.auth('join', { invite: discarded.invite }, 409);
      const issued = await admin.academic('admin-invite', body);
      const joined = (await guest.auth('join', { invite: issued.invite })).user;
      assert.equal(joined.active.workspaceId, admin.user.active.workspaceId);
      assert.equal(joined.active.number, body.number);
      assert.equal(joined.members.length, 2);
      assert.notEqual(joined.active.memberId, learner.user.active.memberId);
      await visitingTeacher.auth('join', { invite: issued.invite }, 409);
      const home = await overview();
      assert.equal(home.classes.find(c => c.id === classId).size, 1);
      assert.ok(!home.invitations.some(i => i.id === issued.id));
      const imported = { groupId, rows: [{ name: body.name, number: body.number }] };
      const { version } = await admin.academic('admin-preview', imported);
      assert.ok(version);
      await admin.academic('admin-import', { ...imported, version });
      const roster = await bob.academic('members', { groupId, q: body.name });
      assert.equal(roster.total, 2);
      const entry = roster.items.find(row => row.memberId === joined.active.memberId);
      assert.equal(entry.classId, classId);
      assert.equal(entry.number, body.number);
    });

    await t.test('revoking a teacher removes roster access without changing enrolments or other assignments', async () => {
      const active = (await overview()).assignments.find(a => a.groupId === groupId && a.status === 'approved');
      assert.equal(active.memberId, bob.user.active.memberId);
      await admin.academic('admin-review', { id: active.id, status: 'revoked', canPublish: false });
      await bob.academic('detail', { groupId }, 404);
      await bob.academic('members', { groupId }, 404);
      await bob.academic('invite', { groupId }, 404);
      const group = await learner.academic('detail', { groupId });
      assert.deepEqual(group.teacherNames, []);
      assert.equal(group.memberCount, 3);
      assert.ok((await bob.academic('catalog', {})).items.some(g => g.groupName === '自动化 2402'));
    });
  });
});
