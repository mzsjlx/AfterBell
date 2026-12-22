import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ClassGroup,
  LessonRecapRecord,
  LessonSessionType,
  StudentProfile,
  TaskClassSubmission,
  TaskPackage,
  TaskQuestion,
} from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { AfterBellExpandableImage, SPRING_SNAPPY } from './AfterBellMotionUI';
import { splitDateLabelForColumn } from '../../utils/dateFormat';

const KIND_LABEL: Record<TaskQuestion['kind'], string> = {
  choice: '选择题',
  blank: '填空题',
  short: '简答题',
};

const LESSON_TYPES: ('全部' | LessonSessionType)[] = ['全部', '新授课', '习题课', '实验课', '复习课'];

function isObjectiveCorrect(q: TaskQuestion, val: string | number | undefined): boolean | null {
  if (q.kind === 'choice') {
    if (typeof val !== 'number') return false;
    return val === (q.correctIndex ?? 0);
  }
  if (q.kind === 'blank') {
    if (typeof val !== 'string' || !val.trim()) return false;
    const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
    return norm(val) === norm(q.referenceAnswer || '');
  }
  return null;
}

/* ==================== 1. 学生答卷详情与核分页（极简试卷阅读 + 固定底部核分栏） ==================== */
export const TeacherSubmissionPaperView: React.FC<{
  framed: boolean;
  pkg: TaskPackage;
  sub: TaskClassSubmission;
  onClose: () => void;
  onConfirmReview: (
    status: 'teacher_confirmed' | 'needs_revision',
    score: number,
    comment?: string
  ) => void;
}> = ({ framed, pkg, sub, onClose, onConfirmReview }) => {
  const [scoreNum, setScoreNum] = useState<number>(sub.teacherScore ?? sub.aiScore);
  const [commentInput, setCommentInput] = useState(sub.teacherComment || '');

  const ansMap = sub.answers || {};

  const statusText =
    sub.reviewStatus === 'teacher_confirmed'
      ? '已复核'
      : sub.reviewStatus === 'needs_revision'
      ? '已退回'
      : sub.reviewStatus === 'needs_teacher'
      ? '待过目'
      : 'AI 初审';

  return (
    <div className="muse-subpage z-50 bg-white">
      <MuseSubpageHeader
        framed={framed}
        title={`${sub.studentName} · 答卷`}
        subtitle={sub.studentNo}
        onBack={onClose}
      />

      <div className="flex-1 overflow-y-auto no-scrollbar pb-28">
        {/* 试卷眉栏：纯白发丝线，零杂乱标签 */}
        <section className="px-5 pt-4 pb-4 border-b border-[#F1F0F6] space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-semibold text-[#161520] leading-snug">{pkg.title}</h2>
            <span className="text-[22px] font-semibold text-[#6355D8] tabular-nums shrink-0">
              {scoreNum}
              <span className="text-[12px] font-normal text-[#8E8B9E] ml-0.5">分</span>
            </span>
          </div>

          <div className="flex items-center justify-between text-[12px] text-[#8E8B9E] tabular-nums">
            <span>{sub.submittedAt} 提交</span>
            <span>{statusText}</span>
          </div>

          {(sub.uncertainReason || sub.aiNote) && (
            <div className="pl-3 relative pt-0.5">
              <span className="absolute left-0 top-1 bottom-0.5 w-[2.5px] rounded-full bg-[#6355D8]" />
              <p className="text-[13px] leading-[1.6] text-[#4C495C]">
                {sub.uncertainReason || sub.aiNote}
              </p>
            </div>
          )}
        </section>

        {/* 逐题作答内容 */}
        <div className="divide-y divide-[#F2F1F7]">
          {pkg.questions.map((q, idx) => {
            const rawVal = ansMap[q.id];
            const objRight = isObjectiveCorrect(q, rawVal);

            return (
              <article key={q.id} className="px-5 py-4 space-y-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#8E8B9E] tabular-nums">
                    第 {idx + 1} 题 · {KIND_LABEL[q.kind]}
                  </span>
                  {objRight !== null ? (
                    <span className={objRight ? 'text-[#3C8D70] font-medium' : 'text-[#D9534F] font-medium'}>
                      {objRight ? '正确' : '错误'}
                    </span>
                  ) : (
                    <span className="text-[#6355D8] font-medium">主观题</span>
                  )}
                </div>

                <p className="text-[15px] font-medium text-[#161520] leading-[1.6]">{q.prompt}</p>

                {q.kind === 'choice' && q.options && (
                  <div className="space-y-2 pt-0.5">
                    {q.options.map((opt, oi) => {
                      const picked = rawVal === oi;
                      const isCorrect = q.correctIndex === oi;
                      return (
                        <div key={oi} className="flex items-start gap-2.5 text-[14px]">
                          <span
                            className={`w-6 h-6 rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                              picked && isCorrect
                                ? 'bg-[#3C8D70] text-white'
                                : picked && !isCorrect
                                ? 'bg-[#D9534F] text-white'
                                : isCorrect
                                ? 'border border-[#3C8D70] text-[#3C8D70]'
                                : 'border border-[#E2E0EB] text-[#8E8B9E]'
                            }`}
                          >
                            {String.fromCharCode(65 + oi)}
                          </span>
                          <span
                            className={`flex-1 leading-[1.55] ${
                              picked ? 'text-[#161520] font-medium' : 'text-[#5C596D]'
                            }`}
                          >
                            {opt}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.kind === 'blank' && (
                  <div className="space-y-1.5 text-[13.5px]">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[#8E8B9E] shrink-0">学生作答</span>
                      <span className="font-medium text-[#161520]">
                        {typeof rawVal === 'string' && rawVal.trim() ? rawVal : '未作答'}
                      </span>
                    </div>
                    {q.referenceAnswer && (
                      <div className="flex items-baseline gap-2">
                        <span className="text-[#8E8B9E] shrink-0">参考答案</span>
                        <span className="text-[#3C8D70] font-medium">{q.referenceAnswer}</span>
                      </div>
                    )}
                  </div>
                )}

                {q.kind === 'short' && (
                  <div className="space-y-3">
                    <div className="rounded-[12px] bg-[#F7F7FA] px-3.5 py-3 text-[14px] leading-[1.65] text-[#262434] whitespace-pre-wrap">
                      {(typeof rawVal === 'string' && rawVal.trim()) || sub.shortAnswerText || '未填写文字推导'}
                    </div>
                    {sub.attachmentImages && sub.attachmentImages.length > 0 && (
                      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                        {sub.attachmentImages.map((src, imIdx) => (
                          <AfterBellExpandableImage
                            key={imIdx}
                            layoutId={`paper-img-${sub.id}-${q.id}-${imIdx}`}
                            src={src}
                            alt="手写推导照片"
                            thumbClassName="w-[104px] h-[78px] rounded-[12px] object-cover border border-[#ECEBF2]"
                          />
                        ))}
                      </div>
                    )}
                    {q.referenceAnswer && (
                      <div className="text-[12.5px] leading-[1.6] text-[#7D7A8E]">
                        参考要点：{q.referenceAnswer}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      {/* 底部核分工具栏 */}
      <div className="absolute inset-x-0 bottom-0 bg-white/96 backdrop-blur-md border-t border-[#EFEFF5] px-5 pt-3 pb-4 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center rounded-full bg-[#F5F4F8] h-9 px-1 shrink-0">
            <button
              type="button"
              onClick={() => setScoreNum((v) => Math.max(0, v - 1))}
              className="w-7 h-7 rounded-full text-[15px] text-[#4E4A62] flex items-center justify-center cursor-pointer"
            >
              −
            </button>
            <input
              type="number"
              min={0}
              max={100}
              value={scoreNum}
              onChange={(e) => setScoreNum(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
              className="w-10 text-center bg-transparent text-[14px] font-semibold text-[#161520] tabular-nums outline-none"
            />
            <button
              type="button"
              onClick={() => setScoreNum((v) => Math.min(100, v + 1))}
              className="w-7 h-7 rounded-full text-[15px] text-[#4E4A62] flex items-center justify-center cursor-pointer"
            >
              +
            </button>
          </div>

          <input
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder="补充评语或订正说明（选填）"
            className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-[#F5F4F8] text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onConfirmReview('needs_revision', scoreNum, commentInput.trim() || '请按标注复核步骤后重交');
              onClose();
            }}
            className="h-10 px-4 rounded-full bg-[#F5F4F8] text-[#5C596D] text-[13.5px] font-medium cursor-pointer"
          >
            退回订正
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmReview('teacher_confirmed', scoreNum, commentInput.trim() || undefined);
              onClose();
            }}
            className="flex-1 h-10 rounded-full bg-[#181722] text-white text-[14px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check size={15} strokeWidth={2.2} />
            <span className="tabular-nums">确认批阅 · {scoreNum} 分</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 2. 班级成员与平时分（Linear / Contacts 极简表 + 自定义排序弹层 + 导出） ==================== */
const SORT_OPTIONS: { key: 'no' | 'score_desc' | 'score_asc' | 'bonus'; label: string }[] = [
  { key: 'no', label: '按学号排序' },
  { key: 'score_desc', label: '总评由高到低' },
  { key: 'score_asc', label: '总评由低到高' },
  { key: 'bonus', label: '课堂加分优先' },
];

export const TeacherClassMembersAndGradesView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  allClasses?: ClassGroup[];
  onSwitchClass?: (classId: string) => void;
  courseTitle: string;
  semester: string;
  teacherName: string;
  students: StudentProfile[];
  packages: TaskPackage[];
  initialFocus?: 'grades' | 'performance';
  onBack: () => void;
  onTriggerNudge: (studentId: string, taskTitle?: string) => void;
  onOpenTargetedQuiz: (student: StudentProfile) => void;
  onAskAssistant: (prompt: string) => void;
}> = ({
  framed,
  cls,
  allClasses,
  onSwitchClass,
  courseTitle,
  semester,
  teacherName,
  students,
  packages,
  initialFocus = 'grades',
  onBack,
  onTriggerNudge,
  onOpenTargetedQuiz,
  onAskAssistant,
}) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'no' | 'score_desc' | 'score_asc' | 'bonus'>(
    initialFocus === 'performance' ? 'bonus' : 'no'
  );
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [ruleSheetOpen, setRuleSheetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);

  const enriched = useMemo(
    () =>
      students.map((st) => ({
        student: st,
        gb: computeStudentGradeBreakdown(st),
      })),
    [students]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? enriched.filter(
          ({ student }) =>
            student.name.toLowerCase().includes(q) || student.studentNo.toLowerCase().includes(q)
        )
      : [...enriched];
    list.sort((a, b) => {
      if (sortBy === 'score_desc') return b.gb.finalRegularScore - a.gb.finalRegularScore;
      if (sortBy === 'score_asc') return a.gb.finalRegularScore - b.gb.finalRegularScore;
      if (sortBy === 'bonus') return b.gb.classroomBonus - a.gb.classroomBonus;
      return a.student.studentNo.localeCompare(b.student.studentNo);
    });
    return list;
  }, [enriched, query, sortBy]);

  const classAvg = useMemo(() => {
    if (enriched.length === 0) return 0;
    return Math.round(enriched.reduce((s, x) => s + x.gb.finalRegularScore, 0) / enriched.length);
  }, [enriched]);

  const detailItem = useMemo(
    () => enriched.find((x) => x.student.id === detailStudentId) || null,
    [enriched, detailStudentId]
  );

  const showExportToast = (msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => setExportToast((cur) => (cur === msg ? null : cur)), 2200);
  };

  const handleExportCSV = () => {
    const header = ['学号', '姓名', '班级', '出勤', '课堂分(20%)', '课堂加分', '作业分(35%)', '测试分(20%)', '考试分(25%)', '平时总评'];
    const rows = filtered.map(({ student, gb }) => [
      student.studentNo,
      student.name,
      cls.name,
      gb.attendanceLabel,
      gb.classroomScore,
      `+${gb.classroomBonus}`,
      gb.homeworkScore,
      gb.testScore,
      gb.examScore,
      gb.finalRegularScore,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cls.name}_${courseTitle}_平时成绩单.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setExportOpen(false);
    showExportToast(`已导出 ${filtered.length} 人 Excel 表格`);
  };

  const handleExportPDF = () => {
    const w = window.open('', '_blank', 'width=840,height=920');
    if (!w) {
      setExportOpen(false);
      showExportToast('已生成 PDF 成绩表预览');
      return;
    }
    const rowsHtml = filtered
      .map(
        ({ student, gb }, i) =>
          `<tr><td>${i + 1}</td><td>${student.studentNo}</td><td>${student.name}</td><td>${gb.attendanceLabel}</td><td>${gb.classroomScore}</td><td>+${gb.classroomBonus}</td><td>${gb.homeworkScore}</td><td>${gb.testScore}</td><td>${gb.examScore}</td><td><b>${gb.finalRegularScore}</b></td></tr>`
      )
      .join('');
    w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${cls.name} 平时成绩单</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:28px;color:#181722}h1{font-size:20px;margin:0 0 6px}p{font-size:12px;color:#666;margin:0 0 18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #e5e5ea;padding:7px 8px;text-align:center}th{background:#f7f7fa}</style></head><body><h1>${courseTitle} · ${cls.name} 平时成绩单</h1><p>${semester} · 主讲：${teacherName} · 共 ${filtered.length} 人 · 均分 ${classAvg} 分</p><table><thead><tr><th>#</th><th>学号</th><th>姓名</th><th>出勤</th><th>课堂</th><th>加分</th><th>作业</th><th>测试</th><th>考试</th><th>总评</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
    setExportOpen(false);
    showExportToast('已调起 PDF 打印导出');
  };

  const sortShortLabel =
    sortBy === 'no' ? '学号' : sortBy === 'score_desc' ? '高分优先' : sortBy === 'score_asc' ? '低分优先' : '加分优先';

  return (
    <div className="muse-subpage bg-white relative">
      {exportToast && (
        <div className="fixed top-14 inset-x-8 z-50 mx-auto max-w-[260px] rounded-full bg-[#181722] text-white px-4 py-2 text-[12.5px] text-center shadow-lg">
          {exportToast}
        </div>
      )}

      {/* 极简顶栏：去掉重复的「电气 2401 班 · 共 35 人」副标题 */}
      <MuseSubpageHeader
        framed={framed}
        title="班级成员"
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="h-8 px-3.5 rounded-full bg-[#181722] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Download size={12.5} />
            <span>导出</span>
          </button>
        }
      />

      {/* 班级极简下划线切换条（无厚重胶囊堆叠） */}
      {allClasses && allClasses.length > 1 && onSwitchClass && (
        <div className="px-5 border-b border-[#F1F0F6] flex items-center gap-6 overflow-x-auto no-scrollbar shrink-0">
          {allClasses.map((c) => {
            const active = c.id === cls.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSwitchClass(c.id)}
                className={`relative py-2.5 text-[14px] shrink-0 cursor-pointer transition-colors ${
                  active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
                }`}
              >
                {c.name}
                {active && (
                  <motion.span
                    layoutId="members-class-line"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 极简搜索 + 自定义无穿模排序按钮 + 规则查看入口 */}
      <div className="px-5 pt-3.5 pb-2.5 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-9 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2">
            <Search size={14} className="text-[#9693A5] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`搜索 ${students.length} 名同学`}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-[#9693A5] cursor-pointer">
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSortSheetOpen(true)}
            className="h-9 px-3.5 rounded-full bg-[#F5F4F8] text-[#282638] text-[12.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>{sortShortLabel}</span>
            <ChevronDown size={13} className="text-[#7D7A8E]" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[12.5px] text-[#8E8B9E] px-0.5 tabular-nums">
          <span>
            {students.length} 人 · 均分 {classAvg}
          </span>
          <button
            type="button"
            onClick={() => setRuleSheetOpen(true)}
            className="inline-flex items-center gap-1 text-[#6355D8] font-medium cursor-pointer"
          >
            <SlidersHorizontal size={12} />
            <span>评分构成</span>
          </button>
        </div>
      </div>

      {/* 纯净两段式成员列表（删掉所有多余解释词、内联四项分串与「课堂+2」红蓝药丸） */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-10 divide-y divide-[#F3F2F7]">
        {filtered.map(({ student, gb }) => (
          <button
            key={student.id}
            type="button"
            onClick={() => setDetailStudentId(student.id)}
            className="w-full py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FAFAFC] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9.5 h-9.5 rounded-full bg-[#F4F3F8] text-[#4E4A62] text-[13.5px] font-semibold flex items-center justify-center shrink-0">
                {student.name.slice(-1)}
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-[#161520] truncate">{student.name}</div>
                <div className="text-[12px] text-[#9A97A8] tabular-nums mt-0.5">{student.studentNo}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[17px] font-semibold text-[#161520] tabular-nums">
                {gb.finalRegularScore}
              </span>
              <ChevronRight size={15} className="text-[#C2BFCE]" />
            </div>
          </button>
        ))}
      </div>

      {/* 自定义排序抽屉（彻底消灭原生 <select> 穿模） */}
      {sortSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setSortSheetOpen(false)}>
          <div className="muse-sheet-panel space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="text-[15.5px] font-semibold text-[#161520] pb-1">排序方式</div>
            <div className="divide-y divide-[#F3F2F7]">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSortBy(opt.key);
                    setSortSheetOpen(false);
                  }}
                  className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className={`text-[14.5px] ${sortBy === opt.key ? 'text-[#6355D8] font-semibold' : 'text-[#262434]'}`}>
                    {opt.label}
                  </span>
                  {sortBy === opt.key && <Check size={16} className="text-[#6355D8]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 平时分构成详情抽屉（舒适字号排版，零挤占列表空间） */}
      {ruleSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setRuleSheetOpen(false)}>
          <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#161520]">平时总评构成</span>
              <button type="button" onClick={() => setRuleSheetOpen(false)} className="text-[#8E8B9E] cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="divide-y divide-[#F3F2F7] text-[14px]">
              {[
                { label: '课堂表现与出勤', pct: '20%' },
                { label: '课后作业均分', pct: '35%' },
                { label: '随堂与阶段测试', pct: '20%' },
                { label: '阶段综合考试', pct: '25%' },
              ].map((r) => (
                <div key={r.label} className="py-3 flex items-center justify-between">
                  <span className="text-[#4E4A62]">{r.label}</span>
                  <span className="font-semibold text-[#161520] tabular-nums">{r.pct}</span>
                </div>
              ))}
            </div>
            <p className="text-[12.5px] text-[#8E8B9E] leading-relaxed">
              课堂抢答与快答精选加分自动折算叠加至个人总评（上限 100 分）。
            </p>
          </div>
        </div>
      )}

      {/* 导出成绩单抽屉（Excel / PDF） */}
      {exportOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setExportOpen(false)}>
          <div className="muse-sheet-panel space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="text-[16px] font-semibold text-[#161520]">导出 {cls.name} 成绩单</div>
            <div className="divide-y divide-[#F3F2F7]">
              <button
                type="button"
                onClick={handleExportCSV}
                className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-3">
                  <FileSpreadsheet size={19} className="text-[#3C8D70]" />
                  <span>
                    <span className="block text-[14.5px] font-medium text-[#161520]">Excel 表格（.csv）</span>
                    <span className="block text-[12px] text-[#8E8B9E]">含四维平时分与课堂加分，可直接导入教务系统</span>
                  </span>
                </span>
                <ChevronRight size={15} className="text-[#B8B5C4]" />
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-3">
                  <FileText size={19} className="text-[#6355D8]" />
                  <span>
                    <span className="block text-[14.5px] font-medium text-[#161520]">PDF 存档打印版</span>
                    <span className="block text-[12px] text-[#8E8B9E]">适合期末归档与纸质签字留存</span>
                  </span>
                </span>
                <ChevronRight size={15} className="text-[#B8B5C4]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 学生个人完整四维档案与表现详情抽屉 */}
      {detailItem && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setDetailStudentId(null)}>
          <div
            className="muse-sheet-panel space-y-5 max-h-[82vh] overflow-y-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#EFEBF9] text-[#5B4BC8] text-[16px] font-semibold flex items-center justify-center">
                  {detailItem.student.name.slice(-1)}
                </div>
                <div>
                  <div className="text-[17px] font-semibold text-[#161520]">{detailItem.student.name}</div>
                  <div className="text-[12.5px] text-[#8E8B9E] tabular-nums">
                    {detailItem.student.studentNo} · 出勤 {detailItem.gb.attendanceLabel}
                  </div>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-[24px] font-semibold text-[#6355D8] leading-none">
                  {detailItem.gb.finalRegularScore}
                </div>
                {detailItem.gb.classroomBonus > 0 && (
                  <div className="text-[11.5px] text-[#8E8B9E] mt-1">互动 +{detailItem.gb.classroomBonus}</div>
                )}
              </div>
            </div>

            {/* 四维成绩纯净条形分解 */}
            <div className="space-y-3 pt-1">
              {[
                { label: '课堂', score: detailItem.gb.classroomScore, weight: '20%' },
                { label: '作业', score: detailItem.gb.homeworkScore, weight: '35%' },
                { label: '测试', score: detailItem.gb.testScore, weight: '20%' },
                { label: '考试', score: detailItem.gb.examScore, weight: '25%' },
              ].map((d) => (
                <div key={d.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[13px] tabular-nums">
                    <span className="text-[#4E4A62]">
                      {d.label} <span className="text-[#A09DAE] text-[11.5px]">{d.weight}</span>
                    </span>
                    <span className="font-semibold text-[#161520]">{d.score}</span>
                  </div>
                  <div className="h-[4px] w-full rounded-full bg-[#F1F0F6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#181722]"
                      style={{ width: `${Math.min(100, d.score)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 课堂与课后表现流水 */}
            {detailItem.student.evidenceLogs.length > 0 && (
              <div className="pt-2 border-t border-[#F2F1F7] space-y-2">
                <div className="text-[13px] font-semibold text-[#161520]">近期表现记录</div>
                <div className="divide-y divide-[#F4F3F8]">
                  {detailItem.student.evidenceLogs.slice(0, 4).map((ev) => (
                    <div key={ev.id} className="py-2.5 flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13.5px] text-[#181722]">{ev.title}</div>
                        <div className="text-[12px] text-[#8E8B9E] truncate mt-0.5">{ev.excerpt}</div>
                      </div>
                      <span className="text-[11.5px] text-[#A09DAE] shrink-0 tabular-nums">{ev.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 快捷教学操作 */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onTriggerNudge(detailItem.student.id, packages[0]?.title);
                  setDetailStudentId(null);
                  showExportToast(`已向 ${detailItem.student.name} 发送消息提醒`);
                }}
                className="flex-1 h-10 rounded-full bg-[#F5F4F8] text-[#282638] text-[13px] font-medium cursor-pointer"
              >
                发送提醒
              </button>
              <button
                type="button"
                onClick={() => {
                  const st = detailItem.student;
                  setDetailStudentId(null);
                  onOpenTargetedQuiz(st);
                }}
                className="flex-1 h-10 rounded-full bg-[#181722] text-white text-[13px] font-medium cursor-pointer"
              >
                定向巩固
              </button>
              <button
                type="button"
                onClick={() => {
                  const st = detailItem.student;
                  setDetailStudentId(null);
                  onAskAssistant(`分析 ${st.name} 的电路原理四维成绩与薄弱点`);
                }}
                className="h-10 px-4 rounded-full bg-[#F1EEFB] text-[#5B4BC8] text-[13px] font-medium cursor-pointer"
              >
                问小铃
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 3. 课堂复盘档案与详情（多班级 + 多课型筛选 + Day One 极简清单） ==================== */
export const TeacherLessonRecapArchiveView: React.FC<{
  framed: boolean;
  cls?: ClassGroup | null;
  allClasses?: ClassGroup[];
  recaps: LessonRecapRecord[];
  selectedRecapId?: string | null;
  onSelectRecapId?: (recapId: string | null) => void;
  onBack: () => void;
  onGenerateAIRecap: (recapId: string) => void;
  onCreatePostLessonTask: (recap: LessonRecapRecord) => void;
}> = ({
  framed,
  cls,
  allClasses = [],
  recaps,
  selectedRecapId,
  onSelectRecapId,
  onBack,
  onGenerateAIRecap,
  onCreatePostLessonTask,
}) => {
  const [classFilter, setClassFilter] = useState<string>(cls ? cls.id : 'all');
  const [typeFilter, setTypeFilter] = useState<'全部' | LessonSessionType>('全部');
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'ai' | 'poll' | 'interact' | 'doubts'>('ai');

  const [internalRecapId, setInternalRecapId] = useState<string | null>(null);
  const activeRecapId = selectedRecapId !== undefined ? selectedRecapId : internalRecapId;
  const setActiveRecapId = (next: string | null) => {
    setDetailTab('ai');
    if (onSelectRecapId) onSelectRecapId(next);
    else setInternalRecapId(next);
  };

  const activeRecap = recaps.find((r) => r.id === activeRecapId) || null;

  const classOptions = useMemo(() => {
    if (allClasses.length > 0) return allClasses.map((c) => ({ id: c.id, name: c.name }));
    const seen = new Map<string, string>();
    recaps.forEach((r) => seen.set(r.classId, r.className));
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [allClasses, recaps]);

  const visibleRecaps = useMemo(() => {
    return recaps.filter((r) => {
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      const rType = r.lessonType || '新授课';
      if (typeFilter !== '全部' && rType !== typeFilter) return false;
      return true;
    });
  }, [recaps, classFilter, typeFilter]);

  /* ---------- 复盘详情页（四分段承载完整课堂记录，零杂乱堆叠） ---------- */
  if (activeRecap) {
    const responses = activeRecap.pollSummary?.studentResponses || [];
    return (
      <div className="muse-subpage bg-white">
        <MuseSubpageHeader
          framed={framed}
          title="复盘详情"
          onBack={() => setActiveRecapId(null)}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
          {/* 标题与元信息 */}
          <section className="px-5 pt-3 pb-4 border-b border-[#F1F0F6]">
            <h2 className="text-[18px] font-semibold text-[#161520] leading-snug">
              {activeRecap.lessonTitle}
            </h2>
            <div className="mt-1.5 text-[12.5px] text-[#8E8B9E] tabular-nums">
              {activeRecap.className} · {activeRecap.lessonType || '新授课'} · {activeRecap.dateLabel} · {activeRecap.durationLabel}
            </div>
          </section>

          {/* 3 列发丝线核心指标 */}
          <section className="px-5 py-4 grid grid-cols-3 text-center border-b border-[#F1F0F6] divide-x divide-[#F1F0F6] tabular-nums">
            <div>
              <div className="text-[20px] font-semibold text-[#161520]">
                {activeRecap.presentCount}/{activeRecap.totalCount}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">到课</div>
            </div>
            <div>
              <div className="text-[20px] font-semibold text-[#6355D8]">
                {activeRecap.interactionRecords.length}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">互动</div>
            </div>
            <div>
              <div className="text-[20px] font-semibold text-[#161520]">
                {activeRecap.paceGoodPct}%
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">同频</div>
            </div>
          </section>

          {/* 四分段切换：AI 复盘 | 快问记录 | 互动加分 | 课堂疑问 */}
          <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-4">
            {(
              [
                { key: 'ai', label: 'AI 复盘' },
                { key: 'poll', label: `快问 (${responses.length})` },
                { key: 'interact', label: `互动 (${activeRecap.interactionRecords.length})` },
                { key: 'doubts', label: `疑问 (${activeRecap.doubtsSummary.length})` },
              ] as const
            ).map((seg) => {
              const active = detailTab === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => setDetailTab(seg.key)}
                  className={`relative py-3 text-[13px] cursor-pointer tabular-nums ${
                    active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
                  }`}
                >
                  {seg.label}
                  {active && (
                    <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-6 h-[2px] rounded-full bg-[#161520]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* 分段 1: AI 复盘 */}
          {detailTab === 'ai' && (
            <section className="px-5 pt-5 space-y-5">
              {activeRecap.aiRecap ? (
                <>
                  {[
                    { title: '课堂亮点', body: activeRecap.aiRecap.highlights, bar: 'bg-[#3C8D70]' },
                    { title: '薄弱卡点', body: activeRecap.aiRecap.painPoints, bar: 'bg-[#D6783C]' },
                    { title: '下节建议', body: activeRecap.aiRecap.nextAdvice, bar: 'bg-[#6355D8]' },
                  ].map((b) => (
                    <div key={b.title} className="pl-3.5 relative space-y-1">
                      <span className={`absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full ${b.bar}`} />
                      <div className="text-[13px] font-semibold text-[#161520]">{b.title}</div>
                      <p className="text-[14px] leading-[1.68] text-[#454254]">{b.body}</p>
                    </div>
                  ))}
                  <div className="pt-2 flex items-center justify-between text-[12px] text-[#9A97A8]">
                    <span>更新于 {activeRecap.aiRecap.generatedAt}</span>
                    <button
                      type="button"
                      onClick={() => onGenerateAIRecap(activeRecap.id)}
                      className="inline-flex items-center gap-1 text-[#6355D8] font-medium cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>重新分析</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-10 text-center space-y-3">
                  <div className="text-[13.5px] text-[#8E8B9E]">尚未生成 AI 诊断复盘</div>
                  <button
                    type="button"
                    onClick={() => onGenerateAIRecap(activeRecap.id)}
                    className="h-10 px-6 rounded-full bg-[#181722] text-white text-[13.5px] font-medium cursor-pointer"
                  >
                    生成 AI 复盘
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 分段 2: 随堂快问完整多行作答 */}
          {detailTab === 'poll' && (
            <section className="px-5 pt-4">
              {!activeRecap.pollSummary ? (
                <div className="py-12 text-center text-[13px] text-[#9A97A8]">本堂未发起随堂快问</div>
              ) : (
                <div className="space-y-4">
                  <div className="pb-3 border-b border-[#F2F1F7]">
                    <div className="text-[15px] font-semibold text-[#161520] leading-snug">
                      {activeRecap.pollSummary.question}
                    </div>
                    <div className="text-[12px] text-[#8E8B9E] mt-1 tabular-nums">
                      共收集 {activeRecap.pollSummary.answeredCount} 份学生作答
                    </div>
                  </div>
                  <div className="divide-y divide-[#F3F2F7]">
                    {responses.map((r, i) => (
                      <div key={`${r.studentId}-${i}`} className="py-3.5 space-y-1.5">
                        <div className="text-[13.5px] font-semibold text-[#181722]">{r.studentName}</div>
                        <p className="text-[14px] leading-[1.65] text-[#3B384A] whitespace-pre-wrap">
                          {r.answerLabel}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 分段 3: 课堂互动加分 */}
          {detailTab === 'interact' && (
            <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
              {activeRecap.interactionRecords.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#9A97A8]">本堂暂无互动加分记录</div>
              ) : (
                activeRecap.interactionRecords.map((rec, i) => (
                  <div key={`${rec.studentId}-${i}`} className="py-3.5 flex items-center justify-between">
                    <div>
                      <div className="text-[14.5px] font-medium text-[#161520]">{rec.studentName}</div>
                      <div className="text-[12px] text-[#8E8B9E] mt-0.5">
                        {rec.modeLabel}
                        {rec.tag ? ` · ${rec.tag}` : ''}
                      </div>
                    </div>
                    {rec.bonusPoints > 0 && (
                      <span className="text-[14px] font-semibold text-[#6355D8] tabular-nums">
                        +{rec.bonusPoints} 分
                      </span>
                    )}
                  </div>
                ))
              )}
            </section>
          )}

          {/* 分段 4: 本堂学生疑问 */}
          {detailTab === 'doubts' && (
            <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
              {activeRecap.doubtsSummary.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#9A97A8]">本堂暂无课堂疑问</div>
              ) : (
                activeRecap.doubtsSummary.map((d) => (
                  <div key={d.id} className="py-3.5 space-y-1">
                    <div className="text-[14.5px] font-medium text-[#161520] leading-[1.55]">{d.text}</div>
                    <div className="text-[12px] text-[#8E8B9E] tabular-nums">
                      {d.studentName} · {d.upvotes} 人同问 · {d.resolved ? '课堂已讲' : '课后跟进'}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur-md border-t border-[#F1F0F6] px-5 py-3.5">
          <button
            type="button"
            onClick={() => onCreatePostLessonTask(activeRecap)}
            className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
          >
            基于本讲生成课后巩固
          </button>
        </div>
      </div>
    );
  }

  /* ---------- 复盘档案列表页（多班级 + 多课型筛选 + Day One 极简清单，无长文堆砌） ---------- */
  const currentClassLabel =
    classFilter === 'all'
      ? '全部班级'
      : classOptions.find((c) => c.id === classFilter)?.name || '全部班级';

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader
        framed={framed}
        title="课堂复盘"
        onBack={onBack}
        right={
          classOptions.length > 0 ? (
            <button
              type="button"
              onClick={() => setClassPickerOpen(true)}
              className="h-8 px-3 rounded-full bg-[#F5F4F8] text-[#181722] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="max-w-[84px] truncate">{currentClassLabel}</span>
              <ChevronDown size={13} className="text-[#7D7A8E]" />
            </button>
          ) : undefined
        }
      />

      {/* 多课型极简下划线筛选：全部 | 新授课 | 习题课 | 实验课 | 复习课 */}
      <div className="px-5 border-b border-[#F1F0F6] flex items-center gap-5 overflow-x-auto no-scrollbar shrink-0">
        {LESSON_TYPES.map((tp) => {
          const active = typeFilter === tp;
          return (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={`relative py-2.5 text-[13.5px] shrink-0 cursor-pointer transition-colors ${
                active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
              }`}
            >
              {tp}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Day One 极简清单：左时间 + 右标题与一行静默数据，零卡片嵌套、零长段解释文案 */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-10 divide-y divide-[#F2F1F7]">
        {visibleRecaps.length === 0 ? (
          <div className="py-16 text-center text-[13.5px] text-[#9A97A8]">暂无对应条件的课堂复盘</div>
        ) : (
          visibleRecaps.map((rec) => {
            const { dateLine, timeLine } = splitDateLabelForColumn(rec.dateLabel);
            return (
              <button
                key={rec.id}
                type="button"
                onClick={() => setActiveRecapId(rec.id)}
                className="w-full py-4 flex items-center gap-3 text-left active:bg-[#FAFAFC] cursor-pointer transition-colors"
              >
                <div className="w-[76px] shrink-0 tabular-nums">
                  <div className="text-[12px] font-semibold text-[#161520] leading-tight whitespace-nowrap">
                    {dateLine}
                  </div>
                  <div className="text-[11px] text-[#9A97A8] mt-0.5">{timeLine}</div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-semibold text-[#161520] truncate leading-snug">
                    {rec.lessonTitle}
                  </div>
                  <div className="mt-1 text-[12px] text-[#8E8B9E] truncate tabular-nums">
                    {rec.className} · {rec.lessonType || '新授课'} · {rec.presentCount}/{rec.totalCount}
                  </div>
                </div>

                <ChevronRight size={15} className="text-[#C2BFCE] shrink-0" />
              </button>
            );
          })
        )}
      </div>

      {/* 班级选择底部抽屉 */}
      {classPickerOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setClassPickerOpen(false)}>
          <div className="muse-sheet-panel space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="text-[15.5px] font-semibold text-[#161520] pb-1">按班级筛选</div>
            <div className="divide-y divide-[#F3F2F7]">
              {[{ id: 'all', name: '全部班级' }, ...classOptions].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setClassFilter(opt.id);
                    setClassPickerOpen(false);
                  }}
                  className="w-full py-3.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className={`text-[14.5px] ${classFilter === opt.id ? 'text-[#6355D8] font-semibold' : 'text-[#262434]'}`}>
                    {opt.name}
                  </span>
                  {classFilter === opt.id && <Check size={16} className="text-[#6355D8]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
