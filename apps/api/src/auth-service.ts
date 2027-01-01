import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable,
  NotFoundException, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { setTimeout as pause } from 'node:timers/promises';
import type { CookieOptions, Request, Response } from 'express';
import { Pool } from 'pg';
import type { AuthConfig } from './config';
import { MemberDto, Purpose, purposes } from './auth-types';
import {
  AuthError, AuthStore, csrfFor, digest, invalidProof, LoginAddressBusy, matches, newToken, Profile,
  Session, validSession,
} from './auth-store';
import { checkPassword } from './password';
import { dismissQr, qrLogin, type QrAction } from './qr-login';
import { acceptTrial } from './privacy-service';

export const AUTH_CONFIG = Symbol('authConfig');

type Action = QrAction | 'me' | 'sessions' | 'sms' | 'password' | 'phone' | 'reset' | 'logout' |
  'switch' | 'personal' | 'join' | 'leave' | 'bind' | 'change-password' | 'revoke' | 'delete-request';

const phoneFormat = /^1[3-9][0-9]{9}$/;
const codeFormat = /^[0-9]{6}$/;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const passwordFormat = /^.{10,128}$/su;
const text = (value: unknown, pattern = /^.{1,128}$/su) => {
  if (typeof value !== 'string' || !pattern.test(value)) throw new BadRequestException();
  return value;
};
const device = (ua: string) => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome|CriOS/.test(ua) ? 'Chrome' :
    /Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : '浏览器';
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' :
    /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return [system, browser].filter(Boolean).join(' · ');
};

