import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input } from './academic-context';
import { conflict, flag, object, teacher, text } from './paper-bank';
import { groupChoices, optionalId } from './material-read';
import type { ReviewBatchDto, ReviewDetailDto, ReviewMarkDto, ReviewRowDto } from './grade-types';

// The author needs the same continuous teaching assignment as at publication.
// Current enrollment is checked for both roles; an old URL never grants access.
function reviewScope(ctx: Context, preview = false) {
  return `
    FROM assignment_recipients r JOIN assignment_targets t ON r.target_id=t.id
      JOIN assignments a ON t.assignment_id=a.id JOIN paper_versions v ON a.version_id=v.id
      JOIN teaching_groups g ON t.group_id=g.id JOIN course_offerings o ON g.offering_id=o.id
      JOIN courses c ON o.course_id=c.id JOIN enrollments e ON e.id=r.enrollment_id
      JOIN academic_directory() d ON d.member_id=r.member_id AND d.role='student'
      LEFT JOIN LATERAL (SELECT id,attempt,late,created_at${preview ? ',answers' : ''} FROM submission_attempts
        WHERE workspace_id=r.workspace_id AND recipient_id=r.id ORDER BY attempt DESC LIMIT 1) s ON true
      LEFT JOIN LATERAL (SELECT revision,state,score${preview ? ',feedback,marks' : ''} FROM reviews
        WHERE workspace_id=r.workspace_id AND submission_id=s.id ORDER BY revision DESC LIMIT 1) h ON true
    WHERE r.workspace_id=$1 AND e.ended_at IS NULL AND e.started_at<=now()
      AND ($3::uuid IS NULL OR g.id=$3) AND ($4::uuid IS NULL OR a.id=$4) AND ($5::uuid IS NULL OR r.id=$5)
      AND ${ctx.role === 'teacher' ? `a.teacher_id=$2 AND EXISTS (
        SELECT FROM teaching_assignments ta WHERE ta.group_id=g.id AND ta.member_id=$2 AND ta.status='approved'
        AND ta.can_publish AND ta.ended_at IS NULL AND ta.started_at<=a.created_at)` : 'r.member_id=$2'}`;
}

type Progress = {
  groupId:string; assignmentId:string; title:string; assigned:number; submitted:number; pending:number; returned:number;
};

// All summaries use the roster's grants and latest attempt, without student details.
export async function reviewProgress(ctx: Context, input: Input) {
  teacher(ctx);
  const groupId = input.groupId == null ? null : identifier(input.groupId);
  const params = [ctx.workspaceId,ctx.memberId,null,null,null];
  const progressColumns = `
      g.id AS "groupId", a.id AS "assignmentId", v.title,
      count(*)::int AS assigned,
      count(*) FILTER (WHERE s.id IS NOT NULL AND h.state IS DISTINCT FROM 'returned')::int AS submitted,
      count(*) FILTER (WHERE s.id IS NOT NULL AND coalesce(h.state,'none') IN ('none','ai','objective','draft'))::int AS pending,
      count(*) FILTER (WHERE h.state='returned')::int AS returned`;
  const grouped = `${reviewScope(ctx)} GROUP BY g.id,a.id,a.created_at,v.title`;
  if (input.dashboard !== undefined && flag(input.dashboard)) {
    if (groupId || input.byGroup===true) throw new BadRequestException();
    // A shared assignment has one target per class. Window before LIMIT so
    // a sixth pending task is still counted in the sidebar and section total.
    const {rows}=await ctx.db.query<Progress & {name:string;course:string;dueAt:Date;total:number}>(`
      WITH tasks AS (
        SELECT a.created_at,g.name,c.name AS course,t.due_at AS "dueAt", ${progressColumns}
        ${grouped},g.name,c.name,t.due_at
      )
      SELECT "assignmentId","groupId",name,course,title,"dueAt",assigned,submitted,pending,returned,
        (sum(pending) OVER ())::int AS total FROM tasks
      ORDER BY (pending>0) DESC,created_at DESC,"assignmentId","groupId" LIMIT 5`,params);
    const dashboard=rows.map(({total,dueAt,...task})=>({...task,dueAt:dueAt.toISOString()}));
    const dashboardCanReview=dashboard.length>0 || (await groupChoices(ctx)).some(group=>group.canPublish);
    return {pending:rows[0]?.total ?? 0,dashboard,dashboardCanReview};
  }
  const {rows}=await ctx.db.query<Progress>(`SELECT ${progressColumns} ${grouped} ORDER BY a.created_at DESC,a.id,g.id`,params);
  const summary={pending:rows.reduce((n,r)=>n+r.pending,0)};
  if (input.byGroup===true) {
    const counts = new Map<string,number>();
    for (const row of rows) counts.set(row.groupId,(counts.get(row.groupId)??0)+row.pending);
    return {...summary,classes:Array.from(counts,([groupId,pending])=>({groupId,pending}))};
  }
  if (!groupId) return summary;
  const selected=rows.filter(r=>r.groupId===groupId);
  return {...summary,groupPending:selected.reduce((n,r)=>n+r.pending,0),
    groupSubmitted:selected.reduce((n,r)=>n+r.submitted,0),groupAssigned:selected.reduce((n,r)=>n+r.assigned,0),
    groupAssignments:selected.length,recent:selected.slice(0,3).map(({groupId,...item})=>item)};
}

