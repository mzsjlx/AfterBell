import { useEffect, useRef, useState } from 'react';
import { RequestFailure, type Controls } from './auth';
import { errorText } from './study';
import type { components } from './generated/api';

type Schemas = components['schemas'];
export type Attendee = Schemas['AttendeeDto'];
export type Attendance = Attendee['status'];
export type LessonSummary = Schemas['LessonSummaryDto'];
export type Lesson = Schemas['LessonSnapshotDto'];
export type LessonList = Schemas['LessonListDto'];

export function canReplace(current: Lesson | undefined, next: Lesson) {
  if (!current) return true;
  if (current.id !== next.id || current.version > next.version || (current.endedAt && !next.endedAt)) return false;
  return next.version > current.version || Date.parse(next.serverTime) >= Date.parse(current.serverTime);
}

// A mounted view owns one request at a time. Resuming after a lost connection
// always reads an authorized snapshot before resubscribing at its version.
export function useLessons(auth: Controls, lessonId?: string, groupId?: string) {
  const [list, showList] = useState<LessonList>();
  const [lesson, showLesson] = useState<Lesson>();
  const [error, setError] = useState('');
  const [offline, markOffline] = useState(false);
  const [retry, increment] = useState(0);
  const reload = () => increment(n => n + 1);
  const request = useRef(auth.academic);
  request.current = auth.academic;
  const latest = useRef<Lesson | undefined>(undefined);
  const denied = useRef(false);
  const [deadline, setDeadline] = useState(0);

  function accept(next: Lesson) {
    if (denied.current || next.id !== lessonId || !canReplace(latest.current, next)) return;
    latest.current = next;
    showLesson(next);
    setDeadline(next.expiresAt ? Date.now() + Date.parse(next.expiresAt) - Date.parse(next.serverTime) : 0);
  }

  function failed(reason: unknown) {
    if (reason instanceof RequestFailure && [401, 403, 404].includes(reason.status || 0)) {
      denied.current = true;
      latest.current = undefined;
      showLesson(undefined);
      showList(undefined);
      setDeadline(0);
      setError(errorText(reason));
      return true;
    }
    return false;
  }

  useEffect(() => {
    let timer: number;
    let active: AbortController | undefined;
    let failures = 0;
    denied.current = false;
    setError('');
    // A teacher can be monitoring a separate projection window.
    // Keep the watch alive without extending the idle session.
    const background = () => document.hidden && !latest.current?.roster;

    function stop() {
      window.clearTimeout(timer);
      active?.abort();
    }
    async function read(reset: boolean) {
      stop();
      // A direct navigation still gets one snapshot. Do not poll in the
      // background, or cancel a just-requested snapshot on a focus change.
      if (denied.current || (!reset && background()) || (!reset && latest.current?.endedAt)) return;
      active = new AbortController();
      const { signal } = active;
      let delay = lessonId ? 100 : groupId ? 3500 : 6000;
      try {
        if (lessonId) {
          // Only explicit entry counts as user activity on a public device.
          // Version zero requests an immediate snapshot without extending idle time.
          const version = latest.current ? (reset ? 0 : latest.current.version) : undefined;
          const path = version === undefined ? '/lessons/detail' : '/lessons/watch';
          const data = await request.current<Lesson>(path, { lessonId, version }, signal);
          if (signal.aborted || denied.current) return;
          accept(data);
        } else {
          const data = await request.current<LessonList>('/lessons/list', { groupId, limit: groupId ? 1 : 100 }, signal);
          if (signal.aborted || denied.current) return;
          showList(data);
        }
        failures = 0;
        setError('');
        markOffline(false);
      } catch (reason) {
        if (signal.aborted || failed(reason)) return;
        markOffline(true);
        if (!latest.current) setError(errorText(reason));
        delay = Math.min(10000, 1000 * 2 ** failures++);
      } finally {
        if (active?.signal === signal) active = undefined;
      }
      if (!signal.aborted && !background() && !latest.current?.endedAt) {
        timer = window.setTimeout(() => void read(failures > 0), delay);
      }
    }
    function resume() { void read(true); }
    function visibility() {
      if (background()) window.clearTimeout(timer);
      else if (!document.hidden && (!active || active.signal.aborted || latest.current)) resume();
    }
    function disconnected() {
      if (latest.current?.endedAt) return;
      stop();
      markOffline(true);
      if (!latest.current) setError('网络已断开，正在等待重连');
    }
    resume();
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stop();
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [lessonId, groupId, retry]);
  return { list, lesson, deadline, error, offline, accept, failed, reload };
}
