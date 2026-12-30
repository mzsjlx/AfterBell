import type { Feedback } from './activity';
import type { Attendance, LessonSummary } from './lesson';

const attendanceLabels: Record<Attendance,string> = {
  present:'已出勤', pending:'待审批', rejected:'补签未通过', absent:'未签到',
};

export const attendance = (status?:Attendance) => status ? attendanceLabels[status] : '考勤未记录';

// Match the archive's ROUND(100 * good / total) across all rounds.
export function pacePercent(feedback:readonly Feedback[]) {
  let good = 0, total = 0;
  for (const vote of feedback) {
    good += vote.good;
    total += vote.good + vote.fast + vote.slow;
  }
  return total ? Math.round(100 * good / total) : null;
}

export const lectureTitle = (g:LessonSummary['groups'][number]) =>
  [g.lectureNo && '第 '+g.lectureNo+' 讲',g.lectureTitle || g.name].filter(Boolean).join(' · ');
