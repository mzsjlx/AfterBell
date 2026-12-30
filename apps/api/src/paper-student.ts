import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext as Context, identifier, Input, numberIn } from './academic-context';
import { AuthError } from './auth-store';
import { extensionQuestions } from './extension-prompts';
import { base, optionalId, visible } from './material-read';
import { workspaceQuota, Upload } from './material-upload';
import { conflict, flag, object, text } from './paper-bank';
import type { AnswerDraftDto, PaperQuestionDto, StudentPaperDto } from './paper-types';

const original = `LEAST(t.due_at, CASE WHEN v.minutes>0 AND r.started_at IS NOT NULL
  THEN r.started_at+v.minutes*interval '1 minute' ELSE t.due_at END)`;
const deadline=`coalesce(correction.return_until,r.extra_until,${original})`;
export const taskColumns=`r.id AS "recipientId",a.id AS "assignmentId",g.id AS "groupId",g.name,c.name AS course,
  coalesce(last_submission.attempt,0) AS attempt,correction.return_until IS NOT NULL AS returned,
  correction.return_until AS "correctionUntil",v.title,v.source,v.paper_type AS "paperType",v.lesson_id AS "lessonId",v.minutes,v.extension,r.status,r.exception,t.due_at AS "dueAt",
  (SELECT count(*)::int FROM question_versions q WHERE q.version_id=v.id) AS count,
  r.started_at AS "startedAt",r.extra_until AS "extraUntil",${deadline} AS deadline,
  statement_timestamp()>=${deadline} AS expired`;
export const taskJoin=`FROM assignment_recipients r JOIN assignment_targets t ON t.id=r.target_id
  JOIN assignments a ON t.assignment_id=a.id JOIN paper_versions v ON v.id=a.version_id
  JOIN teaching_groups g ON t.group_id=g.id JOIN course_offerings o ON o.id=g.offering_id
  JOIN courses c ON c.id=o.course_id
  LEFT JOIN LATERAL (SELECT s.id,s.attempt,s.created_at FROM submission_attempts s WHERE s.recipient_id=r.id
    AND s.workspace_id=r.workspace_id ORDER BY s.attempt DESC LIMIT 1) last_submission ON true
  LEFT JOIN LATERAL (SELECT rev.return_until FROM reviews rev WHERE rev.workspace_id=r.workspace_id
    AND rev.submission_id=last_submission.id ORDER BY rev.revision DESC LIMIT 1) correction ON r.status='open'`;
const mine=`JOIN enrollments e ON e.id=r.enrollment_id AND e.member_id=r.member_id AND e.group_id=t.group_id
  WHERE r.workspace_id=$1 AND r.member_id=$2 AND e.started_at<=now() AND e.ended_at IS NULL`;

export function student(ctx:Context) {
  if(ctx.role!=='student') throw new ForbiddenException();
}

