import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { type AcademicContext as Context, type Input, identifier } from './academic-context';
import { AuthError, digest } from './auth-store';
import { classes, directThread, roomKey, type Class } from './mail-rooms';
import { mail } from './mail-service';
import { object, paper, sources, teacher, text } from './paper-bank';
import { assignment, preview, publish } from './paper-distribution';
import type { PaperDto } from './paper-types';

export const approvalReads = ['approval-receipt'];
export const approvalWrites = ['approval-preview', 'approval-confirm'];
type Kind = 'paper' | 'notice' | 'direct';
type Plan =
  | { kind: 'paper'; versionId: string; targets: { groupId: string; dueAt: string }[] }
  | { kind: 'notice' | 'direct'; groupId: string; memberIds: string[]; body: string };

class ApprovalTargetDto {
  @ApiProperty() groupId!: string;
  @ApiProperty() count!: number;
  @ApiProperty({required:false}) dueAt?: string;
}
class ApprovalReceiptDto {
  @ApiProperty() approvalId!: string;
  @ApiProperty({enum:['paper','direct','notice']}) kind!: Kind;
  @ApiProperty({enum:['pending','completed','invalid']}) status!: 'pending'|'completed'|'invalid';
  @ApiProperty() expiresAt!: string;
  @ApiProperty({type:[ApprovalTargetDto]}) targets!: ApprovalTargetDto[];
  @ApiProperty() total!: number;
  @ApiProperty({required:false}) versionId?: string;
  @ApiProperty({required:false}) revision?: number;
  @ApiProperty({required:false}) assignmentId?: string;
  @ApiProperty({required:false,type:[String]}) memberIds?: string[];
}
export const approvalModels = [ApprovalReceiptDto, ApprovalTargetDto];
type Scope = Pick<ApprovalReceiptDto,'targets'|'total'|'versionId'|'revision'|'memberIds'> & { authority: string };
type RecordRow = {
  id:string; kind:Kind; payload_digest:string; scope_digest:string; scope:Scope;
  expires_at:Date; valid:boolean; completed?:ApprovalReceiptDto;
};
const fingerprint = (value:unknown) => digest(JSON.stringify(value));
function stale():never {
  throw new AuthError('APPROVAL_STALE','内容、名单、权限或有效期已变化，请重新预览。',409);
}
function only(input:Input, fields:string[]) {
  if (Object.keys(input).some(key => !fields.includes(key))) throw new BadRequestException();
}
function parse(input:Input, confirming:boolean):Plan {
  const {kind}=input;
  const common=confirming ? ['kind','confirmed','approvalId'] : ['kind'];
  if (kind==='paper') {
    only(input,[...common,'versionId','targets']);
    if (!Array.isArray(input.targets) || !input.targets.length || input.targets.length>50) throw new BadRequestException();
    return {kind,versionId:identifier(input.versionId),targets:input.targets.map(row=>{
      const item=object(row);
      only(item,['groupId','dueAt']);
      return {groupId:identifier(item.groupId),dueAt:text(item.dueAt,40,true)};
    })};
  }
  if (kind!=='notice' && kind!=='direct') throw new BadRequestException();
  only(input,[...common,'groupId','body',...(kind==='direct'?['memberIds']:[])]);
  const memberIds:string[]=[];
  if (kind==='direct') {
    if (!Array.isArray(input.memberIds) || !input.memberIds.length) throw new BadRequestException();
    memberIds.push(...input.memberIds.map(identifier));
    if (new Set(memberIds).size!==memberIds.length) throw new BadRequestException();
  }
  return {kind,groupId:identifier(input.groupId),body:text(input.body,2000,true),memberIds};
}

