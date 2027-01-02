import { useCallback, useEffect, useRef, useState } from 'react';
import { RequestFailure, requestKey, type Controls, type User } from './auth';
import type { components } from './generated/api';
import { errorText, type Navigate, type Route } from './study';

type Schemas = components['schemas'];
export type MailList = Schemas['MailListDto'];
export type Room = Schemas['MailRoomDto'];
export type Detail = Schemas['MailDetailDto'];
export type Preview = Schemas['ReminderPreviewDto'];
export type Receipt = Schemas['MailReceiptDto'];
export type Sent = Schemas['ReminderSentDto'];
export type MessageProps = {
  auth: Controls; route: Route; user: User; go: Navigate; back: () => void; drafts: Map<string, string>;
  desktop?: boolean; mobile?: boolean; onAppearance?: () => void; studio?: boolean; rootTab?: boolean;
};
export const box = (name: string) => '/community/message-' + name;
export const canNotify = (room: Room) => room.kind === 'class' && room.canPublish === true;
export const forbidden = (e: unknown) =>
  e instanceof RequestFailure && [401,403,404].includes(e.status ?? 0);

export const entryKey = (room: string, purpose = 'chat') => JSON.stringify([room, purpose]);
export function forget(drafts: Map<string, string>, room: string) {
  for (const purpose of ['chat', 'notice', 'team']) {
    const key = entryKey(room, purpose);
    drafts.delete(key);
    drafts.delete(key + ':request');
  }
}

// This map lives only for the active account. Keep an uncertain send's request id
// when moving between conversations, without persisting message text on disk.
export function useDraft({ drafts, auth }: MessageProps, key: string, initial = '', keepCleared = true) {
  const [value, set] = useState(() => drafts.get(key) ?? initial);
  const [saving, busy] = useState(false);
  const [error, report] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const retryKey = key + ':request';
  function change(next: string) {
    if (pending.current) return;
    set(next);
    report('');
    if (next || (initial && keepCleared)) drafts.set(key, next);
    else drafts.delete(key);
  }
  async function send<T>(action: string, payload: object, done: (data: T) => void,
    failure?: (e: unknown) => boolean) {
    if (pending.current) return;
    const request = JSON.stringify([action, payload]);
    const previous = drafts.get(retryKey);
    const [last, id] = previous ? JSON.parse(previous) : [];
    const attempt = request === last ? id : requestKey();
    drafts.set(retryKey, JSON.stringify([request, attempt]));
    const controller = new AbortController();
    pending.current = controller;
    busy(true);
    report('');
    try {
      const result = await auth.academic<T>(box(action), payload, controller.signal, attempt);
      if (controller.signal.aborted) return;
      drafts.delete(retryKey);
      drafts.delete(key);
      set('');
      done(result);
    } catch (e) {
      if (controller.signal.aborted) return;
      if (forbidden(e)) {
        drafts.delete(retryKey);
        drafts.delete(key);
        set('');
      }
      if (!failure?.(e)) report(errorText(e));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) busy(false);
    }
  }
  return { value, change, saving, error, send };
}

// Refetch in the foreground. Abort old reads on navigation, manual refresh or
// mutation so late responses cannot restore a cleared or inaccessible room.
export function useMessages<T>(auth: Controls, name: 'list' | 'detail' | 'feed', body: object) {
  const key = JSON.stringify([name, body]);
  const [version, refresh] = useState(0);
  const [state, set] = useState<{ key: string; data?: T; error?: string; denied?: boolean }>({ key: '' });
  const academic = useRef(auth.academic);
  academic.current = auth.academic;
  const reload = useCallback(() => refresh(n => n + 1), []);
  const deny = useCallback(() => set({ key, denied: true }), [key]);
  const denied = state.key === key && state.denied;
  useEffect(() => {
    if (denied) return;
    const [method, params] = JSON.parse(key);
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let loading = false;
    async function load() {
      if (signal.aborted || loading) return;
      window.clearTimeout(timer);
      loading = true;
      try {
        const data = await academic.current<T>(box(method), params, signal);
        if (!signal.aborted) set({ key, data });
      } catch (e) {
        if (signal.aborted) return;
        if (forbidden(e)) { deny(); return; }
        set(old => ({ key, data: old.key === key ? old.data : undefined, error: errorText(e) }));
      } finally {
        loading = false;
        if (!signal.aborted) timer = window.setTimeout(() => {
          if (!document.hidden) void load();
        }, method==='feed' && params.offset ? 60000 : 5000);
      }
    }
    function resume() { if (!document.hidden) void load(); }
    void load();
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [key, version, deny, denied]);
  return { ...(state.key === key ? state : {}), reload, deny };
}
