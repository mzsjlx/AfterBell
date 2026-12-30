import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AcademicContext as Context, Input, identifier, label, numberIn } from './academic-context';
import { AuthError } from './auth-store';
import { snapshot } from './lesson-state';
import { quiz, optionalId } from './material-read';
import type { PaperDto, PaperInfoDto, TeacherQuestionDto, PaperMaterialRefDto } from './paper-types';

export function conflict(hint:string):never {
  throw new AuthError('PAPER_CONFLICT',hint,409);
}
export function flag(value:unknown):boolean {
  if (typeof value!=='boolean') throw new BadRequestException();
  return value;
}
export function text(value:unknown,limit:number,required=false):string {
  if (typeof value!=='string' || value.length>limit || value.includes('\0') || required && !value.trim())
    throw new BadRequestException();
  return value;
}
export function object(value:unknown):Input {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new BadRequestException();
  return value as Input;
}
export function teacher(ctx:Context) {
  if (ctx.role!=='teacher') throw new ForbiddenException();
}

export function deadline(value:unknown) {
  if (typeof value!=='string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value)
      || !Number.isFinite(Date.parse(value))) throw new BadRequestException();
  // Date.parse normalizes e.g. February 30 to March. Reject invalid civil dates.
  const day = value.slice(0,10);
  if (day.startsWith('0000-') || new Date(day).toISOString().slice(0,10)!==day || +value.slice(11,13)>23)
    throw new BadRequestException();
  return new Date(value).toISOString();
}

function fields(value:unknown,max:number) {
  if (!Array.isArray(value) || value.length>max) throw new BadRequestException();
  return value.map(v=>text(v,500,true).trim());
}
function question(row:unknown,extension:boolean):TeacherQuestionDto {
  const q=object(row);
  const kind=q.kind;
  if (kind!=='choice' && kind!=='text' && kind!=='blank') throw new BadRequestException();
  if (q.diagram!==undefined && q.diagram!=='rc') throw new BadRequestException();
  const options=fields(q.options,8);
  const parts=fields(q.parts,12);
  const answer=text(q.answer,2000,true).trim();
  if (kind==='choice' ? options.length<2 || new Set(options).size!==options.length || !options.includes(answer)
      : !!options.length) throw new AuthError('PAPER_OPTIONS','请核对选项和标准答案。');
  if (kind!=='text' && parts.length) throw new BadRequestException();
  const knowledge=text(q.knowledge??'',80).trim();
  const chapter=text(q.chapter??'',80).trim();
  return {id:identifier(q.id),kind,options,parts,answer,...(knowledge && {knowledge}),...(chapter && {chapter}),
    ...(q.diagram && {diagram:q.diagram}),prompt:text(q.prompt,2000,true).trim(),
    points:numberIn(q.points,1,100),rubric:text(q.rubric??'',2000),extension:extension?text(q.extension??'',2000).trim():''};
}

export async function sources(ctx:Context,input:Input) {
  teacher(ctx);
  const source=input.source;
  if (!['lesson','materials','manual'].includes(String(source)) || typeof source!=='string')
    throw new BadRequestException();
  const lessonId=optionalId(input.lessonId);
  const raw=input.materials??[];
  if (!Array.isArray(raw) || raw.length>100 || (source==='materials' && !raw.length) ||
      (source==='lesson')!==!!lessonId || (source==='manual' && raw.length)) throw new BadRequestException();
  const materials:PaperMaterialRefDto[]=raw.map(row=>{
    const v=object(row);
    const groupId=optionalId(v.groupId);
    return {id:identifier(v.id),revision:numberIn(v.revision,1,2147483647),...(groupId && {groupId})};
  });
  const anchors:string[]=[];
  if (lessonId) {
    const lesson=await snapshot({...ctx,requestId:randomUUID()},lessonId);
    anchors.push(...lesson.activity.rounds.map((r:{prompt:string})=>r.prompt).filter(Boolean));
    if (!anchors.length) anchors.push(lesson.groups[0].name);
  }
  if (materials.length) {
    const { items }=await quiz(ctx,{items:materials});
    anchors.push(...items.map(r=>r.title));
  }
  return {source,lessonId,materials,anchors};
}

function quotas(input:Input) {
  if (input.counts===undefined) return {choice:0,blank:0,count:numberIn(input.count,1,50)};
  const values=object(input.counts);
  if (Object.keys(values).length!==3) throw new BadRequestException();
  const choice=numberIn(values.choice,0,50);
  const blank=numberIn(values.blank,0,50);
  const count=numberIn(choice+blank+numberIn(values.text,0,50),1,50);
  if (input.count!==undefined && input.count!==count) throw new BadRequestException();
  return {choice,blank,count};
}

