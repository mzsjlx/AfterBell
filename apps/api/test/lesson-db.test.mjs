import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { withAccountDatabase } from '../../../tests/online/fixture.mjs';
import { seedPeople, seedAcademics } from '../scripts/local-fixtures.mjs';
import { withContext } from './db-checks.mjs';

const newLesson = 'INSERT INTO lessons(workspace_id,teacher_id) VALUES($1,$2) RETURNING id';
const addGroup = 'INSERT INTO lesson_groups(workspace_id,lesson_id,group_id,assignment_id) VALUES($1,$2,$3,$4)';
const addMember = `INSERT INTO lesson_members(workspace_id,lesson_id,member_id,name,number)
  VALUES($1,$2,$3,'课堂样例','20240103')`;
const attend = "INSERT INTO attendance(workspace_id,lesson_id,member_id,status) VALUES($1,$2,$3,'present')";
const event = `INSERT INTO lesson_events(workspace_id,lesson_id,actor_id,version,request_id,action)
  VALUES($1,$2,$3,1,gen_random_uuid(),'start')`;
const receipt = `INSERT INTO lesson_receipts(workspace_id,lesson_id,member_id,request_key,action,version,body_hash)
  VALUES($1,$2,$3,$4,'start',1,'fixture')`;

async function identity(db, account) {
  const { rows } = await db.query(`
    SELECT i.user_id AS "user", m.workspace_id AS workspace, m.member_id AS member, m.role
      FROM auth_identities i CROSS JOIN LATERAL auth_members(i.user_id) m
     WHERE i.kind='account' AND i.subject=$1`, [account]);
  assert.equal(rows.length, 1);
  return rows[0];
}

// Keep even successful writes inside a fresh database on the test cluster.
test('P04 lesson database constraints', async t => withAccountDatabase(async (url, _invite, owner) => {
  await seedPeople(owner);
  await seedAcademics(owner);
  const teacher = await identity(owner, 'teacher02');
  const a = teacher.workspace;
  const student = await identity(owner, 'student01');
  const other = await identity(owner, 'student05');
  const { rows: [assignment] } = await owner.query(`
    SELECT id,group_id FROM teaching_assignments WHERE member_id=$1 AND status='approved'`, [teacher.member]);
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    const lesson = await withContext(app, teacher, async db => {
      const { rows: [{ id }] } = await db.query(newLesson, [a, teacher.member]);
      await db.query(addGroup, [a, id, assignment.group_id, assignment.id]);
      await db.query(addMember, [a, id, student.member]);
      await db.query(event, [a, id, teacher.member]);
      await db.query(receipt, [a, id, teacher.member, randomUUID()]);
      return id;
    }, { persist: true });
    const person = [a, lesson, student.member];

    await t.test('lesson and receipt visibility require scoped membership', async () => {
      const visible = async db => (await db.query('SELECT id FROM lessons')).rows;
      assert.deepEqual(await visible(app), []);
      for (const actor of [other, { ...teacher, role: 'admin' }, { ...teacher, user: other.user }]) {
        assert.deepEqual(await withContext(app, actor, visible), []);
      }
      assert.deepEqual(await withContext(app, teacher, visible), [{ id: lesson }]);
      assert.deepEqual(await visible(app), []);
      await withContext(app, student, async db => {
        assert.equal((await db.query('SELECT FROM lesson_receipts')).rowCount, 0);
      });
      await assert.rejects(withContext(app, student, db =>
        db.query(receipt, [a, lesson, teacher.member, randomUUID()])), { code: '42501' });
      await assert.rejects(withContext(app, other, db => db.query(attend, person)), { code: '42501' });
    });

    await t.test('composite keys reject other schools, mismatched groups and students outside the roster', async () => {
      await assert.rejects(owner.query(newLesson, [a, other.member]), { code: '23503' });
      await assert.rejects(owner.query(addMember, [a, lesson, other.member]), { code: '23503' });
      const { rows: [otherGroup] } = await owner.query(
        'SELECT id FROM teaching_groups WHERE workspace_id=$1 AND id<>$2 LIMIT 1', [a, assignment.group_id]);
      await assert.rejects(owner.query(addGroup, [a, lesson, otherGroup.id, assignment.id]), { code: '23503' });
      const outside = await identity(owner, 'student02');
      await assert.rejects(owner.query(attend, [a, lesson, outside.member]), { code: '23503' });
    });

    await t.test('one attendance per lesson member and append-only history, events and receipts', async () => {
      await withContext(app, student, db => db.query(attend, person), { persist: true });
      await assert.rejects(owner.query(attend, person), { code: '23505' });
      await assert.rejects(owner.query(addMember, person), { code: '23505' });
      await assert.rejects(owner.query(event, [a, lesson, teacher.member]), { code: '23505' });
      await assert.rejects(owner.query(`INSERT INTO lesson_receipts SELECT * FROM lesson_receipts`), { code: '23505' });
      await assert.rejects(owner.query("UPDATE attendance SET status='unknown'"), { code: '23514' });
      await assert.rejects(owner.query('UPDATE lessons SET version=0'), { code: '23514' });
      await withContext(app, teacher, async db => {
        await db.query(`UPDATE attendance SET status='absent',updated_at=clock_timestamp()`);
        await db.query(`INSERT INTO attendance_changes(workspace_id,lesson_id,member_id,actor_id,action,from_status,to_status)
          VALUES ($1,$2,$3,$4,'mark','present','absent')`, [...person, teacher.member]);
      }, { persist: true });
      for (const sql of [
        "UPDATE lesson_members SET name='changed'", 'UPDATE attendance_changes SET actor_id=actor_id',
        'UPDATE lesson_receipts SET version=2', 'DELETE FROM lesson_events', 'DELETE FROM attendance',
        'UPDATE lessons SET teacher_id=teacher_id', 'UPDATE attendance SET member_id=member_id',
      ]) await assert.rejects(withContext(app, teacher, db => db.query(sql)), { code: '42501' });
    });

    await t.test('concurrent active group is rejected but a later lesson retains the earlier history', async () => {
      const { rows: [next] } = await owner.query(newLesson, [a, teacher.member]);
      const values = [a, next.id, assignment.group_id, assignment.id];
      await assert.rejects(owner.query(addGroup, values), { code: '23505' });
      await withContext(app, teacher, async db => {
        await db.query('UPDATE lessons SET ended_at=clock_timestamp() WHERE id=$1', [lesson]);
        await db.query('UPDATE lesson_groups SET closed_at=clock_timestamp() WHERE lesson_id=$1', [lesson]);
        await db.query(addGroup, values);
        assert.equal((await db.query('SELECT FROM lesson_groups')).rowCount, 2);
        const prior = await db.query('SELECT status FROM attendance WHERE lesson_id=$1', [lesson]);
        assert.deepEqual(prior.rows, [{ status: 'absent' }]);
        assert.equal((await db.query('SELECT FROM attendance WHERE lesson_id=$1', [next.id])).rowCount, 0);
      });
    });
  } finally {
    await app.end();
  }
}));