export async function tasks(ctx:Context,input:Input) {
  student(ctx);
  // Recheck the student's current grant in the same statement as the recipient.
  // The stored source may be a teacher's private copy. Its original grant (and
  // any other sources used to compose the paper) must never reach the student.
  const linked=input.materialId!==undefined || input.materialRevision!==undefined;
  const materialId=linked ? identifier(input.materialId) : undefined;
  const scope=[optionalId(input.groupId),optionalId(input.lessonId)];
  const args=linked
    ? [...base(ctx),...scope,materialId,numberIn(input.materialRevision,1,2147483647)]
    : [...base(ctx),...scope];
  const byMaterial=linked ? `
    AND EXISTS (SELECT FROM visible m WHERE m.id=$6::uuid AND m.revision=$7::int
      AND (m.library='school' OR m."groupId"=$4))
    AND v.materials @> jsonb_build_array(jsonb_build_object('id',$6::uuid,'revision',$7::int))` : '';
  // A returned attempt is open again. Only expose the latest released mark
  // for this recipient, never internal drafts, confirmations or prior attempts.
  // Only show the name of a source visible to this recipient, in this group,
  // at the revision referenced by the frozen paper. Never disclose a private copy.
  const {rows}=await ctx.db.query(`${visible} SELECT ${taskColumns},
    CASE WHEN v.source='materials' THEN (
      SELECT m.title FROM jsonb_array_elements(v.materials) WITH ORDINALITY AS ref(item,ord)
      JOIN visible m ON m.id=(item->>'id')::uuid AND m.revision=(item->>'revision')::int
      WHERE (m.library='school' OR m."groupId"=g.id)
      ${linked ? 'AND m.id=$6::uuid' : ''}
      ORDER BY ord LIMIT 1
    ) END AS "sourceTitle",
    CASE WHEN r.status<>'open' THEN last_submission.created_at END AS "submittedAt",
    CASE WHEN r.status='graded' THEN (
      SELECT CASE WHEN rev.state IN ('published','corrected') THEN rev.score::float8 END
      FROM reviews rev WHERE rev.workspace_id=r.workspace_id AND rev.recipient_id=r.id
        AND rev.submission_id=last_submission.id ORDER BY rev.revision DESC LIMIT 1
    ) END AS "publishedScore",
    CASE WHEN r.status='graded' THEN (
      SELECT sum((q.content->>'points')::int)::int FROM question_versions q WHERE q.version_id=v.id
    ) END AS "possibleScore"
    ${taskJoin} ${mine}
    AND ($4::uuid IS NULL OR g.id=$4) AND ($5::uuid IS NULL OR v.lesson_id=$5)
    ${byMaterial}
    ORDER BY a.created_at DESC,r.id`,args);
  return {items:rows,serverTime:new Date().toISOString(),...(linked && {materialId})};
}

async function own(ctx:Context,id:string) {
  student(ctx);
  const row=(await ctx.db.query(`SELECT ${taskColumns},v.id AS version,statement_timestamp() AS "serverTime",
    ${original} AS original ${taskJoin} ${mine} AND r.id=$3`,[ctx.workspaceId,ctx.memberId,id])).rows[0];
  if (!row) throw new NotFoundException();
  return row;
}

export async function view(ctx:Context,id:string):Promise<StudentPaperDto> {
  const {version,original,...row}=await own(ctx,id);
  if (!row.startedAt) {
    const kinds=await ctx.db.query(`SELECT content->>'kind' AS kind FROM question_versions
      WHERE version_id=$1 ORDER BY position`,[version]);
    return {...row,questionKinds:kinds.rows.map(q=>q.kind),receipt:null,drafts:[],questions:[]} as StudentPaperDto;
  }
  // Do not load private answer keys or grading criteria into the student view.
  const questions=(await ctx.db.query<PaperQuestionDto>(`SELECT question_id AS id,content->>'kind' AS kind,
      content->>'diagram' AS diagram,content->>'prompt' AS prompt,content->'options' AS options,content->'parts' AS parts,
      (content->>'points')::int AS points,content->>'extension' AS extension
    FROM question_versions WHERE version_id=$1 ORDER BY position`,[version])).rows;
  for (const question of questions) if (!question.diagram) delete question.diagram;
  const drafts=(await ctx.db.query<AnswerDraftDto>(`SELECT question_id AS "questionId",part,extension,revision,body,
      file_ids AS "fileIds" FROM answer_drafts WHERE recipient_id=$1 ORDER BY extension,question_id,part`,[id])).rows;
  const receipt=row.returned ? null : (await ctx.db.query(`SELECT id,created_at AS "submittedAt",late,attempt
    FROM submission_attempts WHERE recipient_id=$1 ORDER BY attempt DESC LIMIT 1`,[id])).rows[0]??null;
  return {...row,questionKinds:questions.map(q=>q.kind),questions,drafts,receipt} as StudentPaperDto;
}

export async function start(ctx:Context,id:string) {
  const row=await own(ctx,id);
  if (row.startedAt) return;
  if (row.expired) conflict('作答时间已结束，可申请补交。');
  await ctx.db.query('UPDATE assignment_recipients SET started_at=clock_timestamp() WHERE id=$1',[id]);
}

