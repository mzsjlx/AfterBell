import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { withAcademicDatabase } from './academic-fixture.mjs';
import { createApp } from '../dist/app.js';
import { readConfig } from '../dist/config.js';
import { hashPassword } from '../dist/password.js';
import { seedPeople } from '../scripts/local-fixtures.mjs';
import { localDir, localUrls } from '../scripts/local-db.mjs';
import { withAccountDatabase } from '../../../tests/online/fixture.mjs';

const origin = 'https://school.example';
const random = () => randomBytes(20).toString('hex');
const personal = { personal: true, consent: true };
const shared = { personal: false, consent: true };

async function serve(databaseUrl, auth, testCase) {
  const app = await createApp({ databaseUrl, auth, port: 0 });
  try {
    const http = await app.listen(0, '127.0.0.1');
    const url = 'http://127.0.0.1:' + http.address().port + '/auth/';
    const client = () => {
      const cookies = new Map();
      let csrf = '';
      async function call(action, data, status = 200, overrides = {}) {
        const headers = {
          'content-type': 'application/json', 'x-csrf-token': csrf, origin,
          cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '), ...overrides,
        };
        const res = await fetch(url + action, { method: data ? 'POST' : 'GET', headers,
          body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(8000) });
        const result = await res.json();
        assert.ok([status].flat().includes(res.status), action + ' gave ' + res.status + ' ' + (result.code ?? ''));
        assert.equal(res.headers.get('cache-control'), 'no-store');
        for (const set of res.headers.getSetCookie()) {
          const [name, value] = set.split(';')[0].split('=');
          assert.ok(name.startsWith('__Host-') && /; Secure/.test(set) && /; HttpOnly/.test(set) &&
            /; Path=\//.test(set) && /; SameSite=Lax/.test(set));
          if (value && name.endsWith('session')) assert.equal(set.includes('Expires='), result.user.personal);
          if (value) cookies.set(name, value);
          else cookies.delete(name);
        }
        if (result.csrf) csrf = result.csrf;
        return result;
      }
      return { call, cookies, get csrf() { return csrf; } };
    };
    await testCase(client);
  } finally {
    await app.close();
  }
}

test('P02 ten fixed identities use real password login, exact schools and roles, then logout', async t => {
  t.mock.method(console, 'log', () => {});
  const passwords = JSON.parse(readFileSync(join(localDir, 'test-accounts.json'), 'utf8'));
  assert.equal(Object.keys(passwords).length, 10);
  assert.equal(new Set(Object.values(passwords)).size, 10);
  await serve(localUrls('test').DATABASE_URL, { origin }, async make => {
    for (const [account, password] of Object.entries(passwords)) {
      const { call } = make();
      await call('me');
      const { user } = await call('password', { account, password, ...shared });
      assert.equal(user.account, account);
      assert.equal(user.members.length, 1);
      assert.equal(user.active.role, account.startsWith('student') ? 'student' :
        account.startsWith('teacher') ? 'teacher' : 'admin');
      assert.equal(user.active.workspaceName, ['teacher04', 'student05'].includes(account) ? '晴川理工学院' : '铃后示范大学');
      if (['student01', 'student05'].includes(account)) assert.equal(user.active.number, '20240103');
      assert.equal((await call('logout', {})).user, null);
      await call('sessions', undefined, 401);
    }
  });
});

test('P02 production requires HTTPS and does not install the local SMS provider', async t => {
  const env = { NODE_ENV: 'production', DATABASE_URL: localUrls('test').DATABASE_URL };
  assert.throws(() => readConfig(env));
  assert.throws(() => readConfig({ ...env, AFTERBELL_ORIGIN: 'http://127.0.0.1:5174' }));
  const config = readConfig({ ...env, AFTERBELL_ORIGIN: origin });
  t.mock.method(console, 'log', () => {});
  await serve(config.databaseUrl, config.auth, async make => {
    const { call } = make();
    await call('me');
    await call('sms', { phone: '19900000010', purpose: 'login' }, 503);
  });
});

test('P02 isolated account lifecycle', async t => {
  const logs = [];
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  const inbox = new Map();
  const auth = { origin, sendSms: async (phone, code, purpose) => inbox.set(phone + purpose, code) };
  const phone = '19900000011';
  const second = '19900000012';
  const pass = random();
  const replaced = random();
  const newPassword = random();
  const account = 'local-user';
  const backup = '19900000013';
  const initial = { account, password: pass, ...shared };
  await withAccountDatabase(async (databaseUrl, invite, owner) => {
    const insert = await owner.query("INSERT INTO users(display_name) VALUES ('联调教师') RETURNING id");
    const id = insert.rows[0].id;
    await owner.query("INSERT INTO auth_identities(user_id,kind,subject) VALUES ($1,'account',$2)", [id, account]);
    await owner.query('INSERT INTO credentials(user_id,password_hash) VALUES ($1,$2)', [id, await hashPassword(pass)]);
    await serve(databaseUrl, auth, async make => {
      const anon = make();
      const pc = make();
      const mobile = make();
      const other = make();
      for (const c of [anon, pc, mobile, other]) await c.call('me');
      const send = async (c, to, purpose = 'login') => {
        await c.call('sms', { phone: to, purpose });
        return inbox.get(to + purpose);
      };
      await t.test('origin, CSRF and consent checks precede login and unknown accounts return the same error', async () => {
        await anon.call('password', initial, 403, { origin: 'https://another.example' });
        await anon.call('password', initial, 403, { 'x-csrf-token': random() });
        await anon.call('password', { ...initial, consent: false }, 400);
        const unknown = await anon.call('password', { ...initial, account: 'unknown' }, 400);
        const wrong = await anon.call('password', { ...initial, password: random() }, 400);
        assert.equal(wrong.code, 'INVALID_PROOF');
        assert.equal(wrong.message, unknown.message);
        assert.equal((await owner.query('SELECT FROM sessions')).rowCount, 0);
      });
      await t.test('SMS cooldown, expiry, purpose, attempts, single consumption and parallel requests', async () => {
        const code = await send(anon, phone);
        const body = { ...shared, phone, code };
        await anon.call('sms', { phone, purpose: 'login' }, 429);
        await anon.call('reset', { phone, code, newPassword }, 400);
        await owner.query("UPDATE sms_challenges SET expires_at=now()-interval '1 second'");
        await anon.call('phone', body, 400);
        auth.smsCooldownSeconds = 0;
        body.code = await send(anon, phone);
        const wrong = body.code === '999999' ? '111111' : '999999';
        for (let i = 0; i < 5; i++) await anon.call('phone', { ...body, code: wrong }, 400);
        await anon.call('phone', body, 400);
        body.code = await send(anon, phone);
        const first = await other.call('phone', body);
        assert.equal(first.user.active, null);
        assert.equal(first.user.members.length, 0);
        assert.ok(!JSON.stringify(first).includes(phone));
        await anon.call('phone', body, 400);
        const parallel = { ...shared, phone: backup, code: await send(anon, backup) };
        const racers = [make(), make()];
        await Promise.all(racers.map(c => c.call('me')));
        const results = await Promise.all(racers.map(c => c.call('phone', parallel, [200, 400])));
        assert.equal(results.filter(r => r.user).length, 1);
        assert.equal(results.filter(r => r.code === 'INVALID_PROOF').length, 1);
        assert.equal((await owner.query('SELECT FROM sessions')).rowCount, 2);
        assert.equal((await owner.query('SELECT FROM user_consents')).rowCount, 2);
      });
      await t.test('school grants, no URL escalation, per-session context and membership withdrawal', async () => {
        const before = pc.csrf;
        const signed = await pc.call('password', initial);
        assert.equal(signed.user.id, id);
        assert.ok(pc.csrf !== before);
        const { user } = await pc.call('join', { invite });
        assert.equal(user.active.role, 'student');
        const memberId = user.active.memberId;
        await pc.call('switch', { memberId, role: 'teacher' }, 403);
        await other.call('join', { invite }, 409);
        await other.call('switch', { memberId, role: 'student' }, 403);
        const school = await pc.call('me');
        const prevCsrf = pc.csrf;
        const personalSpace = await pc.call('personal', {});
        assert.equal(personalSpace.user.active.role, 'teacher');
        assert.notEqual(personalSpace.user.active.workspaceId, school.user.active.workspaceId);
        await pc.call('switch', { memberId, role: 'student' }, 403, { 'x-csrf-token': prevCsrf });
        const secondInvite = random();
        await owner.query(`WITH extra AS (
            INSERT INTO schools(name) VALUES ('第二所联调学校') RETURNING id
          ), other_space AS (
            INSERT INTO workspaces(school_id) SELECT id FROM extra RETURNING id
          )
          INSERT INTO workspace_invitations(token_hash, workspace_id, role, number, expires_at)
            SELECT $1, id, 'teacher', 'T002', now()+interval '1 hour' FROM other_space`,
          [createHash('sha256').update(secondInvite).digest('hex')]);
        const teacher = (await pc.call('join', { invite: secondInvite })).user;
        assert.equal(teacher.active.role, 'teacher');
        assert.equal(teacher.active.workspaceName, '第二所联调学校');
        assert.equal(teacher.members.length, 3);
        await pc.call('switch', { memberId, role: 'student' });
        await owner.query('UPDATE workspace_members SET active=false WHERE id=$1', [memberId]);
        const revoked = await pc.call('me');
        assert.equal(revoked.user.active, null);
        assert.equal(revoked.user.members.length, 2);
        await pc.call('switch', { memberId, role: 'student' }, 403);
      });
      await t.test('bind needs current password and new code, rotates session, blocks access by previous device', async () => {
        await mobile.call('password', { ...initial, ...personal });
        await pc.call('bind', { phone: second, password: random(), code: '111111' }, 400);
        assert.equal((await mobile.call('me')).user.id, id);
        await pc.call('bind', { phone: second, password: pass, code: await send(pc, second, 'bind') });
        assert.equal((await mobile.call('me')).user, null);
        await mobile.call('sessions', undefined, 401);
        await mobile.call('personal', {}, 401);
        assert.ok((await pc.call('me')).user.phone.endsWith(second.slice(-4)));
      });
      await t.test('password changes and remote sign-out revoke only intended sessions', async () => {
        const login = await mobile.call('password', { ...initial, ...personal });
        const current = login.user.sessionId;
        await other.call('revoke', { sessionId: current }, 404);
        await pc.call('change-password', { password: random(), newPassword: replaced }, 400);
        assert.equal((await mobile.call('sessions')).sessions.length, 2);
        await pc.call('change-password', { password: pass, newPassword: replaced });
        await mobile.call('sessions', undefined, 401);
        await mobile.call('me');
        await mobile.call('password', initial, 400);
        const next = await mobile.call('password', { ...initial, password: replaced, ...personal });
        await pc.call('revoke', { sessionId: next.user.sessionId });
        await mobile.call('sessions', undefined, 401);
        await mobile.call('switch', { role: 'student', memberId: randomUUID() }, 401);
        assert.equal((await pc.call('sessions')).sessions.length, 1);
      });
      await t.test('reset invalidates all sessions and outstanding codes, request for deletion is idempotent', async () => {
        const code = await send(anon, second, 'reset');
        await anon.call('reset', { phone: second, code, newPassword });
        await pc.call('sessions', undefined, 401);
        await anon.call('reset', { phone: second, code, newPassword }, 400);
        await pc.call('me');
        await pc.call('password', { ...initial, password: newPassword });
        for (let i = 0; i < 2; i++)
          assert.ok((await pc.call('delete-request', { password: newPassword })).user.deletionRequested);
        assert.equal((await owner.query('SELECT FROM deletion_requests')).rowCount, 1);
      });
      await t.test('shared and personal timeouts persist across API instances', async () => {
        const pcId = (await pc.call('me')).user.sessionId;
        await mobile.call('me');
        const mobileId = (await mobile.call('password', { ...initial, password: newPassword, ...personal })).user.sessionId;
        await serve(databaseUrl, auth, async makeAnother => {
          const resumed = makeAnother();
          for (const [name, value] of mobile.cookies) resumed.cookies.set(name, value);
          assert.equal((await resumed.call('me')).user.sessionId, mobileId);
        });
        await owner.query("UPDATE sessions SET last_seen_at=now()-interval '14 minutes' WHERE id=$1", [pcId]);
        const remaining = (await pc.call('me')).user.remainingMs;
        assert.ok(remaining > 0 && remaining <= 60_000);
        await owner.query("UPDATE sessions SET last_seen_at=now()-interval '16 minutes' WHERE id=ANY($1)", [[pcId, mobileId]]);
        assert.equal((await pc.call('me')).user, null);
        assert.equal((await mobile.call('me')).user.sessionId, mobileId);
        await owner.query("UPDATE sessions SET expires_at=now()-interval '1 second' WHERE id=$1", [mobileId]);
        await mobile.call('sessions', undefined, 401);
        assert.equal((await mobile.call('me')).user, null);
      });
      await t.test('failed passwords are limited and logs exclude credentials', async () => {
        for (let i = 0; i < 10; i++) await anon.call('password', { ...initial, account: 'rate-check' }, 400);
        await anon.call('password', { ...initial, account: 'rate-check' }, 429);
        const log = logs.join('\n');
        for (const secret of [pass, replaced, newPassword, invite, phone, second, pc.csrf, ...mobile.cookies.values()])
          assert.ok(!log.includes(secret), 'Secret leaked to HTTP logs');
        const { rows } = await owner.query('SELECT code_hash FROM sms_challenges');
        assert.ok(rows.length > 0 && rows.every(r => r.code_hash.startsWith('$argon2id$')));
      });
    });
  });
});

// The five-connection pool must still serve a live lesson while sign-ins are queued.
test('P02 shared campus address waits for a short lock and keeps lessons available during overload', async () => {
  await withAcademicDatabase(async ({ db, passwords, make }) => {
    const account = 'teacher01';
    const payload = { account, password: passwords[account], ...shared };
    const hold = async verify => {
      await db.query('BEGIN');
      try {
        await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['limit:login-ip:127.0.0.1']);
        await verify();
      } finally {
        await db.query('ROLLBACK');
      }
    };
    const teacher = make();
    await teacher.auth('me');
    let response;
    await hold(async () => {
      response = teacher.auth('password', payload);
      const early = await Promise.race([
        response.then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 1250)),
      ]);
      assert.equal(early, false, 'a login bypassed the address lock');
    });
    assert.equal((await response).user.account, account);
    const { items } = await teacher.academic('catalog');
    const groupId = items.find(item => item.code === 'CIR101').id;
    const { id: lessonId } = await teacher.lesson('start', { groupIds: [groupId] });
    const clients = Array.from({ length: 6 }, () => make());
    const student = { account: 'student01', password: passwords.student01, ...shared };
    await Promise.all(clients.map(client => client.auth('me')));
    await hold(async () => {
      const [results, lesson] = await Promise.all([
        Promise.all(clients.map(client => client.auth('password', student, 503))),
        new Promise(resolve => setTimeout(resolve, 250)).then(() => teacher.lesson('detail', { lessonId })),
      ]);
      assert.equal(lesson.id, lessonId);
      for (const result of results) assert.equal(result.code, 'SERVICE_UNAVAILABLE');
    });
    for (const client of clients) assert.equal((await client.auth('me')).user, null);
    assert.equal((await clients[0].auth('password', student)).user.account, student.account);
  });
});