async function rows(ctx: Context, query: Input, id: string | null = null) {
  if (ctx.role !== 'teacher' && ctx.role !== 'student') throw new ForbiddenException();
  // Only the teacher's scoped assignment screen needs a preview. The general
  // roster, attachment check and student detail never carry private draft text.
  const assignmentId = optionalId(query.assignmentId);
  const preview = ctx.role === 'teacher' && !!assignmentId && !id;
  const { rows } = await ctx.db.query(`
    SELECT r.id AS "recipientId",a.id AS "assignmentId",t.group_id AS "groupId",g.name,c.name AS course,
      v.source,v.paper_type AS "paperType",v.minutes,v.extension,
      ${preview ? `left(coalesce(nullif(h.feedback,''),
        (SELECT mark->>'comment' FROM jsonb_array_elements(h.marks) WITH ORDINALITY entries(mark,n)
          WHERE nullif(mark->>'comment','') IS NOT NULL ORDER BY n LIMIT 1),''),300) AS feedback,
        (SELECT item->'fileIds'->>0 FROM jsonb_array_elements(s.answers) WITH ORDINALITY answers(item,n)
          WHERE item->'fileIds'->>0 IS NOT NULL AND coalesce(item->>'extension','false')='false'
          ORDER BY n LIMIT 1) AS "previewFileId",` : ''}
      v.title, d.name AS student,d.number,s.created_at AS "submittedAt",s.id AS "submissionId",
      coalesce(s.attempt,0) AS attempt,coalesce(s.late,false) AS late,coalesce(h.state,'none') AS state,
      coalesce(h.revision,0) AS revision,h.score::float8 AS score,t.due_at AS "dueAt", v.id AS version,
      (SELECT sum((q.content->>'points')::int)::int FROM question_versions q WHERE q.version_id=v.id) AS total
    ${reviewScope(ctx, preview)}
    ORDER BY a.created_at DESC,g.name,d.number,r.id`, [ctx.workspaceId,ctx.memberId,
      optionalId(query.groupId),assignmentId,id]);
  return rows as (ReviewRowDto & {version:string})[];
}

export async function roster(ctx: Context, input: Input) {
  teacher(ctx);
  const items = (await rows(ctx, input)).map(({version, ...item}) => item);
  return {items,groups:(await groupChoices(ctx)).filter(g=>g.canPublish),serverTime:new Date().toISOString()};
}

const published = (state:string) => state === 'published' || state === 'corrected';

export async function detail(ctx: Context, id: string): Promise<ReviewDetailDto> {
  const info = (await rows(ctx, {}, id))[0];
  if (!info?.submissionId) throw new NotFoundException();
  const {version, ...row} = info;
  const isTeacher = ctx.role === 'teacher';
  const attempts = (await ctx.db.query(`SELECT id AS "submissionId",attempt,late,created_at AS "submittedAt",answers
    FROM submission_attempts WHERE recipient_id=$1 ORDER BY attempt`, [id])).rows;
  const records = (await ctx.db.query(`SELECT h.submission_id,h.state,h.revision,h.score::float8 AS score,h.marks,
    h.feedback,h.reason,h.reveal_answers AS "revealAnswers",h.return_until AS "returnUntil",h.created_at AS "createdAt",
    coalesce(d.name,'原任课教师') AS reviewer
    FROM reviews h LEFT JOIN academic_directory() d ON d.member_id=h.reviewer_id AND d.role='teacher'
    WHERE h.recipient_id=$1 AND ($2 OR h.state IN ('returned','published','corrected')) ORDER BY h.revision`,
    [id,isTeacher])).rows;
  for (const attempt of attempts) {
    attempt.history = records.filter(r=>r.submission_id===attempt.submissionId).map(({submission_id,...record})=>{
      if (!isTeacher && record.state==='returned') {
        record.score=null;
        record.marks=record.marks.map((m:ReviewMarkDto)=>({...m,points:null}));
      }
      return record;
    });
  }
  if (!isTeacher && !published(row.state)) {
    row.score=null;
    row.revision=0;
    if (row.state!=='returned') row.state='none';
  }
  const reveal = isTeacher || (published(row.state) && records.at(-1)?.revealAnswers);
  const questions = (await ctx.db.query(`SELECT content FROM question_versions WHERE version_id=$1 ORDER BY position`,
    [version])).rows.map(({content:q})=>({
      id:q.id,kind:q.kind,prompt:q.prompt,options:q.options,parts:q.parts,points:q.points,extension:q.extension,
      ...(q.diagram && {diagram:q.diagram}),knowledge:q.knowledge??'',...(reveal && {answer:q.answer}),...(isTeacher && {rubric:q.rubric}),
    }));
  return {row,questions,attempts,serverTime:new Date().toISOString()};
}

