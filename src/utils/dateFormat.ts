import type { AppState } from '../types';

/**
 * 铃后 AFTERBELL · 统一日期时间规范（年-月-日 / 年-月-日 时:分）
 * 彻底替代「周三 / 周四 / 上周四 / 1月14日」等不统一表述。
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYMD(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatYMDHM(date: Date = new Date()): string {
  return `${formatYMD(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatDefaultDeadline(daysAhead = 3, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getTime() + daysAhead * 86400_000);
  return `${formatYMD(d)} 23:59`;
}

/** 将 YYYY-MM-DD HH:mm 或日期字符串拆为左侧栏「年月日 + 时分」两行 */
export function splitDateLabelForColumn(raw: string): { dateLine: string; timeLine: string } {
  const normalized = normalizeLegacyDateText(raw || '').trim();
  const fullMatch = normalized.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (fullMatch) {
    return { dateLine: fullMatch[1], timeLine: fullMatch[2] || '' };
  }
  const parts = normalized.split(/\s+/);
  return { dateLine: parts[0] || formatYMD(), timeLine: parts[1] || '' };
}

/**
 * 将历史 localStorage 中残留的「周几 / 上周 / 下周 / 1月xx日 / 11-xx / 今天 / 昨天」
 * 统一规范为当前学期 2026 年 12 月的 YYYY-MM-DD（可选 HH:mm）格式。
 */
export function normalizeLegacyDateText(input: string): string {
  if (!input || typeof input !== 'string') return input;
  let out = input.trim();

  // 1. 直接完整替换已知历史日期锚点
  const exactMap: Record<string, string> = {
    '周日 23:59': '2026-12-22 23:59',
    '上周日 23:59': '2026-12-14 23:59',
    '下周五 18:00': '2026-12-27 18:00',
    '下周五 22:00': '2026-12-27 22:00',
    '今晚 22:00': '2026-12-20 22:00',
    '今天 23:59': '2026-12-20 23:59',
    '周二 14:00': '2026-12-18 14:00',
    '周二 14:46': '2026-12-18 14:46',
    '上周四 08:00': '2026-12-15 08:00',
    '上周四 08:48': '2026-12-15 08:48',
    '周三 16:00': '2026-12-16 16:00',
    '周三 17:35': '2026-12-16 17:35',
    '上周五 10:00': '2026-12-11 10:00',
    '上周五 10:47': '2026-12-11 10:47',
    '昨天': '2026-12-19',
    '今天': '2026-12-20',
    '今日': '2026-12-20',
    '周一': '2026-12-17',
    '周二': '2026-12-18',
    '周三': '2026-12-16',
    '周四': '2026-12-22',
    '周五': '2026-12-23',
    '周六': '2026-12-24',
    '周日': '2026-12-22',
    '本周': '2026-12-19',
    '刚刚': formatYMD(),
  };
  if (exactMap[out]) return exactMap[out];

  // 2. 句中前缀替换（如 class.nextLesson: "周四 08:00 · 第 6 章 正弦稳态"）
  out = out
    .replace(/^下周一(?=\s|$)/, '2026-12-24')
    .replace(/^下周五(?=\s|$)/, '2026-12-27')
    .replace(/^上周四(?=\s|$)/, '2026-12-15')
    .replace(/^上周五(?=\s|$)/, '2026-12-11')
    .replace(/^上周日(?=\s|$)/, '2026-12-14')
    .replace(/^周一(?=\s|$)/, '2026-12-21')
    .replace(/^周二(?=\s|$)/, '2026-12-18')
    .replace(/^周三(?=\s|$)/, '2026-12-21')
    .replace(/^周四(?=\s|$)/, '2026-12-22')
    .replace(/^周五(?=\s|$)/, '2026-12-23')
    .replace(/^周六(?=\s|$)/, '2026-12-24')
    .replace(/^周日(?=\s|$)/, '2026-12-22')
    .replace(/^今天(?=\s)/, '2026-12-20')
    .replace(/^今晚(?=\s)/, '2026-12-20')
    .replace(/^昨天(?=\s)/, '2026-12-19');

  // 3. 历史错位月日（1月14日 / 01-16 / 11-28 / 11月28日）升级为 2026-12-xx
  out = out
    .replace(/^1月14日(?=\s|$)/, '2026-12-18')
    .replace(/^1月13日(?=\s|$)/, '2026-12-17')
    .replace(/^1月12日(?=\s|$)/, '2026-12-16')
    .replace(/^11月28日(?=\s|$)/, '2026-12-18')
    .replace(/^11月27日(?=\s|$)/, '2026-12-17')
    .replace(/^01-16$/, '2026-12-20')
    .replace(/^01-15$/, '2026-12-19')
    .replace(/^01-11$/, '2026-12-17')
    .replace(/^11-29(?=\s|$)/, '2026-12-20')
    .replace(/^11-28(?=\s|$)/, '2026-12-18')
    .replace(/^11-27(?=\s|$)/, '2026-12-17')
    .replace(/^11-26(?=\s|$)/, '2026-12-16')
    .replace(/^11-25(?=\s|$)/, '2026-12-15')
    .replace(/^11-24(?=\s|$)/, '2026-12-14')
    .replace(/^11-23(?=\s|$)/, '2026-12-12')
    .replace(/^11-22(?=\s|$)/, '2026-12-10');

  return out;
}

