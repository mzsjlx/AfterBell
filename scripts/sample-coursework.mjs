// Only called before exposing the isolated local trial, never from the app or a live school.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { academicClient, signIn } from '../apps/api/test/academic-fixture.mjs';

const lessons = [
  ['大学语文合班', [
    ['散文阅读 · 荷塘月色', '选一个意象，说明作者怎样写出了夜的静谧。', '月色像流水，在叶子和花上流动。以动衬静，使荷塘显得格外宁静。'],
    ['古诗鉴赏 · 春江花月夜', '简述月亮意象在全诗中的作用。', '月亮串联起春江的时空变化与游子的思念。'],
    ['随笔 · 我的校园', '描写校园里一个让你印象深刻的片段。', '傍晚，铃声穿过图书馆前的梧桐，树影落在我翻开的书页上。'],
  ]],
  ['电气 2401', [
    ['第一章 · 电路基本概念', '简述电压与电流的参考方向。', '参考方向用于约定正负号，实际方向与参考方向相反时读数为负。'],
    ['基尔霍夫定律', '用自己的话解释节点电流定律。', '在任一时刻，流入节点的电流之和等于流出的电流之和。'],
    ['电阻的串联与并联', '两个相同电阻并联后，等效电阻如何变化？', '并联等效电阻是单个电阻阻值的一半。'],
  ]],
];
const ref = ({recipientId,submissionId,revision}) => ({recipientId,submissionId,revision});

