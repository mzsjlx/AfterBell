import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createConnection, createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp, createOpenApi } from '../dist/app.js';
import { ConfigurationError, readConfig } from '../dist/config.js';

const loopback = '127.0.0.1';
const marker = 'not-for-logs';
const fakeUrl = `postgresql://afterbell_app:${marker}@${loopback}/afterbell_test`;
const testUrl = process.env.DATABASE_URL;

test('startup rejects invalid configuration before binding, without exposing values', () => {
  assert.equal(readConfig({ DATABASE_URL: fakeUrl }).port, 3100);
  for (const PORT of ['', '-1', '0', '1.2', '65536', '3100s']) {
    assert.throws(() => readConfig({ PORT, DATABASE_URL: fakeUrl }), ConfigurationError);
  }
  for (const DATABASE_URL of [undefined, 'bad', 'http://example.org', fakeUrl + '?user=postgres',
    fakeUrl.replace('afterbell_app', 'postgres')]) {
    assert.throws(() => readConfig({ DATABASE_URL }), ConfigurationError);
  }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../dist/main.js', import.meta.url))], {
    env: { ...process.env, DATABASE_URL: fakeUrl.replace('afterbell_app', 'postgres'), PORT: '3100' },
    timeout: 10_000,
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL/);
  assert.ok(!result.stderr.includes(marker) && !result.stdout.includes(marker));
});

async function start(t, databaseUrl) {
  const app = await createApp(readConfig({ DATABASE_URL: databaseUrl }));
  t.after(() => app.close());
  const server = await app.listen(0, loopback);
  const address = server.address();
  assert.equal(address.address, loopback);
  const request = (path, options) => fetch(`http://${loopback}:${address.port}${path}`, {
    signal: AbortSignal.timeout(6_000), ...options,
  });
  return { app, request };
}

async function getJson(response, expected) {
  assert.equal(response.status, expected);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const json = await response.json();
  assert.match(json.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('x-request-id'), json.requestId);
  assert.deepEqual(Object.keys(json).sort(), expected === 200 ? ['requestId', 'status'] : ['code', 'message', 'requestId']);
  return json;
}

test('live survives an unavailable database, errors and logs contain no untrusted details', async (t) => {
  const lines = [];
  for (const method of ['log', 'warn', 'error']) {
    t.mock.method(console, method, (...args) => lines.push(args.join(' ')));
  }
  const blocked = createServer((socket) => socket.destroy());
  blocked.listen(0, loopback);
  await once(blocked, 'listening');
  t.after(() => blocked.close());
  const url = new URL(fakeUrl);
  url.port = String(blocked.address().port);
  const { app, request } = await start(t, url.href);
  const live = await getJson(await request('/health/live?token=' + marker, {
    headers: { 'x-request-id': marker, authorization: 'Bearer ' + marker },
  }), 200);
  assert.equal(live.status, 'ok');
  const ready = await getJson(await request('/health/ready'), 503);
  assert.equal(ready.code, 'SERVICE_UNAVAILABLE');
  assert.notEqual(live.requestId, ready.requestId);
  const missing = await getJson(await request('/' + marker), 404);
  assert.equal(missing.code, 'NOT_FOUND');
  const malformed = await getJson(await request('/health/live', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' + marker,
  }), 400);
  assert.equal(malformed.code, 'BAD_REQUEST');
  const docs = await (await request('/openapi.json')).json();
  assert.deepEqual(docs, JSON.parse(JSON.stringify(createOpenApi(app))));
  assert.ok(docs.paths['/health/ready'].get.responses['503']);
  assert.equal((await request('/docs')).status, 200);
  assert.ok(!JSON.stringify({ lines, docs, ready, missing, malformed }).includes(marker));
  for (const { requestId } of [live, ready, missing, malformed]) {
    assert.equal(lines.filter(line => line.includes(requestId)).length, 1);
  }
});

test('a stalled database connection times out while the API remains live', async (t) => {
  const stalled = createServer((socket) => socket.resume());
  stalled.listen(0, loopback);
  await once(stalled, 'listening');
  t.after(() => stalled.close());
  const url = new URL(fakeUrl);
  url.port = String(stalled.address().port);
  const { request } = await start(t, url.href);
  const waiting = request('/health/ready');
  await getJson(await request('/health/live'), 200);
  await getJson(await waiting, 503);
});

// Interrupt only the network connection belonging to this test, never stop the actual database.
test('real test database: 200 → disconnected 503 → recovered 200 without process restart', {
  skip: testUrl ? false : 'Provide DATABASE_URL pointing at afterbell_test for the integration check',
}, async (t) => {
  const db = URL.parse(testUrl);
  assert.ok(db, 'Expected a test database URL');
  assert.equal(db.pathname, '/afterbell_test');
  assert.equal(db.username, 'afterbell_app');
  assert.ok([loopback, 'localhost'].includes(db.hostname));
  const sockets = new Set();
  let offline = false;
  const proxy = createServer(client => {
    if (offline) return client.destroy();
    const upstream = createConnection(Number(db.port || 5432), db.hostname);
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on('error', () => socket.destroy());
      socket.on('close', () => {
        sockets.delete(socket);
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream).pipe(client);
  });
  proxy.listen(0, loopback);
  await once(proxy, 'listening');
  const disconnect = () => sockets.forEach(socket => socket.destroy());
  t.after(() => { disconnect(); proxy.close(); });
  const url = new URL(db);
  url.hostname = loopback;
  url.port = String(proxy.address().port);
  const { request } = await start(t, url.href);
  await getJson(await request('/health/ready'), 200);
  offline = true;
  disconnect();
  await getJson(await request('/health/ready'), 503);
  await getJson(await request('/health/live'), 200);
  offline = false;
  await getJson(await request('/health/ready'), 200);
});
