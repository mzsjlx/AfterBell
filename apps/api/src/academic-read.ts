import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, identifier, Input, numberIn, page } from './academic-context';
import { digest } from './auth-store';

// A scheduled day is a civil date. Shanghai midnight, not the device timezone,
// decides when an old one-off lecture stops taking precedence over the weekly rule.
const today = "(now() AT TIME ZONE 'Asia/Shanghai')::date";
const first = `greatest(t.starts_on,${today})`;
const regular = `(${first} + ((g.weekday-extract(isodow FROM ${first})::int+7)%7))`;
const groupColumns = `
  g.id, o.id AS "offeringId", c.id AS "courseId", c.code, c.name, g.name AS "groupName",
  g.lecture_on::text AS "lectureOn",g.lecture_no AS "lectureNo",g.lecture_title AS "lectureTitle",
  CASE WHEN mine.status='pending' THEN NULL
    WHEN g.lecture_on BETWEEN ${first} AND t.ends_on THEN g.lecture_on::text
    WHEN ${regular}<=t.ends_on THEN ${regular}::text END AS "nextOn",
  t.id AS "termId", t.name AS "termName", g.room, g.weekday, g.start_min AS "startMin", g.end_min AS "endMin",
  ((now() AT TIME ZONE 'Asia/Shanghai')::date BETWEEN t.starts_on AND t.ends_on) AS "termCurrent",
  greatest(0,least(100,round(100.0*((now() AT TIME ZONE 'Asia/Shanghai')::date-t.starts_on+1)
    /(t.ends_on-t.starts_on+1))))::int AS "termProgress",
  ARRAY(SELECT d.name FROM teaching_assignments a JOIN directory d ON d.member_id=a.member_id AND d.role='teacher'
    WHERE a.group_id=g.id AND a.status='approved' AND a.started_at<=now() AND a.ended_at IS NULL
    ORDER BY a.kind, d.name, a.id) AS "teacherNames",
  (SELECT count(*)::int FROM enrollments e JOIN directory d ON d.member_id=e.member_id AND d.role='student'
     WHERE e.group_id=g.id AND e.started_at<=now() AND e.ended_at IS NULL) AS "memberCount",
  coalesce(mine.status,'approved') AS status,
  coalesce(mine.status='approved' AND mine.kind='lead'
    AND t.ends_on>=(now() AT TIME ZONE 'Asia/Shanghai')::date,false) AS "canEdit",
  coalesce(mine.status='approved' AND mine.can_publish,false) AS "canPublish"`;

// An edit concerns only this teaching group's timetable. A new enrollment
// or an updated class size must not invalidate an otherwise unchanged form.
function versioned<T extends Record<string, unknown>>(group: T) {
  const { id, groupName, room, weekday, startMin, endMin, lectureOn, lectureNo, lectureTitle } = group;
  const fields = [id, groupName, room, weekday, startMin, endMin];
  if (lectureOn) fields.push(lectureOn,lectureNo,lectureTitle);
  return { ...group, scheduleVersion: digest(JSON.stringify(fields)) };
}

// Resolve access per teaching group, never from a course code or a shared course title.
const scope = `
  FROM teaching_groups g JOIN course_offerings o ON o.id=g.offering_id
  JOIN courses c ON c.id=o.course_id JOIN terms t ON t.id=o.term_id
  LEFT JOIN teaching_assignments mine ON $3='teacher' AND mine.group_id=g.id AND mine.member_id=$2
    AND mine.status IN ('approved','pending') AND mine.started_at<=now() AND mine.ended_at IS NULL
  WHERE g.workspace_id=$1 AND (mine.id IS NOT NULL OR ($3='student' AND EXISTS (
    SELECT 1 FROM enrollments e WHERE e.group_id=g.id AND e.member_id=$2 AND e.started_at<=now() AND e.ended_at IS NULL
  )))`;

const preamble = 'WITH directory AS MATERIALIZED (SELECT * FROM academic_directory()) ';
const base = (ctx: AcademicContext) => [ctx.workspaceId, ctx.memberId, ctx.role];

export async function terms(ctx: AcademicContext) {
  return (await ctx.db.query(`SELECT id,name,starts_on::text AS "startsOn",ends_on::text AS "endsOn",
    ((now() AT TIME ZONE 'Asia/Shanghai')::date BETWEEN starts_on AND ends_on) AS current
    FROM terms WHERE workspace_id=$1 ORDER BY starts_on DESC,id`, [ctx.workspaceId])).rows;
}

function requireCourseRole(ctx: AcademicContext) {
  if (!['teacher','student'].includes(ctx.role)) throw new ForbiddenException();
}

