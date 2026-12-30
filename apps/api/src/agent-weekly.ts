import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
  OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Pool } from 'pg';
import { AcademicContext, identifier, Input, label, numberIn } from './academic-context';
import { AuthError } from './auth-store';

export const weeklyReads = ['weekly-list'];
export const weeklyWrites = ['weekly-create','weekly-pause','weekly-resume','weekly-cancel'];

class WeeklyScheduleDto {
  @ApiProperty() id!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({enum:['active','paused','cancelled','expired','revoked','exhausted']}) state!: string;
  @ApiProperty() quota!: number;
  @ApiProperty() used!: number;
  @ApiProperty() timeZone!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() expiresAt!: string;
  @ApiProperty() nextAt!: string;
}
class WeeklyRunDto {
  @ApiProperty() id!: string;
  @ApiProperty() timeZone!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty({enum:['ready','failed']}) status!: string;
  @ApiProperty() summary!: string;
}
class WeeklyListDto {
  @ApiProperty() group!: string;
  @ApiProperty({type:WeeklyScheduleDto,nullable:true}) schedule!: WeeklyScheduleDto|null;
  @ApiProperty({type:[WeeklyRunDto]}) runs!: WeeklyRunDto[];
  @ApiProperty() more!: boolean;
  @ApiProperty() availableAt!: string;
}
export const weeklyModels = [WeeklyListDto,WeeklyScheduleDto,WeeklyRunDto];

async function list(ctx:AcademicContext, groupId:string, group:string, input:Input) {
  const args = [ctx.workspaceId,ctx.memberId,groupId];
  const {rows:[schedule]} = await ctx.db.query(`SELECT s.id,s.revision,s.time_zone AS "timeZone",s.quota,
    CASE WHEN s.expires_at<=now() AND s.state IN ('active','paused') THEN 'expired' ELSE s.state END AS state,
    s.created_at AS "createdAt",s.expires_at AS "expiresAt",s.next_at AS "nextAt",
    (SELECT count(*)::int FROM agent_weekly_runs r WHERE r.workspace_id=s.workspace_id
       AND r.schedule_id=s.id AND r.status='ready') AS used
    FROM agent_weekly_schedules s WHERE s.workspace_id=$1 AND s.member_id=$2 AND s.group_id=$3
    ORDER BY s.created_at DESC LIMIT 1`, args);
  const {rows} = await ctx.db.query(`SELECT r.id,r.created_at AS "createdAt",s.time_zone AS "timeZone",r.status,r.summary
    FROM agent_weekly_runs r JOIN agent_weekly_schedules s ON r.schedule_id=s.id
    WHERE r.workspace_id=$1 AND r.member_id=$2 AND r.group_id=$3
    ORDER BY r.created_at DESC,r.id DESC OFFSET $4 LIMIT 9`, [...args,numberIn(input.offset??0,0,100000)]);
  return {group, schedule:schedule??null, runs:rows.slice(0,8), more:rows.length>8,
    availableAt:await availableAt(ctx,groupId)};
}

// Reauthorizing a cancelled plan must not produce additional drafts in the same week.
async function availableAt(ctx:AcademicContext, groupId:string): Promise<Date> {
  const {rows:[row]} = await ctx.db.query(`SELECT greatest(now(),max(s.next_at)) AS earliest
    FROM agent_weekly_schedules s WHERE s.workspace_id=$1 AND s.member_id=$2 AND s.group_id=$3 AND EXISTS (
      SELECT 1 FROM agent_weekly_runs r WHERE r.schedule_id=s.id AND r.workspace_id=s.workspace_id AND r.status='ready'
    )`,[ctx.workspaceId,ctx.memberId,groupId]);
  return row.earliest;
}

