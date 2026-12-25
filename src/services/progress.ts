import type {
  AppState,
  LessonRecapRecord as Lesson,
  TaskPackage,
  StudentProfile,
  ResourceFile,
  StudentGradeBreakdown,
} from '../types';
import { summarizePoll } from './lesson';
import { checkObjectiveCorrect, submissionOf } from './taskSubmission';
import { sharedWith } from './materialLibrary';

export const weights = [
  { label: '课堂表现与出勤', short: '课堂', weight: 20, key: 'classroomScore' },
  { label: '课后作业均分', short: '作业', weight: 35, key: 'homeworkScore' },
  { label: '随堂与阶段测试', short: '测试', weight: 20, key: 'testScore' },
  { label: '阶段综合考试', short: '考试', weight: 25, key: 'examScore' },
] as const;
export const contribution = (n: number) => Number((n * 0.8).toFixed(2));
export const weighted = (g: StudentGradeBreakdown) =>
  weights.reduce((s, d) => s + g[d.key] * d.weight, 0) / 100;
export const avg = (nums: number[]) =>
  nums.length ? Math.round(nums.reduce((s, n) => s + n, 0) / nums.length) : null;
export const topic = (l: Lesson) => l.lessonTitle.replace(/^第\s*\d+\s*[讲章]\s*[·、．.：:]?\s*/, '');
export const lecture = (l: Lesson) =>
  l.lessonTitle.match(/^第\s*\d+\s*[讲章]/)?.[0] || l.lessonType || '课堂';
export const recent = (a: Lesson, b: Lesson) => b.dateLabel.localeCompare(a.dateLabel);
export const lectures = (state: AppState, id?: string) =>
  (state.lessonRecaps || [])
    .filter(
      (l) => (!id || l.classId === id) && (!l.courseName || l.courseName === state.opsConfig.courseTitle)
    )
    .sort(recent);
export function polls(l: Lesson, students: StudentProfile[] = []) {
  return l.polls?.length
    ? l.polls.map((p) => summarizePoll(p, students))
    : l.pollSummary
      ? [l.pollSummary]
      : [];
}
export function interactions(l: Lesson) {
  return [
    ...l.interactionRecords,
    ...(l.polls || []).flatMap((p) =>
      (p.responses || [])
        .filter((r) => !!r.bonusAwarded)
        .map((r) => ({
          studentId: r.studentId,
          studentName: r.studentName,
          bonusPoints: r.bonusAwarded!,
          modeLabel: '精选快答',
          time: r.time,
          recordId: p.id,
          tag: undefined,
        }))
    ),
  ];
}
export const myBonus = (l: Lesson, id: string) =>
  interactions(l).reduce((v, x) => v + (x.studentId === id ? x.bonusPoints : 0), 0);

export function analyzeArchive(l: Lesson, generatedAt: string) {
  const rounds = polls(l);
  const count = rounds.reduce((sum, p) => sum + p.answeredCount, 0);
  const pending = l.doubtsSummary.filter((d) => !d.resolved);
  const top = [...(pending.length ? pending : l.doubtsSummary)].sort((a, b) => b.upvotes - a.upvotes)[0];
  const pace = l.paceCount === 0 ? '暂无节奏反馈。' : '同频度 ' + l.paceGoodPct + '%。';
  return {
    generatedAt,
    highlights:
      '本堂到课 ' +
      l.presentCount +
      ' / ' +
      l.totalCount +
      ' 人，互动 ' +
      interactions(l).length +
      ' 次。' +
      (rounds.length ? rounds.length + ' 轮快答共收到 ' + count + ' 份回答。' : '') +
      pace,
    painPoints: top
      ? (pending.length ? '待跟进' : '已讲解') + ' · ' + top.upvotes + ' 人同问「' + top.text + '」'
      : '本讲没有收到课堂疑问，尚无法据此判断薄弱点。',
    nextAdvice: pending.length
      ? '还有 ' +
        pending.length +
        ' 个疑问待跟进。下节课先用一个例子讲解同问最多的问题，再用随堂快答检查理解情况。'
      : '围绕「' + topic(l) + '」安排一道课后练习，结合学生作答确定下节课的复习重点。',
  };
}