// Exercise real publication, grading and visibility rules. Leave the second electrical class empty.
export async function sampleCoursework(db, target, origin, passwords, scheduleLecture=false) {
  const { rows } = await db.query('SELECT current_database() AS name');
  assert.match(rows[0].name, /^afterbell_account_[a-z0-9_]+$/);
  assert.match(target, /^http:\/\/127\.0\.0\.1:\d+$/);
  const make = () => academicClient(() => target, origin);
  const clients = [];
  try {
    for (const name of ['teacher01','student01','student02','student03']) {
      clients.push(await signIn(make, passwords, name));
    }
    const [teacher, ...students] = clients;
    const { groups } = await teacher.paper('catalog');
    if (scheduleLecture) {
      // Exercise a one-off lecture even when the weekly slot is past term end.
      const groupId = groups.find(g=>g.name==='电气 2401').id;
      const {groupName, room, weekday, startMin, endMin, scheduleVersion} =
        await teacher.academic('detail',{groupId});
      const lectureOn = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'}).format(new Date());
      await teacher.academic('edit', {groupId, groupName, room, weekday, startMin, endMin, scheduleVersion,
        lectureOn, lectureNo:6, lectureTitle:'正弦稳态'});
    }
    for (const [name, exercises] of lessons) {
      const groupId = groups.find(g => g.name === name).id;
      for (const [i,[title,prompt,answer]] of exercises.entries()) {
        const q = { id:randomUUID(), kind:'text', prompt, options:[], parts:[], answer, rubric:'表述清楚，理由充分',
          knowledge:title, extension:'', points:100 };
        const saved = await teacher.paper('save', {
          source:'manual', revision:0, title, extension:false, minutes:0, questions:[q],
        });
        const dueAt = new Date(Date.now() + (i+2) * 86400000).toISOString();
        const delivery = {versionId:saved.versionId, targets:[{groupId,dueAt}]};
        const {token} = await teacher.paper('preview',delivery);
        const {assignmentId} = await teacher.paper('publish',{...delivery,token});
        for (const [j,student] of students.entries()) {
          if (i===1 && j===2 || i===2 && j!==1) continue;
          const {items} = await student.paper('tasks',{groupId});
          const own = {recipientId:items.find(t=>t.assignmentId===assignmentId).recipientId};
          await student.paper('start',own);
          const draft = await student.paper('draft',{...own,attempt:0,entries:[
            {questionId:q.id,part:0,body:answer,revision:0,fileIds:[],extension:false},
          ]});
          await student.paper('submit',{...own,attempt:0,entries:draft.drafts,allowMissing:false});
          if (i>0) continue;
          const {row} = await teacher.grade('detail',own);
          const marks = [{questionId:q.id,points:94-j*10,comment:'表达清晰，可以再补一个例子。'}];
          const confirmed = await teacher.grade('review',{...ref(row),state:'confirmed',marks});
          await teacher.grade('review',{...ref(confirmed.row),state:'published'});
        }
        // Publish a snapshot for one class, before the next two assignments are issued.
        if (i===0 && name==='大学语文合班') {
          let {token} = await teacher.grade('ledger',{groupId});
          const update = async (action,args) => {
            const result = await teacher.grade(action,{groupId,token,...args});
            token=result.token;
          };
          await update('rule',{confirmed:true,weights:{classroom:20,homework:35,test:20,exam:25}});
          const memberIds = students.map(s=>s.user.active.memberId);
          for (const [j,memberId] of memberIds.entries()) {
            const n = 93-j*10;
            await update('record',{memberId,status:'confirmed',values:{classroom:n,test:n,exam:n,missingIds:[]}});
          }
          await update('release',{memberIds});
          const metric = await teacher.academic('members',{groupId,metrics:true});
          assert.deepEqual(metric.bands,[0,0,1,1,1]);
          assert.equal((await teacher.academic('members',{groupId,metrics:true,band:4})).total,1);
        }
      }
    }
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}

const preparedSchools = new WeakMap();
export async function prepareCourseScreens(db,target,origin,passwords,scheduleLecture=false) {
  await sampleCoursework(db,target,origin,passwords,scheduleLecture);
  // Stress long, unbroken labels in the other, single-course school only.
  const school = '30000000-0000-4000-8000-000000000002';
  assert.equal((await db.query("UPDATE courses SET name=$1 WHERE workspace_id=$2 AND code='CIR101'",
    ['跨学科研究方法与学术写作（拔尖人才研修课程）',school])).rowCount,1);
  assert.equal((await db.query("UPDATE teaching_groups SET name=$1 WHERE workspace_id=$2",
    ['理学与人文通识实验教学联合培养项目一班',school])).rowCount,1);
  preparedSchools.set(passwords,{target,db});
}

// PC04-A needs a second page of real enrollments. Keep the four-book
// PC03-B setup unchanged and only extend a verified disposable school.
export async function prepareStudentShelf(target, origin, passwords, pcCourses=false) {
  assert.match(target, /^http:\/\/127\.0\.0\.1:\d+$/);
  if (pcCourses) assert.equal(preparedSchools.get(passwords)?.target,target);
  const make = () => academicClient(() => target, origin);
  const clients = [];
  try {
    for (const name of ['teacher01','student01','schooladmin01']) {
      clients.push(await signIn(make, passwords, name));
    }
    const [teacher,student,admin] = clients;
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
    const weekday = new Date(today+'T00:00:00Z').getUTCDay() || 7;
    const courses = pcCourses ? [
      ['PHY102','大学物理','实验楼 B204',3,900],
      ['MTH103','高等数学','明理楼 203',2,840],
      ['SIG104','信号与系统','明理楼 405',1,840],
      ['DIG105','数字电子技术','明理楼 202',2,600],
      ['LAB106','电路综合实验','实验楼 B301',5,840],
      ['ENG107','大学英语','知行楼 304',4,960],
      ['HIS108','中国近代史','知行楼 105',5,600],
    ] : [
      ['PHY102','大学物理','实验楼 B204',weekday,900],
      ['MTH103','高等数学','明理楼 203',weekday%7+1,600],
    ];
    for (const [code,name,room,day,startMin] of courses) {
      const {groupId} = await teacher.academic('create',{
        code,name,room,weekday:day,startMin,endMin:startMin+90,groupName:name+'选修班',
      });
      const {assignments} = await admin.academic('admin-overview');
      const {id} = assignments.find(item=>item.groupId===groupId);
      await admin.academic('admin-review',{id,status:'approved',canPublish:true});
      const {invite} = await teacher.academic('invite',{groupId});
      await student.academic('enroll',{invite});
    }
    if (pcCourses) {
      assert.equal((await student.academic('catalog')).total,9);
      await prepareCircuitCourse(teacher,student,today);
      // Expire an unused invitation for a class the student has never joined.
      // Only the isolated fixture clock changes. Never log or persist the plain code.
      const groupId=(await teacher.academic('catalog',{q:'自动化 2402'})).items[0].id;
      const {invite}=await teacher.academic('invite',{groupId});
      const {db}=preparedSchools.get(passwords);
      assert.equal((await db.query("UPDATE group_invites SET expires_at=now()-interval '1 minute' WHERE group_id=$1 AND used_at IS NULL",
        [groupId])).rowCount,1);
      await student.academic('enroll',{invite},409);
      assert.equal((await student.academic('catalog',{q:'自动化 2402'})).total,0);
    }
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}

async function prepareCircuitCourse(teacher,student,today) {
  const {items,terms,termId} = await teacher.academic('catalog',{q:'CIR101'});
  const {endsOn} = terms.find(t=>t.id===termId);
  const tomorrow = new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const secondDay = tomorrow<=endsOn ? tomorrow : today;
  for (const [name,lectureOn,lectureTitle] of [
    ['电气 2401',today,'正弦稳态'],
    ['自动化 2402',secondDay,'换路定则复讲'],
  ]) {
    const group = items.find(g=>g.groupName===name);
    if (group.lectureOn===lectureOn && group.lectureNo===6 && group.lectureTitle===lectureTitle) continue;
    const {id,groupName,room,weekday,startMin,endMin,scheduleVersion} = group;
    await teacher.academic('edit',{groupId:id,groupName,room,weekday,startMin,endMin,scheduleVersion,
      lectureOn,lectureNo:6,lectureTitle});
  }

  const groupId = items.find(g=>g.groupName==='电气 2401').id;
  const title = '正弦稳态电路分析讲义';
  const body = [
    '相量法将同频正弦电压和电流的有效值与初相位写成复数，省去共同的时间因子。',
    '串联电路中，电阻与电感的阻抗之和为 Z = R + jωL。取电源电压相量为参考，电流相量 I = U / Z。',
    '例题  R = 3 Ω，ωL = 4 Ω，电源有效值 10 V。阻抗模为 5 Ω，电流有效值为 2 A，电流滞后电压约 53.1°。',
    '思考  若保持电源有效值不变，将频率加倍，电流的有效值和相位会怎样变化？',
  ].join('\n\n');
  const form = new FormData();
  form.append('file',new Blob([body]),title+'.txt');
  form.append('meta',JSON.stringify({library:'course',groupId,title,folder:'第 6 讲',category:'课程讲义',
    summary:'相量法与串联电路算例',download:true,retrieve:true,quiz:true}));
  const {id,revision} = await teacher.material('upload',form);
  assert.equal((await student.material('detail',{id,revision,groupId})).body,body);
}
