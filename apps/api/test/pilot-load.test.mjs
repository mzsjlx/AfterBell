import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { csrfFor, digest, newToken } from '../dist/auth-store.js';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

// Only the loopback server, freshly migrated disposable db-test database, and
// in-memory synthetic sessions provided by this test are used. No external URL.
const size = 35;
const last = view => view.activity.rounds.at(-1);
const ms = value => Math.round(value * 10) / 10;
const reportDir = new URL('../../../output/verification/', import.meta.url);
const reportFile = new URL('p11-load.json', reportDir);

async function openClass({ db, make }, admin, teacher, suffix) {
  const workspace = teacher.user.active.workspaceId;
  const { groupId } = await teacher.academic('create', {
    name: '校内试用课', code: 'P11CLASS', groupName: '试用班' + suffix, room: '机房' + suffix,
    weekday: 3, startMin: 540, endMin: 585,
  });
  const { assignments } = await admin.academic('admin-overview');
  const { id } = assignments.find(a => a.groupId === groupId);
  await admin.academic('admin-review', { id, status: 'approved', canPublish: true });

  // As in P04, avoid including login/password hashing in classroom timings.
  const users = Array.from({ length: size }, () => randomUUID());
  const members = Array.from({ length: size }, () => randomUUID());
  const tokens = Array.from({ length: size }, () => newToken());
  await db.query(`INSERT INTO users(id,display_name)
    SELECT id,'试用成员'||n FROM unnest($1::uuid[]) WITH ORDINALITY AS u(id,n)`, [users]);
  await db.query(`INSERT INTO workspace_members(id,workspace_id,user_id)
    SELECT id,$1,u FROM unnest($2::uuid[],$3::uuid[]) AS m(id,u)`, [workspace,members,users]);
  await db.query(`INSERT INTO member_roles(workspace_id,member_id,role,number)
    SELECT $1,id,'student',$2||n FROM unnest($3::uuid[]) WITH ORDINALITY AS m(id,n)`,
  [workspace,'P11' + suffix,members]);
  await db.query(`INSERT INTO enrollments(workspace_id,group_id,member_id)
    SELECT $1,$2,id FROM unnest($3::uuid[]) AS m(id)`, [workspace,groupId,members]);
  await db.query(`INSERT INTO sessions(user_id,member_id,role,token_hash,device,personal,expires_at)
    SELECT u,m,'student',h,'test',false,now()+interval '15 minutes'
    FROM unnest($1::uuid[],$2::uuid[],$3::text[]) AS s(u,m,h)`, [users,members,tokens.map(digest)]);

  const students = tokens.map((token,i) => {
    const client = make();
    const headers = { 'X-Workspace-Id':workspace, 'X-CSRF-Token':csrfFor(token), cookie:'__Host-bell-session=' + token };
    const api = name => (action,body={},status=200,key) => client[name](action,body,status,key,headers);
    return { member:members[i], answer:'模拟作答' + suffix + (i+1),
      lesson:api('lesson'), paper:api('paper'), community:api('community') };
  });
  const initial = await teacher.lesson('start', { groupIds:[groupId] });
  assert.equal(initial.total,size);
  assert.equal(initial.present,0);
  return { groupId, teacher, students, initial, lessonId:initial.id };
}

async function all(operations) {
  const results = await Promise.allSettled(operations);
  const failed = results.find(r => r.status === 'rejected');
  if (failed) throw failed.reason;
}