function allowed(groups:Map<string,Class>, id:string) {
  const group=groups.get(id);
  if (!group?.me.publish) throw new ForbiddenException();
  return group;
}
// Include the actual assignment link. Rejoining the same class under the
// same account cannot re-enable an old preview or its delivery receipt.
function authority(groups:Map<string,Class>,targets:ApprovalTargetDto[]) {
  return fingerprint(targets.map(({groupId})=>[groupId,allowed(groups,groupId).me.link]));
}
// A teacher may lose and regain publication rights without changing assignment
// ID. Row versions bind only a pending, five-minute preview to that grant.
// Completed receipts use the stable authority above, including after restore.
async function permissionVersions(ctx:Context,groups:Map<string,Class>,targets:ApprovalTargetDto[],draft?:PaperDto) {
  const links=targets.map(t=>allowed(groups,t.groupId).me.link);
  const {rows}=await ctx.db.query(`SELECT id,xmin::text AS version FROM teaching_assignments
    WHERE workspace_id=$1 AND member_id=$2 AND id=ANY($3::uuid[]) AND can_publish
      AND status='approved' AND ended_at IS NULL ORDER BY id`,[ctx.workspaceId,ctx.memberId,links]);
  if (rows.length!==links.length) throw new ForbiddenException();
  if (!draft?.materials.length) return rows;
  // A manually authored paper needs quiz permission. Only a source actually
  // used to generate this paper through the assistant needs retrieval too.
  const grants=await ctx.db.query(`SELECT g.id,g.xmin::text AS version,g.updated_at,g.retrieve,
      EXISTS (SELECT FROM agent_runs r WHERE r.workspace_id=$1 AND r.member_id=$2 AND r.kind='quiz'
       AND r.state='completed' AND r.output->>'paperId'=$3 AND r.group_id=g.group_id
       AND r.source->>'materialId'=g.material_id::text) AS generated
    FROM unnest($4::uuid[],$5::uuid[]) AS refs(material_id,group_id)
    JOIN resource_grants g ON g.workspace_id=$1 AND g.material_id=refs.material_id
      AND g.group_id IS NOT DISTINCT FROM refs.group_id AND g.active AND g.quiz ORDER BY g.id`,
    [ctx.workspaceId,ctx.memberId,draft.paperId,draft.materials.map(m=>m.id),draft.materials.map(m=>m.groupId??null)]);
  if (grants.rows.length!==draft.materials.length || grants.rows.some(g=>g.generated&&!g.retrieve))
    throw new ForbiddenException();
  return [rows,grants.rows];
}
async function plan(ctx:Context,input:Plan,groups:Map<string,Class>) {
  if (input.kind==='paper') {
    // P07 validates every source, version, target and current enrollment.
    const {token,targets:raw,total}=await preview(ctx,input);
    const targets=raw.map(({groupId,dueAt,count})=>({groupId,dueAt,count}));
    const draft=await paper(ctx,input.versionId,true);
    const {revision}=draft;
    const scope:Scope={targets,total,versionId:input.versionId,revision,authority:authority(groups,targets)};
    return {scope,token,hash:fingerprint([scope,token,await permissionVersions(ctx,groups,targets,draft)])};
  }
  const group=allowed(groups,input.groupId);
  const recipients=input.kind==='notice'
    ? [...group.people.values()].filter(p=>p.memberId!==ctx.memberId).sort((a,b)=>a.link.localeCompare(b.link))
    : input.memberIds.map(id=>{
      const p=group.people.get(id);
      if (p?.role!=='student') throw new NotFoundException();
      return p;
    });
  if (!recipients.length) stale();
  const targets=[{groupId:group.id,count:recipients.length}];
  const scope:Scope={targets,total:recipients.length,authority:authority(groups,targets),
    ...(input.kind==='direct' && {memberIds:input.memberIds})};
  return {scope,hash:fingerprint([scope,group.label,recipients.map(p=>[p.memberId,p.link,p.name]),
    await permissionVersions(ctx,groups,targets)])};
}

function receipt(row:RecordRow):ApprovalReceiptDto {
  const {authority:_,...scope}=row.scope;
  return {approvalId:row.id,kind:row.kind,expiresAt:row.expires_at.toISOString(),
    status:row.valid?'pending':'invalid',...scope};
}
async function lookup(ctx:Context,id:string):Promise<RecordRow> {
  // The controller holds the workspace lock and records the result in this
  // same transaction. Look up by approval too, even with a fresh request key.
  const {rows:[row]}=await ctx.db.query<RecordRow>(`
    SELECT a.*, a.expires_at>clock_timestamp() AND NOT EXISTS(
      SELECT FROM agent_approvals n WHERE n.workspace_id=a.workspace_id AND n.member_id=a.member_id
        AND n.kind=a.kind AND n.created_at>=a.created_at AND n.id<>a.id
    ) AS valid, (
      SELECT result FROM agent_actions WHERE workspace_id=$1 AND member_id=$2
        AND action='approval-confirm' AND result->>'approvalId'=a.id::text LIMIT 1
    ) AS completed FROM agent_approvals a WHERE a.workspace_id=$1 AND a.member_id=$2 AND a.id=$3
      AND a.kind IN ('paper','notice','direct')`,
    [ctx.workspaceId,ctx.memberId,id]);
  if (!row) throw new NotFoundException();
  return row;
}

