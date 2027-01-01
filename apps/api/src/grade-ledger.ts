import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcademicContext, identifier, Input, numberIn, page } from './academic-context';
import { digest } from './auth-store';
import { text } from './paper-bank';
import { allowed, sameDay } from './lesson-state';
import { calculate, canConfirm, invalid, sample, summarize, valuesOf, weightsOf } from './grade-ledger-math';
import { groupsFor, loadLedger, publicGrade, type GradeSnapshot, type StudentGrade } from './grade-ledger-read';
import { recordStates, type LedgerDto, type LedgerProblemDto, type LedgerSourceDto, type RecordState } from './grade-ledger-types';

// Use the same filtered rows and frozen facts as the gradebook. A repeated
// paper can yield multiple answers but each follow-up list names a student once.
function missedQuestions(grades:StudentGrade[]):LedgerProblemDto[] {
  const byQuestion = new Map<string, LedgerProblemDto>();
  for (const {row,facts} of grades) {
    for (const {questionKey:key,title,prompt,error,name,chapter,recipientId} of facts) {
      if (!key || !title || !prompt) continue;
      let item = byQuestion.get(key);
      if (!item) {
        item = {key,title,prompt,topic:name,chapter,count:0,errors:0,students:[]};
        byQuestion.set(key,item);
      }
      item.count++;
      if (!error) continue;
      item.errors++;
      if (item.students.at(-1)?.memberId!==row.memberId)
        item.students.push({memberId:row.memberId,name:row.name,number:row.number,recipientId});
    }
  }
  return [...byQuestion.values()].filter(q=>q.errors)
    .sort((a,b)=>b.errors-a.errors || b.count-a.count || a.key.localeCompare(b.key)).slice(0,10);
}

// A question is a class-wide record. Keep exactly the lesson permission check,
// including revoked assignments in *other* groups of a merged lesson.
async function classQuestions(ctx:AcademicContext,groupId:string) {
  const {rows}=await ctx.db.query(`SELECT q.id,q.body,q.resolved,l.id AS "lessonId",l.started_at AS "startedAt",
    (SELECT count(*)::int FROM question_votes v WHERE v.question_id=q.id) AS votes,
    CASE WHEN ${sameDay} THEN r.snapshot->'group'->'lectureNo' END AS "lectureNo",
    CASE WHEN ${sameDay} THEN r.snapshot->'group'->>'lectureTitle' END AS "lectureTitle"
    FROM lessons l JOIN lesson_rosters r ON r.lesson_id=l.id AND r.group_id=$3
    JOIN lesson_questions q ON q.lesson_id=l.id AND q.workspace_id=l.workspace_id
    WHERE l.workspace_id=$1 AND l.ended_at IS NOT NULL AND ${allowed(ctx)}
    ORDER BY votes DESC,l.started_at DESC,q.id`,[ctx.workspaceId,ctx.memberId,groupId]);
  return rows;
}

function releasedSources(source: LedgerSourceDto) {
  // Even where homework carries no weight, never include an unpublished
  // review score in a public transcript.
  return source.tasks.every(t => t.published || t.score === null);
}

function releasable(grade?: StudentGrade) {
  return grade && grade.row.status==='confirmed' && grade.row.ready && !grade.row.stale &&
    releasedSources(grade.row);
}

