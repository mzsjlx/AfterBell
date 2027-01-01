import assert from 'node:assert/strict';
import {academicClient, signIn} from '../apps/api/test/academic-fixture.mjs';

// PC07-C. All writes use the application API on a fresh local test school.
// External destinations are fixtures only, never requested by this script.
async function handout(teacher, groupId) {
  const title='第 6 章实验预习清单';
  const form=new FormData();
  form.append('meta',JSON.stringify({
    library:'course',groupId,title,category:'实验指导',folder:'第六章',
    summary:'换路前后各记录一次电容电压，比较仿真结果与初值计算。',
    download:true,retrieve:false,quiz:false,
  }));
  form.append('file',new Blob(['先标注电压和电流的参考方向。\n记录电容初始电压、终值与充电时间常数。']),title+'.txt');
  const {id,revision}=await teacher.material('upload',form);
  return {materialId:id,revision};
}

function timetable(now) {
  const day=86400000;
  const localDate=new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
  const at=(n,time)=>new Date(Date.parse(localDate+'T'+time+':00+08:00')+n*day).toISOString();
  return [
    {room:'实验楼 B204',capacity:6,startsAt:at(1,'14:00'),endsAt:at(1,'16:00')},
    {room:'实验楼 B204',capacity:8,startsAt:at(2,'16:15'),endsAt:at(2,'18:15')},
    {room:'实验楼 B208',capacity:1,startsAt:at(3,'09:30'),endsAt:at(3,'11:30')},
    {room:'开放实验室 A102',capacity:12,startsAt:at(4,'14:00'),endsAt:at(4,'16:00')},
  ];
}

async function projects(teacher,a,b,c,groupId) {
  const attachment=await handout(teacher,groupId);
  const catalog=await a.community('research-projects',{groupId});
  const slots=timetable(new Date(catalog.serverTime));
  const items=[
    {kind:'simulation',title:'RC 一阶电路阶跃响应在线仿真',url:'https://lab.example/rc',
      body:'15 分钟 · 一阶暂态\n调整电阻和电容，比较不同时间常数下的充电曲线。',slots,...attachment},
    {kind:'simulation',title:'RLC 串联谐振扫频与品质因数测绘',url:'https://lab.example/rlc',
      body:'20 分钟 · 串联谐振\n逐步改变频率，标注电流峰值与半功率点。'},
    {kind:'case',title:'双通道示波器错误接地导致波形失真案例',
      body:'8 分钟 · 实验操作\n读图并标记两个通道的参考点，说明失真的原因。'},
    {kind:'video',title:'串联谐振近共振现象实验演示视频',url:'https://lab.example/resonance',
      body:'03:40 · 串联谐振\n观察扫频过程中电流与电压的相位变化。'},
    {kind:'preview',title:'第 6 章实验预习清单与接线自检表',
      body:'6 分钟 · 一阶暂态\n根据清单核对电路图和仪器量程。',...attachment},
  ];
  for(const item of [...items].reverse()) await teacher.community('research-create',{groupId,...item});
  const list=async who=>(await who.community('research-projects',{groupId})).projects;
  const rows=await list(a);
  assert.deepEqual(rows.map(r=>r.title),items.map(r=>r.title));
  const main=rows[0];
  const resource=await a.community('research-resource',{groupId,id:main.id});
  assert.equal(resource.materialId,attachment.materialId);
  assert.equal(resource.url,items[0].url);
  const mine=await a.community('research-book',{groupId,id:main.slots[1].id});
  // Race two valid student requests for the last seat. The winner may vary.
  const seat={groupId,id:main.slots[2].id};
  const results=await Promise.all([b,c].map(who=>who.community('research-book',seat,[200,409])));
  assert.equal(results.filter(r=>r.id).length,1);
  const student=(await list(a))[0];
  assert.deepEqual(student.slots.map(s=>s.remaining),[6,7,0,12]);
  assert.equal(student.slots[1].bookingId,mine.id);
  assert.ok(student.slots.every(s=>!s.attendees.length));
  assert.deepEqual((await list(teacher))[0].slots.map(s=>s.attendees.length),[0,1,1,0]);
}

async function forum(teacher,a,b,c,groupId) {
  const items=[
    {who:a,kind:'concept',topic:'一阶暂态',anonymous:true,
      body:'换路瞬间，电容电流为什么可以跃变？\n我知道电容电压不能突变。但开关闭合的一瞬间，电流为什么能一下子发生变化？',
      answer:'先比较换路前一刻的电容电压和开关闭合后的电源电压。电容电压连续，电阻两端的电压可以改变，所以串联电流也可以改变。\ni(0⁺) = [U − u_C(0⁻)] / R',
      voters:[b,c]},
    {who:b,kind:'exercise',topic:'一阶暂态',body:'用三要素法时，时间常数从哪一侧看？\n开关动作前后，电容看到的等效电阻不同。',voters:[c]},
    {who:c,kind:'concept',topic:'正弦稳态',body:'如何判断实际线圈是否在消耗能量？',voters:[b]},
    {who:b,kind:'experiment',topic:'一阶暂态',body:'示波器上为什么看不到稳定的阶跃波形？'},
    {who:c,kind:'exercise',topic:'正弦稳态',body:'怎样区分题目里的有效值和最大值？',
      answer:'从瞬时值表达式中读出正弦量的幅值，再除以根号二得到有效值。',solved:true},
  ];
  for(const {who,answer,voters=[],solved,...item} of [...items].reverse()) {
    const {id}=await who.community('research-post',{groupId,...item});
    for(const peer of voters) await peer.community('research-vote',{groupId,id,active:true});
    if(answer) await teacher.community('research-answer',{groupId,id,body:answer,revision:0});
    if(solved) await who.community('research-feedback',{groupId,id,status:'solved',revision:1});
  }
  const feed=await a.community('research-questions',{groupId,order:'hot'});
  assert.equal(feed.total,items.length);
  const first=feed.questions[0];
  assert.ok(first.mine && first.votes===2 && first.body===items[0].body && first.status==='answered');
  const peer=await b.community('research-questions',{groupId,id:first.id});
  assert.equal(peer.questions[0].author,'匿名同学');
  assert.equal(peer.questions[0].mine,false);
}

export async function prepareResearch(db,target,origin,passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name,/^afterbell_account_[a-z0-9_]+$/);
  for(const url of [target,origin]) assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const clients=[];
  try {
    for(const account of ['teacher01','student01','student02','student03'])
      clients.push(await signIn(()=>academicClient(()=>target,origin),passwords,account));
    const {groups}=await clients[0].community('research-projects');
    const group=groups.find(g=>g.name==='电气 2401' && g.course==='电路原理');
    assert.ok(group?.canPublish);
    await projects(...clients,group.id);
    await forum(...clients,group.id);
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}
