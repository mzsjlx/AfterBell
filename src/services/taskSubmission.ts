import type { TaskClassSubmission, TaskPackage, StudentProfile, TaskQuestion } from '../types';
import { formatYMDHM } from '../utils/dateFormat';

export function checkObjectiveCorrect(q: TaskQuestion, val: string | number | undefined): boolean | null {
  if (q.kind === 'choice') {
    if (typeof val !== 'number') return false;
    return q.correctIndex === undefined ? null : val === q.correctIndex;
  }
  if (q.kind === 'blank') {
    if (!q.referenceAnswer) return null;
    if (typeof val !== 'string' || !val.trim()) return false;
    const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
    return norm(val) === norm(q.referenceAnswer || '');
  }
  return null;
}

// Count actual submissions for this task. Lifetime profile totals include unrelated classes and tasks.
export function missingStudents(pkg: TaskPackage, students: StudentProfile[]) {
  const submitted = new Set(pkg.classSubmissions?.map((s) => s.studentId));
  return students.filter((s) => s.classId === pkg.classId && !submitted.has(s.id));
}

export function submissionOf(pkg: TaskPackage, studentId: string) {
  return pkg.classSubmissions?.find((s) => s.studentId === studentId);
}
export function canWrite(pkg: TaskPackage, studentId: string) {
  const sub = submissionOf(pkg, studentId);
  return sub ? sub.reviewStatus === 'needs_revision' : !pkg.submitted;
}
export function submitPaper(pkg: TaskPackage, student: StudentProfile): TaskPackage | null {
  if (!canWrite(pkg, student.id) || !pkg.questions.length || (pkg.classId && pkg.classId !== student.classId))
    return null;
  const previous = submissionOf(pkg, student.id);
  const answers = pkg.studentAnswers || {};
  const images = pkg.studentAttachments || {};
  const written = pkg.questions.filter((q) => q.kind === 'short');
  const shortAnswerText = written
    .map((q) => answers[q.id])
    .filter((a) => typeof a === 'string' && a.trim())
    .join('；');
  const imageCount = written.reduce((n, q) => n + (images[q.id]?.length || 0), 0);
  const uncertain = !!previous || !!imageCount || !!shortAnswerText;
  // Keep the existing demo estimate separate from an instructor's confirmed total.
  const aiScore = Math.min(96, 78 + Object.keys(answers).length * 4 + (imageCount ? 4 : 0));
  const submittedAt = formatYMDHM();
  const record: TaskClassSubmission = {
    id: 'tcs-stu-' + Date.now(),
    studentId: student.id,
    studentName: student.name,
    studentNo: student.studentNo,
    submittedAt,
    answers: { ...answers },
    questionImages: { ...images },
    shortAnswerText: shortAnswerText || undefined,
    aiScore,
    aiConfidence: uncertain ? 'uncertain' : 'high',
    aiNote: uncertain ? '请核对作答内容与参考要点。' : '请结合客观题对照查看结果。',
    uncertainReason: previous
      ? '已重新提交，请对照上次作答。'
      : imageCount
        ? '含手写附件，请核对图片与文字。'
        : shortAnswerText
          ? '含简答题，请核对解题过程。'
          : undefined,
    reviewStatus: uncertain ? 'needs_teacher' : 'ai_passed',
    previous,
  };
  return {
    ...pkg,
    submitted: true,
    submittedAt,
    classSubmissions: [record, ...(pkg.classSubmissions || []).filter((s) => s.studentId !== student.id)],
  };
}

export type Review = (
  pkgId: string,
  id: string,
  status: 'teacher_confirmed' | 'needs_revision',
  score?: number,
  comment?: string
) => boolean;
export type BatchReview = (pkgId: string, ids?: string[]) => boolean;
export function reviewPaper(
  pkg: TaskPackage,
  studentId: string,
  id: string,
  status: 'teacher_confirmed' | 'needs_revision',
  score?: number,
  comment?: string
): TaskPackage | null {
  const sub = pkg.classSubmissions?.find((s) => s.id === id);
  if (
    !sub ||
    sub.reviewStatus === 'needs_revision' ||
    (score !== undefined && (!Number.isFinite(score) || score < 0 || score > 100))
  )
    return null;
  const returned = status === 'needs_revision' && sub.studentId === studentId;
  return {
    ...pkg,
    ...(returned
      ? {
          studentAnswers: { ...(sub.answers || {}) },
          studentAttachments: { ...(sub.questionImages || pkg.studentAttachments || {}) },
        }
      : {}),
    classSubmissions: pkg.classSubmissions!.map((s) =>
      s.id === id
        ? {
            ...s,
            reviewStatus: status,
            teacherScore: score ?? s.aiScore,
            teacherComment: comment ?? s.teacherComment,
          }
        : s
    ),
  };
}
export function batchReview(pkg: TaskPackage, ids?: string[]): TaskPackage | null {
  const selected = ids ? new Set(ids) : null;
  const eligible =
    pkg.classSubmissions?.filter(
      (s) => (!selected || selected.has(s.id)) && ['needs_teacher', 'ai_passed'].includes(s.reviewStatus)
    ) || [];
  if (!eligible.length || (selected && eligible.length !== selected.size)) return null;
  const chosen = new Set(eligible.map((s) => s.id));
  return {
    ...pkg,
    classSubmissions: pkg.classSubmissions!.map((s) =>
      chosen.has(s.id)
        ? { ...s, reviewStatus: 'teacher_confirmed', teacherScore: s.teacherScore ?? s.aiScore }
        : s
    ),
  };
}