function slot(input:Input,task:StudentPaperDto) {
  const questionId=identifier(input.questionId);
  const q=task.questions.find(q=>q.id===questionId);
  if (!q) throw new NotFoundException();
  const extension=flag(input.extension);
  // In a multipart question the parent is a note slot only, not a hidden
  // answer that the student could never inspect on the submission screen.
  const last=extension && !q.parts.length ? extensionQuestions(q).length-1 : q.parts.length;
  const part=numberIn(input.part,!extension && q.parts.length ? 1 : 0,last);
  if (extension) {
    if (!q.extension || !task.extension || !task.receipt) throw new ForbiddenException();
  } else {
    if (task.status!=='open' || task.receipt) conflict('已交卷，原答卷不能修改。');
    if (task.expired) conflict('作答时间已结束，可申请补交。');
  }
  return {questionId,part,extension,q};
}
const index=(row:{questionId:string;part:number;extension?:boolean})=>
  [row.questionId,row.part,!!row.extension].join(':');

function checkAttempt(task: StudentPaperDto, input: Input) {
  if (task.returned && input.attempt!==task.attempt)
    conflict('订正版本已变化，请重新打开作业。');
}

export async function drafts(ctx:Context,id:string,input:Input) {
  const task=await view(ctx,id);
  checkAttempt(task,input);
  if (!Array.isArray(input.entries) || !input.entries.length || input.entries.length>650)
    throw new BadRequestException();
  const old=new Map(task.drafts.map(r=>[index(r),r]));
  const seen=new Set<string>();
  const rows=input.entries.map(value=>{
    const entry=object(value);
    const {questionId,part,extension,q}=slot(entry,task);
    const key=index({questionId,part,extension});
    const revision=numberIn(entry.revision,0,2147483646);
    if (seen.has(key)) throw new BadRequestException();
    seen.add(key);
    if (revision!==(old.get(key)?.revision??0)) conflict('其他设备更新了草稿，请先核对两个版本。');
    const body=text(entry.body,30000);
    if (q.kind==='choice' && !extension && body && !q.options.includes(body)) throw new BadRequestException();
    if (!Array.isArray(entry.fileIds) || entry.fileIds.length>6) throw new BadRequestException();
    const files=entry.fileIds.map(identifier);
    if (new Set(files).size!==files.length) throw new BadRequestException();
    return {question:questionId,part,extension,revision:revision+1,body,files};
  });
  if (rows.some(r=>r.files.length)) {
    const allowed=(await ctx.db.query(`SELECT file_id,question_id AS "questionId",part,extension
      FROM answer_files WHERE recipient_id=$1`,[id])).rows;
    const slots=new Map(allowed.map(row=>[row.file_id,index(row)]));
    for (const r of rows) {
      if (r.files.some(f=>slots.get(f)!==index({...r,questionId:r.question}))) throw new NotFoundException();
    }
  }
  await ctx.db.query(`INSERT INTO answer_drafts
    (workspace_id,recipient_id,question_id,part,extension,revision,body,file_ids)
    SELECT $1,$2,question,part,extension,revision,body,files FROM jsonb_to_recordset($3::jsonb)
      AS v(question uuid,part int,extension bool,revision int,body text,files uuid[])
    ON CONFLICT(workspace_id,recipient_id,question_id,part,extension) DO UPDATE SET
      revision=excluded.revision,body=excluded.body,file_ids=excluded.file_ids,updated_at=clock_timestamp()`,
    [ctx.workspaceId,id,JSON.stringify(rows)]);
}

