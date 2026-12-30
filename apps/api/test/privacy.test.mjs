import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {signIn,withAcademicDatabase} from './academic-fixture.mjs';

const version='trial-v2';
test('P11 trial edition, optional classroom sync and withdrawal',async t=>withAcademicDatabase(
  async({make,passwords,db,restart})=>{
    const enter=async(account,trialVersion=version,status=200)=>{
      const client=make();
      await client.auth('me');
      await client.auth('password',{account,password:passwords[account],personal:false,consent:true,trialVersion},status);
      return client;
    };
    const old=await signIn(make,passwords,'student01');
    const choice={revision:0,role:'student',enabled:true,version};
    await t.test('older sign-in records only what was shown, unknown editions roll back',async()=>{
      const state=await old.privacy('status');
      assert.equal(state.version,version);
      assert.equal(state.available,false);
      assert.equal(state.enabled,false);
      assert.deepEqual(state.accepted.map(r=>r.version),['trial-v1']);
      await old.privacy('choice',choice,403);
      await enter('student01','unseen',400);
      assert.equal((await db.query('SELECT FROM user_consents')).rowCount,1);
      assert.equal((await db.query('SELECT FROM sessions')).rowCount,1);
    });
    const [one,pc,peer,teacher,foreign,admin]=await Promise.all(
      ['student01','student01','student02','teacher02','student05','schooladmin01'].map(a=>enter(a)));
    const key=randomUUID();
    const summary={role:'student',revision:1};
    const wid=one.user.active.workspaceId;
    const sid=one.user.sessionId;
    const idle=async()=>+(await db.query('SELECT last_seen_at FROM sessions WHERE id=$1',[sid])).rows[0].last_seen_at;
    const own=async()=>db.query('SELECT * FROM privacy_choices WHERE member_id=$1',[one.user.active.memberId]);
    await t.test('current and historical notices are account scoped, sync starts off, authorization is mandatory',async()=>{
      const state=await one.privacy('status');
      assert.deepEqual(state.accepted.map(e=>e.version).sort(),['trial-v1',version]);
      assert.ok(state.accepted.every(e=>Date.parse(e.createdAt)));
      assert.deepEqual({...state,accepted:[]},{version,enabled:false,available:true,accepted:[],revision:0,history:[],more:false});
      assert.deepEqual((await peer.privacy('status')).accepted.map(e=>e.version),[version]);
      await make().privacy('status',{},401);
      await one.privacy('status',{},403,key,{'X-CSRF-Token':'invalid'});
      await one.privacy('status',{},403,key,{'X-Workspace-Id':foreign.user.active.workspaceId});
      await one.privacy('status',{},403,key,{origin:'https://elsewhere.example'});
      await one.privacy('summary',summary,403);
      await one.privacy('choice',choice,403,key,{'X-Workspace-Id':''});
      await one.privacy('choice',{...choice,role:'teacher'},403);
      await one.privacy('choice',{...choice,memberId:peer.user.active.memberId},400);
      await one.privacy('choice',{...choice,enabled:1},400);
      await one.privacy('choice',{...choice,version:'trial-v1'},409);
      await admin.privacy('choice',{...choice,role:'admin'},403);
      assert.equal((await own()).rowCount,0);
    });
    await t.test('concurrent opt-in is idempotent, linked only to this workspace member and role',async()=>{
      const [a,b]=await Promise.all([one,pc].map(c=>c.privacy('choice',choice,200,key)));
      assert.deepEqual(a,b);
      assert.equal(a.revision,1);
      assert.equal(a.history[0].version,version);
      assert.equal((await own()).rowCount,1);
      await one.privacy('choice',{...choice,enabled:false},409,key);
      await one.privacy('choice',choice,409);
      await one.privacy('summary',{...summary,revision:0},409);
      await one.privacy('summary',{...summary,memberId:peer.user.active.memberId},400);
      await peer.privacy('summary',summary,403);
      assert.equal((await peer.privacy('status')).history.length,0);
      assert.equal((await foreign.privacy('status')).history.length,0);
      assert.equal((await teacher.privacy('status')).enabled,false);
    });
    const groupId=(await teacher.academic('catalog')).items[0].id;
    const live=await teacher.lesson('start',{groupIds:[groupId]});
    await t.test('public desktop polling and automatic read receipts never renew idle time',async()=>{
      const lead=await enter('teacher01');
      const student=await enter('student01');
      const age=async(who,minutes)=>+(await db.query(`UPDATE sessions SET last_seen_at=now()-$2::int*interval '1 minute'
        WHERE id=$1 RETURNING last_seen_at`,[who.user.sessionId,minutes])).rows[0].last_seen_at;
      const seen=async who=>+(await db.query('SELECT last_seen_at FROM sessions WHERE id=$1',[who.user.sessionId])).rows[0].last_seen_at;
      const contact=(await lead.community('message-list')).items.find(r=>r.groupId===groupId &&
        r.peerId===student.user.active.memberId);
      await lead.community('message-send',{room:contact.room,body:'试点课堂提醒'});
      const started=await age(student,14);
      await student.auth('me');
      await student.community('preference-get');
      await student.community('message-list',{alertsOnly:true});
      const inbox=await student.community('message-list');
      const {room}=inbox.items.find(r=>r.groupId===groupId && r.peerId===lead.user.active.memberId);
      const last=(await student.community('message-detail',{room})).items.at(-1);
      await student.community('message-update',{room,readSeq:last.seq});
      await student.lesson('list');
      await student.lesson('watch',{lessonId:live.id,version:0});
      await student.privacy('summary',summary);
      assert.equal(await seen(student),started);
      const instructorSeen=await age(lead,14);
      await lead.agent('weekly-list',{groupId});
      assert.equal(await seen(lead),instructorSeen);
      await student.community('message-update',{room,readSeq:last.seq,pinned:true});
      assert.ok((await seen(student))>started);
      await age(student,16);
      await student.community('message-list',{alertsOnly:true},401);
      await student.lesson('watch',{lessonId:live.id,version:0},401);
      assert.equal((await student.auth('me')).user,null);
    });
    const snapshot=async who=>{
      const {asOf,...counts}=await who.privacy('summary',{role:who.user.active.role,revision:1});
      assert.ok(Date.parse(asOf));
      return counts;
    };
    await t.test('live view counts only the caller, no original records, polling never extends the public session',async()=>{
      const before=await idle();
      assert.deepEqual(await snapshot(one),{revision:1,lessons:1,completed:0});
      assert.equal(await idle(),before);
      await peer.lesson('check-in',{lessonId:live.id,code:live.code});
      assert.equal((await snapshot(one)).completed,0);
      await one.lesson('check-in',{lessonId:live.id,code:live.code});
      assert.deepEqual(await snapshot(pc),{revision:1,lessons:1,completed:1});
      await teacher.privacy('choice',{...choice,role:'teacher'});
      assert.deepEqual(await snapshot(teacher),{revision:1,lessons:1,completed:0});
      await teacher.lesson('command',{lessonId:live.id,command:'finish'});
      assert.deepEqual(await snapshot(teacher),{revision:1,lessons:1,completed:1});
    });
    await t.test('withdrawal survives restart and replay, no further analytics reads, required attendance retained',async()=>{
      const disable={...choice,revision:1,enabled:false};
      const response=await pc.privacy('choice',disable);
      assert.equal(response.enabled,false);
      assert.deepEqual(response.history.map(h=>h.enabled),[false,true]);
      assert.ok(response.history.every(h=>h.version===version && Date.parse(h.createdAt)));
      await restart();
      assert.deepEqual(await one.privacy('choice',choice,200,key),response);
      assert.equal((await own()).rowCount,2);
      await db.query('BEGIN');
      try {
        // A regression reading academic records after revocation would wait for this lock.
        await db.query('LOCK TABLE attendance IN ACCESS EXCLUSIVE MODE');
        await one.privacy('summary',summary,403);
        assert.deepEqual(await one.privacy('status'),response);
      } finally { await db.query('ROLLBACK'); }
      assert.equal((await one.lesson('detail',{lessonId:live.id})).status,'present');
      assert.equal((await teacher.privacy('status')).enabled,true);
      const again=await one.privacy('choice',{...choice,revision:2});
      assert.equal(again.enabled,true);
      await pc.privacy('summary',summary,409);
      await pc.privacy('choice',disable,409);
      await db.query('UPDATE enrollments SET ended_at=now() WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3',
        [wid,groupId,one.user.active.memberId]);
      const reduced=await one.privacy('summary',{role:'student',revision:3});
      assert.equal(reduced.lessons,0);
      assert.equal(reduced.completed,0);
      await pc.auth('leave',{});
      const account=await pc.privacy('status');
      assert.deepEqual(account.accepted,response.accepted);
      assert.equal(account.available,false);
      assert.deepEqual(account.history,[]);
      await pc.privacy('summary',summary,403);
      await one.auth('logout',{});
      await one.privacy('status',{},401);
    });
  }
));
