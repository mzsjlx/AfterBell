import assert from 'node:assert/strict';
import { academicClient, signIn } from '../apps/api/test/academic-fixture.mjs';

// This fixture runs after sampleCoursework, exclusively in a disposable browser-test school.
export async function prepareRosters(db, target, origin, passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name, /^afterbell_account_[a-z0-9_]+$/);
  assert.match(target, /^http:\/\/127\.0\.0\.1:\d+$/);
  const clients = [];
  try {
    for (const name of ['teacher01','student01','student02','teacher02']) {
      clients.push(await signIn(()=>academicClient(()=>target, origin), passwords, name));
    }
    const [teacher,a,b,limited] = clients;
    const {workspaceId,memberId}=teacher.user.active;
    const {items}=await teacher.academic('catalog');
    const groupId=items.find(i=>i.groupName==='大学语文合班').id;
    const {id:lessonId,code}=await teacher.lesson('start',{groupIds:[groupId]});
    for (const s of [a,b]) await s.lesson('check-in',{lessonId,code});
    const act=(who,action,values)=>who.lesson('interact',{lessonId,action,...values});
    const view=await act(teacher,'launch',{kind:'quiz',prompt:'文章中的月光有何特点？'});
    const activityId=view.activity.rounds.at(-1).id;
    await act(b,'answer',{activityId,answer:'月光如流水，轻柔而宁静。',revision:0});
    const quiz=await act(teacher,'collect',{activityId});
    const response=quiz.activity.rounds.at(-1).responses[0];
    await act(teacher,'evaluate',{responseId:response.id,revision:response.revision,points:2,label:'流畅'});
    await teacher.lesson('command',{lessonId,command:'finish'});
    await limited.academic('members',{groupId,metrics:true},404);
    await limited.academic('member',{groupId,memberId:a.user.active.memberId},404);
    // Homonyms in two different offerings, one with 180 members, one with none.
    for (const [index,name] of ['电气 2401','大学语文合班'].entries()) {
      const offeringId=items.find(g=>g.groupName===name).offeringId;
      const {rows:[{id}]}=await db.query(`INSERT INTO teaching_groups(workspace_id,offering_id,name,weekday,start_min,end_min,room)
        VALUES ($1,$2,'通识实验班',5,$3,$4,$5) RETURNING id`,[workspaceId,offeringId,480+120*index,570+120*index,'明理楼 '+(401+index)]);
      await db.query(`INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,can_publish,status)
        VALUES ($1,$2,$3,'lead',true,'approved')`,[workspaceId,id,memberId]);
      if (index) continue;
      await db.query(`WITH people AS (
          INSERT INTO users(display_name)
          SELECT substr('许江温林周陈杨梁宋沈张程吴赵李贺齐唐',1+((n-1)%18),1) ||
            (ARRAY['知行','明远','颂月','思源','清晏','晓禾','若宁','景云','初阳','星辞'])[1+(n-1)/18]
          FROM generate_series(1,180) n RETURNING id
        ), members AS (
          INSERT INTO workspace_members(workspace_id,user_id) SELECT $1,id FROM people RETURNING id
        ), students AS (
          INSERT INTO member_roles(workspace_id,member_id,role,number)
          SELECT $1,id,'student',(20243000+row_number() OVER ())::text FROM members RETURNING member_id
        )
        INSERT INTO enrollments(workspace_id,member_id,group_id) SELECT $1,member_id,$2 FROM students`,[workspaceId,id]);
      assert.equal((await teacher.academic('members',{groupId:id,metrics:true})).total,180);
    }
  } finally {
    await Promise.all(clients.map(c=>c.auth('logout',{})));
  }
}
