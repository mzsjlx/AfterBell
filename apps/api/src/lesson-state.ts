import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { activityView, isSaved, lessonKind } from './activity-view';
import { randomUUID } from 'node:crypto';
import { AcademicContext, identifier, Input, page } from './academic-context';
import { AuthError, digest } from './auth-store';
import { base, visible } from './material-read';

export type LessonContext = AcademicContext & { requestId: string };
export const conflict = (message: string): never => {
  throw new AuthError('LESSON_CONFLICT', message, 409);
};

// The database stores a random, private per-window nonce. Teacher clients
// can recover the current code after a restart. No code is stored in events.
export function windowCode(nonce: string) {
  return String(parseInt(digest(nonce).slice(0, 12), 16) % 10000).padStart(4, '0');
}

export function nextWindow(previous: string) {
  let nonce = randomUUID();
  while (windowCode(nonce) === windowCode(previous)) nonce = randomUUID();
  return nonce;
}

const enrolled = `EXISTS (
  SELECT FROM enrollments e WHERE e.workspace_id=l.workspace_id AND e.group_id=g.group_id
    AND e.member_id=$2 AND e.started_at<=l.started_at AND e.ended_at IS NULL)`;

const invalidAssignment = `EXISTS (
  SELECT FROM lesson_groups g JOIN teaching_assignments a ON a.id=g.assignment_id
  WHERE g.lesson_id=l.id AND (a.member_id<>l.teacher_id OR a.status<>'approved'
    OR a.started_at>now() OR a.ended_at IS NOT NULL))`;

// A group label is itself scoped. In a merged class students see only their own groups.
// Dropping and re-enrolling does not transfer access to an earlier lesson.
export function allowed(ctx: Pick<LessonContext,'role'>) {
  if (ctx.role === 'teacher') return `l.teacher_id=$2 AND NOT ${invalidAssignment}`;
  if (ctx.role !== 'student') throw new ForbiddenException();
  return `EXISTS (SELECT FROM lesson_members m WHERE m.lesson_id=l.id AND m.member_id=$2)
    AND EXISTS (SELECT FROM lesson_groups g WHERE g.lesson_id=l.id AND ${enrolled})
    AND (l.ended_at IS NOT NULL OR NOT ${invalidAssignment})`;
}

const lectureDay = "to_char(l.started_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD')";
export const sameDay = "r.snapshot->'group'->>'lectureOn'=" + lectureDay;
function summary(ctx: LessonContext, includeSchedule = false) {
  // The timetable can be edited after class. A scheduled title applies only
  // if the captured date matches the actual day of this lesson.
  // A live snapshot may display this lecture too. Room information stays in the archive.
  const schedule = includeSchedule ? ` || jsonb_strip_nulls(jsonb_build_object(
        'room',CASE WHEN l.ended_at IS NOT NULL THEN r.snapshot->'group'->>'room' END,
        'lectureNo',CASE WHEN ${sameDay} THEN r.snapshot->'group'->'lectureNo' END,
        'lectureTitle',CASE WHEN ${sameDay} THEN r.snapshot->'group'->>'lectureTitle' END))` : '';
  return `l.id,l.version,v.id AS "eventId",l.started_at AS "startedAt",l.ended_at AS "endedAt",
    CASE WHEN l.ended_at IS NULL AND l.expires_at>statement_timestamp() THEN l.expires_at END AS "expiresAt",
    (SELECT json_agg(jsonb_build_object('id',g.group_id,'name',r.snapshot->'group'->>'name',
      'groupName',r.snapshot->'group'->>'groupName')${schedule} ORDER BY g.group_id)
      FROM lesson_groups g JOIN lesson_rosters r ON r.lesson_id=g.lesson_id AND r.group_id=g.group_id
      WHERE g.lesson_id=l.id ${ctx.role === 'student' ? 'AND ' + enrolled : ''}) AS groups,
    ${isSaved} AS saved,${lessonKind} AS kind,
    (SELECT count(*)::int FROM lesson_members WHERE lesson_id=l.id) AS total,
    (SELECT count(*)::int FROM attendance WHERE lesson_id=l.id AND status='present') AS present`;
}

const from = `FROM lessons l JOIN lesson_events v ON v.lesson_id=l.id AND v.version=l.version
  WHERE l.workspace_id=$1`;

// Count only resources that the student can actually open in the selected
// group. One batched lookup for this page, without loading papers or files.
async function journalCounts(ctx: LessonContext, items: {id:string; groups:{id:string}[]}[], group: string|null) {
  if (!items.length) return;
  const links = items.map(item => ({lesson:item.id, target:group ?? item.groups[0].id}));
  const {rows} = await ctx.db.query(`${visible}
    SELECT p.lesson,
      (SELECT count(*)::int FROM visible m WHERE m."lessonId"=p.lesson AND m."groupId"=p.target) AS "materialCount",
      (SELECT count(*)::int FROM assignment_recipients r JOIN assignment_targets t ON t.id=r.target_id
        JOIN assignments a ON t.assignment_id=a.id JOIN paper_versions v ON v.id=a.version_id
        JOIN enrollments e ON e.id=r.enrollment_id AND e.member_id=r.member_id AND e.group_id=t.group_id
        WHERE r.workspace_id=$1 AND r.member_id=$2 AND e.started_at<=now() AND e.ended_at IS NULL
          AND t.group_id=p.target AND v.lesson_id=p.lesson) AS "taskCount"
    FROM jsonb_to_recordset($4::jsonb) p(lesson uuid,target uuid)`, [...base(ctx),JSON.stringify(links)]);
  const counts = new Map(rows.map(({lesson,materialCount,taskCount}) => [lesson,{materialCount,taskCount}]));
  for (const item of items) Object.assign(item, counts.get(item.id));
}