async function authorize(ctx:AcademicContext, input:Input, groupId:string, assignmentId:string) {
  if (input.authorized!==true) throw new BadRequestException();
  const timeZone = label(input.timeZone);
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(timeZone)) throw new BadRequestException();
  try { new Intl.DateTimeFormat('zh-CN',{timeZone}); } catch { throw new BadRequestException(); }
  const valid = await ctx.db.query('SELECT 1 FROM pg_timezone_names WHERE name=$1',[timeZone]);
  if (!valid.rowCount) throw new BadRequestException();
  const quota = numberIn(input.quota,1,12);
  const expiresAt = new Date(label(input.expiresAt,30));
  const nextAt = await availableAt(ctx,groupId);
  if (!Number.isFinite(+expiresAt) || expiresAt.toISOString()!==input.expiresAt ||
      expiresAt<=nextAt || +expiresAt>Date.now()+90*86400000) {
    throw new AuthError('WEEKLY_EXPIRY','请选择在首次生成后、90 天以内的到期时间。',400);
  }
  const args = [ctx.workspaceId,ctx.memberId,groupId];
  await ctx.db.query(`UPDATE agent_weekly_schedules SET state='expired',revision=revision+1
    WHERE workspace_id=$1 AND member_id=$2 AND group_id=$3 AND state IN ('active','paused') AND expires_at<=now()`,args);
  const {rows:[created]} = await ctx.db.query(`INSERT INTO agent_weekly_schedules
    (workspace_id,member_id,group_id,assignment_id,time_zone,quota,expires_at,next_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [...args,assignmentId,timeZone,quota,expiresAt,nextAt]);
  return created;
}

export async function weekly(ctx:AcademicContext,action:string,input:Input,replay?:Input) {
  if (ctx.role!=='teacher') throw new ForbiddenException();
  const groupId = identifier(input.groupId);
  const scope = [ctx.workspaceId,ctx.memberId,groupId];
  const {rows:[assignment]} = await ctx.db.query(`SELECT a.id,g.name FROM teaching_assignments a
    JOIN teaching_groups g ON g.workspace_id=a.workspace_id AND g.id=a.group_id
    WHERE a.workspace_id=$1 AND a.member_id=$2 AND a.group_id=$3 AND a.can_publish
      AND a.status='approved' AND a.started_at<=now() AND a.ended_at IS NULL`,scope);
  if (!assignment) throw new ForbiddenException();
  if (action==='weekly-list') return list(ctx,groupId,assignment.name,input);
  if (!weeklyWrites.includes(action)) throw new NotFoundException();
  if (replay) {
    const exists = await ctx.db.query(`SELECT 1 FROM agent_weekly_schedules WHERE workspace_id=$1
      AND member_id=$2 AND group_id=$3 AND assignment_id=$4 AND id=$5`,[...scope,assignment.id,replay.id]);
    if (!exists.rowCount) throw new ForbiddenException();
    return {id:replay.id};
  }
  if (action==='weekly-create') return authorize(ctx,input,groupId,assignment.id);
  const revision = numberIn(input.revision,1,2147483646);
  const state = action==='weekly-pause' ? 'paused' : action==='weekly-resume' ? 'active' : 'cancelled';
  const {rows:[changed]} = await ctx.db.query(`UPDATE agent_weekly_schedules SET state=$7,revision=revision+1
    WHERE workspace_id=$1 AND member_id=$2 AND group_id=$3 AND assignment_id=$4 AND id=$5
      AND revision=$6 AND state IN ('active','paused') AND state<>$7 AND expires_at>clock_timestamp()
    RETURNING id`,[...scope,assignment.id,identifier(input.id),revision,state]);
  if (!changed) throw new ConflictException();
  return changed;
}

// The DB owns the schedule and locks. Multiple API processes may safely run this same timer.
@Injectable()
export class WeeklyScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private readonly pool:Pool) {}

  async runOnce():Promise<number> {
    const {rows:[row]} = await this.pool.query('SELECT public.agent_weekly_tick() AS processed');
    return row.processed;
  }
  async onApplicationBootstrap() {
    const poll = async () => {
      try { await this.runOnce(); }
      catch { console.warn(JSON.stringify({event:'agent.weekly_unavailable'})); }
    };
    this.timer = setInterval(poll,15000);
    this.timer.unref();
    await poll();
  }
  onModuleDestroy() { clearInterval(this.timer); }
}
