import { join } from 'node:path';
import { apiDir, compose, initializeSecrets, localDir, localUrls, run } from './local-db.mjs';
import { writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

function migrate(target) {
  initializeSecrets(target);
  compose(['up', '-d', '--wait', '--wait-timeout', '100', target === 'dev' ? 'db' : 'db-test']);
  const { MIGRATION_DATABASE_URL } = localUrls(target);
  const prisma = (...args) => run(process.execPath, [join(apiDir, 'node_modules/prisma/build/index.js'), ...args], {
    env: { ...process.env, MIGRATION_DATABASE_URL, CHECKPOINT_DISABLE: '1' },
  });
  prisma('validate');
  prisma('migrate', 'deploy');
  if (target === 'test') prisma('migrate', 'deploy');
  prisma('migrate', 'status');
  if (target === 'test') {
    prisma('migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code');
  }
}

switch (process.argv[2]) {
  case 'prepare-test':
    migrate('test');
    break;
  case 'up':
    migrate('dev');
    break;
  case 'serve': {
    if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw Error('Local development only.');
    const { bootstrap } = await import('../dist/main.js');
    const { readConfig } = await import('../dist/config.js');
    const config = readConfig({ ...process.env, DATABASE_URL: localUrls('dev').DATABASE_URL });
    if (!config.auth.origin.startsWith('http://127.0.0.1:')) throw Error('Local development origin required.');
    // Local-only outbox. No HTTP endpoint can read this file, even in development.
    config.auth.smsDelivery = 'local';
    config.auth.sendSms = async (phone, code, purpose) => {
      const temp = join(localDir, 'sms-' + randomUUID());
      const message = { to: phone.slice(-4), purpose, code, sentAt: new Date() };
      await writeFile(temp, JSON.stringify(message), { mode: 0o600, flag: 'wx' });
      await rename(temp, join(localDir, 'dev-sms.json'));
    };
    await bootstrap(config);
    break;
  }
  case 'test':
    migrate('test');
    run(process.execPath, ['scripts/seed.mjs', 'test', '--enable-local-fixtures']);
    run(process.execPath, ['--test', '--test-concurrency=1', 'test/db.test.mjs', 'test/http.test.mjs',
      'test/auth.test.mjs', 'test/academic-db.test.mjs', 'test/academic.test.mjs', 'test/admin.test.mjs',
      'test/lesson-db.test.mjs', 'test/lesson.test.mjs', 'test/lesson-load.test.mjs',
      'test/activity-db.test.mjs', 'test/activity.test.mjs',
      'test/material.test.mjs', 'test/material-restore.test.mjs',
      'test/paper.test.mjs', 'test/paper-restore.test.mjs',
      'test/grade-review.test.mjs', 'test/grade-ledger.test.mjs', 'test/grade-restore.test.mjs',
      'test/mail.test.mjs', 'test/research.test.mjs', 'test/preference.test.mjs', 'test/community-restore.test.mjs',
      'test/agent-model.test.mjs', 'test/agent-source.test.mjs', 'test/agent-runs.test.mjs',
      'test/agent-approval.test.mjs', 'test/agent-finish.test.mjs', 'test/agent-weekly.test.mjs', 'test/agent-restore.test.mjs',
      'test/pilot-access.test.mjs', 'test/qr-login.test.mjs', 'test/privacy.test.mjs', 'test/pilot-load.test.mjs'], {
      env: { ...process.env, ...localUrls('test'), AGENT_MODEL_MODE: 'template', AGENT_MODEL_KEY: '', AGENT_MODEL_WORKSPACES: '' },
    });
    break;
  case 'restore-check':
    await import('./restore-check.mjs');
    break;
  case 'stop':
    compose(['stop', 'db-test', 'db']);
    break;
  default:
    throw Error('Choose up, serve, prepare-test, test, restore-check or stop.');
}
