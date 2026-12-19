import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ClassGroup,
  LessonRecapRecord,
  StudentProfile,
  TaskClassSubmission,
  TaskPackage,
  TaskQuestion,
} from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { BunnyIcon } from '../assistant/Bunny';
import { MuseSubpageHeader } from './MobileHomeChrome';
import {
  SoftBellIcon,
  SoftCheckIcon,
  SoftChevronIcon,
  SoftCloseIcon,
  SoftQuizPenIcon,
  SoftSearchIcon,
} from './MuseIcons';
import {
  AfterBellEmptyState,
  AfterBellExpandableImage,
  AfterBellSegmentedTabs,
  SPRING_SNAPPY,
} from './AfterBellMotionUI';

const KIND_LABEL: Record<TaskQuestion['kind'], string> = {
  choice: '选择题',
  blank: '填空题',
  short: '简答题',
};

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
  return null; // short answer is subjective
}

/* ==================== 1. 学生答卷逐题核对与改分页（解决 Image 7：抽查必先看逐题作答，再改分/确认） ==================== */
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
  const [scoreInput, setScoreInput] = useState(String(sub.teacherScore ?? sub.aiScore));
  const [commentInput, setCommentInput] = useState(sub.teacherComment || '');

  const ansMap = sub.answers || {};

  return (
    <div className="muse-subpage z-50">
      <MuseSubpageHeader
        framed={framed}
        title={`${sub.studentName} · 答卷详情`}
        subtitle={`${pkg.className || '本班'} · 学号 ${sub.studentNo}`}
        onBack={onClose}
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {/* 答卷顶部概览（纯纸面 1px 横线，零大框套小框） */}
        <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[17.5px] font-semibold text-[#1d1b24] leading-snug">{pkg.title}</h2>
            <span className="text-[18px] font-semibold text-[#6855b5] shrink-0 tabular-nums">
              {sub.teacherScore ?? sub.aiScore} 分
            </span>
          </div>
          <div className="flex items-center justify-between text-[12.5px] text-[#8a8596]">
            <span>提交于 {sub.submittedAt}</span>
            <span>
              {sub.reviewStatus === 'teacher_confirmed'
                ? '教师已复核'
                : sub.reviewStatus === 'needs_revision'
                ? '已退回重交'
                : sub.reviewStatus === 'needs_teacher'
                ? '待老师过目'
                : 'AI 自动批阅'}
            </span>
          </div>
          {sub.aiNote && (
            <p className="text-[13px] text-[#555064] leading-[1.55] pt-0.5">AI 评语：{sub.aiNote}</p>
          )}
        </section>

        {/* 逐题作答明细 */}
        <div className="divide-y divide-[#eceae8]">
          {pkg.questions.map((q, idx) => {
            const rawVal = ansMap[q.id];
            const objRight = isObjectiveCorrect(q, rawVal);

            return (
              <article key={q.id} className="px-5 py-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[#7c7689]">
                    第 {idx + 1} 题 · {KIND_LABEL[q.kind]}
                  </span>
                  {objRight === true && (
                    <span className="h-5.5 px-2 rounded-full bg-[#eef4f1] text-[#2f6e59] text-[11.5px] font-semibold inline-flex items-center">
                      答对
                    </span>
                  )}
                  {objRight === false && (
                    <span className="h-5.5 px-2 rounded-full bg-[#fbeee9] text-[#b45332] text-[11.5px] font-semibold inline-flex items-center">
                      答错
                    </span>
                  )}
                  {objRight === null && (
                    <span className="h-5.5 px-2 rounded-full bg-[#f2eefc] text-[#6855b5] text-[11.5px] font-semibold inline-flex items-center">
                      主观推导
                    </span>
                  )}
                </div>

                <p className="text-[15.5px] font-medium text-[#1d1b24] leading-[1.6]">{q.prompt}</p>

                {/* 选择题展示该生所选与正确答案 */}
                {q.kind === 'choice' && q.options && (
                  <div className="space-y-1 pt-1">
                    {q.options.map((opt, optIdx) => {
                      const isStudentPick = rawVal === optIdx;
                      const isStandard = optIdx === (q.correctIndex ?? 0);
                      return (
                        <div
                          key={optIdx}
                          className="flex items-start gap-2.5 py-1 text-[14px] leading-[1.5]"
                        >
                          <span
                            className={`w-6 h-6 rounded-full text-[12px] font-semibold grid place-items-center shrink-0 mt-0.5 ${
                              isStudentPick && isStandard
                                ? 'bg-[#23202a] text-white'
                                : isStudentPick && !isStandard
                                ? 'bg-[#c96442] text-white'
                                : isStandard
                                ? 'bg-[#efeaf9] text-[#6855b5] border border-[#cbbef0]'
                                : 'border border-[#dcd8e4] text-[#7c7689]'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <div className="flex-1">
                            <span className={isStudentPick ? 'font-medium text-[#1d1b24]' : 'text-[#5b5668]'}>
                              {opt}
                            </span>
                            {isStudentPick && (
                              <span className="ml-2 text-[11.5px] font-semibold text-[#6855b5]">
                                [学生所选]
                              </span>
                            )}
                            {!isStudentPick && isStandard && (
                              <span className="ml-2 text-[11.5px] font-semibold text-[#2f6e59]">
                                [标准答案]
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 填空题展示学生填入值与参考答案 */}
                {q.kind === 'blank' && (
                  <div className="pt-1 space-y-1 text-[14px]">
                    <div>
                      <span className="text-[#8a8596]">学生作答：</span>
                      <span className="font-semibold text-[#1d1b24]">
                        {typeof rawVal === 'string' && rawVal.trim() ? rawVal : '（未填）'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#8a8596]">标准答案：</span>
                      <span className="font-medium text-[#2f6e59]">{q.referenceAnswer || '—'}</span>
                    </div>
                  </div>
                )}

                {/* 简答题展示文字推导 + 手写拍照 + 参考要点 */}
                {q.kind === 'short' && (
                  <div className="pt-1 space-y-2.5 text-[14px]">
                    <div className="rounded-[14px] bg-[#f6f5f9] p-3 text-[#262230] leading-[1.6]">
                      <div className="text-[12px] text-[#8a8596] mb-1">学生推导作答</div>
                      {typeof rawVal === 'string' && rawVal.trim()
                        ? rawVal
                        : sub.shortAnswerText || '已提交拍照解答附件'}
                    </div>

                    {sub.attachmentImages && sub.attachmentImages.length > 0 && (
                      <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                        {sub.attachmentImages.map((src, i) => (
                          <AfterBellExpandableImage
                            key={i}
                            layoutId={`paper-img-${sub.id}-${q.id}-${i}`}
                            src={src}
                            alt={`${sub.studentName} 手写答卷`}
                            thumbClassName="w-36 aspect-[4/3]"
                          />
                        ))}
                      </div>
                    )}

                    {q.referenceAnswer && (
                      <div className="text-[13px] text-[#5e596c] leading-[1.58]">
                        <span className="text-[#8a8596]">参考答案要点：</span>
                        {q.referenceAnswer}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      {/* 核对完题目后，底部提供分数复核与批注栏 */}
      <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] space-y-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[13.5px] text-[#5e5a66]">核定分</span>
            <input
              type="number"
              min={0}
              max={100}
              value={scoreInput}
              onChange={(e) => setScoreInput(e.target.value)}
              className="muse-num-input w-16 h-9 text-[15px] tabular-nums"
            />
          </div>
          <input
            type="text"
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder="写句批注或退回说明（选填）"
            className="flex-1 h-9 px-3 rounded-[12px] bg-[#f3f2f6] text-[13px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              onConfirmReview(
                'needs_revision',
                Number(scoreInput) || sub.aiScore,
                commentInput.trim() || '请订正错题并补充推导步骤后重交'
              )
            }
            className="muse-soft-btn h-10.5 px-4 text-[13.5px]"
          >
            退回订正
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirmReview(
                'teacher_confirmed',
                Number(scoreInput) || sub.aiScore,
                commentInput.trim()
              )
            }
            className="muse-pill-dark flex-1 h-10.5 text-[14px] font-medium inline-flex items-center justify-center gap-1.5"
          >
            <SoftCheckIcon size={15} />
            <span>确认批阅（{Number(scoreInput) || sub.aiScore} 分）</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== 2. 班级成员 · 多维平时分台账 + 课堂/课后表现档案 + Excel/PDF 一键导出 ==================== */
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
  const [selectedStudent, setSelectedStudent] = useState<StudentProfile | null>(null);
  const [perfTab, setPerfTab] = useState<'classroom' | 'homework'>('classroom');
  const [nudgedId, setNudgedId] = useState<string | null>(null);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);

  const rows = useMemo(() => {
    const list = students.map((st) => ({
      student: st,
      gb: computeStudentGradeBreakdown(st),
    }));
    const q = query.trim();
    const filtered = q
      ? list.filter((r) => r.student.name.includes(q) || r.student.studentNo.includes(q))
      : list;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'score_desc') return b.gb.finalRegularScore - a.gb.finalRegularScore;
      if (sortBy === 'score_asc') return a.gb.finalRegularScore - b.gb.finalRegularScore;
      if (sortBy === 'bonus') return b.gb.classroomBonus - a.gb.classroomBonus;
      return a.student.studentNo.localeCompare(b.student.studentNo);
    });
  }, [students, query, sortBy]);

  // 真实下载 Excel 兼容 UTF-8 BOM CSV 平时成绩登记表
  const handleDownloadExcelCsv = () => {
    const headers = [
      '学号',
      '姓名',
      '班级',
      '出勤记录',
      '课堂状态',
      '课堂表现(20%)',
      '课堂互动加分',
      '课后作业(35%)',
      '随堂与章节测试(20%)',
      '阶段考试(25%)',
      '综合平时总评',
    ];
    const csvLines = [
      headers.join(','),
      ...rows.map(({ student: s, gb }) =>
        [
          s.studentNo,
          s.name,
          cls.name,
          gb.attendanceLabel,
          gb.classroomStatus,
          gb.classroomScore,
          `+${gb.classroomBonus}`,
          gb.homeworkScore,
          gb.testScore,
          gb.examScore,
          gb.finalRegularScore,
        ].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cls.name}_${courseTitle}_平时成绩明细表.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportSheetOpen(false);
    setExportToast(`已导出 ${cls.name}（${rows.length} 人）Excel 成绩表`);
    window.setTimeout(() => setExportToast(null), 2400);
  };

  // 打开规范 PDF 平时成绩签字表预览并支持一键打印/存为 PDF
  const handleDownloadPrintableHtmlPdf = () => {
    const today = new Date().toLocaleDateString('zh-CN');
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"/><title>${cls.name}平时成绩登记表</title>
<style>body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;padding:32px;color:#1d1b24}h1{font-size:20px;margin:0 0 6px}p{font-size:12.5px;color:#666;margin:0 0 16px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:7px 9px;text-align:center}th{background:#f5f4f8;font-weight:600}.sign{margin-top:28px;display:flex;justify-content:space-between;font-size:12.5px}</style></head>
<body><h1>《${courseTitle}》过程性评价与平时成绩登记表</h1>
<p>班级：${cls.name}（共 ${rows.length} 人） ｜ 学期：${semester} ｜ 主讲教师：${teacherName} ｜ 导出日期：${today}</p>
<p>核算口径：综合平时总评 = 课堂表现(20%) + 课后作业(35%) + 章节测试(20%) + 阶段考试(25%) + 课堂互动加分</p>
<table><thead><tr><th>序号</th><th>学号</th><th>姓名</th><th>出勤</th><th>课堂状态</th><th>课堂(20%)</th><th>课堂加分</th><th>作业(35%)</th><th>测试(20%)</th><th>考试(25%)</th><th>综合平时分</th></tr></thead>
<tbody>${rows
      .map(
        ({ student: s, gb }, i) =>
          `<tr><td>${i + 1}</td><td>${s.studentNo}</td><td>${s.name}</td><td>${gb.attendanceLabel}</td><td>${gb.classroomStatus}</td><td>${gb.classroomScore}</td><td>+${gb.classroomBonus}</td><td>${gb.homeworkScore}</td><td>${gb.testScore}</td><td>${gb.examScore}</td><td><b>${gb.finalRegularScore}</b></td></tr>`
      )
      .join('')}</tbody></table>
<div class="sign"><span>任课教师签字：______________</span><span>教研室审核：______________</span><span>日期：${today}</span></div>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cls.name}_${courseTitle}_平时成绩登记单_PDF排版稿.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportToast('已下载平时成绩登记单，可直接打印或另存为 PDF');
    window.setTimeout(() => setExportToast(null), 2400);
  };

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title={initialFocus === 'performance' ? '课堂与课后表现' : '班级成员与平时分'}
        subtitle={`${cls.name} · 共 ${students.length} 人`}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setExportSheetOpen(true)}
            className="h-8.5 px-3.5 rounded-full bg-[#23202a] text-white text-[12.5px] font-medium cursor-pointer whitespace-nowrap"
          >
            导出
          </button>
        }
      />

      {exportToast && (
        <div className="mx-4 mb-2 rounded-[14px] bg-[#efeaf9] px-3.5 py-2 text-[12.5px] font-medium text-[#5843ad] text-center">
          {exportToast}
        </div>
      )}

      {/* 清晰透明的平时分构成说明 + 跨班切换（从我的进入时） + 搜索排序栏 */}
      <div className="px-4 pt-1 pb-2.5 border-b border-[#eceae8] space-y-2.5 shrink-0">
        {allClasses && allClasses.length > 1 && onSwitchClass && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {allClasses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSwitchClass(c.id)}
                className={`h-7 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                  c.id === cls.id ? 'bg-[#6855b5] text-white' : 'bg-[#f3f2f6] text-[#6d6878]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        <div className="text-[12px] text-[#7c7689] flex items-center justify-between">
          <span>构成：课堂 20% · 作业 35% · 测试 20% · 考试 25%</span>
          <span className="text-[#6855b5] font-medium">含课堂加分</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-8.5 px-3 rounded-full bg-[#f4f3f7] flex items-center gap-1.5">
            <SoftSearchIcon size={14} className="text-[#8e889b] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`搜索 ${students.length} 名学生姓名或学号…`}
              className="w-full bg-transparent text-[13px] outline-none"
            />
          </div>
          <select
            aria-label="成绩排序方式"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-8.5 px-3 rounded-full bg-[#f4f3f7] text-[12.5px] text-[#3a3546] outline-none cursor-pointer"
          >
            <option value="no">按学号</option>
            <option value="score_desc">总评从高到低</option>
            <option value="score_asc">需关注优先</option>
            <option value="bonus">课堂加分优先</option>
          </select>
        </div>
      </div>

      {/* 35+ 人纯净细线名册：每行清晰列出课堂/作业/测试/考试四维分项与总评平时分 */}
      <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-[#eceae8]">
        {rows.map(({ student: st, gb }) => (
          <button
            key={st.id}
            type="button"
            onClick={() => {
              setNudgedId(null);
              setSelectedStudent(st);
            }}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#f7f6fa] transition-colors cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[16px] font-semibold text-[#1d1b24]">{st.name}</span>
                <span className="text-[12.5px] text-[#8f8b98] tabular-nums">{st.studentNo}</span>
                {gb.classroomBonus > 0 && (
                  <span className="h-5 px-2 rounded-full bg-[#f1ecfc] text-[#6855b5] text-[11px] font-semibold inline-flex items-center">
                    课堂 +{gb.classroomBonus}
                  </span>
                )}
              </div>
              <div className="mt-1 text-[12.5px] text-[#6d687a] tabular-nums">
                课堂 {gb.classroomScore} · 作业 {gb.homeworkScore} · 测试 {gb.testScore} · 考试 {gb.examScore}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="text-right">
                <div className="text-[16.5px] font-semibold text-[#1d1b24] tabular-nums">
                  {gb.finalRegularScore} 分
                </div>
                <div className="text-[11px] text-[#8f8b98]">平时总评</div>
              </div>
              <SoftChevronIcon size={16} className="text-[#bbb7c3]" />
            </div>
          </button>
        ))}
      </div>

      {/* 导出 Excel / PDF 选择抽屉 */}
      {exportSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setExportSheetOpen(false)}>
          <div className="muse-sheet-panel space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[17px] font-semibold text-[#1d1b24]">导出平时成绩单</div>
                <div className="text-[12.5px] text-[#8a8596] mt-0.5">
                  {cls.name} · 共 {rows.length} 名学生（含课堂、作业、测试、考试与加分明细）
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExportSheetOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
              >
                <SoftCloseIcon size={18} />
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadExcelCsv}
                className="w-full rounded-[18px] bg-[#f4f2fa] hover:bg-[#ebe6f8] p-4 text-left flex items-center justify-between cursor-pointer transition-colors"
              >
                <div>
                  <div className="text-[15px] font-semibold text-[#1d1b24]">
                    导出 Excel 表格（.csv）
                  </div>
                  <div className="text-[12.5px] text-[#6d687a] mt-0.5">
                    可直接用 Excel / WPS 打开，直接复制录入教务平时分系统
                  </div>
                </div>
                <span className="h-8 px-3 rounded-full bg-[#6855b5] text-white text-[12.5px] font-semibold inline-flex items-center shrink-0">
                  下载表格
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportSheetOpen(false);
                  setPdfPreviewOpen(true);
                }}
                className="w-full rounded-[18px] bg-[#f6f5f8] hover:bg-[#eceaf2] p-4 text-left flex items-center justify-between cursor-pointer transition-colors"
              >
                <div>
                  <div className="text-[15px] font-semibold text-[#1d1b24]">
                    导出 PDF 成绩登记单
                  </div>
                  <div className="text-[12.5px] text-[#6d687a] mt-0.5">
                    标准教务签字排版，支持一键打印或另存为 PDF 归档
                  </div>
                </div>
                <span className="h-8 px-3 rounded-full bg-[#23202a] text-white text-[12.5px] font-semibold inline-flex items-center shrink-0">
                  预览导出
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF 教务平时成绩登记表预览与一键导出页 */}
      {pdfPreviewOpen && (
        <div className="muse-subpage z-50">
          <MuseSubpageHeader
            framed={framed}
            title="PDF 成绩单预览"
            subtitle={`${cls.name} · ${rows.length} 人`}
            onBack={() => setPdfPreviewOpen(false)}
          />
          <div className="flex-1 overflow-y-auto px-4 py-3 no-scrollbar">
            <div className="rounded-[18px] bg-white border border-[#e6e3ee] p-4 space-y-3 text-[12px]">
              <div className="text-center border-b border-[#eceae8] pb-3">
                <div className="text-[16px] font-semibold text-[#1d1b24]">
                  《{courseTitle}》平时成绩登记表
                </div>
                <div className="text-[11.5px] text-[#7c7689] mt-1">
                  {cls.name}（{rows.length} 人） · {semester} · 主讲：{teacherName}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11.5px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[#e5e2ec] text-[#6c6778]">
                      <th className="py-1.5 text-left">学号</th>
                      <th className="py-1.5 text-left">姓名</th>
                      <th className="py-1.5 text-right">课堂</th>
                      <th className="py-1.5 text-right">作业</th>
                      <th className="py-1.5 text-right">测试</th>
                      <th className="py-1.5 text-right">考试</th>
                      <th className="py-1.5 text-right font-semibold text-[#1d1b24]">总评</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2f0f6]">
                    {rows.map(({ student: s, gb }) => (
                      <tr key={s.id}>
                        <td className="py-1.5 text-[#7c7689]">{s.studentNo}</td>
                        <td className="py-1.5 font-medium text-[#1d1b24]">{s.name}</td>
                        <td className="py-1.5 text-right">
                          {gb.classroomScore}
                          {gb.classroomBonus > 0 ? `+${gb.classroomBonus}` : ''}
                        </td>
                        <td className="py-1.5 text-right">{gb.homeworkScore}</td>
                        <td className="py-1.5 text-right">{gb.testScore}</td>
                        <td className="py-1.5 text-right">{gb.examScore}</td>
                        <td className="py-1.5 text-right font-semibold text-[#6855b5]">
                          {gb.finalRegularScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="px-4 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="muse-soft-btn flex-1 h-11 text-[14px]"
            >
              打印 / 存为 PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadPrintableHtmlPdf}
              className="muse-pill-dark flex-1 h-11 text-[14px] font-medium"
            >
              下载成绩单文件
            </button>
          </div>
        </div>
      )}

      {/* 单名学生：课堂表现 + 课后提交表现完整档案抽屉 */}
      {selectedStudent &&
        (() => {
          const gb = computeStudentGradeBreakdown(selectedStudent);
          const classroomLogs = selectedStudent.evidenceLogs.filter((e) => e.sourceType === '课堂');
          const stuTaskRecords = packages.map((pkg) => {
            const sub = (pkg.classSubmissions || []).find((s) => s.studentId === selectedStudent.id);
            return { pkg, sub };
          });

          return (
            <div className="muse-sheet-backdrop z-50" onClick={() => setSelectedStudent(null)}>
              <div
                className="muse-sheet-panel max-h-[86%]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="muse-sheet-handle" />
                <div className="pb-3.5 border-b border-[#eceae8] flex items-baseline justify-between">
                  <div>
                    <div className="text-[19px] font-semibold text-[#1d1b24]">
                      {selectedStudent.name}
                    </div>
                    <div className="text-[12.5px] text-[#8d8992] mt-0.5 tabular-nums">
                      {selectedStudent.studentNo} · 出勤 {gb.attendanceLabel} · {gb.classroomStatus}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[22px] font-semibold text-[#6855b5] tabular-nums">
                      {gb.finalRegularScore} 分
                    </div>
                    <div className="text-[11px] text-[#8d8992]">综合平时分</div>
                  </div>
                </div>

                {/* 四项成绩明细条 */}
                <div className="py-3 border-b border-[#eceae8] grid grid-cols-4 text-center divide-x divide-[#eceae8] tabular-nums">
                  <div>
                    <div className="text-[16px] font-semibold text-[#1d1b24]">
                      {gb.classroomScore}
                      {gb.classroomBonus > 0 && (
                        <span className="text-[11.5px] text-[#6855b5]">+{gb.classroomBonus}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#8a8596] mt-0.5">课堂 20%</div>
                  </div>
                  <div>
                    <div className="text-[16px] font-semibold text-[#1d1b24]">{gb.homeworkScore}</div>
                    <div className="text-[11px] text-[#8a8596] mt-0.5">作业 35%</div>
                  </div>
                  <div>
                    <div className="text-[16px] font-semibold text-[#1d1b24]">{gb.testScore}</div>
                    <div className="text-[11px] text-[#8a8596] mt-0.5">测试 20%</div>
                  </div>
                  <div>
                    <div className="text-[16px] font-semibold text-[#1d1b24]">{gb.examScore}</div>
                    <div className="text-[11px] text-[#8a8596] mt-0.5">考试 25%</div>
                  </div>
                </div>

                {/* 切换：课堂表现 vs 课后提交表现 */}
                <div className="pt-3 pb-2 shrink-0">
                  <AfterBellSegmentedTabs
                    id="stu-perf-ledger"
                    value={perfTab}
                    onChange={setPerfTab}
                    items={[
                      { key: 'classroom', label: '课堂表现记录' },
                      { key: 'homework', label: '课后作业与测试' },
                    ]}
                  />
                </div>

                <div className="flex-1 overflow-y-auto py-2 no-scrollbar divide-y divide-[#f1eff5]">
                  {perfTab === 'classroom' ? (
                    <>
                      <div className="py-2.5 flex items-center justify-between text-[13.5px]">
                        <span className="text-[#4a4558]">学期累计课堂出勤</span>
                        <span className="font-semibold text-[#1d1b24] tabular-nums">
                          {gb.attendanceLabel} 节（{gb.classroomStatus}）
                        </span>
                      </div>
                      {classroomLogs.length > 0 ? (
                        classroomLogs.map((log) => (
                          <div key={log.id} className="py-2.5 space-y-0.5">
                            <div className="flex items-center justify-between text-[13.5px]">
                              <span className="font-medium text-[#1d1b24]">{log.title}</span>
                              <span className="text-[12px] text-[#8d8898]">{log.date}</span>
                            </div>
                            <div className="text-[12.5px] text-[#6d687a]">{log.excerpt}</div>
                          </div>
                        ))
                      ) : (
                        <div className="py-5 text-[13px] text-[#8d8898] text-center">
                          课堂出勤正常，暂无额外抢答加分记录
                        </div>
                      )}
                    </>
                  ) : (
                    stuTaskRecords.map(({ pkg, sub }) => (
                      <div key={pkg.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#1d1b24] truncate">
                            [{pkg.category}] {pkg.title}
                          </div>
                          <div className="text-[12px] text-[#8d8898]">
                            {pkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'} ·{' '}
                            {sub ? `交于 ${sub.submittedAt}` : `${pkg.deadline} 截止`}
                          </div>
                        </div>
                        <span
                          className={`text-[13.5px] font-semibold shrink-0 tabular-nums ${
                            sub ? 'text-[#1d1b24]' : 'text-[#b45a3c]'
                          }`}
                        >
                          {sub ? `${sub.teacherScore ?? sub.aiScore} 分` : '未提交'}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* 底部快捷联动动作（点提醒实时发到学生消息中心！） */}
                <div className="pt-3 border-t border-[#eceae8] grid grid-cols-3 gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const missingPkg = packages.find(
                        (p) => !(p.classSubmissions || []).some((s) => s.studentId === selectedStudent.id)
                      );
                      onTriggerNudge(selectedStudent.id, missingPkg?.title || '本周课后任务');
                      setNudgedId(selectedStudent.id);
                    }}
                    className="py-2.5 rounded-[16px] bg-[#f4f3f7] hover:bg-[#ebe8f3] flex flex-col items-center gap-1 text-[#1d1b24] cursor-pointer"
                  >
                    {nudgedId === selectedStudent.id ? (
                      <SoftCheckIcon size={18} className="text-[#6855b5]" />
                    ) : (
                      <SoftBellIcon size={18} />
                    )}
                    <span className="text-[12.5px] font-medium">
                      {nudgedId === selectedStudent.id ? '已发提醒消息' : '发提醒'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const st = selectedStudent;
                      setSelectedStudent(null);
                      onOpenTargetedQuiz(st);
                    }}
                    className="py-2.5 rounded-[16px] bg-[#f4f3f7] hover:bg-[#ebe8f3] flex flex-col items-center gap-1 text-[#1d1b24] cursor-pointer"
                  >
                    <SoftQuizPenIcon size={18} />
                    <span className="text-[12.5px] font-medium">定向出题</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const name = selectedStudent.name;
                      setSelectedStudent(null);
                      onAskAssistant(`综合 ${name} 的课堂表现与作业测试得分，生成一段针对性辅导建议`);
                    }}
                    className="py-2.5 rounded-[16px] bg-[#f4f3f7] hover:bg-[#ebe8f3] flex flex-col items-center gap-1 text-[#1d1b24] cursor-pointer"
                  >
                    <BunnyIcon size={19} strokeWidth={2} />
                    <span className="text-[12.5px] font-medium">问小铃</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};

/* ==================== 3. 历史课堂复盘档案库（Image 4：保存每一堂课复盘卡片，随时点进回看 & AI 复盘） ==================== */
export const TeacherLessonRecapArchiveView: React.FC<{
  framed: boolean;
  cls?: ClassGroup | null;
  recaps: LessonRecapRecord[];
  selectedRecapId?: string | null;
  onSelectRecapId?: (recapId: string | null) => void;
  onBack: () => void;
  onGenerateAIRecap: (recapId: string) => void;
  onCreatePostLessonTask: (recap: LessonRecapRecord) => void;
}> = ({
  framed,
  cls,
  recaps,
  selectedRecapId,
  onSelectRecapId,
  onBack,
  onGenerateAIRecap,
  onCreatePostLessonTask,
}) => {
  const scoped = cls ? recaps.filter((r) => r.classId === cls.id) : recaps;
  const [internalRecapId, setInternalRecapId] = useState<string | null>(null);
  const activeRecapId = selectedRecapId !== undefined ? selectedRecapId : internalRecapId;
  const setActiveRecapId = (next: string | null) => {
    if (onSelectRecapId) onSelectRecapId(next);
    else setInternalRecapId(next);
  };
  const activeRecap = scoped.find((r) => r.id === activeRecapId) || null;

  if (activeRecap) {
    return (
      <div className="muse-subpage">
        <MuseSubpageHeader
          framed={framed}
          title="课堂复盘详情"
          subtitle={`${activeRecap.className} · ${activeRecap.dateLabel}`}
          onBack={() => setActiveRecapId(null)}
        />

        <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-4 no-scrollbar">
          <div className="pt-2 pb-3.5 border-b border-[#eceae8]">
            <h2 className="text-[19px] font-semibold text-[#1d1b24] leading-snug">
              {activeRecap.lessonTitle}
            </h2>
            <div className="mt-1 text-[13px] text-[#8a8596]">
              {activeRecap.className} · {activeRecap.room} · 授课 {activeRecap.durationLabel}
            </div>
          </div>

          {/* 三列核心指标 */}
          <div className="py-2 border-b border-[#eceae8] grid grid-cols-3 text-center divide-x divide-[#eceae8] tabular-nums">
            <div>
              <div className="text-[19px] font-semibold text-[#1d1b24]">
                {activeRecap.presentCount}/{activeRecap.totalCount}
              </div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">到课人数</div>
            </div>
            <div>
              <div className="text-[19px] font-semibold text-[#6855b5]">
                {activeRecap.interactionRecords.length}
              </div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">互动加分人次</div>
            </div>
            <div>
              <div className="text-[19px] font-semibold text-[#1d1b24]">
                {activeRecap.paceGoodPct}%
              </div>
              <div className="text-[11.5px] text-[#8a8596] mt-0.5">听课同频度</div>
            </div>
          </div>

          {/* AI 课堂复盘 */}
          <section className="rounded-[22px] bg-gradient-to-br from-[#f6f3fd] via-white to-[#fbf6f1] border border-[#e5def4] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <BunnyIcon size={18} strokeWidth={2} />
                <span className="text-[14.5px] font-semibold text-[#1d1b24]">小铃 AI 复盘诊断</span>
              </div>
              <button
                type="button"
                onClick={() => onGenerateAIRecap(activeRecap.id)}
                className="h-7.5 px-3 rounded-full bg-[#23202a] text-white text-[11.5px] font-medium cursor-pointer"
              >
                {activeRecap.aiRecap ? '重新复盘' : 'AI 复盘'}
              </button>
            </div>

            {activeRecap.aiRecap ? (
              <div className="space-y-2 text-[13.5px] leading-[1.6]">
                <div>
                  <span className="font-semibold text-[#1d1b24]">课堂亮点：</span>
                  <span className="text-[#4b4658]">{activeRecap.aiRecap.highlights}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#9d5228]">薄弱卡点：</span>
                  <span className="text-[#4b4658]">{activeRecap.aiRecap.painPoints}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#6855b5]">教学建议：</span>
                  <span className="text-[#4b4658]">{activeRecap.aiRecap.nextAdvice}</span>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-[#7c7689]">点击右上角一键生成本节课 AI 教学复盘。</p>
            )}
          </section>

          {/* 课堂互动加分记录 */}
          {activeRecap.interactionRecords.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[14.5px] font-semibold text-[#1d1b24]">课堂互动加分</h3>
              <div className="divide-y divide-[#f1eff5] border-t border-b border-[#f1eff5]">
                {activeRecap.interactionRecords.map((ir, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between text-[13.5px]">
                    <span>
                      <strong className="font-medium text-[#1d1b24]">{ir.studentName}</strong>
                      <span className="text-[12px] text-[#8d8898] ml-2">{ir.modeLabel}</span>
                    </span>
                    <span className="text-[#6855b5] font-medium">
                      {ir.tag || '积极参与'}
                      {ir.bonusPoints > 0 ? ` · +${ir.bonusPoints}分` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 快答学生回答卡（仅姓名 + 答案） */}
          {activeRecap.pollSummary && (
            <section className="space-y-2.5">
              <div>
                <h3 className="text-[14.5px] font-semibold text-[#1d1b24]">随堂快答记录</h3>
                <p className="text-[13px] text-[#6d687a] mt-0.5">{activeRecap.pollSummary.question}</p>
              </div>
              <div className="space-y-1.5">
                {activeRecap.pollSummary.studentResponses.map((sr) => (
                  <div
                    key={sr.studentId}
                    className="rounded-[15px] bg-[#f8f7fb] px-3.5 py-2.5 flex items-center justify-between text-[13.5px]"
                  >
                    <span className="font-semibold text-[#1d1b24]">{sr.studentName}</span>
                    <span className="text-[#4c465d]">{sr.answerLabel}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 课堂疑问 */}
          {activeRecap.doubtsSummary.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[14.5px] font-semibold text-[#1d1b24]">本堂高频提问</h3>
              <div className="divide-y divide-[#f1eff5] border-t border-b border-[#f1eff5]">
                {activeRecap.doubtsSummary.map((d) => (
                  <div key={d.id} className="py-2.5 space-y-1">
                    <div className="text-[13.5px] text-[#1d1b24]">{d.text}</div>
                    <div className="text-[12px] text-[#8d8898]">
                      {d.studentName} · {d.upvotes} 人同问 · {d.resolved ? '课堂已讲' : '待课后跟进'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] shrink-0">
          <button
            type="button"
            onClick={() => onCreatePostLessonTask(activeRecap)}
            className="muse-pill-dark w-full h-11.5 text-[14.5px] font-medium"
          >
            针对本讲薄弱点生成「课后巩固」
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="课堂复盘档案"
        subtitle={cls ? cls.name : '全部授课班级'}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-6 space-y-3 no-scrollbar">
        {scoped.length === 0 ? (
          <AfterBellEmptyState
            title="暂无已归档的课堂复盘"
            subtitle="每次下课或保存复盘卡片后，整堂课学情都会留存于此"
            pose="calm"
          />
        ) : (
          scoped.map((rc) => (
            <motion.button
              key={rc.id}
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => setActiveRecapId(rc.id)}
              className="w-full rounded-[22px] bg-white border border-[#eae6f2] p-4.5 text-left space-y-2.5 cursor-pointer hover:border-[#cfc4ee] transition-colors shadow-[0_8px_22px_-18px_rgba(48,36,92,0.16)]"
            >
              <div className="flex items-center justify-between text-[12px]">
                <span className="h-5.5 px-2.5 rounded-full bg-[#f2eefc] text-[#6855b5] font-semibold inline-flex items-center">
                  {rc.className}
                </span>
                <span className="text-[#8d8898]">{rc.dateLabel}</span>
              </div>
              <div className="text-[16.5px] font-semibold text-[#1d1b24] leading-snug">
                {rc.lessonTitle}
              </div>
              {rc.aiRecap && (
                <p className="text-[13px] text-[#5e596c] line-clamp-2 leading-[1.55]">
                  AI 复盘：{rc.aiRecap.highlights}
                </p>
              )}
              <div className="pt-2 border-t border-[#f2eff6] flex items-center justify-between text-[12.5px] text-[#7c7689] tabular-nums">
                <span>
                  到课 {rc.presentCount}/{rc.totalCount} · 互动 {rc.interactionRecords.length} 人次 · 同频{' '}
                  {rc.paceGoodPct}%
                </span>
                <span className="text-[#6855b5] font-medium">复盘详情 →</span>
              </div>
            </motion.button>
          ))
        )}
      </div>
    </div>
  );
};
