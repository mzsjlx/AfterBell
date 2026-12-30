import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';
import { quietAt, reminderPolicy } from '../dist/preference-service.js';

test('P09 quiet periods follow local wall time, including midnight and daylight saving',()=>{
  const schedule={quietMode:'schedule',quietStart:22*60,quietEnd:7*60,timeZone:'Asia/Shanghai'};
  const quiet=(iso,patch={})=>quietAt({...schedule,...patch},new Date(iso));
  assert.equal(quiet('2026-06-01T13:59:59Z'),false);
  assert.equal(quiet('2026-06-01T14:00:00Z'),true);
  assert.equal(quiet('2026-06-01T16:00:00Z'),true);
  assert.equal(quiet('2026-06-01T22:59:59Z'),true);
  assert.equal(quiet('2026-06-01T23:00:00Z'),false);
  assert.equal(quiet('2026-06-01T16:00:00Z',{quietMode:'off'}),false);
  assert.equal(quiet('2026-06-01T16:00:00Z',{timeZone:'UTC'}),false);
  const day={quietStart:9*60,quietEnd:12*60};
  assert.equal(quiet('2026-06-01T01:00:00Z',day),true);
  assert.equal(quiet('2026-06-01T04:00:00Z',day),false);
  const ny={timeZone:'America/New_York'};
  assert.equal(quiet('2026-01-01T02:30:00Z',ny),false);
  assert.equal(quiet('2026-07-01T02:30:00Z',ny),true);
});

