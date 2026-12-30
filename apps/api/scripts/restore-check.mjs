import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { localUrls, root } from './local-db.mjs';
import {
  academicInventory, academicTables, inventoryTables, lessonTables, activityTables, materialTables, paperTables, gradeTables, communityTables, agentTables,
  withTestRestore,
} from './test-restore.mjs';
import { first, second, verifyIsolation, withContext } from '../test/db-checks.mjs';

// This drill always creates a new database on the test cluster. No caller-supplied
// database names, dump paths, administrative credentials or --clean restores.
const source = 'afterbell_test';
const pilotTables = ['qr_login_challenges','privacy_choices','pilot_access_events'];
const start = Date.now();
const guardedFunctions = [
  'agent_weekly_tick', 'auth_members', 'auth_register', 'auth_join', 'auth_personal', 'academic_scope',
  'academic_directory', 'academic_finish_join', 'academic_invite_space', 'academic_add_student',
];

// Repeat the application-role check after restoration. No WHERE clause in
// the application's read: its school must be enforced by the actual policies.
async function verifyTeachingScope(app, audit) {
  const visible = async db => (await db.query('SELECT id FROM teaching_groups ORDER BY id')).rows;
  assert.deepEqual(await visible(app), []);
  for (const school of [first, second]) {
    const { rows: [actor] } = await app.query(`
      SELECT a.user_id AS "user", m.member_id AS member, m.workspace_id AS workspace, m.role
        FROM auth_identities a CROSS JOIN LATERAL auth_members(a.user_id) m
       WHERE a.kind='account' AND m.workspace_id=$1 AND m.role='student' AND m.number='20240103'
    `, [school.workspace]);
    assert.ok(actor, 'Missing active P03 student');
    const expected = await audit.query('SELECT id FROM teaching_groups WHERE workspace_id=$1 ORDER BY id',
      [school.workspace]);
    assert.ok(expected.rowCount, 'Missing P03 teaching groups');
    assert.deepEqual(await withContext(app, actor, visible), expected.rows);
    assert.deepEqual(await withContext(app, { ...actor, role: 'admin' }, visible), []);
    assert.deepEqual(await visible(app), []);
  }
}

async function verifyLessonScope(app, audit, migration) {
  const visible = async db => (await db.query('SELECT id FROM lessons ORDER BY id')).rows;
  assert.deepEqual(await visible(app), []);
  await assert.rejects(audit.query('SELECT code_nonce FROM lessons'), { code: '42501' });
  await assert.rejects(audit.query('SELECT * FROM lesson_receipts'), { code: '42501' });
  for (const table of [...activityTables, ...materialTables, ...paperTables, ...gradeTables, ...communityTables, ...agentTables]) {
    await assert.rejects(audit.query(`SELECT * FROM ${table} LIMIT 0`), { code: '42501' });
    assert.equal((await app.query(`SELECT FROM ${table} LIMIT 1`)).rowCount, 0);
  }
  for (const school of [first, second]) {
    const { rows: [actor] } = await app.query(`
      SELECT a.user_id AS "user", m.member_id AS member, m.workspace_id AS workspace, m.role
        FROM auth_identities a CROSS JOIN LATERAL auth_members(a.user_id) m
       WHERE a.kind='account' AND m.workspace_id=$1 AND m.role='teacher'
       ORDER BY m.member_id LIMIT 1
    `, [school.workspace]);
    assert.ok(actor, 'Missing P04 teacher');
    const expected = await audit.query('SELECT id FROM lessons WHERE workspace_id=$1 ORDER BY id',
      [school.workspace]);
    assert.deepEqual(await withContext(app, actor, visible), expected.rows);
    assert.deepEqual(await withContext(app, { ...actor, role: 'admin' }, visible), []);
    assert.deepEqual(await visible(app), []);
    // The auditor cannot read files, grants or papers. Check both completeness
    // and isolation without returning identifiers or file contents.
    for (const table of [...materialTables, ...paperTables, ...gradeTables, ...communityTables, ...agentTables]) {
      const { rows: [expected] } = await migration.query(`SELECT count(*) FROM ${table} WHERE workspace_id=$1${agentTables.includes(table) ? " AND member_id=$2" : ""}`,
        agentTables.includes(table) ? [school.workspace,actor.member] : [school.workspace]);
      const { rows: [actual] } = await withContext(app, actor, db => db.query(`
        SELECT count(*), count(*) FILTER (WHERE workspace_id <> $1) AS foreign_rows FROM ${table}
      `, [school.workspace]));
      assert.deepEqual(actual, { count: expected.count, foreign_rows: '0' }, 'Incorrect scope for ' + table);
    }
  }
}

