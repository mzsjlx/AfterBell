import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { type AcademicContext, type Input, identifier } from './academic-context';
import { AuthError, digest } from './auth-store';
import { type LessonContext, snapshot } from './lesson-state';
import { writeLesson } from './lesson-write';
import { teacher } from './paper-bank';

class FinishGroupDto {
  @ApiProperty() groupId!:string;
  @ApiProperty() name!:string;
  @ApiProperty() count!:number;
}
class FinishReceiptDto {
  @ApiProperty() approvalId!:string;
  @ApiProperty() lessonId!:string;
  @ApiProperty() teacherId!:string;
  @ApiProperty({enum:['finish']}) kind!:'finish';
  @ApiProperty({enum:['pending','invalid','completed']}) status!:'pending'|'invalid'|'completed';
  @ApiProperty() version!:number;
  @ApiProperty() startedAt!:string;
  @ApiProperty() expiresAt!:string;
  @ApiProperty({required:false}) endedAt?:string;
  @ApiProperty({type:[FinishGroupDto]}) targets!:FinishGroupDto[];
  @ApiProperty() total!:number;
  @ApiProperty() present!:number;
}
export const finishModels=[FinishReceiptDto,FinishGroupDto];
type Scope=Pick<FinishReceiptDto,'lessonId'|'teacherId'|'version'|'startedAt'|'targets'|'total'|'present'>;
type Approval={id:string;scope:Scope;expires_at:Date;payload_digest:string;scope_digest:string;
  valid:boolean;completed?:FinishReceiptDto};
const hash=(data:unknown)=>digest(JSON.stringify(data));
function stale():never {
  throw new AuthError('FINISH_STALE','课堂或预览已变化，请重新核对后下课。',409);
}

// P04 itself authorizes only the original instructor, across every merged
// class. Never persist the raw snapshot, attendance code or student identities.
async function plan(ctx:LessonContext,lessonId:string,groupId:string,current?:Awaited<ReturnType<typeof snapshot>>) {
  const live=current??await snapshot(ctx,lessonId);
  if (live.endedAt) stale();
  if (live.roster.some((person:{status:string})=>person.status==='pending'))
    throw new AuthError('LESSON_CONFLICT','还有补签申请，请先在课堂中处理。',409);
  const {rows}=await ctx.db.query(`SELECT g.group_id AS "groupId",g.assignment_id,a.can_publish,a.xmin::text AS amendment,
      r.snapshot->'group'->>'groupName' AS name,jsonb_array_length(r.snapshot->'students') AS count
    FROM lesson_groups g JOIN lesson_rosters r ON r.lesson_id=g.lesson_id AND r.group_id=g.group_id
    JOIN teaching_assignments a ON a.id=g.assignment_id
    WHERE g.workspace_id=$1 AND g.lesson_id=$2 AND a.member_id=$3 AND g.closed_at IS NULL
    ORDER BY g.group_id`,[ctx.workspaceId,lessonId,ctx.memberId]);
  if (rows.length!==live.groups.length || !rows.some(r=>r.groupId===groupId)) throw new NotFoundException();
  const targets=rows.map(({groupId,name,count})=>({groupId,name,count}));
  const scope:Scope={lessonId,teacherId:ctx.memberId,startedAt:live.startedAt.toISOString(),
    version:live.version,targets,total:live.total,present:live.present};
  return {scope,signature:hash([ctx.workspaceId,scope,rows])};
}

function receipt(row:Approval):FinishReceiptDto {
  return {...row.scope,kind:'finish',approvalId:row.id,expiresAt:row.expires_at.toISOString(),
    status:row.valid?'pending':'invalid'};
}

export async function finish(ctx:AcademicContext,action:string,input:Input,replay?:Input):Promise<FinishReceiptDto> {
  teacher(ctx);
  const reading=action==='finish-receipt',confirming=action==='finish-confirm';
  if (!reading && !confirming && action!=='finish-preview') throw new NotFoundException();
  const fields=reading?['approvalId']:['groupId','lessonId',...(confirming?['approvalId','confirmed']:[])];
  if (Object.keys(input).some(key=>!fields.includes(key)) || (confirming && input.confirmed!==true))
    throw new BadRequestException();
  const groupId=reading?'':identifier(input.groupId);
  const lessonId=reading?'':identifier(input.lessonId);
  const payload=hash(['finish',groupId,lessonId]);
  if (!reading && !confirming && !replay) {
    const {scope,signature}=await plan({...ctx,requestId:lessonId},lessonId,groupId);
    const {rows:[row]}=await ctx.db.query<Approval>(`INSERT INTO agent_approvals
      (workspace_id,member_id,kind,payload_digest,scope_digest,scope,expires_at)
      VALUES($1,$2,'finish',$3,$4,$5,clock_timestamp()+interval '5 minutes')
      RETURNING *, true AS valid`,[ctx.workspaceId,ctx.memberId,payload,signature,scope]);
    return receipt(row);
  }
  const id=identifier(input.approvalId??replay?.approvalId);
  const {rows:[row]}=await ctx.db.query<Approval>(`
    SELECT a.*,a.expires_at>clock_timestamp() AND NOT EXISTS (
      SELECT FROM agent_approvals n WHERE n.workspace_id=a.workspace_id AND n.member_id=a.member_id
        AND n.kind='finish' AND n.scope->>'lessonId'=a.scope->>'lessonId'
        AND n.created_at>=a.created_at AND n.id<>a.id
    ) AS valid,(
      SELECT result FROM agent_actions WHERE workspace_id=$1 AND member_id=$2 AND action='finish-confirm'
        AND result->>'approvalId'=a.id::text LIMIT 1
    ) AS completed FROM agent_approvals a
    WHERE a.workspace_id=$1 AND a.member_id=$2 AND a.kind='finish' AND a.id=$3`,[ctx.workspaceId,ctx.memberId,id]);
  if (!row) throw new NotFoundException();
  if (!reading && row.payload_digest!==payload) stale();
  const lesson={...ctx,requestId:id};
  if (row.completed || reading) {
    const live=await snapshot(lesson,row.scope.lessonId);
    if (row.completed) return row.completed;
    const valid=row.valid && !live.endedAt && live.version===row.scope.version &&
      (await plan(lesson,row.scope.lessonId,row.scope.targets[0].groupId,live)).signature===row.scope_digest;
    return receipt({...row,valid});
  }
  if (!row.valid) stale();
  const {signature}=await plan(lesson,lessonId,groupId);
  if (signature!==row.scope_digest) stale();
  if (!confirming) return receipt(row);

  // Use this immutable approval as the P04 request key even if another
  // device retries with a fresh HTTP request id. The original command
  // rechecks the version under its row lock and applies all P04 invariants.
  const {view}=await writeLesson(lesson,'command',{lessonId,version:row.scope.version,command:'finish'},id,signature);
  if (!view.endedAt || view.id!==lessonId || view.version!==row.scope.version+1) stale();
  return {...receipt(row),status:'completed',endedAt:view.endedAt.toISOString()};
}