export async function listLessons(ctx: LessonContext, input: Input) {
  const { limit, offset, q } = page(input);
  if (input.ascending !== undefined && typeof input.ascending !== 'boolean') throw new BadRequestException();
  const order = input.history === true && input.ascending === true ? 'ASC' : 'DESC';
  const group = input.groupId === undefined ? null : identifier(input.groupId);
  if (input.month && (typeof input.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)))
    throw new BadRequestException();
  if (input.kind && (typeof input.kind !== 'string' || input.kind.length > 24)) throw new BadRequestException();
  const journal = ctx.role === 'student' && input.history === true && input.journal === true;
  const teaching = ctx.role === 'teacher' && input.history === true && input.teaching === true;
  // Search only fields visible on this archive. In a merged class the other
  // groups' names and one-off titles must not be discoverable via counts.
  const search = input.history === true && q ? ` AND (
    strpos(${lectureDay},$10)>0
    OR EXISTS (SELECT FROM lesson_recaps c WHERE c.lesson_id=l.id AND
      (strpos(lower(c.summary),lower($10))>0 OR strpos(lower(c.kind),lower($10))>0))
    OR EXISTS (SELECT FROM lesson_groups g JOIN lesson_rosters r
      ON r.lesson_id=g.lesson_id AND r.group_id=g.group_id
      WHERE g.lesson_id=l.id AND ($4::uuid IS NULL OR g.group_id=$4)
        ${ctx.role==='student' ? 'AND ' + enrolled : ''}
        AND (strpos(lower(r.snapshot->'group'->>'name'),lower($10))>0
          OR strpos(lower(r.snapshot->'group'->>'groupName'),lower($10))>0
          OR (${sameDay} AND (strpos(lower(r.snapshot->'group'->>'lectureTitle'),lower($10))>0
            OR strpos('第'||(r.snapshot->'group'->>'lectureNo')||'讲',replace($10,' ',''))>0))))
  )` : '';
  const args = [ctx.workspaceId,ctx.memberId,input.history===true,group,limit,offset,
    input.month || null,input.kind || null,input.savedOnly===true,...(search ? [q] : [])];
  const scope = `${from} AND ${allowed(ctx)} AND (l.ended_at IS NOT NULL)=$3
    AND ($7::text IS NULL OR to_char(l.started_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM')=$7)
    AND ($8::text IS NULL OR ${lessonKind}=$8)
    AND ($4::uuid IS NULL OR EXISTS (SELECT FROM lesson_groups g WHERE g.lesson_id=l.id AND g.group_id=$4
      ${ctx.role === 'student' ? 'AND ' + enrolled : ''}))${search}`;
  const query = `${scope} AND (NOT $9::boolean OR ${isSaved})`;
  // Aggregate over the teacher's authorized filtered set before pagination.
  // Counts match the classroom's hand responses (excluding withdrawals) and pacing votes.
  if (teaching) {
    const {rows} = await ctx.db.query(`WITH matched AS (
      SELECT l.id, l.started_at, (SELECT count(*) FROM lesson_questions q
        WHERE q.lesson_id=l.id AND NOT q.resolved)::int AS unresolved ${query}
    ), paged AS (SELECT * FROM matched ORDER BY started_at ${order},id LIMIT $5 OFFSET $6)
    SELECT (SELECT count(*)::int FROM matched) AS total,
      (SELECT coalesce(sum(unresolved),0)::int FROM matched) AS "unresolvedCount",
      (SELECT count(*)::int FROM matched m JOIN activities a ON a.lesson_id=m.id AND a.kind='hand'
        JOIN responses r ON r.activity_id=a.id AND r.status<>'withdrawn') AS "handCount",
      coalesce((SELECT json_agg(s ORDER BY s."startedAt" ${order},s.id) FROM (
        SELECT ${summary(ctx,true)},p.unresolved,
          (SELECT round(100.0 * count(*) FILTER (WHERE pace='good') / nullif(count(*),0))::int
           FROM lesson_feedback f WHERE f.lesson_id=l.id) AS "pacePercent"
        FROM paged p JOIN lessons l ON l.id=p.id JOIN lesson_events v ON v.lesson_id=l.id AND v.version=l.version
      ) s),'[]') AS items`,
    args);
    return rows[0];
  }
  const totals = journal ? `(SELECT count(*)::int ${scope}) AS "allCount",
    (SELECT count(*)::int ${scope} AND ${isSaved}) AS "savedCount"` : `(SELECT count(*)::int ${query}) AS total`;
  const personal = journal ? `,
    (SELECT left(c.summary,240) FROM lesson_recaps c WHERE c.lesson_id=l.id) AS preview,
    coalesce((SELECT a.status FROM attendance a WHERE a.lesson_id=l.id AND a.member_id=$2),'absent') AS "myStatus",
    coalesce((SELECT sum(r.points) FROM responses r WHERE r.lesson_id=l.id AND r.member_id=$2),0) AS score` : '';
  const { rows } = await ctx.db.query(`SELECT ${totals},
    coalesce((SELECT json_agg(s) FROM (SELECT ${summary(ctx,journal)}${personal} ${query}
      ORDER BY l.started_at ${order},l.id LIMIT $5 OFFSET $6) s),'[]') AS items`,
  args);
  const result = rows[0];
  if (journal) {
    result.total = input.savedOnly === true ? result.savedCount : result.allCount;
    await journalCounts(ctx, result.items, group);
  }
  return result;
}

