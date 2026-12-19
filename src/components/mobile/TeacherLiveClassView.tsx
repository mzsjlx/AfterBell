import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ClassGroup,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  ResourceFile,
  RollCallEvalTag,
  StudentProfile,
} from '../../types';
import { BunnyIcon } from '../assistant/Bunny';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftCheckIcon,
  SoftCloseIcon,
  SoftFolderPlusIcon,
  SoftPlusIcon,
  SoftQuizPenIcon,
  SoftSearchIcon,
  SoftSendIcon,
} from './MuseIcons';
import {
  AfterBellEmptyState,
  AfterBellSegmentedTabs,
  AfterBellSoundBars,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from './AfterBellMotionUI';

const PRESET_POLLS: { question: string; options: string[] }[] = [
  {
    question: '刚才的「含受控源戴维南外加电源法」掌握得怎么样？',
    options: ['完全听懂了', '基本懂，想看一题演示', '外加激励方向还有点懵'],
  },
  {
    question: '换路瞬间电容电流是否一定保持连续不变？',
    options: ['一定连续不变', '可以发生跃变', '不确定'],
  },
];

const EVAL_TAGS: RollCallEvalTag[] = ['推导严谨', '思路清晰', '直觉敏锐', '积极互动', '需课后引导'];
const BONUS_OPTIONS: { pts: number; label: string }[] = [
  { pts: 1, label: '+1 参与' },
  { pts: 2, label: '+2 准确' },
  { pts: 3, label: '+3 惊艳' },
];

export const TeacherLiveClassView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  students: StudentProfile[];
  liveSession: LiveClassSession;
  lessonRecaps: LessonRecapRecord[];
  lessonResources?: ResourceFile[];
  liveActions: LiveClassActions;
  onBack: () => void;
  onFinishToPostLessonQuiz: () => void;
  onOpenRecapArchive: () => void;
  onOpenUploadLessonMaterial?: () => void;
  onQuizFromLessonMaterial?: (mat: ResourceFile) => void;
}> = ({
  framed,
  cls,
  students,
  liveSession,
  lessonRecaps,
  lessonResources = [],
  liveActions,
  onBack,
  onFinishToPostLessonQuiz,
  onOpenRecapArchive,
  onOpenUploadLessonMaterial,
  onQuizFromLessonMaterial,
}) => {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000))
  );
  const [tool, setTool] = useState<'checkin' | 'interact' | 'quick_ans' | 'recap'>('checkin');
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [lessonMatsOpen, setLessonMatsOpen] = useState(false);

  // 签到筛选：未签 / 已到
  const [checkinFilter, setCheckinFilter] = useState<'absent' | 'present'>('absent');
  const [studentQuery, setStudentQuery] = useState('');

  // 互动抽取状态
  const [rolling, setRolling] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);
  const [pickSearch, setPickSearch] = useState('');

  // 快答发题状态
  const [pollPresetIdx, setPollPresetIdx] = useState(0);
  const [composeOpen, setComposeOpen] = useState(false);
  const [customQuestion, setCustomQuestion] = useState('');

  // 复盘快照提示
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    const update = () =>
      setElapsedSec(Math.max(0, Math.floor((Date.now() - liveSession.startedAtMs) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [liveSession.startedAtMs]);

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  const presentSet = useMemo(() => new Set(liveSession.presentIds), [liveSession.presentIds]);
  const absentStudents = useMemo(
    () => students.filter((s) => !presentSet.has(s.id)),
    [students, presentSet]
  );
  const presentStudents = useMemo(
    () => students.filter((s) => presentSet.has(s.id)),
    [students, presentSet]
  );
  const lateReqStudents = useMemo(
    () => students.filter((s) => (liveSession.lateRequestIds || []).includes(s.id)),
    [students, liveSession.lateRequestIds]
  );
  const rushingStudents = useMemo(
    () => students.filter((s) => (liveSession.raisedHandIds || []).includes(s.id)),
    [students, liveSession.raisedHandIds]
  );

  const unresolvedDoubts = liveSession.doubts.filter((d) => !d.resolved).length;
  const goodPaceCount = Object.values(liveSession.paceVotes).filter((v) => v === 'good').length;
  const slowPaceCount = Object.values(liveSession.paceVotes).filter((v) => v === 'slow').length;
  const pacePct =
    goodPaceCount + slowPaceCount > 0
      ? Math.round((goodPaceCount / (goodPaceCount + slowPaceCount)) * 100)
      : 90;

  const triggerRandomPick = () => {
    if (rolling || students.length === 0) return;
    setRolling(true);
    let ticks = 0;
    let finalPicked = students[0];
    const iv = window.setInterval(() => {
      finalPicked = students[Math.floor(Math.random() * students.length)];
      setPreviewStudent(finalPicked);
      ticks += 1;
      if (ticks >= 11) {
        window.clearInterval(iv);
        setRolling(false);
        setPreviewStudent(null);
        liveActions.rollCallStudent(finalPicked.id, 'random');
      }
    }, 80);
  };

  const activePoll = liveSession.activePoll;
  // 构建学生提交的快答列表（仅展示「学生姓名」与「提交的答案」）
  const quickAnswerCards = useMemo(() => {
    if (!activePoll) return [];
    return Object.entries(activePoll.votes || {}).map(([sid, optId]) => {
      const st = students.find((s) => s.id === sid);
      const opt = activePoll.options.find((o) => o.id === optId);
      return {
        studentId: sid,
        studentName: st?.name || '本班同学',
        answerText: opt?.label || '',
      };
    });
  }, [activePoll, students]);

  const displayCalledStudent = rolling
    ? previewStudent
    : liveSession.currentRollCall
    ? students.find((s) => s.id === liveSession.currentRollCall?.studentId) || null
    : null;

  const activeRecord = liveSession.currentRollCall;
  const arrivalPct = students.length > 0 ? Math.round((presentStudents.length / students.length) * 100) : 0;

  const visibleRoster = useMemo(() => {
    const base = checkinFilter === 'absent' ? absentStudents : presentStudents;
    const q = studentQuery.trim();
    if (!q) return base;
    return base.filter((s) => s.name.includes(q) || s.studentNo.includes(q));
  }, [checkinFilter, absentStudents, presentStudents, studentQuery]);

  const filteredDirectStudents = useMemo(() => {
    const q = pickSearch.trim();
    if (!q) return students.slice(0, 14);
    return students.filter((s) => s.name.includes(q) || s.studentNo.includes(q));
  }, [students, pickSearch]);

  const classRecapCount = lessonRecaps.filter((r) => r.classId === cls.id).length;

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title={cls.name}
        subtitle={`授课中 · ${mm}:${ss}`}
        onBack={onBack}
        rightSlot={
          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setLessonMatsOpen(true)}
              className="h-8.5 px-3 rounded-full bg-[#f3f1f8] text-[12.5px] font-medium text-[#2c2838] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <SoftFolderPlusIcon size={15} />
              <span>课件{lessonResources.length > 0 ? ` ${lessonResources.length}` : ''}</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setEndConfirmOpen(true)}
              className="h-8.5 px-3.5 rounded-full bg-[#23202a] text-[13px] font-medium text-white cursor-pointer whitespace-nowrap"
            >
              下课
            </motion.button>
          </div>
        }
      />

      {/* 四栏课堂切换：签到 · 互动 · 快答 · 复盘 */}
      <div className="px-4 pt-1 pb-3 shrink-0">
        <AfterBellSegmentedTabs
          id="teacher-live-tools"
          value={tool}
          onChange={setTool}
          items={[
            { key: 'checkin', label: '签到', dot: lateReqStudents.length > 0 },
            { key: 'interact', label: '互动', dot: rushingStudents.length > 0 },
            { key: 'quick_ans', label: '快答', dot: !!activePoll?.active },
            { key: 'recap', label: '复盘', dot: unresolvedDoubts > 0 },
          ]}
        />
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-6 no-scrollbar">
        {/* ==================== 1. 签到（纯净大口令台 + 35人未签/已到名册，彻底摒弃丑圆盘） ==================== */}
        {tool === 'checkin' && (
          <motion.div
            key="checkin"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            <section
              className="relative overflow-hidden rounded-[26px] p-5 text-white"
              style={{
                background: 'linear-gradient(138deg, #241f36 0%, #3e3269 56%, #6e56ab 100%)',
                boxShadow: '0 18px 34px -22px rgba(48, 34, 98, 0.52)',
              }}
            >
              <div className="flex items-center justify-between text-[12.5px] text-white/76">
                <span className="inline-flex items-center gap-1.5">
                  <AfterBellSoundBars color="#ffdfc7" active={liveSession.checkinOpen} size="sm" />
                  <span>{liveSession.checkinOpen ? '课堂口令签到进行中' : '口令签到已收口'}</span>
                </span>
                <span>{cls.room}</span>
              </div>

              {/* 4 位纯净大字口令 */}
              <div className="mt-4 grid grid-cols-4 gap-2.5">
                {liveSession.checkinCode.split('').map((digit, i) => (
                  <motion.div
                    key={`${liveSession.checkinCode}-${i}`}
                    initial={{ y: -6, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ ...SPRING_SNAPPY, delay: i * 0.04 }}
                    className="h-15 rounded-[18px] bg-white/14 backdrop-blur-md border border-white/24 text-[28px] font-semibold tracking-tight text-white grid place-items-center tabular-nums"
                  >
                    {digit}
                  </motion.div>
                ))}
              </div>

              {/* 实到进度条 */}
              <div className="mt-4 pt-3.5 border-t border-white/14 space-y-2">
                <div className="flex items-baseline justify-between">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[24px] font-semibold leading-none tabular-nums">
                      {presentStudents.length}
                    </span>
                    <span className="text-[13.5px] text-white/72">/ {students.length} 人已到</span>
                  </div>
                  <span className="text-[12.5px] text-[#ffdfc7] font-medium">
                    {absentStudents.length > 0 ? `未签 ${absentStudents.length} 人` : '全员满勤'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/16 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-white"
                    animate={{ width: `${arrivalPct}%` }}
                    transition={SPRING_GENTLE}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={liveActions.refreshCheckinCode}
                  className="h-9.5 px-4 rounded-full bg-white/16 hover:bg-white/22 text-white text-[13px] font-medium cursor-pointer transition-colors"
                >
                  刷新口令
                </button>
                <button
                  type="button"
                  onClick={liveActions.toggleCheckinOpen}
                  className="flex-1 h-9.5 rounded-full bg-white text-[#221d30] text-[13.5px] font-semibold cursor-pointer"
                >
                  {liveSession.checkinOpen ? '结束签到' : '重新开启签到'}
                </button>
              </div>
            </section>

            {/* 学生补签申请实时提示 */}
            {lateReqStudents.length > 0 && (
              <div className="rounded-[20px] bg-[#fbf0e7] border border-[#f2dac7] p-3.5 space-y-2">
                <div className="text-[12.5px] font-semibold text-[#9d5228]">
                  收到学生补签申请（{lateReqStudents.length}）
                </div>
                <div className="flex flex-wrap gap-2">
                  {lateReqStudents.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => liveActions.toggleStudentPresent(st.id)}
                      className="h-8 px-3 rounded-full bg-white text-[13px] font-medium text-[#9d5228] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <span>{st.name}</span>
                      <span className="text-[12px] font-semibold text-[#6855b5]">同意补签</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 未签 / 已到 分栏名册（适配 35+ 人大班） */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckinFilter('absent')}
                    className={`h-8 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                      checkinFilter === 'absent'
                        ? 'bg-[#23202a] text-white'
                        : 'bg-[#f3f2f6] text-[#6d687a]'
                    }`}
                  >
                    未签 {absentStudents.length}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckinFilter('present')}
                    className={`h-8 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                      checkinFilter === 'present'
                        ? 'bg-[#23202a] text-white'
                        : 'bg-[#f3f2f6] text-[#6d687a]'
                    }`}
                  >
                    已到 {presentStudents.length}
                  </button>
                </div>

                <div className="h-8 px-3 rounded-full bg-white border border-[#ece9f2] flex items-center gap-1.5 w-[132px]">
                  <SoftSearchIcon size={13} className="text-[#9690a3] shrink-0" />
                  <input
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="搜姓名/学号"
                    className="w-full bg-transparent text-[12px] outline-none"
                  />
                </div>
              </div>

              <div className="divide-y divide-[#efedf3] border-t border-b border-[#efedf3]">
                {visibleRoster.length === 0 ? (
                  <div className="py-8 text-center text-[13.5px] text-[#8d8898]">
                    {checkinFilter === 'absent' ? '全班同学均已完成签到' : '暂无匹配学生'}
                  </div>
                ) : (
                  visibleRoster.map((st) => {
                    const signed = presentSet.has(st.id);
                    const askingLate = (liveSession.lateRequestIds || []).includes(st.id);
                    return (
                      <div key={st.id} className="py-3 px-1 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[15px] font-medium text-[#1d1b24]">{st.name}</div>
                          <div className="text-[12px] text-[#8f8a9b] tabular-nums">{st.studentNo}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => liveActions.toggleStudentPresent(st.id)}
                          className={`h-8 px-3.5 rounded-full text-[12.5px] font-medium cursor-pointer transition-colors ${
                            signed
                              ? 'bg-[#f2eefc] text-[#6855b5]'
                              : askingLate
                              ? 'bg-[#fbf0e7] text-[#a85525] font-semibold'
                              : 'bg-[#f3f2f6] text-[#3a3546] hover:bg-[#eae7f2]'
                          }`}
                        >
                          {signed ? '已到 · 撤销' : askingLate ? '同意补签' : '记为已到'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </motion.div>
        )}

        {/* ==================== 2. 互动（学生抢答同意入口 + 随机/指定抽取 + 多维平时分加分记录） ==================== */}
        {tool === 'interact' && (
          <motion.div
            key="interact"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* 学生端点击「抢答」后，讲台第一时间置顶弹出「同意回答」入口 */}
            {rushingStudents.length > 0 && (
              <section className="rounded-[22px] bg-[#efeaf9] border border-[#d7ccf4] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#543fa8]">
                    <AfterBellSoundBars color="#6855b5" active size="sm" />
                    <span>收到课堂抢答申请（{rushingStudents.length} 人）</span>
                  </div>
                  <span className="text-[11.5px] text-[#7866c2]">按抢答先后排序</span>
                </div>
                <div className="space-y-2">
                  {rushingStudents.map((st, idx) => (
                    <div
                      key={st.id}
                      className="rounded-[16px] bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-[#f2eefc] text-[#6855b5] text-[12px] font-semibold grid place-items-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="text-[14.5px] font-semibold text-[#1d1b24]">{st.name}</span>
                          <span className="text-[12px] text-[#8d8898] ml-2 tabular-nums">{st.studentNo}</span>
                        </div>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => liveActions.approveStudentRush(st.id)}
                        className="h-8 px-3.5 rounded-full bg-[#6855b5] text-white text-[12.5px] font-semibold cursor-pointer shrink-0"
                      >
                        同意回答
                      </motion.button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 当前互动主舞台 */}
            <section
              className="relative overflow-hidden rounded-[26px] p-5 text-center text-white"
              style={{
                background: 'linear-gradient(140deg, #252038 0%, #463875 56%, #7c61b4 100%)',
                boxShadow: '0 20px 36px -22px rgba(52, 38, 102, 0.52)',
              }}
            >
              <div className="text-[12.5px] text-white/75">
                {rolling
                  ? '正在从全班 35 人名册随机抽取…'
                  : activeRecord?.mode === 'rush'
                  ? '已同意抢答发言'
                  : displayCalledStudent
                  ? '本轮互动同学'
                  : '随机抽问或同意学生抢答'}
              </div>

              <div className="mt-3 h-[64px] flex items-center justify-center">
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={displayCalledStudent ? displayCalledStudent.id : 'idle'}
                    initial={{ y: 16, opacity: 0, scale: 0.92 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{ y: -16, opacity: 0, scale: 0.92 }}
                    transition={SPRING_SNAPPY}
                    className="flex flex-col items-center"
                  >
                    <span className="text-[30px] font-semibold tracking-tight leading-none">
                      {displayCalledStudent ? displayCalledStudent.name : '准备互动'}
                    </span>
                    {displayCalledStudent && !rolling && (
                      <span className="mt-2 text-[12.5px] text-white/80">
                        {activeRecord?.mode === 'rush'
                          ? '学生端已收到「同意回答」通知'
                          : activeRecord?.acknowledged
                          ? '学生已在手机端确认回应'
                          : '已推送互动提醒至学生手机'}
                      </span>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={rolling}
                onClick={triggerRandomPick}
                className="mt-4 w-full h-11 rounded-full bg-white text-[#231f2e] text-[14.5px] font-semibold cursor-pointer shadow-xs"
              >
                {rolling ? '抽取中…' : displayCalledStudent ? '随机再抽一位' : '随机抽取同学'}
              </motion.button>
            </section>

            {/* 平时分加分与多维课堂表现记录面板（实时计入平时成绩档案！） */}
            {activeRecord && !rolling && (
              <section className="rounded-[24px] bg-white border border-[#eae6f2] p-4.5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[14.5px] font-semibold text-[#1d1b24]">
                    课堂加分与表现 · {activeRecord.studentName}
                  </span>
                  {(activeRecord.bonusPoints ?? 0) > 0 && (
                    <span className="h-6 px-2.5 rounded-full bg-[#efeafc] text-[#5e47c2] text-[12px] font-semibold inline-flex items-center">
                      已加 +{activeRecord.bonusPoints} 平时分
                    </span>
                  )}
                </div>

                {/* 平时分加分按钮组 */}
                <div className="grid grid-cols-3 gap-2">
                  {BONUS_OPTIONS.map((b) => {
                    const active = activeRecord.bonusPoints === b.pts;
                    return (
                      <motion.button
                        key={b.pts}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() =>
                          liveActions.evaluateRollCall(activeRecord.id, {
                            bonusPoints: active ? 0 : b.pts,
                          })
                        }
                        className={`h-10 rounded-[14px] text-[13.5px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#6855b5] text-white shadow-[0_6px_14px_-6px_rgba(104,85,181,0.55)]'
                            : 'bg-[#f4f2f8] text-[#3c364c] hover:bg-[#ebe7f5]'
                        }`}
                      >
                        {b.label}
                      </motion.button>
                    );
                  })}
                </div>

                {/* 多维度评价标签 */}
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {EVAL_TAGS.map((tg) => {
                    const active = activeRecord.tag === tg;
                    return (
                      <button
                        key={tg}
                        type="button"
                        onClick={() =>
                          liveActions.evaluateRollCall(activeRecord.id, {
                            tag: tg,
                          })
                        }
                        className={`h-8.5 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#23202a] text-white'
                            : 'bg-[#f4f3f7] text-[#565163] hover:bg-[#eae8f0]'
                        }`}
                      >
                        {tg}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 指定同学互动（支持搜全班 35 人） */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[12.5px] text-[#8d8898]">直接指定互动</span>
                <div className="h-7 px-2.5 rounded-full bg-white border border-[#ece9f2] flex items-center gap-1.5 w-[136px]">
                  <SoftSearchIcon size={12.5} className="text-[#9690a3]" />
                  <input
                    value={pickSearch}
                    onChange={(e) => setPickSearch(e.target.value)}
                    placeholder="搜全班同学"
                    className="w-full bg-transparent text-[12px] outline-none"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {filteredDirectStudents.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => liveActions.rollCallStudent(st.id, 'direct')}
                    className={`h-8.5 px-3.5 rounded-full text-[13px] shrink-0 cursor-pointer border transition-colors ${
                      activeRecord?.studentId === st.id
                        ? 'bg-[#23202a] text-white border-[#23202a]'
                        : 'bg-white text-[#3f3a4a] border-[#ece9f2]'
                    }`}
                  >
                    {st.name}
                  </button>
                ))}
              </div>
            </section>

            {/* 本堂互动与加分流水 */}
            {liveSession.rollHistory.length > 0 && (
              <section className="pt-2 border-t border-[#eceae8] space-y-2">
                <div className="text-[13px] font-semibold text-[#1d1b24]">
                  本堂互动加分记录（{liveSession.rollHistory.length}）
                </div>
                <div className="divide-y divide-[#f1eff5]">
                  {liveSession.rollHistory.map((rec) => (
                    <div key={rec.id} className="py-2.5 flex items-center justify-between text-[13.5px]">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#1d1b24]">{rec.studentName}</span>
                        <span className="text-[11.5px] text-[#8d8898]">
                          {rec.mode === 'rush' ? '抢答' : rec.mode === 'random' ? '随机' : '指定'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {rec.tag && <span className="text-[12.5px] text-[#5c566b]">{rec.tag}</span>}
                        {(rec.bonusPoints ?? 0) > 0 && (
                          <span className="h-5.5 px-2 rounded-full bg-[#efeafc] text-[#5e47c2] text-[11.5px] font-semibold inline-flex items-center">
                            +{rec.bonusPoints} 分
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </motion.div>
        )}

        {/* ==================== 3. 快答（发题台 + 下方纯洁学生回答卡片：只含「学生姓名」与「提交的答案」） ==================== */}
        {tool === 'quick_ans' && (
          <motion.div
            key="quick_ans"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {(!activePoll || composeOpen) &&
              (() => {
                const preset = PRESET_POLLS[pollPresetIdx];
                return (
                  <div className="rounded-[24px] bg-white border border-[#eae6f2] p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-semibold text-[#1d1b24]">发起随堂快答</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPollPresetIdx((i) => (i + 1) % PRESET_POLLS.length);
                          setCustomQuestion('');
                        }}
                        className="text-[13px] font-medium text-[#6855b5] cursor-pointer"
                      >
                        换一道推荐题
                      </button>
                    </div>

                    <textarea
                      rows={2}
                      value={customQuestion}
                      onChange={(e) => setCustomQuestion(e.target.value)}
                      placeholder={preset.question}
                      className="w-full rounded-[16px] bg-[#f5f4f8] px-3.5 py-3 text-[14.5px] text-[#1d1b24] placeholder:text-[#575264] leading-[1.55] resize-none outline-none focus:bg-white focus:ring-1 focus:ring-[#cbbef0]"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {preset.options.map((opt) => (
                        <span
                          key={opt}
                          className="px-3 py-1 rounded-full bg-[#f5f3fa] text-[12.5px] text-[#595367]"
                        >
                          {opt}
                        </span>
                      ))}
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        liveActions.pushPoll(customQuestion.trim() || preset.question, preset.options);
                        setCustomQuestion('');
                        setComposeOpen(false);
                      }}
                      className="muse-pill-dark w-full h-11.5 text-[15px] font-medium inline-flex items-center justify-center gap-2"
                    >
                      <SoftSendIcon size={16} />
                      <span>推送到学生手机</span>
                    </motion.button>
                  </div>
                );
              })()}

            {activePoll && (
              <div className="space-y-3.5">
                {/* 当前快答题目头 */}
                <div className="rounded-[24px] bg-white border border-[#eae6f2] p-4.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#6855b5]">
                      <AfterBellSoundBars color="#6855b5" active={activePoll.active} size="sm" />
                      <span>
                        {activePoll.active ? '收集中' : '已收卷'} · 已答 {quickAnswerCards.length}/{students.length}
                      </span>
                    </span>
                    <div className="flex items-center gap-3 text-[12.5px]">
                      {activePoll.active && (
                        <button
                          type="button"
                          onClick={liveActions.closePoll}
                          className="text-[#7b7688] hover:text-[#1d1b24] cursor-pointer"
                        >
                          收卷
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setComposeOpen((v) => !v)}
                        className="font-medium text-[#6855b5] cursor-pointer"
                      >
                        {composeOpen ? '收起' : '发新快答'}
                      </button>
                    </div>
                  </div>
                  <p className="text-[16px] font-semibold text-[#1d1b24] leading-[1.5]">
                    {activePoll.question}
                  </p>
                </div>

                {/* 下方学生作答卡片列表：严格只包含「学生姓名」和「提交的答案」两项！ */}
                <div className="space-y-2">
                  {quickAnswerCards.map((item) => (
                    <motion.div
                      key={item.studentId}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={SPRING_SNAPPY}
                      className="rounded-[18px] bg-white border border-[#ece8f4] px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-[15px] font-semibold text-[#1d1b24] shrink-0">
                        {item.studentName}
                      </span>
                      <span className="text-[14px] text-[#4c465d] text-right truncate">
                        {item.answerText}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ==================== 4. 复盘（整堂学情总览 + 小铃 AI 课堂复盘 + 永久归档与历史回看） ==================== */}
        {tool === 'recap' && (
          <motion.div
            key="recap"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {/* 本堂三项核心复盘指标（细线分割，零大框套小框） */}
            <section className="py-3 border-b border-[#eceae8] grid grid-cols-3 text-center divide-x divide-[#eceae8]">
              <div>
                <div className="text-[20px] font-semibold text-[#1d1b24] tabular-nums">
                  {presentStudents.length}/{students.length}
                </div>
                <div className="text-[12px] text-[#8a8596] mt-0.5">出勤人数</div>
              </div>
              <div>
                <div className="text-[20px] font-semibold text-[#6855b5] tabular-nums">
                  {liveSession.rollHistory.length}
                </div>
                <div className="text-[12px] text-[#8a8596] mt-0.5">互动加分人次</div>
              </div>
              <div>
                <div className="text-[20px] font-semibold text-[#1d1b24] tabular-nums">{pacePct}%</div>
                <div className="text-[12px] text-[#8a8596] mt-0.5">课堂同频度</div>
              </div>
            </section>

            {/* 小铃 AI 课堂复盘模块 */}
            <section className="rounded-[24px] bg-gradient-to-br from-[#f6f3fd] via-white to-[#fbf6f1] border border-[#e5def4] p-4.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-7.5 h-7.5 rounded-full bg-[#efeaf9] text-[#6855b5] grid place-items-center">
                    <BunnyIcon size={17} strokeWidth={2} />
                  </span>
                  <span className="text-[15px] font-semibold text-[#1d1b24]">小铃 AI 课堂复盘</span>
                </div>
                <button
                  type="button"
                  onClick={() => liveActions.generateAIRecap()}
                  className="h-8 px-3 rounded-full bg-[#23202a] text-white text-[12px] font-medium cursor-pointer"
                >
                  {liveSession.aiRecapDraft ? '刷新 AI 复盘' : '一键 AI 复盘'}
                </button>
              </div>

              {liveSession.aiRecapDraft ? (
                <div className="space-y-2.5 text-[13.5px] leading-[1.6] pt-1">
                  <div>
                    <span className="font-semibold text-[#1d1b24]">课堂达成：</span>
                    <span className="text-[#4d485a]">{liveSession.aiRecapDraft.highlights}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#9d5228]">集中卡点：</span>
                    <span className="text-[#4d485a]">{liveSession.aiRecapDraft.painPoints}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#6855b5]">跟进建议：</span>
                    <span className="text-[#4d485a]">{liveSession.aiRecapDraft.nextAdvice}</span>
                  </div>
                </div>
              ) : (
                <p className="text-[13px] text-[#7c7689] leading-[1.58]">
                  轻点右上角「一键 AI 复盘」，小铃将综合本堂出勤、互动加分、快答提交与学生提问自动生成复盘诊断。
                </p>
              )}

              <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#ece7f6]">
                <button
                  type="button"
                  onClick={() => {
                    liveActions.saveRecapSnapshot();
                    setSavedToast(true);
                    window.setTimeout(() => setSavedToast(false), 1800);
                  }}
                  className="text-[12.5px] font-semibold text-[#6855b5] inline-flex items-center gap-1 cursor-pointer"
                >
                  {savedToast && <SoftCheckIcon size={13} />}
                  <span>{savedToast ? '已保存至课堂复盘档案' : '保存本节复盘卡片'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRecapArchive}
                  className="text-[12.5px] text-[#5e596d] hover:text-[#1d1b24] cursor-pointer"
                >
                  查看历史复盘（{classRecapCount}）→
                </button>
              </div>
            </section>

            {/* 本节课已上传/共享资料（直通学生端课堂与课程资料） */}
            <section className="py-3 border-b border-[#eceae8] space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[14.5px] font-semibold text-[#1d1b24]">
                  本节课课程资料（{lessonResources.length}）
                </span>
                {onOpenUploadLessonMaterial && (
                  <button
                    type="button"
                    onClick={onOpenUploadLessonMaterial}
                    className="h-7.5 px-3 rounded-full bg-[#efeaf9] text-[#6855b5] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <SoftPlusIcon size={13} />
                    <span>上传本节资料</span>
                  </button>
                )}
              </div>

              {lessonResources.length === 0 ? (
                <p className="px-1 text-[13px] text-[#8a8596]">
                  暂未上传本节课资料，点击右上角上传后将实时同步至本班学生端。
                </p>
              ) : (
                <div className="divide-y divide-[#f1eff5]">
                  {lessonResources.map((mat) => (
                    <div key={mat.id} className="py-2 px-1 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MuseFileTypeIcon fileType={mat.fileType} size={28} />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#1d1b24] truncate">{mat.name}</div>
                          <div className="text-[11.5px] text-[#8d8898] tabular-nums">
                            {getDisplayExt(mat.fileType)} · {mat.sizeLabel} · 学生端可见
                          </div>
                        </div>
                      </div>
                      {onQuizFromLessonMaterial && (
                        <button
                          type="button"
                          onClick={() => onQuizFromLessonMaterial(mat)}
                          className="h-7.5 px-2.5 rounded-full bg-[#f3f2f6] text-[12px] font-medium text-[#342f42] shrink-0 cursor-pointer"
                        >
                          出题
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 本堂学生疑问汇总 */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[14.5px] font-semibold text-[#1d1b24]">
                  本堂学生疑问（{liveSession.doubts.length}）
                </span>
                <span className="text-[12px] text-[#8a8596]">
                  未讲 {unresolvedDoubts} 条
                </span>
              </div>

              {liveSession.doubts.length === 0 ? (
                <AfterBellEmptyState title="本堂暂无待解疑问" pose="smile" />
              ) : (
                <div className="divide-y divide-[#eceae8] border-t border-b border-[#eceae8]">
                  {liveSession.doubts.map((d) => (
                    <article key={d.id} className="py-3.5 space-y-2">
                      <p
                        className={`text-[14.5px] font-medium leading-[1.58] ${
                          d.resolved ? 'text-[#8d8898]' : 'text-[#1d1b24]'
                        }`}
                      >
                        {d.text}
                      </p>
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="text-[#8a8596]">
                          {d.studentName} · {d.upvoterIds.length} 人同问 · {d.time}
                        </span>
                        <button
                          type="button"
                          onClick={() => liveActions.resolveDoubt(d.id)}
                          className={`h-7.5 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                            d.resolved
                              ? 'bg-[#efeaf9] text-[#6855b5]'
                              : 'bg-[#23202a] text-white'
                          }`}
                        >
                          {d.resolved ? '已解答' : '标为已讲'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </motion.div>
        )}
      </div>

      {/* 本堂课程资料管理与上传抽屉 */}
      {lessonMatsOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setLessonMatsOpen(false)}>
          <div className="muse-sheet-panel space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#eceae8]">
              <div className="min-w-0">
                <div className="text-[16.5px] font-semibold text-[#1d1b24]">本节课课程资料</div>
                <div className="text-[12.5px] text-[#8a8596] mt-0.5 truncate">
                  {cls.name} · {liveSession.lessonTitle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLessonMatsOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
              >
                <SoftCloseIcon size={18} />
              </button>
            </div>

            {lessonResources.length === 0 ? (
              <div className="py-4">
                <AfterBellEmptyState
                  title="本节课暂未上传资料"
                  subtitle="上传课件或讲义后，本班学生在课堂与课程资料中立即可见"
                  pose="calm"
                />
              </div>
            ) : (
              <div className="divide-y divide-[#f1eff5] max-h-[260px] overflow-y-auto no-scrollbar">
                {lessonResources.map((mat) => (
                  <div key={mat.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MuseFileTypeIcon fileType={mat.fileType} size={32} />
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium text-[#1d1b24] truncate">{mat.name}</div>
                        <div className="text-[12px] text-[#8d8898] tabular-nums">
                          {getDisplayExt(mat.fileType)} · {mat.sizeLabel} · 已共享给{cls.name}
                        </div>
                      </div>
                    </div>
                    {onQuizFromLessonMaterial && (
                      <button
                        type="button"
                        onClick={() => {
                          setLessonMatsOpen(false);
                          onQuizFromLessonMaterial(mat);
                        }}
                        className="h-8 px-3 rounded-full bg-[#f2eefc] text-[#6855b5] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <SoftQuizPenIcon size={13} />
                        <span>出题</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {onOpenUploadLessonMaterial && (
              <button
                type="button"
                onClick={() => {
                  setLessonMatsOpen(false);
                  onOpenUploadLessonMaterial();
                }}
                className="muse-pill-dark w-full h-11.5 text-[14.5px] font-medium inline-flex items-center justify-center gap-1.5"
              >
                <SoftPlusIcon size={16} />
                <span>上传本节课资料（同步至学生端）</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 下课自动归档复盘 + 顺手生成「课后巩固」确认框 */}
      <AnimatePresence>
        {endConfirmOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="muse-dialog-backdrop"
            onClick={() => setEndConfirmOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={SPRING_SNAPPY}
              className="muse-dialog-card"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[18px] font-semibold text-[#1d1b24]">结束本堂课并归档复盘</h3>
              <p className="mt-2 text-[14px] text-[#5e5a66] leading-[1.6]">
                实到 {presentStudents.length}/{students.length} 人，互动加分 {liveSession.rollHistory.length}{' '}
                人次。下课后本堂复盘卡片将自动存入「课堂复盘」供随时查阅。
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    liveActions.endClass();
                    setEndConfirmOpen(false);
                    onFinishToPostLessonQuiz();
                  }}
                  className="muse-pill-dark w-full h-11 text-[14.5px] font-medium"
                >
                  下课并出本讲「课后巩固」题
                </button>
                <button
                  type="button"
                  onClick={() => {
                    liveActions.endClass();
                    setEndConfirmOpen(false);
                    onOpenRecapArchive();
                  }}
                  className="muse-soft-btn w-full h-10.5 text-[14px]"
                >
                  直接下课，查看复盘档案
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