async function inspect(database) {
  const urls = localUrls('test', database);
  const [app, audit, migration] = [urls.DATABASE_URL, urls.AUDIT_DATABASE_URL, urls.MIGRATION_DATABASE_URL]
    .map(connectionString => new pg.Client({ connectionString, connectionTimeoutMillis: 5000 }));
  try {
    for (const client of [app, audit, migration]) await client.connect();
    await verifyIsolation(app, audit);
    await verifyTeachingScope(app, audit);
    await verifyLessonScope(app, audit, migration);
    const { rows: versions } = await migration.query(`
      SELECT migration_name, checksum FROM public._prisma_migrations
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name
    `);
    assert.ok(versions.length);
    const { rows: [teaching] } = await audit.query(`
      SELECT (SELECT count(*)::int FROM users) AS users,
             (SELECT count(*)::int FROM schools) AS schools,
             (SELECT count(*)::int FROM workspaces) AS workspaces,
             (SELECT count(*)::int FROM workspace_members) AS members,
             (SELECT count(*)::int FROM courses) AS courses
    `);
    // Do not grant the auditor access to auth data or write identifiers, phone
    // numbers, credential material or verification challenges into the report.
    const { rows: [authentication] } = await migration.query(`
      SELECT (SELECT count(*)::int FROM auth_identities) AS identities,
             (SELECT count(*)::int FROM credentials) AS credentials,
             (SELECT count(*)::int FROM member_roles) AS roles,
             (SELECT count(*)::int FROM workspace_invitations) AS invitations,
             (SELECT count(*)::int FROM sessions) AS sessions,
             (SELECT count(*)::int FROM login_events) AS login_events,
             (SELECT count(*)::int FROM user_consents) AS consents,
             (SELECT count(*)::int FROM sms_challenges) AS sms_challenges,
             (SELECT count(*)::int FROM deletion_requests) AS deletion_requests
    `);
    const academics = await academicInventory(migration);
    const counts = { ...teaching, ...authentication, ...academics.counts };
    for (const table of pilotTables) {
      counts[table] = (await migration.query('SELECT count(*)::int AS n FROM public.'+table)).rows[0].n;
      await assert.rejects(audit.query('SELECT FROM public.'+table+' LIMIT 0'),{code:'42501'});
    }
    assert.equal((await app.query('SELECT FROM privacy_choices LIMIT 1')).rowCount,0);
    await assert.rejects(app.query('SELECT FROM pilot_access_events LIMIT 1'),{code:'42501'});
    const { rows:[pilot] }=await migration.query(`
      SELECT pg_get_functiondef(p.oid) AS definition,
        has_function_privilege('afterbell_app',p.oid,'EXECUTE') AS executable,
        has_function_privilege('afterbell_auditor',p.oid,'EXECUTE') AS audited,
        ARRAY(SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY indexname) AS indexes,
        ARRAY(SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
          WHERE r.relnamespace='public'::regnamespace AND r.relname=ANY($1) AND c.contype='f' AND c.convalidated
          ORDER BY c.conname) AS links
      FROM pg_proc p WHERE p.oid='public.pilot_access(uuid,integer,text)'::regprocedure`,[pilotTables]);
    assert.ok(!pilot.executable && !pilot.audited && pilot.indexes.length===7 && pilot.links.length===2);
    const { rows: functions } = await audit.query(`
      SELECT proname, pg_get_userbyid(proowner) AS owner, prosecdef AS elevated,
             pg_get_functiondef(p.oid) AS definition,
             has_function_privilege('afterbell_app', p.oid, 'EXECUTE') AS allow_app,
             has_function_privilege('afterbell_auditor', p.oid, 'EXECUTE') AS allow_audit
        FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
       WHERE n.nspname = 'public' AND proname=ANY($1::text[])
       ORDER BY proname
    `, [guardedFunctions]);
    assert.deepEqual(functions.map(f => f.proname).sort(), [...guardedFunctions].sort());
    assert.ok(functions.every(f => f.owner === 'afterbell_migrator' && f.elevated && f.allow_app && !f.allow_audit));
    const { rows: memberships } = await migration.query(`
      SELECT m.user_id, r.workspace_id, r.member_id, r.role FROM member_roles r
        JOIN workspace_members m ON (m.id, m.workspace_id) = (r.member_id, r.workspace_id)
       ORDER BY r.member_id, r.role
    `);
    assert.equal(memberships.length, counts.roles);
    const { rows: links } = await audit.query(`
      SELECT c.id, c.workspace_id, c.code, c.name, m.id AS member, u.id AS owner, s.id AS school
      FROM courses c JOIN workspace_members m ON (m.workspace_id, m.id) = (c.workspace_id, c.created_by_member_id)
      JOIN users u ON u.id = m.user_id JOIN workspaces w ON w.id = m.workspace_id
      LEFT JOIN schools s ON s.id = w.school_id ORDER BY c.id
    `);
    assert.equal(links.length, counts.courses);
    // pg_restore may represent an explicit owner-only grant by the equivalent
    // default ACL (NULL). Compare effective grants, including column updates.
    const { rows: privileges } = await audit.query(`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner) AS owner,
             ARRAY(SELECT grant_row::text FROM unnest(coalesce(c.relacl, acldefault('r', c.relowner))) grant_row
                   ORDER BY grant_row::text) AS acl,
             ARRAY(SELECT a.attname || ':' || grant_row::text
                     FROM pg_attribute a CROSS JOIN LATERAL unnest(a.attacl) grant_row
                    WHERE a.attrelid=c.oid AND NOT a.attisdropped
                    ORDER BY a.attname, grant_row::text) AS column_acl
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname
    `);
    for (const table of [...inventoryTables,'privacy_choices','pilot_access_events']) {
      const acl = privileges.find(p => p.relname === table);
      assert.ok(acl?.relrowsecurity && acl.relforcerowsecurity, 'Missing forced RLS on ' + table);
    }
    return { versions, counts, links, privileges, functions, memberships, pilot,
      fingerprints: academics.fingerprints, foreignKeys: academics.foreignKeys, lessonIndexes: academics.lessonIndexes,
      grantCheck: academics.grantCheck, paperChecks: academics.paperChecks };
  } finally {
    await Promise.all([app.end(), audit.end(), migration.end()]);
  }
}

