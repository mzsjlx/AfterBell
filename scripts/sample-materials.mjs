// PC04-C. Only the isolated browser-test school, never a live catalog.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { academicClient, signIn } from '../apps/api/test/academic-fixture.mjs';

const open = { download:true, retrieve:true, quiz:true };
const readOnly = { download:false, retrieve:false, quiz:false };

// These are original files. Only the PDF uses a separate teacher-provided text field.
async function upload(owner, scope, [title, folder, category, format, summary, text], permissions=open) {
  const form = new FormData();
  const pdf = format==='pdf';
  const bytes = pdf ? await readFile(new URL('../public/materials/thevenin.pdf',import.meta.url)) : text;
  form.append('file',new Blob([bytes]),title+'.'+format);
  form.append('meta',JSON.stringify({ ...scope,...permissions,title,folder,category,summary,...(pdf && {body:text}) }));
  const { id,revision,groupId } = await owner.material('upload',form);
  return {id,revision,...(groupId && {groupId})};
}

const personal = [
  ['期末复习提纲','备课手记','平时补充','md','按电路模型与求解方法整理复习重点。',
    '先识别电路中的独立源和受控源，再判断适合使用节点电压法还是回路电流法。\n\n复习交流电路时，检查频率、相位参考和单位。'],
  ['分组讨论备课单','备课手记','平时补充','txt','用不同解法交叉验证同一道题。',
    '第一组从节点出发列方程，第二组从回路出发列方程。两组交换计算结果，标注支路电流的正方向，最后比较功率是否守恒。'],
  ['正弦电路功率练习','第六章','习题试卷','md','区分有功功率、无功功率与视在功率。',
    '某负载两端电压为 12 V，电流为 2 A，均采用有效值，电流滞后电压 60°。求视在功率和平均功率。\n\n提示\n先计算电压与电流的乘积，再考虑功率因数。'],
  ['交流电桥的应用','第六章','拓展阅读','txt','从平衡条件理解交流电桥。',
    '电桥平衡时，检测支路两端的电势相同。把两侧的分压关系分别写出，令它们相等，就能推导四个桥臂阻抗应满足的关系。'],
  ['一阶电路的时间常数','第五章','实验指导','md','用归一化电压曲线比较不同电容的充电时间。',
    '在仿真中固定电阻，分别选择三个不同的电容值。记录充电电压达到终值约 63.2% 时的时刻。\n\n把测量值与 τ = RC 对照，讨论曲线形状如何随电容改变。'],
  ['戴维南定理与等效电路','第四章','课堂课件','pdf','从端口电压与电流的关系理解等效电路。',
    '先断开负载，求端口的开路电压。再保留受控源，将独立源置零，在端口施加测试电源，利用电压与电流之比求等效电阻。'],
  ['节点电压法例题','第三章','习题试卷','txt','以两个支路为例练习节点电流方程。',
    '一个节点通过 2 Ω 电阻接到 6 V 节点，又通过 4 Ω 电阻接到参考点。求节点电位。\n\n若设节点电位为 U，以流出为正，可写为 (U − 6) / 2 + U / 4 = 0。'],
  ['基尔霍夫定律详解','第一章','课堂课件','md','从电荷守恒和电压约束出发，理解节点和回路方程。',
    '一、节点电流\n\n任一时刻，流入节点的电流之和等于流出节点的电流之和。若两条支路分别流入 2 A 和 3 A，唯一一条流出支路的电流为 5 A。\n\n二、回路电压\n\n先选定绕行方向。沿闭合路径依次写出各段电压变化，回到起点时，代数和为零。\n\n三、检查\n\n计算结果出现负号时，先检查参考方向，再判断实际方向。'],
];

async function publishExercise(teacher,student,source) {
  const { groupId,id,revision } = source;
  const {versionId} = await teacher.paper('save',{
    source:'materials', materials:[source], title:'相量法随堂练习', revision:0,
    focus:'正弦量的相量表示', extension:false, minutes:0,
    questions:[{
      id:randomUUID(),kind:'text',options:[],parts:[],points:100,extension:'',
      prompt:'采用余弦为参考，给出 u(t) = 10√2 cos(100πt + 30°) V 的有效值相量，并说明幅值如何换算。',
      answer:'有效值为 10 V，初相位为 30°，相量为 10∠30° V。峰值除以 √2 得到有效值。',
      knowledge:'相量表示',rubric:'有效值、相位及换算过程正确',
    }],
  });
  const targets=[{groupId,dueAt:new Date(Date.now()+4*86400000).toISOString()}];
  const {token}=await teacher.paper('preview',{versionId,targets});
  const {assignmentId}=await teacher.paper('publish',{versionId,targets,token});
  const tasks=await student.paper('tasks',{groupId,materialId:id,materialRevision:revision});
  assert.equal(tasks.materialId,id);
  assert.deepEqual(tasks.items.map(item=>item.assignmentId),[assignmentId]);
}

