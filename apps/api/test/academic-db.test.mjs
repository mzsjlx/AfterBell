import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { localUrls } from '../scripts/local-db.mjs';

// Each test gets a fresh connection and rolls back even on assertion failure.
// Only local Compose test credentials can select the target.
async function transaction(role, check) {
  const db = new pg.Client({ connectionString: localUrls('test')[role], connectionTimeoutMillis: 5000 });
  await db.connect();
  try {
    await db.query('BEGIN');
    const { rows: [target] } = await db.query('SELECT current_database() AS db, current_user AS actor');
    assert.equal(target.db, 'afterbell_test');
    assert.equal(target.actor, role === 'DATABASE_URL' ? 'afterbell_app' : 'afterbell_migrator');
    await check(db);
  } finally {
    try { await db.query('ROLLBACK'); } finally { await db.end(); }
  }
}

async function rejected(db, code, sql, params = []) {
  await db.query('SAVEPOINT expected_failure');
  await assert.rejects(db.query(sql, params), { code });
  await db.query('ROLLBACK TO expected_failure');
  await db.query('RELEASE expected_failure');
}

async function identity(db, account) {
  const { rows } = await db.query(`
    SELECT a.user_id, m.workspace_id, m.member_id, m.role
      FROM auth_identities a CROSS JOIN LATERAL auth_members(a.user_id) m
     WHERE a.kind='account' AND a.subject=$1
       AND m.workspace_id IN ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002')
  `, [account]);
  assert.equal(rows.length, 1);
  return rows[0];
}

async function scope(db, actor) {
  await db.query(`SELECT set_config('app.user_id',$1,true), set_config('app.workspace_id',$2,true),
    set_config('app.member_id',$3,true), set_config('app.role',$4,true)`,
  [actor.user_id, actor.workspace_id, actor.member_id, actor.role]);
}

const groupA = 'ab030005-0000-4000-8000-000000000001';
const groupB = 'ab030005-0000-4000-8000-000000000004';
const enrollment = 'INSERT INTO enrollments(workspace_id,group_id,member_id) VALUES($1,$2,$3)';

test('P03 scope requires user, space, member and role, including same-number students in two schools', () =>
  transaction('DATABASE_URL', async db => {
    const a = await identity(db, 'student01');
    const b = await identity(db, 'student05');
    const checkEmpty = async () => {
      assert.equal((await db.query('SELECT academic_scope() AS scope')).rows[0].scope, null);
      assert.equal((await db.query('SELECT FROM academic_directory()')).rowCount, 0);
      assert.equal((await db.query('SELECT FROM teaching_groups')).rowCount, 0);
      assert.equal((await db.query('SELECT FROM enrollments')).rowCount, 0);
    };
    await checkEmpty();
    for (const override of [{ role: 'admin' }, { workspace_id: b.workspace_id },
      { user_id: b.user_id }, { member_id: b.member_id }]) {
      await scope(db, { ...a, ...override });
      await checkEmpty();
    }
    for (const [actor, own, other] of [[a, groupA, groupB], [b, groupB, groupA]]) {
      await scope(db, actor);
      const members = await db.query("SELECT member_id FROM academic_directory() WHERE number='20240103'");
      assert.deepEqual(members.rows, [{ member_id: actor.member_id }]);
      const groups = await db.query('SELECT id FROM teaching_groups WHERE id=ANY($1)', [[own, other]]);
      assert.deepEqual(groups.rows, [{ id: own }]);
      assert.equal((await db.query('SELECT FROM workspace_invitations')).rowCount, 0);
    }
    await rejected(db, '42501', enrollment, [a.workspace_id, groupA, a.member_id]);
  }));

test('P03 composite foreign keys block cross-school associations, including migration-owner writes', () =>
  transaction('MIGRATION_DATABASE_URL', async db => {
    const a = await identity(db, 'student01');
    const b = await identity(db, 'student05');
    await rejected(db, '23503', enrollment, [a.workspace_id, groupB, a.member_id]);
    await rejected(db, '23503', enrollment, [a.workspace_id, groupA, b.member_id]);
    await rejected(db, '23503',
      'INSERT INTO lesson_rosters(workspace_id,group_id,lesson_id,snapshot) VALUES($1,$2,$3,$4)',
      [a.workspace_id, groupB, randomUUID(), { students: [] }]);
    const teacher = await identity(db, 'teacher04');
    await rejected(db, '23503', `INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,status)
      VALUES($1,$2,$3,'teacher','pending')`, [a.workspace_id, groupA, teacher.member_id]);
  }));

