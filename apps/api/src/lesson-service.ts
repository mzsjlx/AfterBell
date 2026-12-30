import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException,
  UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import { Pool } from 'pg';
import { identifier, Input, numberIn } from './academic-context';
import { scope } from './academic-service';
import { AUTH_CONFIG, cookie } from './auth-service';
import { AuthError, AuthStore, csrfFor, matches } from './auth-store';
import type { AuthConfig } from './config';
import { conflict, LessonContext, listLessons, snapshot } from './lesson-state';
import { commands, writeLesson } from './lesson-write';
import { interactions } from './activity-write';

export const lessonPaths = ['list','detail','watch','start','check-in','command','interact'];

@Injectable()
export class LessonService {
  private readonly watchers = new Map<string,Set<() => void>>();
  constructor(private readonly pool: Pool, @Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  // Called after COMMIT by either the classroom controller or a confirmed assistant action.
  public notifyLesson(id:string) {
    this.watchers.get(id)?.forEach(wake=>wake());
  }

  async handle(req: Request, route: string) {
    if (!lessonPaths.includes(route)) throw new NotFoundException();
    if (req.get('origin') !== this.config.origin) throw new ForbiddenException();
    if (!req.is('application/json') || !req.body || Array.isArray(req.body) || typeof req.body !== 'object')
      throw new BadRequestException();
    const name = this.config.origin.startsWith('https://') ? '__Host-bell-session' : 'bell-local-session';
    const token = cookie(req, name);
    if (!token) throw new UnauthorizedException();
    const body: Input = req.body;
    const command = route === 'command' && typeof body.command === 'string' && commands.includes(body.command)
      ? body.command : route;
    req.res!.locals.lessonAction = route === 'interact' && typeof body.action === 'string'
      && interactions.includes(body.action) ? 'activity.' + body.action : command;
    if (route !== 'watch') return this.transaction(req, route, body, token);

    // Subscribe before the first read. A missed wake-up or a write on a second
    // process is recovered by a bounded re-read. Never hold a DB connection idle.
    const id = identifier(body.lessonId);
    const version = numberIn(body.version,0,2147483647);
    const listeners = this.watchers.get(id) ?? new Set<() => void>();
    this.watchers.set(id,listeners);
    let wake!: () => void;
    const pending = new Promise<void>(resolve => { wake = resolve; });
    listeners.add(wake);
    const res = req.res!;
    res.once('close',wake);
    let timer: NodeJS.Timeout | undefined;
    try {
      const first = await this.transaction(req, route, body, token);
      if (first.version !== version || first.endedAt || res.destroyed) return first;
      const expiry = first.expiresAt ? first.expiresAt.getTime()-first.serverTime.getTime() : Infinity;
      timer = setTimeout(wake,Math.min(4000,Math.max(1,expiry+5)));
      await pending;
      if (res.destroyed) return;
      // The previous authorization does not survive a wait.
      return await this.transaction(req, route, body, token);
    } finally {
      clearTimeout(timer);
      res.off('close',wake);
      listeners.delete(wake);
      if (!listeners.size) this.watchers.delete(id);
    }
  }

  private async transaction(req: Request, route: string, body: Input, token: string) {
    const db = await this.pool.connect();
    const log = req.res!.locals;
    try {
      await db.query('BEGIN');
      const store = new AuthStore(db);
      const auth = await store.session(token);
      if (!auth) throw new UnauthorizedException();
      log.actorId = auth.session.user_id;
      if (!matches(req.get('x-csrf-token'), csrfFor(token)))
        throw new AuthError('CSRF_INVALID','登录状态已改变，请刷新后重试。',403);
      const ctx: LessonContext = {
        ...await scope(store,auth.session,req.get('x-workspace-id')),
        inviteCode: '', requestId: log.requestId,
      };
      log.workspaceId = ctx.workspaceId;
      if (ctx.role === 'admin') throw new ForbiddenException();
      let view;
      let changed = false;
      if (route === 'list') view = await listLessons(ctx, body);
      else if (route === 'detail' || route === 'watch') view = await snapshot(ctx,identifier(body.lessonId));
      else {
        const key = identifier(req.get('idempotency-key'));
        // A short classroom code must never be recoverable from a receipt.
        const canonical = JSON.stringify([ctx.role,route,body],Object.keys(body).sort());
        const hash = createHmac('sha256',token).update(canonical).digest('hex');
        ({view,changed} = await writeLesson(ctx,route,body,key,hash));
      }
      if (route !== 'watch' && route !== 'list')
        await db.query('UPDATE sessions SET last_seen_at=clock_timestamp() WHERE id=$1',[auth.session.id]);
      await db.query('COMMIT');
      if (changed) this.notifyLesson(view.id);
      return view;
    } catch (error) {
      // Only the attempt counter is written on a code mismatch.
      if (error instanceof AuthError && error.reason === 'CHECKIN_CODE') await db.query('COMMIT');
      else await db.query('ROLLBACK');
      const code = (error as {code?:string}).code;
      if (code && ['23505','23503','40001','40P01'].includes(code)) conflict('课堂状态已变化，请刷新后核对。');
      if (code === '42501') throw new ForbiddenException();
      throw error;
    } finally {
      db.release();
    }
  }
}
