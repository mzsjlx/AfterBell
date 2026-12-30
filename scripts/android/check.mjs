import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifact, out, run, source } from './tools.mjs';
import { assets, gateway } from '../lesson-trial.mjs';
import { withAccountDatabase, testInbox } from '../../tests/online/fixture.mjs';
import { seedPeople, seedAcademics } from '../../apps/api/scripts/local-fixtures.mjs';
import { createApp } from '../../apps/api/dist/app.js';
import { prepareCourseScreens } from '../sample-coursework.mjs';
import { cli } from '../local-browser.mjs';

const dir = mkdtempSync(join(tmpdir(), 'afterbell-check-'));
const host = '127.0.0.1';
const authority = host + ':5184';
const origin = 'http://' + authority;
process.env.AGENT_MODEL_MODE = 'template';
delete process.env.AGENT_MODEL_KEY;
delete process.env.AGENT_MODEL_WORKSPACES;

try {
  run('javac', ['--release', '8', '-encoding', 'UTF-8', '-d', dir, join(source, 'src/cn/afterbell/trial/TrialOrigin.java'),
    join(source, 'test/TrialOriginTest.java')], dir);
  console.log(run('java', ['-cp', dir, 'cn.afterbell.trial.TrialOriginTest'], dir).trim());
  run('jar', ['xf', join(out, artifact), 'assets'], dir);
  const folder = join(dir, 'assets');
  const files = assets(folder);
  for (const [path, type] of Object.entries({ 'connection.html':'text/html; charset=utf-8', 'connection.css':'text/css',
    'connection.js':'text/javascript', 'hero.webp':'image/webp', 'bell.svg':'image/svg+xml', 'files.js':'text/javascript' })) {
    files.set('/' + path, [type, readFileSync(join(folder, path))]);
  }
  mkdirSync('output/playwright', { recursive: true });
  const checkPackaged = flow => withAccountDatabase(async (databaseUrl, invite, db) => {
    const passwords = await seedPeople(db);
    await seedAcademics(db);
    const app = await createApp({ databaseUrl, port: 0, auth: { origin } });
    let server;
    try {
      const api = await app.listen(0, host);
      if (flow === 'courses') await prepareCourseScreens(db, 'http://' + host + ':' + api.address().port, origin, passwords);
      server = gateway(authority, peer => peer === host, files, api.address().port);
      // Only the test process runs this one-time inbox. No inbox in the trial server or APK.
      const [serve] = server.listeners('request');
      server.off('request', serve);
      testInbox(invite, passwords).plugin.configurePreviewServer({ middlewares: {
        use(path, handler) {
          server.on('request', (req, res) => req.url === path ? handler(req, res) : serve(req, res));
        },
      } });
      await new Promise((resolve, reject) => server.once('error', reject).listen(5184, host, resolve));
      assert.equal((await fetch(origin + '/health/ready')).status, 200);
      assert.equal((await fetch(origin + '/auth/password', { method:'POST' })).status, 403);
      assert.equal((await fetch(origin + '/auth/sms', { method:'POST', headers:{ origin } })).status, 404);
      assert.equal((await fetch(origin + '/openapi.json')).status, 404);
      // Course mutations must reach normal API authentication. School administration
      // and non-POST calls must still stop at the hotspot gateway.
      const mutation = { method:'POST', headers:{ origin, 'content-type':'application/json' }, body:'{}' };
      for (const action of ['create','edit','invite','enroll','drop']) {
        const url = origin + '/academic/' + action;
        assert.equal((await fetch(url, mutation)).status, 401, action);
        assert.equal((await fetch(url)).status, 404, action);
      }
      for (const action of ['admin-assign','admin-invite','admin-review','admin-import','unknown']) {
        assert.equal((await fetch(origin + '/academic/' + action, mutation)).status, 404, action);
      }
      for (const key of ['sun-student','sun-teacher','sun-poses','sun-read','sun-class','sun-icons']) {
        const path = [...files.keys()].find(name => name.startsWith('/assets/' + key + '-'));
        assert.ok(path, 'Missing packaged artwork: ' + key);
        const res = await fetch(origin + path);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('content-type'), key === 'sun-icons' ? 'image/png' : 'image/webp');
        assert.ok(Buffer.from(await res.arrayBuffer()).equals(files.get(path)[1]), key);
      }
      console.log('APK gateway verified: course routes, school restrictions, full PNG and WebP bodies');
      await cli('open', origin + (flow === 'android' ? '/connection.html' : '/'), '--browser=chrome');
      try {
        const result = await cli('run-code', '--filename=tests/online/' + flow + '.playwright.js');
        console.log(result.split('### Result')[1].split('###')[0].trim());
      } finally { await cli('close'); }
    } finally {
      if (server?.listening) {
        server.close();
        server.closeAllConnections();
      }
      await app.close();
    }
  });
  await checkPackaged('android');
  await checkPackaged('courses');
} finally {
  rmSync(dir, { recursive:true, force:true });
}
