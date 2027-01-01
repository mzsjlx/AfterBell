import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { MemberDto, Purpose, Role, UserDto } from './auth-types';
import type { AuthConfig } from './config';
import { hashPassword, checkPassword } from './password';

export const newToken = () => randomBytes(32).toString('hex');
export const digest = (text: string) => createHash('sha256').update(text).digest('hex');
export const csrfFor = (token: string) => digest('afterbell:csrf:' + token);

export function matches(value: string | undefined, expected: string) {
  return !!value && /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

// Only pre-defined messages are returned by the error filter.
export class AuthError extends HttpException {
  constructor(readonly reason: string, readonly hint: string, status = 400) {
    super(hint, status);
  }
}

export function invalidProof(): never {
  throw new AuthError('INVALID_PROOF', '账号、密码或验证码不正确，请重新核对。');
}
export function limited(): never {
  throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
}

export const validSession = `revoked_at IS NULL AND expires_at > statement_timestamp()
  AND last_seen_at > statement_timestamp() -
    CASE WHEN personal THEN interval '7 days' ELSE interval '15 minutes' END`;

export interface Session {
  id: string;
  user_id: string;
  member_id: string | null;
  role: Role | null;
  personal: boolean;
  expires_at: Date;
  last_seen_at: Date;
}

export interface Profile {
  name: string;
  phone: string | null;
  account: string | null;
  password_hash: string | null;
  pending: boolean;
}

export class LoginAddressBusy extends Error {}

// All operations use the same checked-out client. Advisory locks are transaction scoped.
export class AuthStore {
  constructor(readonly db: PoolClient) {}

  async lock(key: string) {
    await this.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
  }

  async event(event: string, key: string, userId?: string) {
    await this.db.query('INSERT INTO login_events(event,key_hash,user_id) VALUES ($1,$2,$3)',
      [event, digest(key), userId]);
  }

  async limit(key: string, limit: number) {
    if (key.startsWith('login-ip:')) {
      // The count and the event must still be protected by the same transaction lock.
      const { rows } = await this.db.query<{ acquired: boolean }>(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired', ['limit:' + key]);
      if (!rows[0].acquired) throw new LoginAddressBusy();
    } else {
      await this.lock('limit:' + key);
    }
    const { rows } = await this.db.query(`SELECT count(*)::int AS total FROM login_events
      WHERE key_hash=$1 AND created_at > statement_timestamp() - interval '15 minutes'`, [digest(key)]);
    if (rows[0].total >= limit) limited();
  }

  async lookup(kind: string, subject: string): Promise<string | null> {
    const query = 'SELECT user_id FROM auth_identities WHERE kind=$1 AND subject=$2';
    const values = [kind, subject];
    const id = (await this.db.query(query, values)).rows[0]?.user_id;
    if (!id) return null;
    await this.lock('user:' + id);
    // The phone could have been rebound while waiting for the user's lock.
    if ((await this.db.query(query, values)).rows[0]?.user_id !== id) invalidProof();
    return id;
  }

  async profile(userId: string): Promise<Profile | undefined> {
    await this.db.query("SELECT set_config('app.user_id',$1,true)", [userId]);
    const { rows } = await this.db.query<Profile>(`
      SELECT display_name AS name, c.password_hash,
        (SELECT subject FROM auth_identities WHERE user_id=u.id AND kind='phone') AS phone,
        (SELECT subject FROM auth_identities WHERE user_id=u.id AND kind='account') AS account,
        EXISTS (SELECT FROM deletion_requests WHERE user_id=u.id) AS pending
      FROM users u LEFT JOIN credentials c ON c.user_id=u.id WHERE u.id=$1`, [userId]);
    return rows[0];
  }

  async members(id: string) {
    return (await this.db.query<MemberDto>(`
      SELECT member_id AS "memberId", workspace_id AS "workspaceId", workspace_name AS "workspaceName",
        role, number FROM auth_members($1)`, [id])).rows;
  }

  async view(session: Session, profile: Profile): Promise<UserDto> {
    const members = await this.members(session.user_id);
    const active = members.find(m => m.memberId === session.member_id && m.role === session.role) ?? null;
    if (active) {
      await this.db.query("SELECT set_config('app.workspace_id',$1,true)", [active.workspaceId]);
    } else if (session.member_id) {
      await this.db.query('UPDATE sessions SET member_id=NULL,role=NULL WHERE id=$1', [session.id]);
    }
    return {
      id: session.user_id, sessionId: session.id, personal: session.personal, name: profile.name,
      remainingMs: Math.max(0, Math.min(session.expires_at.getTime(),
        session.last_seen_at.getTime() + (session.personal ? 7 * 86400_000 : 15 * 60_000)) - Date.now()),
      account: profile.account, phone: profile.phone?.replace(/^(...)(....)/, '$1****') ?? null,
      hasPassword: !!profile.password_hash, deletionRequested: profile.pending, members, active,
    };
  }

  async session(token: string) {
    if (!token) return null;
    const sql = 'SELECT * FROM sessions WHERE token_hash=$1 AND ' + validSession;
    const args = [digest(token)];
    const initial = (await this.db.query<Session>(sql, args)).rows[0];
    if (!initial) return null;
    await this.lock('user:' + initial.user_id);
    const session = (await this.db.query<Session>(sql + ' FOR UPDATE', args)).rows[0];
    if (!session) return null;
    const profile = await this.profile(session.user_id);
    return profile ? { session, profile } : null;
  }

  async issue(userId: string, device: string, personal: boolean, token: string) {
    const profile = await this.profile(userId);
    if (!profile) invalidProof();
    const members = await this.members(userId);
    const active = members.length === 1 ? members[0] : null;
    const { rows } = await this.db.query<Session>(`INSERT INTO sessions
      (user_id,token_hash,device,personal,member_id,role,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,now()+CASE WHEN $4 THEN interval '30 days' ELSE interval '8 hours' END)
      RETURNING *`, [userId, digest(token), device, personal, active?.memberId, active?.role]);
    await this.event('login', userId, userId);
    return { session: rows[0], profile };
  }

  async setPassword(userId: string, next: string) {
    await this.db.query(`INSERT INTO credentials(user_id,password_hash) VALUES ($1,$2)
      ON CONFLICT(user_id) DO UPDATE SET password_hash=excluded.password_hash,updated_at=now()`,
    [userId, await hashPassword(next)]);
  }

  async revokeOthers(userId: string, currentId?: string) {
    await this.db.query(`UPDATE sessions SET revoked_at=now()
      WHERE user_id=$1 AND id IS DISTINCT FROM $2 AND revoked_at IS NULL`, [userId, currentId]);
  }

  async send(config: AuthConfig, phone: string, purpose: Purpose) {
    if (!config.sendSms) throw new AuthError('SMS_UNAVAILABLE', '当前环境暂未开通短信。', 503);
    await this.lock('sms:' + phone);
    const { rows } = await this.db.query(`SELECT count(*)::int AS total,
        bool_or(purpose=$2 AND created_at>statement_timestamp()-$3*interval '1 second') AS recent
        FROM sms_challenges WHERE phone=$1 AND created_at>statement_timestamp()-interval '1 hour'`,
      [phone, purpose, config.smsCooldownSeconds ?? 60]);
    if (rows[0].recent || rows[0].total >= 10) limited();
    const code = randomInt(1_000_000).toString().padStart(6, '0');
    await this.db.query('UPDATE sms_challenges SET used_at=now() WHERE phone=$1 AND purpose=$2 AND used_at IS NULL',
      [phone, purpose]);
    await this.db.query(`INSERT INTO sms_challenges(phone,purpose,code_hash,expires_at)
      VALUES ($1,$2,$3,now()+interval '5 minutes')`, [phone, purpose, await hashPassword(code)]);
    await config.sendSms(phone, code, purpose);
  }

  async consume(phone: string, purpose: Purpose, code: string) {
    const { rows } = await this.db.query(`SELECT id,code_hash FROM sms_challenges
      WHERE phone=$1 AND purpose=$2 AND used_at IS NULL AND attempts<5 AND expires_at>statement_timestamp()
      ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [phone, purpose]);
    if (!rows.length) invalidProof();
    const match = await checkPassword(rows[0].code_hash, code);
    const result = await this.db.query(`UPDATE sms_challenges SET attempts=attempts+1,
      used_at=CASE WHEN $2 THEN now() ELSE NULL END WHERE id=$1 AND expires_at>clock_timestamp()`,
      [rows[0].id, match]);
    if (!match || !result.rowCount) invalidProof();
  }

  async requireProfile(id: string) {
    const profile = await this.profile(id);
    if (!profile) throw new UnauthorizedException();
    return profile;
  }
}
