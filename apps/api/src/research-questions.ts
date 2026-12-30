import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { type AcademicContext, identifier, type Input, label } from './academic-context';
import { optionalId } from './material-read';
import { conflict, flag, text } from './paper-bank';
import { questionKinds } from './research-types';
import type { ResearchScope } from './research-service';

// The feed and every direct action share the same class and lesson boundary.
// An old enrollment never regains authorship or historical lesson access.
const permitted=`FROM research_questions q
  WHERE q.workspace_id=$1 AND q.group_id=$2 AND ($3::uuid IS NULL OR q.id=$3)
  AND (q.lesson_id IS NULL OR EXISTS(
    SELECT FROM lessons l JOIN lesson_groups lg ON lg.lesson_id=l.id AND lg.group_id=q.group_id
    JOIN teaching_assignments a ON a.id=lg.assignment_id
    WHERE l.id=q.lesson_id AND l.ended_at IS NOT NULL AND
    (CASE WHEN $4::uuid IS NULL THEN l.teacher_id=$5 AND a.member_id=$5 AND a.ended_at IS NULL AND a.status='approved'
      ELSE EXISTS(SELECT FROM lesson_members lm JOIN enrollments e ON e.member_id=lm.member_id
        WHERE lm.lesson_id=l.id AND lm.member_id=$5 AND e.id=$4 AND e.started_at<=l.started_at) END)))`;

export async function questions(ctx:AcademicContext,scope:ResearchScope,input:Input) {
  const id=optionalId(input.id);
  const kind=input.kind||'';
  const topic=input.topic?label(input.topic,80):'';
  const order=input.order||'latest';
  if (!['latest','hot','waiting','confused','solved','mine','answered'].some(key=>key===order) ||
    kind && !questionKinds.some(k=>k===kind)) throw new BadRequestException();
  // Explicit projection keeps author identifiers, student numbers, enrollment
  // IDs, and private feedback provenance out of the response and search index.
  const result=await ctx.db.query(`WITH relevant AS (
    SELECT q.id,q.body,q.topic,q.kind,q.created_at,q.anonymous,q.member_id,q.enrollment_id
    ${permitted} AND ($6::uuid IS NULL OR q.lesson_id=$6)
  ), visible AS (
    SELECT q.id,q.body,q.topic,q.kind,q.created_at AS "createdAt",q.anonymous,
      CASE WHEN q.anonymous THEN '匿名同学' ELSE coalesce(d.name,'同学') END AS author,
      coalesce(q.enrollment_id=$4,false) AS mine,v.votes,v.voted,
      coalesce(r.revision,0) AS revision,coalesce(a.body,'') AS answer,
      CASE WHEN a.id IS NULL THEN '' ELSE coalesce(t.name,'教师') END AS teacher,
      CASE WHEN r.kind='answer' THEN 'answered' ELSE coalesce(r.kind,'waiting') END AS status
    FROM relevant q
    LEFT JOIN academic_directory() d ON d.member_id=q.member_id AND d.role='student' AND NOT q.anonymous
    LEFT JOIN LATERAL (SELECT count(*)::int AS votes,coalesce(bool_or(member_id=$5),false) AS voted
      FROM research_votes WHERE question_id=q.id AND workspace_id=$1 AND active) v ON true
    LEFT JOIN LATERAL (SELECT revision,kind FROM research_responses WHERE question_id=q.id AND workspace_id=$1
      ORDER BY revision DESC LIMIT 1) r ON true
    LEFT JOIN LATERAL (SELECT id,member_id,body FROM research_responses WHERE question_id=q.id AND workspace_id=$1
      AND kind='answer' ORDER BY revision DESC LIMIT 1) a ON true
    LEFT JOIN academic_directory() t ON t.member_id=a.member_id AND t.role='teacher'
  ), filtered AS (
    SELECT * FROM visible WHERE ($7='' OR kind=$7) AND ($8='' OR topic=$8)
      AND strpos(lower(concat_ws(' ',body,answer,topic)),lower($9))>0
      AND ($10 IN ('latest','hot') OR status=$10 OR ($10='mine' AND mine))
  ) SELECT (SELECT count(*)::int FROM filtered) AS total,
    ARRAY(SELECT DISTINCT topic FROM relevant ORDER BY topic) AS topics,
    ARRAY(SELECT row_to_json(f) FROM filtered f ORDER BY CASE WHEN $10='hot' THEN votes END DESC,
      "createdAt" DESC,id LIMIT $11 OFFSET $12) AS questions`,
    [ctx.workspaceId,scope.groupId,id,scope.enrollment,ctx.memberId,scope.lessonId,
      kind,topic,input.q,order,input.limit,input.offset]);
  if (id && !result.rows[0].questions.length) throw new NotFoundException();
  return result.rows[0];
}

export async function discuss(ctx:AcademicContext,scope:ResearchScope,action:string,input:Input,replay?:Record<string,unknown>) {
  const {workspaceId,memberId,db}=ctx;
  const {groupId,enrollment,lessonId}=scope;
  const post=action==='research-post';
  if (post && !replay) {
    const body=text(input.body,3000,true).trim();
    const topic=label(input.topic,80);
    if (!questionKinds.some(k=>k===input.kind)) throw new BadRequestException();
    const result=await db.query(`INSERT INTO research_questions
      (workspace_id,group_id,member_id,enrollment_id,lesson_id,body,topic,kind,anonymous)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [workspaceId,groupId,memberId,enrollment,lessonId,body,topic,input.kind,flag(input.anonymous??false)]);
    return {id:result.rows[0].id};
  }
  const id=identifier(post?replay?.id:input.id);
  const question=(await db.query(`SELECT q.enrollment_id,
    (SELECT max(revision) FROM research_responses WHERE workspace_id=$1 AND question_id=q.id) AS revision
    ${permitted}`,[workspaceId,groupId,id,enrollment,memberId])).rows[0];
  if (!question) throw new NotFoundException();
  if ((post || action==='research-feedback') && question.enrollment_id!==enrollment) throw new ForbiddenException();
  if (replay) return {id};
  if (action==='research-vote') {
    await db.query(`INSERT INTO research_votes(workspace_id,question_id,member_id,active) VALUES($1,$2,$3,$4)
      ON CONFLICT(workspace_id,question_id,member_id) DO UPDATE SET active=excluded.active`,
      [workspaceId,id,memberId,flag(input.active)]);
    return {id};
  }
  const revision=question.revision??0;
  if (revision!==input.revision) conflict('解答或反馈已变化，请刷新后重新核对。');
  const replying=action==='research-answer';
  const status=replying?'answer':input.status;
  if (!replying && (!revision || (status!=='solved' && status!=='confused'))) throw new BadRequestException();
  const body=replying?text(input.body,4000,true).trim():'';
  await db.query(`INSERT INTO research_responses(workspace_id,question_id,member_id,revision,kind,body)
    VALUES($1,$2,$3,$4,$5,$6)`,[workspaceId,id,memberId,revision+1,status,body]);
  return {id};
}