export async function approval(ctx:Context,action:string,input:Input,replay?:Input):Promise<ApprovalReceiptDto> {
  teacher(ctx);
  if (![...approvalReads,...approvalWrites].includes(action)) throw new NotFoundException();
  const reading=action==='approval-receipt',confirming=action==='approval-confirm';
  if (reading) only(input,['approvalId']);
  if (confirming && input.confirmed!==true) throw new BadRequestException();
  const request=reading?null:parse(input,confirming);
  const groups=await classes(ctx);
  if (request && !confirming && !replay) {
    const {scope,hash}=await plan(ctx,request,groups);
    const {rows:[row]}=await ctx.db.query<RecordRow>(`
      INSERT INTO agent_approvals(workspace_id,member_id,kind,payload_digest,scope_digest,scope,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb,clock_timestamp()+interval '5 minutes') RETURNING *, true AS valid`,
      [ctx.workspaceId,ctx.memberId,request.kind,fingerprint(request),hash,JSON.stringify(scope)]);
    return receipt(row);
  }
  const row=await lookup(ctx,identifier(input.approvalId??replay?.approvalId));
  if (request && row.payload_digest!==fingerprint(request)) stale();
  if (row.scope.authority!==authority(groups,row.scope.targets)) throw new ForbiddenException();
  if (row.completed || !request) {
    if (row.scope.versionId) await sources(ctx,{...await paper(ctx,row.scope.versionId,true)});
    if (row.kind==='direct' && row.scope.memberIds?.some(id=>
      groups.get(row.scope.targets[0].groupId)?.people.get(id)?.role!=='student')) throw new ForbiddenException();
    if (row.completed) return row.completed;
    if (row.valid) {
      // A receipt query has no message body. Rebuild only the authorization
      // and roster plan from the recorded scope, never a send request.
      const previous:Plan=row.kind==='paper'
        ? {kind:'paper',versionId:row.scope.versionId!,targets:row.scope.targets.map(t=>({groupId:t.groupId,dueAt:t.dueAt!}))}
        : {kind:row.kind,groupId:row.scope.targets[0].groupId,memberIds:row.scope.memberIds??[],body:''};
      try { row.valid=row.scope_digest===(await plan(ctx,previous,groups)).hash; }
      catch(e) {
        if (!(e instanceof AuthError) || e.getStatus()!==409) throw e;
        row.valid=false;
      }
    }
    return receipt(row);
  }
  if (!row.valid) stale();
  const {scope,hash,token}=await plan(ctx,request,groups);
  if (row.scope_digest!==hash) stale();
  if (!confirming) return receipt(row);
  const result=receipt(row);
  if (request.kind==='paper') {
    const id=await publish(ctx,{...request,token});
    const actual=await assignment(ctx,id);
    if (actual.total!==scope.total || actual.targets.length!==scope.targets.length ||
      scope.targets.some(t=>!actual.targets.some(a=>a.groupId===t.groupId && a.count===t.count &&
        new Date(a.dueAt).getTime()===Date.parse(t.dueAt!)))) stale();
    result.assignmentId=id;
  } else {
    const group=allowed(groups,request.groupId);
    const threads=request.kind==='notice' ? [digest('class/'+group.id)] :
      request.memberIds.map(id=>directThread(group,group.people.get(id)!));
    for (const thread of threads) {
      await mail(ctx,'message-send',{room:roomKey(thread,group),body:request.body,
        kind:request.kind==='notice'?'notice':'text'});
    }
  }
  return {...result,status:'completed'};
}
