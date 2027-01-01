import type { AcademicContext } from './academic-context';
import { digest } from './auth-store';
import { calculate, canConfirm, percent, sample, summarize, type TopicFact } from './grade-ledger-math';
import type { LedgerGroupDto, LedgerHistoryDto, LedgerRowDto, LedgerRuleDto, LedgerScoresDto,
  LedgerSourceDto, LedgerTaskDto, LedgerValuesDto } from './grade-ledger-types';

type Person = { memberId: string; name: string; number: string; enrollment: string; classId:string|null; nameIndex:string };
type Source = { id: string; enrollment: string; fields: LedgerSourceDto; facts: TopicFact[] };
type Rule = { id: string | null; rule: LedgerRuleDto };
export type GradeSnapshot = {
  enrollment: string;
  previousId: string | null;
  sourceId: string;
  source: LedgerSourceDto;
  facts: TopicFact[];
  rule: LedgerRuleDto;
  scores: LedgerScoresDto;
};
type Prior = Pick<LedgerHistoryDto, 'revision' | 'status' | 'teacher' | 'reason' | 'createdAt'> &
  { id: string; ruleId: string | null; snapshot: GradeSnapshot };
export type StudentGrade = {
  row: LedgerRowDto;
  previous?: Prior;
  revision: number;
  facts: TopicFact[];
  latest: Source;
  effective: Rule;
};

export async function groupsFor(ctx: AcademicContext): Promise<LedgerGroupDto[]> {
  const { rows } = await ctx.db.query(`SELECT g.id,g.name,c.name AS course,t.name AS term,
    coalesce(a.can_publish,false) AS "canPublish"
    FROM teaching_groups g JOIN course_offerings o ON o.id=g.offering_id
    JOIN courses c ON c.id=o.course_id JOIN terms t ON t.id=o.term_id
    LEFT JOIN teaching_assignments a ON $3='teacher' AND a.group_id=g.id AND a.member_id=$2
        AND a.status='approved' AND a.started_at<=now() AND a.ended_at IS NULL
    WHERE g.workspace_id=$1 AND (a.id IS NOT NULL OR ($3='student' AND EXISTS (
      SELECT FROM enrollments e WHERE e.group_id=g.id AND e.member_id=$2 AND e.started_at<=now() AND e.ended_at IS NULL)))
    ORDER BY ((now() AT TIME ZONE 'Asia/Shanghai')::date BETWEEN t.starts_on AND t.ends_on) DESC,
      t.starts_on DESC, c.name, g.name, g.id`, [ctx.workspaceId,ctx.memberId,ctx.role]);
  return rows;
}

async function latestRule(ctx: AcademicContext, groupId: string): Promise<Rule> {
  if (ctx.role !== 'teacher') return { id:null, rule:sample };
  const result = await ctx.db.query(`SELECT id, revision, weights, created_at AS "createdAt" FROM grade_rules
    WHERE workspace_id=$1 AND group_id=$2 ORDER BY revision DESC LIMIT 1`, [ctx.workspaceId,groupId]);
  const row = result.rows[0];
  if (!row) return { id:null, rule:sample };
  return { id:row.id, rule:{revision:row.revision, weights:row.weights, createdAt:row.createdAt.toISOString()} };
}

function initialData() {
  return {
    ids: [] as unknown[], facts: [] as TopicFact[], bonus: 0,
    bonuses: [] as LedgerSourceDto['bonuses'], tasks: [] as LedgerTaskDto[],
  };
}

type SourceData = ReturnType<typeof initialData>;
function sourceFor(data: SourceData, enrollment: string, previous?: LedgerValuesDto): Source {
  const { bonuses, bonus, tasks, facts } = data;
  const missing = new Set(previous?.missingIds ?? []);
  const fields = {
    topics:summarize(facts), bonuses, bonus, tasks,
    values:{
      classroom:previous?.classroom ?? null, test:previous?.test ?? null, exam:previous?.exam ?? null,
      missingIds:tasks.filter(t => t.canMarkMissing && missing.has(t.recipientId)).map(t => t.recipientId),
    },
  };
  return { id:digest(JSON.stringify([enrollment,data.ids])), fields, facts, enrollment };
}

