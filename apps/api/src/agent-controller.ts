import { Controller, ForbiddenException, HttpCode, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiProperty,
  ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request } from 'express';
import { identifier, Input } from './academic-context';
import { AuthError, digest } from './auth-store';
import { ErrorDto } from './health';
import { WorkspaceAccess } from './workspace-access';
import { agent, agentReads, agentWrites, processJob, start } from './agent-service';
import { finish, finishModels } from './agent-finish';
import { LessonService } from './lesson-service';
import { approval, approvalModels, approvalReads, approvalWrites } from './agent-approval';
import { weekly, weeklyModels, weeklyReads, weeklyWrites } from './agent-weekly';

class AgentRunDto {
  @ApiProperty() id!:string;
  @ApiProperty() groupId!:string;
  @ApiProperty() kind!:string;
  @ApiProperty() prompt!:string;
  @ApiProperty() label!:string;
  @ApiProperty() title!:string;
  @ApiProperty() source!:object;
  @ApiProperty({enum:['running','completed','cancelled','failed']}) state!:string;
  @ApiProperty() mode!:string;
  @ApiProperty() usage!:number;
  @ApiProperty() durationMs!:number;
  @ApiProperty() createdAt!:string;
  @ApiProperty() revision!:number;
  @ApiProperty({type:[Number]}) checked!:number[];
  @ApiProperty({required:false,type:[String]}) checklist?:string[];
  @ApiProperty({required:false}) original?:string;
  @ApiProperty({required:false}) answer?:string;
  @ApiProperty({required:false}) paperId?:string;
  @ApiProperty({required:false}) versionId?:string;
}
class AgentMemoryDto {
  @ApiProperty({required:false}) id?:string;
  @ApiProperty() revision!:number;
  @ApiProperty() body!:string;
}
class AgentContextDto {
  @ApiProperty({type:[Object]}) tools!:object[];
  @ApiProperty({type:[Object]}) groups!:object[];
  @ApiProperty() remaining!:number;
  @ApiProperty() mode!:string;
}
class AgentPageDto {
  @ApiProperty({type:[Object]}) items!:object[];
  @ApiProperty({required:false}) more?:boolean;
  @ApiProperty({required:false}) total?:number;
}
class AgentReceiptDto {
  @ApiProperty({required:false}) id?:string;
  @ApiProperty({required:false}) revision?:number;
}
const reads=['finish-receipt',...agentReads,...approvalReads,...weeklyReads];
const writes=['finish-preview','finish-confirm',...agentWrites,...approvalWrites,...weeklyWrites];
const responses=[AgentRunDto,AgentMemoryDto,AgentContextDto,AgentPageDto,AgentReceiptDto,...approvalModels,...finishModels,...weeklyModels];
const uuid={type:'string',format:'uuid'} as const;
const str={type:'string'} as const;
const num={type:'integer',minimum:0} as const;
const bool={type:'boolean'} as const;
@ApiTags('小铃')
@ApiHeader({name:'X-Workspace-Id',required:true})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'写入必填，重试必须保留原 UUID。'})
@ApiExtraModels(...responses)
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:404,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@ApiResponse({status:429,type:ErrorDto})
@Controller('agent')
export class AgentController {
  constructor(private readonly access:WorkspaceAccess,private readonly lessons:LessonService) {}

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'小铃的课程工具、草稿、审批、记忆与周报',
    description:'context 读取允许的任务，sources 选择来源，start 创建任务，result/history 重查授权。approval-preview 预览后由用户确认，approval-receipt 查询执行结果。'})
  @ApiParam({name:'action',enum:[...reads,...writes]})
  @ApiBody({schema:{type:'object',properties:{groupId:uuid,id:uuid,requestKey:uuid,materialId:uuid,questionId:uuid,
    recipientId:uuid,lessonId:uuid,versionId:uuid,approvalId:uuid,revision:num,kind:str,q:str,limit:num,offset:num,
    prompt:str,body:str,confirmed:bool,checked:{type:'array',items:num},memberIds:{type:'array',items:uuid},
    targets:{type:'array',items:{type:'object',properties:{groupId:uuid,dueAt:str}}},
    timeZone:str,authorized:bool,quota:num,expiresAt:str}}})
  @ApiOkResponse({schema:{oneOf:responses.map(m=>({$ref:getSchemaPath(m)}))}})
  async handle(@Req() req:Request,@Param('action') action:string) {
    const write=writes.includes(action);
    if (!write && !reads.includes(action)) throw new NotFoundException();
    const input=this.access.json(req);
    const run=action.startsWith('finish-')?finish:action.startsWith('approval-')?approval:action.startsWith('weekly-')?weekly:agent;
    const initial=await this.access.authorized(req,write?'write':'read',async ctx=>{
      if (!['teacher','student'].includes(ctx.role)) throw new ForbiddenException();
      if (!write) return {value:await run(ctx,action,input)};
      const key=identifier(req.get('idempotency-key'));
      const args=[ctx.workspaceId,ctx.memberId,key];
      const hash=digest(JSON.stringify([ctx.role,action,input]));
      const {rows:[old]}=await ctx.db.query(`SELECT digest,result FROM agent_actions
        WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`,args);
      if (old) {
        if (old.digest!==hash) throw new AuthError('REQUEST_CONFLICT','请求已处理，请核对操作。',409);
        return {value:await run(ctx,action,input,old.result as Input)};
      }
      const job=action==='start'?await start(ctx,input,key):undefined;
      const value=job?{id:job.id}:await run(ctx,action,input);
      await ctx.db.query(`INSERT INTO agent_actions(workspace_id,member_id,request_key,action,digest,result)
        VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,[...args,action,hash,JSON.stringify(value)]);
      return {value,job};
    },{passive:action==='result' || action==='weekly-list'});
    // Do not notify live watchers until the transaction, including its receipt, commits.
    if (action==='finish-confirm' && 'lessonId' in initial.value && typeof initial.value.lessonId==='string')
      this.lessons.notifyLesson(initial.value.lessonId);
    const job=initial.job;
    if (!job) return initial.value;
    await processJob(job,work=>this.access.authorized(req,'write',work,{passive:true}));
    return this.access.authorized(req,'read',ctx=>agent(ctx,'result',{id:job.id}),{passive:true});
  }
}
