import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { apiDir, compose, localUrls, run } from '../../apps/api/scripts/local-db.mjs';

const { Client } = createRequire(join(apiDir, 'package.json'))('pg');

// Apply real migrations in an empty, disposable database on the test container.
// No pre-existing users, memberships, invitation codes or sessions are copied.
export async function withAccountDatabase(verify, beforeDeploy) {
  const db = 'afterbell_account_' + randomUUID().replaceAll('-', '');
  const urls = localUrls('test', db);
  const exec = (...args) => compose(['exec', '-T', 'db-test', ...args]);
  exec('createdb', '-U', 'postgres', '-T', 'template0', db);
  try {
    exec('psql', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-c', [
      'REVOKE ALL ON DATABASE ' + db + ' FROM PUBLIC',
      'GRANT CONNECT ON DATABASE ' + db + ' TO afterbell_app, afterbell_migrator, afterbell_auditor',
      'REVOKE ALL ON SCHEMA public FROM PUBLIC',
      'GRANT USAGE, CREATE ON SCHEMA public TO afterbell_migrator',
      'GRANT USAGE ON SCHEMA public TO afterbell_app, afterbell_auditor',
    ].join(';'));
    // The compatibility drill populates an actual previous-version DB before deploy.
    if (beforeDeploy) await beforeDeploy(urls);
    run(process.execPath, [join(apiDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
      env: { ...process.env, MIGRATION_DATABASE_URL: urls.MIGRATION_DATABASE_URL, CHECKPOINT_DISABLE: '1' },
    });

    const invite = randomBytes(24).toString('hex');
    const client = new Client({ connectionString: urls.MIGRATION_DATABASE_URL });
    await client.connect();
    try {
      await client.query(`
        WITH school AS (INSERT INTO schools (name) VALUES ('联网体验学校') RETURNING id),
        space AS (INSERT INTO workspaces (school_id) SELECT id FROM school RETURNING id)
        INSERT INTO workspace_invitations (token_hash, workspace_id, role, number, expires_at)
          SELECT $1, id, 'student', 'B0001', now() + interval '1 hour' FROM space
      `, [createHash('sha256').update(invite).digest('hex')]);
      await verify(urls.DATABASE_URL, invite, client);
    } finally {
      await client.end();
    }
  } finally {
    // Only the database successfully created above is ever passed to dropdb.
    exec('dropdb', '-U', 'postgres', db);
  }
}

// Playwright CLI and the mock SMS sender run in separate processes. The inbox
// exists only on this disposable loopback preview, never in the app or API.
export function testInbox(invite, passwords) {
  const messages = new Map([['invite', invite], ...Object.entries(passwords)]);
  return {
    async sendSms(phone, code, purpose) {
      messages.set(purpose + ':' + phone, code);
    },
    plugin: {
      name: 'browser-test-inbox',
      configurePreviewServer(server) {
        server.middlewares.use('/__browser-inbox', (req, res) => {
          res.setHeader('Cache-Control', 'no-store');
          // Only Playwright's out-of-page APIRequestContext should reach this.
          const key = req.headers['x-test-inbox'];
          if (req.method !== 'POST' || req.headers.origin || req.headers['sec-fetch-site'] ||
              req.socket.remoteAddress !== '127.0.0.1' || !messages.has(key)) {
            res.writeHead(404).end();
            return;
          }
          const message = messages.get(key);
          messages.delete(key);
          res.end(String(message));
        });
      },
    },
  };
}
