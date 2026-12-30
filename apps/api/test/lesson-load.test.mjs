import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { csrfFor, digest, newToken } from '../dist/auth-store.js';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const size = 35;
const p95 = samples => Math.round([...samples].sort((a,b) => a-b)[Math.ceil(samples.length * 0.95) - 1]);

// A temporary database only. Create independent, valid sessions without
// measuring password hashing or persisting any credentials in the test logs.
async function cohort({ db, base, origin }, teacher, admin, label) {
  const workspaceId = teacher.user.active.workspaceId;
  const { groupId } = await teacher.academic('create', {
    name: '公共选修课', code: 'P04LOAD', groupName: '联调班' + label, room: '教室' + label,
    weekday: 1, startMin: 480, endMin: 570,
  });
  const overview = await admin.academic('admin-overview');
  const { id } = overview.assignments.find(a => a.groupId === groupId);
  await admin.academic('admin-review', { id, status: 'approved', canPublish: false });
  const users = Array.from({ length: size }, () => randomUUID());
  const members = Array.from({ length: size }, () => randomUUID());
  const tokens = Array.from({ length: size }, newToken);
  await db.query(`INSERT INTO users (id, display_name)
    SELECT id,'联调学员'||n FROM unnest($1::uuid[]) WITH ORDINALITY AS u(id,n)`, [users]);
  await db.query(`INSERT INTO workspace_members (id, workspace_id, user_id)
    SELECT id,$1,user_id FROM unnest($2::uuid[],$3::uuid[]) AS m(id,user_id)`, [workspaceId,members,users]);
  await db.query(`INSERT INTO member_roles (workspace_id,member_id,role,number)
    SELECT $1,id,'student',$2||n FROM unnest($3::uuid[]) WITH ORDINALITY AS m(id,n)`,
  [workspaceId, 'P04' + label, members]);
  await db.query(`INSERT INTO enrollments (workspace_id,group_id,member_id)
    SELECT $1,$2,id FROM unnest($3::uuid[]) AS m(id)`, [workspaceId,groupId,members]);
  await db.query(`INSERT INTO sessions (user_id,member_id,role,token_hash,device,personal,expires_at)
    SELECT u,m,'student',h,'test',false,now()+interval '10 minutes'
    FROM unnest($1::uuid[],$2::uuid[],$3::text[]) AS s(u,m,h)`, [users,members,tokens.map(digest)]);

  const students = tokens.map((token, index) => ({
    member: members[index], key: randomUUID(),
    async post(action, body) {
      const response = await fetch(base + '/lessons/' + action, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: {
          origin, 'Content-Type': 'application/json', 'X-Workspace-Id': workspaceId, 'X-CSRF-Token': csrfFor(token),
          'Idempotency-Key': this.key, cookie: '__Host-bell-session=' + token,
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status, 200, action + ' returned ' + response.status);
      assert.equal(result.status, 'present');
      assert.ok(!('code' in result || 'roster' in result));
      return result;
    },
  }));
  return { groupId, teacher, students };
}

async function observe({ snapshot, teacher, students }, started, delivery) {
  // A single snapshot can acknowledge several commits. For each member, time
  // the first teacher response in which that member is actually marked present.
  const seen = new Set();
  const expected = new Set(students.map(s => s.member));
  const lessonId = snapshot.id;
  const deadline = performance.now() + 30_000;
  while (seen.size < size) {
    assert.ok(performance.now() < deadline, 'Teacher watch did not converge');
    const update = await teacher.lesson('watch', { lessonId, version: snapshot.version });
    const received = performance.now();
    assert.equal(update.id, lessonId);
    assert.ok(update.version >= snapshot.version && update.present >= snapshot.present);
    if (update.version > snapshot.version) assert.notEqual(update.eventId, snapshot.eventId);
    for (const row of update.roster) {
      assert.ok(expected.has(row.memberId), 'Other class member appeared in roster');
      if (row.status !== 'present' || seen.has(row.memberId)) continue;
      assert.ok(started.has(row.memberId), 'Attendance appeared before check-in');
      delivery.push(received - started.get(row.memberId));
      seen.add(row.memberId);
    }
    assert.equal(update.present, seen.size);
    snapshot = update;
  }
}

test('P04 simultaneous check-in, retry, refresh and teacher updates in two 35-member classes',
  () => withAcademicDatabase(async env => {
    const { db, make, passwords, http } = env;
    const login = name => signIn(make, passwords, name);
    const admin = await login('schooladmin01');
    const a = await cohort(env, await login('teacher02'), admin, 'A');
    const b = await cohort(env, await login('teacher03'), admin, 'B');
    const rooms = [a,b];
    await Promise.all(rooms.map(async room => {
      const start = await room.teacher.lesson('start', { groupIds: [room.groupId] });
      assert.equal(start.total, size);
      assert.equal(start.present, 0);
      room.snapshot = start;
    }));

    // Count actual simultaneous HTTP sockets serving requests, excluding idle keep-alive connections.
    const busy = new Set();
    let peak = 0;
    const count = (req,res) => {
      const socket = req.socket;
      busy.add(socket);
      peak = Math.max(peak, busy.size);
      res.once('close', () => busy.delete(socket));
    };
    const started = new Map();
    const checkin = [], retry = [], refresh = [], delivery = [];
    http.on('request', count);
    try {
      const watchers = rooms.map(room => observe(room, started, delivery));
      const actions = Array.from({ length: size }, (_,i) => rooms.map(async room => {
        const student = room.students[i];
        const { id: lessonId, code } = room.snapshot;
        const begin = performance.now();
        started.set(student.member, begin);
        const first = await student.post('check-in', { lessonId, code });
        const ack = performance.now();
        checkin.push(ack - begin);
        assert.equal(first.id, lessonId);
        const repeated = await student.post('check-in', { lessonId, code });
        const confirmed = performance.now();
        retry.push(confirmed - ack);
        assert.equal(repeated.id, lessonId);
        const current = await student.post('detail', { lessonId });
        refresh.push(performance.now() - confirmed);
        assert.equal(current.id, lessonId);
        assert.ok(current.version >= first.version);
      })).flat();
      const results = await Promise.allSettled([...actions,...watchers]);
      const failed = results.find(r => r.status === 'rejected');
      if (failed) throw failed.reason;
    } finally {
      http.off('request', count);
    }

    let duplicates = 0, lost = 0;
    const totals = [];
    for (const { snapshot, teacher, students } of rooms) {
      const { rows } = await db.query(`SELECT member_id FROM attendance WHERE lesson_id=$1 AND status='present'`,
        [snapshot.id]);
      const actual = new Set(rows.map(r => r.member_id));
      totals.push(actual.size);
      duplicates += rows.length - actual.size;
      lost += students.filter(s => !actual.has(s.member)).length;
      const final = await teacher.lesson('detail', { lessonId: snapshot.id });
      assert.equal(final.present, size);
      assert.equal(final.version, snapshot.version + size);
      const events = await db.query('SELECT FROM lesson_events WHERE lesson_id=$1', [snapshot.id]);
      assert.equal(events.rowCount, size + 1);
      const changes = await db.query('SELECT FROM attendance_changes WHERE lesson_id=$1', [snapshot.id]);
      assert.equal(changes.rowCount, size);
    }
    assert.equal(duplicates, 0);
    assert.equal(lost, 0);
    for (const timings of [checkin, retry, refresh, delivery]) assert.equal(timings.length, 2 * size);
    console.log('P04 local sample', JSON.stringify({
      students: 2 * size, teacherWatches: 2, peakBusySockets: peak,
      successful: checkin.length, totals, duplicates, lost,
      p95Ms: { checkin: p95(checkin), retry: p95(retry), refresh: p95(refresh), requestToTeacher: p95(delivery) },
    }));
  }));
