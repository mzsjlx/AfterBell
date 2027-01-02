import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type AcademicContext, type Input, identifier, numberIn, page } from './academic-context';
import { AuthError, digest } from './auth-store';
import { detail, roster } from './grade-review';
import { listLessons, snapshot } from './lesson-state';
import { lessonQuiz, type LessonFile } from './agent-lesson';
import { base, visible, optionalId } from './material-read';
import { research } from './research-service';
import { taskJoin } from './paper-student';
import type { ResearchPageDto } from './research-types';

type Choice = {
  title: string; label: string; materialId?: string; revision?: number;
  lessonId?: string; questionId?: string; recipientId?: string;
};
type List = { items: Choice[]; total: number };
type Source = { title: string; text: string; label: string; fingerprint: string; lessonFiles?:LessonFile[] };

// Bind stored references to the actual assignment/enrollment. Dropping and
// rejoining the same group must not make old conversations readable again.
async function scope(ctx: AcademicContext, groupId: string, kind: string) {
  const teacher = ctx.role === 'teacher';
  const kinds = teacher ? ['ask','outline','quiz','review'] : ['ask','outline','plan','hint','explain'];
  if ((!teacher && ctx.role !== 'student') || !kinds.includes(kind)) throw new ForbiddenException();
  const { rows } = await ctx.db.query(`SELECT c.name AS course,a.id,a.started_at
    FROM teaching_groups g JOIN course_offerings o ON o.id=g.offering_id JOIN courses c ON c.id=o.course_id
    JOIN ${teacher ? 'teaching_assignments' : 'enrollments'} a ON a.group_id=g.id
    WHERE g.workspace_id=$1 AND g.id=$2 AND a.member_id=$3 AND a.started_at<=now() AND a.ended_at IS NULL
    ${teacher ? "AND a.status='approved'" : ''}`, [ctx.workspaceId,identifier(groupId),ctx.memberId]);
  if (!rows[0]) throw new NotFoundException();
  return rows[0];
}

// Names and numbers are never selected as model fields. Also mask known
// school identifiers embedded in otherwise free-form text. Only matching
// terms leave the directory query, never a list of accounts.
export async function redactAgentText(ctx: AcademicContext, text: string): Promise<string> {
  if (!text) return '';
  const value = text.normalize('NFC').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'');
  const { rows } = await ctx.db.query<{term:string}>(`SELECT term FROM (
    SELECT DISTINCT unnest(ARRAY[name,number]) AS term FROM academic_directory()
    ) terms WHERE term<>'' AND strpos(lower($1),lower(term))>0 ORDER BY length(term) DESC`,[value]);
  let masked = value;
  for (const {term} of rows)
    masked = masked.replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu'),'[已隐藏]');
  return masked.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[邮箱]')
    .replace(/(?:\+?86[- ]?)?1[3-9](?:[- ]?\d){9}(?!\d)/g,'[电话]');
}

const lessonTitle = (course:string, when:string) => course+' · '+new Intl.DateTimeFormat('zh-CN',{
  dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai',
}).format(new Date(when));

// Use P06's grant path as-is. The flags must both apply to this class, even
// if the same material is separately shared with other classes.
const readable = `FROM visible WHERE "groupId"=$4 AND retrieve AND (NOT $5 OR quiz)
  AND (btrim(body)<>'' OR btrim(summary)<>'')`;
const materialLabel = (body:boolean,revision:number) =>
  (body ? '资料正文' : '仅资料摘要')+' · V'+revision;

async function classSources(ctx: AcademicContext, groupId:string, course:string, kind:string, input:Input): Promise<List> {
  const {limit,offset,q} = page(input);
  const { rows:[files] } = await ctx.db.query(visible + `, matches AS (
    SELECT id AS "materialId",title,revision,btrim(body)<>'' AS fulltext,"updatedAt" ${readable}
      AND strpos(lower(title),lower($6))>0
    ) SELECT (SELECT count(*)::int FROM matches) AS total,
      ARRAY(SELECT row_to_json(m) FROM (SELECT * FROM matches ORDER BY "updatedAt" DESC,"materialId"
      LIMIT $7 OFFSET $8) m) AS items`,[...base(ctx),groupId,kind==='quiz',q,limit,offset]);
  const items:Choice[] = files.items.map((m:{title:string;revision:number;materialId:string;fulltext:boolean}) =>
    ({title:m.title,materialId:m.materialId,revision:m.revision,label:materialLabel(m.fulltext,m.revision)}));
  if (q && !(course+' 课堂课次').toLowerCase().includes(q.toLowerCase())) return {items,total:files.total};
  const lessons = await listLessons({...ctx,requestId:randomUUID()},{
    groupId, history:true, limit:Math.max(1,limit-items.length), offset:Math.max(0,offset-files.total),
  });
  for (const lesson of lessons.items.slice(0,limit-items.length))
    items.push({title:lessonTitle(course,lesson.startedAt),label:'已结束课次',lessonId:lesson.id});
  return {items,total:files.total+lessons.total};
}

