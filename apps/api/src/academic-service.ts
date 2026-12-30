import { BadRequestException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import { Pool } from 'pg';
import { AUTH_CONFIG, cookie } from './auth-service';
import type { AuthConfig } from './config';
import { AuthError, AuthStore, csrfFor, digest, matches, Session } from './auth-store';
import { AcademicContext, identifier, Input } from './academic-context';
import { catalog, detail, members, requireTeacher, useCourseTool } from './academic-read';
import { courseWrite, invitationHash } from './academic-write';
import { adminAction } from './academics-admin';
import { closeUnstaffed } from './lesson-state';

const reads = new Set(['catalog','schedule','detail','members','member','tool','admin-preview','admin-overview']);
const conflict = () => new AuthError('ACADEMIC_CONFLICT', '记录已变更或重复，请刷新后核对。', 409);

export async function scope(store: AuthStore, session: Session, workspaceHeader: string | undefined, invitation?: string) {
  const db = store.db;
  const userId = session.user_id;
  let active = (await store.members(userId)).find(m => m.memberId === session.member_id && m.role === session.role);
  // A personal course invitation can change the active space. If its first
  // response was lost, only the exact prior receipt may cross that boundary.
  const previousSpace = !!active && active.workspaceId !== workspaceHeader;
  if (previousSpace && !invitation) throw new ForbiddenException();
  if (invitation && !previousSpace) {
    const target = (await db.query('SELECT academic_invite_space($1) AS id', [invitation])).rows[0].id;
    if (target) {
      await db.query("SELECT set_config('app.group_invite_hash',$1,true)", [invitation]);
      const result = await db.query('SELECT academic_add_student($1,$2) AS id', [userId, target]);
      const memberId = result.rows[0]?.id;
      active = (await store.members(userId)).find(m => m.memberId === memberId && m.role === 'student');
    }
  }
  if (!active) throw new ForbiddenException();
  const { memberId, workspaceId, role } = active;
  await db.query(`SELECT set_config('app.workspace_id',$1,true),set_config('app.member_id',$2,true),
    set_config('app.role',$3,true)`, [workspaceId, memberId, role]);
  const result = await db.query('SELECT owner_id IS NOT NULL AS personal FROM workspaces WHERE id=academic_scope()');
  if (!result.rowCount) throw new ForbiddenException();
  return { db, userId, memberId, workspaceId, role, personal: result.rows[0].personal as boolean, previousSpace };
}

async function run(ctx: AcademicContext, action: string, input: Input) {
  switch (action) {
    case 'catalog': return catalog(ctx, input);
    case 'schedule': return catalog(ctx, input, true);
    case 'detail': return detail(ctx, identifier(input.groupId));
    case 'member': return members(ctx, input, true);
    case 'members': return members(ctx, input);
    case 'tool': return useCourseTool(ctx, input);
    default:
      if (action.startsWith('admin-')) {
        if (ctx.role !== 'admin' || ctx.personal) throw new ForbiddenException();
        return adminAction(ctx, action, input);
      }
      return courseWrite(ctx, action, input);
  }
}

async function executeWrite(ctx: AcademicContext, action: string, body: Input, key: string, sid: string,
  previousSpace: boolean) {
  const { db, workspaceId, memberId, role } = ctx;
  // Serialize only writes in this workspace, including roster confirmation and
  // reassignment. Never retain unredacted import rows or invitation codes.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['academics:' + workspaceId]);
  const hash = digest(JSON.stringify([role, action, body]));
  const args = [workspaceId, memberId, key];
  const { rows } = await db.query(`SELECT body_hash,result FROM academic_actions
    WHERE workspace_id=$1 AND member_id=$2 AND request_key=$3`, args);
  if (rows.length) {
    if (rows[0].body_hash !== hash) throw conflict();
    const result = rows[0].result;
    if (result.inviteDigest) {
      if (digest(ctx.inviteCode) !== result.inviteDigest) throw conflict();
      if (action === 'invite') await requireTeacher(ctx, identifier(body.groupId));
      const { inviteDigest, ...rest } = result;
      return { ...rest, invite: ctx.inviteCode };
    }
    return result;
  }
  if (previousSpace) throw new ForbiddenException();
  const result = await run(ctx, action, body) as Record<string, unknown>;
  const { invite, ...summary } = result;
  if (typeof invite === 'string') summary.inviteDigest = digest(invite);
  if (action === 'enroll') {
    await db.query("UPDATE sessions SET member_id=$2,role='student' WHERE id=$1", [sid, memberId]);
  }
  await db.query(`INSERT INTO academic_actions(workspace_id,member_id,request_key,action,body_hash,result)
    VALUES ($1,$2,$3,$4,$5,$6)`, [...args, action, hash, summary]);
  return result;
}

@Injectable()
export class AcademicService {
  constructor(private readonly pool: Pool, @Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  async handle(req: Request, action: string) {
    if (req.get('origin') !== this.config.origin) throw new ForbiddenException();
    if (!req.is('application/json') || !req.body || Array.isArray(req.body) || typeof req.body !== 'object')
      throw new BadRequestException();
    const name = this.config.origin.startsWith('https://') ? '__Host-bell-session' : 'bell-local-session';
    const token = cookie(req, name);
    if (!token) throw new UnauthorizedException();
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const store = new AuthStore(db);
      const auth = await store.session(token);
      if (!auth) throw new UnauthorizedException();
      if (!matches(req.get('x-csrf-token'), csrfFor(token)))
        throw new AuthError('CSRF_INVALID', '登录状态已改变，请刷新后重试。', 403);
      const key = reads.has(action) ? '' : identifier(req.get('idempotency-key'));
      const ctx = await scope(store, auth.session, req.get('x-workspace-id'),
        action === 'enroll' ? invitationHash(req.body) : undefined);
      const inviteCode = createHmac('sha256', token)
        .update(JSON.stringify(['invite', ctx.workspaceId, ctx.memberId, action, key])).digest('hex');
      const context = { ...ctx, inviteCode };
      const result = key ? await executeWrite(context, action, req.body, key, auth.session.id, ctx.previousSpace)
        : await run(context, action, req.body);
      if (action === 'admin-assign' || action === 'admin-review') {
        await closeUnstaffed({ ...context, requestId: req.res!.locals.requestId });
      }
      await db.query('UPDATE sessions SET last_seen_at=clock_timestamp() WHERE id=$1', [auth.session.id]);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      const code = (error as {code?: string}).code;
      if (code && ['23505','23503','40001','40P01'].includes(code)) throw conflict();
      if (code && ['23514','22P02','22007','22008','23502'].includes(code)) throw new BadRequestException();
      if (code === '42501') throw new ForbiddenException();
      throw error;
    } finally {
      db.release();
    }
  }
}