// Batch reads scoped to the current enrollment. One latest submission and one
// latest review per recipient; an earlier attempt never contributes twice.
async function populate(ctx: AcademicContext, groupId: string, data: Map<string,SourceData>) {
  const args = [ctx.workspaceId, groupId, [...data.keys()]];
  const tasks = await ctx.db.query(`
    SELECT r.id AS "recipientId",r.enrollment_id,a.id AS "assignmentId",v.lesson_id AS "lessonId",v.title,v.id AS "versionId",r.exception,s.attempt,
      s.late,s.created_at AS "submittedAt",z.id AS "reviewId",z.state,z.score,
      CASE WHEN z.state IN ('confirmed','published','corrected') THEN z.marks ELSE '[]'::jsonb END AS marks,
      s.id IS NULL AND r.exception<>'requested' AND statement_timestamp()>=COALESCE(r.extra_until,
        LEAST(t.due_at,CASE WHEN v.minutes>0 THEN r.started_at+v.minutes*interval '1 minute' END)) AS "canMarkMissing"
    FROM assignment_recipients r JOIN assignment_targets t ON t.id=r.target_id
    JOIN assignments a ON a.id=t.assignment_id JOIN paper_versions v ON v.id=a.version_id
    LEFT JOIN LATERAL (SELECT id,attempt,late,created_at FROM submission_attempts
      WHERE workspace_id=r.workspace_id AND recipient_id=r.id ORDER BY attempt DESC LIMIT 1) s ON true
    LEFT JOIN LATERAL (SELECT id,state,score,marks FROM reviews
      WHERE workspace_id=r.workspace_id AND submission_id=s.id ORDER BY revision DESC LIMIT 1) z ON true
    WHERE r.workspace_id=$1 AND t.group_id=$2 AND r.enrollment_id=ANY($3::uuid[])
    ORDER BY t.created_at DESC,r.id`, args);
  const versions = [...new Set(tasks.rows.map(row => row.versionId))];
  const questions = await ctx.db.query(`SELECT version_id,question_id,(content->>'points')::int AS points,
    content->>'knowledge' AS knowledge, content->>'chapter' AS chapter, position,
    left(content->>'prompt',100) AS prompt FROM question_versions WHERE workspace_id=$1
    AND version_id=ANY($2::uuid[]) ORDER BY version_id,position`, [ctx.workspaceId, versions]);
  const totals = new Map<string,number>();
  const byId = new Map<string,{
    points:number;knowledge:string|null;chapter:string|null;position:number;prompt:string;
  }>();
  for (const q of questions.rows) {
    totals.set(q.version_id,(totals.get(q.version_id) ?? 0)+q.points);
    byId.set(q.version_id+':'+q.question_id,q);
  }
  for (const task of tasks.rows) {
    const { recipientId,title,attempt,late,submittedAt,canMarkMissing,reviewId,state,versionId } = task;
    const target = data.get(task.enrollment_id)!;
    const published = state === 'published' || state === 'corrected';
    const max = totals.get(versionId);
    const score = max && (published || state === 'confirmed') && task.score !== null
      ? percent(Number(task.score),max) : null;
    target.ids.push([recipientId,versionId,attempt,reviewId,task.exception,canMarkMissing]);
    // A return reopens the task. Keep its attempt number for history, but only
    // a new submission can count towards completion again.
    const returned = state === 'returned';
    target.tasks.push({ recipientId,assignmentId:task.assignmentId,title,attempt:attempt ?? 0,late:!returned && !!late,published,
      ...(returned && {returned:true}),submittedAt:returned ? null : submittedAt?.toISOString() ?? null,
      canMarkMissing,score });
    for (const mark of task.marks) {
      const q = byId.get(versionId+':'+mark.questionId);
      if (q && typeof mark.points === 'number') {
        target.facts.push({
          name:q.knowledge ?? '',chapter:q.chapter ?? '',percent:percent(mark.points,q.points),error:mark.points<q.points,
          recipientId,lessonId:task.lessonId,
          questionKey:versionId+':'+mark.questionId,title:title+' · 第 '+q.position+' 题',prompt:q.prompt,
        });
      }
    }
  }

  // A merged lesson applies once within each participating class. Sum the
  // signed ledger entries, including reversals, never the final response too.
  const bonus = await ctx.db.query(`SELECT e.id AS enrollment,sc.id,sc.lesson_id AS "lessonId",sc.delta,
      sc.created_at AS "createdAt",a.round,a.kind,a.prompt
    FROM score_entries sc JOIN responses r ON r.id=sc.response_id
    JOIN activities a ON a.id=r.activity_id JOIN lessons l ON l.id=sc.lesson_id
    JOIN lesson_groups g ON g.lesson_id=l.id AND g.group_id=$2
    JOIN enrollments e ON e.member_id=r.member_id AND e.group_id=g.group_id AND e.started_at<=l.started_at
    WHERE sc.workspace_id=$1 AND e.id=ANY($3::uuid[]) ORDER BY sc.created_at DESC,sc.id`,args);
  for (const row of bonus.rows) {
    const target = data.get(row.enrollment)!;
    target.ids.push(row.id);
    target.bonus += row.delta;
    const title = '第 '+row.round+' 轮 · '+(row.prompt || (row.kind==='hand' ? '举手与点名' : '课堂互动'));
    target.bonuses.push({lessonId:row.lessonId,title,delta:row.delta,createdAt:row.createdAt.toISOString()});
  }
}

