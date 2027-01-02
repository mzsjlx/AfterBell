import { createContext, useContext, useState } from 'react';
import type { components, operations } from './generated/api';

type Schemas = components['schemas'];
export type Reply = Schemas['ClassroomReplyDto'];
export type Round = Schemas['ClassroomRoundDto'];
export type Question = Schemas['ClassroomQuestionDto'];
export type Feedback = Schemas['PaceDto'];
export type Pace = NonNullable<Feedback['mine']>;
export type ActivityState = Schemas['ClassroomActivityDto'];
export type ActivityAction = NonNullable<operations['LessonController_handle']['requestBody']['content']['application/json']['action']>;
export type Interact = (action: ActivityAction, body: object, done?: (activity: ActivityState) => void) => void;
export const activityTime = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const classKinds = ['讲授课', '习题课', '实验课', '实践课', '讨论课', '其他'];

// This map belongs to one mounted account. It survives moving between pages in
// that tab, never going into browser storage or outliving the current identity.
type Draft = { text: string; revision: number; kind?: string; anonymous?: boolean };
export type ClassroomDrafts = Map<string, Draft>;
export const Drafts = createContext<ClassroomDrafts | null>(null);
export function hasClassroomDraft(drafts: ClassroomDrafts) {
  for (const draft of drafts.values()) if (draft.text.trim()) return true;
  return false;
}
export function useDraft(key: string) {
  const drafts = useContext(Drafts)!;
  const [, update] = useState(0);
  const change = (draft?: Draft) => {
    if (draft) drafts.set(key, draft);
    else drafts.delete(key);
    update(i => i + 1);
  };
  return [drafts.get(key), change] as const;
}
