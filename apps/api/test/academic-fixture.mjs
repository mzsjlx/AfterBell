import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../dist/app.js';
import { seedPeople, seedAcademics } from '../scripts/local-fixtures.mjs';
import { withAccountDatabase } from '../../../tests/online/fixture.mjs';

const origin = 'https://school.example';

export async function withAcademicDatabase(verify, upgrade) {
  let previous;
  return withAccountDatabase(async (databaseUrl, invite, db) => {
    const passwords = await seedPeople(db) || previous;
    await seedAcademics(db);
    assert.equal(await seedAcademics(db), false);
    const messages = new Map();
    const auth = {
      origin, smsCooldownSeconds: 0,
      sendSms: async (phone, code) => { messages.set(phone, code); },
    };
    let app = await createApp({ databaseUrl, auth, port: 0 });
    try {
      const http = await app.listen(0, '127.0.0.1');
      let base = 'http://127.0.0.1:' + http.address().port;
      async function restart() {
        await app.close();
        // Start a fresh server and transport. Old keep-alive sockets die with the previous app.
        app = await createApp({ databaseUrl, auth, port: 0 });
        const next = await app.listen(0, '127.0.0.1');
        base = 'http://127.0.0.1:' + next.address().port;
      }
      const make = overrideBase => academicClient(() => overrideBase ?? base, origin);
      return await verify({ make, passwords, db, messages, invite, restart, base, origin, databaseUrl, http });
    } finally {
      await app.close();
    }
  }, upgrade && (async urls=>{previous=await upgrade(urls);}));
}

export function academicClient(getBase, origin) {
  const jar = new Map();
  let csrf;
  let user;
  async function send(path, body, expected, headers = {}) {
    const res = await fetch(getBase() + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin, ...(!(body instanceof FormData) && { 'Content-Type': 'application/json' }), 'X-CSRF-Token': csrf || '',
        cookie: [...jar].map(([k,v]) => k + '=' + v).join('; '), ...headers },
      body: body instanceof FormData ? body : JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    const binary = (path === '/materials/download' || path === '/papers/photo' || path === '/grades/photo') && res.ok;
    const data = binary ? Buffer.from(await res.arrayBuffer()) : await res.json();
    if (binary) {
      assert.match(res.headers.get('content-disposition'), /^attachment;/);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    }
    assert.ok([expected].flat().includes(res.status),
      path + ' expected ' + expected + ' received ' + res.status + ' ' + (data.code ?? ''));
    assert.equal(res.headers.get('cache-control'), 'no-store');
    for (const line of res.headers.getSetCookie()) {
      const [key,value] = line.split(';')[0].split('=');
      if (value) jar.set(key,value);
      else jar.delete(key);
    }
    if (data.csrf) { csrf = data.csrf; user = data.user; }
    return data;
  }
  return {
    get user() { return user; },
    agent: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/agent/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    community: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/community/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    grade: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/grades/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    paper: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/papers/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    material: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/materials/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    auth: (action, body, status = 200) => send('/auth/' + action, body, status),
    privacy: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/auth/privacy/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    lesson: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/lessons/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
    academic: (action, body = {}, status = 200, key = randomUUID(), extra = {}) =>
      send('/academic/' + action, body, status, {
        'X-Workspace-Id': user?.active?.workspaceId ?? '', 'Idempotency-Key': key, ...extra,
      }),
  };
}

export async function signIn(make, passwords, account) {
  const client = make();
  await client.auth('me');
  await client.auth('password', { account, password: passwords[account], personal: false, consent: true });
  assert.equal(client.user.account, account);
  return client;
}
