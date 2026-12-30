import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, openSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { compose, localDir } from './local-db.mjs';

export const academicTables = [
  'terms', 'admin_classes', 'class_members', 'course_offerings', 'teaching_groups',
  'teaching_assignments', 'enrollments', 'group_invites', 'academic_actions', 'lesson_rosters',
];
export const lessonTables = [
  'lessons', 'lesson_groups', 'lesson_members', 'attendance', 'attendance_changes',
  'lesson_receipts', 'lesson_events', 'checkin_limits',
];
export const activityTables = [
  'activities', 'responses', 'response_versions', 'score_entries', 'lesson_feedback',
  'lesson_questions', 'question_votes', 'lesson_recaps', 'lesson_bookmarks',
];
export const materialTables = [
  'files', 'materials', 'resource_versions', 'resource_grants',
  'material_bookmarks', 'material_actions', 'material_access',
];
export const paperTables = [
  'paper_versions', 'question_versions', 'assignments', 'assignment_targets', 'assignment_recipients',
  'answer_drafts', 'answer_files', 'submission_attempts', 'paper_actions',
];
export const gradeTables = ['reviews', 'grade_rules', 'grade_records', 'grade_exports', 'grade_actions', 'grade_preferences'];
export const communityTables = [
  'community_actions', 'mail_teams', 'mail_participants', 'mail_messages', 'mail_states',
  'research_projects', 'research_slots', 'research_bookings', 'research_questions', 'research_responses', 'research_votes',
  'preference_versions', 'support_votes', 'support_tickets', 'support_actions',
];
export const agentTables = ['agent_actions', 'agent_memories', 'agent_runs', 'agent_approvals', 'agent_weekly_schedules', 'agent_weekly_runs'];
const indexedTables = [...lessonTables, ...activityTables, ...materialTables, ...paperTables, ...gradeTables, ...communityTables, ...agentTables];
export const inventoryTables = [...academicTables, ...indexedTables, 'workspace_invitations'];

export async function academicInventory(migration) {
  // Verify the bytes separately. Never serialize bytea as JSON or pass the
  // contents through the test process. The fingerprint includes the verified hash.
  const invalid = await migration.query(`
    SELECT FROM public.files
     WHERE byte_size <> octet_length(content) OR sha256 <> encode(sha256(content), 'hex') LIMIT 1
  `);
  assert.equal(invalid.rowCount, 0, 'File size or SHA-256 mismatch');
  // Aggregate only fixed-length row hashes, even for long extracted text.
  const counts = {}, fingerprints = {};
  for (const table of inventoryTables) {
    const order = table === 'lesson_receipts' ? 'r.workspace_id,r.member_id,r.request_key' : 'r.id';
    const source = table === 'files'
      ? '(SELECT id, workspace_id, owner_id, filename, format, byte_size, sha256, created_at FROM public.files)'
      : 'public.' + table;
    const { rows: [row] } = await migration.query(`
      SELECT count(*)::int AS total,
        encode(sha256(coalesce(string_agg(sha256(convert_to(to_jsonb(r)::text, 'UTF8')),
                                         ''::bytea ORDER BY ${order}), ''::bytea)), 'hex') AS fingerprint
      FROM ${source} r
    `);
    if (table !== 'workspace_invitations') counts[table] = row.total;
    fingerprints[table] = row.fingerprint;
  }
  const { rows: foreignKeys } = await migration.query(`
    SELECT rel.relname, k.conname, k.convalidated, pg_get_constraintdef(k.oid) AS definition
      FROM pg_constraint k JOIN pg_class rel ON rel.oid=k.conrelid
     WHERE k.contype='f' AND rel.relnamespace='public'::regnamespace
       AND (rel.relname=ANY($1::text[]) OR k.conname='workspace_invitations_workspace_id_class_id_fkey')
     ORDER BY rel.relname, k.conname
  `, [[...academicTables, ...indexedTables]]);
  assert.equal(foreignKeys.filter(key => lessonTables.includes(key.relname)).length, 13);
  assert.equal(foreignKeys.filter(key => activityTables.includes(key.relname)).length, 12);
  assert.equal(foreignKeys.filter(key => materialTables.includes(key.relname)).length, 14);
  assert.equal(foreignKeys.filter(key => paperTables.includes(key.relname)).length, 14);
  assert.equal(foreignKeys.filter(key => gradeTables.includes(key.relname)).length, 12);
  assert.equal(foreignKeys.filter(key => communityTables.includes(key.relname)).length, 27);
  assert.equal(foreignKeys.filter(key => agentTables.includes(key.relname)).length, 8);
  assert.equal(foreignKeys.length, 16 + 13 + 12 + 14 + 14 + 12 + 27 + 8);
  assert.ok(foreignKeys.every(key => key.convalidated && key.definition.startsWith('FOREIGN KEY (workspace_id')));
  const { rows: lessonIndexes } = await migration.query(`
    SELECT tablename, indexname, indexdef FROM pg_indexes
    WHERE schemaname='public' AND tablename=ANY($1::text[]) ORDER BY tablename,indexname
  `, [indexedTables]);
  assert.ok(lessonIndexes.some(index => index.indexname === 'active_lesson_group' &&
    index.indexdef.includes('UNIQUE INDEX') && index.indexdef.includes('closed_at IS NULL')));
  assert.ok(lessonIndexes.some(index => index.indexname === 'open_activity_per_kind' &&
    index.indexdef.includes('UNIQUE INDEX') && index.indexdef.includes('closed_at IS NULL')));
  assert.ok(lessonIndexes.some(index => index.indexname === 'resource_grants_workspace_id_material_id_group_id_key' &&
    index.indexdef.includes('UNIQUE INDEX') && index.indexdef.includes('NULLS NOT DISTINCT')));
  for (const name of [
    'assignments_workspace_id_version_id_key', 'assignment_recipients_workspace_id_target_id_member_id_key',
    'answer_draft_slot', 'submission_attempts_workspace_id_recipient_id_attempt_key',
    'reviews_workspace_id_submission_id_revision_key', 'grade_actions_workspace_id_member_id_request_key_key',
    'grade_records_workspace_id_group_id_member_id_revision_key', 'grade_rules_workspace_id_group_id_revision_key',
    'paper_actions_workspace_id_member_id_request_key_key',
    'community_actions_workspace_id_member_id_request_key_key', 'mail_messages_workspace_id_thread_seq_key',
    'agent_actions_workspace_id_member_id_request_key_key', 'agent_runs_workspace_id_member_id_request_key_key',
    'weekly_run_occurrence', 'weekly_one_open',
    'research_booking_active', 'preference_versions_workspace_id_member_id_revision_key',
  ]) {
    assert.ok(lessonIndexes.some(index => index.indexname === name && index.indexdef.includes('UNIQUE INDEX')),
      'Missing uniqueness check: ' + name);
  }
  const { rows: [grantCheck] } = await migration.query(`
    SELECT pg_get_triggerdef(oid) AS trigger, pg_get_functiondef(tgfoid) AS definition
      FROM pg_trigger
     WHERE tgrelid = 'public.resource_grants'::regclass AND tgname = 'check_material_grant' AND tgenabled = 'O'
  `);
  assert.ok(grantCheck, 'Missing material grant scope check');
  const { rows: paperChecks } = await migration.query(`
    SELECT t.tgname, pg_get_triggerdef(t.oid) AS trigger, pg_get_functiondef(t.tgfoid) AS definition
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
     WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1::text[])
       AND NOT t.tgisinternal AND t.tgenabled='O'
       AND NOT has_function_privilege('afterbell_app', t.tgfoid, 'EXECUTE')
       AND NOT has_function_privilege('afterbell_auditor', t.tgfoid, 'EXECUTE')
     ORDER BY t.tgname
  `, [paperTables]);
  assert.deepEqual(paperChecks.map(t => t.tgname), ['check_answer_owner', 'check_draft_files', 'check_recipient_group']);
  return { counts, fingerprints, foreignKeys, lessonIndexes, grantCheck, paperChecks };
}

