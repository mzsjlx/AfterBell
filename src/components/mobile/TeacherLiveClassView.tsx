import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronRight,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shuffle,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  ClassGroup,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  ResourceFile,
  RollCallEvalTag,
  StudentProfile,
} from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { SPRING_SNAPPY } from './AfterBellMotionUI';

const QUICK_QUESTION_TEMPLATES: { label: string; question: string }[] = [
  {
    label: '戴维南外加电源法',
    question: '含受控源单口网络求等效电阻 R_eq 时，为什么要保留受控源并外加测试电源？',
  },
  {
    label: '换路电容电流跃变',
    question: '换路瞬间电容电压不能突变，但为什么电容电流可以发生跃变？请简述依据。',
  },
  {
    label: '串联谐振过压',
    question: '串联谐振时电感和电容两端电压为何会远大于电源电压？工程上如何防范？',
  },
];

const EVAL_TAGS: RollCallEvalTag[] = ['推导严谨', '思路清晰', '直觉敏锐', '积极互动', '需课后引导'];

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
  const [tool, setTool] = useState<'checkin' | 'interact' | 'quick_ask' | 'recap'>('checkin');
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [lessonMatsOpen, setLessonMatsOpen] = useState(false);

  // 签到状态
  const [checkinFilter, setCheckinFilter] = useState<'absent' | 'present'>('absent');
  const [studentQuery, setStudentQuery] = useState('');

  // 互动状态
  const [rolling, setRolling] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);
  const [pickSearch, setPickSearch] = useState('');
  const [rosterExpanded, setRosterExpanded] = useState(false);

  // 快问（自由文本）状态
  const [questionDraft, setQuestionDraft] = useState(QUICK_QUESTION_TEMPLATES[0].question);
  const [composingNew, setComposingNew] = useState(false);
  const [answerSearch, setAnswerSearch] = useState('');

  // 复盘子分段（一屏只聚焦一个维度）
  const [recapTab, setRecapTab] = useState<'ai' | 'doubts' | 'materials'>('ai');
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
  const lateRequestStudents = useMemo(
    () => (liveSession.lateRequestIds || [])
      .map((id) => students.find((s) => s.id === id))
      .filter((s): s is StudentProfile => Boolean(s)),
    [liveSession.lateRequestIds, students]
  );
  const rushStudents = useMemo(
    () => (liveSession.raisedHandIds || [])
      .map((id) => students.find((s) => s.id === id))
      .filter((s): s is StudentProfile => Boolean(s)),
    [liveSession.raisedHandIds, students]
  );

  const presentCount = liveSession.presentIds.length;
  const totalCount = Math.max(1, students.length);
  const absentCount = Math.max(0, students.length - presentCount);
  const checkinPct = Math.round((presentCount / totalCount) * 100);

  const filteredCheckinStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      const isPresent = presentSet.has(st.id);
      if (checkinFilter === 'absent' && isPresent) return false;
      if (checkinFilter === 'present' && !isPresent) return false;
      if (q && !`${st.name} ${st.studentNo}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, presentSet, checkinFilter, studentQuery]);

  const filteredPickStudents = useMemo(() => {
    const q = pickSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => `${s.name} ${s.studentNo}`.toLowerCase().includes(q));
  }, [students, pickSearch]);

  const activePoll = liveSession.activePoll;

  const quickResponses = useMemo(() => {
    if (!activePoll) return [];
    if (activePoll.responses && activePoll.responses.length > 0) {
      return activePoll.responses;
    }
    return Object.entries(activePoll.votes || {}).map(([sid, val]) => {
      const st = students.find((s) => s.id === sid);
      const opt = activePoll.options.find((o) => o.id === val);
      return {
        studentId: sid,
        studentName: st?.name || '同学',
        text: opt ? opt.label : val,
        time: activePoll.sentAt,
        bonusAwarded: 0,
      };
    });
  }, [activePoll, students]);

  const filteredQuickResponses = useMemo(() => {
    const q = answerSearch.trim().toLowerCase();
    if (!q) return quickResponses;
    return quickResponses.filter(
      (r) => r.studentName.toLowerCase().includes(q) || r.text.toLowerCase().includes(q)
    );
  }, [quickResponses, answerSearch]);

  const paceStats = useMemo(() => {
    const vals = Object.values(liveSession.paceVotes || {});
    const good = vals.filter((v) => v === 'good').length;
    const slow = vals.filter((v) => v === 'slow').length;
    const total = good + slow;
    return { pct: total > 0 ? Math.round((good / total) * 100) : 88 };
  }, [liveSession.paceVotes]);

  const unresolvedDoubts = useMemo(
    () => liveSession.doubts.filter((d) => !d.resolved).length,
    [liveSession.doubts]
  );

  const handleRandomCall = () => {
    if (rolling || students.length === 0) return;
    setRolling(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      const pick = students[Math.floor(Math.random() * students.length)];
      setPreviewStudent(pick);
      if (ticks >= 7) {
        window.clearInterval(timer);
        setRolling(false);
        setPreviewStudent(null);
        liveActions.rollCallStudent(pick.id, 'random');
      }
    }, 65);
  };

  const handlePushFreeQuestion = () => {
    const clean = questionDraft.trim();
    if (!clean) return;
    liveActions.pushPoll(clean, []);
    setComposingNew(false);
  };

  const handleSaveRecap = () => {
    liveActions.saveRecapSnapshot();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const currentStageName = rolling
    ? previewStudent?.name || '抽取中…'
    : liveSession.currentRollCall?.studentName || null;

  const digits = liveSession.checkinCode.padEnd(4, '0').slice(0, 4).split('');

  const TABS: { key: 'checkin' | 'interact' | 'quick_ask' | 'recap'; label: string; dot?: boolean }[] = [
    { key: 'checkin', label: '签到', dot: lateRequestStudents.length > 0 },
    { key: 'interact', label: '互动', dot: rushStudents.length > 0 },
    { key: 'quick_ask', label: '快问', dot: !!activePoll?.active },
    { key: 'recap', label: '复盘', dot: unresolvedDoubts > 0 },
  ];

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader
        framed={framed}
        title={cls.name}
        subtitle={`授课中 · ${mm}:${ss}`}
        onBack={onBack}
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLessonMatsOpen(true)}
              aria-label="本节课件"
              className="w-8 h-8 rounded-full bg-[#F5F4F8] text-[#353344] flex items-center justify-center relative cursor-pointer"
            >
              <FolderOpen size={15.5} strokeWidth={1.8} />
              {lessonResources.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#6355D8] text-white text-[9.5px] font-semibold flex items-center justify-center tabular-nums">
                  {lessonResources.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setEndConfirmOpen(true)}
              className="h-8 px-3.5 rounded-full bg-[#181722] text-white text-[12px] font-medium cursor-pointer"
            >
              下课
            </button>
          </div>
        }
      />

      {/* 极简下划线分段栏：签到 · 互动 · 快问 · 复盘 */}
      <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-4 shrink-0 bg-white">
        {TABS.map((t) => {
          const active = tool === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTool(t.key)}
              className={`relative py-3 text-[14px] cursor-pointer transition-colors ${
                active ? 'text-[#161520] font-semibold' : 'text-[#8C899B]'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <span>{t.label}</span>
                {t.dot && <span className="w-1.5 h-1.5 rounded-full bg-[#6355D8]" />}
              </span>
              {active && (
                <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-6 h-[2.5px] rounded-full bg-[#161520]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* ==================== TAB 1: 签到（Stoic 极简同心雷达 + 可搜索大班花名册） ==================== */}
      {tool === 'checkin' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 同心细环口令舞台：纯白呼吸画布，零厚重渐变盒 */}
          <section className="px-5 pt-6 pb-5 flex flex-col items-center">
            <div className="relative w-[228px] h-[228px] flex items-center justify-center">
              <svg
                viewBox="0 0 228 228"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <circle
                  cx="114"
                  cy="114"
                  r="110"
                  fill="none"
                  stroke="#F1EFF8"
                  strokeWidth="1"
                />
                <circle
                  cx="114"
                  cy="114"
                  r="86"
                  fill="none"
                  stroke={liveSession.checkinOpen ? '#E2DDF6' : '#EFEFF4'}
                  strokeWidth="1"
                />
                <circle
                  cx="114"
                  cy="114"
                  r="64"
                  fill={liveSession.checkinOpen ? '#FAF9FE' : '#FAFAFC'}
                  stroke={liveSession.checkinOpen ? '#CFC7F2' : '#E7E6EE'}
                  strokeWidth="1.2"
                />
              </svg>

              <div className="relative z-10 text-center">
                <div className="text-[11px] tracking-[0.12em] text-[#8E8B9E]">
                  {liveSession.checkinOpen ? '课堂口令' : '签到已收口'}
                </div>
                <div className="mt-1.5 flex items-center justify-center gap-2 text-[34px] font-semibold tracking-[0.06em] text-[#15141E] tabular-nums leading-none">
                  {digits.map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>
                <div className="mt-2.5 text-[12px] text-[#6355D8] font-medium tabular-nums">
                  {presentCount} / {students.length} 已到
                </div>
              </div>
            </div>

            {/* 极细进度条 */}
            <div className="w-full max-w-[260px] mt-1">
              <div className="h-[3px] w-full rounded-full bg-[#F1F0F6] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-[#181722]"
                  initial={false}
                  animate={{ width: `${checkinPct}%` }}
                  transition={SPRING_SNAPPY}
                />
              </div>
            </div>

            {/* 双按钮控制 */}
            <div className="mt-5 flex items-center gap-2.5 w-full max-w-[260px]">
              <button
                type="button"
                onClick={() => liveActions.refreshCheckinCode()}
                className="flex-1 h-10 rounded-full bg-[#F5F4F8] text-[#282638] text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <RefreshCw size={13.5} />
                <span>换口令</span>
              </button>
              <button
                type="button"
                onClick={() => liveActions.toggleCheckinOpen()}
                className="flex-1 h-10 rounded-full bg-[#181722] text-white text-[13.5px] font-medium cursor-pointer active:scale-[0.98] transition-transform"
              >
                {liveSession.checkinOpen ? '结束签到' : '重新开启'}
              </button>
            </div>
          </section>

          {/* 学生补签申请（如有） */}
          {lateRequestStudents.length > 0 && (
            <section className="mx-5 mb-4 px-4 py-3 rounded-[14px] bg-[#F7F6FC] border border-[#EAE6F7] space-y-2.5">
              <div className="text-[12.5px] font-semibold text-[#5647B8]">
                补签申请（{lateRequestStudents.length}）
              </div>
              {lateRequestStudents.map((st) => (
                <div key={st.id} className="flex items-center justify-between">
                  <span className="text-[14px] text-[#181722] font-medium">{st.name}</span>
                  <button
                    type="button"
                    onClick={() => liveActions.toggleStudentPresent(st.id)}
                    className="h-7 px-3 rounded-full bg-[#181722] text-white text-[12px] cursor-pointer"
                  >
                    确认补签
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* 名单筛选与搜索（适配 35–100+ 人） */}
          <section className="px-5 pt-4 border-t border-[#F1F0F6]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => setCheckinFilter('absent')}
                  className={`text-[14px] pb-1 cursor-pointer transition-colors tabular-nums ${
                    checkinFilter === 'absent'
                      ? 'font-semibold text-[#161520] border-b-2 border-[#161520]'
                      : 'text-[#8E8B9E]'
                  }`}
                >
                  未签 {absentCount}
                </button>
                <button
                  type="button"
                  onClick={() => setCheckinFilter('present')}
                  className={`text-[14px] pb-1 cursor-pointer transition-colors tabular-nums ${
                    checkinFilter === 'present'
                      ? 'font-semibold text-[#161520] border-b-2 border-[#161520]'
                      : 'text-[#8E8B9E]'
                  }`}
                >
                  已签 {presentCount}
                </button>
              </div>

              <div className="flex-1 max-w-[156px] h-8 px-3 rounded-full bg-[#F5F4F8] flex items-center gap-1.5">
                <Search size={13} className="text-[#9693A5] shrink-0" />
                <input
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="搜姓名/学号"
                  className="w-full bg-transparent text-[12.5px] text-[#181722] placeholder:text-[#9E9BAC] outline-none"
                />
              </div>
            </div>

            <div className="mt-2 divide-y divide-[#F3F2F7]">
              {filteredCheckinStudents.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#9A97A8]">
                  {checkinFilter === 'absent' ? '全班同学均已签到' : '暂无匹配记录'}
                </div>
              ) : (
                filteredCheckinStudents.map((st) => {
                  const isPresent = presentSet.has(st.id);
                  return (
                    <div key={st.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#F4F3F8] text-[#4E4A62] text-[13px] font-semibold flex items-center justify-center shrink-0">
                          {st.name.slice(-1)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-medium text-[#181722] truncate">{st.name}</div>
                          <div className="text-[11.5px] text-[#9491A3] tabular-nums">{st.studentNo}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => liveActions.toggleStudentPresent(st.id)}
                        className={`h-7.5 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                          isPresent
                            ? 'text-[#3C8D70] bg-[#EEF8F4]'
                            : 'text-[#181722] bg-[#F3F2F7]'
                        }`}
                      >
                        {isPresent ? '已到' : '补签'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 2: 互动（洁净珍珠舞台 + 抢答审批 + 规整加分器） ==================== */}
      {tool === 'interact' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 抢答审批条（学生端点击抢答后实时浮现，一键同意同步学生端） */}
          {rushStudents.length > 0 && (
            <section className="mx-5 mt-4 px-4 py-3 rounded-[16px] bg-[#F6F4FD] border border-[#E7E2FA] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#5A49C6] inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#6355D8] animate-pulse" />
                  <span>正在抢答（{rushStudents.length}）</span>
                </span>
              </div>
              <div className="divide-y divide-[#ECE7FA]">
                {rushStudents.map((st) => (
                  <div key={st.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-medium text-[#181722]">{st.name}</span>
                    <button
                      type="button"
                      onClick={() => liveActions.approveStudentRush(st.id)}
                      className="h-8 px-3.5 rounded-full bg-[#181722] text-white text-[12px] font-medium cursor-pointer"
                    >
                      同意回答
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 主舞台：极简柔和珍珠白，告别廉价深紫盒子 */}
          <section className="px-5 pt-5 pb-5 border-b border-[#F1F0F6]">
            <div className="rounded-[20px] bg-[#FAFAFC] border border-[#EFEFF5] p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-full bg-[#EFEBF9] text-[#5B4BC8] text-[18px] font-semibold flex items-center justify-center shrink-0">
                  {currentStageName ? currentStageName.slice(-1) : '？'}
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#8E8B9E]">
                    {liveSession.currentRollCall?.mode === 'rush'
                      ? '抢答发言中'
                      : currentStageName
                      ? '本轮互动'
                      : '待抽取同学'}
                  </div>
                  <div className="text-[21px] font-semibold text-[#15141E] leading-tight mt-0.5 truncate">
                    {currentStageName || '点击右侧抽人'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={rolling}
                onClick={handleRandomCall}
                className="h-10 px-4 rounded-full bg-[#181722] text-white text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
              >
                <Shuffle size={14} />
                <span>{currentStageName ? '换一位' : '随机抽人'}</span>
              </button>
            </div>

            {/* 规整分段加分器 + 单行评价标签 */}
            {liveSession.currentRollCall && !rolling && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((pts) => {
                    const active = liveSession.currentRollCall?.bonusPoints === pts;
                    return (
                      <button
                        key={pts}
                        type="button"
                        onClick={() =>
                          liveActions.evaluateRollCall(liveSession.currentRollCall!.id, {
                            bonusPoints: pts,
                          })
                        }
                        className={`h-10 rounded-[12px] text-[14px] font-semibold tabular-nums cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#6355D8] text-white'
                            : 'bg-[#F5F4F8] text-[#282638]'
                        }`}
                      >
                        +{pts} 分
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {EVAL_TAGS.map((tag) => {
                    const active = liveSession.currentRollCall?.tag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          liveActions.evaluateRollCall(liveSession.currentRollCall!.id, { tag })
                        }
                        className={`h-8 px-3 rounded-full text-[12.5px] shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#181722] text-white font-medium'
                            : 'bg-[#F5F4F8] text-[#5C596D]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 指定同学互动（搜索 + 整齐头像横滑，适配大班） */}
          <section className="px-5 py-4 border-b border-[#F1F0F6] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#181722]">指定互动</span>
              <div className="flex items-center gap-2">
                <div className="h-8 px-3 rounded-full bg-[#F5F4F8] flex items-center gap-1.5 w-[142px]">
                  <Search size={12.5} className="text-[#9693A5] shrink-0" />
                  <input
                    value={pickSearch}
                    onChange={(e) => setPickSearch(e.target.value)}
                    placeholder="搜全班同学"
                    className="w-full bg-transparent text-[12px] text-[#181722] placeholder:text-[#9E9BAC] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setRosterExpanded((v) => !v)}
                  className="text-[12px] text-[#6355D8] font-medium cursor-pointer shrink-0"
                >
                  {rosterExpanded ? '收起' : '全部'}
                </button>
              </div>
            </div>

            {rosterExpanded || pickSearch.trim() ? (
              <div className="grid grid-cols-5 gap-y-3 gap-x-2 max-h-[210px] overflow-y-auto no-scrollbar">
                {filteredPickStudents.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      liveActions.rollCallStudent(st.id, 'direct');
                      setRosterExpanded(false);
                    }}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#F4F3F8] group-active:bg-[#6355D8] group-active:text-white text-[#333042] text-[13px] font-medium flex items-center justify-center transition-colors">
                      {st.name.slice(-1)}
                    </div>
                    <span className="text-[11.5px] text-[#555266] truncate max-w-[56px]">{st.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar py-0.5">
                {students.slice(0, 10).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => liveActions.rollCallStudent(st.id, 'direct')}
                    className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#F4F3F8] group-active:bg-[#6355D8] group-active:text-white text-[#333042] text-[13px] font-medium flex items-center justify-center transition-colors">
                      {st.name.slice(-1)}
                    </div>
                    <span className="text-[11.5px] text-[#555266]">{st.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 本堂互动记录（发丝线列表） */}
          <section className="px-5 pt-4">
            <div className="text-[13.5px] font-semibold text-[#181722] mb-1 tabular-nums">
              本堂记录（{liveSession.rollHistory.length}）
            </div>
            {liveSession.rollHistory.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#9A97A8]">暂无互动加分记录</div>
            ) : (
              <div className="divide-y divide-[#F3F2F7]">
                {liveSession.rollHistory.map((rec) => (
                  <div key={rec.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[14.5px] font-medium text-[#181722]">{rec.studentName}</span>
                      <span className="text-[12px] text-[#8E8B9E]">
                        {rec.mode === 'rush' ? '抢答' : rec.mode === 'random' ? '随机' : '指定'}
                        {rec.tag ? ` · ${rec.tag}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {rec.bonusPoints ? (
                        <span className="text-[13.5px] font-semibold text-[#6355D8]">+{rec.bonusPoints} 分</span>
                      ) : (
                        <span className="text-[12px] text-[#9E9BAC]">{rec.time}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: 快问（自由文本提问 + 小宇宙式全宽多行作答流） ==================== */}
      {tool === 'quick_ask' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {!activePoll || composingNew ? (
            <section className="px-5 pt-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#161520]">发起随堂快问</h2>
                {activePoll && (
                  <button
                    type="button"
                    onClick={() => setComposingNew(false)}
                    className="text-[13px] text-[#8E8B9E] cursor-pointer"
                  >
                    取消
                  </button>
                )}
              </div>

              <textarea
                rows={4}
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                placeholder="输入开放式思考题，学生将在手机端自由填写文字作答…"
                className="w-full rounded-[16px] bg-[#F7F7FA] p-4 text-[14.5px] leading-[1.6] text-[#181722] placeholder:text-[#9E9BAC] outline-none focus:ring-1 focus:ring-[#6355D8] resize-none"
              />

              <div className="space-y-2">
                <div className="text-[12px] text-[#8E8B9E]">常用随堂提问</div>
                <div className="divide-y divide-[#F3F2F7]">
                  {QUICK_QUESTION_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setQuestionDraft(tpl.question)}
                      className="w-full py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer group"
                    >
                      <span className="text-[13.5px] text-[#353344] group-active:text-[#6355D8] line-clamp-1">
                        {tpl.question}
                      </span>
                      <ChevronRight size={14} className="text-[#C0BDCB] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!questionDraft.trim()}
                onClick={handlePushFreeQuestion}
                className="w-full h-11 rounded-full bg-[#181722] text-white text-[14.5px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Send size={14.5} />
                <span>推送快问到学生手机</span>
              </button>
            </section>
          ) : (
            <div>
              {/* 当前快问题干头 */}
              <section className="px-5 pt-4 pb-4 border-b border-[#F1F0F6] space-y-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="inline-flex items-center gap-1.5 text-[#6355D8] font-medium">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        activePoll.active ? 'bg-[#6355D8] animate-pulse' : 'bg-[#A6A3B4]'
                      }`}
                    />
                    <span>{activePoll.active ? '收集中' : '已收卷'}</span>
                    <span className="text-[#9A97A8] tabular-nums">· 已收 {quickResponses.length} 份</span>
                  </span>

                  <div className="flex items-center gap-3">
                    {activePoll.active && (
                      <button
                        type="button"
                        onClick={() => liveActions.closePoll()}
                        className="text-[#5C596B] cursor-pointer"
                      >
                        收卷
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setComposingNew(true)}
                      className="text-[#6355D8] font-medium cursor-pointer"
                    >
                      新问题
                    </button>
                  </div>
                </div>

                <h2 className="text-[15.5px] font-semibold text-[#161520] leading-[1.5]">
                  {activePoll.question}
                </h2>

                {/* 大班作答搜索 */}
                <div className="h-9 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2">
                  <Search size={13.5} className="text-[#9693A5] shrink-0" />
                  <input
                    value={answerSearch}
                    onChange={(e) => setAnswerSearch(e.target.value)}
                    placeholder="搜索学生姓名或作答关键词…"
                    className="flex-1 bg-transparent text-[13px] text-[#181722] placeholder:text-[#9E9BAC] outline-none"
                  />
                  {answerSearch && (
                    <button type="button" onClick={() => setAnswerSearch('')} className="text-[#9693A5] cursor-pointer">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </section>

              {/* 小宇宙式全宽多行自由作答卡片流：无论 10 字还是 200 字都舒适完整换行 */}
              <section className="px-5 divide-y divide-[#F2F1F7]">
                {filteredQuickResponses.length === 0 ? (
                  <div className="py-12 text-center text-[13px] text-[#9A97A8]">等待同学提交作答…</div>
                ) : (
                  filteredQuickResponses.map((resp) => {
                    const awarded = (resp.bonusAwarded || 0) > 0;
                    return (
                      <article key={resp.studentId} className="py-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-[#F2F0FA] text-[#5B4BC8] text-[12px] font-semibold flex items-center justify-center shrink-0">
                              {resp.studentName.slice(-1)}
                            </div>
                            <span className="text-[14px] font-semibold text-[#181722] truncate">
                              {resp.studentName}
                            </span>
                            <span className="text-[11.5px] text-[#9E9BAC] tabular-nums">{resp.time}</span>
                          </div>

                          {liveActions.awardQuickAnswerBonus && (
                            <button
                              type="button"
                              onClick={() => liveActions.awardQuickAnswerBonus?.(resp.studentId, 1)}
                              className={`h-7 px-2.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                                awarded
                                  ? 'bg-[#6355D8] text-white'
                                  : 'bg-[#F5F4F8] text-[#5C596D]'
                              }`}
                            >
                              <ThumbsUp size={11} />
                              <span>{awarded ? '已 +1' : '+1'}</span>
                            </button>
                          )}
                        </div>

                        <p className="pl-[38px] text-[14px] leading-[1.65] text-[#2F2D3E] whitespace-pre-wrap break-words">
                          {resp.text}
                        </p>
                      </article>
                    );
                  })
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: 复盘（钉钉 AI 听记子分段：一屏只聚焦一件事） ==================== */}
      {tool === 'recap' && (
        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 3 列发丝线数据条 */}
          <section className="px-5 py-4 grid grid-cols-3 text-center border-b border-[#F1F0F6] divide-x divide-[#F1F0F6]">
            <div>
              <div className="text-[20px] font-semibold text-[#161520] tabular-nums">
                {presentCount}/{students.length}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">出勤</div>
            </div>
            <div>
              <div className="text-[20px] font-semibold text-[#6355D8] tabular-nums">
                {liveSession.rollHistory.length}
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">互动</div>
            </div>
            <div>
              <div className="text-[20px] font-semibold text-[#161520] tabular-nums">
                {paceStats.pct}%
              </div>
              <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">同频</div>
            </div>
          </section>

          {/* 轻量 3 子分段：AI 复盘 | 疑问 | 资料 */}
          <div className="px-5 pt-3.5 pb-2 flex items-center gap-2">
            {(
              [
                { key: 'ai', label: 'AI 复盘' },
                { key: 'doubts', label: `课堂疑问 (${liveSession.doubts.length})` },
                { key: 'materials', label: `本节资料 (${lessonResources.length})` },
              ] as const
            ).map((seg) => (
              <button
                key={seg.key}
                type="button"
                onClick={() => setRecapTab(seg.key)}
                className={`h-8 px-3.5 rounded-full text-[12.5px] cursor-pointer transition-colors tabular-nums ${
                  recapTab === seg.key
                    ? 'bg-[#181722] text-white font-medium'
                    : 'bg-[#F5F4F8] text-[#666376]'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>

          {recapTab === 'ai' && (
            <section className="px-5 pt-3 space-y-5">
              {liveSession.aiRecapDraft ? (
                <div className="space-y-4">
                  {[
                    { title: '课堂亮点', body: liveSession.aiRecapDraft.highlights, bar: 'bg-[#3C8D70]' },
                    { title: '薄弱卡点', body: liveSession.aiRecapDraft.painPoints, bar: 'bg-[#D6783C]' },
                    { title: '下节建议', body: liveSession.aiRecapDraft.nextAdvice, bar: 'bg-[#6355D8]' },
                  ].map((b) => (
                    <div key={b.title} className="pl-3.5 relative space-y-1">
                      <span className={`absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full ${b.bar}`} />
                      <div className="text-[13px] font-semibold text-[#181722]">{b.title}</div>
                      <p className="text-[13.5px] leading-[1.65] text-[#454254]">{b.body}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <div className="text-[14px] text-[#6C697C]">尚未生成本节 AI 诊断摘要</div>
                  <button
                    type="button"
                    onClick={() => liveActions.generateAIRecap()}
                    className="h-10 px-6 rounded-full bg-[#181722] text-white text-[13.5px] font-medium cursor-pointer"
                  >
                    一键生成 AI 复盘
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-[#F1F0F6] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {liveSession.aiRecapDraft && (
                    <button
                      type="button"
                      onClick={() => liveActions.generateAIRecap()}
                      className="h-9 px-3.5 rounded-full bg-[#F5F4F8] text-[12.5px] text-[#2B283A] cursor-pointer"
                    >
                      重新生成
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveRecap}
                    className="h-9 px-4 rounded-full bg-[#181722] text-white text-[12.5px] font-medium cursor-pointer"
                  >
                    {savedToast ? '已保存至档案' : '保存复盘卡片'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onOpenRecapArchive}
                  className="text-[12.5px] text-[#6355D8] font-medium inline-flex items-center gap-0.5 cursor-pointer tabular-nums"
                >
                  <span>历史 ({lessonRecaps.length})</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </section>
          )}

          {recapTab === 'doubts' && (
            <section className="px-5 pt-2 divide-y divide-[#F2F1F7]">
              {liveSession.doubts.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#9A97A8]">本堂暂无学生提问</div>
              ) : (
                liveSession.doubts.map((d) => (
                  <div key={d.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[14.5px] leading-[1.55] ${
                          d.resolved ? 'text-[#9A97A8] line-through' : 'text-[#181722] font-medium'
                        }`}
                      >
                        {d.text}
                      </p>
                      <div className="mt-1 text-[12px] text-[#8E8B9E] tabular-nums">
                        {d.studentName} · {d.upvoterIds.length} 人同问 · {d.time}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={d.resolved ? '已讲解' : '标为已讲'}
                      onClick={() => liveActions.resolveDoubt(d.id)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        d.resolved
                          ? 'bg-[#EEF8F4] text-[#3C8D70]'
                          : 'bg-[#F5F4F8] text-[#5C596D]'
                      }`}
                    >
                      <Check size={15} strokeWidth={2.2} />
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {recapTab === 'materials' && (
            <section className="px-5 pt-2 space-y-2">
              <div className="flex justify-end">
                {onOpenUploadLessonMaterial && (
                  <button
                    type="button"
                    onClick={onOpenUploadLessonMaterial}
                    className="h-8 px-3 rounded-full bg-[#F5F4F8] text-[#181722] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13.5} />
                    <span>上传本节资料</span>
                  </button>
                )}
              </div>
              {lessonResources.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#9A97A8]">本节暂未上传课件或讲义</div>
              ) : (
                <div className="divide-y divide-[#F2F1F7]">
                  {lessonResources.map((r) => (
                    <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={38} />
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium text-[#181722] truncate">{r.name}</div>
                          <div className="text-[11.5px] text-[#8E8B9E] mt-0.5 tabular-nums">
                            {getDisplayExt(r.fileType, r.attachmentName)} · {r.sizeLabel}
                          </div>
                        </div>
                      </div>
                      {onQuizFromLessonMaterial && (
                        <button
                          type="button"
                          onClick={() => onQuizFromLessonMaterial(r)}
                          className="h-7.5 px-3 rounded-full bg-[#F5F4F8] text-[#5B4BC8] text-[12px] font-medium shrink-0 cursor-pointer"
                        >
                          出题
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* 本节课件快捷抽屉 */}
      {lessonMatsOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setLessonMatsOpen(false)}>
          <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#181722]">本节课课件资料</span>
              {onOpenUploadLessonMaterial && (
                <button
                  type="button"
                  onClick={() => {
                    setLessonMatsOpen(false);
                    onOpenUploadLessonMaterial();
                  }}
                  className="text-[13px] font-medium text-[#6355D8] cursor-pointer"
                >
                  + 上传
                </button>
              )}
            </div>
            <div className="divide-y divide-[#F2F1F7] max-h-[280px] overflow-y-auto no-scrollbar">
              {lessonResources.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-[#9A97A8]">暂无本节资料</div>
              ) : (
                lessonResources.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={36} />
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#181722] truncate">{r.name}</div>
                        <div className="text-[11.5px] text-[#8E8B9E]">{r.sizeLabel}</div>
                      </div>
                    </div>
                    {onQuizFromLessonMaterial && (
                      <button
                        type="button"
                        onClick={() => {
                          setLessonMatsOpen(false);
                          onQuizFromLessonMaterial(r);
                        }}
                        className="text-[12.5px] font-medium text-[#6355D8] cursor-pointer shrink-0"
                      >
                        出题
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 下课确认抽屉 */}
      {endConfirmOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setEndConfirmOpen(false)}>
          <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="space-y-1">
              <div className="text-[17px] font-semibold text-[#181722]">结束本堂授课？</div>
              <p className="text-[13px] text-[#7D7A8E]">
                考勤、互动加分与随堂快问将自动归档至「课堂复盘」。
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  liveActions.endClass();
                  setEndConfirmOpen(false);
                  onFinishToPostLessonQuiz();
                }}
                className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
              >
                下课并布置课后巩固
              </button>
              <button
                type="button"
                onClick={() => {
                  liveActions.endClass();
                  setEndConfirmOpen(false);
                  onBack();
                }}
                className="w-full h-11 rounded-full bg-[#F5F4F8] text-[#282638] text-[14px] font-medium cursor-pointer"
              >
                仅保存复盘并下课
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