// The first server snapshot in which a specific attendance/answer appears
// counts as its delivery. A single watch response can include multiple events.
// This measures student request start -> teacher observation, not commit -> push.
async function observe(room, quiz, started, timings) {
  const { teacher, lessonId, students } = room;
  const expected = new Map(students.map(s => [s.member,s.answer]));
  const seen = new Set();
  const deadline = performance.now() + 30_000;
  let view = quiz ? room.launched : room.initial;
  while (seen.size < size) {
    assert.ok(performance.now() < deadline, 'Classroom watch failed to converge');
    const next = await teacher.lesson('watch',{lessonId,version:view.version});
    const observed = performance.now();
    assert.ok(next.version >= view.version && next.id === lessonId);
    assert.deepEqual(next.groups.map(g => g.id), [room.groupId]);
    const rows = quiz ? last(next).responses : next.roster.filter(r => r.status === 'present');
    for (const row of rows) {
      assert.ok(expected.has(row.memberId), 'Another class appeared in the teacher view');
      if (quiz) assert.equal(row.answer,expected.get(row.memberId));
      if (seen.has(row.memberId)) continue;
      assert.ok(started.has(row.memberId));
      timings.push(observed - started.get(row.memberId));
      seen.add(row.memberId);
    }
    assert.equal(seen.size, quiz ? last(next).count : next.present);
    view = next;
  }
}

async function burst({ db,http }, rooms, quiz) {
  const sockets = new Set(), started = new Map();
  let peakBusySockets = 0;
  const count = (req,res) => {
    const socket = req.socket;
    sockets.add(socket);
    peakBusySockets = Math.max(peakBusySockets,sockets.size);
    res.once('close',() => sockets.delete(socket));
  };
  const samples = { first:[], retry:[], refresh:[], requestToTeacher:[] };
  const run = async (room,student) => {
    const { lessonId } = room;
    const key = randomUUID();
    const submit = quiz
      ? () => student.lesson('interact',{lessonId,action:'answer',activityId:last(room.launched).id,
          answer:student.answer,revision:0},200,key)
      : () => student.lesson('check-in',{lessonId,code:room.initial.code},200,key);
    let version = 0;
    started.set(student.member,performance.now());
    for (const [name,send] of [['first',submit],['retry',submit],['refresh',() => student.lesson('detail',{lessonId})]]) {
      const start = name === 'first' ? started.get(student.member) : performance.now();
      const view = await send();
      samples[name].push(performance.now()-start);
      assert.ok(view.id === lessonId && view.version >= version && view.status === 'present');
      assert.ok(!('code' in view || 'roster' in view));
      assert.deepEqual(view.groups.map(g=>g.id),[room.groupId]);
      if (quiz) {
        assert.equal(last(view).responses.length,1);
        const [row]=last(view).responses;
        assert.ok(row.memberId === student.member && row.answer === student.answer && row.revision === 1);
      }
      version = view.version;
    }
  };
  http.on('request',count);
  const start = performance.now();
  try {
    const watches = rooms.map(room => observe(room,quiz,started,samples.requestToTeacher));
    const students = Array.from({length:size},(_,i) => rooms.map(room => run(room,room.students[i]))).flat();
    await all([...watches,...students]);
  } finally {
    http.off('request',count);
  }
  const elapsedMs = ms(performance.now()-start);
  const perClass = [];
  let lost=0, duplicates=0, unexpected=0;
  for (const room of rooms) {
    const { lessonId,students } = room;
    const {rows} = await db.query(quiz
      ? 'SELECT member_id FROM responses WHERE lesson_id=$1 AND status=\'answered\''
      : 'SELECT member_id FROM attendance WHERE lesson_id=$1 AND status=\'present\'',[lessonId]);
    const actual = new Set(rows.map(r=>r.member_id));
    const expected = new Set(students.map(s=>s.member));
    perClass.push(actual.size);
    duplicates += rows.length - actual.size;
    lost += students.filter(s => !actual.has(s.member)).length;
    unexpected += [...actual].filter(id=>!expected.has(id)).length;
    const action = quiz ? 'activity.answer' : 'check-in';
    for (const table of ['lesson_events','lesson_receipts']) {
      assert.equal((await db.query(`SELECT FROM ${table} WHERE lesson_id=$1 AND action=$2`,
        [lessonId,action])).rowCount,size);
    }
    assert.equal((await db.query(quiz ? 'SELECT FROM response_versions WHERE lesson_id=$1'
      : 'SELECT FROM attendance_changes WHERE lesson_id=$1',[lessonId])).rowCount,size);
  }
  assert.deepEqual({lost,duplicates,unexpected},{lost:0,duplicates:0,unexpected:0});
  const p95Ms = {};
  for (const [metric,times] of Object.entries(samples)) {
    assert.equal(times.length,size*rooms.length);
    p95Ms[metric] = ms(times.sort((a,b)=>a-b)[Math.ceil(times.length*0.95)-1]);
  }
  return { peakBusySockets, elapsedMs, successful:samples.first.length, perClass, lost, duplicates,
    unexpected, retries:samples.retry.length, refreshed:samples.refresh.length, teacherObservations:samples.requestToTeacher.length, p95Ms };
}

