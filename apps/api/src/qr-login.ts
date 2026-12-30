import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AuthError, AuthStore, csrfFor, digest, newToken, validSession } from './auth-store';
import { acceptTrial } from './privacy-service';

export type QrAction = 'qr-start' | 'qr-status' | 'qr-cancel' | 'qr-exchange' | 'qr-scan' | 'qr-decide';
type QrChallenge = {
  id: string; device: string; state: 'pending' | 'scanned' | 'approved' | 'cancelled' | 'used';
  scanner_hash: string | null; scan_hash: string; expires_at: Date; valid: boolean;
};

const unavailable = () => new AuthError('QR_INVALID', '登录码已失效，请在电脑上重新生成。', 409);
const mismatch = () => new AuthError('QR_SCANNER', '扫码账号或设备已变化，请重新生成登录码。', 409);
const guestHash = (guest: string) => digest('qr-guest:' + guest);

// The digits are only for visual comparison. Neither the challenge ID nor
// these digits can be used as a replacement for the scan link or the cookie.
function describe(row: QrChallenge) {
  const matchCode = String(parseInt(row.scan_hash.slice(0, 8), 16) % 10000).padStart(4, '0');
  return { id: row.id, device: row.device, state: row.valid ? row.state : 'expired',
    expiresAt: row.expires_at.toISOString(), matchCode };
}

function fields(input: Record<string, unknown>, ...allowed: string[]) {
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new BadRequestException();
}

export async function dismissQr(store: AuthStore, guest: string) {
  if (guest) await store.db.query('DELETE FROM qr_login_challenges WHERE guest_hash=$1', [guestHash(guest)]);
}

// Called only after AuthService has verified request origin, session/guest
// cookie, CSRF and whether this is the signed-in or signed-out side.
export async function qrLogin(store: AuthStore, action: QrAction, input: Record<string, unknown>,
  guest: string, token: string, device: string, address: string) {
  const db = store.db;
  if (action === 'qr-start') {
    fields(input, 'consent', 'trialVersion');
    if (input.consent !== true || input.trialVersion !== 'trial-v2') throw new BadRequestException();
    const key = 'qr-start:' + address;
    await store.limit(key, 120);
    await store.event('qr-start', key);
    const scan = newToken();
    await db.query('DELETE FROM qr_login_challenges WHERE expires_at<=statement_timestamp()');
    const { rows: [row] } = await db.query<QrChallenge>(`
      INSERT INTO qr_login_challenges(guest_hash,scan_hash,device,expires_at)
      VALUES($1,$2,$3,clock_timestamp()+interval '120 seconds')
      ON CONFLICT(guest_hash) DO UPDATE SET id=excluded.id,scan_hash=excluded.scan_hash,
        scanner_hash=NULL,device=excluded.device,state='pending',
        created_at=excluded.created_at,expires_at=excluded.expires_at RETURNING *,true AS valid`,
    [guestHash(guest), digest(scan), device]);
    return { body: { ...describe(row), scan } };
  }

  if (action === 'qr-scan' || action === 'qr-decide') {
    const deciding = action === 'qr-decide';
    fields(input, 'scan', ...(deciding ? ['approve'] : []));
    if (typeof input.scan !== 'string' || !/^[a-f0-9]{64}$/.test(input.scan)
      || (deciding && typeof input.approve !== 'boolean')) throw new BadRequestException();
    const { rows: [row] } = await db.query<QrChallenge>(`
      SELECT *,expires_at>clock_timestamp() AS valid FROM qr_login_challenges WHERE scan_hash=$1 FOR UPDATE`,
    [digest(input.scan)]);
    if (!row || !row.valid || row.state === 'used' || row.state === 'cancelled') throw unavailable();
    const scanner = digest(token);
    if (row.scanner_hash && row.scanner_hash !== scanner) throw mismatch();
    if (deciding && !row.scanner_hash) throw new ConflictException();
    if (row.state === 'approved' && deciding && input.approve !== true) throw unavailable();
    const state = deciding ? (input.approve ? 'approved' : 'cancelled')
      : row.state === 'pending' ? 'scanned' : row.state;
    const changed = await db.query(`UPDATE qr_login_challenges SET scanner_hash=$2,state=$3
      WHERE id=$1 AND expires_at>clock_timestamp()`, [row.id, scanner, state]);
    if (!changed.rowCount) throw unavailable();
    return { body: describe({ ...row, state }) };
  }

  fields(input, 'id');
  const id = input.id;
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
    throw new BadRequestException();
  const args = [id, guestHash(guest)];
  const { rows: [challenge] } = await db.query<QrChallenge>(`
    SELECT *,expires_at>clock_timestamp() AS valid FROM qr_login_challenges
    WHERE id=$1 AND guest_hash=$2`, args);
  if (!challenge) throw new NotFoundException();
  if (action === 'qr-status') return { body: describe(challenge) };
  if (!challenge.valid || challenge.state === 'used') throw unavailable();
  if (action === 'qr-cancel') {
    const result = await db.query(`UPDATE qr_login_challenges SET state='cancelled'
      WHERE id=$1 AND guest_hash=$2 AND state<>'used' AND expires_at>clock_timestamp()`, args);
    if (!result.rowCount) throw unavailable();
    return { body: describe({ ...challenge, state: 'cancelled' }) };
  }
  if (action !== 'qr-exchange' || challenge.state !== 'approved') throw unavailable();

  // Mirror AuthStore.session's lock order. A remote logout, token rotation,
  // password reset, duplicate exchange or concurrent cancellation wins if it
  // commits before collection. Recheck after acquiring the user lock.
  const lookup = 'SELECT user_id FROM sessions WHERE token_hash=$1 AND ' + validSession;
  const proof = [challenge.scanner_hash];
  const userId: string | undefined = (await db.query(lookup, proof)).rows[0]?.user_id;
  if (!userId) throw mismatch();
  await store.lock('user:' + userId);
  if ((await db.query(lookup + ' FOR UPDATE', proof)).rows[0]?.user_id !== userId) throw mismatch();
  const consumed = await db.query(`UPDATE qr_login_challenges SET state='used'
    WHERE id=$1 AND guest_hash=$2 AND state='approved' AND scanner_hash=$3
      AND expires_at>clock_timestamp()`, [...args, ...proof]);
  if (!consumed.rowCount) throw unavailable();
  const fresh = newToken();
  const { session, profile } = await store.issue(userId, challenge.device, false, fresh);
  await acceptTrial(store.db, userId, 'trial-v2');
  await store.event('qr-login', userId, userId);
  return { body: { user: await store.view(session, profile), csrf: csrfFor(fresh) }, token: fresh };
}
