import { useEffect, useRef, useState } from 'react';
import { extensionQuestions } from '../../apps/api/src/extension-prompts';
export { extensionQuestions };
import { RequestFailure, requestKey, type Controls } from './auth';
import type { AnswerDraft, PaperQuestion, StudentPaper } from './paper-api';
import { errorText } from './study';

export const sources = { manual: '手动命题', lesson: '课后巩固', materials: '资料专题' };
export const kinds = { choice: '单选题', blank: '填空题', text: '简答题' };
export type Photo = string | { file: File; requestId: string };
export type Draft = Omit<AnswerDraft, 'fileIds'> & { fileIds: Photo[] };
type Address = Pick<AnswerDraft, 'questionId' | 'part' | 'extension'>;
type Edits = Map<string, Draft>;
type Book = {
  paper: StudentPaper;
  received: number;
  saved: Map<string, AnswerDraft>;
  edits: Edits;
};
type Action = 'start' | 'save' | 'check' | 'submit' | 'view' | 'request';

export const keyOf = ({ questionId, part, extension }: Address) => [questionId, part, Number(extension)].join('/');
export const partsOf = (q: PaperQuestion, extension: boolean) => extension
  ? extensionQuestions(q).map((_, i) => i)
  : q.parts.length ? q.parts.map((_, i) => i + 1) : [0];
export function field(q: PaperQuestion, part: number, extension: boolean): Address {
  return { questionId: q.id, part, extension };
}
function bookFor(paper: StudentPaper): Book {
  return { paper, received: performance.now(), edits: new Map(), saved: new Map(paper.drafts.map(d => [keyOf(d), d])) };
}
export function readDraft(book: Book, address: Address): Draft {
  const key = keyOf(address);
  // After a remote submission, keep unsent work in the conflict panel only.
  const local = !book.paper.receipt || address.extension ? book.edits.get(key) : undefined;
  return local || book.saved.get(key) || { ...address, body: '', revision: 0, fileIds: [] };
}
function changed(book: Book, draft: Draft) {
  return (book.saved.get(keyOf(draft))?.revision ?? 0) !== draft.revision;
}
export function missingParts(book: Book, q: PaperQuestion, extension = false) {
  return partsOf(q, extension).filter(part => {
    const saved = book.saved.get(keyOf(field(q, part, extension)));
    return !saved?.body.trim() && !saved?.fileIds.length;
  });
}
// A confirmation covers the snapshot the student saw and only the changes
// they asked us to save. Other devices can edit unrelated fields in between.
function versions(paper: StudentPaper, pending?: Edits) {
  const entry = ({ questionId, part, revision }: Draft, increment = 0) => ({ questionId, part, revision: revision + increment });
  const expected = new Map(paper.drafts.filter(d => !d.extension).map(d => [keyOf(d), entry(d)]));
  pending?.forEach((d, key) => {
    if (!d.extension) expected.set(key, entry(d, 1));
  });
  return [...expected.values()].sort((a, b) => a.questionId.localeCompare(b.questionId) || a.part - b.part);
}

// A draft may be edited again while its earlier snapshot is being uploaded.
// Only acknowledge that snapshot. Advance the revision beneath any later edits.
function reconcile(previous: Book, next: Book, sent: Edits, uploaded: Map<string, string>): Book {
  const edits = new Map(previous.edits);
  for (const [key, draft] of edits) {
    const saved = next.saved.get(key);
    // A new attempt can inherit every draft revision from the previous one.
    // Do not auto-submit or auto-save stale work across that boundary.
    if (!draft.extension && previous.paper.attempt !== next.paper.attempt && next.paper.returned) {
      edits.set(key, { ...draft, revision: -1 });
      continue;
    }
    if (!saved) continue;
    const photoId = (photo: Photo) => typeof photo === 'string' ? photo : uploaded.get(photo.requestId);
    const matches = (entry: Draft) => saved.body === entry.body && saved.fileIds.length === entry.fileIds.length &&
      saved.fileIds.every((id, i) => id === photoId(entry.fileIds[i]));
    const snapshot = sent.get(key);
    // A replay returns today's authorized view. It may already contain a
    // second device's newer work, even when our first request succeeded.
    if (matches(draft)) edits.delete(key);
    else if (snapshot && saved.revision === snapshot.revision + 1 && matches(snapshot)) {
      const fileIds = draft.fileIds.map(photo => photoId(photo) || photo);
      edits.set(key, { ...draft, revision: saved.revision, fileIds });
    }
  }
  return { ...next, edits };
}