export const publicGrade = (status?: string) => status==='published' || status==='corrected';

export async function loadLedger(ctx: AcademicContext, groupId: string) {
  const teacher = ctx.role==='teacher';
  const current = await latestRule(ctx,groupId);
  const students = await ctx.db.query<Person>(`SELECT e.id AS enrollment,d.member_id AS "memberId",d.name,d.number,
      cm.class_id AS "classId", row_number() OVER (ORDER BY d.name,d.number,d.member_id) AS "nameIndex"
    FROM enrollments e JOIN academic_directory() d ON d.member_id=e.member_id AND d.role='student'
    LEFT JOIN class_members cm ON cm.member_id=d.member_id AND cm.workspace_id=e.workspace_id
      AND cm.ended_at IS NULL AND cm.started_at<=now()
    WHERE e.workspace_id=$1 AND e.group_id=$2 AND e.started_at<=now() AND e.ended_at IS NULL
      AND ($3::uuid IS NULL OR e.member_id=$3) ORDER BY d.number,d.member_id`,
    [ctx.workspaceId,groupId,teacher ? null : ctx.memberId]);
  const sources = new Map(students.rows.map(person => [person.enrollment,initialData()]));
  if (teacher && sources.size) await populate(ctx,groupId,sources);

  const records = await ctx.db.query<Prior & {memberId:string}>(`SELECT g.id,g.member_id AS "memberId",g.revision,
      g.rule_id AS "ruleId",g.snapshot,g.status,g.reason,g.created_at AS "createdAt",
      coalesce(d.name,'原授课教师') AS teacher
    FROM grade_records g LEFT JOIN academic_directory() d ON d.member_id=g.teacher_id AND d.role='teacher'
    WHERE g.workspace_id=$1 AND g.group_id=$2 AND g.member_id=ANY($3::uuid[])
      AND ($4 OR g.status IN ('published','corrected')) ORDER BY g.revision`,
    [ctx.workspaceId,groupId,students.rows.map(s=>s.memberId),teacher]);
  const history = new Map<string,Prior[]>();
  const revisions = new Map<string,number>();
  for (const record of records.rows) {
    const all = history.get(record.snapshot.enrollment) ?? [];
    all.push(record);
    history.set(record.snapshot.enrollment,all);
    revisions.set(record.memberId,record.revision);
  }

  const grades = new Map<string,StudentGrade>();
  const fingerprints = [];
  for (const {enrollment,memberId,name,number,classId} of students.rows) {
    const logs = history.get(enrollment) ?? [];
    const previous = logs.at(-1);
    if (!teacher && !previous) continue;
    const revision = revisions.get(memberId) ?? 0;
    const latest = sourceFor(sources.get(enrollment)!,enrollment,previous?.snapshot.source.values);
    const frozen = previous && publicGrade(previous.status) ? previous.snapshot : null;
    const effective = frozen ? {id:previous!.ruleId, rule:frozen.rule} : current;
    const source = frozen?.source ?? latest.fields;
    const stale = teacher && !!previous && (previous.snapshot.sourceId!==latest.id || previous.ruleId!==effective.id);
    const row: LedgerRowDto = {
      memberId,name,number,...source,rule:effective.rule,status:previous?.status ?? 'estimated',
      scores:frozen?.scores ?? calculate(effective.rule,source),
      ready:teacher && canConfirm(effective.rule,source), stale,
      history:logs.map(({revision,status,teacher,reason,createdAt,snapshot}):LedgerHistoryDto =>
        ({revision,status,teacher,reason,createdAt,rule:snapshot.rule,scores:snapshot.scores})),
      ...(teacher && frozen ? {current:latest.fields} : {}),
    };
    grades.set(memberId,{row,previous,revision,facts:frozen?.facts ?? latest.facts,latest,effective});
    fingerprints.push([enrollment,memberId,name,number,revision,latest.id,classId]);
  }
  // This token is independent of page, member filter and text query. Bind it to
  // an individual teacher and every current source to catch a concurrent change.
  const token = teacher ? digest(JSON.stringify([ctx.workspaceId,ctx.memberId,groupId,current.id,fingerprints])) : '';
  return { grades,token,people:students.rows,rule:teacher ? current.rule : grades.get(ctx.memberId)?.row.rule ?? sample };
}
