import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, identifier, Input, numberIn, page, label } from './academic-context';

const groups = `WITH my_groups AS (
  SELECT g.id,g.name,c.name AS course,coalesce(a.can_publish,false) AS "canPublish",e.started_at
    FROM teaching_groups g JOIN course_offerings o ON o.id=g.offering_id JOIN courses c ON c.id=o.course_id
    LEFT JOIN teaching_assignments a ON $3='teacher' AND a.group_id=g.id AND a.member_id=$2
      AND a.status='approved' AND a.started_at<=now() AND a.ended_at IS NULL
    LEFT JOIN enrollments e ON $3='student' AND e.group_id=g.id AND e.member_id=$2
      AND e.started_at<=now() AND e.ended_at IS NULL
    WHERE g.workspace_id=$1 AND (a.id IS NOT NULL OR e.id IS NOT NULL)
)`;
export const base = (ctx: AcademicContext) => [ctx.workspaceId, ctx.memberId, ctx.role];
export const optionalId = (value:unknown) => value == null || value === '' ? null : identifier(value);

// Keep the grant path explicit. A personal document shared to two groups may
// allow downloading in one group only. Never combine flags across grants.
export const visible = groups + `, visible AS (
  SELECT m.id,m.title,m.category,m.folder,m.library,m.revision,m.updated_at AS "updatedAt",
    m.lesson_id AS "lessonId", l.started_at AS "lessonAt",g.group_id AS "groupId",
    f.filename,f.format,f.byte_size AS "byteSize",f.sha256,
    coalesce(b.saved,false) AS saved, g.download, g.retrieve, g.quiz AND $3='teacher' AS quiz,
    CASE m.library WHEN 'personal' THEN g.group_id IS NULL
      WHEN 'school' THEN $3='admin' ELSE mg."canPublish" END AS manage,
    v.body,v.summary,v.file_id
  FROM materials m
  JOIN resource_versions v ON v.material_id=m.id AND v.revision=m.revision
  JOIN files f ON f.id=v.file_id
  JOIN resource_grants g ON g.material_id=m.id AND g.active
  LEFT JOIN my_groups mg ON mg.id=g.group_id
  LEFT JOIN material_bookmarks b ON b.material_id=m.id AND b.member_id=$2
  LEFT JOIN lessons l ON l.id=m.lesson_id
  WHERE m.workspace_id=$1 AND NOT m.withdrawn AND (
    (g.group_id IS NULL AND (m.library='school' OR
      (m.library='personal' AND m.owner_id=$2 AND $3='teacher'))) OR
    (mg.id IS NOT NULL AND (m.library='course' OR (m.library='personal' AND EXISTS (
      SELECT FROM teaching_assignments a WHERE a.group_id=mg.id AND a.member_id=m.owner_id
        AND a.status='approved' AND a.can_publish AND a.ended_at IS NULL AND a.started_at<=g.updated_at
    ))) AND (m.lesson_id IS NULL OR $3='teacher' OR
      (mg.started_at<=l.started_at AND EXISTS (SELECT FROM lesson_members lm
        WHERE lm.lesson_id=l.id AND lm.member_id=$2))))
  )
)`;
const fields = `id,title,folder,category,library,revision,"updatedAt","groupId","lessonId","lessonAt",
  filename,format,"byteSize",sha256,saved,download,retrieve,quiz,manage`;

export async function groupChoices(ctx: AcademicContext) {
  return (await ctx.db.query(groups + ' SELECT id,name,course,"canPublish" FROM my_groups ORDER BY course,name,id',
    base(ctx))).rows;
}
export async function publisher(ctx: AcademicContext, groupId: string) {
  const row = (await ctx.db.query(groups + ' SELECT * FROM my_groups WHERE id=$4', [...base(ctx), groupId])).rows[0];
  if (!row?.canPublish) throw new ForbiddenException();
}

// The teacher's home shortcut opens the personal library. Count only its
// owner grants, even when a document has also been shared to several groups.
const personalLibrary = "library='personal' AND \"groupId\" IS NULL";
export async function personalMaterialCount(ctx: AcademicContext): Promise<number> {
  if (ctx.role !== 'teacher') throw new ForbiddenException();
  const { rows } = await ctx.db.query(visible + `
    SELECT count(*)::int AS total FROM visible WHERE ${personalLibrary}`, base(ctx));
  return rows[0].total;
}

// Optional mobile metadata. Reuse the authorized scope before applying pagination.
// Only the current revision counts. A shared personal file has no group-specific
// view log, so never infer a class readership for that kind of file.
const categorySets = {
  slides: ['课堂课件','平时补充','拓展阅读'],
  practice: ['习题试卷','参考答案','实验指导'],
};
const shelfCounts = `
  (SELECT json_object_agg(category,n) FROM (
    SELECT category,count(*)::int AS n FROM library_rows GROUP BY category
  ) counts) AS "categoryCounts",`;