async function record(ctx: AcademicContext, groupId: string, item: StudentGrade, input: Input) {
  const status = input.status;
  if (status!=='confirmed' && status!=='provisional' && status!=='corrected') throw new BadRequestException();
  const { row,previous,revision,effective,latest } = item;
  if (publicGrade(row.status)!==(status==='corrected')) invalid('已发布的成绩须通过更正流程修改。');
  const reason = status==='corrected' ? text(input.reason,500,true).trim() : '';
  const values = valuesOf(input.values,latest.fields.tasks);
  const source = { ...latest.fields,values };
  if (status!=='provisional' && !canConfirm(effective.rule,source))
    invalid('请先核对规则、缺交与未完成的计分项。');
  if (status==='corrected' && !releasedSources(source)) invalid('请先发布相关作业的评分。');
  const snapshot: GradeSnapshot = {
    source, sourceId:latest.id, facts:latest.facts, rule:effective.rule,
    scores:calculate(effective.rule,source), enrollment:latest.enrollment, previousId:previous?.id ?? null,
  };
  await ctx.db.query(`INSERT INTO grade_records
      (workspace_id,group_id,member_id,teacher_id,rule_id,revision,status,snapshot,reason)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [ctx.workspaceId,groupId,row.memberId,ctx.memberId,effective.id,revision+1,status,JSON.stringify(snapshot),reason]);
}

async function release(ctx: AcademicContext, groupId: string, grades: Map<string,StudentGrade>, input: Input) {
  if (!Array.isArray(input.memberIds) || !input.memberIds.length || input.memberIds.length>grades.size)
    throw new BadRequestException();
  const ids = input.memberIds.map(identifier);
  if (new Set(ids).size!==ids.length) throw new BadRequestException();
  const rows = ids.map(id => {
    const item = grades.get(id);
    if (!item?.previous || !releasable(item))
      invalid('发布范围中存在未确认、待更新或尚未开放的成绩，请刷新后重新核对。');
    return { id:item.previous.id, revision:item.revision+1 };
  });
  // Copy the approved snapshot verbatim. The client supplies no score data.
  const sent = await ctx.db.query(`INSERT INTO grade_records
      (workspace_id,group_id,member_id,teacher_id,rule_id,revision,status,snapshot)
    SELECT g.workspace_id,g.group_id,g.member_id,$3,g.rule_id,x.revision,'published',
      jsonb_set(g.snapshot,'{previousId}',to_jsonb(g.id))
    FROM jsonb_to_recordset($4::jsonb) AS x(id uuid,revision integer)
    JOIN grade_records g ON g.id=x.id
    WHERE g.workspace_id=$1 AND g.group_id=$2 AND g.status='confirmed'`,
    [ctx.workspaceId,groupId,ctx.memberId,JSON.stringify(rows)]);
  if (sent.rowCount!==rows.length) invalid('发布名单已改变。');
}

// Caller holds the workspace roster lock for all writes, including export.
// Replaying an export re-authorizes the same filtered scope and source token.
export async function ledger(ctx: AcademicContext, action: string, input: Input, recheck=false): Promise<LedgerDto> {
  const teacher = ctx.role==='teacher';
  if (!teacher && (ctx.role!=='student' || action!=='ledger')) throw new ForbiddenException();
  const groups = await groupsFor(ctx);
  const groupId = input.groupId == null && action==='ledger' ? groups[0]?.id : identifier(input.groupId);
  const empty = {
    groups, groupId:null, canEdit:false, rule:sample, rows:[], topics:[], chapters:[], problems:[], token:'',
    releasableIds:[], total:0, serverTime:new Date().toISOString(),
  };
  const learning = !teacher && input.learning===true;
  if (learning && input.groupId==null && groups.length) {
    // Like loadLedger, scope snapshots to this enrollment even after a student rejoins.
    const latest = await ctx.db.query<{group_id:string; score:number|null}>(`
      SELECT DISTINCT ON (g.group_id) g.group_id,(g.snapshot->'scores'->>'total')::float8 AS score
      FROM grade_records g JOIN enrollments e ON e.workspace_id=g.workspace_id AND e.group_id=g.group_id
        AND e.member_id=g.member_id AND e.id::text=g.snapshot->>'enrollment'
      WHERE g.workspace_id=$1 AND g.member_id=$2 AND g.group_id=ANY($3::uuid[])
        AND e.started_at<=now() AND e.ended_at IS NULL AND g.status IN ('published','corrected')
      ORDER BY g.group_id,g.revision DESC`,[ctx.workspaceId,ctx.memberId,groups.map(g=>g.id)]);
    const scores = new Map(latest.rows.map(r=>[r.group_id,r.score]));
    return {...empty,groups:groups.map(g=>({...g,releasedScore:scores.get(g.id) ?? null}))};
  }
  if (!groupId) return empty;
  const group = groups.find(g => g.id===groupId);
  if (!group) throw new NotFoundException();
  if (action!=='ledger' && !group.canPublish) throw new ForbiddenException();

  if (learning) {
    const counts = await ctx.db.query(`SELECT count(*)::int AS meetings,
        count(*) FILTER (WHERE a.status='present')::int AS attended
      FROM lessons l JOIN lesson_groups g ON g.lesson_id=l.id AND g.group_id=$3
      JOIN lesson_members m ON m.lesson_id=l.id AND m.member_id=$2
      LEFT JOIN attendance a ON a.lesson_id=l.id AND a.member_id=m.member_id AND a.workspace_id=l.workspace_id
      WHERE l.workspace_id=$1 AND l.ended_at IS NOT NULL AND EXISTS (
        SELECT FROM enrollments e WHERE e.workspace_id=l.workspace_id AND e.group_id=g.group_id
          AND e.member_id=$2 AND e.started_at<=l.started_at AND e.ended_at IS NULL)`,
      [ctx.workspaceId,ctx.memberId,groupId]);
    Object.assign(empty,counts.rows[0]);
  }
  const { grades,token,rule,people } = await loadLedger(ctx,groupId);
  if (action!=='ledger' && token!==input.token) invalid('名单、来源或规则已更新，请刷新后再次核对。');
  if (action!=='ledger' && action!=='export') {
    if (action==='rule') {
      if (input.confirmed!==true) throw new BadRequestException();
      await ctx.db.query(`INSERT INTO grade_rules(workspace_id,group_id,teacher_id,revision,weights)
        VALUES ($1,$2,$3,$4,$5)`,
        [ctx.workspaceId,groupId,ctx.memberId,rule.revision+1,JSON.stringify(weightsOf(input.weights))]);
    } else if (action==='record') {
      const grade = grades.get(identifier(input.memberId));
      if (!grade) throw new NotFoundException();
      await record(ctx,groupId,grade,input);
    } else if (action==='release') await release(ctx,groupId,grades,input);
    else throw new NotFoundException();
    return ledger(ctx,'ledger',{groupId});
  }

  const { q,offset,limit } = page(input);
  const status = input.status as RecordState|undefined;
  if (status && !recordStates.includes(status)) throw new BadRequestException();
  const single = input.memberId == null ? null : identifier(input.memberId);
  if (single && action==='export') throw new BadRequestException();
  if (single && !grades.has(single)) throw new NotFoundException();
  let filtered = [...grades.values()].filter(({row}) => (!single || row.memberId===single) &&
    (!status || row.status===status) && (row.name+' '+row.number).toLocaleLowerCase().includes(q.toLocaleLowerCase()));
  const metrics = teacher && input.metrics===true;
  const order = metrics ? input.gradeOrder ?? 'number' : 'number';
  const band = metrics && input.band!=null ? numberIn(input.band,0,4) : null;
  const classId = metrics && input.classId!=null ? identifier(input.classId) : null;
  if (metrics) {
    if (!['name','number','high','low','bonus'].some(key => key===order)) throw new BadRequestException();
    if (classId || order==='name') {
      const directory = new Map(people.map(p=>[p.memberId,p]));
      if (classId) filtered=filtered.filter(g=>directory.get(g.row.memberId)?.classId===classId);
      if (order==='name') filtered.sort((a,b)=>
        Number(directory.get(a.row.memberId)!.nameIndex)-Number(directory.get(b.row.memberId)!.nameIndex));
    }
    // The histogram describes the entire search, before band selection and paging.
    const bands = [0,0,0,0,0];
    let count=0, cents=0;
    filtered = filtered.filter(({row}) => {
      const total = row.scores.total;
      if (!publicGrade(row.status) || total===null) return band===null;
      const index = total<60 ? 0 : total<70 ? 1 : total<80 ? 2 : total<90 ? 3 : 4;
      bands[index]++;
      cents+=Math.round(total*100);
      count++;
      return band===null || index===band;
    });
    Object.assign(empty,{rosterTotal:grades.size,bands,average:count ? Math.round(cents/(10*count))/10 : null});
    if (order==='bonus') filtered.sort((a,b)=>b.row.bonus-a.row.bonus);
    if (order==='high' || order==='low') filtered.sort((a,b)=>{
      const x=a.row.scores.total, y=b.row.scores.total;
      if (x===null || y===null) return Number(x===null)-Number(y===null);
      return order==='high' ? y-x : x-y;
    });
  }
  const selected = single || action==='export' ? filtered : filtered.slice(offset,offset+limit);
  if (metrics && selected.length) {
    const attendance = await ctx.db.query<{id:string;attended:number;meetings:number}>(`
      SELECT m.member_id AS id,count(*)::int AS meetings,count(*) FILTER (WHERE a.status='present')::int AS attended
      FROM lesson_groups g JOIN lessons l ON l.id=g.lesson_id AND l.workspace_id=g.workspace_id
      JOIN lesson_members m ON m.lesson_id=l.id
      JOIN enrollments e ON e.workspace_id=g.workspace_id AND e.group_id=g.group_id AND e.member_id=m.member_id
        AND e.ended_at IS NULL AND e.started_at<=l.started_at
      LEFT JOIN attendance a ON a.lesson_id=l.id AND a.member_id=m.member_id AND a.workspace_id=g.workspace_id
      WHERE g.workspace_id=$1 AND g.group_id=$2 AND l.ended_at IS NOT NULL AND m.member_id=ANY($3::uuid[])
      GROUP BY m.member_id`,[ctx.workspaceId,groupId,selected.map(g=>g.row.memberId)]);
    const counts = new Map(attendance.rows.map(r=>[r.id,r]));
    for (const {row} of selected) {
      row.attended = counts.get(row.memberId)?.attended ?? 0;
      row.meetings = counts.get(row.memberId)?.meetings ?? 0;
    }
  }
  if (action==='export') {
    if (input.format!=='csv' && input.format!=='print') throw new BadRequestException();
    const scope = {
      token, queryDigest:q ? digest(q) : null, status:status || null, count:filtered.length,
      ...(metrics && {classId,band,gradeOrder:order}),
      members:filtered.map(({row,revision})=>({memberId:row.memberId, revision,rule:row.rule.revision})),
    };
    if (!recheck) await ctx.db.query(`INSERT INTO grade_exports(workspace_id,group_id,teacher_id,format,scope)
      VALUES ($1,$2,$3,$4,$5)`,[ctx.workspaceId,groupId,ctx.memberId,input.format,JSON.stringify(scope)]);
  }
  const facts = filtered.flatMap(g=>g.facts);
  const chapters=summarize(facts,'chapter');
  const topics=summarize(facts);
  if (learning && filtered.length===1) {
    // Only attach a student's own published mistakes. Older frozen snapshots
    // without recipient keys remain readable and never guess a link by title.
    const visible=new Set(filtered[0].row.tasks.filter(t=>t.published).map(t=>t.recipientId));
    const byName=new Map(topics.map(t=>[t.name,t]));
    const byChapter=new Map(chapters.map(t=>[t.name,t]));
    for (const {name,chapter,error,recipientId,lessonId,title,prompt} of facts) {
      if (!error || !recipientId || !visible.has(recipientId) || !title || !prompt) continue;
      for (const bucket of [byName.get(name),byChapter.get(chapter ?? '')]) {
        if (bucket) (bucket.sources ??= []).push({recipientId,title,prompt,lessonId});
      }
    }
  }
  return {
    ...empty, groupId, rule, token, canEdit:group.canPublish, total:filtered.length,
    rows:selected.map(g=>g.row), topics, chapters,
    ...(teacher && !single && action==='ledger' && input.questions===true && {questions:await classQuestions(ctx,groupId)}),
    problems:teacher && !single && action==='ledger' ? missedQuestions(filtered) : [],
    releasableIds:group.canPublish ? filtered.filter(releasable).map(g=>g.row.memberId) : [],
  };
}