export async function sourceList(ctx: AcademicContext, groupId:string, kind:string, input:Input): Promise<List> {
  const group = await scope(ctx,groupId,kind);
  const {offset,limit,q} = page(input);
  if (kind==='hint') {
    const feed = await research(ctx,'research-questions',{groupId,offset,limit,q}) as ResearchPageDto;
    return {total:feed.total,items:feed.questions.map(item=>({
      title:item.body.slice(0,100),label:'研学 · '+item.topic,questionId:item.id,
    }))};
  }
  if (kind==='review') {
    const {items} = await roster(ctx,{groupId});
    const papers = items.filter(r=>r.submissionId && r.title.toLowerCase().includes(q.toLowerCase()));
    return {total:papers.length,items:papers.slice(offset,offset+limit).map(r=>({
      title:r.title,label:'第 '+r.attempt+' 次提交 · '+r.student,recipientId:r.recipientId,
    }))};
  }
  if (kind==='explain' || kind==='plan') {
    // Select only the current enrollment's latest submitted and published
    // attempts with at least one lost mark. No draft scores or keys here.
    const { rows } = await ctx.db.query(`WITH eligible AS (
      SELECT v.title,r.id AS "recipientId",'已发布错题' AS label,last_submission.id,a.created_at
      ${taskJoin}
      JOIN LATERAL (SELECT state,marks FROM reviews h WHERE h.workspace_id=r.workspace_id
        AND h.submission_id=last_submission.id ORDER BY revision DESC LIMIT 1) rev ON true
      WHERE r.workspace_id=$1 AND r.member_id=$2 AND g.id=$3 AND r.enrollment_id=$4
        AND rev.state IN ('published','corrected') AND strpos(lower(v.title),lower($5))>0
        AND EXISTS(SELECT FROM jsonb_array_elements(rev.marks) m JOIN question_versions q
          ON q.version_id=v.id AND q.question_id=(m->>'questionId')::uuid
          WHERE (m->>'points')::numeric < (q.content->>'points')::int)
      ) SELECT (SELECT count(*)::int FROM eligible) AS total, ARRAY(SELECT row_to_json(m) FROM
      (SELECT title,"recipientId",label FROM eligible ORDER BY created_at DESC,id LIMIT $6 OFFSET $7) m) AS items`,
    [ctx.workspaceId,ctx.memberId,groupId,group.id,q,limit,offset]);
    return rows[0];
  }
  return classSources(ctx,groupId,group.course,kind,input);
}

async function answerSource(ctx:AcademicContext,groupId:string,id:string) {
  const {row,questions,attempts} = await detail(ctx,id);
  const latest = attempts.at(-1);
  const teacher = ctx.role==='teacher';
  if (row.groupId!==groupId || !latest || latest.submissionId!==row.submissionId ||
      (!teacher && !['published','corrected'].includes(row.state))) throw new NotFoundException();
  const marks = latest.history.at(-1)?.marks ?? [];
  const fragments:string[] = [];
  questions.forEach((q,i)=>{
    const mark = marks.find(m=>m.questionId===q.id);
    if (!teacher && (mark?.points==null || mark.points>=q.points)) return;
    const answers = latest.answers.filter(a=>a.questionId===q.id && !a.extension)
      .map(a=>[a.body,a.fileIds.length ? '（图片需人工查看）' : ''].join(''));
    // No teacher-only answer key, rubric, review drafts, other students'
    // answers, attachment bytes, identifiers or names in a student's input.
    fragments.push(['第 '+(i+1)+' 题',q.prompt,...q.options,...q.parts,
      '作答：'+(answers.join('；') || '未填写'), q.knowledge && '知识点：'+q.knowledge,
      ...(teacher ? ['参考答案：'+q.answer, q.rubric && '评分标准：'+q.rubric] : [mark?.comment]),
    ].filter(Boolean).join('\n'));
  });
  if (!fragments.length) throw new NotFoundException();
  return {title:row.title,label:teacher?'已交答卷 · 第 '+latest.attempt+' 次':'本人已发布错题',
    text:fragments.join('\n\n'),version:[id,latest.submissionId,row.revision]};
}

