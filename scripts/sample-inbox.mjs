import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {academicClient, signIn} from '../apps/api/test/academic-fixture.mjs';

// PC07-D uses only disposable API accounts. Room ids are per membership, so
// look up each participant's own id even when both ends share one thread.
const label='电路原理 · 电气 2401';
const member=person=>person.user.active.memberId;
const mail=(person,action,body)=>person.community('message-'+action,body);
const list=async person=>(await mail(person,'list',{notifications:true})).items;
const send=(person,room,body,kind='text')=>mail(person,'send',{room,kind,body});

async function assignment(teacher,student,groupId) {
  const title='一阶暂态三要素法课后巩固',questionId=randomUUID();
  const {versionId}=await teacher.paper('save',{
    source:'manual',revision:0,minutes:0,extension:false,title,
    questions:[{id:questionId,kind:'text',prompt:'一阶电路响应的三要素是什么？',
      answer:'初始值、稳态值、时间常数。',knowledge:'一阶暂态',points:100,rubric:'',
      parts:[],options:[],extension:''}],
  });
  const targets=[{groupId,dueAt:new Date(Date.now()+86400000).toISOString()}];
  const {token}=await teacher.paper('preview',{versionId,targets});
  const {assignmentId}=await teacher.paper('publish',{versionId,targets,token});
  const {recipientId}=(await student.paper('tasks')).items.find(item=>item.title===title);
  await student.paper('start',{recipientId});
  const entries=[{questionId,body:'初始值、稳态值、时间常数。',revision:0,part:0,fileIds:[],extension:false}];
  const {drafts}=await student.paper('draft',{recipientId,entries});
  await student.paper('submit',{recipientId,entries:drafts,allowMissing:false});
  const preview=await mail(teacher,'preview',{assignmentId,groupId});
  assert.equal(preview.items.length,2);
  assert.ok(preview.items.every(item=>item.recipientId!==recipientId));
}

async function conversations(teacher,student,peer,colleague) {
  const [t,s,p,c]=await Promise.all([teacher,student,peer,colleague].map(list));
  const find=(items,recipient)=>items.find(r=>r.group===label &&
    (recipient?r.peerId===member(recipient):r.kind==='class'));
  const group=find(t),course=find(s);
  assert.ok(group?.canPublish && group.groupId===course.groupId);
  const title='实验学习小组';
  const team=await mail(teacher,'team',{title,groupId:group.groupId,memberIds:[member(student),member(peer)]});
  await send(teacher,team.room,'下周一下午实验室见。');
  const joined=(await list(student)).find(item=>item.title===title);
  await mail(student,'update',{room:joined.room,readSeq:joined.lastSeq,muted:true});

  await send(colleague,find(c,student).room,'好的，谢谢！');
  await mail(student,'update',{room:find(s,colleague).room,readSeq:1});
  await send(peer,find(p,student).room,'第四章的课后题你做完了吗？');
  await send(peer,find(p,teacher).room,'老师，实验分组名单已确认。');
  await send(student,find(s,teacher).room,'周老师，换路瞬间电容的电流为什么可以改变？');
  await send(teacher,find(t,student).room,'换路时，如果电流有限，电容两端的电压就不会突变。\n但外电路变了，电流可以突变。');
  await send(teacher,find(t,student).room,'先画出换路瞬间的等效图，再用欧姆定律算一下。');

  await send(teacher,group.room,'各位同学，本周课件和课后巩固题已更新，有疑问随时在群里或私信反馈。');
  await send(student,course.room,'收到周老师！正在整理三要素推导笔记。');
  await send(teacher,group.room,'本周一阶暂态课后巩固与实验讲义已同步，请按时完成。','notice');
  for (const [person,items,recipient] of [[teacher,t,student],[student,s,teacher]]) {
    const room=find(items).room;
    await mail(person,'update',{room,readSeq:3,pinned:true});
    await mail(person,'update',{room:find(items,recipient).room,readSeq:3});
    const inbox=await mail(person,'list',{notifications:true});
    assert.equal(inbox.items[0].room,room);
    assert.equal(inbox.items[1].peerId,member(recipient));
    assert.equal(find(inbox.items,peer).unread,1);
    assert.ok(inbox.notifications.some(n=>n.room===room && n.preview.includes('巩固')));
    assert.equal((await mail(person,'detail',{room,q:'巩固'})).total,2);
    assert.equal((await mail(person,'detail',{room,shared:true})).total,1);
  }
  return group.groupId;
}

export async function prepareInbox(db,target,origin,passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name,/^afterbell_account_[a-z0-9_]+$/);
  for (const url of [target,origin]) assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const clients=[];
  try {
    for (const account of ['teacher01','student01','student02','teacher02'])
      clients.push(await signIn(()=>academicClient(()=>target,origin),passwords,account));
    const groupId=await conversations(...clients);
    await assignment(clients[0],clients[1],groupId);
  } finally {
    await Promise.all(clients.map(client=>client.auth('logout',{})));
  }
}