export async function attachment(ctx:Context,input:Input) {
  const id=identifier(input.recipientId);
  const submission=identifier(input.submissionId);
  const fileId=identifier(input.fileId);
  if (!(await rows(ctx,{},id)).length) throw new NotFoundException();
  // Draft-only and other attempts' attachments are never teacher downloads.
  const file=(await ctx.db.query(`SELECT f.content,f.format FROM submission_attempts s
    JOIN answer_files af ON af.recipient_id=s.recipient_id AND NOT af.extension
    JOIN files f ON f.id=af.file_id
    WHERE s.id=$1 AND s.recipient_id=$2 AND af.file_id=$3::uuid AND EXISTS (
      SELECT FROM jsonb_array_elements(s.answers) x WHERE x->'fileIds' ? ($3::uuid)::text
      AND (x->>'questionId')::uuid=af.question_id AND (x->>'part')::int=af.part)`,[submission,id,fileId])).rows[0];
  if (!file) throw new NotFoundException();
  return file;
}

function checkedMarks(value:unknown, qs:ReviewDetailDto['questions'], partial:boolean) {
  if (!Array.isArray(value) || value.length>qs.length) throw new BadRequestException();
  const seen=new Set<string>();
  const marks=value.map(raw=>{
    const m=object(raw);
    const questionId=identifier(m.questionId);
    const q=qs.find(q=>q.id===questionId);
    if (!q || seen.has(questionId)) throw new BadRequestException();
    seen.add(questionId);
    const points=m.points;
    if (!(partial && points===null) && (typeof points!=='number' || points<0 || points>q.points ||
      !Number.isFinite(points) || Math.round(points*100)/100!==points)) throw new BadRequestException();
    return {questionId,points:points as number|null,comment:text(m.comment??'',1000)};
  });
  const complete = marks.length===qs.length && marks.every(m=>m.points!==null);
  if (!complete && !partial) throw new BadRequestException();
  return {marks,score:complete ? marks.reduce((sum,m)=>sum+Math.round(m.points!*100),0)/100 : null};
}

function initialMarks({questions,attempts}: ReviewDetailDto) {
  const entries=attempts[0].answers;
  if (attempts.length!==1 || questions.some(q=>q.kind==='text') || entries.some(e=>e.fileIds.length))
    conflict('仅首次提交且不含简答或图片的客观题可自动核对。');
  return questions.map(q=>{
    const body=entries.find(d=>d.questionId===q.id)?.body.trim();
    return {questionId:q.id,points:body===q.answer ? q.points : 0,comment:''};
  });
}

async function append(ctx:Context,row:ReviewRowDto,state:string,marks:ReviewMarkDto[],score:number|null,
    feedback='',reason='',until:string|null=null,reveal=false) {
  await ctx.db.query(`INSERT INTO reviews(workspace_id,recipient_id,submission_id,reviewer_id,revision,
    state,score,marks,feedback,reason,return_until,reveal_answers)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)`,
    [ctx.workspaceId,row.recipientId,row.submissionId,ctx.memberId,row.revision+1,state,score,
      JSON.stringify(marks),feedback,reason,until,reveal]);
  if (state==='returned' || published(state)) {
    await ctx.db.query('UPDATE assignment_recipients SET status=$2 WHERE id=$1',
      [row.recipientId,state==='returned'?'open':'graded']);
  }
}

async function correctionDeadline(ctx:Context,raw:unknown,previous?:string) {
  const value=text(raw,40,true);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value)
    || !Number.isFinite(Date.parse(value)) || +value.slice(11,13)>23 || new Date(value.slice(0,10)).toISOString().slice(0,10)!==value.slice(0,10))
    throw new BadRequestException();
  const until=new Date(value).toISOString();
  const {rows:[clock]}=await ctx.db.query('SELECT clock_timestamp() AS now');
  if (previous && +new Date(previous)>+clock.now) conflict('订正时间尚未截止，无需延期。');
  if (Date.parse(until)<=+clock.now) throw new BadRequestException();
  return until;
}