export async function resolveSource(ctx:AcademicContext,groupId:string,kind:string,input:Input,starting=false):Promise<Source> {
  const group = await scope(ctx,groupId,kind);
  const {materialId,lessonId,questionId,recipientId} = input;
  const [file,lesson,question,recipient] = [materialId,lessonId,questionId,recipientId].map(optionalId);
  if ([file,lesson,question,recipient].filter(Boolean).length>1 || (!file && input.revision!=null))
    throw new BadRequestException();
  let raw:{title:string;text:string;label:string;version:unknown};
  let lessonFiles:LessonFile[]|undefined;
  if (kind==='hint') {
    if (!question) throw new BadRequestException();
    const page = await research(ctx,'research-questions',{groupId,id:question}) as ResearchPageDto;
    const item = page.questions[0];
    raw = {title:item.topic,text:item.body,label:'研学提问',version:[question,item.revision]};
  } else if (kind==='review' || kind==='explain' || (kind==='plan' && recipient)) {
    if (!recipient) throw new BadRequestException();
    raw = await answerSource(ctx,groupId,recipient);
  } else if (recipient || question || (kind==='plan' && (file || lesson))) {
    throw new BadRequestException();
  } else if (file) {
    const revision = numberIn(input.revision,1,2147483647);
    const {rows:[m]} = await ctx.db.query(visible + `SELECT id,title,revision,body,summary,"updatedAt"
      ${readable} AND id=$6`,[...base(ctx),groupId,kind==='quiz',file]);
    if (!m) throw new NotFoundException();
    if (m.revision!==revision) throw new AuthError('AGENT_SOURCE_CHANGED','资料已换版，请重新选择。',409);
    const body = m.body.trim();
    raw = {title:m.title,text:body || m.summary.trim(),label:materialLabel(!!body,revision),
      version:[file,revision,m.updatedAt]};
  } else if (lesson) {
    const row = await snapshot({...ctx,requestId:randomUUID()},lesson);
    if (!row.endedAt || !row.groups.some((g:{id:string})=>g.id===groupId)) throw new NotFoundException();
    const title=lessonTitle(group.course,row.startedAt);
    // Older runs used only the teacher prompts. Keep their original source
    // signature and do not retroactively include new courseware.
    if (kind==='quiz' && (starting || Array.isArray(input.lessonFiles))) {
      const source=await lessonQuiz(ctx,groupId,lesson,row.activity,starting?undefined:input.lessonFiles as LessonFile[]);
      lessonFiles=source.files;
      raw={title,text:source.text,label:source.label,version:[lesson,row.version,source.versions]};
    } else {
      const prompts = row.activity.rounds.map((r:{prompt:string})=>r.prompt).filter(Boolean);
      raw = {title,text:[...prompts,row.activity.recap?.summary].filter(Boolean).join('\n'),
        label:prompts.length?'已结束课次 · 课堂题面':'已结束课次 · 课堂摘要',version:[lesson,row.version]};
    }
  } else {
    raw = {title:group.course,text:'',label:'课程主题',version:null};
  }
  const signature=lessonFiles ? {title:raw.title,label:raw.label,version:raw.version} : raw;
  const fingerprint = digest(JSON.stringify([ctx.workspaceId,ctx.memberId,ctx.role,groupId,group.id,group.started_at,kind,signature]));
  const title = await redactAgentText(ctx,raw.title);
  const text = await redactAgentText(ctx,raw.text);
  if (input.fingerprint!=null && input.fingerprint!==fingerprint)
    throw new AuthError('AGENT_SOURCE_CHANGED','来源已更新，请重新选择。',409);
  return {title,text,label:raw.label,fingerprint,lessonFiles};
}