export async function catalog(ctx: AcademicContext, body: Input, schedule = false) {
  requireCourseRole(ctx);
  const { offset, limit, q } = page(body);
  const all = await terms(ctx);
  const termId = body.termId ? identifier(body.termId) : all.find(t => t.current)?.id ?? null;
  if (termId && !all.some(t => t.id === termId)) throw new NotFoundException();
  if (!termId) return { terms: all, termId, items: [], personal: ctx.personal, total: 0 };
  const agenda = !schedule && ctx.role==='teacher' && body.agenda===true;
  const offering = body.offeringId === undefined ? null : identifier(body.offeringId);
  const order = schedule ? 'g.weekday,g.start_min,g.id' : agenda ? '"nextOn" NULLS LAST,g.start_min,g.name,g.id' : 'c.name,g.name,g.id';
  const filtered = scope + ` AND t.id=$4 AND strpos(lower(c.name||' '||g.name||' '||c.code),lower($5))>0`
    + ' AND ($6::uuid IS NULL OR o.id=$6)'
    + (schedule ? " AND coalesce(mine.status,'approved')='approved'" : '');
  const args = [...base(ctx), termId, q, offering];
  const { rows } = await ctx.db.query(preamble + 'SELECT ' + groupColumns + filtered +
    ' ORDER BY ' + order + ' LIMIT $7 OFFSET $8', [...args, limit, offset]);
  const countQuery = agenda ? preamble + `, matched AS (SELECT g.id,o.id AS offering ${filtered})
    SELECT count(DISTINCT m.id)::int AS total,count(DISTINCT m.offering)::int AS offerings,
      count(DISTINCT d.member_id)::int AS people FROM matched m
    LEFT JOIN enrollments e ON e.group_id=m.id AND e.started_at<=now() AND e.ended_at IS NULL
    LEFT JOIN directory d ON d.member_id=e.member_id AND d.role='student'`
    : 'SELECT count(*)::int AS total ' + filtered;
  const { rows: counts } = await ctx.db.query(countQuery, args);
  return { terms: all, termId, items: rows.map(versioned), ...counts[0], personal: ctx.personal };
}

export async function detail(ctx: AcademicContext, groupId: string) {
  requireCourseRole(ctx);
  const { rows } = await ctx.db.query(preamble + 'SELECT ' + groupColumns + scope + ' AND g.id=$4',
    [...base(ctx), groupId]);
  if (!rows[0]) throw new NotFoundException();
  return versioned(rows[0]);
}

export async function requireTeacher(ctx: AcademicContext, groupId: string) {
  if (ctx.role !== 'teacher') throw new ForbiddenException();
  const group = await detail(ctx, groupId);
  if (group.status !== 'approved') throw new ForbiddenException();
  return group;
}

const roster = `
  SELECT d.member_id AS "memberId", d.name, d.number, a.id AS "classId",a.name AS "className",a.major,a.college
    FROM enrollments e JOIN academic_directory() d ON e.member_id=d.member_id AND d.role='student'
    LEFT JOIN class_members cm ON cm.member_id=d.member_id AND cm.workspace_id=e.workspace_id
      AND cm.ended_at IS NULL AND cm.started_at<=now()
    LEFT JOIN admin_classes a ON a.id=cm.class_id
    WHERE e.workspace_id=$1 AND e.group_id=$2 AND e.ended_at IS NULL AND e.started_at<=now()`;

