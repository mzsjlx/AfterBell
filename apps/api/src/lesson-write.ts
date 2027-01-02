import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { identifier, Input, numberIn } from './academic-context';
import { captureRoster } from './academic-read';
import { AuthError, limited } from './auth-store';
import { interact, interactions } from './activity-write';
import { closeUnstaffed, conflict, endLesson, LessonContext, lockLesson, nextWindow,
  recordEvent, snapshot, windowCode } from './lesson-state';

export const commands = ['rotate','close','open','request','approve','reject','mark','finish'];
const lifetime = "interval '10 minutes'";

async function start(ctx: LessonContext, body: Input) {
  const { db, workspaceId, memberId } = ctx;
  if (ctx.role !== 'teacher') throw new ForbiddenException();
  if (!Array.isArray(body.groupIds) || !body.groupIds.length || body.groupIds.length > 20)
    throw new BadRequestException();
  const kind = body.kind;
  if (kind!==undefined && (typeof kind!=='string' || !['讲授课','习题课','实验课','实践课','讨论课','其他'].includes(kind)))
    throw new BadRequestException();
  const groupIds = [...new Set(body.groupIds.map(identifier))].sort();
  const { rows } = await db.query(`SELECT g.id,a.id AS assignment,g.offering_id,
      (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date BETWEEN t.starts_on AND t.ends_on AS current
    FROM teaching_groups g JOIN teaching_assignments a ON a.group_id=g.id
      JOIN course_offerings o ON o.id=g.offering_id JOIN terms t ON t.id=o.term_id
    WHERE g.workspace_id=$1 AND a.member_id=$2 AND g.id=ANY($3::uuid[])
      AND a.started_at<=now() AND a.status='approved' AND a.ended_at IS NULL
    ORDER BY g.id`, [workspaceId, memberId, groupIds]);
  if (rows.length !== groupIds.length) throw new NotFoundException();
  if (rows.some(g => !g.current || g.offering_id !== rows[0].offering_id))
    conflict('请选择本学期同一课程的教学班。');

  await closeUnstaffed(ctx);
  const active = await db.query(`SELECT l.id,l.teacher_id,
      ARRAY(SELECT group_id FROM lesson_groups WHERE lesson_id=l.id ORDER BY group_id) AS groups
    FROM lessons l WHERE l.workspace_id=$1 AND l.ended_at IS NULL AND EXISTS (
      SELECT FROM lesson_groups WHERE lesson_id=l.id AND group_id=ANY($2::uuid[]))`, [workspaceId, groupIds]);
  if (active.rowCount) {
    const existing = active.rows[0];
    if (existing.teacher_id === memberId && existing.groups.join() === groupIds.join())
      return { id: existing.id, changed: false };
    conflict('所选班级已有进行中的课堂，请先核对授课安排。');
  }
  const { rows: [lesson] } = await db.query(`INSERT INTO lessons(workspace_id,teacher_id,expires_at,launch_kind)
    VALUES ($1,$2,clock_timestamp()+${lifetime},$3) RETURNING id`, [workspaceId, memberId, kind ?? null]);
  for (const group of rows) {
    await db.query(`INSERT INTO lesson_groups(workspace_id,lesson_id,group_id,assignment_id)
      VALUES ($1,$2,$3,$4)`, [workspaceId, lesson.id, group.id, group.assignment]);
    await captureRoster(ctx, group.id, lesson.id);
  }
  await db.query(`INSERT INTO lesson_members(workspace_id,lesson_id,member_id,name,number)
    SELECT DISTINCT ON (s."memberId") workspace_id,lesson_id,s."memberId",s.name,s.number
    FROM lesson_rosters r CROSS JOIN LATERAL jsonb_to_recordset(r.snapshot->'students')
      AS s("memberId" uuid,name text,number text)
    WHERE workspace_id=$1 AND lesson_id=$2 ORDER BY s."memberId",r.group_id`, [workspaceId, lesson.id]);
  return { id: lesson.id, changed: true };
}

async function verifyCode(ctx: LessonContext, id: string, nonce: string, code: unknown) {
  if (typeof code !== 'string' || !/^\d{4}$/.test(code)) throw new BadRequestException();
  const args = [ctx.workspaceId, id, ctx.memberId];
  const { rows } = await ctx.db.query(`SELECT attempts FROM checkin_limits
    WHERE workspace_id=$1 AND lesson_id=$2 AND member_id=$3
      AND window_start>clock_timestamp()-interval '1 minute'`, args);
  if (rows[0]?.attempts >= 5) limited();
  if (code === windowCode(nonce)) return;
  await ctx.db.query(`INSERT INTO checkin_limits(workspace_id,lesson_id,member_id,attempts)
    VALUES ($1,$2,$3,1) ON CONFLICT (workspace_id,lesson_id,member_id) DO UPDATE SET
    attempts=CASE WHEN checkin_limits.window_start<=statement_timestamp()-interval '1 minute'
      THEN 1 ELSE checkin_limits.attempts+1 END,
    window_start=CASE WHEN checkin_limits.window_start<=statement_timestamp()-interval '1 minute'
      THEN statement_timestamp() ELSE checkin_limits.window_start END`, args);
  throw new AuthError('CHECKIN_CODE', '口令不正确，请核对老师当前展示的口令。');
}

