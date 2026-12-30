import { useEffect, useRef, useState } from 'react';
import { checkReadiness } from './readiness';
import type { components } from './generated/api';

type Schemas = components['schemas'];
export type Member = Schemas['MemberDto'];
export type User = Schemas['UserDto'];
export type Device = Schemas['SessionDto'];
type Me = Schemas['MeDto'];
type Purpose = Schemas['SmsBody']['purpose'];
type Commands = {
  'qr-exchange': Schemas['QrChallengeBody'];
  password: Schemas['LoginBody'];
  phone: Schemas['PhoneBody'];
  reset: Schemas['ResetBody'];
  bind: Schemas['BindBody'];
  'change-password': Schemas['ChangeBody'];
  'delete-request': Schemas['ProofBody'];
  revoke: Schemas['RevokeBody'];
  join: Schemas['InviteBody'];
  switch: Schemas['SwitchBody'];
  personal: Record<string, never>;
  leave: Record<string, never>;
  logout: Record<string, never>;
};
type QrActions = {
  'qr-start': Schemas['QrStartBody'];
  'qr-status': Schemas['QrChallengeBody'];
  'qr-cancel': Schemas['QrChallengeBody'];
  'qr-scan': Schemas['QrScanBody'];
  'qr-decide': Schemas['QrDecisionBody'];
};
export type Controls = {
  busy: boolean;
  disconnected: boolean;
  message: string;
  notify: (message: string) => void;
  sendCode: (phone: string, purpose: Purpose) => Promise<boolean>;
  post: <K extends keyof Commands>(action: K, payload: Commands[K], success?: () => void) => void;
  qr: <K extends keyof QrActions>(action: K, payload: QrActions[K]) =>
    Promise<K extends 'qr-start' ? Schemas['QrStartDto'] : Schemas['QrStatusDto']>;
  loadDevices: (show: (devices: Device[]) => void, preview?: AbortSignal) => void;
  refresh: (success?: () => void) => void;
  academic: <T>(path: string, body?: object, signal?: AbortSignal, idempotencyKey?: string) => Promise<T>;
};

export class RequestFailure extends Error {
  constructor(readonly code: string, message: string, readonly status?: number) { super(message); }
}

// Some mobile browsers expose getRandomValues but not randomUUID on local networks.
export function requestKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

async function request(path: string, signal: AbortSignal, csrf?: string, body?: object) {
  const res = await fetch('/auth/' + path, {
    signal, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    ...(csrf && {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(body),
    }),
  });
  if (!res.ok) {
    const failure = await res.json().catch(() => null);
    throw new RequestFailure(res.status === 401 ? 'UNAUTHORIZED' : failure?.code || 'HTTP_ERROR',
      failure?.message || '请求失败，请重试。', res.status);
  }
  const data = await res.json();
  return data;
}

function snapshot(value: Me): Me {
  if (!value?.csrf || (value.user !== null && (!value.user?.sessionId || !Array.isArray(value.user.members)))) {
    throw Error('Invalid session response');
  }
  return value;
}

// A session or identity change remounts the whole account tree, dropping every
// draft and device list. A theme change deliberately leaves that tree mounted.
export function identity(me: Me | null) {
  const u = me?.user;
  return [u?.sessionId, u?.id, u?.active?.memberId, u?.active?.role].join('/');
}