const studentReads = `, opened AS (
  SELECT material_id,revision,max(created_at) AS at FROM material_access
  WHERE workspace_id=$1 AND member_id=$2 AND action='detail' GROUP BY material_id,revision
), reading AS (
  SELECT r.*,o.at FROM library_rows r LEFT JOIN opened o ON o.material_id=r.id AND o.revision=r.revision
)`;
const readingSummary = `
  (SELECT count(at)::int FROM reading) AS "readTotal",
  ARRAY(SELECT row_to_json(t) FROM (SELECT ${fields},at IS NOT NULL AS opened FROM reading
    ORDER BY at DESC NULLS LAST,"updatedAt" DESC,id LIMIT 2) t) AS recent,`;
const personalShares = `, (SELECT count(*)::int FROM resource_grants g
  WHERE g.material_id=p.id AND g.active AND g.group_id IS NOT NULL) AS "sharedCount"`;
const courseViewers = ` LEFT JOIN LATERAL (
  SELECT count(*)::int AS "audienceCount", count(*) FILTER (WHERE EXISTS (
    SELECT FROM material_access a WHERE a.workspace_id=$1 AND a.material_id=p.id AND a.member_id=e.member_id
      AND a.revision=p.revision AND a.action='detail' AND a.created_at>=e.started_at
  ))::int AS "viewerCount"
  FROM enrollments e WHERE e.group_id=$4 AND e.started_at<=now() AND e.ended_at IS NULL
    AND (p."lessonId" IS NULL OR (e.started_at<=p."lessonAt" AND EXISTS (
      SELECT FROM lesson_members lm WHERE lm.lesson_id=p."lessonId" AND lm.member_id=e.member_id)))
) audience ON p.library='course'`;

export async function listMaterials(ctx: AcademicContext, input: Input) {
  const { offset, limit, q } = page(input);
  if (limit > 50) throw new BadRequestException();
  const library = input.library;
  const group = optionalId(input.groupId);
  const lesson = optionalId(input.lessonId);
  const choices = await groupChoices(ctx);
  const target = choices.find(g => g.id === group);
  if (group && !target) throw new NotFoundException();
  if (library === 'personal' && ctx.role !== 'teacher') throw new ForbiddenException();
  const filters: Record<string,string> = {
    school: "library='school' AND \"groupId\" IS NULL",
    personal: personalLibrary,
    course: '"groupId"=$4',
    tool: 'retrieve AND body<>\'\' AND ($4::uuid IS NULL OR "groupId"=$4)',
  };
  if (typeof library !== 'string' || !Object.hasOwn(filters,library) || (library === 'course' && !group)
      || (group && ['personal','school'].includes(library))) throw new BadRequestException();
  const filter = (k:string, max:number) => input[k] == null || input[k] === '' ? '' : label(input[k],max);
  const set = input.categorySet;
  if (set != null && set !== 'slides' && set !== 'practice') throw new BadRequestException();
  const shelf = input.shelf === true && library !== 'tool';
  const student = shelf && ctx.role === 'student';
  const teacher = shelf && ctx.role === 'teacher';
  const audience = teacher && library === 'course';
  const args = [...base(ctx),group,lesson,filter('folder',60),filter('category',40),filter('format',12),
    input.savedOnly === true,q,limit,offset,set ? categorySets[set] : null];
  const order = input.orderBy === 'lesson' ? '"lessonAt" DESC NULLS LAST,' :
    input.orderBy === 'category' ? 'category,' : '';
  const result = await ctx.db.query(visible + `, library_rows AS MATERIALIZED (
    SELECT * FROM visible WHERE (${filters[library]}) AND ($4::uuid IS NULL OR "groupId"=$4)
  )${student ? studentReads : ''}, filtered AS (
    SELECT ${fields}${student ? ',at IS NOT NULL AS opened' : ''} FROM ${student ? 'reading' : 'library_rows'}
    WHERE ($5::uuid IS NULL OR "lessonId"=$5) AND ($6='' OR folder=$6)
      AND ($7='' OR category=$7) AND ($8='' OR format=$8)
      AND ($13::text[] IS NULL OR category=ANY($13))
      AND (NOT $9::boolean OR saved)
      AND ($10='' OR strpos(lower(concat_ws(' ',title,filename,folder,category,body)),lower($10::text))>0)
  ), paged AS (
    SELECT * FROM filtered ORDER BY ${order}"updatedAt" DESC,id,"groupId" LIMIT $11 OFFSET $12
  ) SELECT
    ${shelf ? shelfCounts : ''}${student ? readingSummary : ''}
    ARRAY(SELECT DISTINCT folder FROM library_rows WHERE folder<>'' ORDER BY folder) AS folders,
    ARRAY(SELECT DISTINCT category FROM library_rows WHERE category<>'' ORDER BY category) AS categories,
    ARRAY(SELECT DISTINCT format FROM library_rows ORDER BY format) AS formats,
    (SELECT count(*)::int FROM filtered) AS total,
    ARRAY(SELECT row_to_json(f) FROM (
      SELECT p.*${teacher && library==='personal' ? personalShares : ''}${audience ? ',audience.*' : ''}
      FROM paged p${audience ? courseViewers : ''} ORDER BY ${order}"updatedAt" DESC,id,"groupId"
    ) f) AS items`,args);
  if (shelf) result.rows[0].categoryCounts ??= {};
  if (audience) for (const row of result.rows[0].items) {
    if (row.library !== 'course') { delete row.viewerCount; delete row.audienceCount; }
  }
  const lessons = group ? (await ctx.db.query(groups + `
    SELECT l.id,l.started_at AS "startedAt" FROM lesson_groups lg JOIN lessons l ON lg.lesson_id=l.id
      JOIN my_groups mg ON mg.id=lg.group_id
      WHERE lg.group_id=$4 AND ($3='teacher' OR (mg.started_at<=l.started_at AND EXISTS (
        SELECT FROM lesson_members lm WHERE lm.lesson_id=l.id AND lm.member_id=$2)))
      ORDER BY l.started_at DESC,l.id`,[...base(ctx),group])).rows : [];
  const canUpload = library === 'personal' || (library === 'school' && ctx.role === 'admin' && !ctx.personal)
    || (library === 'course' && !!target?.canPublish);
  return { ...result.rows[0], lessons, groups: choices, canUpload };
}