export async function snapshot(ctx: LessonContext, lessonId: string) {
  const extra = ctx.role === 'teacher' ? `l.code_nonce,
      (SELECT c.updated_at FROM lesson_recaps c WHERE c.lesson_id=l.id) AS "recapUpdatedAt",coalesce((
      SELECT json_agg(json_build_object('memberId',m.member_id,'name',m.name,'number',m.number,
        'status',coalesce(a.status,'absent')) ORDER BY m.number,m.member_id)
      FROM lesson_members m LEFT JOIN attendance a USING (workspace_id,lesson_id,member_id)
      WHERE m.lesson_id=l.id),'[]') AS roster`
    : `coalesce((SELECT a.status FROM attendance a WHERE a.lesson_id=l.id AND a.member_id=$2),'absent') AS status`;
  const { rows } = await ctx.db.query(`SELECT ${summary(ctx,true)},statement_timestamp() AS "serverTime",${extra},
    ${activityView(ctx.role === 'teacher')}
    ${from} AND l.id=$3 AND ${allowed(ctx)}`, [ctx.workspaceId, ctx.memberId, lessonId]);
  if (!rows.length) throw new NotFoundException();
  const { code_nonce, ...result } = rows[0];
  if (code_nonce && result.expiresAt) result.code = windowCode(code_nonce);
  return result;
}

// Serialize only mutations of the same lesson. Check the clock *after* waiting for the lock.
export async function lockLesson(ctx: LessonContext, lessonId: string, allowEnded = false) {
  const { rows } = await ctx.db.query(`SELECT l.id FROM lessons l WHERE l.workspace_id=$1
    AND l.id=$3 AND ${allowed(ctx)} FOR UPDATE OF l`, [ctx.workspaceId, ctx.memberId, lessonId]);
  if (!rows.length) throw new NotFoundException();
  const { rows: [lesson] } = await ctx.db.query(`SELECT id,version,ended_at,code_nonce,
    expires_at>clock_timestamp() AS accepting FROM lessons WHERE workspace_id=$1 AND id=$2`,
  [ctx.workspaceId, lessonId]);
  if (lesson.ended_at && !allowEnded) conflict('本节课已结束，请查看课堂记录。');
  return lesson;
}

export async function recordEvent(ctx: LessonContext, id: string, action: string) {
  const { workspaceId, memberId, db, requestId } = ctx;
  if (action !== 'start') {
    await db.query('UPDATE lessons SET version=version+1 WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  }
  await db.query(`INSERT INTO lesson_events(workspace_id,lesson_id,version,action,actor_id,request_id)
    SELECT workspace_id,id,version,$3,$4,$5 FROM lessons WHERE workspace_id=$1 AND id=$2`,
  [workspaceId, id, action, memberId, requestId]);
}

export async function endLesson(ctx: LessonContext, id: string) {
  const params = [ctx.workspaceId, id];
  await ctx.db.query(`UPDATE activities SET closed_at=clock_timestamp()
    WHERE workspace_id=$1 AND lesson_id=$2 AND closed_at IS NULL`, params);
  await ctx.db.query(`UPDATE lessons SET ended_at=clock_timestamp(),expires_at=NULL
    WHERE workspace_id=$1 AND id=$2 AND ended_at IS NULL`, params);
  await ctx.db.query(`UPDATE lesson_groups SET closed_at=clock_timestamp()
    WHERE workspace_id=$1 AND lesson_id=$2 AND closed_at IS NULL`, params);
}

// Called inside the same transaction as a school revocation or replacement.
// The new teacher can start their own lesson without inheriting the old roster.
export async function closeUnstaffed(ctx: LessonContext) {
  const { rows } = await ctx.db.query(`SELECT l.id FROM lessons l WHERE l.workspace_id=$1
    AND l.ended_at IS NULL AND (${invalidAssignment} OR NOT EXISTS (
      SELECT FROM academic_directory() d WHERE d.member_id=l.teacher_id AND d.role='teacher'))
    ORDER BY l.id FOR UPDATE OF l`, [ctx.workspaceId]);
  for (const { id } of rows) {
    await endLesson(ctx, id);
    await recordEvent(ctx, id, 'assignment-ended');
  }
}
