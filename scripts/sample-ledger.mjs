import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {academicClient, signIn} from '../apps/api/test/academic-fixture.mjs';

// Only the roster is synthetic. Lessons, questions, scores and publications
// pass through the same local HTTP endpoints as the teacher and students.
async function largeGroup(db,teacher,offeringId) {
  const {workspaceId,memberId}=teacher.user.active;
  const {rows:[{id}]}=await db.query(`INSERT INTO teaching_groups(workspace_id,offering_id,name,weekday,start_min,end_min,room)
    VALUES ($1,$2,'通识实验班',5,480,570,'明理楼 401') RETURNING id`,[workspaceId,offeringId]);
  await db.query(`INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,can_publish,status)
    VALUES ($1,$2,$3,'lead',true,'approved')`,[workspaceId,id,memberId]);
  const {rows}=await db.query(`INSERT INTO admin_classes(workspace_id,college,major,name)
    SELECT $1,'电气与自动化学院','电气工程及其自动化','电气实验 '||i FROM generate_series(1,2) i RETURNING id`,[workspaceId]);
  // Identical names in different administrative classes must remain distinct in the gradebook.
  await db.query(`WITH people AS (
      INSERT INTO users(display_name)
      SELECT substr('许江温林周陈杨梁宋沈张程吴赵李贺齐唐',1+((n-1)%18),1) ||
        (ARRAY['知行','明远','颂月','思源','清晏'])[1+(((n-1)%90)/18)]
      FROM generate_series(1,180) n RETURNING id
    ), members AS (
      INSERT INTO workspace_members(workspace_id,user_id) SELECT $1,id FROM people RETURNING id,user_id
    ), students AS (
      INSERT INTO member_roles(workspace_id,member_id,role,number)
      SELECT $1,members.id,'student',(20243000+row_number() OVER ())::text
      FROM members RETURNING member_id,number
    ), groups AS (
      INSERT INTO class_members(workspace_id,class_id,member_id)
      SELECT $1,CASE WHEN number::int<=20243090 THEN $3::uuid ELSE $4::uuid END,member_id FROM students
    )
    INSERT INTO enrollments(workspace_id,member_id,group_id) SELECT $1,member_id,$2 FROM students`,
    [workspaceId,id,rows[0].id,rows[1].id]);
  const book=await teacher.grade('ledger',{groupId:id,metrics:true,limit:6});
  assert.equal(book.total,180);
  assert.equal(book.rows.length,6);
  for(const c of rows) assert.equal((await teacher.grade('ledger',{groupId:id,metrics:true,classId:c.id})).total,90);
}

const units=[
  ['相量法','正弦稳态功率','相量图里，参考相位可以任意选择吗？','电压有效值为 220 V，电流有效值为 2 A，功率因数为 0.5。求有功功率。','P = UI cos φ = 220 W。'],
  ['一阶暂态','换路与初值','为什么换路时电容电压不能突变？','为什么换路时要优先确定初始值？','电容电压和电感电流在一般换路条件下连续。'],
  ['串联谐振','谐振频率','谐振时电感和电容上为何还有电压？','串联谐振时电路呈现什么性质？','感抗等于容抗，电路呈电阻性。'],
  ['戴维南定理','有源二端网络','求等效电阻时受控源可以去掉吗？','什么是等效电源的开路电压？','外部负载断开时，二端网络的端口电压。'],
  ['节点电压法','参考节点','如何选择参考节点？','节点电压法选参考节点有何好处？','选连接支路较多的节点可简化列式。'],
  ['基尔霍夫定律','正弦稳态与平均功率','实际线圈有电阻，平均功率还会是零吗？','正弦稳态下写出节点的相量电流关系。','保持方向约定，流入与流出的电流相量和相等。'],
];
const scores=[[68,76,92,95,98,99],[64,74,83,85,88,96],[56,64,62,72,69,74]];

