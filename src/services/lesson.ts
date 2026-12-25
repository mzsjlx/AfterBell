import type { LiveClassSession, LivePoll, ResourceFile, TaskPackage } from '../types';
import { sharedWith } from './materialLibrary';

export const lessonId = (s: LiveClassSession) => 'recap-live-' + s.classId + '-' + s.startedAtMs;
export const roundsOf = (s: LiveClassSession): LivePoll[] => [
  ...(s.pollHistory || []),
  ...(s.activePoll ? [s.activePoll] : []),
];
export function paceOf(s: LiveClassSession) {
  const votes = Object.values(s.paceVotes || {});
  const good = votes.filter((v) => v === 'good').length;
  return {
    count: votes.length,
    slow: votes.length - good,
    pct: votes.length ? Math.round((100 * good) / votes.length) : 0,
  };
}
const chapterOf = (s?: string) => s?.match(/第\s*(\d+)\s*[讲章]/)?.[1];
export function filesForLesson(files: ResourceFile[], id: string, title: string) {
  const shared = files.filter((r) => sharedWith(r, 'class', id));
  const exact = shared.filter((r) => r.lessonTitle === title);
  const n = chapterOf(title);
  if (exact.length) return exact;
  return n
    ? shared.filter((r) => chapterOf(r.lessonTitle) === n || chapterOf(r.chapter) === n)
    : shared.slice(0, 2);
}
export function tasksForLesson(tasks: TaskPackage[], id: string, title: string) {
  const shared = tasks.filter((t) => (!t.classId || t.classId === id) && t.taskOrigin === 'lesson_post');
  const exact = shared.filter((t) => t.lessonTitle === title);
  const n = chapterOf(title);
  return exact.length ? exact : n ? shared.filter((t) => chapterOf(t.lessonTitle) === n) : [];
}
export function pollCount(p?: LivePoll | null) {
  return p
    ? p.kind === 'free_text' && p.responses
      ? p.responses.length
      : Object.keys(p.votes || {}).length
    : 0;
}
export function recapText(s: LiveClassSession, total: number, generatedAt: string) {
  const { count, pct, slow } = paceOf(s);
  const top = [...s.doubts].sort((a, b) => b.upvoterIds.length - a.upvoterIds.length)[0];
  const open = s.doubts.filter((d) => !d.resolved).length;
  const rounds = roundsOf(s);
  return {
    generatedAt,
    highlights:
      '到课 ' +
      s.presentIds.length +
      ' / ' +
      total +
      ' 人，互动 ' +
      s.rollHistory.length +
      ' 次。' +
      (rounds.length
        ? '共 ' +
          rounds.length +
          ' 轮快问，收到 ' +
          rounds.reduce((n, p) => n + pollCount(p), 0) +
          ' 份回答。'
        : '') +
      (count ? count + ' 人反馈节奏，' + pct + '% 认为节奏正好。' : '暂无节奏反馈。'),
    painPoints:
      (top
        ? '「' +
          top.text.slice(0, 60) +
          (top.text.length > 60 ? '…' : '') +
          '」有 ' +
          top.upvoterIds.length +
          ' 人同问。'
        : '本节暂无同学提问。') + (slow ? slow + ' 人希望放慢节奏。' : ''),
    nextAdvice: open
      ? '还有 ' + open + ' 个疑问待讲。先从同问人数最多的问题开始，结合例子再练一次。'
      : '围绕《' + s.lessonTitle + '》安排一次课后巩固，下一节课再核对理解情况。',
  };
}

export function summarizePoll(p: LivePoll, students: { id: string; name: string }[] = []) {
  const rows = p.responses || [];
  const studentResponses = rows.length
    ? rows.map((a) => ({ studentId: a.studentId, studentName: a.studentName, answerLabel: a.text }))
    : Object.entries(p.votes).map(([id, v]) => ({
        studentId: id,
        studentName: students.find((s) => s.id === id)?.name || '同学',
        answerLabel: p.options.find((o) => o.id === v)?.label || v,
      }));
  const top = p.options
    .map((o) => ({ label: o.label, count: Object.values(p.votes).filter((v) => v === o.id).length }))
    .sort((a, b) => b.count - a.count)[0];
  return {
    question: p.question,
    answeredCount: studentResponses.length,
    studentResponses,
    topOptionLabel: !studentResponses.length
      ? '暂无作答'
      : top
        ? top.label + '（' + top.count + ' 人）'
        : '已收 ' + studentResponses.length + ' 份自由作答',
  };
}