// Local, subject-neutral reasoning templates. The first option is correct
// before rotation. No generated text claims to have parsed a source document.
const singleChoice=[
  ['怎样检验一条结论在新情境中是否适用？','核对原有条件在新情境中是否成立','只比较两个例子的名称','直接沿用原有结论','只看结论是否符合直觉'],
  ['要区分两种解释，哪种证据最有帮助？','能让两种解释得出不同预测的事实','两种解释都能说明的现象','提出解释的人数','解释所用的字数'],
  ['总结材料时，哪一做法便于读者核实？','把主要观点与相应依据一一对应','仅列出结论','省去所有适用条件','只写自己的感受'],
  ['检验一条声称始终成立的规则时，哪一项能推翻它？','满足全部前提却不符合结论的例子','符合规则的一个例子','不满足前提的例子','与规则无关的事实'],
  ['两份记录对同一问题给出了不同结论，首先应核对什么？','记录的对象和条件是否一致','哪一份更长','哪一份排版更整齐','哪一份更符合预期'],
  ['要检验一个条件的影响，怎样安排对比？','保持其他条件一致，只改变该条件','同时改变所有条件','只观察改变之后的结果','只记录符合猜想的结果'],
  ['哪种做法最便于检查推理过程？','列出各步所用的前提和依据','只保留最后的结论','把结论当作唯一的前提','用相同的话反复说明结论'],
  ['下面哪项最能说明一个例子符合某个定义？','逐项核对定义要求的条件','只看例子的名称','只找一个相似特征','只看例子出现的位置'],
  ['发现一项异常结果，怎样处理更合理？','保留原始记录并复核过程','直接删除该结果','将它改成预期值','据此否定全部记录'],
  ['面对一个复杂问题，哪种做法有利于找到信息缺口？','区分已知条件、目标和尚需验证的假设','默认未知条件全部成立','只关注最后一句话','先确定结论再挑选材料'],
];
const blanks=[
  '写出本节的一个核心概念：____。','本节结论成立需要满足的一个条件是____。','写出一个与本节内容相关的实例：____。',
  '本节要解决的主要问题是____。','写出一个能支持本节主要观点的依据：____。','本节中容易混淆的两个概念是____和____。',
  '用一个关键词概括本节的核心方法：____。','本节内容可以应用到的一种情境是____。','本节推理中不可省略的一步是____。',
  '检验本节结论的一种方法是____。',
];
const contexts=['','小组讨论时，','整理课堂笔记时，','复核同伴的解答时，','撰写学习报告时，'];

// Teachers review all generated prompts and supply the subject-specific keys.
export async function generate(ctx:Context,input:Input) {
  const {anchors}=await sources(ctx,input);
  const {choice,blank,count}=quotas(input);
  const extension=flag(input.extension);
  const focus=text(input.focus??'',500).trim();
  const title=label(input.title,120);
  if (!anchors.length) anchors.push(title);
  const tasks=[
    ['概括核心观点，并说明依据。','观点准确，依据具体且与结论一致。'],
    ['举一个具体例子，说明这一内容如何应用。','举例恰当，能说明条件和应用过程。'],
    ['指出一个容易混淆的地方，并说明如何判断。','能解释差异，并给出可核对的依据。'],
    ['如果改变一个关键条件，结论会怎样变化？请说明理由。','明确改变的条件，推导过程和结论一致。'],
    ['设计一种验证自己理解的方法，并说明预期结果。','方法可行，结果可以核对。'],
    ['用自己的话梳理从已知信息到结论的过程。','关键信息完整，每一步都有依据。'],
    ['提出一个可能的反例，说明原有结论的适用范围。','能区分成立条件和例外。'],
    ['比较两种可能的解释，说明你更认同哪一种。','比较基于同一标准，取舍有依据。'],
    ['向初次接触这个主题的同学解释其中最关键的一点。','解释准确，例子能帮助理解。'],
    ['提出一个值得追问的问题，并给出初步回答。','追问具体，回答与问题直接相关。'],
  ];
  // Longer sets vary both the skill and the requested form of evidence.
  const evidence=['',' 请附一张示意图并说明图中关系。',' 请从课堂或资料中选取一处细节作为依据。',
    ' 请列出最容易出错的一步并说明如何修正。',' 请补充一条可供同伴核对的判断标准。'];
  const offset=Math.floor(Math.random()*tasks.length);
  return {questions:Array.from({length:count},(_,i):TeacherQuestionDto=>{
    const anchor=Array.from(anchors[i%anchors.length]).slice(0,160).join('');
    const topic='围绕「'+anchor+'」'+(focus?'，结合「'+focus+'」':'')+'，';
    const base={id:randomUUID(),parts:[],points:10,extension:extension?'换一个情境，用自己的话进一步解释。':''};
    if (i<choice) {
      const [stem,...options]=singleChoice[(offset+i)%singleChoice.length];
      const answer=options[0];
      const start=Math.floor(Math.random()*options.length);
      const prompt=topic+contexts[Math.floor(i/singleChoice.length)]+stem;
      return {...base,kind:'choice',prompt,options:options.slice(start).concat(options.slice(0,start)),answer,rubric:''};
    }
    if (i<choice+blank) {
      const n=i-choice;
      const prompt=topic+contexts[Math.floor(n/blanks.length)]+blanks[(offset+n)%blanks.length];
      return {...base,kind:'blank',prompt,options:[],answer:'',rubric:''};
    }
    const n=i-choice-blank;
    const [prompt,rubric]=tasks[(n+offset)%tasks.length];
    return {...base,kind:'text',prompt:topic+prompt+evidence[Math.floor(n/tasks.length)],options:[],answer:'',rubric};
  })};
}