async function scoreOnce(db,room) {
  const {teacher,lessonId,launched,students} = room;
  const done = await teacher.lesson('interact',{lessonId,action:'collect',activityId:last(launched).id});
  const row = last(done).responses.find(r=>r.memberId===students[0].member);
  const key = randomUUID();
  const score = () => teacher.lesson('interact',{lessonId,action:'evaluate',responseId:row.id,
    revision:row.revision,label:'流畅',points:2},200,key);
  const results=await Promise.all([score(),score()]);
  assert.equal(results[0].eventId,results[1].eventId);
  assert.equal((await students[0].lesson('detail',{lessonId})).activity.score,2);
  const entries = await db.query('SELECT delta FROM score_entries WHERE lesson_id=$1',[lessonId]);
  assert.deepEqual(entries.rows,[{delta:2}]);
  return {requests:results.length,entries:entries.rowCount};
}

// Drop only the designated HTTP response after processing. The server still
// commits any business action; this client sees a transport failure.
async function dropResponse(http,key,send) {
  let dropped = false;
  const cut = (req,res) => {
    if (req.headers['idempotency-key'] !== key) return;
    res.end = () => {
      dropped = res.statusCode===200;
      res.destroy();
      return res;
    };
  };
  http.prependListener('request',cut);
  try {
    await assert.rejects(send, {name:'TypeError'});
    assert.ok(dropped,'Did not drop a successful HTTP response');
  } finally {
    http.off('request',cut);
  }
}