test('P03 closed enrolment and prior lesson remain intact across drop and re-enrolment', () =>
  transaction('DATABASE_URL', async db => {
    const teacher = await identity(db, 'teacher01');
    const student = await identity(db, 'student01');
    await scope(db, teacher);
    const args = [student.workspace_id, groupA, student.member_id];
    await rejected(db, '23505', enrollment, args);
    const roster = { students: [{ memberId: student.member_id, number: '20240103' }] };
    const insert = 'INSERT INTO lesson_rosters(workspace_id,group_id,lesson_id,snapshot) VALUES($1,$2,$3,$4)';
    const values = [teacher.workspace_id, groupA, randomUUID(), roster];
    await db.query(insert, values);
    await rejected(db, '23505', insert, values);
    await rejected(db, '42501', "UPDATE lesson_rosters SET snapshot='{}'");
    await rejected(db, '42501', 'DELETE FROM lesson_rosters');
    await scope(db, student);
    const prior = await db.query(`UPDATE enrollments SET ended_at=clock_timestamp()
      WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3 AND ended_at IS NULL RETURNING id,started_at`, args);
    assert.equal(prior.rowCount, 1);
    await db.query(enrollment, args);
    const history = await db.query(`SELECT id,started_at FROM enrollments
      WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3 AND ended_at IS NOT NULL`, args);
    assert.ok(history.rows.some(row => row.id === prior.rows[0].id && +row.started_at === +prior.rows[0].started_at));
    await rejected(db, '42501', 'UPDATE enrollments SET started_at=now()');
    await rejected(db, '42501', 'DELETE FROM enrollments');
    await scope(db, teacher);
    const after = await db.query('SELECT snapshot FROM lesson_rosters WHERE lesson_id=$1', [values[2]]);
    assert.deepEqual(after.rows[0].snapshot, roster);
  }));

test('P03 only one current assignment and class, append-only action log and limited write columns', () =>
  transaction('DATABASE_URL', async db => {
    const admin = await identity(db, 'schooladmin01');
    const teacher = await identity(db, 'teacher02');
    const student = await identity(db, 'student01');
    await scope(db, admin);
    const params = [admin.workspace_id, groupA, teacher.member_id];
    const assignment = `INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,status)
      VALUES ($1,$2,$3,'teacher','pending')`;
    await rejected(db, '23505', assignment, params);
    await db.query(`UPDATE teaching_assignments SET status='revoked',ended_at=clock_timestamp()
      WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3 AND ended_at IS NULL`, params);
    await db.query(assignment, params);
    await rejected(db, '42501', 'UPDATE teaching_assignments SET member_id=member_id');
    await rejected(db, '23505', `INSERT INTO class_members(workspace_id,class_id,member_id)
      SELECT workspace_id,class_id,member_id FROM class_members WHERE member_id=$1 AND ended_at IS NULL`,
    [student.member_id]);
    const write = `INSERT INTO academic_actions(workspace_id,member_id,request_key,action,body_hash,result)
      VALUES ($1,$2,$3,'fixture','test-only','{}')`;
    const keys = [admin.workspace_id, admin.member_id, randomUUID()];
    await db.query(write, keys);
    await rejected(db, '23505', write, keys);
    await rejected(db, '42501', "UPDATE academic_actions SET result='{}'");
    await rejected(db, '42501', 'DELETE FROM academic_actions');
    await rejected(db, '42501', 'UPDATE group_invites SET created_by=created_by');
    await rejected(db, '42501', 'UPDATE workspace_invitations SET display_name=display_name');
    await scope(db, teacher);
    assert.equal((await db.query('SELECT id FROM academic_actions WHERE request_key=$1',[keys[2]])).rowCount, 0);
    await rejected(db, '42501', write, [admin.workspace_id, admin.member_id, randomUUID()]);
  }));