export function useSession() {
  const [me, display] = useState<Me | null>(null);
  const [failed, fail] = useState(false);
  const [busy, lock] = useState(false);
  const [verifying, verify] = useState(false);
  const [disconnected, disconnect] = useState(!navigator.onLine);
  const retryOnline = useRef(false);
  const [message, notify] = useState('');
  const state = useRef<Me | null>(null);
  const active = useRef<AbortController | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const workspace = useRef(new AbortController());

  function apply(next: Me | null) {
    if (identity(state.current) !== identity(next) || state.current?.csrf !== next?.csrf) {
      workspace.current.abort();
      workspace.current = new AbortController();
    }
    disconnect(!navigator.onLine);
    state.current = next;
    display(next);
    if (next) fail(false);
  }

  // Serialize user actions. A forced recheck supersedes all older reads and
  // submissions, even when a browser delivers an aborted response late.
  async function run(work: (signal: AbortSignal) => Promise<() => void>, mode: 'action' | 'boot' | 'verify' | 'mutation' = 'action') {
    if (active.current && (mode === 'action' || mode === 'mutation')) return false;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 12000);
    lock(true);
    verify(mode === 'verify');
    if (mode === 'boot') { apply(null); fail(false); }
    try {
      const commit = await work(controller.signal);
      if (active.current !== controller) return false;
      commit();
      return true;
    } catch (error) {
      if (active.current !== controller) return false;
      const uncertain = !(error instanceof RequestFailure) || (error.status ?? 0) >= 500 || error.status === 408;
      if (mode === 'boot' || mode === 'verify') {
        apply(null);
        fail(true);
      } else if (error instanceof RequestFailure && ['UNAUTHORIZED', 'CSRF_INVALID'].includes(error.code)) {
        reconnect('登录状态已变化，请重新登录。');
      } else if (mode === 'mutation' && uncertain) {
        // A lost response can hide a successful switch or logout. Never repeat
        // the command. Hide the workspace until the server confirms its owner.
        revalidate(true);
      } else if (uncertain && state.current?.user) {
        disconnect(true);
      } else {
        notify(error instanceof RequestFailure && error.message || '暂时无法连接，请检查网络后重试。');
      }
      return false;
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        lock(false);
        verify(false);
        if (retryOnline.current) {
          retryOnline.current = false;
          if (navigator.onLine) recover();
        }
      }
    }
  }

  function reconnect(reason = '') {
    notify(reason);
    void run(async signal => {
      await checkReadiness(signal);
      const next = snapshot(await request('me', signal));
      return () => {
        apply(next);
        if (next.user && reason) notify('登录状态已更新');
      };
    }, 'boot');
  }

  function accept(next: Me, success?: () => void) {
    const previous = state.current;
    apply(next);
    if (identity(next) === identity(previous)) success?.();
    else notify(next.user ? '登录状态已更新' : '登录已失效，请重新登录。');
  }

  function refresh(success?: () => void) {
    void run(async signal => {
      const next = snapshot(await request('me', signal));
      return () => accept(next, success);
    });
  }

  function recover() {
    if (active.current) retryOnline.current = true;
    else if (state.current) refresh();
    else reconnect();
  }

  function revalidate(lostResponse = false) {
    void run(async signal => {
      const next = snapshot(await request('me', signal));
      return () => {
        const changed = identity(next) !== identity(state.current) || next.csrf !== state.current?.csrf;
        accept(next);
        if (lostResponse) {
          if (changed) channel.current?.postMessage('refresh');
          else notify('未收到操作结果，请核对后再试。');
        }
      };
    }, 'verify');
  }

  useEffect(() => {
    reconnect();
    const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('afterbell-online-auth') : null;
    channel.current = bus;
    if (bus) bus.onmessage = () => revalidate();
    function resume(event: PageTransitionEvent) { if (event.persisted) revalidate(); }
    function offline() { disconnect(true); }
    window.addEventListener('offline', offline);
    window.addEventListener('online', recover);
    function recheck() { if (!document.hidden && state.current) refresh(); }
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      active.current?.abort();
      workspace.current.abort();
      active.current = null;
      bus?.close();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', recover);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, []);

  useEffect(() => {
    if (!me?.user) return;
    // A classroom action may have advanced last_seen_at since the last /me.
    // This read never extends the session. Keep the account mounted only if the
    // server confirms the same identity. A failed recheck also clears the tree.
    const timer = window.setTimeout(() => {
      if (state.current !== me) return;
      revalidate();
    }, me.user.remainingMs + 250);
    return () => window.clearTimeout(timer);
  }, [me]);

  const controls: Controls = {
    busy, disconnected, message, notify, refresh,
    async qr(action, payload) {
      if (!me || state.current?.csrf !== me.csrf) throw new Error('登录信息已变化。');
      const signal = AbortSignal.any([workspace.current.signal, AbortSignal.timeout(8000)]);
      try {
        const result = await request(action, signal, me.csrf, payload);
        signal.throwIfAborted();
        return result;
      } catch (e) {
        if (!signal.aborted && e instanceof RequestFailure && ['UNAUTHORIZED','CSRF_INVALID'].includes(e.code))
          reconnect('登录状态已变化，请重新确认。');
        throw e;
      }
    },
    async academic<T>(path: string, body: object = {}, signal?: AbortSignal,
      idempotencyKey: string = requestKey()): Promise<T> {
      const prefix = path.startsWith('/auth/privacy/') ? '/auth/privacy/' : path.startsWith('/agent/') ? '/agent/' : path.startsWith('/community/') ? '/community/' : path.startsWith('/grades/') ? '/grades/' : path.startsWith('/papers/') ? '/papers/' : path.startsWith('/materials/') ? '/materials/' : path.startsWith('/lessons/') ? '/lessons/' : '/academic/';
      const action = path.startsWith(prefix) ? path.slice(prefix.length) : path;
      const workspaceId = me?.user?.active?.workspaceId;
      if (!me?.user || (!workspaceId && action !== 'enroll' && path !== '/auth/privacy/status') || !/^[a-z_-]+$/.test(action))
        throw Error('请先选择教学空间。');
      if (state.current?.csrf !== me.csrf || identity(state.current) !== identity(me))
        throw new DOMException('身份已改变', 'AbortError');
      const context = workspace.current.signal;
      const timeout = AbortSignal.timeout(prefix === '/materials/' || prefix === '/agent/' || action === 'image' ? 60000 : 15000);
      const requestSignal = AbortSignal.any(signal ? [context, signal, timeout] : [context, timeout]);
      const response = await fetch(prefix + action, {
        signal: requestSignal, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
        method: 'POST',
        headers: {
          ...(!(body instanceof FormData) && { 'Content-Type': 'application/json' }),
          'X-CSRF-Token': me.csrf, 'Idempotency-Key': idempotencyKey,
          ...(workspaceId && { 'X-Workspace-Id': workspaceId }),
        },
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
      // A proxy can return HTML instead of the usual JSON on a 401.
      requestSignal.throwIfAborted();
      if (response.status === 401) {
        reconnect('登录已失效，请重新登录。');
        throw new RequestFailure('UNAUTHORIZED', '登录已失效，请重新登录。', 401);
      }
      const value = response.ok && ((prefix === '/materials/' && action === 'download') || ((prefix === '/papers/' || prefix === '/grades/') && action === 'photo'))
        ? await response.blob() : await response.json();
      requestSignal.throwIfAborted();
      if (!response.ok) {
        if (value.code === 'CSRF_INVALID') {
          reconnect('登录状态已改变，请重新确认。');
        } else if (response.status === 403) {
          refresh();
        }
        throw new RequestFailure(value.code, value.message || '请求失败，请重试。', response.status);
      }
      if (action === 'enroll' && value.memberId !== me.user.active?.memberId) {
        channel.current?.postMessage('refresh');
      }
      return value as T;
    },
    async sendCode(phone, purpose) {
      return run(async signal => {
        const data = await request('sms', signal, me!.csrf, { phone, purpose });
        if (data?.ok !== true) throw Error('SMS unavailable');
        return () => notify(import.meta.env.DEV && data.delivery==='local'
          ? '请在本机 dev-sms.json 查看模拟验证码'
          : '验证码已发送，请及时查看。');
      });
    },
    post(action, payload, success) {
      notify('');
      const changesSession = action !== 'revoke' && action !== 'reset';
      void run(async signal => {
        const next = snapshot(await request(action, signal, me!.csrf, payload));
        return () => {
          apply(next);
          if (next.csrf !== me?.csrf || identity(next) !== identity(me)) channel.current?.postMessage('refresh');
          success?.();
        };
      }, changesSession ? 'mutation' : 'action');
    },
    loadDevices(show, preview) {
      async function readDevices(signal: AbortSignal) {
        const data = await request('sessions', signal, me!.csrf);
        if (!Array.isArray(data.sessions)
          || !data.sessions.some((device: Device) => device.current && device.id === me?.user?.sessionId)) {
          throw Error('Invalid device list');
        }
        return () => {
          disconnect(!navigator.onLine);
          show(data.sessions);
        };
      }
      if (!preview) {
        void run(readDevices);
        return;
      }
      // The overview's optional count must not lock password or device navigation.
      // Discard the read when the view, workspace or session changes.
      const signal = AbortSignal.any([preview, workspace.current.signal, AbortSignal.timeout(12000)]);
      void readDevices(signal).then(commit => {
        if (!signal.aborted) commit();
      }, error => {
        if (!signal.aborted && error instanceof RequestFailure && ['UNAUTHORIZED', 'CSRF_INVALID'].includes(error.code))
          reconnect('登录状态已变化，请重新确认。');
      });
    },
  };
  return { me, failed, verifying, reconnect, controls };
}
