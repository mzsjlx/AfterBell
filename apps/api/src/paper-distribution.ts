import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input } from './academic-context';
import { AuthError, digest } from './auth-store';
import { groupChoices, optionalId } from './material-read';
import { bank, conflict, deadline, flag, object, paper, sources, teacher } from './paper-bank';
import type { AssignmentDto, AssignmentInfoDto, PaperPreviewDto } from './paper-types';
import { taskColumns, taskJoin } from './paper-student';

async function plan(ctx:Context,input:Input) {
  teacher(ctx);
  const version=await paper(ctx,identifier(input.versionId),true);
  if (version.assignmentId) conflict('这一版已发放，请查看已发记录。');
  if ((await paper(ctx,version.paperId)).versionId!==version.versionId)
    conflict('题库已更新，请重新核对。');
  await sources(ctx,{...version});
  if (!Array.isArray(input.targets) || !input.targets.length || input.targets.length>50)
    throw new BadRequestException();
  const groups=await groupChoices(ctx);
  const targets=input.targets.map(v=>{
    const t=object(v);
    const groupId=identifier(t.groupId);
    const g=groups.find(g=>g.id===groupId);
    if (!g?.canPublish) throw new ForbiddenException();
    return {groupId,name:g.name as string,course:g.course as string,dueAt:deadline(t.dueAt),count:0};
  }).sort((a,b)=>a.groupId.localeCompare(b.groupId));
  const ids=targets.map(t=>t.groupId);
  if (new Set(ids).size!==ids.length) throw new BadRequestException();
  const {rows}=await ctx.db.query(`SELECT DISTINCT ON (e.group_id,e.member_id)
    e.group_id AS "groupId",e.member_id AS "memberId",e.id AS enrollment
    FROM enrollments e JOIN academic_directory() d ON d.member_id=e.member_id AND d.role='student'
    WHERE e.workspace_id=$1 AND e.group_id=ANY($2::uuid[]) AND e.ended_at IS NULL AND e.started_at<=now()
    ORDER BY e.group_id,e.member_id,e.id`,[ctx.workspaceId,ids]);
  const now=(await ctx.db.query('SELECT clock_timestamp() AS time')).rows[0].time;
  for (const t of targets) {
    if (Date.parse(t.dueAt)<=now.getTime()) conflict('截止时间已过，请重新设置。');
    t.count=rows.filter(r=>r.groupId===t.groupId).length;
    if (!t.count) throw new AuthError('EMPTY_ROSTER','有教学班暂无接收人，请重新选择。');
  }
  const token=digest(JSON.stringify([ctx.workspaceId,ctx.memberId,version.versionId,targets,rows]));
  return {token,targets,total:new Set(rows.map(r=>r.memberId)).size,rows,versionId:version.versionId};
}

export async function preview(ctx:Context,input:Input):Promise<PaperPreviewDto> {
  const {token,targets,total}=await plan(ctx,input);
  return {token,targets,total};
}

export async function publish(ctx:Context,input:Input) {
  // Reread all permissions and enrollment IDs inside the same workspace lock
  // as roster edits. The client never supplies the list of recipients.
  const {token,targets,rows,versionId}=await plan(ctx,input);
  if (input.token!==token) conflict('名单或发放设置已变化，请重新预检。');
  const {db,workspaceId,memberId}=ctx;
  const assignment=(await db.query(`INSERT INTO assignments(workspace_id,version_id,teacher_id)
    VALUES ($1,$2,$3) RETURNING id`,[workspaceId,versionId,memberId])).rows[0].id;
  await db.query(`WITH targets AS (
    INSERT INTO assignment_targets(workspace_id,assignment_id,group_id,due_at)
    SELECT $1,$2,(t->>'groupId')::uuid,(t->>'dueAt')::timestamptz FROM jsonb_array_elements($3::jsonb) t
    RETURNING id,group_id
  ) INSERT INTO assignment_recipients(workspace_id,target_id,member_id,enrollment_id)
    SELECT $1,t.id,(e->>'memberId')::uuid,(e->>'enrollment')::uuid
    FROM targets t JOIN jsonb_array_elements($4::jsonb) e ON t.group_id=(e->>'groupId')::uuid`,
    [workspaceId,assignment,JSON.stringify(targets),JSON.stringify(rows)]);
  return assignment as string;
}