export async function prepareMaterials(db,target,origin,passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name,/^afterbell_account_[a-z0-9_]+$/);
  for(const url of [target,origin]) assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const clients=[];
  try {
    const make=()=>academicClient(()=>target,origin);
    for(const account of ['teacher01','student01','schooladmin01']) {
      clients.push(await signIn(make,passwords,account));
    }
    const [teacher,student,admin]=clients;
    const {groups}=await teacher.paper('catalog');
    const groupId=groups.find(g=>g.name==='电气 2401').id;
    const course={library:'course',groupId};
    await upload(admin,{library:'school'},[
      '本科生课程学习指南','学习服务','拓展阅读','txt','如何整理课程资料与课堂笔记。',
      '课前阅读本讲摘要，记下一个希望解决的问题。课后整理笔记，标出关键概念与例题，再用自己的话解释思路。',
    ]);
    for(const [index,document] of personal.entries()) {
      const source=await upload(teacher,{library:'personal'},document);
      if(index>=2) await teacher.material('grant',{...source,...open,active:true,groupId});
    }
    // Use actual lesson links and start times, including several resources in one lesson.
    for(const [chapter,title,body] of [
      ['第三章','节点法课堂小结','以参考节点为电位零点，按支路电流方向写出各节点的方程。'],
      ['第四章','端口等效的条件','说明有源二端网络对外等效与内部支路电流的区别。'],
    ]) {
      const {id:lessonId}=await teacher.lesson('start',{groupIds:[groupId]});
      await upload(teacher,{...course,lessonId},[title,chapter,'平时补充','txt',body,body]);
      await teacher.lesson('command',{lessonId,command:'finish'});
    }
    const restricted=await upload(teacher,course,[
      '实验室观察记录','第五章','实验指导','md','观察一阶电路的阶跃响应，比较充放电曲线。',
      '记录仿真开始时刻、电容初始电压和稳态电压。\n\n对照两条曲线，标出一个时间常数后电压的变化量，并比较不同参数下的响应速度。',
    ],readOnly);
    const {id:lessonId}=await teacher.lesson('start',{groupIds:[groupId]});
    await upload(teacher,{...course,lessonId},['相量与复阻抗','第六章','课堂课件','md',
      '交流电路中的电压和电流','用相量形式写出电压与电流的关系，比较电阻、电感和电容的阻抗。']);
    await upload(teacher,{...course,lessonId},['正弦交流电路典型例题','第六章','习题试卷','txt',
      '检查相位差的正负','给定同频率的两个正弦电压，分别求它们的有效值和初相位。']);
    const source=await upload(teacher,{...course,lessonId},[
      '正弦稳态与相量法','第六章','课堂课件','txt','从正弦量的三个要素入手，学习用有效值和初相位表示电压与电流。',
      '一、正弦量的三个要素\n\n在 u(t) = Uₘ cos(ωt + φ) 中，Uₘ 是峰值，ω 是角频率，φ 是初相位。角频率与频率的关系为 ω = 2πf。\n\n'+
      '二、相量表示\n\n同频率的正弦量可以共用一个时间因子。采用余弦为参考时，相量的模取有效值 U = Uₘ / √2，辐角取初相位 φ。\n\n'+
      '三、例题\n\n已知 u(t) = 6√2 cos(100πt − 45°) V。其频率为 50 Hz，有效值为 6 V，电压相量为 6∠−45° V。\n\n'+
      '四、相位差\n\n比较两个相量前，先确认两者频率相同，并统一采用余弦或正弦为参考。相位差只与两者初相位的差有关。\n\n'+
      '想一想\n\n同一个正弦电压用峰值和有效值表示时，数值有什么不同？改变时间原点会改变两个同频正弦量的相位差吗？',
    ]);
    await teacher.lesson('command',{lessonId,command:'finish'});
    assert.equal((await teacher.material('list',{library:'personal'})).total,8);
    assert.equal((await student.material('list',course)).total,12);
    assert.equal((await student.material('list',{library:'school'})).total,1);
    await student.material('download',restricted,403);
    await teacher.material('quiz',{items:[restricted]},403);
    await teacher.material('quiz',{items:[source]});
    await publishExercise(teacher,student,source);
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}