async function teach(teacher,students,groupId,index) {
  const [chapter,title,body,prompt,answer]=units[index];
  const {groupName,room,weekday,startMin,endMin,scheduleVersion}=await teacher.academic('detail',{groupId});
  const lectureOn=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  await teacher.academic('edit',{groupId,groupName,room,weekday,startMin,endMin,scheduleVersion,
    lectureOn,lectureNo:index+13,lectureTitle:title});
  const {id:lessonId,code}=await teacher.lesson('start',{groupIds:[groupId]});
  for(const student of students) await student.lesson('check-in',{lessonId,code});
  const activity=(p,action,rest)=>p.lesson('interact',{lessonId,action,...rest});
  const {id:activityId,round}=(await activity(teacher,'launch',{kind:'quiz',prompt})).activity.rounds.at(-1);
  for(const student of students)
    await activity(student,'answer',{activityId,answer,revision:0});
  const question=(await activity(students[0],'ask',{body,round,anonymous:index===3})).activity.questions.at(-1);
  await activity(students[1],'vote',{questionId:question.id});
  if(index%2===0) await activity(students[2],'vote',{questionId:question.id});
  const collected=await activity(teacher,'collect',{activityId});
  if(index===5) {
    const memberId=students[0].user.active.memberId;
    const find=data=>data.activity.rounds.at(-1).responses.find(r=>r.memberId===memberId);
    let response=find(collected);
    for(const points of [1,0,2]) response=find(await activity(teacher,'evaluate',{
      responseId:response.id,revision:response.revision,label:'思路清晰',points,
    }));
  }
  await activity(teacher,'recap',{kind:'讲授课',summary:title+'\n'+answer,revision:0});
  await teacher.lesson('command',{lessonId,command:'finish'});

  const questionId=randomUUID(),extension=index===0;
  const {versionId}=await teacher.paper('save',{source:'lesson',lessonId,title:title+'练习',revision:0,
    minutes:0,paperType:'homework',extension,questions:[{id:questionId,kind:'text',prompt,answer,knowledge:chapter,chapter,
      points:100,rubric:'',parts:[],options:[],extension:extension?'功率因数改变时，有功功率如何变化？':''}]});
  const targets=[{groupId,dueAt:new Date(Date.now()+86400000).toISOString()}];
  const {token}=await teacher.paper('preview',{versionId,targets});
  const {assignmentId}=await teacher.paper('publish',{versionId,targets,token});
  for(const [n,student] of students.entries()) {
    const {recipientId}=(await student.paper('tasks',{groupId,lessonId})).items.find(a=>a.assignmentId===assignmentId);
    await student.paper('start',{recipientId});
    const entries=[{questionId,part:0,extension:false,revision:0,fileIds:[],
      body:index===0?'按电压乘电流计算，我得到 440 W。':answer}];
    const {drafts}=await student.paper('draft',{recipientId,entries});
    await student.paper('submit',{recipientId,entries:drafts,allowMissing:false});
    if(extension) await student.paper('draft',{recipientId,entries:[{...entries[0],extension:true,
      body:'保持电压和电流不变，功率因数越高，有功功率越大。'}]});
    const {row}=await teacher.grade('detail',{recipientId});
    const ref={recipientId,submissionId:row.submissionId};
    const marks=[{questionId,points:scores[n][index],comment:index===0?'把视在功率当成了有功功率。':'请补充推导中的单位。'}];
    const approved=await teacher.grade('review',{...ref,revision:row.revision,state:'confirmed',marks,feedback:marks[0].comment});
    await teacher.grade('review',{...ref,revision:approved.row.revision,state:'published',revealAnswers:true});
  }
}

export async function prepareLedger(db,target,origin,passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name,/^afterbell_account_[a-z0-9_]+$/);
  for(const url of [target,origin]) assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  const clients=[];
  try {
    for(const account of ['teacher01','student01','student02','student03','teacher02'])
      clients.push(await signIn(()=>academicClient(()=>target,origin),passwords,account));
    const [teacher,a,b,c,assistant]=clients;
    const {items}=await teacher.academic('catalog');
    const {id:groupId,offeringId}=items.find(g=>g.groupName==='电气 2401');
    await largeGroup(db,teacher,offeringId);
    for(let i=0;i<units.length;i++) await teach(teacher,[a,b,c],groupId,i);
    const book=await teacher.grade('ledger',{groupId,metrics:true});
    const mine=book.rows.find(r=>r.memberId===a.user.active.memberId);
    assert.equal(mine.scores.homework,88);
    assert.equal(mine.bonus,2);
    assert.equal(book.chapters.length,6);
    assert.equal(book.total,3);
    // Publish the two classmates on the first rule. In the browser the teacher
    // will confirm a second version, then score and release the remaining row.
    const write=async(action,extra)=>{
      const {token}=await teacher.grade('ledger',{groupId});
      return teacher.grade(action,{groupId,token,...extra});
    };
    await write('rule',{weights:{classroom:25,homework:30,test:20,exam:25},confirmed:true});
    for(const [student,classroom,test,exam] of [[b,80,88,89],[c,64,59,63]]){
      await write('record',{memberId:student.user.active.memberId,status:'confirmed',
        values:{classroom,test,exam,missingIds:[]}});
    }
    await write('release',{memberIds:[b.user.active.memberId,c.user.active.memberId]});
    assert.equal((await a.grade('ledger',{groupId,learning:true})).total,0);
    assert.equal((await teacher.grade('ledger',{groupId,questions:true})).questions.length,6);
    const limited=await assistant.grade('ledger',{groupId});
    assert.equal(limited.canEdit,false);
    await assistant.grade('export',{groupId,format:'csv',token:limited.token},403);
    await a.grade('ledger',{groupId,memberId:b.user.active.memberId},404);
    await teacher.grade('export',{groupId,format:'csv',token:'expired'},409);
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}
