import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { type AcademicContext, identifier, type Input, label, numberIn } from './academic-context';
import { materialDetail, optionalId } from './material-read';
import { conflict, object, text } from './paper-bank';
import { projectKinds, type ResearchResourceDto } from './research-types';
import type { ResearchScope } from './research-service';

function timestamp(raw:unknown) {
  const value=text(raw,40,true);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value)
    || !Number.isFinite(Date.parse(value)) || +value.slice(11,13)>23 ||
    new Date(value.slice(0,10)).toISOString().slice(0,10)!==value.slice(0,10))
    throw new BadRequestException();
  return new Date(value).toISOString();
}

function link(input:unknown) {
  if (input==null || input==='') return '';
  const value=label(input,1600);
  if (!URL.canParse(value)) throw new BadRequestException();
  const url=new URL(value);
  if (url.protocol!=='https:' || url.username || url.password) throw new BadRequestException();
  return url.href;
}

export async function createProject(ctx:AcademicContext,scope:ResearchScope,input:Input,replay?:Record<string,unknown>) {
  const {groupId}=scope;
  const {db,workspaceId,memberId}=ctx;
  if (replay) {
    const id=identifier(replay.id);
    const found=await db.query(`SELECT FROM research_projects WHERE id=$1 AND workspace_id=$2 AND group_id=$3 AND teacher_id=$4`,
      [id,workspaceId,groupId,memberId]);
    if (!found.rowCount) throw new NotFoundException();
    return {id};
  }
  const kind=input.kind;
  const title=label(input.title,100);
  const body=text(input.body,4000,true).trim();
  const url=link(input.url);
  if (!projectKinds.some(k=>k===kind) || ((kind==='simulation' || kind==='video') && !url))
    throw new BadRequestException();
  const materialId=optionalId(input.materialId);
  const revision=materialId?numberIn(input.revision,1,2147483647):null;
  if (materialId) {
    const material=await materialDetail(ctx,materialId,groupId);
    if (material.revision!==revision) conflict('预习资料已换版，请重新选择。');
  }
  const expires=input.expiresAt ? timestamp(input.expiresAt):null;
  const slots=input.slots??[];
  if (!Array.isArray(slots) || slots.length>30) throw new BadRequestException();
  const clock=(await db.query('SELECT clock_timestamp() AS time')).rows[0].time.getTime();
  if (expires && Date.parse(expires)<=clock) throw new BadRequestException();
  const times=slots.map(raw=>{
    const slot=object(raw);
    const startsAt=timestamp(slot.startsAt),endsAt=timestamp(slot.endsAt);
    if (Date.parse(startsAt)<=clock || startsAt>=endsAt) throw new BadRequestException();
    return {room:label(slot.room,80),startsAt,endsAt,capacity:numberIn(slot.capacity,1,500)};
  });
  for (const [i,s] of times.entries()) if (times.slice(0,i).some(t=>
    t.room===s.room && t.startsAt<s.endsAt && s.startsAt<t.endsAt)) conflict('同一教室的时段有重叠。');
  if (times.length) {
    const occupied=await db.query(`SELECT FROM research_slots s JOIN jsonb_to_recordset($2) AS x(
      room text,"startsAt" timestamptz,"endsAt" timestamptz) ON x.room=s.room AND x."startsAt"<s.ends_at AND s.starts_at<x."endsAt"
      WHERE s.workspace_id=$1 LIMIT 1`,[workspaceId,JSON.stringify(times)]);
    if (occupied.rowCount) conflict('教室已有安排，请选择其他时段。');
  }
  const {rows:[{id}]}=await db.query(`INSERT INTO research_projects
    (workspace_id,group_id,teacher_id,kind,title,body,url,material_id,revision,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [workspaceId,groupId,memberId,kind,title,body,url,materialId,revision,expires]);
  if (times.length) await db.query(`INSERT INTO research_slots(workspace_id,project_id,room,starts_at,ends_at,capacity)
    SELECT $1,$2,room,"startsAt","endsAt",capacity FROM jsonb_to_recordset($3) AS x(
      room text,"startsAt" timestamptz,"endsAt" timestamptz,capacity int)`,[workspaceId,id,JSON.stringify(times)]);
  return {id};
}

// A project is a reference, not a new grant. Resolve the exact course path on
// every open. Never include an external destination in a list or receipt.
export async function resource(ctx:AcademicContext,scope:ResearchScope,id:string):Promise<ResearchResourceDto> {
  const row=(await ctx.db.query(`SELECT url,material_id,revision,title FROM research_projects
    WHERE workspace_id=$1 AND group_id=$2 AND id=$3 AND (expires_at IS NULL OR expires_at>statement_timestamp())`,
    [ctx.workspaceId,scope.groupId,id])).rows[0];
  if (!row) throw new NotFoundException();
  if (row.material_id) {
    const file=await materialDetail(ctx,row.material_id,scope.groupId);
    if (file.revision!==row.revision) conflict('资料已换版，请向教师确认新版本。');
  }
  return {title:row.title,url:row.url,materialId:row.material_id};
}

export async function projects(ctx:AcademicContext,scope:ResearchScope,input:Input) {
  const kind=input.kind||'';
  const id=optionalId(input.id);
  if (kind && !projectKinds.some(k=>k===kind)) throw new BadRequestException();
  if (input.order && input.order!=='mine') throw new BadRequestException();
  // Count the same active enrollment rows here and during booking. Leaving and
  // rejoining the course neither occupies a seat nor revives an old booking.
  const data=(await ctx.db.query(`WITH active AS (
      SELECT b.id,b.member_id,b.slot_id,b.enrollment_id FROM research_bookings b
      JOIN enrollments e ON b.enrollment_id=e.id AND e.ended_at IS NULL
      WHERE b.workspace_id=$1 AND b.cancelled_at IS NULL AND e.group_id=$2
    ), matching AS (
      SELECT p.id,p.title,p.kind,p.body,p.created_at,p.expires_at AS "expiresAt",p.url<>'' AS linked,
        p.material_id IS NOT NULL AS attached,coalesce(p.expires_at<=statement_timestamp(),false) AS expired
      FROM research_projects p WHERE p.workspace_id=$1 AND p.group_id=$2 AND ($3::uuid IS NULL OR p.id=$3)
      AND ($4='' OR p.kind=$4) AND strpos(lower(p.title||' '||p.body),lower($5))>0
      AND (NOT $6 OR EXISTS(SELECT FROM active b JOIN research_slots s ON s.id=b.slot_id
        WHERE s.project_id=p.id AND b.enrollment_id=$7))
    ) SELECT (SELECT count(*)::int FROM matching) AS total,
      ARRAY(SELECT row_to_json(x) FROM (SELECT id,title,kind,body,"expiresAt",linked,attached,expired
        FROM matching ORDER BY created_at DESC,id LIMIT $8 OFFSET $9) x) AS projects`,
    [ctx.workspaceId,scope.groupId,id,kind,input.q,input.order==='mine',scope.enrollment,input.limit,input.offset])).rows[0];
  if (id && !data.projects.length) throw new NotFoundException();
  if (!data.projects.length) return data;
  const slots=await ctx.db.query(`WITH active AS (
      SELECT b.id,b.member_id,b.slot_id,b.enrollment_id FROM research_bookings b
      JOIN enrollments e ON b.enrollment_id=e.id AND e.ended_at IS NULL
      WHERE b.workspace_id=$1 AND b.cancelled_at IS NULL AND e.group_id=$2
    ) SELECT s.project_id,s.id,s.room,s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.capacity,
      s.starts_at<=statement_timestamp() AS closed,s.capacity-(SELECT count(*)::int FROM active b WHERE b.slot_id=s.id) AS remaining,
      (SELECT b.id FROM active b WHERE b.slot_id=s.id AND b.enrollment_id=$3) AS "bookingId",
      ARRAY(SELECT d.name||' · '||d.number FROM active b JOIN academic_directory() d ON d.member_id=b.member_id
        WHERE $4 AND b.slot_id=s.id AND d.role='student' ORDER BY d.number) AS attendees
    FROM research_slots s WHERE s.workspace_id=$1 AND s.project_id=ANY($5::uuid[]) ORDER BY s.starts_at,s.id`,
    [ctx.workspaceId,scope.groupId,scope.enrollment,scope.canPublish,data.projects.map((p:{id:string})=>p.id)]);
  const byProject=new Map<string,unknown[]>();
  for (const {project_id,...slot} of slots.rows) {
    const rows=byProject.get(project_id)??[];
    rows.push(slot);
    byProject.set(project_id,rows);
  }
  for (const p of data.projects) p.slots=byProject.get(p.id)??[];
  return data;
}

export async function reserve(ctx:AcademicContext,scope:ResearchScope,action:string,input:Input,replay?:Record<string,unknown>) {
  const id=identifier(input.id);
  const {workspaceId,memberId,db}=ctx;
  const {enrollment,groupId}=scope;
  if (!enrollment) throw new ForbiddenException();
  const cancel=action==='research-cancel';
  if (cancel || replay) {
    const bookingId=cancel?id:identifier(replay?.id);
    const booking=(await db.query(`SELECT b.id,b.cancelled_at,s.starts_at<=clock_timestamp() AS closed
      FROM research_bookings b JOIN research_slots s ON s.id=b.slot_id JOIN research_projects p ON p.id=s.project_id
      WHERE b.workspace_id=$1 AND b.id=$2 AND b.enrollment_id=$3 AND p.group_id=$4`,
      [workspaceId,bookingId,enrollment,groupId])).rows[0];
    if (!booking) throw new NotFoundException();
    if (!replay && !booking.cancelled_at) {
      if (booking.closed) conflict('时段已开始，无法取消。');
      await db.query(`UPDATE research_bookings SET cancelled_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2
        AND cancelled_at IS NULL`,[workspaceId,bookingId]);
    }
    return {id:bookingId};
  }
  // WorkspaceAccess serializes booking, cancellation and withdrawal on the same
  // workspace lock. Never use a seat count supplied by the browser.
  const slot=(await db.query(`SELECT s.id,s.starts_at<=clock_timestamp() AS closed,
    (SELECT count(*) FROM research_bookings b JOIN enrollments e ON e.id=b.enrollment_id AND e.ended_at IS NULL
     WHERE b.slot_id=s.id AND b.cancelled_at IS NULL)>=s.capacity AS full,
    EXISTS(SELECT FROM research_bookings b JOIN enrollments e ON e.id=b.enrollment_id AND e.ended_at IS NULL
      JOIN research_slots s2 ON s2.id=b.slot_id WHERE b.member_id=$4 AND b.cancelled_at IS NULL
      AND s2.starts_at<s.ends_at AND s.starts_at<s2.ends_at) AS overlap
    FROM research_slots s JOIN research_projects p ON p.id=s.project_id
    WHERE s.workspace_id=$1 AND p.group_id=$2 AND s.id=$3`,[workspaceId,groupId,id,memberId])).rows[0];
  if (!slot) throw new NotFoundException();
  if (slot.closed) conflict('时段已开始。');
  if (slot.overlap) conflict('你已预约该时段或其他重叠时段。');
  if (slot.full) conflict('该时段已满，请选择其他时段。');
  const inserted=await db.query(`INSERT INTO research_bookings(workspace_id,slot_id,member_id,enrollment_id)
    SELECT $1,id,$2,$3 FROM research_slots WHERE id=$4 AND starts_at>statement_timestamp() RETURNING id`,
    [workspaceId,memberId,enrollment,id]);
  if (!inserted.rowCount) conflict('时段已开始。');
  return {id:inserted.rows[0].id};
}