const chapter = (s?: string) => s?.match(/第\s*(\d+)\s*[讲章]/)?.[1];
const knownTopic = (title: string) => title.match(/戴维南|暂态|相量|谐振|示波器|基尔霍夫|节点电压/)?.[0];
export function resourcesFor(state: AppState, l: Lesson) {
  const visible = state.resources.filter((f) => sharedWith(f, 'class', l.classId));
  const match = visible.filter((f) => f.lessonTitle === l.lessonTitle);
  if (match.length) return match;
  // Historic class numbers and chapter numbers differ. Prefer the actual topic.
  const word = knownTopic(l.lessonTitle);
  if (word) return visible.filter((f) => [f.name, f.lessonTitle].join(' ').includes(word));
  const n = chapter(l.lessonTitle);
  return n ? visible.filter((f) => chapter(f.lessonTitle) === n) : [];
}
export function tasksFor(state: AppState, l: Lesson) {
  const all = lectures(state, l.classId);
  return state.taskPackages.filter((p) => {
    if (
      p.classId !== l.classId ||
      p.taskOrigin !== 'lesson_post' ||
      (p.courseName && p.courseName !== l.courseName)
    )
      return false;
    if (p.recapId) return p.recapId === l.id;
    if (p.lessonTitle === l.lessonTitle)
      return all.filter((other) => other.lessonTitle === l.lessonTitle).length === 1;
    const word = knownTopic(l.lessonTitle);
    return (
      !!word &&
      p.title.includes(word) &&
      all.filter((other) => knownTopic(other.lessonTitle) === word).length === 1
    );
  });
}
export function sourceFiles(files: ResourceFile[], pkg: TaskPackage) {
  if (pkg.sourceMaterialIds) return files.filter((f) => pkg.sourceMaterialIds!.includes(f.id));
  // Legacy tasks only kept names. A duplicate is not a reliable association.
  const names = pkg.sourceMaterialNames || [pkg.sourceMaterialName];
  return files.filter((f) => names.includes(f.name) && files.filter((x) => x.name === f.name).length === 1);
}
export function papersFor(state: AppState, s: StudentProfile) {
  return state.taskPackages
    .filter((p) => p.classId === s.classId && (!p.courseName || p.courseName === state.opsConfig.courseTitle))
    .flatMap((p) => {
      const sub = submissionOf(p, s.id);
      return sub ? [{ pkg: p, sub }] : [];
    });
}
export function mistakes(state: AppState, s: StudentProfile, kpId: string) {
  return papersFor(state, s).flatMap(({ pkg, sub }) => {
    if (sub.reviewStatus === 'needs_teacher' || sub.reviewStatus === 'needs_revision') return [];
    const linked = sourceFiles(state.resources, pkg);
    const sameTopic =
      linked.length > 0 &&
      linked.every((f) => f.kpId === kpId) &&
      linked.length === (pkg.sourceMaterialIds?.length || pkg.sourceMaterialNames?.length || 1);
    return pkg.questions.flatMap((q, index) => {
      if (!(q.kpId ? q.kpId === kpId : sameTopic)) return [];
      const value = sub.answers?.[q.id];
      if (value == null || value === '') return [];
      const wrong = checkObjectiveCorrect(q, value) === false;
      return wrong ? [{ pkg, sub, q, index, value }] : [];
    });
  });
}

export type Activity = {
  id: string;
  date: string;
  type: '课堂' | '作业' | '其他';
  title: string;
  detail: string;
  bonus?: number;
  lesson?: Lesson;
  taskId?: string;
  subId?: string;
};
export function activities(state: AppState, s: StudentProfile) {
  const out: Activity[] = [];
  const seen = new Set<string>();
  for (const l of lectures(state, s.classId)) {
    for (const [i, x] of interactions(l).entries()) {
      if (x.studentId !== s.id) continue;
      const quick = x.modeLabel === '精选快答';
      if (x.recordId) seen.add(quick ? 'ev-qa-' + x.recordId + '-' + s.id : 'ev-live-' + x.recordId);
      out.push({
        id: l.id + '-' + i,
        type: '课堂',
        date: x.time ? l.dateLabel.slice(0, 10) + ' ' + x.time : l.dateLabel,
        title: x.modeLabel,
        detail: [l.lessonTitle, x.tag].filter(Boolean).join(' · '),
        bonus: x.bonusPoints,
        lesson: l,
      });
    }
    for (const [i, p] of polls(l).entries()) {
      const mine = p.studentResponses.find((x) => x.studentId === s.id);
      if (mine)
        out.push({
          id: l.id + '-a' + i,
          type: '课堂',
          date: l.dateLabel,
          title: '随堂快答',
          detail: mine.answerLabel,
          lesson: l,
        });
    }
  }
  for (const { pkg, sub } of papersFor(state, s)) {
    const status =
      sub.reviewStatus === 'needs_teacher'
        ? '待批阅'
        : sub.reviewStatus === 'needs_revision'
          ? '待订正'
          : (sub.reviewStatus === 'ai_passed' ? 'AI 预评' : '已批阅') +
            ' · ' +
            (sub.teacherScore ?? sub.aiScore) +
            ' 分';
    out.push({
      id: sub.id,
      date: sub.submittedAt,
      type: '作业',
      title: pkg.title,
      detail: status,
      taskId: pkg.id,
      subId: sub.id,
    });
  }
  for (const log of s.evidenceLogs) {
    if (seen.has(log.id)) continue;
    // Older rosters supplied one summary per learner before live records had IDs.
    if (
      log.id === 'ev-cls-seed-' + s.id &&
      out.some((a) => a.lesson && lecture(a.lesson) === log.date && a.bonus === log.bonusDelta)
    )
      continue;
    const title = log.bonusDelta ? log.title.replace(/\s*\+\d+\s*分/, '') : log.title;
    out.push({
      id: log.id,
      date: log.date,
      type: log.sourceType === '课堂' ? '课堂' : ['作业', '微测'].includes(log.sourceType) ? '作业' : '其他',
      title,
      detail: log.excerpt,
      bonus: log.bonusDelta,
    });
  }
  const stamp = (a: Activity) => (/^\d{4}-/.test(a.date) ? a.date : '');
  return out.sort((a, b) => stamp(b).localeCompare(stamp(a)) || b.date.localeCompare(a.date));
}