test('P09 settings, helpful votes and school support queue',async t=>
  withAcademicDatabase(async({make,passwords,db,restart})=>{
    const [student,second,peer,teacher,admin,adminTwo,foreign] = await Promise.all(
      ['student01','student01','student02','teacher01','schooladmin01','schooladmin01','student05']
        .map(account=>signIn(make,passwords,account)));
    const read=who=>who.community('preference-get');
    const memberId=student.user.active.memberId;
    const workspaceId=student.user.active.workspaceId;
    await t.test('private preferences, optimistic revision and replay with CSRF and tenant checks',async()=>{
      const base=await read(student);
      assert.deepEqual(base,{
        revision:0,feedbackEnabled:true,message:true,lesson:true,task:true,quietMode:'off',quietStart:1320,
        quietEnd:420,timeZone:'Asia/Shanghai',density:'standard',eyeCare:false,
      });
      const key=randomUUID(), payload={...base,density:'comfortable',quietMode:'schedule',task:false,eyeCare:true};
      await student.community('preference-save',payload,403,key,{'X-CSRF-Token':'invalid'});
      await student.community('preference-get',{},403,key,{'X-Workspace-Id':foreign.user.active.workspaceId});
      for(const invalid of [{density:'wide'},{quietMode:'forever'},{quietStart:1440},{quietEnd:1320},
        {timeZone:'Mars/Olympus'},{message:'no'},{task:null}])
        await student.community('preference-save',{...payload,...invalid},400);
      const result=await student.community('preference-save',payload,200,key);
      assert.deepEqual(result,{revision:1});
      assert.deepEqual(await read(second),{...payload,revision:1});
      await second.community('preference-save',{...payload,message:false},409);
      await second.community('preference-save',{...payload,revision:1,quietMode:'lesson-only',task:true});
      assert.deepEqual(await student.community('preference-save',payload,200,key),result);
      await student.community('preference-save',{...payload,lesson:false},409,key);
      assert.equal((await read(student)).revision,2);
      assert.deepEqual(await read(peer),base);
      assert.deepEqual(await read(foreign),base);
      assert.deepEqual(await reminderPolicy({db,workspaceId,memberId}),
        {message:false,task:false,lesson:true,quiet:false});
      assert.equal((await db.query('SELECT FROM preference_versions')).rowCount,2);
    });
    await t.test('switching category and quiet mode affects badges without hiding messages',async()=>{
      const {items}=await teacher.community('message-list');
      const {room}=items.find(item=>item.kind==='class' && item.group.includes('电气 2401'));
      await teacher.community('message-send',{room,kind:'notice',body:'测试班级通知'});
      await teacher.community('message-send',{room,kind:'lesson',body:'测试课堂通知'});
      const check=async alerts=>{
        const list=await student.community('message-list');
        assert.equal(list.alerts,alerts);
        assert.equal(list.unread,2);
        const detail=await student.community('message-detail',{room:list.items.find(item=>item.unread===2).room});
        assert.deepEqual(detail.items.map(item=>item.kind),['notice','lesson']);
      };
      await check(1);
      const change=async patch=>student.community('preference-save',{...await read(student),...patch});
      await change({quietMode:'off',lesson:false,message:false});
      await check(0);
      const minute=Math.floor(Date.now()/60000)%1440;
      await change({quietMode:'schedule',message:true,lesson:true,timeZone:'UTC',
        quietStart:(minute+1435)%1440,quietEnd:(minute+5)%1440});
      await check(0);
      await change({quietMode:'off'});
      await check(2);
    });
    await t.test('help search, section filtering and per-member helpful votes',async()=>{
      const query={q:'草稿',section:'作业与成绩'};
      const help=who=>who.community('preference-help',query);
      const {items}=await help(student);
      assert.equal(items.length,1);
      assert.equal(items[0].article,'draft');
      assert.equal(items[0].helpful,false);
      await student.community('preference-vote',{article:'missing'},404);
      await Promise.all([student,second].map(who=>who.community('preference-vote',{article:'draft'})));
      assert.equal((await help(second)).items[0].helpful,true);
      assert.equal((await help(peer)).items[0].helpful,false);
      assert.equal((await db.query('SELECT FROM support_votes')).rowCount,1);
    });
    const submit={category:'issue',article:'draft',body:'匿名测试场景的反馈正文'};
    const key=randomUUID();
    const receipt=await student.community('preference-submit',submit,200,key);
    const ticketId=receipt.ticketId;
    const queue=(who,params={})=>who.community('preference-queue',params);
    const mine=(who,params={})=>who.community('preference-tickets',params);
    await t.test('feedback retries, personal history and cross-school administrator isolation',async()=>{
      assert.deepEqual(receipt,{ticketId,revision:0});
      assert.deepEqual(await second.community('preference-submit',submit,200,key),receipt);
      await student.community('preference-submit',{...submit,category:'experience'},409,key);
      for(const invalid of [{body:' '},{body:'a'.repeat(1501)},{category:'spam'}])
        await student.community('preference-submit',{...submit,...invalid},400);
      await student.community('preference-submit',{...submit,article:'missing'},404);
      const mineList=await mine(student);
      assert.equal(mineList.total,1);
      assert.equal(mineList.items[0].status,'submitted');
      assert.equal(mineList.items[0].article,'draft');
      assert.equal(mineList.items[0].body,submit.body);
      assert.equal((await mine(peer,{memberId,ticketId})).total,0);
      assert.equal((await mine(admin)).total,0);
      const foreignReceipt=await foreign.community('preference-submit',{category:'suggestion',body:'别校工单'});
      await student.community('preference-queue',{},403);
      await teacher.community('preference-queue',{},403);
      await teacher.community('preference-handle',{ticketId,revision:0},403);
      await admin.community('preference-handle',{ticketId:foreignReceipt.ticketId,revision:0},404);
      assert.equal((await queue(admin)).total,1);
      assert.ok(!('memberId' in (await queue(admin)).items[0]));
      await peer.community('preference-submit',{category:'experience',body:'页面体验测试'});
      const first=await queue(admin,{limit:1}), more=await queue(admin,{limit:1,offset:1});
      assert.equal(first.total,2);
      assert.equal(more.items[0].ticketId,ticketId);
      assert.notEqual(first.items[0].ticketId,ticketId);
      assert.equal((await mine(student)).total,1);
    });
    await t.test('controlled acceptance and reply history survive restart, receipts contain no free text',async()=>{
      const accept={ticketId,revision:0,reply:'系统测试受理说明'}, handle='preference-handle', request=randomUUID();
      const accepted=await admin.community(handle,accept,200,request);
      assert.deepEqual(accepted,{ticketId,revision:1});
      await adminTwo.community(handle,accept,409);
      assert.equal((await queue(admin,{status:'accepted'})).total,1);
      await admin.community(handle,{ticketId,revision:1,reply:'  '},400);
      const reply={ticketId,revision:1,reply:'反馈复核完成'};
      assert.deepEqual(await adminTwo.community(handle,reply),{ticketId,revision:2});
      await restart();
      assert.deepEqual(await admin.community(handle,accept,200,request),accepted);
      assert.equal((await queue(admin,{status:'resolved'})).total,1);
      const {items}=await mine(second);
      assert.equal(items[0].status,'resolved');
      assert.deepEqual(items[0].history.map(x=>x.reply),[accept.reply,reply.reply]);
      const {rows}=await db.query('SELECT action,result FROM community_actions');
      for(const needle of [submit.body,accept.reply,reply.reply])
        assert.equal(JSON.stringify(rows).includes(needle),false);
      assert.equal((await db.query('SELECT FROM support_actions')).rowCount,2);
    });
  }));
