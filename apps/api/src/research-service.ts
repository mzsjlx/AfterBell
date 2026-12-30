import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { type AcademicContext, identifier, type Input, page } from './academic-context';
import { groupChoices, optionalId } from './material-read';
import { createProject, projects, resource, reserve } from './research-projects';
import { questions, discuss } from './research-questions';
import { ResearchPageDto, ResearchReceiptDto, ResearchResourceDto } from './research-types';

export const researchReads=['research-projects','research-resource','research-questions'];
export const researchWrites=['research-create','research-book','research-cancel','research-post',
  'research-vote','research-answer','research-feedback'];
export const researchModels=[ResearchPageDto,ResearchResourceDto,ResearchReceiptDto];

export type ResearchScope = {
  groupId:string;
  lessonId:string|null;
  enrollment:string|null;
  canPublish:boolean;
};

export async function research(ctx:AcademicContext,action:string,input:Input,replay?:Record<string,unknown>) {
  if (ctx.role!=='teacher' && ctx.role!=='student') throw new ForbiddenException();
  const student=ctx.role==='student';
  const list=action==='research-projects'||action==='research-questions';
  const group=optionalId(input.groupId);
  const lessonId=optionalId(input.lessonId);
  let groups=await groupChoices(ctx);
  if (lessonId) {
    if (action!=='research-questions' && action!=='research-post') throw new BadRequestException();
    const allowed=await ctx.db.query(`SELECT g.group_id FROM lesson_groups g JOIN lessons l ON g.lesson_id=l.id
      JOIN teaching_assignments a ON a.id=g.assignment_id
      WHERE l.workspace_id=$1 AND l.id=$2 AND l.ended_at IS NOT NULL AND
      (CASE WHEN $4 THEN EXISTS (SELECT FROM lesson_members lm JOIN enrollments e ON e.member_id=lm.member_id
         WHERE lm.lesson_id=l.id AND lm.member_id=$3 AND e.group_id=g.group_id AND e.ended_at IS NULL
         AND e.started_at<=l.started_at)
       ELSE l.teacher_id=$3 AND a.member_id=$3 AND a.ended_at IS NULL AND a.status='approved' END)`,
      [ctx.workspaceId,lessonId,ctx.memberId,student]);
    groups=groups.filter(g=>allowed.rows.some(r=>r.group_id===g.id));
    if (!groups.length) throw new NotFoundException();
  }
  const groupId=group ?? (list && !input.id ? groups[0]?.id : null);
  const result:ResearchPageDto={groups,groupId:groupId??null,questions:[],projects:[],topics:[],total:0,
    serverTime:new Date().toISOString()};
  if (!groupId) {
    if (list && !input.id) return result;
    throw new BadRequestException();
  }
  const target=groups.find(g=>g.id===groupId);
  if (!target) throw new NotFoundException();
  const enrollment=student ? (await ctx.db.query(`SELECT id FROM enrollments WHERE workspace_id=$1 AND member_id=$2
    AND group_id=$3 AND started_at<=now() AND ended_at IS NULL`,[ctx.workspaceId,ctx.memberId,groupId])).rows[0]?.id : null;
  if (student && !enrollment) throw new NotFoundException();
  const scope:ResearchScope={groupId,lessonId,enrollment,canPublish:target.canPublish};
  if (list) {
    const params={...input,...page(input)};
    return {...result,...(action==='research-projects'
      ? await projects(ctx,scope,params) : await questions(ctx,scope,params))};
  }
  if (action==='research-resource') return resource(ctx,scope,identifier(input.id));
  if (action==='research-create' || action==='research-answer') {
    if (student || !scope.canPublish) throw new ForbiddenException();
  } else if (!student) throw new ForbiddenException();

  if (action==='research-create') return createProject(ctx,scope,input,replay);
  if (action==='research-book' || action==='research-cancel')
    return reserve(ctx,scope,action,input,replay);
  if (!researchWrites.includes(action)) throw new NotFoundException();
  return discuss(ctx,scope,action,input,replay);
}
