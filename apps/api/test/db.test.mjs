import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import {
  checkVisible, expectedCourses, first, readVisible, second, verifyIsolation, withContext,
} from './db-checks.mjs';

const courseInsert = `
  INSERT INTO public.courses (workspace_id, created_by_member_id, code, name)
  VALUES ($1, $2, 'P01-WRITE', '测试课程') RETURNING workspace_id
`;

async function connectTest(t, key, expectedRole) {
  const uri = new URL(process.env[key]);
  assert.ok(['127.0.0.1', '[::1]', 'localhost'].includes(uri.hostname), 'Local test host required');
  assert.equal(uri.pathname, '/afterbell_test');
  assert.equal(uri.username, expectedRole);
  const client = new pg.Client({ connectionString: uri.href, connectionTimeoutMillis: 5000 });
  t.after(() => client.end());
  await client.connect();
  const { rows } = await client.query('SELECT current_database() AS db, current_user AS actor');
  assert.deepEqual(rows[0], { db: 'afterbell_test', actor: expectedRole });
  return client;
}

async function seedFixtures(owner) {
  await owner.query('BEGIN');
  try {
    for (const [i, ids] of [first, second].entries()) {
      await owner.query(
        'INSERT INTO public.users (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [ids.user, '联调成员' + (i + 1)],
      );
      await owner.query(
        'INSERT INTO public.schools (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [ids.school, ['铃后示范大学', '晴川理工学院'][i]],
      );
      await owner.query(
        'INSERT INTO public.workspaces (id, school_id) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [ids.workspace, ids.school],
      );
      await owner.query(
        `INSERT INTO public.workspace_members (id, workspace_id, user_id)
         VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [ids.member, ids.workspace, ids.user],
      );
      await owner.query(
        `INSERT INTO public.courses (id, workspace_id, created_by_member_id, code, name)
         VALUES ($1, $2, $3, 'EE101', '电路原理') ON CONFLICT (id) DO NOTHING`,
        [ids.course, ids.workspace, ids.member],
      );
    }
    await owner.query('COMMIT');
  } catch (error) {
    await owner.query('ROLLBACK');
    throw error;
  }
}

test('P01 local PostgreSQL', async (t) => {
  const owner = await connectTest(t, 'MIGRATION_DATABASE_URL', 'afterbell_migrator');
  const app = await connectTest(t, 'DATABASE_URL', 'afterbell_app');
  const audit = await connectTest(t, 'AUDIT_DATABASE_URL', 'afterbell_auditor');

  await t.test('fixture can be loaded twice and both schools can use EE101', async () => {
    await seedFixtures(owner);
    await seedFixtures(owner);
    const { rows } = await audit.query('SELECT code, name FROM public.courses WHERE id=ANY($1) ORDER BY id',
      [[first.course, second.course]]);
    assert.deepEqual(rows, Array(2).fill({ code: 'EE101', name: '电路原理' }));
  });

  await t.test('RLS denies missing or mismatched context and clears on commit and rollback', async () => {
    await verifyIsolation(app, audit);
  });

  await t.test('negative control: the isolation check catches a cross-school course', async () => {
    const valid = await withContext(app, first, readVisible);
    const courses = await expectedCourses(audit, first.workspace);
    checkVisible(valid, [first], [first], courses);
    const leaked = { ...valid, courses: [...valid.courses, second.course] };
    assert.throws(() => checkVisible(leaked, [first], [first], courses),
      { code: 'ERR_ASSERTION', message: /Workspace visibility/ });
  });

  await t.test('a second membership authorizes only its active interval', async () => {
    // Change only this disposable link, never either school's baseline membership.
    const { rows: [link] } = await owner.query(
      'INSERT INTO public.workspace_members (workspace_id, user_id) VALUES ($1, $2) RETURNING id',
      [second.workspace, first.user],
    );
    const visiting = { ...second, user: first.user, member: link.id };
    try {
      checkVisible(await withContext(app, visiting, readVisible), [first], [visiting],
        await expectedCourses(audit, visiting.workspace));
      for (const [active, start, end] of [
        [false, '-1 day', '1 day'], [true, '-2 days', '-1 day'], [true, '1 day', '2 days'],
      ]) {
        await owner.query(`
          UPDATE public.workspace_members SET active = $2,
            valid_from = now() + $3::interval, valid_until = now() + $4::interval
          WHERE id = $1
        `, [link.id, active, start, end]);
        checkVisible(await withContext(app, visiting, readVisible), [first], []);
        await assert.rejects(withContext(app, visiting, c =>
          c.query(courseInsert, [visiting.workspace, visiting.member])), { code: '42501' });
      }
    } finally {
      await owner.query('DELETE FROM public.workspace_members WHERE id = $1', [link.id]);
    }
  });

  await t.test('application has no DDL or membership management, auditor cannot write', async () => {
    await assert.rejects(withContext(app, first, c =>
      c.query('ALTER TABLE public.courses ADD COLUMN must_fail boolean')), { code: '42501' });
    await assert.rejects(withContext(app, first, c =>
      c.query('UPDATE public.workspace_members SET active = false')), { code: '42501' });
    await assert.rejects(withContext(audit, first, c =>
      c.query(courseInsert, [first.workspace, first.member])), { code: /^(42501|25006)$/ });
  });

  await t.test('only an active member can write a course in the selected workspace', async () => {
    const ok = await withContext(app, first, c =>
      c.query(courseInsert, [first.workspace, first.member]));
    assert.deepEqual(ok.rows, [{ workspace_id: first.workspace }]);
    for (const context of [first, { ...first, workspace: second.workspace }, { ...second, user: '' }]) {
      await assert.rejects(withContext(app, context, c =>
        c.query(courseInsert, [second.workspace, second.member])), { code: '42501' });
    }
  });

  await t.test('cross-workspace creator FK rejects even a migration-owner write', async () => {
    await assert.rejects(withContext(owner, first, c =>
      c.query(courseInsert, [first.workspace, second.member])), { code: '23503' });
  });

  await t.test('personal workspace and school identity constraints', async () => {
    await withContext(owner, first, c => c.query(
      'INSERT INTO public.workspaces (owner_id) VALUES ($1)', [first.user]));
    await assert.rejects(withContext(owner, first, c =>
      c.query('INSERT INTO public.workspaces DEFAULT VALUES')), { code: '23514' });
    await assert.rejects(withContext(owner, first, c => c.query(
      'INSERT INTO public.workspaces (owner_id, school_id) VALUES ($1, $2)',
      [first.user, first.school])), { code: '23514' });
    await assert.rejects(withContext(owner, first, c => c.query(
      'INSERT INTO public.workspace_members (workspace_id, user_id) VALUES ($1, $2)',
      [first.workspace, first.user])), { code: '23505' });
  });
});

test('P02 authorization tables and school entry', async (t) => {
  const owner = await connectTest(t, 'MIGRATION_DATABASE_URL', 'afterbell_migrator');
  const app = await connectTest(t, 'DATABASE_URL', 'afterbell_app');
  const audit = await connectTest(t, 'AUDIT_DATABASE_URL', 'afterbell_auditor');

  await t.test('auditors cannot read secrets or enroll users, application cannot grant its own roles', async () => {
    for (const table of ['auth_identities', 'credentials', 'sessions', 'login_events', 'sms_challenges',
      'user_consents', 'deletion_requests', 'workspace_invitations', 'member_roles']) {
      await assert.rejects(audit.query('SELECT 1 FROM public.' + table + ' LIMIT 0'), { code: '42501' });
    }
    await assert.rejects(audit.query('SELECT auth_personal($1)', [first.user]), { code: '42501' });
    await assert.rejects(app.query('INSERT INTO member_roles DEFAULT VALUES'), { code: '42501' });
    // P03 permits an authenticated school administrator to manage invitations.
    // Both missing and incomplete context must still hide all rows.
    const readInvitations = c => c.query('SELECT 1 FROM workspace_invitations');
    assert.equal((await readInvitations(app)).rowCount, 0);
    assert.equal((await withContext(app, first, readInvitations)).rowCount, 0);
    await assert.rejects(app.query('DELETE FROM login_events WHERE false'), { code: '42501' });
  });

  await t.test('a school invitation has a lifetime and a single use, personal enrollment is idempotent', async () => {
    const valid = randomUUID();
    const expired = randomUUID();
    await owner.query(`
      INSERT INTO workspace_invitations (token_hash, workspace_id, role, number, expires_at)
      VALUES ($1, $3, 'student', $4, now() + interval '5 minutes'),
             ($2, $3, 'student', $4, now() - interval '5 minutes')`, [valid, expired, first.workspace, randomUUID()]);
    try {
      await app.query('BEGIN');
      const { rows: [{ uid }] } = await app.query("SELECT auth_register('临时试用') AS uid");
      const spaces = () => app.query('SELECT * FROM auth_members($1)', [uid]);
      const personal = async () => (await app.query('SELECT auth_personal($1) AS id', [uid])).rows[0].id;
      const join = async key => (await app.query('SELECT auth_join($1,$2) AS id', [uid, key])).rows[0].id;
      assert.equal((await spaces()).rowCount, 0);
      assert.equal(await join(expired), null);
      const member = await personal();
      assert.ok(member);
      assert.equal(await personal(), member);
      assert.ok(await join(valid));
      assert.equal(await join(valid), null);
      const { rows } = await spaces();
      assert.equal(rows.length, 2);
      assert.ok(rows.some(r => r.role === 'teacher' && r.member_id === member && r.number));
      assert.ok(rows.some(r => r.role === 'student' && r.workspace_id === first.workspace));
    } finally {
      await app.query('ROLLBACK');
      await owner.query('DELETE FROM workspace_invitations WHERE token_hash IN ($1, $2)', [valid, expired]);
    }
  });

  await t.test('a session cannot select another user’s membership, revoked roles clear session scope', async () => {
    await owner.query('BEGIN');
    try {
      await owner.query(`
        INSERT INTO member_roles (member_id, workspace_id, role, number) VALUES ($1, $2, 'student', $3)`,
      [first.member, first.workspace, randomUUID()]);
      const create = (user) => owner.query(`
        INSERT INTO sessions (user_id, token_hash, member_id, role, device, personal, expires_at)
        VALUES ($1, $2, $3, 'student', 'PC', false, now() + interval '1 hour') RETURNING id`,
      [user, randomUUID(), first.member]);
      await owner.query('SAVEPOINT mismatch');
      await assert.rejects(create(second.user), { code: '23503' });
      await owner.query('ROLLBACK TO mismatch');
      const { rows: [{ id }] } = await create(first.user);
      const active = async () => (await owner.query('SELECT * FROM auth_members($1)', [first.user])).rowCount;
      assert.equal(await active(), 1);
      await owner.query('UPDATE workspace_members SET active = false WHERE id = $1', [first.member]);
      assert.equal(await active(), 0);
      await owner.query('DELETE FROM member_roles WHERE member_id = $1', [first.member]);
      const { rows } = await owner.query('SELECT member_id, role FROM sessions WHERE id = $1', [id]);
      assert.deepEqual(rows, [{ member_id: null, role: null }]);
    } finally {
      await owner.query('ROLLBACK');
    }
  });
});
