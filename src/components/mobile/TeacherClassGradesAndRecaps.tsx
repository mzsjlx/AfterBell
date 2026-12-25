import {summarizePoll} from '../../services/lesson';
import { weights as share } from '../../services/progress';
import { QuestionDiagram } from './QuestionDiagram';
import { DesktopMembers } from '../desktop/DesktopMembers';
import {
  MessageCircleQuestion,
  NotebookText,
  MessageSquareText,
  PencilLine,
  ListOrdered,
  ArrowUpWideNarrow,
  ArrowDownWideNarrow,
  Award,
  Clock3,
  ThumbsUp,
  ScanSearch,
  Lightbulb,
  NotebookPen,
} from 'lucide-react';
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
  onConfirmReview: (status: 'teacher_confirmed' | 'needs_revision', score: number, comment?: string) => boolean;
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

  const paperRef = React.useRef<HTMLDivElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const jump = (idx: number) => {
    const wrapper = paperRef.current;
    const row = wrapper?.querySelectorAll('article')[idx];
    if (!wrapper || !row) return;
    setCurrentIndex(idx);
    wrapper.scrollTo({
      top: row.getBoundingClientRect().top - wrapper.getBoundingClientRect().top + wrapper.scrollTop - 8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  return (
    <div className="muse-subpage tf-page tg-page tg-paper z-50">
      <MuseSubpageHeader
        framed={framed}
        title={sub.studentName + ' · 答卷'}
        subtitle={sub.studentNo}
        onBack={onClose}
      />
      <nav className="tg-index" aria-label="按题跳转">
        <span>题号</span>
        {pkg.questions.map((q, i) => {
          const correct = isObjectiveCorrect(q, ansMap[q.id]);
          return (
            <button
              key={q.id}
              type="button"
              aria-current={currentIndex === i ? 'step' : undefined}
              aria-label={
                '第 ' + (i + 1) + ' 题 · ' + (correct === null ? '主观题' : correct ? '正确' : '错误')
              }
              data-result={String(correct)}
              onClick={() => jump(i)}
            >
              {i + 1}
            </button>
          );
        })}
      </nav>
      <div
        className="tg-reading"
        ref={paperRef}
        onScroll={(e) => {
          const wrap = e.currentTarget;
          const top = wrap.getBoundingClientRect().top;
          const ix = Array.from(wrap.querySelectorAll('article')).findIndex(
            (el) => el.getBoundingClientRect().bottom - top > 45
          );
          if (ix >= 0)
            setCurrentIndex(
              wrap.scrollHeight <= wrap.clientHeight + wrap.scrollTop + 2
                ? Math.max(0, pkg.questions.length - 1)
                : ix
            );
        }}
      >
        <section className="tg-script-heading">
          <div>
            <span>{statusText}</span>
            <h2>{pkg.title}</h2>
            <time>{sub.submittedAt} 提交</time>
          </div>
          <strong>
            {scoreNum}
            <small>分</small>
          </strong>
          {sub.reviewStatus === 'needs_revision' ? (
            <p className="whitespace-pre-wrap break-all">
              <MessageSquareText size={16} /> {sub.teacherComment || '已退回订正'}
            </p>
          ) : (sub.uncertainReason || sub.aiNote) && (
            <p>
              <MessageSquareText size={16} /> {sub.uncertainReason || sub.aiNote}
            </p>
          )}
        </section>
        <div className="tg-questions">
          {pkg.questions.map((q, idx) => {
            const rawVal = ansMap[q.id];
            const objRight = isObjectiveCorrect(q, rawVal);
            return (
              <article key={q.id}>
                <header>
                  <b>{String(idx + 1).padStart(2, '0')}</b>
                  {KIND_LABEL[q.kind]}
                  <span data-result={String(objRight)}>
                    {objRight === null ? (
                      <>
                        <PencilLine size={15} />
                        主观题
                      </>
                    ) : objRight ? (
                      <>
                        <Check size={15} />
                        正确
                      </>
                    ) : (
                      <>
                        <X size={15} />
                        {rawVal === undefined ? '未作答' : '错误'}
                      </>
                    )}
                  </span>
                </header>
                <h3>{q.prompt}</h3>
                <QuestionDiagram prompt={q.prompt} />
                {q.kind === 'choice' && q.options && (
                  <ol>
                    {q.options.map((opt, oi) => {
                      const picked = rawVal === oi;
                      const isCorrect = (q.correctIndex ?? 0) === oi;
                      return (
                        <li key={oi} data-answer={isCorrect ? 'right' : picked ? 'wrong' : undefined}>
                          <i>{String.fromCharCode(65 + oi)}</i>
                          <span>{opt}</span>
                          {(picked || isCorrect) && <small>{picked ? '作答' : '答案'}</small>}
                        </li>
                      );
                    })}
                  </ol>
                )}
                {q.kind !== 'choice' && (
                  <div className="tg-written">
                    <section>
                      <b>学生作答</b>
                      <p>
                        {(typeof rawVal === 'string' && rawVal.trim()) ||
                          (q.kind === 'short' && !sub.answers && sub.shortAnswerText) ||
                          '未填写文字'}
                      </p>
                      {q.kind === 'short' && !!(sub.questionImages ? sub.questionImages[q.id] : sub.attachmentImages)?.length && (
                        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar mt-2">
                          {(sub.questionImages ? sub.questionImages[q.id] : sub.attachmentImages)?.map((src, imIdx) => (
                            <AfterBellExpandableImage
                              key={imIdx}
                              layoutId={['paper-img', sub.id, q.id, imIdx].join('-')}
                              src={src}
                              alt="手写作答照片"
                              thumbClassName="w-[104px] h-[78px] rounded-[12px] object-cover border border-[#efe9de]"
                            />
                          ))}
                        </div>
                      )}
                    </section>
                    {q.referenceAnswer && (
                      <section>
                        <b>{q.kind === 'blank' ? '参考答案' : '参考要点'}</b>
                        <p>{q.referenceAnswer}</p>
                      </section>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
      {sub.reviewStatus === 'needs_revision' ? (
        <footer className="tg-checkbar text-center" role="status">已退回，等待学生重新提交</footer>
      ) : (
        <footer className="tg-checkbar">
          <div>
            <label className="tg-stepper">
              <button type="button" aria-label="减一分" onClick={() => setScoreNum((v) => Math.max(0, v - 1))}>
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={scoreNum}
                aria-label="批阅分数"
                onChange={(e) => setScoreNum(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
              />
              <button
                type="button"
                aria-label="加一分"
                onClick={() => setScoreNum((v) => Math.min(100, v + 1))}
              >
                +
              </button>
            </label>
            <input
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="评语或订正说明（选填）"
            />
          </div>
          <div>
            <button
              type="button"
              onClick={() => {
                if (onConfirmReview('needs_revision', scoreNum, commentInput.trim() || '请按标注复核步骤后重交')) onClose();
                else window.alert('未能保存，请检查本机存储及答卷状态。');
              }}
            >
              退回订正
            </button>
            <button
              type="button"
              className="tg-primary"
              onClick={() => {
                if (onConfirmReview('teacher_confirmed', scoreNum, commentInput.trim() || undefined)) onClose();
                else window.alert('未能保存，请检查本机存储及答卷状态。');
              }}
            >
              <Check size={17} />
              确认批阅 · {scoreNum} 分
            </button>
          </div>
        </footer>
      )}
    </div>
  );
};

function LedgerSheet({
  title,
  close,
  children,
  detail = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  detail?: boolean;
}) {
  return (
    <div
      className="muse-sheet-backdrop tg-veil"
      onClick={close}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="muse-sheet-panel tg-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="muse-sheet-handle" />
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" autoFocus onClick={close}>
            <X size={18} />
          </button>
        </header>
        <section className={detail ? 'tg-file' : ''}>{children}</section>
      </div>
    </div>
  );
}

const SORT_OPTIONS: { key: 'no' | 'score_desc' | 'score_asc' | 'bonus'; label: string }[] = [
  { key: 'no', label: '按学号排序' },
  { key: 'score_desc', label: '总评由高到低' },
  { key: 'score_asc', label: '总评由低到高' },
  { key: 'bonus', label: '课堂加分优先' },
];

export const TeacherClassMembersAndGradesView: React.FC<{
  renderLedger?: (props: React.ComponentProps<typeof DesktopMembers>) => React.ReactNode;
  desktopTable?: boolean;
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
  renderLedger,
  desktopTable = false,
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

  const [band, setBand] = useState<number | null>(null);
  const intervals = [0, 60, 70, 80, 90, 101];
  const brackets = useMemo(
    () =>
      ['<60', '60–69', '70–79', '80–89', '90+'].map((label, i) => ({
        label,
        count: enriched.filter(
          ({ gb }) => gb.finalRegularScore >= intervals[i] && gb.finalRegularScore < intervals[i + 1]
        ).length,
      })),
    [enriched]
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
    return band === null
      ? list
      : list.filter(
          ({ gb }) => gb.finalRegularScore >= intervals[band] && gb.finalRegularScore < intervals[band + 1]
        );
  }, [enriched, query, sortBy, band]);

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
    const header = [
      '学号',
      '姓名',
      '班级',
      '出勤',
      '课堂分(20%)',
      '课堂加分',
      '作业分(35%)',
      '测试分(20%)',
      '考试分(25%)',
      '平时总评',
    ];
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
    showExportToast(`已导出 ${filtered.length} 人 CSV 表格`);
  };

  const handleExportPDF = () => {
    const w = window.open('', '_blank', 'width=840,height=920');
    if (!w) {
      setExportOpen(false);
      showExportToast('请允许弹出窗口后再试');
      return;
    }
    const filteredAverage = Math.round(filtered.reduce((sum, row) => sum + row.gb.finalRegularScore, 0) / Math.max(1, filtered.length));
    const rowsHtml = filtered
      .map(
        ({ student, gb }, i) =>
          `<tr><td>${i + 1}</td><td>${student.studentNo}</td><td>${student.name}</td><td>${gb.attendanceLabel}</td><td>${gb.classroomScore}</td><td>+${gb.classroomBonus}</td><td>${gb.homeworkScore}</td><td>${gb.testScore}</td><td>${gb.examScore}</td><td><b>${gb.finalRegularScore}</b></td></tr>`
      )
      .join('');
    w.document.write(
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${cls.name} 平时成绩单</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:28px;color:#181722}h1{font-size:20px;margin:0 0 6px}p{font-size:12px;color:#666;margin:0 0 18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #e5e5ea;padding:7px 8px;text-align:center}th{background:#f7f7fa}</style></head><body><h1>${courseTitle} · ${cls.name} 平时成绩单</h1><p>${semester} · 主讲：${teacherName} · 共 ${filtered.length} 人 · 均分 ${filteredAverage} 分</p><table><thead><tr><th>#</th><th>学号</th><th>姓名</th><th>出勤</th><th>课堂</th><th>加分</th><th>作业</th><th>测试</th><th>考试</th><th>总评</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`
    );
    w.document.close();
    w.focus();
    w.print();
    setExportOpen(false);
    showExportToast('已调起 PDF 打印导出');
  };

  const sortShortLabel =
    sortBy === 'no'
      ? '学号'
      : sortBy === 'score_desc'
        ? '高分优先'
        : sortBy === 'score_asc'
          ? '低分优先'
          : '加分优先';

  const maxCount = Math.max(1, ...brackets.map((r) => r.count));
  const gradesFocus = initialFocus === 'performance';
  if (desktopTable || renderLedger) {
    const table = <DesktopMembers
      filtered={filtered} total={students.length} brackets={brackets} share={share}
      query={query} search={setQuery} band={band} filter={setBand} sort={sortBy} order={setSortBy}
      csv={handleExportCSV} pdf={handleExportPDF} message={exportToast}
      ask={st => onAskAssistant('分析 ' + st.name + ' 的' + courseTitle + '四维成绩与薄弱点')}
      quiz={onOpenTargetedQuiz}
      remind={st => {
        onTriggerNudge(st.id, packages[0]?.title);
        showExportToast('已向 ' + st.name + ' 发送消息提醒');
      }}
    />;
    return renderLedger ? renderLedger(table.props) : table;
  }
  return (
    <div className="muse-subpage tf-page tg-page">
      {exportToast && (
        <div className="tg-toast" role="status">
          {exportToast}
        </div>
      )}
      <MuseSubpageHeader
        framed={framed}
        title={gradesFocus ? '班级平时分' : '班级成员'}
        onBack={onBack}
        right={
          <button className="tg-download" onClick={() => setExportOpen(true)}>
            <Download size={16} />
            导出
          </button>
        }
      />
      {allClasses && allClasses.length > 1 && onSwitchClass && (
        <nav className="tg-tabs tg-classes">
          {allClasses.map((c) => (
            <button
              key={c.id}
              aria-pressed={c.id === cls.id}
              onClick={() => {
                setBand(null);
                setQuery('');
                onSwitchClass(c.id);
              }}
            >
              {c.name}
              {c.id === cls.id && <motion.i transition={SPRING_SNAPPY} layoutId="members-class-line" />}
            </button>
          ))}
        </nav>
      )}
      <div className="tg-reading" key={cls.id}>
        <section className="tg-grade">
          <div>
            <small>
              {allClasses?.length && allClasses.length > 1 ? '全班' : cls.name} · {students.length} 人
            </small>
            <h1>
              {enriched.length ? classAvg : '—'}
              <span>均分</span>
            </h1>
            <button type="button" onClick={() => setRuleSheetOpen(true)}>
              评分构成
              <ChevronRight size={14} />
            </button>
          </div>
          <figure aria-label="按总评分数筛选">
            {brackets.map((r, i) => (
              <button
                key={r.label}
                aria-label={r.label + '分 · ' + r.count + ' 人'}
                aria-pressed={band === i}
                onClick={() => setBand((v) => (v === i ? null : i))}
                disabled={!r.count}
              >
                <b>{r.count}</b>
                <i style={{ height: 4 + (43 * r.count) / maxCount + 'px' }} />
                <span>{r.label}</span>
              </button>
            ))}
          </figure>
        </section>
        <div className="tg-sticky">
          <div className="tg-controls">
            <label>
              <Search size={17} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索姓名或学号" />
              {query && (
                <button type="button" aria-label="清空搜索" onClick={() => setQuery('')}>
                  <X size={16} />
                </button>
              )}
            </label>
            <button onClick={() => setSortSheetOpen(true)}>
              <SlidersHorizontal size={15} />
              {sortShortLabel}
            </button>
          </div>
          <div className="tg-columns">
            {band !== null ? (
              <button onClick={() => setBand(null)}>
                {brackets[band].label} 分 · {filtered.length} 人 <X size={13} />
              </button>
            ) : (
              <span>学生{query ? ' · ' + filtered.length + ' 人' : ''}</span>
            )}
            <span>出勤</span>
            <span>加分</span>
            <span>总评</span>
          </div>
        </div>
        {filtered.length === 0 && (
          <div className="tg-empty">
            <Search size={26} />
            没有匹配的学生
            {(query || band !== null) && (
              <button
                onClick={() => {
                  setQuery('');
                  setBand(null);
                }}
              >
                清除筛选
              </button>
            )}
          </div>
        )}
        <div className="tg-rows">
          {filtered.map(({ student, gb }) => (
            <button type="button" key={student.id} onClick={() => setDetailStudentId(student.id)}>
              <span>
                <i className="tg-face" data-tint={student.name.charCodeAt(0) % 4}>
                  {student.name.slice(-1)}
                </i>
                <span>
                  <b>{student.name}</b>
                  <small>{student.studentNo}</small>
                </span>
              </span>
              <span>{gb.attendanceLabel}</span>
              <span>{gb.classroomBonus > 0 ? <b>+{gb.classroomBonus}</b> : '—'}</span>
              <strong>{gb.finalRegularScore}</strong>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      </div>

      {sortSheetOpen && (
        <LedgerSheet title="排序方式" close={() => setSortSheetOpen(false)}>
          {SORT_OPTIONS.map((opt, idx) => (
            <button
              key={opt.key}
              className="tg-option"
              aria-pressed={sortBy === opt.key}
              onClick={() => {
                setSortBy(opt.key);
                setSortSheetOpen(false);
              }}
            >
              {
                [
                  <ListOrdered size={19} />,
                  <ArrowDownWideNarrow size={19} />,
                  <ArrowUpWideNarrow size={19} />,
                  <Award size={19} />,
                ][idx]
              }
              {opt.label}
              {sortBy === opt.key && <Check size={18} />}
            </button>
          ))}
        </LedgerSheet>
      )}

      {ruleSheetOpen && (
        <LedgerSheet title="平时总评构成" close={() => setRuleSheetOpen(false)}>
          <div className="tg-weights">
            <div>
              <b>
                100<small>%</small>
              </b>
            </div>
            <section>
              {share.map((d) => (
                <p key={d.key}>
                  <i />
                  {d.label}
                  <b>{d.weight}%</b>
                </p>
              ))}
            </section>
          </div>
          <p className="tg-bonus">
            <Award size={20} />
            抢答与精选快答每加 1 分，总评增加 0.8 分。四舍五入，最高 100 分。
          </p>
        </LedgerSheet>
      )}

      {exportOpen && (
        <LedgerSheet title="导出成绩单" close={() => setExportOpen(false)}>
          <p className="tg-export-sub">
            {cls.name} · {filtered.length} 人{band !== null ? ' · ' + brackets[band].label + ' 分' : ''}
          </p>
          <button className="tg-option" disabled={!filtered.length} onClick={handleExportCSV}>
            <i>
              <FileSpreadsheet size={22} />
            </i>
            <span>
              Excel 表格<small>CSV · 含各项成绩及课堂加分</small>
            </span>
            <ChevronRight size={17} />
          </button>
          <button className="tg-option" disabled={!filtered.length} onClick={handleExportPDF}>
            <i>
              <FileText size={22} />
            </i>
            <span>
              打印成绩单<small>PDF · 归档或签字留存</small>
            </span>
            <ChevronRight size={17} />
          </button>
        </LedgerSheet>
      )}

      {detailItem && (
        <LedgerSheet close={() => setDetailStudentId(null)} title="个人平时分" detail>
          <div className="tg-student">
            <i className="tg-face" data-tint={detailItem.student.name.charCodeAt(0) % 4}>
              {detailItem.student.name.slice(-1)}
            </i>
            <div>
              <h2>{detailItem.student.name}</h2>
              <small>
                {detailItem.student.studentNo} · 出勤 {detailItem.gb.attendanceLabel}
              </small>
            </div>
            <span>
              总评<b>{detailItem.gb.finalRegularScore}</b>
            </span>
          </div>
          <div className="tg-marks">
            {share.map((d) => {
              const val = detailItem.gb[d.key];
              return (
                <div key={d.key}>
                  <label>
                    {d.short} <small>{d.weight}%</small>
                  </label>
                  <span>
                    <i style={{ width: Math.min(100, val) + '%' }} />
                  </span>
                  <b>{val}</b>
                </div>
              );
            })}
            <p>
              <Award size={17} />
              课堂加分 <b>+{detailItem.gb.classroomBonus}</b>
            </p>
          </div>
          {detailItem.student.evidenceLogs.length > 0 && (
            <section className="tg-trail">
              <h3>近期表现</h3>
              {detailItem.student.evidenceLogs.slice(0, 4).map((ev) => (
                <div key={ev.id}>
                  <time>{ev.date}</time>
                  <strong>{ev.title}</strong>
                  <p>{ev.excerpt}</p>
                </div>
              ))}
            </section>
          )}
          <footer className="tg-actions">
            <button
              onClick={() => {
                onTriggerNudge(detailItem.student.id, packages[0]?.title);
                setDetailStudentId(null);
                showExportToast('已向 ' + detailItem.student.name + ' 发送消息提醒');
              }}
            >
              发送提醒
            </button>
            <button
              onClick={() => {
                setDetailStudentId(null);
                onAskAssistant('分析 ' + detailItem.student.name + ' 的' + courseTitle + '四维成绩与薄弱点');
              }}
            >
              <MessageCircleQuestion size={16} />
              问小铃
            </button>
            <button
              className="tg-primary"
              onClick={() => {
                setDetailStudentId(null);
                onOpenTargetedQuiz(detailItem.student);
              }}
            >
              定向巩固
            </button>
          </footer>
        </LedgerSheet>
      )}
    </div>
  );
};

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

  const [roundId, selectRound] = useState('');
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

  if (activeRecap) {
    const r = activeRecap;
    const rounds = r.polls || [];
    const round = rounds.find(p => p.id === roundId);
    const poll = round && round !== rounds[rounds.length - 1] ? summarizePoll(round) : r.pollSummary;
    const responses = poll?.studentResponses || [];
    const insights = r.aiRecap;
    const notable = r.interactionRecords;
    const doubts = r.doubtsSummary;
    const empty = (label: string) => (
      <div className="tg-empty">
        <NotebookPen size={28} />
        {label}
      </div>
    );
    return (
      <div className="muse-subpage tf-page tg-page">
        <MuseSubpageHeader framed={framed} title="复盘详情" onBack={() => setActiveRecapId(null)} />
        <div className="tg-reading tg-detail">
          <section className="tg-heading">
            <span>
              {r.className} · {r.lessonType || '新授课'}
            </span>
            <h1>{r.lessonTitle}</h1>
            <small>
              <Clock3 size={14} />
              {r.dateLabel} · {r.durationLabel}
            </small>
            <div className="tg-facts">
              <div>
                <b>
                  {r.presentCount}
                  <sub>/{r.totalCount}</sub>
                </b>
                到课
              </div>
              <div>
                <b>
                  {notable.length}
                  <sub> 次</sub>
                </b>
                互动
              </div>
              <div>
                <b>
                  {r.paceCount === 0 ? '暂无反馈' : <>{r.paceGoodPct}<sub>%</sub></>}
                </b>
                同频
              </div>
            </div>
          </section>
          <nav className="tg-tabs tg-overview">
            {(
              [
                ['ai', 'AI 复盘', null],
                ['poll', '快问', poll?.answeredCount || 0],
                ['interact', '互动', notable.length],
                ['doubts', '疑问', doubts.length],
              ] as const
            ).map(([key, label, n]) => (
              <button key={key} aria-pressed={detailTab === key} onClick={() => setDetailTab(key)}>
                {label}
                {n !== null && <small>{n}</small>}
                {key === detailTab && <motion.i layoutId="recap-tab-indicator" transition={SPRING_SNAPPY} />}
              </button>
            ))}
          </nav>
          <div className="tg-segment" key={detailTab}>
            {detailTab === 'ai' &&
              (insights ? (
                <div className="tg-insights">
                  {(
                    [
                      [ThumbsUp, '课堂亮点', insights.highlights],
                      [ScanSearch, '薄弱卡点', insights.painPoints],
                      [Lightbulb, '下节建议', insights.nextAdvice],
                    ] as const
                  ).map(([Icon, label, txt]) => (
                    <section key={label}>
                      <i>
                        <Icon size={18} />
                      </i>
                      <div>
                        <h3>{label}</h3>
                        <p>{txt}</p>
                      </div>
                    </section>
                  ))}
                  <div>
                    <time>更新于 {insights.generatedAt}</time>
                    <button onClick={() => onGenerateAIRecap(r.id)}>
                      <RefreshCw size={14} />
                      重新分析
                    </button>
                  </div>
                </div>
              ) : (
                <div className="tg-empty">
                  <NotebookText size={27} />
                  尚未生成 AI 复盘
                  <button onClick={() => onGenerateAIRecap(r.id)}>生成 AI 复盘</button>
                </div>
              ))}
            {detailTab === 'poll' &&
              (!poll ? (
                empty('本堂未发起随堂快问')
              ) : (
                <div className="tg-responses">
                  {r.polls && r.polls.length > 1 && (
                    <select aria-label="选择快问轮次" className="w-full py-2" value={round?.id || r.polls[r.polls.length-1].id} onChange={e=>selectRound(e.target.value)}>
                      {r.polls.map((p,i)=><option key={p.id} value={p.id}>第 {i+1} 轮　{p.sentAt}</option>)}
                    </select>
                  )}
                  <section>
                    <b>
                      随堂快问 <small>{poll.answeredCount} 份作答</small>
                    </b>
                    <h3>{poll.question}</h3>
                  </section>
                  {responses.length < poll.answeredCount && <small>已归档 {responses.length} 份原文</small>}
                  {responses.map((ans, i) => (
                    <article key={ans.studentId + '-' + i}>
                      <i className="tg-face" data-tint={ans.studentName.charCodeAt(0) % 4}>
                        {ans.studentName.slice(-1)}
                      </i>
                      <div>
                        <b>{ans.studentName}</b>
                        <p>{ans.answerLabel}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
            {detailTab === 'interact' &&
              (!notable.length ? (
                empty('本堂暂无互动加分记录')
              ) : (
                <div className="tg-interactions">
                  <h3>
                    <Award size={19} />
                    课堂加分<span>合计 +{notable.reduce((sum, n) => sum + n.bonusPoints, 0)} 分</span>
                  </h3>
                  {notable.map((item, i) => (
                    <article key={item.studentId + '-' + i}>
                      <i className="tg-face" data-tint={item.studentName.charCodeAt(0) % 4}>
                        {item.studentName.slice(-1)}
                      </i>
                      <div>
                        <b>{item.studentName}</b>
                        <small>
                          {item.modeLabel}
                          {item.tag ? ' · ' + item.tag : ''}
                        </small>
                      </div>
                      {item.bonusPoints > 0 && (
                        <strong>
                          +{item.bonusPoints} <small>分</small>
                        </strong>
                      )}
                    </article>
                  ))}
                </div>
              ))}
            {detailTab === 'doubts' &&
              (!doubts.length ? (
                empty('本堂暂无课堂疑问')
              ) : (
                <div className="tg-doubts">
                  {doubts.map((d) => (
                    <article key={d.id}>
                      <b>
                        {d.upvotes}
                        <small>同问</small>
                      </b>
                      <div>
                        <h3>{d.text}</h3>
                        <p>
                          {d.studentName}
                          <span data-pending={!d.resolved}>
                            {d.resolved ? <Check size={14} /> : <Clock3 size={13} />}
                            {d.resolved ? '课堂已讲' : '课后跟进'}
                          </span>
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
          </div>
        </div>
        <footer className="tg-recap-foot">
          <button className="tg-primary" onClick={() => onCreatePostLessonTask(r)}>
            <NotebookPen size={17} />
            基于本讲生成课后巩固
          </button>
        </footer>
      </div>
    );
  }
  const currentClassLabel = classOptions.find((c) => c.id === classFilter)?.name || '全部班级';
  const sorted = [...visibleRecaps].sort((a, b) => b.dateLabel.localeCompare(a.dateLabel));
  const pendingCount = sorted.reduce((n, r) => n + r.doubtsSummary.filter((d) => !d.resolved).length, 0);
  return (
    <div className="muse-subpage tf-page tg-page">
      <MuseSubpageHeader framed={framed} title="课堂复盘" onBack={onBack} />
      <div className="tg-reading">
        <div className="tg-archive">
          {classOptions.length > 0 && (
            <button onClick={() => setClassPickerOpen(true)}>
              <span>{currentClassLabel}</span>
              <ChevronDown size={16} />
            </button>
          )}
          <h1>教学手记</h1>
          <p>
            {sorted.length} 堂课 <span>·</span>{' '}
            {pendingCount
              ? pendingCount + ' 个疑问待跟进'
              : sorted.reduce((n, r) => n + r.interactionRecords.length, 0) + ' 次互动'}
          </p>
        </div>
        <nav className="tg-tabs tg-types">
          {LESSON_TYPES.map((tp) => (
            <button key={tp} aria-pressed={tp === typeFilter} onClick={() => setTypeFilter(tp)}>
              {tp}
              {tp === typeFilter && <motion.i transition={SPRING_SNAPPY} layoutId="class-type-line" />}
            </button>
          ))}
        </nav>
        {!sorted.length && (
          <div className="tg-empty">
            <NotebookPen size={28} />
            暂无匹配的课堂复盘
            {(classFilter !== 'all' || typeFilter !== '全部') && (
              <button
                onClick={() => {
                  setClassFilter('all');
                  setTypeFilter('全部');
                }}
              >
                查看全部
              </button>
            )}
          </div>
        )}
        <div className="tg-diary" key={classFilter + typeFilter}>
          {sorted.map((rec) => {
            const { dateLine, timeLine } = splitDateLabelForColumn(rec.dateLabel);
            const day = dateLine.split('-');
            const open = rec.doubtsSummary.filter((d) => !d.resolved).length;
            return (
              <button key={rec.id} onClick={() => setActiveRecapId(rec.id)}>
                <time aria-label={rec.dateLabel}>
                  {day.length === 3 ? (
                    <>
                      <small>{day.slice(0, 2).join('-')}</small>
                      <b>{day[2]}</b>
                    </>
                  ) : (
                    dateLine
                  )}
                  {timeLine}
                </time>
                <span>
                  <small>
                    {rec.className} · {rec.lessonType || '新授课'}
                  </small>
                  <strong>{rec.lessonTitle}</strong>
                  <span>
                    {rec.presentCount}/{rec.totalCount} 到课 <em />{' '}
                    {open > 0 ? <b>{open} 个待跟进</b> : rec.paceCount === 0 ? '暂无反馈' : rec.paceGoodPct + '% 同频'}
                  </span>
                </span>
                <ChevronRight size={16} />
              </button>
            );
          })}
        </div>
      </div>
      {classPickerOpen && (
        <LedgerSheet title="按班级筛选" close={() => setClassPickerOpen(false)}>
          {[{ id: 'all', name: '全部班级' }, ...classOptions].map((opt) => (
            <button
              key={opt.id}
              className="tg-option"
              aria-pressed={opt.id === classFilter}
              onClick={() => {
                setClassFilter(opt.id);
                setClassPickerOpen(false);
              }}
            >
              {opt.name}
              {opt.id === classFilter && <Check size={17} />}
            </button>
          ))}
        </LedgerSheet>
      )}
    </div>
  );
};