/** 迁移持久化状态中的所有旧日期字段为标准 YYYY-MM-DD（时:分） */
export function normalizeAppStateDates(state: AppState): AppState {
  return {
    ...state,
    classes: state.classes.map((c) => ({
      ...c,
      nextLesson: normalizeLegacyDateText(c.nextLesson),
    })),
    taskPackages: (state.taskPackages || []).map((p) => ({
      ...p,
      deadline: normalizeLegacyDateText(p.deadline),
      createdAt: normalizeLegacyDateText(p.createdAt),
      submittedAt: p.submittedAt ? normalizeLegacyDateText(p.submittedAt) : p.submittedAt,
      classSubmissions: (p.classSubmissions || []).map((s) => ({
        ...s,
        submittedAt: normalizeLegacyDateText(s.submittedAt),
      })),
    })),
    assignments: state.assignments.map((a) => ({
      ...a,
      deadline: normalizeLegacyDateText(a.deadline),
    })),
    submissions: state.submissions.map((s) => ({
      ...s,
      submittedAt: normalizeLegacyDateText(s.submittedAt),
    })),
    lessonRecaps: (state.lessonRecaps || []).map((r) => ({
      ...r,
      dateLabel: normalizeLegacyDateText(r.dateLabel),
      aiRecap: r.aiRecap
        ? { ...r.aiRecap, generatedAt: normalizeLegacyDateText(r.aiRecap.generatedAt) }
        : r.aiRecap,
    })),
    resources: state.resources.map((r) => ({
      ...r,
      uploadedAt: normalizeLegacyDateText(r.uploadedAt),
    })),
    students: state.students.map((st) => ({
      ...st,
      evidenceLogs: (st.evidenceLogs || []).map((ev) => ({
        ...ev,
        date: normalizeLegacyDateText(ev.date),
      })),
    })),
    teacherInbox: state.teacherInbox.map((t) => ({
      ...t,
      messages: t.messages.map((m) => ({
        ...m,
        time: normalizeLegacyDateText(m.time),
      })),
    })),
    friends: state.friends.map((f) => ({
      ...f,
      messages: f.messages.map((m) => ({
        ...m,
        time: normalizeLegacyDateText(m.time),
      })),
    })),
    systemNotices: state.systemNotices.map((n) => ({
      ...n,
      time: normalizeLegacyDateText(n.time),
    })),
    plazaPosts: state.plazaPosts.map((p) => ({
      ...p,
      createdAt: normalizeLegacyDateText(p.createdAt),
      replies: (p.replies || []).map((rp) => ({
        ...rp,
        time: normalizeLegacyDateText(rp.time),
      })),
    })),
    labSlots: state.labSlots.map((slot) => ({
      ...slot,
      dayLabel: normalizeLegacyDateText(slot.dayLabel),
    })),
    bugReports: state.bugReports.map((b) => ({
      ...b,
      createdAt: normalizeLegacyDateText(b.createdAt),
    })),
    dailyRun: state.dailyRun
      ? {
          ...state.dailyRun,
          dateLabel: normalizeLegacyDateText(state.dailyRun.dateLabel),
        }
      : state.dailyRun,
  };
}
