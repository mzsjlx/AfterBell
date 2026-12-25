import { useState, useEffect } from 'react';
import type { AppState, ChatMessage, StudentProfile } from '../../types';
import { generateTeacherCopilotReply, generateTutorReply } from '../../services/aiService';

export type ReadingPoint = {
  mode: 'mistake' | 'reading' | 'plan' | 'doubts';
  selected: string;
  quote?: string;
};
type Thread = {
  id: string;
  scope: string;
  point?: ReadingPoint;
  at: number;
  messages: ChatMessage[];
  input: string;
  busy?: boolean;
};
const fresh = (scope: string): Thread => ({
  id: Date.now() + '-' + Math.random(),
  at: Date.now(),
  scope,
  input: '',
  messages: [],
});
function read(key: string, scope: string, initial: ChatMessage[]): Thread[] {
  try {
    const list: Thread[] = JSON.parse(sessionStorage.getItem(key) || '[]');
    if (Array.isArray(list) && list.length && list.every((t) => t.id && Array.isArray(t.messages)))
      return list.map((t) => ({ ...t, busy: false }));
  } catch {
    /* Session storage may be disabled. */
  }
  return [{ ...fresh(scope), messages: initial }];
}
export function useBell(state: AppState, student?: StudentProfile) {
  const key =
    'afterbell.dialogues.v1.' +
    JSON.stringify([
      student?.id || 'teacher',
      state.opsConfig.courseTitle,
      student?.classId || state.opsConfig.inviteCode,
    ]);
  const initial = () =>
    read(
      key,
      student ? 'self' : 'all',
      student ? state.chatHistory.filter((m) => m.id !== 'msg-welcome') : []
    );
  const [owner, setOwner] = useState(key);
  const [threads, set] = useState(initial);
  const [resume, remember] = useState<ReadingPoint>();
  const [id, select] = useState(threads[0].id),
    [failed, warn] = useState(false);
  // A live class switch can change the active student without remounting the app.
  // Reset just this account's chat before the storage effect can run with a new key.
  if (owner !== key) {
    const restored = initial();
    setOwner(key);
    set(restored);
    select(restored[0].id);
    remember(undefined);
  }
  const active = threads.find((t) => t.id === id) || threads[0];
  useEffect(() => {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify(
          threads.filter((t) => t.input || t.messages.length).map((t) => ({ ...t, busy: false }))
        )
      );
      warn(false);
    } catch {
      warn(true);
    }
  }, [threads, key]);
  function update(change: (t: Thread) => Partial<Thread>, who = active.id) {
    set((old) => old.map((t) => (t.id === who ? { ...t, ...change(t), at: Date.now() } : t)));
  }
  function start(scope = active.scope, input = '') {
    const t = { ...fresh(scope), input };
    set((old) => [t, ...old.filter((t) => t.busy || t.input || t.messages.length)]);
    select(t.id);
    return t;
  }
  function changeScope(scope: string) {
    const current = threads.filter((t) => t.scope === scope).sort((a, b) => b.at - a.at)[0];
    if (current) select(current.id);
    else start(scope);
  }
  const draft = (text: string) => update(() => ({ input: text }));
  async function send(value = active.input, scope = active.scope, context = '', point?: ReadingPoint) {
    const q = value.trim();
    if (!q) return;
    const thread =
      scope === active.scope
        ? active
        : threads.filter((t) => t.scope === scope).sort((a, b) => b.at - a.at)[0] || start(scope);
    if (thread !== active) select(thread.id);
    if (thread.busy) {
      if (!thread.input) update(() => ({ input: q }), thread.id);
      return;
    }
    const prompt = context ? context + '\n\n' + q : q;
    const turn = (role: ChatMessage['role'], content: string): ChatMessage => ({
      id: role + '-' + Date.now() + '-' + Math.random(),
      role,
      content,
      timestamp: '刚刚',
    });
    const ask = turn('user', q);
    update(
      (t) => ({
        point,
        input: q === t.input.trim() ? '' : t.input,
        busy: true,
        messages: [...t.messages, ask],
      }),
      thread.id
    );
    let answer: ChatMessage;
    try {
      if (student) {
        const r = await generateTutorReply(
          prompt,
          student,
          state.knowledgePoints,
          state.aiConfig,
          thread.messages,
          state.opsConfig.courseTitle
        );
        answer = { ...turn('assistant', r.reply), suggestedKpId: r.matchedKpId };
      } else {
        const belongs = (x: { classId: string }) => scope === 'all' || x.classId === scope;
        const r = await generateTeacherCopilotReply(
          prompt,
          {
            ...state,
            classes: state.classes.filter((c) => scope === 'all' || c.id === scope),
            students: state.students.filter(belongs),
            submissions: state.submissions.filter(belongs),
            questions: state.questions.filter(belongs),
            lessonRecaps: state.lessonRecaps?.filter(belongs),
            taskPackages: state.taskPackages.filter(belongs),
          },
          undefined,
          thread.messages
        );
        answer = turn('assistant', r.reply);
      }
    } catch {
      answer = turn('assistant', '暂时无法回复，请稍后重试。');
    }
    // An answer belongs to its original thread even when a different class is now open.
    update((t) => ({ busy: false, messages: [...t.messages, answer] }), thread.id);
  }
  return {
    active,
    failed,
    resume,
    remember,
    start,
    changeScope,
    select,
    draft,
    send,
    history: threads.filter((t) => t.messages.length || t.input).sort((a, b) => b.at - a.at),
  };
}
export type Bell = ReturnType<typeof useBell>;
