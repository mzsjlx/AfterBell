import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, identifier, Input, label, numberIn } from './academic-context';
import { requireTeacher, terms } from './academic-read';
import { AuthError, digest } from './auth-store';

function conflict(hint: string): never {
  throw new AuthError('ACADEMIC_CONFLICT', hint, 409);
}

async function create(ctx: AcademicContext, body: Input) {
  if (ctx.role !== 'teacher') throw new ForbiddenException();
  const { db, workspaceId, memberId, personal } = ctx;
  const code = label(body.code, 40).toUpperCase();
  const name = label(body.name);
  const groupName = label(body.groupName);
  const weekday = numberIn(body.weekday, 1, 7);
  const start = numberIn(body.startMin, 0, 1439);
  const end = numberIn(body.endMin, start + 1, 1440);
  const room = label(body.room);
  let termId = body.termId ? identifier(body.termId) : (await terms(ctx)).find(t => t.current)?.id;
  if (!termId && personal) {
    const result = await db.query(`WITH d AS (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS today)
      INSERT INTO terms(workspace_id,name,starts_on,ends_on)
      SELECT $1, extract(year from today)::text||' 学年',date_trunc('year',today)::date,
             (date_trunc('year',today)+interval '1 year - 1 day')::date FROM d RETURNING id`, [workspaceId]);
    termId = result.rows[0].id;
  }
  if (!termId) conflict('请先创建或选择学期。');
  if (!(await db.query(`SELECT 1 FROM terms WHERE workspace_id=$1 AND id=$2
    AND ends_on>=(now() AT TIME ZONE 'Asia/Shanghai')::date`, [workspaceId, termId])).rowCount)
    throw new NotFoundException();

  const existing = (await db.query('SELECT id, name FROM courses WHERE workspace_id=$1 AND code=$2',
    [workspaceId, code])).rows[0];
  if (existing && existing.name !== name) conflict('该课程编号已用于其他课程。');
  const course = existing || (await db.query(`INSERT INTO courses(workspace_id,created_by_member_id,code,name)
    VALUES($1,$2,$3,$4) RETURNING id`, [workspaceId, memberId, code, name])).rows[0];
  const offeringArgs = [workspaceId, course.id, termId];
  const offer = (await db.query(`SELECT id FROM course_offerings
    WHERE workspace_id=$1 AND course_id=$2 AND term_id=$3`, offeringArgs)).rows[0]
    || (await db.query(`INSERT INTO course_offerings(workspace_id,course_id,term_id)
      VALUES ($1,$2,$3) RETURNING id`, offeringArgs)).rows[0];
  const group = (await db.query(`INSERT INTO teaching_groups
    (workspace_id,offering_id,name,weekday,start_min,end_min,room) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [workspaceId, offer.id, groupName, weekday, start, end, room])).rows[0];
  const status = personal ? 'approved' : 'pending';
  await db.query(`INSERT INTO teaching_assignments(workspace_id,group_id,member_id,kind,status,can_publish)
    VALUES ($1,$2,$3,'lead',$4,$5)`, [workspaceId, group.id, memberId, status, personal]);
  return { groupId: group.id, status };
}

// executeWrite holds the workspace academic lock, also used by reassignment.
// Keep the shared course and historical roster snapshots unchanged.
async function edit(ctx: AcademicContext, body: Input) {
  const groupId = identifier(body.groupId);
  const current = await requireTeacher(ctx, groupId);
  if (!current.canEdit) throw new ForbiddenException();
  if (label(body.scheduleVersion) !== current.scheduleVersion)
    conflict('授课安排已更新，请重新加载后再修改。');
  const start = numberIn(body.startMin, 0, 1439);
  const end = numberIn(body.endMin, start + 1, 1440);
  // Clients without lecture fields can still edit the weekly rule. Clearing
  // the date explicitly clears its topic and number, never an archived lesson.
  const date = body.lectureOn;
  const change = date !== undefined;
  if (!date && (body.lectureNo != null || body.lectureTitle != null)) throw new BadRequestException();
  if (change && date !== null) {
    if (typeof date !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)
      throw new BadRequestException();
    const valid = await ctx.db.query(`SELECT 1 FROM terms WHERE workspace_id=$1 AND id=$2
      AND $3::date BETWEEN greatest(starts_on,(now() AT TIME ZONE 'Asia/Shanghai')::date) AND ends_on`,
      [ctx.workspaceId,current.termId,date]);
    if (!valid.rowCount) conflict('授课日期应为本学期内的今天或之后。');
  }
  const result = await ctx.db.query(`UPDATE teaching_groups
    SET name=$3,room=$4,weekday=$5,start_min=$6,end_min=$7,
      lecture_on=CASE WHEN $8 THEN $9::date ELSE lecture_on END,
      lecture_no=CASE WHEN $8 THEN $10::integer ELSE lecture_no END,
      lecture_title=CASE WHEN $8 THEN $11::text ELSE lecture_title END
    WHERE workspace_id=$1 AND id=$2`,
    [ctx.workspaceId, groupId, label(body.groupName), label(body.room), numberIn(body.weekday, 1, 7), start, end,
      change, date ?? null, body.lectureNo==null ? null : numberIn(body.lectureNo,1,9999),
      body.lectureTitle==null ? null : label(body.lectureTitle,120)]);
  if (!result.rowCount) throw new NotFoundException();
  return { groupId };
}

export function invitationHash(body: Input) {
  if (typeof body.invite !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(body.invite))
    throw new BadRequestException();
  return digest(body.invite);
}

async function makeInvite(ctx: AcademicContext, groupId: string) {
  await requireTeacher(ctx, groupId);
  const { rows } = await ctx.db.query(`INSERT INTO group_invites(workspace_id,group_id,created_by,token_hash,expires_at)
    VALUES ($1,$2,$3,$4,now()+interval '24 hours') RETURNING expires_at AS "expiresAt"`,
    [ctx.workspaceId, groupId, ctx.memberId, digest(ctx.inviteCode)]);
  return { invite: ctx.inviteCode, expiresAt: rows[0].expiresAt };
}

async function enroll(ctx: AcademicContext, body: Input) {
  if (ctx.role !== 'student') throw new ForbiddenException();
  const { db, workspaceId, memberId } = ctx;
  // If an instructor loses the assignment, unused codes issued by that instructor also stop working.
  const { rows } = await db.query(`SELECT i.id,i.group_id FROM group_invites i
    WHERE i.workspace_id=$1 AND i.token_hash=$2 AND i.used_at IS NULL AND i.expires_at>clock_timestamp()
      AND EXISTS (SELECT 1 FROM teaching_assignments a JOIN academic_directory() d
        ON d.member_id=a.member_id AND d.role='teacher'
        WHERE a.group_id=i.group_id AND a.member_id=i.created_by AND a.status='approved'
          AND a.started_at<=now() AND a.ended_at IS NULL)
      AND EXISTS (SELECT 1 FROM teaching_groups g JOIN course_offerings o ON g.offering_id=o.id
        JOIN terms t ON o.term_id=t.id WHERE g.id=i.group_id AND t.ends_on>=(now() AT TIME ZONE 'Asia/Shanghai')::date)
    FOR UPDATE OF i`, [workspaceId, invitationHash(body)]);
  if (!rows.length) conflict('选课码无效或已过期，请联系老师。');
  const groupId = rows[0].group_id;
  await db.query('INSERT INTO enrollments(workspace_id,group_id,member_id) VALUES ($1,$2,$3)',
    [workspaceId, groupId, memberId]);
  await db.query('UPDATE group_invites SET used_at=clock_timestamp() WHERE id=$1', [rows[0].id]);
  return { groupId, workspaceId, memberId };
}

export async function courseWrite(ctx: AcademicContext, action: string, body: Input) {
  switch (action) {
    case 'create': return create(ctx, body);
    case 'edit': return edit(ctx, body);
    case 'invite': return makeInvite(ctx, identifier(body.groupId));
    case 'enroll': return enroll(ctx, body);
    case 'drop': {
      if (ctx.role !== 'student') throw new ForbiddenException();
      const result = await ctx.db.query(`UPDATE enrollments SET ended_at=clock_timestamp()
        WHERE workspace_id=$1 AND group_id=$2 AND member_id=$3 AND ended_at IS NULL`,
      [ctx.workspaceId, identifier(body.groupId), ctx.memberId]);
      if (!result.rowCount) throw new NotFoundException();
      return { ok: true };
    }
    default: throw new NotFoundException();
  }
}
