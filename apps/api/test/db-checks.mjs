import assert from 'node:assert/strict';

// P01 fixtures are database rows only. They have no credentials or login sessions.
function schoolFixture(n) {
  const id = (kind) => kind + '0000000-0000-4000-8000-00000000000' + n;
  return { user: id(1), school: id(2), workspace: id(3), member: id(4), course: id(5) };
}

export const first = schoolFixture(1);
export const second = schoolFixture(2);

export async function withContext(client, identity, operation, { persist = false } = {}) {
  await client.query('BEGIN');
  try {
    await client.query(
      `SELECT set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true),
              set_config('app.member_id', $3, true), set_config('app.role', $4, true)`,
      [identity.user, identity.workspace, identity.member ?? '', identity.role ?? ''],
    );
    const result = await operation(client);
    await client.query(persist ? 'COMMIT' : 'ROLLBACK');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

const visibilitySql = `
  SELECT ARRAY(SELECT id FROM public.users ORDER BY id) AS users,
         ARRAY(SELECT id FROM public.schools ORDER BY id) AS schools,
         ARRAY(SELECT id FROM public.workspaces ORDER BY id) AS workspaces,
         ARRAY(SELECT id FROM public.workspace_members ORDER BY id) AS members,
         ARRAY(SELECT id FROM public.courses ORDER BY id) AS courses
`;

// P01's courses policy exposes the whole workspace catalog. Use an independent
// auditor's scope as the exact expected set, including courses added by P03.
export async function expectedCourses(audit, workspace) {
  const { rows } = await audit.query('SELECT id FROM courses WHERE workspace_id=$1 ORDER BY id', [workspace]);
  return rows.map(row => row.id);
}

export function checkVisible(rows, profiles, spaces, courses = []) {
  assert.deepEqual(rows, {
    users: profiles.map(p => p.user),
    schools: spaces.map(p => p.school),
    workspaces: spaces.map(p => p.workspace),
    members: spaces.map(p => p.member),
    courses,
  }, 'Workspace visibility differs from expected fixture scope');
}

export async function readVisible(client) {
  return (await client.query(visibilitySql)).rows[0];
}

// This same read-only check runs against the original test database and its restored copy.
export async function verifyIsolation(app, audit) {
  for (const [connection, role] of [[app, 'afterbell_app'], [audit, 'afterbell_auditor']]) {
    const { rows } = await connection.query(`
      SELECT current_user AS actor, rolsuper, rolbypassrls,
        has_schema_privilege('public', 'CREATE') AS can_create,
        pg_has_role('afterbell_migrator', 'MEMBER') AS is_migrator,
        row_security_active('public.courses') AS active
      FROM pg_roles WHERE rolname = current_user
    `);
    assert.deepEqual(rows[0], {
      actor: role, rolsuper: false, rolbypassrls: false,
      can_create: false, is_migrator: false, active: true,
    });
  }

  // The audit view includes the P02 users and P03 teaching data.
  const visible = await readVisible(audit);
  for (const fixture of [first, second]) {
    for (const [kind, id] of Object.entries(fixture)) {
      assert.ok(visible[kind + 's'].includes(id), 'Missing P01 fixture in audit view: ' + kind);
    }
  }
  checkVisible(await readVisible(app), [], []);
  for (const user of [first, second]) {
    const other = user === first ? second : first;
    const courses = await expectedCourses(audit, user.workspace);
    assert.ok(courses.includes(user.course));
    checkVisible(await withContext(app, user, readVisible, { persist: true }), [user], [user], courses);
    checkVisible(await readVisible(app), [], []);
    const invalid = { ...user, workspace: other.workspace };
    checkVisible(await withContext(app, invalid, readVisible), [user], []);
    checkVisible(await readVisible(app), [], []);
  }
}