export async function review(ctx:Context,input:Input,precheck=false) {
  teacher(ctx);
  const id=identifier(input.recipientId);
  const doc=await detail(ctx,id);
  const {row}=doc;
  if (identifier(input.submissionId)!==row.submissionId || input.revision!==row.revision)
    conflict('答卷或批阅已更新，请刷新后核对。');
  const state=precheck?'objective':input.state;
  const last=doc.attempts.at(-1)!.history.at(-1);
  if (state==='published') {
    if (row.state!=='confirmed' || !last) conflict('请先确认评分。');
    await append(ctx,row,state,last.marks,last.score,last.feedback,'',null,flag(input.revealAnswers??false));
  } else if (row.state==='returned' && state==='returned' && last?.returnUntil) {
    // Extend the same attempt by appending a revision. Only the reason and
    // deadline may change, never the prior assessment or the student's work.
    if (input.marks!==undefined || input.feedback!==undefined || input.revealAnswers!==undefined)
      throw new BadRequestException();
    const reason=text(input.reason,500,true).trim();
    const until=await correctionDeadline(ctx,input.returnUntil,last.returnUntil);
    await append(ctx,row,state,last.marks,last.score,last.feedback,reason,until);
  } else {
    if (state!=='draft' && state!=='confirmed' && state!=='returned' && state!=='corrected' && !precheck)
      throw new BadRequestException();
    if (row.state==='returned' || row.state==='confirmed' || (published(row.state)!==(state==='corrected')) ||
        precheck && row.state!=='none') conflict('当前状态不可执行此操作。');
    const {marks,score}=checkedMarks(precheck?initialMarks(doc):input.marks,doc.questions,
      state==='returned' || state==='draft');
    const reason = state==='returned'||state==='corrected'?text(input.reason,500,true).trim():'';
    const until=state==='returned'?await correctionDeadline(ctx,input.returnUntil):null;
    const reveal = state==='corrected' && (!!last?.revealAnswers || flag(input.revealAnswers??false));
    await append(ctx,row,state as string,marks,score,text(input.feedback??'',2000),reason,until,reveal);
  }
  return detail(ctx,id);
}

export async function batch(ctx:Context,input:Input,replay?:ReviewBatchDto) {
  teacher(ctx);
  const source=input.source??'ai';
  if ((source!=='ai' && source!=='objective') || !Array.isArray(input.items) ||
      !input.items.length || input.items.length>500) throw new BadRequestException();
  const current=new Map((await rows(ctx,{})).map(row=>[row.recipientId,row]));
  const result:ReviewBatchDto={accepted:[],skipped:[]};
  const seen=new Set<string>();
  const candidates:ReviewRowDto[]=[];
  for (const raw of input.items) {
    const item=object(raw);
    const id=identifier(item.recipientId);
    const row=current.get(id);
    const reason=!row?'无权限或已退课':seen.has(id)?'重复选择':!row.submissionId?'未提交':
      row.submissionId!==item.submissionId?'答卷已变化':row.state==='returned'?'已退回':
      row.attempt!==1?'订正重交需单独复核':row.state==='draft'?'存在批阅草稿':row.state==='confirmed'||published(row.state)?'已复核':
      row.revision!==item.revision?'批阅版本已变化':row.state!==source?'不符合所选初审来源':'';
    seen.add(id);
    if (reason) result.skipped.push({recipientId:id,reason});
    else candidates.push(row!);
  }
  if (replay) {
    if (replay.accepted.some(id=>!current.has(id)) || replay.skipped.some(s=>s.reason!=='无权限或已退课' && !current.has(s.recipientId))) throw new ForbiddenException();
    return replay;
  }
  if (candidates.length) {
    const inserted=await ctx.db.query(`INSERT INTO reviews(workspace_id,recipient_id,submission_id,reviewer_id,
      revision,state,score,marks,feedback)
      SELECT workspace_id,recipient_id,submission_id,$2,revision+1,'confirmed',score,marks,feedback
      FROM reviews WHERE workspace_id=$1 AND submission_id=ANY($3::uuid[]) AND state=$4
        AND (submission_id,revision) IN (SELECT submission_id,max(revision) FROM reviews
          WHERE workspace_id=$1 AND submission_id=ANY($3::uuid[]) GROUP BY submission_id)
      RETURNING recipient_id`,[ctx.workspaceId,ctx.memberId,candidates.map(r=>r.submissionId),source]);
    if (inserted.rowCount!==candidates.length) conflict('批阅版本已变化，请刷新后重试。');
    result.accepted=candidates.map(r=>r.recipientId);
  }
  return result;
}