// Keep even a backlog of long, offline answers below the JSON request limit.
function batches(edits: Edits) {
  const result: Edits[] = [];
  let batch: Edits = new Map();
  let bytes = 0;
  for (const [key, draft] of edits) {
    const size = new TextEncoder().encode(JSON.stringify({ ...draft, fileIds: [] })).length + 512;
    if (bytes + size > 1_900_000) {
      result.push(batch);
      batch = new Map();
      bytes = 0;
    }
    bytes += size;
    batch.set(key, draft);
  }
  if (batch.size) result.push(batch);
  return result;
}

export function usePaper(auth: Controls, initial: StudentPaper) {
  const [book, setBook] = useState(() => bookFor(initial));
  const { paper, edits } = book;
  const { recipientId } = paper;
  const [busy, setBusy] = useState<Action>();
  const [error, setError] = useState('');
  const [revoked, setRevoked] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [uncertain, setUncertain] = useState(false);
  const [checking, setChecking] = useState(false);
  const [reason, setReason] = useState('');
  const [refresh, setRefresh] = useState(false);
  const active = useRef<AbortController | null>(null);
  const attempts = useRef(new Map<string, { json: string; id: string }>());
  const uploaded = useRef(new Map<string, string>());
  const conflicts = [...edits.values()].filter(draft => changed(book, draft) || (draft.extension ? paper.returned : paper.receipt));
  const dirty = edits.size > 0;
  const locked = (!!busy && busy !== 'save' && busy !== 'view') || uncertain || checking;
  const canSave = dirty && !offline && !busy && !locked && !conflicts.length && (!paper.expired || !!paper.receipt);
  const leave = dirty || reason ? '尚有更改只保留在本页。离开后会丢失这些更改，确认离开？' :
    uncertain || busy === 'submit' ? '交卷结果尚未确认，离开后请重新查看回执。确认离开？' :
    busy || (paper.startedAt && (paper.minutes || paper.returned) && !paper.receipt && !paper.expired)
      ? '离开不会暂停计时或取消已发出的请求，确认离开？' : undefined;

  function edit(draft: Draft) {
    setBook(current => ({ ...current, edits: new Map(current.edits).set(keyOf(draft), draft) }));
  }

  function resolve(draft: Draft, keep: boolean) {
    const key = keyOf(draft);
    setBook(current => {
      const edits = new Map(current.edits);
      if (keep) edits.set(key, { ...draft, revision: current.saved.get(key)?.revision ?? 0 });
      else edits.delete(key);
      return { ...current, edits };
    });
    setError('');
  }

  async function run(action: Action) {
    if (active.current || revoked || !navigator.onLine) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(action);
    setError('');
    const { signal } = controller;
    let sending = false;
    let latest = paper;
    const correction = paper.returned ? { attempt: paper.attempt } : {};
    const changedElsewhere = '另一台设备更新了作答，请重新检查后再交卷。';
    function accept(value: StudentPaper, sent: Edits = new Map()) {
      signal.throwIfAborted();
      const next = bookFor(value);
      latest = value;
      setBook(previous => reconcile(previous, next, sent, uploaded.current));
      if (value.receipt || value.returned || value.exception === 'requested') setReason('');
      if (value.receipt || value.expired) setChecking(false);
    }
    async function load() {
      const value = await auth.academic<StudentPaper>('/papers/view', { recipientId }, signal);
      accept(value);
      setUncertain(false);
      return value;
    }
    async function write(command: string, fields: object = {}, sent?: Edits) {
      const body = { recipientId, ...correction, ...fields };
      const json = JSON.stringify(body);
      let retry = attempts.current.get(command);
      if (retry?.json !== json) {
        retry = { json, id: requestKey() };
        attempts.current.set(command, retry);
      }
      const value = await auth.academic<StudentPaper>('/papers/' + command, body, signal, retry.id);
      accept(value, sent);
      attempts.current.delete(command);
    }
    async function save(batch: Edits) {
      const entries: AnswerDraft[] = [];
      for (const draft of batch.values()) {
        const { questionId, part, extension } = draft;
        const fileIds: string[] = [];
        for (const photo of draft.fileIds) {
          if (typeof photo === 'string') { fileIds.push(photo); continue; }
          const { file, requestId } = photo;
          let id = uploaded.current.get(requestId);
          if (!id) {
            const form = new FormData();
            form.set('meta', JSON.stringify({ recipientId, questionId, part, extension, ...correction }));
            form.set('file', file);
            const result = await auth.academic<{ fileId: string }>('/papers/image', form, signal, requestId);
            id = result.fileId;
            uploaded.current.set(requestId, id);
          }
          fileIds.push(id);
        }
        entries.push({ ...draft, fileIds });
      }
      await write('draft', { entries }, batch);
    }
    try {
      if (action === 'start') await write('start');
      if (action === 'request') await write('request', { reason: reason.trim() });
      if (action === 'view') {
        const result = await load();
        if (checking && !result.receipt && (result.attempt !== paper.attempt || JSON.stringify(versions(paper)) !== JSON.stringify(versions(result)))) {
          setChecking(false);
          setError(changedElsewhere);
        }
        if (uncertain && !result.receipt) setError('暂未查到交卷回执，请核对已保存的作答后再提交。');
      }
      if (action === 'save' || action === 'check') {
        for (const batch of batches(edits)) await save(batch);
      }
      if (action === 'check' || action === 'submit') {
        const previous = versions(paper, edits);
        const result = await load();
        if (result.receipt || result.expired) return;
        const entries = versions(result);
        if (result.attempt !== paper.attempt || JSON.stringify(previous) !== JSON.stringify(entries)) {
          setChecking(false);
          setError(changedElsewhere);
          return;
        }
        if (action === 'check') { setChecking(true); return; }
        const snapshot = bookFor(result);
        const allowMissing = result.questions.some(q => missingParts(snapshot, q).length);
        sending = true;
        await write('submit', { entries, allowMissing });
        setChecking(false);
        if (!latest.receipt) setUncertain(true);
      }
    } catch (e) {
      if (signal.aborted) return;
      setChecking(false);
      const status = e instanceof RequestFailure ? e.status : undefined;
      if (status === 403 || status === 404) { setRevoked(true); return; }
      if (sending && (!status || status >= 500 || status === 408)) {
        setUncertain(true);
        return;
      }
      setError(errorText(e));
      if (status === 409 || status === 410) {
        try { await load(); } catch (failure) {
          if (failure instanceof RequestFailure && [403, 404].includes(failure.status || 0)) setRevoked(true);
        }
      }
    } finally {
      active.current = null;
      if (!signal.aborted) setBusy(undefined);
    }
  }

  // Pending text, files and retries live in this mounted identity only.
  useEffect(() => {
    function online() { setOffline(false); setRefresh(true); }
    function disconnect() { setOffline(true); }
    function resume() { if (!document.hidden && navigator.onLine) setRefresh(true); }
    window.addEventListener('online', online);
    window.addEventListener('offline', disconnect);
    document.addEventListener('visibilitychange', resume);
    return () => {
      active.current?.abort();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', disconnect);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);
  useEffect(() => {
    if (!leave || revoked) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [leave, revoked]);
  useEffect(() => {
    if (!paper.expired && !paper.receipt) {
      const remaining = Date.parse(paper.deadline) - Date.parse(paper.serverTime);
      const timer = window.setTimeout(() => setRefresh(true), Math.min(2_000_000_000, Math.max(500, remaining + 250)));
      return () => window.clearTimeout(timer);
    }
  }, [paper]);
  useEffect(() => {
    if (refresh && !busy && !offline && !revoked) {
      setRefresh(false);
      void run('view');
    }
  }, [refresh, busy, offline, revoked]);
  useEffect(() => {
    if (!canSave || error || refresh || revoked) return;
    const timer = window.setTimeout(() => void run('save'), 1000);
    return () => window.clearTimeout(timer);
  }, [canSave, edits, error, refresh, revoked]);

  return { book, busy, error, revoked, offline, uncertain, checking, reason, conflicts, dirty, locked,
    canSave, leave, run, edit, resolve, setReason, cancelCheck: () => setChecking(false) };
}
export type PaperSession = ReturnType<typeof usePaper>;
