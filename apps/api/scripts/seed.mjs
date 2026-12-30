import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { seedAcademics, seedPeople } from './local-fixtures.mjs';
import { localDir, localUrls } from './local-db.mjs';

const [target, optIn, option, ...extra] = process.argv.slice(2);
if (!['dev', 'test'].includes(target) || optIn !== '--enable-local-fixtures' ||
    (option !== undefined && option !== '--new-invite') || extra.length) {
  throw Error('Expected dev or test, --enable-local-fixtures and optionally --new-invite.');
}
if (process.env.NODE_ENV && process.env.NODE_ENV !== (target === 'dev' ? 'development' : 'test')) {
  throw Error('Fixture target and NODE_ENV must match a local development or test database.');
}
const urls = localUrls(target);
if (Object.entries(urls).some(([key, url]) => process.env[key] && process.env[key] !== url)) {
  throw Error('Refusing to seed with an external database configuration.');
}
const db = new pg.Client({ connectionString: urls.MIGRATION_DATABASE_URL, connectionTimeoutMillis: 5000 });
const accountsFile = join(localDir, target + '-accounts.json');
const invitationFile = join(localDir, target + '-invitation.txt');
const digest = (value) => createHash('sha256').update(value).digest('hex');

function privateWrite(file, value) {
  const temporary = file + '.' + randomUUID();
  writeFileSync(temporary, value + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(temporary, file);
}

async function issueInvite() {
  if (existsSync(invitationFile)) {
    const previous = readFileSync(invitationFile, 'utf8').trim();
    await db.query(`
      UPDATE workspace_invitations SET expires_at = now()
       WHERE token_hash = $1 AND workspace_id = $2 AND used_at IS NULL AND expires_at > now()`,
    [digest(previous), '30000000-0000-4000-8000-000000000001']);
  }
  const invite = randomBytes(24).toString('base64url');
  await db.query(`
    INSERT INTO workspace_invitations (token_hash, workspace_id, role, number, expires_at)
    VALUES ($1, $2, 'student', $3, now() + interval '24 hours')`,
  [digest(invite), '30000000-0000-4000-8000-000000000001', 'L' + randomBytes(6).toString('hex')]);
  privateWrite(invitationFile, invite);
}

try {
  await db.connect();
  const { rows: [actual] } = await db.query('SELECT current_database() AS db, current_user AS actor');
  if (actual.db !== 'afterbell_' + target || actual.actor !== 'afterbell_migrator') throw Error('Unexpected database');
  await db.query('BEGIN');
  await db.query("SELECT pg_advisory_xact_lock(hashtext('afterbell-local-seed'))");
  const initialized = await seedPeople(db);
  const academics = await seedAcademics(db);
  if (initialized) privateWrite(accountsFile, JSON.stringify(initialized, null, 2));
  else if (!existsSync(accountsFile)) throw Error('Existing credentials must be recovered separately');
  if (initialized || option === '--new-invite') await issueInvite();
  await db.query('COMMIT');
  console.log(initialized ? 'Initialized 10 fictional accounts.' : 'Existing account credentials and memberships unchanged.');
  console.log(academics ? 'Initialized fictional teaching groups, assignments and enrolments.' : 'Existing academic fixtures unchanged.');
  console.log('Local account file:', accountsFile);
  console.log('Local invitation file:', invitationFile);
} catch {
  await db.query('ROLLBACK').catch(() => {});
  // Do not print database errors with bind parameters or credential material.
  console.error('Local fixture setup failed. Verify migrations, target, account files and fixture identities.');
  process.exitCode = 1;
} finally {
  await db.end();
}
