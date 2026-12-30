import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { preview } from 'vite';
import { createApp } from '../apps/api/dist/app.js';
import { testInbox, withAccountDatabase } from '../tests/online/fixture.mjs';
import { cli } from './local-browser.mjs';
import { seedPeople, seedAcademics } from '../apps/api/scripts/local-fixtures.mjs';

// Always use offline generation in the disposable school, even when the local API is configured.
process.env.AGENT_MODEL_MODE = 'template';
delete process.env.AGENT_MODEL_KEY;
delete process.env.AGENT_MODEL_WORKSPACES;

// The default demo suite can be run without a backend. This separate suite
// serves the online bundle with a live API backed only by the local test DB.
const assets = await readdir('dist-online', { recursive: true });
assert.ok(assets.includes('online.html') && !assets.includes('index.html'));
for (const asset of assets) {
  if (!asset.endsWith('.js')) continue;
  const source = await readFile('dist-online/' + asset, 'utf8');
  const forbidden = /AGENT_MODEL_|afterbell_v4_app_state|afterbell-materials|afterbell_migrator|postgresql:\/\/|__browser-inbox|dev-sms\.json|teacher0[1-4]|student0[1-5]|schooladmin01|切换测试账号|快速登录测试/;
  assert.ok(!forbidden.test(source), 'Online build includes a test identity, shortcut, demo store or backend config');
}
await mkdir('output/playwright', { recursive: true });
const host = '127.0.0.1';
async function verifyFlows(flows, progress) {
  return withAccountDatabase(async (databaseUrl, invite, db) => {
    const passwords = await seedPeople(db);
    await seedAcademics(db);
    const inbox = testInbox(invite, passwords);
    const auth = { origin: '', sendSms: inbox.sendSms, smsCooldownSeconds: 0 };
    const app = await createApp({ databaseUrl, port: 0, auth });
    try {
      const api = await app.listen(0, host);
      const target = 'http://' + host + ':' + api.address().port;
      assert.equal((await fetch(target + '/health/ready')).status, 200, 'Run npm run db:test first');
      const server = await preview({
        mode: 'online',
        plugins: [inbox.plugin],
        preview: { host, port: 0, open: false, proxy: {
          '^/health/(ready|live)$': target, '^/auth/': target, '^/academic/': target, '^/lessons/': target,
          '^/materials/': target,
          '^/papers/': target, '^/grades/': target, '^/community/': target, '^/agent/': target,
        } },
      });
      try {
        auth.origin = 'http://' + host + ':' + server.httpServer.address().port;
        if (flows.includes('courses')) {
          const { prepareCourseScreens } = await import('./sample-coursework.mjs');
          await prepareCourseScreens(db, target, auth.origin, passwords);
        }
        progress.stage = 'browser startup';
        await cli('open', auth.origin, '--browser=chrome');
        for (const flow of flows) {
          progress.stage = 'tests/online/' + flow + '.playwright.js';
          const result = await cli('run-code', '--filename=tests/online/' + flow + '.playwright.js');
          console.log(result.split('### Result')[1].split('###')[0].trim());
        }
        progress.stage = 'cleanup';
      } finally {
        try { await cli('close'); } finally { await server.close(); }
      }
    } finally {
      await app.close();
    }
  });
}

// Give each course workflow pristine rosters and single-use test inboxes.
// For example, npm run verify:online -- --materials-only runs P06 in isolation.
const isolated = ['lessons', 'activities', 'materials', 'papers', 'grades', 'grade-batch', 'messages', 'research', 'preferences', 'agent', 'privacy', 'qr', 'fusion', 'courses'];
// The first three tests share a school. Keep them together for a split run, too.
const only = ['core', ...isolated].find(flow => process.argv.includes('--' + flow + '-only'));
for (const flow of only ? [only] : ['core', ...isolated]) {
  const progress = { stage: 'database and preview setup' };
  const ci = process.env.GITHUB_ACTIONS === 'true';
  console.log((ci ? '::group::' : '') + 'Online check • ' + flow);
  try {
    await verifyFlows(flow === 'core' ? ['entry', 'account', 'academics'] : [flow], progress);
  } catch (error) {
    // The public annotation only uses fixed flow names. Never include API or browser output.
    const message = progress.stage + ' failed. Reproduce with npm run verify:online -- --' + flow + '-only';
    console.error((ci ? '::error title=AfterBell online check::' : '') + message);
    throw error;
  } finally {
    if (ci) console.log('::endgroup::');
  }
}