export async function members(ctx: AcademicContext, body: Input, single = false) {
  const groupId = identifier(body.groupId);
  const group = await requireTeacher(ctx, groupId);
  const args = [ctx.workspaceId, groupId];
  if (single) {
    const { rows } = await ctx.db.query(roster + ' AND e.member_id=$3', [...args, identifier(body.memberId)]);
    if (!rows[0]) throw new NotFoundException();
    return rows[0];
  }
  const { offset, limit, q } = page(body);
  const classId = body.classId ? identifier(body.classId) : null;
  const order = body.sort === 'name' ? 'name,number,"memberId"' : 'number,"memberId"';
  if (body.metrics === true) {
    // Only the current enrollment is eligible. A mark from a previous class,
    // a withdrawn student or an unissued grade must not enter the distribution.
    const band = body.band == null ? null : numberIn(body.band,0,4);
    const { rows } = await ctx.db.query(`
      WITH enrolled AS MATERIALIZED (${roster}), marks AS MATERIALIZED (
        SELECT s.*, e.started_at, (published.snapshot->'scores'->>'total')::float8 AS released
        FROM enrolled s JOIN enrollments e ON e.member_id=s."memberId" AND e.group_id=$2
          AND e.workspace_id=$1 AND e.ended_at IS NULL AND e.started_at<=now()
        LEFT JOIN LATERAL (
          SELECT snapshot FROM grade_records gr WHERE gr.workspace_id=$1 AND gr.group_id=$2
            AND gr.member_id=e.member_id AND gr.status IN ('published','corrected')
            AND gr.snapshot->>'enrollment'=e.id::text ORDER BY revision DESC LIMIT 1
        ) published ON true
      ), filtered AS MATERIALIZED (
        SELECT *, CASE WHEN released IS NOT NULL THEN width_bucket(released,ARRAY[60,70,80,90]::float8[]) END AS band
        FROM marks WHERE ($3::uuid IS NULL OR "classId"=$3) AND strpos(lower(name||' '||number),lower($4))>0
      ), selected AS MATERIALIZED (
        SELECT * FROM filtered WHERE ($7::int IS NULL OR band=$7) ORDER BY ${order}
      ), visible AS (SELECT * FROM selected ORDER BY ${order} LIMIT $5 OFFSET $6)
      SELECT (SELECT count(*)::int FROM selected) AS total,
        (SELECT round(avg(released)::numeric,1)::float8 FROM filtered) AS average,
        ARRAY(SELECT (SELECT count(*)::int FROM filtered WHERE band=i) FROM generate_series(0,4) i) AS bands,
        coalesce((SELECT json_agg(c) FROM (SELECT DISTINCT "classId" AS id,"className" AS name FROM enrolled
          WHERE "classId" IS NOT NULL ORDER BY name,id) c),'[]') AS classes,
        coalesce((SELECT json_agg(item) FROM (
          SELECT v."memberId",v.name,v.number,v."classId",v."className",v.major,v.college,v.released,
            counts.meetings, counts.attended, points.bonus
          FROM visible v CROSS JOIN LATERAL (
            SELECT count(*)::int AS meetings,count(*) FILTER(WHERE a.status='present')::int AS attended
            FROM lesson_groups lg JOIN lessons l ON lg.lesson_id=l.id
            JOIN lesson_members m ON m.lesson_id=l.id AND m.member_id=v."memberId"
            LEFT JOIN attendance a ON a.lesson_id=l.id AND a.member_id=m.member_id
            WHERE lg.workspace_id=$1 AND lg.group_id=$2 AND l.started_at>=v.started_at AND l.ended_at IS NOT NULL
          ) counts CROSS JOIN LATERAL (
            SELECT coalesce(sum(sc.delta),0)::int AS bonus FROM score_entries sc
            JOIN responses r ON r.id=sc.response_id JOIN lessons l ON l.id=sc.lesson_id
            JOIN lesson_groups lg ON lg.lesson_id=l.id AND lg.group_id=$2
            WHERE sc.workspace_id=$1 AND r.member_id=v."memberId" AND l.started_at>=v.started_at
          ) points ORDER BY ${order}
        ) item),'[]') AS items`, [...args,classId,q,limit,offset,band]);
    return {...rows[0],groupName:group.groupName};
  }
  const { rows } = await ctx.db.query(`
    WITH enrolled AS MATERIALIZED (${roster}), filtered AS (
      SELECT * FROM enrolled WHERE ($3::uuid IS NULL OR "classId"=$3) AND
        strpos(lower(name||' '||number),lower($4))>0
    )
    SELECT (SELECT count(*)::int FROM filtered) AS total,
      coalesce((SELECT json_agg(s) FROM (SELECT * FROM filtered ORDER BY ${order} LIMIT $5 OFFSET $6) s),'[]') AS items,
      coalesce((SELECT json_agg(c) FROM (
        SELECT DISTINCT "classId" AS id,"className" AS name FROM enrolled
        WHERE "classId" IS NOT NULL ORDER BY name,id
      ) c),'[]') AS classes`, [...args, classId, q, limit, offset]);
  return rows[0];
}

// P04 calls this inside the lesson-start transaction. The browser cannot supply
// a historical roster, overwrite a previous capture or use it to take attendance.
export async function captureRoster(ctx: AcademicContext, groupId: string, lessonId: string) {
  const group = await requireTeacher(ctx, groupId);
  const args = [ctx.workspaceId, groupId, identifier(lessonId)];
  await ctx.db.query(`INSERT INTO lesson_rosters(workspace_id,group_id,lesson_id,snapshot)
    SELECT $1,$2,$3,jsonb_build_object('group',$4::jsonb,'students',coalesce(jsonb_agg(r ORDER BY r.number),'[]'::jsonb))
    FROM (${roster}) r ON CONFLICT(workspace_id,lesson_id,group_id) DO NOTHING`, [...args, JSON.stringify(group)]);
  const { rows } = await ctx.db.query(`SELECT snapshot FROM lesson_rosters
    WHERE workspace_id=$1 AND group_id=$2 AND lesson_id=$3`, args);
  return rows[0].snapshot;
}

// Fixed allowlist for the first two read-only tools. Every call executes the same
// live permission checks as a manual request. No arbitrary action or URL is accepted.
export const courseTools = {
  list_my_courses: catalog,
  open_course: (ctx: AcademicContext, body: Input) => detail(ctx, identifier(body.groupId)),
};

export function useCourseTool(ctx: AcademicContext, body: Input) {
  if (body.name === 'list_my_courses') return courseTools.list_my_courses(ctx, body);
  if (body.name === 'open_course') return courseTools.open_course(ctx, body);
  throw new BadRequestException();
}