// Restrict both drills to the test container and a fresh, locally named target.
// Keep the standard test backup. Dispose of the isolated scenario's temporary copy.
export async function withTestRestore(source, verify) {
  const persistent = source === 'afterbell_test';
  if (!persistent && !/^afterbell_account_[a-f0-9]{32}$/.test(source)) {
    throw Error('Only local test databases can be backed up here');
  }
  const restored = 'afterbell_restore_' + randomUUID().replaceAll('-', '');
  const execution = ['exec', '-T', 'db-test'];
  const dir = join(localDir, 'backups');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const dump = join(dir, restored + '.dump');
  const output = openSync(dump, 'wx', 0o600);
  try {
    try {
      compose([...execution, 'pg_dump', '-U', 'postgres', '-Fc', '-d', source],
        { stdio: ['ignore', output, 'inherit'] });
    } finally {
      closeSync(output);
    }
    const bytes = statSync(dump).size;
    assert.ok(bytes > 0);
    compose([...execution, 'createdb', '-U', 'postgres', '-T', 'template0', restored]);
    try {
      compose([...execution, 'psql', '-U', 'postgres', '-d', restored, '-v', 'ON_ERROR_STOP=1', '-c',
        'REVOKE ALL ON DATABASE ' + restored + ' FROM PUBLIC; GRANT CONNECT ON DATABASE ' +
          restored + ' TO afterbell_app, afterbell_migrator, afterbell_auditor']);
      const input = openSync(dump, 'r');
      try {
        compose([...execution, 'pg_restore', '-U', 'postgres', '--single-transaction', '-d', restored],
          { stdio: [input, 'inherit', 'inherit'] });
      } finally {
        closeSync(input);
      }
      await verify(restored);
      return { bytes, restored, dump };
    } finally {
      // Reached only if this invocation successfully created the unique target.
      compose([...execution, 'dropdb', '-U', 'postgres', restored]);
    }
  } finally {
    if (!persistent) unlinkSync(dump);
  }
}
