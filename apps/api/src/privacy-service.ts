import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import type { PoolClient } from 'pg';
import { identifier, numberIn, type AcademicContext, type Input } from './academic-context';
import { AuthError } from './auth-store';
import { allowed } from './lesson-state';

// One immutable edition contains both policy and terms. Legacy clients only
// showed the trial notice. Never infer acceptance of the new edition for them.
export const trialVersion='trial-v2';
export async function acceptTrial(db:PoolClient,userId:string,version:unknown='trial-v1') {
  if (version!=='trial-v1' && version!==trialVersion) throw new BadRequestException();
  await db.query(`INSERT INTO user_consents(user_id,version) VALUES ($1,$2)
    ON CONFLICT(user_id,version) DO NOTHING`,[userId,version]);
}

class EditionDto {
  @ApiProperty() version!:string;
  @ApiProperty() createdAt!:string;
}

class ChoiceDto extends EditionDto {
  @ApiProperty() enabled!:boolean;
  @ApiProperty() revision!:number;
}

export class PrivacyStatusDto {
  @ApiProperty() version!:string;
  @ApiProperty({type:[EditionDto]}) accepted!:EditionDto[];
  @ApiProperty() available!:boolean;
  @ApiProperty() enabled!:boolean;
  @ApiProperty() revision!:number;
  @ApiProperty({type:[ChoiceDto]}) history!:ChoiceDto[];
  @ApiProperty() more!:boolean;
}

export class PrivateSummaryDto {
  @ApiProperty() revision!:number;
  @ApiProperty() lessons!:number;
  @ApiProperty() completed!:number;
  @ApiProperty() asOf!:string;
}

type Space=Pick<AcademicContext,'db'|'userId'|'workspaceId'|'memberId'|'role'>;
const owner=(ctx:Space)=>[ctx.workspaceId,ctx.memberId,ctx.role];
const fields='revision,version,enabled,created_at AS "createdAt"';
const where='workspace_id=$1 AND member_id=$2 AND role=$3';
function only(input:Input,allowed:string[]) {
  if (Object.keys(input).some(k=>!allowed.includes(k))) throw new BadRequestException();
}
function stale():never {
  throw new AuthError('PRIVACY_CHANGED','选择或生效版本已变化，请重新读取。',409);
}

async function current(ctx:Space) {
  return (await ctx.db.query<ChoiceDto>(`SELECT ${fields} FROM privacy_choices
    WHERE ${where} ORDER BY revision DESC LIMIT 1`,owner(ctx))).rows[0];
}

async function accepted(db:PoolClient,userId:string) {
  return (await db.query<EditionDto>(`SELECT version,created_at AS "createdAt" FROM user_consents
    WHERE user_id=$1 ORDER BY created_at DESC,version DESC`,[userId])).rows;
}

export async function privacyStatus(db:PoolClient,userId:string,input:Input,ctx?:Space):Promise<PrivacyStatusDto> {
  only(input,['offset']);
  const offset=numberIn(input.offset??0,0,1000000);
  const editions=await accepted(db,userId);
  const status={version:trialVersion,accepted:editions,available:false,enabled:false,revision:0,history:[],more:false};
  if (!ctx || ctx.role==='admin') return status;
  const latest=await current(ctx);
  const {rows}=await db.query<ChoiceDto>(`SELECT ${fields} FROM privacy_choices WHERE ${where}
    ORDER BY revision DESC LIMIT 11 OFFSET $4`,[...owner(ctx),offset]);
  const available=editions.some(e=>e.version===trialVersion);
  return {...status,available,enabled:available && latest?.version===trialVersion && latest.enabled,
    revision:latest?.revision??0,history:rows.slice(0,10),more:rows.length>10};
}

// The session's user lock serializes decisions and reads across devices.
// The server returns the current choice even on replay of an earlier opt-in.
export async function privacyChoice(ctx:Space,input:Input,requestKey:unknown) {
  only(input,['version','revision','enabled','role']);
  if (ctx.role==='admin' || input.role!==ctx.role) throw new ForbiddenException();
  const key=identifier(requestKey);
  const revision=numberIn(input.revision,0,2_147_483_646);
  if (typeof input.enabled!=='boolean') throw new BadRequestException();
  if (input.version!==trialVersion) stale();
  const prior=(await ctx.db.query<ChoiceDto>(`SELECT ${fields} FROM privacy_choices
    WHERE ${where} AND request_key=$4`,[...owner(ctx),key])).rows[0];
  const state=await privacyStatus(ctx.db,ctx.userId,{},ctx);
  if (prior) {
    if (prior.enabled!==input.enabled || prior.revision!==revision+1 || prior.version!==input.version) stale();
    return state;
  }
  if (input.enabled && !state.available) throw new ForbiddenException();
  if (state.revision!==revision || state.enabled===input.enabled) stale();
  await ctx.db.query(`INSERT INTO privacy_choices(workspace_id,member_id,role,request_key,version,revision,enabled)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[...owner(ctx),key,trialVersion,revision+1,input.enabled]);
  return privacyStatus(ctx.db,ctx.userId,{},ctx);
}

export async function privateSummary(ctx:Space,input:Input):Promise<PrivateSummaryDto> {
  only(input,['revision','role']);
  if (ctx.role==='admin' || input.role!==ctx.role) throw new ForbiddenException();
  const decision=await current(ctx);
  if (!decision?.enabled || decision.version!==trialVersion ||
      !(await accepted(ctx.db,ctx.userId)).some(e=>e.version===trialVersion)) throw new ForbiddenException();
  if (decision.revision!==input.revision) stale();
  // No analytics query, cache, timer or external delivery outside this opt-in.
  // An enrollment or assignment ending also removes the lesson from the totals.
  const done=ctx.role==='teacher'?'l.ended_at IS NOT NULL':`EXISTS (
    SELECT FROM attendance a WHERE a.workspace_id=l.workspace_id AND a.lesson_id=l.id
      AND a.member_id=$2 AND a.status='present')`;
  const {rows:[stats]}=await ctx.db.query(`SELECT count(*)::int AS lessons,
      (count(*) FILTER (WHERE ${done}))::int AS completed,statement_timestamp() AS "asOf"
    FROM lessons l WHERE l.workspace_id=$1 AND ${allowed(ctx)}`,[ctx.workspaceId,ctx.memberId]);
  return {...stats,revision:decision.revision};
}
