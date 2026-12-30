import { Controller, Get, Injectable, OnApplicationShutdown, Res, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Pool } from 'pg';

export class HealthDto {
  @ApiProperty({ type: String, enum: ['ok'] })
  status!: 'ok';

  @ApiProperty({ type: String, format: 'uuid' })
  requestId!: string;
}

export class ErrorDto {
  @ApiProperty({ type: String, example: 'SERVICE_UNAVAILABLE' })
  code!: string;

  @ApiProperty({ type: String })
  message!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  requestId!: string;
}

@Injectable()
export class DatabaseProbe implements OnApplicationShutdown {
  constructor(private readonly pool: Pool) {
    // A disconnected idle client is evicted by pg. Never log its raw connection error.
    pool.on('error', () => console.warn(JSON.stringify({ event: 'database.connection_lost' })));
  }

  async isReady(): Promise<boolean> {
    try {
      const result = await this.pool.query<{ ready: boolean }>(`
        SELECT current_user = 'afterbell_app' AND session_user = current_user
          AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
          AND NOT has_schema_privilege('public', 'CREATE')
          AND has_table_privilege(to_regclass('public.workspace_members'), 'SELECT')
          AND has_table_privilege(to_regclass('public.sessions'), 'SELECT')
          AND has_function_privilege(to_regprocedure('public.auth_members(uuid)'), 'EXECUTE')
          AND has_function_privilege(to_regprocedure('public.academic_scope()'), 'EXECUTE')
          AND row_security_active(to_regclass('public.teaching_groups'))
          AND row_security_active(to_regclass('public.lessons'))
          AND row_security_active(to_regclass('public.attendance'))
          AND row_security_active(to_regclass('public.lesson_events'))
          AND row_security_active(to_regclass('public.activities'))
          AND row_security_active(to_regclass('public.responses'))
          AND row_security_active(to_regclass('public.response_versions'))
          AND row_security_active(to_regclass('public.files'))
          AND row_security_active(to_regclass('public.materials'))
          AND row_security_active(to_regclass('public.resource_versions'))
          AND row_security_active(to_regclass('public.resource_grants'))
          AND row_security_active(to_regclass('public.material_bookmarks'))
          AND row_security_active(to_regclass('public.material_actions'))
          AND row_security_active(to_regclass('public.material_access'))
          AND row_security_active(to_regclass('public.paper_versions'))
          AND row_security_active(to_regclass('public.question_versions'))
          AND row_security_active(to_regclass('public.assignments'))
          AND row_security_active(to_regclass('public.assignment_targets'))
          AND row_security_active(to_regclass('public.assignment_recipients'))
          AND row_security_active(to_regclass('public.answer_drafts'))
          AND row_security_active(to_regclass('public.answer_files'))
          AND row_security_active(to_regclass('public.submission_attempts'))
          AND row_security_active(to_regclass('public.paper_actions'))
          AND row_security_active(to_regclass('public.reviews'))
          AND row_security_active(to_regclass('public.grade_rules'))
          AND row_security_active(to_regclass('public.grade_records'))
          AND row_security_active(to_regclass('public.grade_exports'))
          AND row_security_active(to_regclass('public.grade_actions'))
          AND row_security_active(to_regclass('public.grade_preferences'))
          AND row_security_active(to_regclass('public.community_actions'))
          AND row_security_active(to_regclass('public.mail_teams'))
          AND row_security_active(to_regclass('public.mail_participants'))
          AND row_security_active(to_regclass('public.mail_messages'))
          AND row_security_active(to_regclass('public.mail_states'))
          AND row_security_active(to_regclass('public.research_projects'))
          AND row_security_active(to_regclass('public.research_slots'))
          AND row_security_active(to_regclass('public.research_bookings'))
          AND row_security_active(to_regclass('public.research_questions'))
          AND row_security_active(to_regclass('public.research_responses'))
          AND row_security_active(to_regclass('public.research_votes'))
          AND row_security_active(to_regclass('public.preference_versions'))
          AND row_security_active(to_regclass('public.support_votes'))
          AND row_security_active(to_regclass('public.support_tickets'))
          AND row_security_active(to_regclass('public.support_actions'))
          AND row_security_active(to_regclass('public.agent_actions'))
          AND row_security_active(to_regclass('public.agent_memories'))
          AND row_security_active(to_regclass('public.agent_runs'))
          AND row_security_active(to_regclass('public.agent_approvals'))
          AND row_security_active(to_regclass('public.agent_weekly_schedules'))
          AND row_security_active(to_regclass('public.agent_weekly_runs'))
          AND row_security_active(to_regclass('public.privacy_choices'))
          AND has_table_privilege(to_regclass('public.qr_login_challenges'), 'INSERT')
          AND NOT has_function_privilege(to_regprocedure('public.pilot_access(uuid,integer,text)'), 'EXECUTE')
          AND row_security_active(to_regclass('public.workspace_members')) AS ready
        FROM pg_catalog.pg_roles WHERE rolname = current_user
      `);
      return result.rows[0]?.ready === true;
    } catch {
      return false;
    }
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@ApiTags('运行状态')
@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseProbe) {}

  @Get('live')
  @ApiOkResponse({ type: HealthDto, description: 'API 进程可响应请求。' })
  live(@Res({ passthrough: true }) response: Response): HealthDto {
    return { status: 'ok', requestId: response.locals.requestId };
  }

  @Get('ready')
  @ApiOkResponse({ type: HealthDto, description: '数据库已连接，成员表与当前运行角色的行级安全策略已就绪。' })
  @ApiServiceUnavailableResponse({ type: ErrorDto, description: '数据库或运行权限尚未就绪。' })
  async ready(@Res({ passthrough: true }) response: Response): Promise<HealthDto> {
    if (!await this.database.isReady()) throw new ServiceUnavailableException();
    return { status: 'ok', requestId: response.locals.requestId };
  }
}
