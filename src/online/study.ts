import { useCallback, useEffect, useRef, useState } from 'react';
import { requestKey, type Controls } from './auth';

import type { components } from './generated/api';
import type { Tool } from './Interactions';

type Schemas = components['schemas'];
export type MaterialRef = { id: string; revision: number; groupId?: string };
export type Term = Schemas['TermDto'];
export type Group = Schemas['GroupDto'];
export type Catalog = Schemas['CatalogDto'];
export type Student = Schemas['StudentDto'];
export type Roster = Schemas['RosterDto'];
export type StudyPage = 'courses' | 'schedule' | 'assistant' | 'agent' | 'create' | 'enroll' | 'detail' | 'roster' | 'student'
  | 'lesson' | 'history' | 'materials' | 'material' | 'upload'
  | 'papers' | 'compose' | 'issued' | 'answer' | 'ledger' | 'reviews' | 'messages' | 'research' | 'preferences';
export type Route = {
  page: StudyPage; groupId?: string; memberId?: string; lessonId?: string; tool?: boolean;
  termId?: string; offset?: number; limit?: number; q?: string; classId?: string; sort?: 'name' | 'number';
  gradeExport?: boolean; gradeOrder?: 'name'|'number'|'high'|'low'|'bonus'; followUp?: string;
  band?: number; courseSearch?: boolean; offeringId?: string;
  courseAll?: boolean; scheduleTerm?: Term; courseDay?: string; courseView?: 'day'|'week'|'list';
  month?: string; kind?: string; savedOnly?: boolean; initialGroup?: string;
  archiveTab?: string; archiveRound?: string; archiveItem?: string; archiveAscending?: boolean; archivePrompt?: string;
  materialId?: string; uploadNarrow?: boolean; library?: 'personal' | 'course' | 'school' | 'tool';
  folder?: string; category?: string; format?: string; orderBy?: 'lesson' | 'category';
  categorySet?: 'slides' | 'practice'; compactShelf?: boolean; selecting?: boolean;
  selected?: MaterialRef[]; lessonTool?: Tool;
  paperId?: string; assignmentId?: string; recipientId?: string; paperTab?: 'issued' | 'bank';
  agentTab?: string; agentVersion?: string; agentRevision?: number;
  agentTargets?: { groupId: string; dueAt: string }[];
  inboxKind?: string; inboxQuery?: string; inboxMembers?: {query:string; offset:number};
  inboxRecord?: {shared:boolean; query:string; offset:number; selected:number};
  messageTab?: string; room?: string; focusSeq?: number; mailSearch?: boolean;
  researchTab?: string; chooseResearchGroup?: boolean; researchOrder?: string; researchId?: string; topic?: string;
  preferenceTab?: string; article?: string;
  learningTab?: 'mastery' | 'weak' | 'logs';
  ledgerTab?: 'rules' | 'topics' | 'analysis' | 'attention' | 'topic' | 'questions'; gradeTopic?: string;
  paperAll?: boolean; allSources?: boolean; paperType?: Schemas['StudentTaskDto']['paperType'];
  paperStage?: 'pending' | 'submitted' | 'graded';
  reviewSource?: 'manual' | 'lesson' | 'materials'; reviewPeople?: boolean; desktopPeople?: boolean; reviewAscending?: boolean; reviewResult?: 'confirmed' | 'published' | 'corrected'; reviewStudent?: string;
  openMistakes?: boolean; openNotes?: boolean; openAnswers?: boolean; fromReceipt?: boolean;
};
export type Navigate = (route: Route, replace?: boolean) => void;
export const dayNames = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export const timeText = (n: number) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
// A one-off topic belongs to its date. Never carry it into a later weekly occurrence.
export function lectureText(group: Group) {
  if (!group.nextOn || group.nextOn!==group.lectureOn) return '';
  return [group.lectureNo && '第 '+group.lectureNo+' 讲', group.lectureTitle].filter(Boolean).join(' · ');
}
export const errorText = (e: unknown) =>
  e instanceof Error && e.name === 'Error' ? e.message : '连接失败，请稍后重试。';

// Only the currently selected semester, group or person may update this view.
export function useAcademic<T>(auth: Controls, action: string, body: object, enabled = true) {
  const [retry, increment] = useState(0);
  const key = JSON.stringify([action, body, retry]);
  const [state, set] = useState<{ key: string; data?: T; error?: string }>({ key: '' });
  const academic = useRef(auth.academic);
  academic.current = auth.academic;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const [command, payload] = JSON.parse(key);
    function load() {
      const { signal } = controller;
      academic.current<T>(command, payload, signal).then(data => {
        if (!signal.aborted) set({ key, data });
      }, e => {
        if (!signal.aborted) set({ key, error: errorText(e) });
      });
    }
    load();
    return () => controller.abort();
  }, [key,enabled]);
  const reload = useCallback(() => increment(i => i + 1), []);
  return { ...(enabled && state.key === key ? state : {}), reload };
}

// Retries after connection loss keep the same request ID. A new form value gets a fresh one.
export function useMutation(auth: Controls) {
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; file?: FormDataEntryValue | null; id: string } | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  async function write<T>(action: string, body: object, complete: (data: T) => void, failed?: (error: unknown) => void) {
    if (pending.current) return;
    // FormData serializes to {}. A retry of the same file and metadata must
    // keep its key, while choosing another file starts a new submission.
    const file = body instanceof FormData ? body.get('file') : undefined;
    const key = JSON.stringify([action, body instanceof FormData ? body.get('meta') : body]);
    if (attempt.current?.body !== key || attempt.current.file !== file)
      attempt.current = { body: key, file, id: requestKey() };
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    try {
      const result = await auth.academic<T>(action, body, controller.signal, attempt.current.id);
      if (!controller.signal.aborted) {
        attempt.current = null;
        complete(result);
      }
    } catch (error) {
      if (!controller.signal.aborted && !(error instanceof DOMException && error.name === 'AbortError')) {
        if (failed) failed(error);
        else auth.notify(errorText(error));
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return { saving, write };
}