const expected = await inspect(source);
const { bytes, restored, dump } = await withTestRestore(source, async target => {
  assert.deepEqual(await inspect(target), expected);
  assert.deepEqual(await inspect(source), expected);
});
console.log('Local test backup:', dump);
const report = {
  timestamp: new Date().toISOString(), source, restored, bytes, elapsedMs: Date.now() - start,
  migrations: expected.versions.map(v => v.migration_name), counts: expected.counts,
  relationships: expected.links.length, functions: expected.functions.length,
  pilotForeignKeys: expected.pilot.links.length, pilotIndexes: expected.pilot.indexes.length,
  academicForeignKeys: expected.foreignKeys.filter(key =>
    academicTables.includes(key.relname) || key.relname === 'workspace_invitations').length,
  lessonForeignKeys: expected.foreignKeys.filter(key => lessonTables.includes(key.relname)).length,
  activityForeignKeys: expected.foreignKeys.filter(key => activityTables.includes(key.relname)).length,
  materialForeignKeys: expected.foreignKeys.filter(key => materialTables.includes(key.relname)).length,
  paperForeignKeys: expected.foreignKeys.filter(key => paperTables.includes(key.relname)).length,
  lessonIndexes: expected.lessonIndexes.filter(index => lessonTables.includes(index.tablename)).length,
  activityIndexes: expected.lessonIndexes.filter(index => activityTables.includes(index.tablename)).length,
  materialIndexes: expected.lessonIndexes.filter(index => materialTables.includes(index.tablename)).length,
  paperIndexes: expected.lessonIndexes.filter(index => paperTables.includes(index.tablename)).length,
  gradeForeignKeys: expected.foreignKeys.filter(key => gradeTables.includes(key.relname)).length,
  gradeIndexes: expected.lessonIndexes.filter(index => gradeTables.includes(index.tablename)).length,
  agentForeignKeys: expected.foreignKeys.filter(key => agentTables.includes(key.relname)).length,
  agentIndexes: expected.lessonIndexes.filter(index => agentTables.includes(index.tablename)).length,
  communityForeignKeys: expected.foreignKeys.filter(key => communityTables.includes(key.relname)).length,
  communityIndexes: expected.lessonIndexes.filter(index => communityTables.includes(index.tablename)).length,
  paperTriggers: expected.paperChecks.length,
  filesVerified: expected.counts.files,
  permissions: 'verified', sourceUnchanged: true,
};
const reportDir = join(root, 'output/verification');
mkdirSync(reportDir, { recursive: true });
writeFileSync(join(reportDir, 'restore.json'), JSON.stringify(report, null, 2) + '\n');
console.log(report);