const info=`v.paper_id AS "paperId", v.id AS "versionId",v.source,v.title,v.revision,v.minutes,v.extension,
  v.paper_type AS "paperType",v.default_due_at AS "defaultDueAt",
  v.lesson_id AS "lessonId",v.created_at AS "createdAt",a.id AS "assignmentId",
  (SELECT count(*)::int FROM question_versions q WHERE q.version_id=v.id) AS count`;
const from=`FROM paper_versions v LEFT JOIN assignments a ON a.version_id=v.id
  WHERE v.workspace_id=$1 AND v.owner_id=$2`;

export async function bank(ctx:Context,input:Input) {
  teacher(ctx);
  const {rows}=await ctx.db.query<PaperInfoDto>(`SELECT * FROM (
    SELECT DISTINCT ON (v.paper_id) ${info} ${from}
    ORDER BY v.paper_id,v.revision DESC
  ) p WHERE ($3::uuid IS NULL OR "lessonId"=$3) ORDER BY "createdAt" DESC,"paperId"`,
    [ctx.workspaceId,ctx.memberId,optionalId(input.lessonId)]);
  return rows;
}

export async function paper(ctx:Context,id:string,exact=false):Promise<PaperDto> {
  teacher(ctx);
  const row=(await ctx.db.query(`SELECT ${info},v.materials,v.focus ${from}
    AND ${exact?'v.id':'v.paper_id'}=$3 ORDER BY v.revision DESC LIMIT 1`,[ctx.workspaceId,ctx.memberId,id])).rows[0];
  if (!row) throw new NotFoundException();
  const {rows}=await ctx.db.query('SELECT content FROM question_versions WHERE version_id=$1 ORDER BY position',[row.versionId]);
  return {...row,questions:rows.map(q=>q.content)};
}

export async function save(ctx:Context,input:Input) {
  teacher(ctx);
  const {db,workspaceId,memberId}=ctx;
  const previous=optionalId(input.paperId);
  const paperId=previous??randomUUID();
  const revision=numberIn(input.revision,0,2147483646);
  const earlier=previous ? await paper(ctx,previous) : null;
  if ((earlier?.revision??0)!==revision)
    conflict('题库有更新，请先重新打开这份练习。');
  // Preserve the previous version's settings when a pre-U05.2 client omits them.
  const paperType=input.paperType===undefined ? earlier?.paperType??'homework' : input.paperType;
  if (paperType!=='homework' && paperType!=='quiz' && paperType!=='exam') throw new BadRequestException();
  const defaultDueAt=input.defaultDueAt===undefined ? earlier?.defaultDueAt??null :
    input.defaultDueAt===null ? null : deadline(input.defaultDueAt);
  const {source,lessonId,materials}=await sources(ctx,input);
  const extension=flag(input.extension);
  const items=input.questions;
  if (!Array.isArray(items) || items.length<1 || items.length>50) throw new BadRequestException();
  const questions=items.map(row=>question(row,extension));
  if (new Set(questions.map(q=>q.id)).size!==questions.length) throw new BadRequestException();
  if (extension && !questions.some(q=>q.extension)) throw new AuthError('EXTENSION_REQUIRED','请填写拓展题。');
  const result=await db.query(`INSERT INTO paper_versions
    (workspace_id,owner_id,paper_id,revision,source,title,lesson_id,materials,focus,minutes,extension,paper_type,default_due_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [workspaceId,memberId,paperId,revision+1,source,label(input.title,120),lessonId,JSON.stringify(materials),
      text(input.focus??'',500),numberIn(input.minutes,0,1440),extension,paperType,defaultDueAt]);
  const version=result.rows[0].id;
  await db.query(`INSERT INTO question_versions(workspace_id,version_id,question_id,position,content)
    SELECT $1,$2,(q->>'id')::uuid,n,q FROM jsonb_array_elements($3::jsonb) WITH ORDINALITY as questions(q,n)`,
    [workspaceId,version,JSON.stringify(questions)]);
  return paper(ctx,version,true);
}