export async function submit(ctx:Context,id:string,input:Input) {
  const task=await view(ctx,id);
  checkAttempt(task,input);
  if (task.receipt) return;
  if (!task.startedAt || task.expired || task.status!=='open') conflict('当前不可交卷，请检查开始时间与截止时间。');
  const formal=task.drafts.filter(d=>!d.extension);
  if (!Array.isArray(input.entries) || input.entries.length!==formal.length)
    conflict('请先同步全部草稿，再核对交卷。');
  const remaining=new Map(formal.map(d=>[index(d),d.revision]));
  for (const value of input.entries) {
    const entry=object(value);
    const key=index({questionId:identifier(entry.questionId),part:numberIn(entry.part,0,12)});
    if (entry.extension || !remaining.has(key) || entry.revision!==remaining.get(key))
      conflict('作答已更新，请先核对最新草稿。');
    remaining.delete(key);
  }
  const filled=new Set(formal.filter(d=>d.body.trim() || d.fileIds.length>0).map(index));
  const missing=task.questions.some(q=>(q.parts.length?q.parts.map((_,i)=>i+1):[0])
    .some(part=>!filled.has(index({questionId:q.id,part}))));
  if (!flag(input.allowMissing) && missing) throw new AuthError('MISSING_ANSWERS','还有题目未作答，请再次核对。',409);
  // The same database timestamp decides timeliness and is printed on the receipt.
  const result=await ctx.db.query(`INSERT INTO submission_attempts(workspace_id,recipient_id,attempt,answers,late,created_at)
    SELECT $1,$2,$4::int,$3::jsonb,coalesce((SELECT late FROM submission_attempts WHERE id=last_submission.id),
      statement_timestamp()>=${original}),statement_timestamp()
    ${taskJoin} WHERE r.id=$2 AND r.status='open' AND statement_timestamp()<${deadline} RETURNING id`,
    [ctx.workspaceId,id,JSON.stringify(formal),task.attempt+1]);
  if (!result.rowCount) conflict('作答时间已结束，可申请补交。');
  await ctx.db.query("UPDATE assignment_recipients SET status='submitted' WHERE id=$1",[id]);
}

export async function requestExtra(ctx:Context,id:string,input:Input) {
  const row=await own(ctx,id);
  if (row.returned || !row.expired || row.status!=='open' || row.exception!=='none') conflict('当前不可申请补交。');
  const reason=text(input.reason,300,true).trim();
  await ctx.db.query("UPDATE assignment_recipients SET exception='requested' WHERE id=$1",[id]);
  return {reason,deadline:row.deadline};
}

export async function image(ctx:Context,id:string,input:Input,file:Upload) {
  const task=await view(ctx,id);
  checkAttempt(task,input);
  const {questionId,part,extension}=slot(input,task);
  if (!['jpg','jpeg','png'].includes(file.format)) throw new BadRequestException();
  if (file.content.length>5*1024*1024) throw new AuthError('IMAGE_LIMIT','单张图片不能超过 5 MiB。',413);
  const {db,memberId,workspaceId}=ctx;
  const used=(await db.query('SELECT coalesce(sum(byte_size),0) AS used FROM files WHERE workspace_id=$1',[workspaceId])).rows[0].used;
  if(Number(used)+file.content.length>workspaceQuota) throw new AuthError('PAPER_QUOTA','教学空间附件容量不足。',413);
  const fileId=(await db.query(`INSERT INTO files(workspace_id,owner_id,filename,format,byte_size,sha256,content)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [workspaceId,memberId,file.filename,file.format,file.content.length,file.sha256,file.content])).rows[0].id;
  await db.query(`INSERT INTO answer_files(workspace_id,recipient_id,question_id,part,extension,file_id)
    VALUES ($1,$2,$3,$4,$5,$6)`,[workspaceId,id,questionId,part,extension,fileId]);
  return fileId as string;
}

export async function photo(ctx:Context,input:Input) {
  const id=identifier(input.recipientId);
  await own(ctx,id);
  const file=(await ctx.db.query(`SELECT f.content,f.format FROM answer_files p JOIN files f ON f.id=p.file_id
    WHERE p.recipient_id=$1 AND p.file_id=$2 AND f.owner_id=$3`,[id,identifier(input.fileId),ctx.memberId])).rows[0];
  if (!file) throw new NotFoundException();
  return file;
}