export function cookie(req: Request, name: string) {
  const pairs = req.headers.cookie?.split(';').map(s => s.trim()).filter(s => s.startsWith(name + '='));
  if (pairs?.length !== 1) return '';
  const token = pairs[0].slice(name.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}

type Result = { body: unknown; token?: string; until?: Date; logout?: boolean };

@Injectable()
export class AuthService {
  constructor(private readonly pool: Pool, @Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  async handle(action: Action, req: Request, res: Response) {
    // Same-campus sign-ins can queue on one gateway. Retry only the pre-proof lock
    // conflict, after rollback and release, so the pool stays available to live lessons.
    const deadline = performance.now() + 2500;
    let delay = 20;
    for (;;) {
      try {
        return await this.attempt(action, req, res);
      } catch (error) {
        if (!(error instanceof LoginAddressBusy)) throw error;
        await pause(Math.min(delay, Math.max(0, deadline - performance.now())));
        if (performance.now() >= deadline) throw new ServiceUnavailableException();
        delay = Math.min(delay * 2, 100);
      }
    }
  }

  private async attempt(action: Action, req: Request, res: Response) {
    const write = req.method === 'POST';
    if (write) {
      if (req.get('origin') !== this.config.origin) throw new ForbiddenException();
      if (!req.is('application/json') || !req.body || Array.isArray(req.body) || typeof req.body !== 'object')
        throw new BadRequestException();
    }
    const secure = this.config.origin.startsWith('https://');
    const prefix = secure ? '__Host-bell-' : 'bell-local-';
    const sessionName = prefix + 'session';
    const guestName = prefix + 'guest';
    const options: CookieOptions = { path: '/', secure, httpOnly: true, sameSite: 'lax' };
    const token = cookie(req, sessionName);
    const guest = cookie(req, guestName);
    // An exhausted pool fails before BEGIN.
    const client = await this.pool.connect().catch(() => { throw new ServiceUnavailableException(); });
    const store = new AuthStore(client);
    let result: Result;
    try {
      await client.query('BEGIN');
      const auth = await store.session(token);
      if (action === 'me') {
        if (auth) {
          result = { body: { user: await store.view(auth.session, auth.profile), csrf: csrfFor(token) } };
        } else {
          const fresh = guest || newToken();
          result = { body: { user: null, csrf: csrfFor(fresh) }, token: fresh, logout: false };
        }
      } else {
        const publicAction = ['sms', 'phone', 'password', 'reset', 'qr-start', 'qr-status', 'qr-cancel', 'qr-exchange'].includes(action);
        if (!auth && !publicAction) throw new UnauthorizedException();
        const source = auth ? token : guest;
        if (!source || !matches(req.get('x-csrf-token'), csrfFor(source))) {
          throw new AuthError('CSRF_INVALID', '登录状态已改变，请刷新后重试。', 403);
        }
        if (action === 'sms') {
          const { phone, purpose } = req.body;
          if (!purposes.includes(purpose) || (purpose === 'bind' && !auth)) throw new BadRequestException();
          const key = 'send:' + req.ip;
          await store.limit(key, 60);
          await store.send(this.config, text(phone, phoneFormat), purpose as Purpose);
          await store.event('sms', key, auth?.session.user_id);
          result = { body: { ok: true, delivery: this.config.smsDelivery } };
        } else if (action.startsWith('qr-')) {
          if (publicAction && auth) throw new ConflictException();
          result = await qrLogin(store, action as QrAction, req.body, guest, token,
            device(req.get('user-agent') ?? ''), req.ip || '');
        } else if (auth) {
          if (publicAction) throw new ConflictException();
          result = await this.authenticated(action, req.body, store, auth.session, auth.profile, token);
        } else {
          result = await this.anonymous(action, req, store);
          await dismissQr(store, guest);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      // Failed proofs consume their attempt. No identity, session or credential
      // mutation precedes INVALID_PROOF. All other failures roll back in full.
      if (error instanceof AuthError && error.reason === 'INVALID_PROOF') await client.query('COMMIT');
      else await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    if (result.token) {
      if (result.logout !== undefined) {
        if (result.logout) res.clearCookie(sessionName, options);
        if (result.logout || !guest) res.cookie(guestName, result.token, options);
      } else {
        res.clearCookie(guestName, options);
        res.cookie(sessionName, result.token, { ...options, expires: result.until });
      }
    }
    return result.body;
  }

  private signedOut(): Result {
    const token = newToken();
    return { token, logout: true, body: { user: null, csrf: csrfFor(token) } };
  }

  private async anonymous(action: Action, req: Request, store: AuthStore): Promise<Result> {
    const body = req.body;
    if (action !== 'reset' && (typeof body.personal !== 'boolean' || body.consent !== true)) {
      throw new BadRequestException();
    }
    const subject = action === 'password' ? text(body.account, /^[a-zA-Z0-9_.-]{1,64}$/).toLowerCase()
      : text(body.phone, phoneFormat);
    const kind = phoneFormat.test(subject) ? 'phone' : 'account';
    const attemptKey = 'login:' + action + ':' + subject;
    const addressKey = 'login-ip:' + req.ip;
    await store.limit(addressKey, 100);
    await store.limit(attemptKey, 10);
    await store.lock('identity:' + subject);
    let userId = await store.lookup(kind, subject);
    try {
      if (action === 'password') {
        const hash = userId ? (await store.profile(userId))?.password_hash : null;
        if (!await checkPassword(hash ?? null, text(body.password))) invalidProof();
      } else if (action === 'reset') {
        const password = text(body.newPassword, passwordFormat);
        await store.consume(subject, 'reset', text(body.code, codeFormat));
        if (userId && await store.profile(userId)) {
          await store.setPassword(userId, password);
          await store.revokeOthers(userId);
          await this.invalidateCodes(store, subject);
          await store.event('reset', userId, userId);
        }
        // Even the completion response does not disclose account existence.
        return this.signedOut();
      } else if (action === 'phone') {
        const name = body.name ? text(body.name, /^[^\u0000-\u001f]{1,32}$/u).trim() : '';
        await store.consume(subject, 'login', text(body.code, codeFormat));
        if (!userId) {
          userId = (await store.db.query('SELECT auth_register($1) AS id', [name || '铃后用户'])).rows[0].id;
          await store.db.query("INSERT INTO auth_identities(user_id,kind,subject) VALUES ($1,'phone',$2)", [userId, subject]);
        }
      }
      if (!userId) invalidProof();
      const token = newToken();
      const { session, profile } = await store.issue(userId, device(req.get('user-agent') ?? ''), body.personal, token);
      await acceptTrial(store.db, userId, body.trialVersion);
      return {
        body: { user: await store.view(session, profile), csrf: csrfFor(token) }, token,
        until: session.personal ? session.expires_at : undefined,
      };
    } catch (error) {
      if (error instanceof AuthError && error.reason === 'INVALID_PROOF') {
        await store.event('login_failed', attemptKey, userId ?? undefined);
        await store.event('login_failed_ip', addressKey);
      }
      throw error;
    }
  }

  private async invalidateCodes(store: AuthStore, ...phones: string[]) {
    await store.db.query('UPDATE sms_challenges SET used_at=now() WHERE phone=ANY($1) AND used_at IS NULL', [phones]);
  }

  private async verifyOwner(store: AuthStore, userId: string, profile: Profile,
    body: Record<string, unknown>, bind: boolean) {
    const key = 'owner:' + userId;
    await store.limit(key, 8);
    try {
      if (profile.phone && (bind || !profile.password_hash)) {
        await store.consume(profile.phone, 'login', text(bind ? body.oldCode : body.code, codeFormat));
      } else if (!await checkPassword(profile.password_hash, text(body.password))) invalidProof();
    } catch (error) {
      if (error instanceof AuthError && error.reason === 'INVALID_PROOF') await store.event('owner_failed', key, userId);
      throw error;
    }
  }

  private async authenticated(action: Action, body: Record<string, unknown>, store: AuthStore,
    session: Session, profile: Profile, token: string): Promise<Result> {
    const db = store.db;
    const id = session.user_id;
    const sid = session.id;
    session.last_seen_at = (await db.query(
      'UPDATE sessions SET last_seen_at=clock_timestamp() WHERE id=$1 RETURNING last_seen_at', [sid]
    )).rows[0].last_seen_at;

    if (action === 'logout') {
      await db.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [sid]);
      await store.event(action, id, id);
      return this.signedOut();
    }
    if (action === 'sessions') {
      const { rows } = await db.query(`SELECT id,device,personal,id=$2 AS current,created_at AS "createdAt",
        last_seen_at AS "lastSeenAt",expires_at AS "expiresAt" FROM sessions
        WHERE user_id=$1 AND ${validSession} ORDER BY current DESC,last_seen_at DESC`, [id, sid]);
      return { body: { sessions: rows } };
    }
    if (action === 'revoke') {
      const target = text(body.sessionId, uuid);
      const result = await db.query(`UPDATE sessions SET revoked_at=now()
        WHERE id=$1 AND user_id=$2 AND id<>$3 AND revoked_at IS NULL`, [target, id, sid]);
      if (!result.rowCount) throw new NotFoundException();
    } else if (action === 'leave') {
      await db.query('UPDATE sessions SET member_id=NULL,role=NULL WHERE id=$1', [sid]);
      session.member_id = null;
      session.role = null;
    } else if (action === 'switch' || action === 'personal' || action === 'join') {
      let selected: MemberDto | undefined;
      const before = await store.members(id);
      if (action === 'switch') {
        const memberId = text(body.memberId, uuid);
        selected = before.find(m => m.memberId === memberId && m.role === body.role);
      } else {
        const query = action === 'personal'
          ? await db.query('SELECT auth_personal($1) AS member', [id])
          : await db.query('SELECT auth_join($1,$2) AS member', [id, digest(text(body.invite, /^[a-zA-Z0-9_-]{16,128}$/))]);
        const memberId = query.rows[0]?.member;
        if (!memberId) throw new AuthError('JOIN_REJECTED', '暂时无法加入，请核对邀请和当前身份。', 409);
        if (action === 'join') {
          const joined = await db.query('SELECT academic_finish_join($1,$2) AS ok', [id, digest(text(body.invite))]);
          if (!joined.rows[0]?.ok) throw new ConflictException();
        }
        selected = (await store.members(id)).find(m => m.memberId === memberId &&
          (action === 'personal' ? m.role === 'teacher' : !before.some(b => b.memberId === memberId && b.role === m.role)));
      }
      if (!selected) throw new ForbiddenException();
      session.member_id = selected.memberId;
      session.role = selected.role;
      await db.query('UPDATE sessions SET member_id=$2,role=$3 WHERE id=$1', [sid, selected.memberId, selected.role]);
    } else if (action === 'bind' || action === 'change-password' || action === 'delete-request') {
      await this.verifyOwner(store, id, profile, body, action === 'bind');
      if (action === 'delete-request') {
        await db.query('INSERT INTO deletion_requests(user_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
      } else {
        if (action === 'bind') {
          const phone = text(body.phone, phoneFormat);
          await store.consume(phone, 'bind', text(body.code, codeFormat));
          if (phone === profile.phone) throw new ConflictException();
          const bound = await db.query(`SELECT 1 FROM auth_identities WHERE kind='phone' AND subject=$1`, [phone]);
          if (bound.rowCount) throw new ConflictException();
          await db.query(`INSERT INTO auth_identities(user_id,kind,subject) VALUES($1,'phone',$2)
            ON CONFLICT(user_id,kind) DO UPDATE SET subject=excluded.subject`, [id, phone]);
          await this.invalidateCodes(store, phone);
        } else {
          await store.setPassword(id, text(body.newPassword, passwordFormat));
        }
        if (profile.phone) await this.invalidateCodes(store, profile.phone);
        await store.revokeOthers(id, sid);
      }
    } else throw new BadRequestException();

    await store.event(action, id, id);
    const rotate = action !== 'revoke' && action !== 'delete-request';
    if (rotate) {
      token = newToken();
      await db.query('UPDATE sessions SET token_hash=$2 WHERE id=$1', [sid, digest(token)]);
    }
    const user = await store.view(session, await store.requireProfile(id));
    return { body: { user, csrf: csrfFor(token) }, token: rotate ? token : undefined,
      until: session.personal ? session.expires_at : undefined };
  }
}
