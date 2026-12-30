import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { withAcademicDatabase, signIn } from './academic-fixture.mjs';

test('P04 independent lessons, classroom access, check-in and recovery', async t => withAcademicDatabase(async env => {
  const { db, make, passwords, restart } = env;
  const login = name => signIn(make,passwords,name);
  const [lead,a,b,c,one,two,three,other,foreign,admin] = await Promise.all(
    ['teacher01','teacher02','teacher03','teacher04','student01','student02','student03',
      'student04','student05','schooladmin01'].map(login));
  const groups = await Promise.all([a,b,c].map(async x => (await x.academic('catalog')).items[0].id));
  const start = (client,ids,status,key) => client.lesson('start',{groupIds:ids},status,key);
  const sessions = await Promise.all([a,b,c].map((client,i)=>start(client,[groups[i]])));
  const [first,second,third] = sessions;
  const lessonId = first.id;
  const read = (client, id=lessonId,status=200) => client.lesson('detail',{lessonId:id},status);
  const command = (client,cmd,extra={},status=200,key=randomUUID()) =>
    client.lesson('command',{lessonId,command:cmd,...extra},status,key);
  const check = (client,code,status=200,key=randomUUID()) => client.lesson('check-in',{lessonId,code},status,key);
  const key = randomUUID();
  let current;
  await t.test('three classes stay separate across schools, roles and course memberships', async () => {
    assert.equal(new Set(sessions.map(s=>s.id)).size,3);
    for (const room of sessions) assert.equal(room.present,0);
    assert.equal(first.total,3);
    assert.equal((await start(a,[groups[0]])).id,lessonId);
    await start(lead,[groups[0]],409);
    await start(b,[groups[0]],404);
    await start(one,[groups[0]],403);
    await read(admin,lessonId,403);
    await make().lesson('list',{},401);
    await one.lesson('list',{},403,key,{'X-CSRF-Token':'bad'});
    await one.lesson('list',{},403,key,{'X-Workspace-Id':foreign.user.active.workspaceId});
    await read(b,lessonId,404);
    await read(one,second.id,404);
    await read(foreign,lessonId,404);
    await check(other,first.code,404);
    await check(foreign,first.code,404);
    await one.lesson('check-in',{lessonId,code:first.code,memberId:two.user.active.memberId},400);
    await command(one,'finish',{},403);
    const own = await read(one);
    assert.ok(!('code' in own || 'roster' in own));
    assert.equal(own.status,'absent');
    assert.equal((await one.lesson('list')).total,1);
  });

  await t.test('rotation, failed attempt limit, committed updates, retries and deduplication',async()=>{
    current = await command(a,'rotate');
    assert.ok(current.code !== first.code);
    await check(one,first.code,400);
    for (let i=0;i<5;i++) await check(two,first.code,400);
    await check(two,current.code,429);
    const watch=a.lesson('watch',{lessonId,version:current.version});
    const replies=await Promise.all([check(one,current.code,200,key),check(one,current.code,200,key)]);
    assert.equal(replies[0].present,1);
    assert.equal(replies[0].version,replies[1].version);
    assert.equal((await watch).eventId,replies[0].eventId);
    await check(one,first.code,409,key);
    assert.equal((await check(one,current.code)).present,1);
    assert.equal((await check(three,current.code)).present,2);
    assert.equal((await read(b,second.id)).present,0);
    assert.equal((await read(c,third.id)).present,0);
    const {rows} = await db.query('SELECT member_id FROM attendance WHERE lesson_id=$1',[lessonId]);
    assert.equal(rows.length,2);
    assert.equal(new Set(rows.map(x=>x.member_id)).size,2);
  });

  await t.test('API restart retains code, versions and original receipts, stale subscriptions lose access',async()=>{
    const prior=await read(a);
    await restart();
    const resumed=await read(a);
    assert.ok(resumed.code===prior.code);
    assert.equal(resumed.eventId,prior.eventId);
    assert.equal((await check(one,current.code,200,key)).present,2);
    const another=await login('student01');
    const old=another.lesson('watch',{lessonId,version:resumed.version},401);
    await one.auth('revoke',{sessionId:another.user.sessionId});
    await old;
    await read(another,lessonId,401);
    assert.equal((await read(one)).present,2);
  });

  await t.test('expiry, reopened code, makeup approval, manual correction, closing and old requests',async()=>{
    const memberId=two.user.active.memberId;
    await db.query("UPDATE lessons SET expires_at=now()-interval '1 second' WHERE id=$1",[lessonId]);
    assert.ok(!(await read(a)).code);
    await check(two,current.code,409);
    const opened=await command(a,'open');
    assert.ok(opened.code!==current.code);
    await command(a,'close');
    await check(two,opened.code,409);
    assert.equal((await command(two,'request')).status,'pending');
    await command(a,'finish',{},409);
    await command(a,'approve',{memberId,version:1},409);
    assert.equal((await command(a,'approve',{memberId})).present,3);
    await command(a,'approve',{memberId},409);
    assert.equal((await command(a,'mark',{memberId,status:'absent'})).present,2);
    const { rows }=await db.query('SELECT action,actor_id FROM attendance_changes WHERE member_id=$1 AND lesson_id=$2 ORDER BY created_at',[memberId,lessonId]);
    assert.deepEqual(rows.map(r=>r.action),['request','approve','mark']);
    assert.equal(rows[1].actor_id,a.user.active.memberId);
    const endKey=randomUUID();
    const done=await command(a,'finish',{},200,endKey);
    assert.equal((await command(a,'finish',{},200,endKey)).version,done.version);
    await check(one,current.code,409,key);
    await command(a,'open',{},409);
    assert.equal((await one.lesson('list',{history:true})).items[0].present,2);
    assert.equal((await a.lesson('list')).total,0);
    const events=await db.query('SELECT version FROM lesson_events WHERE lesson_id=$1 ORDER BY version',[lessonId]);
    assert.deepEqual(events.rows.map(r=>r.version),Array.from({length:done.version},(_,i)=>i+1));
  });

  await t.test('merged classes deduplicate students, a withdrawal invalidates watch, revocation releases a class',async()=>{
    await b.lesson('command',{lessonId:second.id,command:'finish'});
    const link=await b.academic('invite',{groupId:groups[1]});
    await one.academic('enroll',{invite:link.invite});
    const combined=await start(lead,groups.slice(0,2));
    assert.equal(combined.total,4);
    assert.equal((await read(one,combined.id)).groups.length,2);
    assert.equal((await read(other,combined.id)).groups.length,1);
    const watch=other.lesson('watch',{lessonId:combined.id,version:combined.version},404);
    await other.academic('drop',{groupId:groups[1]});
    await watch;
    const school=await admin.academic('admin-overview');
    const assignment=school.assignments.find(r=>r.groupId===groups[1] && r.memberId===lead.user.active.memberId);
    await admin.academic('admin-review',{id:assignment.id,status:'revoked',canPublish:false});
    await read(lead,combined.id,404);
    const again=await start(a,[groups[0]]);
    assert.ok(again.id!==first.id && again.present===0);
    const {rows}=await db.query('SELECT action FROM lesson_events WHERE lesson_id=$1 ORDER BY version DESC',[combined.id]);
    assert.equal(rows[0].action,'assignment-ended');
  });
}));
