import { BadRequestException, Controller, ForbiddenException, HttpCode, Inject, NotFoundException,
  Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiBody, ApiExtraModels, ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiResponse,
  ApiTags, getSchemaPath } from '@nestjs/swagger';
import type { Request } from 'express';
import { Pool } from 'pg';
import { scope } from './academic-service';
import { AUTH_CONFIG, cookie } from './auth-service';
import { AuthError, AuthStore, csrfFor, matches } from './auth-store';
import type { AuthConfig } from './config';
import { ErrorDto } from './health';
import { privacyChoice, privacyStatus, privateSummary, PrivacyStatusDto, PrivateSummaryDto } from './privacy-service';

@ApiTags('隐私与协议')
@ApiHeader({name:'X-Workspace-Id',required:false,description:'查看账号协议可不选空间。学情同步须指定当前空间。'})
@ApiHeader({name:'X-CSRF-Token',required:true})
@ApiHeader({name:'Idempotency-Key',required:false,description:'切换同步时传入唯一 UUID，原请求重试沿用。'})
@ApiExtraModels(PrivacyStatusDto,PrivateSummaryDto)
@ApiResponse({status:400,type:ErrorDto})
@ApiResponse({status:401,type:ErrorDto})
@ApiResponse({status:403,type:ErrorDto})
@ApiResponse({status:409,type:ErrorDto})
@Controller('auth/privacy')
export class PrivacyController {
  constructor(private readonly pool:Pool,@Inject(AUTH_CONFIG) private readonly config:AuthConfig) {}

  @Post(':action')
  @HttpCode(200)
  @ApiOperation({summary:'本人协议记录、学情同步选择和本人的课次计数',
    description:'status 按 offset 查看历史。choice 要求版本、角色、修订号和明确选择。summary 仅在本人同意后按修订号读取。'})
  @ApiParam({name:'action',enum:['status','choice','summary']})
  @ApiBody({schema:{type:'object',additionalProperties:false,properties:{
    version:{type:'string'},role:{type:'string',enum:['teacher','student']},revision:{type:'integer',minimum:0},
    enabled:{type:'boolean'},offset:{type:'integer',minimum:0},
  }}})
  @ApiOkResponse({schema:{oneOf:[PrivacyStatusDto,PrivateSummaryDto].map(type=>({$ref:getSchemaPath(type)}))}})
  async handle(@Req() req:Request,@Param('action') action:string) {
    if (!['status','choice','summary'].includes(action)) throw new NotFoundException();
    if (req.get('origin')!==this.config.origin) throw new ForbiddenException();
    if (!req.is('application/json') || !req.body || typeof req.body!=='object' || Array.isArray(req.body))
      throw new BadRequestException();
    const token=cookie(req,this.config.origin.startsWith('https://')?'__Host-bell-session':'bell-local-session');
    if (!token) throw new UnauthorizedException();
    if (!matches(req.get('x-csrf-token'),csrfFor(token)))
      throw new AuthError('CSRF_INVALID','登录状态已改变，请刷新后重试。',403);
    const db=await this.pool.connect();
    try {
      await db.query('BEGIN');
      const store=new AuthStore(db);
      const auth=await store.session(token);
      if (!auth) throw new UnauthorizedException();
      const {session}=auth;
      const space=req.get('x-workspace-id');
      const ctx=space?await scope(store,session,space):undefined;
      let result;
      if (action==='status') {
        result=await privacyStatus(db,session.user_id,req.body,ctx);
      } else {
        if (!ctx) throw new ForbiddenException();
        await db.query('SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))',['academics:'+ctx.workspaceId]);
        result=action==='choice'?await privacyChoice(ctx,req.body,req.get('idempotency-key')):
          await privateSummary(ctx,req.body);
      }
      // A live summary on an unattended public PC must never renew idle time.
      if (action==='choice') await db.query('UPDATE sessions SET last_seen_at=clock_timestamp() WHERE id=$1',[session.id]);
      await db.query('COMMIT');
      return result;
    } catch(error) {
      await db.query('ROLLBACK');
      throw error;
    } finally { db.release(); }
  }
}