async function attendance(ctx: LessonContext, lesson: { id:string; accepting:boolean; code_nonce:string },
  action: string, body: Input) {
  const { db, workspaceId, memberId } = ctx;
  const self = action === 'check-in' || action === 'request';
  if (ctx.role !== (self ? 'student' : 'teacher')) throw new ForbiddenException();
  if (self && body.memberId !== undefined) throw new BadRequestException();
  const target = self ? memberId : identifier(body.memberId);
  const args = [workspaceId, lesson.id, target];
  const { rows } = await db.query(`SELECT coalesce(a.status,'absent') AS status FROM lesson_members m
    LEFT JOIN attendance a USING(workspace_id,lesson_id,member_id)
    WHERE m.workspace_id=$1 AND m.lesson_id=$2 AND m.member_id=$3`, args);
  if (!rows.length) throw new NotFoundException();
  const before = rows[0].status;
  let after: string;
  if (action === 'check-in') {
    if (!lesson.accepting) conflict('签到已结束，可以申请补签。');
    if (before === 'present') return false;
    if (before === 'pending') conflict('补签申请正在等待老师处理。');
    await verifyCode(ctx, lesson.id, lesson.code_nonce, body.code);
    after = 'present';
  } else if (action === 'request') {
    if (lesson.accepting) conflict('签到尚未结束，请使用课堂口令。');
    if (before !== 'absent') conflict('当前状态无法重复申请补签。');
    after = 'pending';
  } else if (action === 'mark') {
    if (body.status !== 'present' && body.status !== 'absent') throw new BadRequestException();
    if (before === 'pending') conflict('请先处理这位同学的补签申请。');
    after = body.status;
  } else {
    if (before !== 'pending') conflict('补签申请已处理或不存在。');
    after = action === 'approve' ? 'present' : 'rejected';
  }
  if (after === before) return false;
  await db.query(`INSERT INTO attendance(workspace_id,lesson_id,member_id,status) VALUES($1,$2,$3,$4)
    ON CONFLICT(workspace_id,lesson_id,member_id) DO UPDATE SET
      status=excluded.status,updated_at=clock_timestamp()`, [...args, after]);
  await db.query(`INSERT INTO attendance_changes(workspace_id,lesson_id,member_id,actor_id,action,from_status,to_status)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...args, memberId, action, before, after]);
  return true;
}

async function modify(ctx: LessonContext, action: string, body: Input) {
  const { db, workspaceId } = ctx;
  const id = identifier(body.lessonId);
  const teacher = !['check-in','request'].includes(action);
  if (ctx.role !== (teacher ? 'teacher' : 'student')) throw new ForbiddenException();
  const lesson = await lockLesson(ctx, id);
  if (teacher && body.version !== undefined && numberIn(body.version,1,2147483647) !== lesson.version)
    conflict('课堂已有更新，请核对最新状态。');
  if (action === 'finish') {
    const { rowCount } = await db.query(`SELECT FROM attendance WHERE workspace_id=$1 AND lesson_id=$2
      AND status='pending' LIMIT 1`, [workspaceId, id]);
    if (rowCount) conflict('还有补签申请，请先处理后再下课。');
    await endLesson(ctx, id);
  } else if (action === 'close') {
    if (!lesson.accepting) conflict('签到已关闭。');
    await db.query('UPDATE lessons SET expires_at=NULL WHERE workspace_id=$1 AND id=$2', [workspaceId,id]);
  } else if (action === 'rotate' || action === 'open') {
    if ((action === 'open') === !!lesson.accepting) conflict('签到状态已变化，请刷新。');
    await db.query(`UPDATE lessons SET code_nonce=$3,expires_at=clock_timestamp()+${lifetime}
      WHERE workspace_id=$1 AND id=$2`, [workspaceId,id,nextWindow(lesson.code_nonce)]);
  } else {
    return { id, changed: await attendance(ctx, lesson, action, body) };
  }
  return { id, changed: true };
}

export async function writeLesson(ctx: LessonContext, route: string, body: Input, key: string, hash: string) {
  const { db, workspaceId, memberId } = ctx;
  const action = route === 'command' ? body.command : route === 'interact' ? body.action : route;
  if (route === 'interact' && (typeof action !== 'string' || !interactions.includes(action))) throw new BadRequestException();
  if (typeof action !== 'string' || (route === 'command' && !commands.includes(action)))
    throw new BadRequestException();
  // Coordinate roster capture with the P03 enrolment/assignment transaction.
  // Independent attendance writes share this lock and serialize only on their own lesson.
  const lock = action === 'start' ? 'pg_advisory_xact_lock' : 'pg_advisory_xact_lock_shared';
  await db.query('SELECT ' + lock + '(hashtextextended($1,0))', ['academics:' + workspaceId]);
  const args = [workspaceId,memberId,key];
  const { rows } = await db.query(`SELECT lesson_id,body_hash FROM lesson_receipts
    WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`, args);
  if (rows.length) {
    if (rows[0].body_hash !== hash) conflict('本次请求与上次内容不同。');
    // Always recheck access. A delayed retry never restores an old code or rolls a counter back.
    const view = await snapshot(ctx, rows[0].lesson_id);
    if (view.endedAt && !['finish','bookmark','recap'].includes(action)) conflict('本节课已结束。');
    return { view, changed: false };
  }
  const { id, changed } = route === 'interact'
    ? { id:identifier(body.lessonId), changed:await interact(ctx,body,action) }
    : action === 'start' ? await start(ctx,body) : await modify(ctx,action,body);
  const eventAction = route === 'interact' ? 'activity.' + action : action;
  if (changed) await recordEvent(ctx, id, eventAction);
  const view = await snapshot(ctx, id);
  await db.query(`INSERT INTO lesson_receipts(workspace_id,member_id,request_key,action,body_hash,lesson_id,version)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [...args, eventAction, hash, id, view.version]);
  return { view, changed };
}