async function recovery({http,restart},[a,b]) {
  const teacher = a.teacher;
  const [offline,submitted] = a.students;
  const questionId = randomUUID();
  const {versionId} = await teacher.paper('save',{title:'试用课练习',source:'manual',minutes:0,
    revision:0,extension:false,questions:[{id:questionId,kind:'blank',prompt:'写出数值',
    answer:'1',options:[],parts:[],points:10,extension:'',rubric:''}]});
  const target = {versionId,targets:[{groupId:a.groupId,dueAt:new Date(Date.now()+3600000).toISOString()}]};
  const {token} = await teacher.paper('preview',target);
  const {assignmentId} = await teacher.paper('publish',{...target,token});
  const save = async student => {
    const {recipientId} = (await student.paper('tasks')).items.find(r=>r.assignmentId===assignmentId);
    await student.paper('start',{recipientId});
    const entries=[{questionId,body:'1',revision:0,part:0,fileIds:[],extension:false}];
    const {drafts} = await student.paper('draft',{recipientId,entries,attempt:0});
    return {recipientId,drafts};
  };
  const unfinished = await save(offline);
  const finished = await save(submitted);
  const submitKey=randomUUID();
  const submit = () => submitted.paper('submit',{recipientId:finished.recipientId,
    entries:finished.drafts,attempt:0,allowMissing:false},200,submitKey);
  const {receipt}=await submit();
  assert.equal(receipt.attempt,1);

  const inbox = async who => (await who.community('message-list')).items;
  const contact = async who => (await inbox(who)).find(r => r.groupId===a.groupId && r.kind==='class');
  const room = (await contact(teacher)).room;
  const studentRoom = (await contact(offline)).room;
  const key = randomUUID();
  const first = () => teacher.community('message-send',{room,kind:'notice',body:'第一条试用通知'},200,key);
  // Interrupt both acknowledgement and inbox delivery. The second notice is
  // sent while the reader is offline, then its first successful poll follows restart.
  await dropResponse(http,key,first);
  const pollKey = randomUUID();
  await dropResponse(http,pollKey,() => offline.community('message-detail',{room:studentRoom},200,pollKey));
  const second = await teacher.community('message-send',{room,kind:'notice',body:'第二条试用通知'});
  const began = performance.now();
  await restart();
  const restartMs=ms(performance.now()-began);
  const replay = await first();
  assert.equal(replay.seq,1);
  assert.equal(second.seq,2);
  assert.equal((await contact(offline)).unread,2);
  const {items} = await offline.community('message-detail',{room:studentRoom});
  assert.deepEqual(items.map(r=>r.seq),[1,2]);
  assert.deepEqual(items.map(r=>r.body),['第一条试用通知','第二条试用通知']);
  assert.ok(!(await contact(b.students[0])));
  await b.students[0].community('message-detail',{room:studentRoom},404);
  assert.deepEqual((await submit()).receipt,receipt);
  assert.deepEqual((await submitted.paper('view',{recipientId:finished.recipientId})).receipt,receipt);
  const draft = await offline.paper('view',{recipientId:unfinished.recipientId});
  assert.deepEqual(draft.drafts,unfinished.drafts);
  await offline.paper('draft',{recipientId:unfinished.recipientId,attempt:0,
    entries:[{...draft.drafts[0],revision:0,body:'旧草稿'}]},409);
  assert.deepEqual((await offline.paper('view',{recipientId:unfinished.recipientId})).drafts,unfinished.drafts);
  let recoveredAnswers=0;
  for (const {teacher,lessonId,students} of [a,b]) {
    const current = await teacher.lesson('detail',{lessonId});
    assert.equal(current.present,size);
    assert.equal(last(current).responses.length,size);
    recoveredAnswers+=last(current).responses.length;
    for (const student of students)
      assert.equal(last(current).responses.find(r=>r.memberId===student.member)?.answer,student.answer);
    assert.equal((await students[0].lesson('detail',{lessonId})).activity.score,2);
  }
  return { restartMs, restartAndAllChecksMs:ms(performance.now()-began), recoveredNotices:items.length,
    droppedAcknowledgements:1, droppedInboxResponses:1, duplicateNotices:items.length-new Set(items.map(r=>r.seq)).size,
    recoveredAnswers, recoveredDrafts:draft.drafts.length,
    staleDraftRejected:true, submissionReceiptUnchanged:true };
}

test('P11 local pilot: two concurrent classes, message interruption, offline edits and API restart',
  async () => {
    const report = {startedAt:new Date().toISOString(),environment:'loopback-db-test',
      classes:2,studentsPerClass:size,ok:false};
    await mkdir(reportDir,{recursive:true});
    try {
      await withAcademicDatabase(async env => {
        report.migrations = (await env.db.query('SELECT FROM _prisma_migrations WHERE finished_at IS NOT NULL')).rowCount;
        const login = name => signIn(env.make,env.passwords,name);
        const admin=await login('schooladmin01');
        const a=await openClass(env,admin,await login('teacher02'),'A');
        const b=await openClass(env,admin,await login('teacher03'),'B');
        const rooms=[a,b];
        report.checkIn=await burst(env,rooms,false);
        for (const r of rooms) {
          r.launched=await r.teacher.lesson('interact',{lessonId:r.lessonId,
            action:'launch',kind:'quiz',prompt:'列出一条课堂要点'});
        }
        report.answer=await burst(env,rooms,true);
        await a.students[0].lesson('detail',{lessonId:b.lessonId},404);
        await b.students[0].lesson('detail',{lessonId:a.lessonId},404);
        const scored=await Promise.all(rooms.map(room => scoreOnce(env.db,room)));
        const scoreEntries=scored.reduce((sum,row)=>sum+row.entries,0);
        report.scoring={ concurrentRequests:scored.reduce((sum,row)=>sum+row.requests,0),
          scoreEntries, duplicates:scoreEntries-rooms.length };
        report.recovery=await recovery(env,rooms);
      });
      report.ok=true;
    } finally {
      report.completedAt=new Date().toISOString();
      await writeFile(reportFile,JSON.stringify(report,null,2)+'\n','utf8');
    }
  });