async function summary(ctx:Context,group:string|null,lesson:string|null,id:string|null) {
  teacher(ctx);
  // A former teacher cannot see the roster, even via an earlier publish receipt.
  // If only one group is still assigned, count and return just that group.
  const {rows}=await ctx.db.query(`SELECT a.id AS "assignmentId",a.version_id AS version,v.title,v.source,v.paper_type AS "paperType",
    v.revision,a.created_at AS "createdAt",t.group_id AS "groupId",g.name,c.name AS course,t.due_at AS "dueAt",
    count(r.id)::int AS count,array_agg(r.member_id) FILTER (WHERE r.status<>'open') AS sent,
    array_agg(r.member_id) AS members
    FROM assignments a JOIN paper_versions v ON a.version_id=v.id
    JOIN assignment_targets t ON t.assignment_id=a.id
    JOIN teaching_groups g ON g.id=t.group_id JOIN course_offerings o ON o.id=g.offering_id
    JOIN courses c ON c.id=o.course_id JOIN assignment_recipients r ON r.target_id=t.id
    WHERE a.workspace_id=$1 AND a.teacher_id=$2 AND ($3::uuid IS NULL OR t.group_id=$3)
      AND ($4::uuid IS NULL OR v.lesson_id=$4) AND ($5::uuid IS NULL OR a.id=$5)
      AND EXISTS (SELECT FROM teaching_assignments ta WHERE ta.group_id=t.group_id AND ta.member_id=$2
        AND ta.status='approved' AND ta.ended_at IS NULL AND ta.started_at<=a.created_at)
    GROUP BY a.id,v.id,t.id,g.id,c.id ORDER BY a.created_at DESC,t.group_id`,
    [ctx.workspaceId,ctx.memberId,group,lesson,id]);
  const groups=new Map<string,AssignmentInfoDto & {version:string;members:Set<string>;submittedMembers:Set<string>}>();
  for(const r of rows) {
    const {groupId,name,course,dueAt,count,sent,members,...info}=r;
    const entry=groups.get(r.assignmentId)??{...info,targets:[],members:new Set(),submittedMembers:new Set(),total:0,submitted:0};
    entry.targets.push({groupId,name,course,dueAt,count});
    for (const m of members) entry.members.add(m);
    entry.total=entry.members.size;
    for (const m of sent??[]) entry.submittedMembers.add(m);
    entry.submitted=entry.submittedMembers.size;
    groups.set(r.assignmentId,entry);
  }
  return [...groups.values()];
}

export async function catalog(ctx:Context,input:Input) {
  const rows=await summary(ctx,optionalId(input.groupId),optionalId(input.lessonId),null);
  // Restrict the counts to already authorized groups. The final count across
  // several groups is computed by preview(), deduplicating overlapping members.
  const choices=await groupChoices(ctx);
  const {rows:details}=await ctx.db.query(`SELECT g.id,g.room,count(DISTINCT e.member_id)::int AS count
    FROM teaching_groups g
    LEFT JOIN enrollments e ON e.group_id=g.id AND e.ended_at IS NULL AND e.started_at<=now()
      AND e.member_id IN (SELECT member_id FROM academic_directory() WHERE role='student')
    WHERE g.workspace_id=$1 AND g.id=ANY($2::uuid[]) GROUP BY g.id`,
    [ctx.workspaceId,choices.map(g=>g.id)]);
  const byId=new Map(details.map(g=>[g.id,g]));
  return {papers:await bank(ctx,input),groups:choices.map(g=>({...g,...byId.get(g.id)})),
    assignments:rows.map(({version,members,submittedMembers,...info})=>info),serverTime:new Date().toISOString()};
}

export async function assignment(ctx:Context,id:string):Promise<AssignmentDto> {
  const result=(await summary(ctx,null,null,id))[0];
  if (!result) throw new NotFoundException();
  const {members,submittedMembers,version,...info}=result;
  const {rows}=await ctx.db.query(`SELECT ${taskColumns},
    coalesce(d.name,'已离校成员') AS student,coalesce(d.number,'') AS number,
    coalesce((SELECT details->>'reason' FROM paper_actions z WHERE z.action='request' AND z.object_id=r.id
      ORDER BY z.created_at DESC LIMIT 1),'') AS reason,
    CASE WHEN r.status<>'open' THEN (SELECT created_at FROM submission_attempts s WHERE s.id=last_submission.id) END AS "submittedAt"
    ${taskJoin} LEFT JOIN academic_directory() d ON d.member_id=r.member_id AND d.role='student'
    WHERE a.id=$1 AND t.group_id=ANY($2::uuid[]) ORDER BY t.group_id,d.number,r.id`,
    [id,info.targets.map(t=>t.groupId)]);
  return {...info,paper:await paper(ctx,version,true),recipients:rows,serverTime:new Date().toISOString()};
}

export async function decide(ctx:Context,input:Input) {
  teacher(ctx);
  const id=identifier(input.recipientId);
  const approved=flag(input.approve);
  const until=approved?deadline(input.extraUntil):null;
  const row=(await ctx.db.query(`UPDATE assignment_recipients r SET exception=$3,extra_until=$4
    FROM assignment_targets t JOIN assignments a ON a.id=t.assignment_id
    JOIN teaching_assignments ta ON ta.group_id=t.group_id
    WHERE r.target_id=t.id AND r.id=$1 AND a.teacher_id=$2 AND ta.member_id=$2
      AND ta.started_at<=a.created_at AND ta.status='approved' AND ta.can_publish AND ta.ended_at IS NULL
      AND r.status='open' AND r.exception='requested'
      AND EXISTS(SELECT FROM enrollments e WHERE e.id=r.enrollment_id AND e.ended_at IS NULL)
      AND ($4::timestamptz IS NULL OR $4>clock_timestamp())
    RETURNING a.id`,[id,ctx.memberId,approved?'approved':'rejected',until])).rows[0];
  if (!row) conflict('申请已处理、授权已变更或补交截止时间无效。');
  return {assignmentId:row.id as string,details:{recipientId:id,approved,until}};
}
