import { Controller, HttpCode, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiResponse,
  ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request } from 'express';
import { identifier } from './academic-context';
import { AuthError, digest } from './auth-store';
import { ErrorDto } from './health';
import { mail, mailReads, mailWrites } from './mail-service';
import { mailModels } from './mail-types';
import { preference, preferenceModels, preferenceReads, preferenceWrites } from './preference-service';
import { research, researchModels, researchReads, researchWrites } from './research-service';
import { WorkspaceAccess } from './workspace-access';

const reads = [...mailReads,...researchReads,...preferenceReads];
const writes = [...mailWrites,...researchWrites,...preferenceWrites];
const responses = [...mailModels,...researchModels,...preferenceModels];
const uuid = { type:'string', format:'uuid' } as const;
const str = { type:'string' } as const;
const num = { type:'integer',minimum:0 } as const;
const bool = { type:'boolean' } as const;

@ApiTags('消息、研学与偏好')
@ApiHeader({name:'X-Workspace-Id',required:true})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'每次写入附带 UUID，原请求重试沿用。'})
@ApiExtraModels(...responses)
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:404,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@Controller('community')
export class CommunityController {
  constructor(private readonly access:WorkspaceAccess) {}

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'会话、定向提醒、实验预约、课后答疑、偏好和反馈',description:[
    'message-feed 返回当前教学班动态。message-post 发布至指定 groupId，附带 parentId 可评论。message-like 按 active 设置点赞，message-remove 删除自己的动态或评论。',
    'message-list 返回可访问班群、联系人与小组。message-detail 从最新一页开始，页内按序号升序。',
    'message-send 可单独发送一张 JPEG 或一条语音，限 512 KiB。message-media 按 room 和 id 读取可见附件。',
    'notifications 可附带可见的班级、课堂及作业通知。focusSeq 定位会话原文所在页，原文不可见时返回空页。',
    'message-preview 读取未交范围，message-remind 携带对应凭据和正文。范围改变返回 409，须重新预览。',
    'research 系列按当前教学班授权，preference 系列按当前空间身份授权。'
  ].join(' ')})
  @ApiParam({name:'action',enum:[...reads,...writes]})
  @ApiBody({schema:{type:'object',properties:{
    groupId:uuid,parentId:uuid,assignmentId:uuid,recipientId:uuid,lessonId:uuid,materialId:uuid,id:uuid,room:str,
    q:str,kind:str,offset:num,limit:num,memberIds:{type:'array',items:uuid,maxItems:49},
    body:str,title:str,shared:bool,alertsOnly:bool,notifications:bool,focusSeq:{type:'integer',minimum:1},
    mediaType:{type:'string',enum:['image/jpeg','audio/webm','audio/ogg','audio/mp4']},
    media:{type:'string',format:'byte',maxLength:699052},
    token:str,readSeq:num,clearSeq:num,pinned:bool,muted:bool,contact:bool,topic:str,
    order:str,url:str,expiresAt:str,revision:num,slots:{type:'array',items:{type:'object',properties:{
      room:str,startsAt:str,endsAt:str,capacity:num}}},anonymous:bool,active:bool,status:str,article:str,
    category:str,reply:str,ticketId:uuid,section:str,message:bool,task:bool,lesson:bool,quietMode:str,quietStart:num,quietEnd:num,
    timeZone:str,density:str,eyeCare:bool
  }}})
  @ApiOkResponse({schema:{oneOf:responses.map(model=>({$ref:getSchemaPath(model)}))}})
  handle(@Req() req:Request,@Param('action') action:string) {
    const write = writes.includes(action);
    if (!write && !reads.includes(action)) throw new NotFoundException();
    const input=this.access.json(req);
    // The home badge and open rooms poll every five seconds. A visible room
    // can also acknowledge an incoming message without a click.
    const passive=['message-feed','message-list','message-detail','message-media','preference-get'].includes(action) ||
      (action==='message-update' && input.readSeq!==undefined &&
        Object.keys(input).every(key=>key==='room' || key==='readSeq'));
    const run=action.startsWith('message-') ? mail : action.startsWith('research-') ? research : preference;
    // A write holds the same exclusive lock used for roster mutations. Paper
    // submissions take its shared counterpart, including during reminder sends.
    return this.access.authorized(req,write?'write':'read',async ctx=>{
      if (!write) return run(ctx,action,input);
      const args=[ctx.workspaceId,ctx.memberId,identifier(req.get('idempotency-key'))];
      const hash=digest(JSON.stringify([ctx.role,action,input]));
      const {rows:[old]}=await ctx.db.query(`SELECT digest,result FROM community_actions
        WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`,args);
      if (old && old.digest!==hash)
        throw new AuthError('REQUEST_CONFLICT','请求已处理，请重新核对本次操作。',409);
      // Re-authorize even when the previous response was lost. Receipts contain
      // only references and counters, not chat, feedback or question content.
      const result=await run(ctx,action,input,old?.result);
      if (!old) await ctx.db.query(`INSERT INTO community_actions
        (workspace_id,member_id,request_key,action,digest,result) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [...args,action,hash,JSON.stringify(result)]);
      if (action==='message-remind' && result && 'sent' in result) return {sent:result.sent};
      return result;
    },{passive});
  }
}
