import assert from 'node:assert/strict';
import { academicClient, signIn } from '../apps/api/test/academic-fixture.mjs';

// PC05-A. Only extend the disposable school created for this browser test.
export async function prepareAttendance(db, target, origin, passwords) {
  assert.match((await db.query('SELECT current_database() AS name')).rows[0].name, /^afterbell_account_[a-z0-9_]+$/);
  assert.match(target, /^http:\/\/127\.0\.0\.1:\d+$/);
  const teacher=await signIn(()=>academicClient(()=>target,origin),passwords,'teacher01');
  try {
    const {workspaceId,memberId}=teacher.user.active;
    const {items}=await teacher.academic('catalog');
    const {id:groupId,offeringId}=items.find(g=>g.groupName==='电气 2401');
    const {groupName,room,weekday,startMin,endMin,scheduleVersion}=await teacher.academic('detail',{groupId});
    const lectureOn=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
    await teacher.academic('edit',{groupId,groupName,room,weekday,startMin,endMin,scheduleVersion,
      lectureOn,lectureNo:6,lectureTitle:'正弦稳态'});

    // More than one roster page, including two students with the same name.
    await db.query(`WITH people AS (
        INSERT INTO users(display_name)
        SELECT CASE WHEN n<=2 THEN '程墨' ELSE substr('许江温林周陈杨梁宋沈张程吴',1+((n-1)%13),1) ||
          (ARRAY['明远','颂月'])[1+(n-1)/13] END
        FROM generate_series(1,25) n RETURNING id
      ), members AS (
        INSERT INTO workspace_members(workspace_id,user_id) SELECT $1,id FROM people RETURNING id
      ), students AS (
        INSERT INTO member_roles(workspace_id,member_id,role,number)
        SELECT $1,id,'student',(20243000+row_number() OVER ())::text FROM members RETURNING member_id
      )
      INSERT INTO enrollments(workspace_id,member_id,group_id) SELECT $1,member_id,$2 FROM students`,[workspaceId,groupId]);

    // StartLesson offers 100 classes per page. The current class must stay selected on both pages.
    await db.query(`WITH classes AS (
        INSERT INTO teaching_groups(workspace_id,offering_id,name,weekday,start_min,end_min,room)
        SELECT $1,$2,'拓展班 '||lpad(n::text,3,'0'),6,780,870,'教室 '||n
        FROM generate_series(1,101) n RETURNING id
      )
      INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,can_publish,status)
      SELECT $1,id,$3,'lead',true,'approved' FROM classes`,[workspaceId,offeringId,memberId]);
    assert.equal((await teacher.academic('schedule',{q:'CIR101',limit:100})).total,103);
  } finally {
    await teacher.auth('logout',{});
  }
}
