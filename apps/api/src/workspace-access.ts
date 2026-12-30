import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
  UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { Pool } from 'pg';
import { AcademicContext, Input } from './academic-context';
import { scope } from './academic-service';
import { AUTH_CONFIG, cookie } from './auth-service';
import { AuthError, AuthStore, csrfFor, matches } from './auth-store';
import type { AuthConfig } from './config';

type Mode = 'check'|'read'|'write';

@Injectable()
export class WorkspaceAccess {
  constructor(private readonly pool:Pool, @Inject(AUTH_CONFIG) private readonly config:AuthConfig) {}

  async authorized<T>(req:Request,mode:Mode,work:(ctx:AcademicContext)=>Promise<T>,
    options:{passive?:boolean}={}) {
    if (req.get('origin')!==this.config.origin) throw new ForbiddenException();
    const name = this.config.origin.startsWith('https://') ? '__Host-bell-session' : 'bell-local-session';
    const token = cookie(req,name);
    if (!token) throw new UnauthorizedException();
    if (!matches(req.get('x-csrf-token'),csrfFor(token)))
      throw new AuthError('CSRF_INVALID','登录状态已改变，请刷新后重试。',403);
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const store = new AuthStore(db);
      const auth = await store.session(token);
      if (!auth) throw new UnauthorizedException();
      const ctx = { ...await scope(store,auth.session,req.get('x-workspace-id')),inviteCode:'' };
      req.res!.locals.actorId = ctx.userId;
      req.res!.locals.workspaceId = ctx.workspaceId;
      if (mode!=='check') {
        // Use the same workspace lock as roster changes. A read holds a shared
        // lock only through the authorization and read, never for network I/O.
        const lock = mode==='read' ? 'pg_advisory_xact_lock_shared' : 'pg_advisory_xact_lock';
        await db.query('SELECT '+lock+'(hashtextextended($1,0))',['academics:'+ctx.workspaceId]);
      }
      const result = await work(ctx);
      // Automatic polling still needs normal access checks and locks. It must
      // not keep a public session alive after the person leaves the computer.
      if (mode!=='check' && (!options.passive || auth.session.personal))
        await db.query('UPDATE sessions SET last_seen_at=clock_timestamp() WHERE id=$1',[auth.session.id]);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      const code = (error as {code?:string}).code;
      if (code && ['23505','23503','40001','40P01'].includes(code)) throw new ConflictException();
      if (code==='42501') throw new ForbiddenException();
      if (code==='23514') throw new BadRequestException();
      throw error;
    } finally { db.release(); }
  }

  json(req:Request):Input {
    if (!req.is('application/json') || !req.body || typeof req.body!=='object' || Array.isArray(req.body))
      throw new BadRequestException();
    return req.body;
  }

}