export async function materialDetail(ctx: AcademicContext, id: string, group: string|null) {
  const row = (await ctx.db.query(visible + `
    SELECT ${fields},body,summary FROM visible WHERE id=$4 AND "groupId" IS NOT DISTINCT FROM $5::uuid`,
    [...base(ctx),id,group])).rows[0];
  if (!row) throw new NotFoundException();
  const versions = row.manage ? (await ctx.db.query(`
    SELECT v.revision,v.created_at AS "createdAt",f.filename FROM resource_versions v
    JOIN files f ON f.id=v.file_id WHERE v.material_id=$1 ORDER BY v.revision DESC`,[id])).rows : [];
  const grants = row.manage ? (await ctx.db.query(`
    SELECT group_id AS "groupId",active,download,retrieve,quiz FROM resource_grants
    WHERE material_id=$1 ORDER BY group_id NULLS FIRST`,[id])).rows : [];
  return { ...row, versions, grants };
}

export async function recordUse(ctx: AcademicContext, action: string, rows: {id:string;revision:number}[]) {
  if (!rows.length) return;
  await ctx.db.query(`INSERT INTO material_access(workspace_id,member_id,action,material_id,revision)
    SELECT $1,$2,$3,x.id,x.revision FROM unnest($4::uuid[],$5::integer[]) AS x(id,revision)`,
    [ctx.workspaceId,ctx.memberId,action,rows.map(r=>r.id),rows.map(r=>r.revision)]);
}

export async function download(ctx: AcademicContext, input: Input) {
  const id = identifier(input.id);
  const row = await materialDetail(ctx,id,optionalId(input.groupId));
  if (!row.download) throw new ForbiddenException();
  if (numberIn(input.revision,1,2147483647) !== row.revision) throw new ConflictException();
  const file = (await ctx.db.query(`SELECT f.content FROM resource_versions v JOIN files f ON f.id=v.file_id
    WHERE v.material_id=$1 AND v.revision=$2`,[id,row.revision])).rows[0];
  await recordUse(ctx,'download',[row]);
  return {filename:row.filename, content:file.content as Buffer};
}

export async function retrieve(ctx: AcademicContext, input: Input) {
  const q = label(input.q);
  const { rows } = await ctx.db.query(visible + `, hits AS (
    SELECT DISTINCT ON (id) id,title,revision,"groupId",body,strpos(lower(body),lower($4::text)) AS pos
    FROM visible WHERE retrieve AND ($5::uuid IS NULL OR "groupId"=$5)
      AND strpos(lower(body),lower($4::text))>0
    ORDER BY id,"groupId" NULLS FIRST
  ) SELECT id,title,revision,"groupId",substring(body FROM greatest(pos-60,1) FOR 220) AS excerpt
    FROM hits ORDER BY pos,id LIMIT 20`,[...base(ctx),q,optionalId(input.groupId)]);
  await recordUse(ctx,'retrieve',rows);
  return { items:rows };
}

export async function quiz(ctx: AcademicContext, input: Input) {
  if (ctx.role !== 'teacher') throw new ForbiddenException();
  if (!Array.isArray(input.items) || !input.items.length || input.items.length>100) throw new BadRequestException();
  const ids = input.items.map(x=>identifier(x?.id));
  if (new Set(ids).size !== ids.length) throw new BadRequestException();
  const { rows } = await ctx.db.query(visible + `
    SELECT v.* FROM unnest($4::uuid[],$5::uuid[],$6::integer[]) WITH ORDINALITY AS sel(mid,gid,rev,n)
    JOIN (SELECT ${fields} FROM visible WHERE quiz) v ON v.id=sel.mid AND v.revision=sel.rev
      AND v."groupId" IS NOT DISTINCT FROM sel.gid ORDER BY sel.n`,
    [...base(ctx),ids,input.items.map(x=>optionalId(x.groupId)),input.items.map(x=>numberIn(x.revision,1,2147483647))]);
  if (rows.length !== ids.length) throw new ForbiddenException();
  await recordUse(ctx,'quiz',rows);
  return { items:rows };
}
