import { NotFoundException } from '@nestjs/common';
import type { AcademicContext } from './academic-context';
import { base, visible } from './material-read';
import { slideText } from './agent-pptx';

type Part='slides'|'body'|'summary';
export type LessonFile={id:string;revision:number;part:Part};
type Resource={
  id:string;revision:number;format:string;file_id:string;sha256:string;
  updatedAt:Date;body:string;summary:string;byteSize:number;
};
type Activity={
  rounds:Array<{round:number;kind:string;prompt:string;count:number}>;
  feedback:Array<{round:number;fast:number;good:number;slow:number}>;
  recap?:{summary:string};
};
const oneLine=(value:string)=>value.replace(/\s+/g,' ').trim();

// Once created, a draft keeps the exact same references. Re-query each
// current grant on every read, including after an upload or withdrawal.
// A merged class does not confer a second group's file grants.
export async function lessonQuiz(ctx:AcademicContext,groupId:string,lessonId:string,
    activity:Activity,stored?:LessonFile[]) {
  const {rows}=await ctx.db.query<Resource>(visible + `SELECT id,revision,format,file_id,sha256,
    "updatedAt","byteSize",left(body,5000) AS body,summary
    FROM visible WHERE "groupId"=$4 AND "lessonId"=$5 AND retrieve AND quiz
      AND ($6::uuid[] IS NULL OR id=ANY($6))
      AND (format='pptx' OR btrim(body)<>'' OR btrim(summary)<>'')
    ORDER BY (format='pptx') DESC, "updatedAt" DESC,id LIMIT 6`,
    [...base(ctx),groupId,lessonId,stored?.map(f=>f.id)??null]);
  if (stored && rows.length!==stored.length) throw new NotFoundException();
  const files:LessonFile[]=[], versions:unknown[]=[], excerpts:string[]=[];
  let budget=24*1024*1024;
  for (const row of rows) {
    const previous=stored?.find(f=>f.id===row.id);
    let part:Part|undefined=previous?.part;
    // File versions are immutable. Verification never reopens archives or
    // resends their content. The digest binds the version, grant and bytes.
    if (!stored) {
      let slides='';
      if (row.format==='pptx' && row.byteSize<=budget) {
        budget-=row.byteSize;
        const {rows:[file]}=await ctx.db.query('SELECT content FROM files WHERE workspace_id=$1 AND id=$2',
          [ctx.workspaceId,row.file_id]);
        if (file) slides=await slideText(file.content);
      }
      part=slides?'slides':row.body.trim()?'body':row.summary.trim()?'summary':undefined;
      if (!part) continue;
      if (slides) excerpts.push(...slides.split('\n').map(page=>'【幻灯片】'+oneLine(page)));
      else if (part==='body') excerpts.push('【资料正文】'+oneLine(row.body));
      else if (part==='summary') excerpts.push('【资料摘要】'+oneLine(row.summary));
    }
    if (!part) throw new NotFoundException();
    const ref={id:row.id,revision:row.revision,part};
    files.push(ref);
    versions.push([ref,row.updatedAt,row.sha256]);
  }
  // Only teacher prompts, teacher recap and aggregate counts. Student
  // answers, questions, names and attendance codes stay in the classroom.
  const prompts=activity.rounds.filter(r=>r.prompt.trim()).slice(-24);
  const quiz=prompts.filter(r=>r.kind==='quiz');
  const hand=prompts.filter(r=>r.kind==='hand');
  const summary=activity.recap?.summary.trim();
  const labels=[
    files.length && files.length+' 份课件',
    quiz.length && quiz.length+' 轮快问',
    hand.length && hand.length+' 轮互动',
    summary && '课堂复盘',
  ].filter(Boolean);
  const lines=[
    ...quiz.map(r=>'【快问】'+oneLine(r.prompt)),
    ...hand.map(r=>'【互动】'+oneLine(r.prompt)),
    summary && '【复盘】'+oneLine(summary),
    ...excerpts,
    ...activity.feedback.slice(-24).map(f=>'【节奏】第'+f.round+'轮，太快 '+f.fast+'，合适 '+f.good+'，太慢 '+f.slow),
    ...activity.rounds.slice(-24).map(r=>'【参与】第'+r.round+'轮'+(r.kind==='quiz'?'快问':'抢答')+'，共 '+r.count+' 人'),
  ];
  return {files,versions,text:lines.filter(Boolean).join('\n'),
    label:labels.length?'本节课参考 '+labels.join('、'):'本节课仅有课程主题'};
}
