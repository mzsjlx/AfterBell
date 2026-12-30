import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const call=(who,action,body={},status=200,key,headers)=>who.community('message-'+action,body,status,key,headers);
const inbox=async who=>(await call(who,'list')).items;
const member=who=>who.user.active.memberId;
const detail=(who,room,input={},status=200)=>call(who,'detail',{room,...input},status);
const send=(who,room,body,key,status=200)=>call(who,'send',{room,body},status,key);

test('P09 messaging, current course relationships, private reminders and replay',async t=>
  withAcademicDatabase(async ({make,db,passwords,restart})=>{
    const [teacher,co,alice,second,bob,other,foreign,admin]=await Promise.all(
      ['teacher01','teacher02','student01','student01','student02','student04','student05','schooladmin01']
      .map(name=>signIn(make,passwords,name)));
    const groupId=(await teacher.paper('catalog')).groups.find(g=>g.name==='电气 2401').id;
    const contact=async (who,peer)=>(await inbox(who)).find(r=>r.groupId===groupId &&
      (peer ? r.peerId===member(peer) : r.kind==='class'));
    const direct=(await contact(teacher,alice)).room;
    const mine=(await contact(alice,teacher)).room;
    const group=(await contact(teacher)).room;
    const ownGroup=(await contact(alice)).room;
    const key=randomUUID();
    const body='课堂复习要点';
    await t.test('message scope includes both current memberships and tenant; writes require CSRF',async()=>{
      await call(admin,'list',{},403);
      await call(alice,'list',{},403,randomUUID(),{'X-Workspace-Id':foreign.user.active.workspaceId});
      await call(alice,'send',{room:mine,body},403,randomUUID(),{'X-CSRF-Token':'invalid'});
      for (const who of [bob,co,other,foreign]) {
        await detail(who,mine,{q:body},404);
        await send(who,mine,body,randomUUID(),404);
      }
      assert.notEqual(direct,mine);
      await call(alice,'send',{room:ownGroup,kind:'notice',body},403);
      assert.equal((await contact(teacher)).canPublish,true);
      const readOnly=await contact(co);
      assert.equal(readOnly.canPublish,false);
      await call(co,'send',{room:readOnly.room,kind:'notice',body},403);
      await call(teacher,'send',{room:direct,kind:'lesson',body},403);
      await call(teacher,'send',{room:direct,kind:'task',body},400);
      await send(teacher,direct,' ',randomUUID(),400);
      await send(teacher,direct,'字'.repeat(2001),randomUUID(),400);
      const colleague=await contact(teacher,co);
      assert.equal(colleague.role,'teacher');
      await send(teacher,colleague.room,'备课会');
      assert.equal((await contact(co,teacher)).unread,1);
    });

    await t.test('concurrent retries preserve sequence, pinned state and read watermark across restart',async()=>{
      const [a,b]=await Promise.all([send(alice,mine,body,key),send(second,mine,body,key)]);
      assert.deepEqual(a,b);
      assert.equal(a.seq,1);
      await send(second,mine,'不同内容',key,409);
      const concurrent=await Promise.all([send(teacher,direct,'已收到'),send(teacher,direct,'【课件分享】练习')]);
      assert.deepEqual(concurrent.map(r=>r.seq).sort(),[2,3]);
      await restart();
      assert.equal((await send(alice,mine,body,key)).seq,1);
      assert.equal((await contact(alice,teacher)).unread,2);
      const top=await detail(second,mine,{limit:2});
      assert.deepEqual(top.items.map(r=>r.seq),[2,3]);
      assert.equal(top.total,3);
      assert.equal((await detail(second,mine,{offset:2,limit:2})).items[0].body,body);
      assert.equal((await detail(second,mine,{q:'练习',shared:true})).total,1);
      await call(alice,'update',{room:mine,readSeq:100},400);
      await call(alice,'update',{room:mine,pinned:true,muted:true,readSeq:3});
      await call(second,'update',{room:mine,readSeq:1});
      await send(teacher,direct,'新消息');
      const room=await contact(second,teacher);
      assert.ok(room.muted && room.pinned && room.unread===1);
      assert.equal((await call(second,'list')).alerts,0);
      await call(alice,'update',{room:mine,clearSeq:3});
      assert.deepEqual((await detail(second,mine)).items.map(m=>m.body),['新消息']);
      assert.equal((await detail(teacher,direct)).total,4);
      assert.equal((await detail(second,mine,{q:body})).total,0);
      assert.equal((await contact(teacher,alice)).pinned,false);
    });

    let team;
    await t.test('only selected classmates join a team; class notifications do not cross groups',async()=>{
      for (const guest of [other,foreign]) await call(teacher,'team',{groupId,title:'课题组',memberIds:[member(guest)]},404);
      const req={groupId,title:'课题组',memberIds:[member(alice)]};
      const teamKey=randomUUID();
      const result=await call(teacher,'team',req,200,teamKey);
      assert.deepEqual(await call(teacher,'team',req,200,teamKey),result);
      team=(await inbox(alice)).find(r=>r.kind==='team').room;
      await send(teacher,result.room,'组内讨论');
      assert.equal((await detail(alice,team)).members.length,2);
      await send(alice,team,'【课堂笔记】\n课堂小结');
      const shared=await detail(teacher,result.room,{shared:true});
      assert.equal(shared.total,1);
      assert.equal(shared.items[0].body,'【课堂笔记】\n课堂小结');
      assert.ok(!(await inbox(bob)).some(r=>r.kind==='team'));
      const note={room:group,kind:'notice',body:'班级通知'};
      const noteKey=randomUUID();
      await call(teacher,'send',note,200,noteKey);
      await call(teacher,'send',note,200,noteKey);
      assert.equal((await detail(alice,ownGroup,{shared:true})).total,1);
      assert.ok(!(await inbox(other)).some(r=>r.lastText===note.body));
      await detail(bob,team,{},404);
    });

    const questionId=randomUUID();
    const {versionId}=await teacher.paper('save',{title:'复习检测',source:'manual',minutes:0,revision:0,extension:false,
      questions:[{id:questionId,kind:'blank',prompt:'写出数值',answer:'1',options:[],parts:[],points:10,extension:'',rubric:''}]});
    const draft={versionId,targets:[{groupId,dueAt:new Date(Date.now()+3600000).toISOString()}]};
    const {token}=await teacher.paper('preview',draft);
    const {assignmentId}=await teacher.paper('publish',{...draft,token});
    const scope={assignmentId,groupId};
    const reminders=async who=>(await detail(who,(await contact(who,teacher)).room)).items.filter(m=>m.kind==='task');
    const reminderKey=randomUUID();
    let confirmed;
    await t.test('preview invalidates on submission; send commits only private results once',async()=>{
      await call(bob,'preview',scope,403);
      await call(co,'preview',scope,404);
      const first=await call(teacher,'preview',scope);
      assert.equal(first.items.length,3);
      const recipientId=first.items.find(r=>r.number==='20240103').recipientId;
      await alice.paper('start',{recipientId});
      const entries=[{questionId,body:'1',revision:0,part:0,fileIds:[],extension:false}];
      const {drafts}=await alice.paper('draft',{recipientId,entries,attempt:0});
      await alice.paper('submit',{recipientId,entries:drafts,attempt:0,allowMissing:false});
      const body='请按时提交复习检测';
      await call(teacher,'remind',{...scope,token:first.token,body},409);
      assert.equal((await reminders(bob)).length,0);
      assert.equal((await call(teacher,'preview',{...scope,recipientId})).items.length,0);
      const latest=await call(teacher,'preview',scope);
      assert.equal(latest.items.length,2);
      confirmed={...scope,token:latest.token,body};
      const pair=await Promise.all([1,2].map(()=>call(teacher,'remind',confirmed,200,reminderKey)));
      assert.deepEqual(pair,[{sent:2},{sent:2}]);
      assert.equal((await reminders(alice)).length,0);
      const received=await reminders(bob);
      assert.equal(received.length,1);
      assert.equal(received[0].body,body);
      assert.equal((await bob.paper('view',{recipientId:received[0].recipientId})).assignmentId,assignmentId);
      assert.equal((await detail(teacher,group,{q:body})).total,0);
      assert.equal((await db.query("SELECT FROM mail_messages WHERE kind='task'")).rowCount,2);
      const receipts=await db.query('SELECT result FROM community_actions');
      assert.ok(!JSON.stringify(receipts.rows).includes(body));
    });

    await t.test('notification index respects personal scope, origin page, clear and read boundaries',async()=>{
      const notifications=(who,payload={})=>call(who,'list',{notifications:true,...payload});
      const taskList=(await notifications(bob)).notifications.filter(m=>m.kind==='task');
      assert.equal(taskList.length,1);
      const task=taskList[0];
      const source=(await detail(bob,task.room,{focusSeq:task.seq})).items.find(m=>m.seq===task.seq);
      assert.equal(source.recipientId,(await reminders(bob))[0].recipientId);
      assert.equal(source.assignmentId,assignmentId);
      assert.equal((await notifications(alice)).notifications.filter(n=>n.kind==='task').length,0);
      assert.equal((await notifications(other)).notificationTotal,0);
      assert.equal((await notifications(foreign)).notificationTotal,0);
      assert.equal((await notifications(alice,{alertsOnly:true})).notifications,undefined);
      const original=(await notifications(alice)).notifications.find(r=>r.room===ownGroup);
      assert.equal(original.kind,'notice');
      assert.equal(original.unread,true);
      await send(teacher,group,'【班级通知】普通文本不是系统通知');
      await call(teacher,'send',{room:group,body:'本周上课安排',kind:'lesson'});
      await send(bob,(await contact(bob)).room,'已收到');
      const first=await notifications(second,{limit:1});
      assert.equal(first.notificationTotal,2);
      assert.equal(first.notifications[0].kind,'lesson');
      const page2=await notifications(second,{limit:1,offset:1});
      assert.deepEqual(page2.notifications,[original]);
      assert.equal((await notifications(second,{q:'上课'})).notificationTotal,1);
      assert.equal((await notifications(second,{q:'普通文本'})).notificationTotal,0);
      const older=await detail(second,ownGroup,{limit:2,focusSeq:original.seq});
      assert.equal(older.offset,2);
      assert.equal(older.items[0].body,original.preview);
      assert.equal((await notifications(second)).notifications.filter(r=>r.unread).length,2);
      await call(alice,'update',{room:ownGroup,readSeq:original.seq});
      assert.equal((await notifications(second)).notifications.filter(r=>r.unread).length,1);
      await call(alice,'update',{room:ownGroup,clearSeq:original.seq});
      assert.equal((await notifications(second)).notificationTotal,1);
      const erased=await detail(second,ownGroup,{focusSeq:original.seq});
      assert.deepEqual(erased.items,[]);
      assert.equal(erased.offset,undefined);
      assert.equal((await notifications(teacher,{q:original.preview})).notifications[0].mine,true);
      await detail(second,ownGroup,{focusSeq:0},400);
      await detail(second,ownGroup,{focusSeq:1.2},400);
      await detail(bob,ownGroup,{focusSeq:original.seq},404);
    });

    await t.test('withdrawal cuts off old search, delivery, request replay and team access',async()=>{
      await alice.academic('drop',{groupId});
      assert.ok(!(await call(second,'list',{notifications:true})).notifications.some(n=>n.room===ownGroup));
      await detail(second,ownGroup,{focusSeq:1},404);
      for (const room of [mine,ownGroup,team]) await detail(second,room,{q:'复习'},404);
      await send(second,mine,body,key,404);
      await detail(teacher,direct,{},404);
      await call(teacher,'remind',confirmed,403,reminderKey);
      assert.ok(!(await inbox(alice)).some(r=>r.groupId===groupId));
      await send(teacher,group,'新的班级消息');
      await detail(second,ownGroup,{},404);
    });
  }));
