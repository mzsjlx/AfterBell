import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  MessagesSquare,
  RefreshCw,
  Shuffle,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AppState, TeacherNavKey } from '../../types';
import { TEACHER_ASSET_BASE, TeacherToolIcon, TheveninCircuitSchematic } from './TeacherEditorialAssets';

interface WorkbenchViewProps {
  state: AppState;
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  onNavigate: (nav: TeacherNavKey, extra?: { kpId?: string; studentId?: string; prompt?: string }) => void;
  onApproveDraft: (draftId: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onRerunDailyJob: () => void;
}

type ToolModalKey = null | 'launch' | 'checkin' | 'picker' | 'buzzer' | 'poll' | 'all_tools' | 'submissions';

interface ClassSessionMeta {
  id: string;
  label: string;
  schedule: string;
  totalStudents: number;
  checkedIn: number;
  submitted: number;
  nextClass: string;
}

const CLASS_SESSIONS: ClassSessionMeta[] = [
  {
    id: 'cls-ee2401',
    label: '电气2401班',
    schedule: '第12周 · 14:00–15:40 · A302',
    totalStudents: 42,
    checkedIn: 40,
    submitted: 28,
    nextClass: '16:00 · 电气2402班',
  },
  {
    id: 'cls-auto2402',
    label: '自动化2402班',
    schedule: '第12周 · 16:00–17:40 · 教三 308',
    totalStudents: 38,
    checkedIn: 36,
    submitted: 25,
    nextClass: '周四 10:15 · 测控2401班',
  },
  {
    id: 'cls-mc2401',
    label: '测控2401班',
    schedule: '第12周 · 周五 14:00–15:40 · B204',
    totalStudents: 35,
    checkedIn: 34,
    submitted: 22,
    nextClass: '下周一 08:00 · 电气2401班',
  },
];

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  state,
  selectedClassId,
  onSelectClassId,
  onNavigate,
  onApproveDraft,
  onRerunDailyJob,
}) => {
  const [classDropdownOpen, setClassDropdownOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ToolModalKey>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Interactive classroom telemetry state
  const [extraCheckins, setExtraCheckins] = useState(0);
  const [extraSubmissions, setExtraSubmissions] = useState(0);
  const [pickedStudent, setPickedStudent] = useState<string | null>(null);
  const [pickingAnim, setPickingAnim] = useState(false);
  const [buzzerWinner, setBuzzerWinner] = useState<string | null>(null);
  const [pollVotes, setPollVotes] = useState([22, 11, 5]);
  const [extraActivities, setExtraActivities] = useState<{ id: string; title: string; status: string }[]>([]);
  const [newActivityTitle, setNewActivityTitle] = useState('含受控源戴维南等效速测');

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setClassDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const activeSession = useMemo(() => {
    const match = CLASS_SESSIONS.find((s) => s.id === selectedClassId);
    return match || CLASS_SESSIONS[0];
  }, [selectedClassId]);

  const checkedInCount = Math.min(activeSession.totalStudents, activeSession.checkedIn + extraCheckins);
  const submittedCount = Math.min(activeSession.totalStudents, activeSession.submitted + extraSubmissions);

  // Reflect pending grading count dynamically while matching reference baseline (8 份待批阅)
  const pendingGradingCount = useMemo(() => {
    const reviewedDelta = state.submissions.filter((s) => s.status !== 'pending_review').length;
    const basePending = state.submissions.filter((s) => s.status === 'pending_review').length;
    return Math.max(basePending, Math.max(0, 8 - Math.max(0, reviewedDelta - 1)));
  }, [state.submissions]);

  const rosterNames = useMemo(
    () => [
      '林清晏',
      '沈知行',
      '许嘉宁',
      ...state.students.map((s) => s.name).filter((n) => !['林清晏', '沈知行', '许嘉宁'].includes(n)),
    ],
    [state.students]
  );

  const handleRandomPick = () => {
    setPickingAnim(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      setPickedStudent(rosterNames[Math.floor(Math.random() * rosterNames.length)]);
      if (ticks >= 10) {
        window.clearInterval(timer);
        setPickingAnim(false);
      }
    }, 65);
  };

  const handleLaunchActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newActivityTitle.trim();
    if (!title) return;
    setExtraActivities((prev) => [{ id: `act-${Date.now()}`, title, status: '进行中' }, ...prev]);
    setActiveModal(null);
    triggerToast(`已向 ${activeSession.label} 发布课堂活动「${title}」`);
  };

  return (
    <div className="min-h-full w-full relative flex flex-col">
      {/* Subtle Top Toast */}
      {toast && (
        <div className="fixed top-5 right-8 z-50 px-4 py-2 rounded-full bg-[#1C1F36]/92 text-white text-[13px] shadow-lg view-enter pointer-events-none">
          {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* BAND 1: EDITORIAL HERO — 电路原理 + CURVED PAGE-CURL LAB PHOTO     */}
      {/* ================================================================= */}
      <section className="relative min-h-[272px] xl:min-h-[290px] w-full flex items-stretch overflow-hidden">
        {/* Right-Bleed Sunlit Electronics Lab Photography + Curved Translucent Violet Page-Curl */}
        <div className="pointer-events-none select-none absolute right-0 top-[22px] bottom-0 w-[60%] xl:w-[61%] max-w-[820px] overflow-hidden">
          <img
            src={`${TEACHER_ASSET_BASE}/hero-lab-workbench.png`}
            alt="电路原理实验室示波器与教材"
            className="w-full h-full object-cover object-left select-none"
            draggable={false}
          />
        </div>

        {/* Left Editorial Course Identity */}
        <div className="relative z-10 pl-8 xl:pl-11 pt-11 xl:pt-13 pb-7 flex flex-col justify-between max-w-[49%]">
          <div>
            {/* Course Title + Live Status Pill */}
            <div className="flex items-center flex-wrap gap-x-4 gap-y-2">
              <h1 className="teacher-editorial-serif text-[50px] xl:text-[54px] font-bold text-[#181B32] leading-[1.06] tracking-[0.02em]">
                {state.opsConfig.courseTitle}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E5F4EC] text-[#2F8B57] text-[14px] font-medium">
                <span className="w-[7.5px] h-[7.5px] rounded-full bg-[#38AD6E]" />
                <span>课程进行中</span>
              </span>
            </div>

            {/* Signature Warm-Apricot -> Periwinkle Thin Gradient Accent Line */}
            <div
              aria-hidden="true"
              className="mt-4 w-[62px] h-[3px] rounded-full"
              style={{
                background: 'linear-gradient(90deg, #F3B87B 0%, #DBB2D9 52%, #8C94F4 100%)',
              }}
            />

            {/* Interactive Class Selector Pill | Week · Time · Room */}
            <div className="mt-6 flex items-center gap-4 flex-wrap">
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setClassDropdownOpen((v) => !v)}
                  className="h-[38px] px-4 rounded-[9px] border border-[#E4E3EC] bg-white/88 hover:bg-white text-[15.5px] font-medium text-[#22253A] inline-flex items-center gap-2 cursor-pointer transition-colors shadow-[0_1px_2px_rgba(24,27,50,0.03)]"
                >
                  <span>{activeSession.label}</span>
                  <ChevronDown
                    size={15}
                    className={`text-[#6E7186] transition-transform ${classDropdownOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {classDropdownOpen && (
                  <div className="absolute left-0 mt-1.5 w-[216px] surface-elevated view-enter p-1.5 z-40 space-y-0.5">
                    {CLASS_SESSIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onSelectClassId(s.id);
                          setClassDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-[9px] text-left text-[13.5px] flex items-center justify-between cursor-pointer ${
                          activeSession.id === s.id
                            ? 'bg-[#EFEDFB] text-[#5B4EE0] font-semibold'
                            : 'text-[#262940] hover:bg-[#F6F5FA]'
                        }`}
                      >
                        <span>{s.label}</span>
                        <span className="text-[11.5px] opacity-70 tabular-nums">{s.totalStudents}人</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <span aria-hidden="true" className="w-px h-[16px] bg-[#DFDEE7]" />

              <span className="text-[15.5px] text-[#575A70] tabular-nums">{activeSession.schedule}</span>
            </div>
          </div>
        </div>

        {/* Slanted Luminous Violet CTA Ribbon Overlapping Hero Bottom-Right */}
        <button
          type="button"
          onClick={() => setActiveModal('launch')}
          className="teacher-hero-cta absolute right-0 bottom-0 z-20 h-[52px] xl:h-[56px] pl-[48px] pr-[34px] xl:pl-[54px] xl:pr-[40px] inline-flex items-center gap-2 text-[17.5px] xl:text-[18.5px] font-medium tracking-[0.03em] cursor-pointer"
        >
          <span>发起活动</span>
          <ArrowUpRight size={20} strokeWidth={1.9} />
        </button>
      </section>

      {/* Hairline Divider below Hero */}
      <div className="mx-8 xl:mx-11 border-t border-[#ECEAEF]" />

      {/* ================================================================= */}
      {/* BAND 2: 今天的课堂 — METRICS + 4 FROSTED 2.5D TOOLS + 全部工具     */}
      {/* ================================================================= */}
      <section className="px-8 xl:px-11 py-6 xl:py-7 flex items-center justify-between gap-4 xl:gap-7">
        {/* Heading */}
        <h2 className="teacher-editorial-serif text-[23px] xl:text-[25px] font-bold text-[#181B32] whitespace-nowrap shrink-0">
          今天的课堂
        </h2>

        <span aria-hidden="true" className="w-px h-[60px] bg-[#E8E6EE] shrink-0" />

        {/* Live Attendance & Submission Counters */}
        <div className="flex items-center gap-7 xl:gap-10 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModal('checkin')}
            className="text-left group cursor-pointer"
            title="点击查看或发起签到"
          >
            <div className="flex items-baseline leading-none">
              <span className="text-[38px] xl:text-[42px] font-semibold tracking-[-0.025em] text-[#181B32] tabular-nums group-hover:text-[#5B4EE0] transition-colors">
                {checkedInCount}
              </span>
              <span className="text-[22px] xl:text-[24px] font-normal text-[#63677E] ml-0.5 tabular-nums">
                /{activeSession.totalStudents}
              </span>
            </div>
            <div className="text-[14.5px] text-[#7A7D92] mt-1.5">已签到</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('submissions')}
            className="text-left group cursor-pointer"
            title="点击查看课堂微测提交"
          >
            <div className="flex items-baseline leading-none">
              <span className="text-[38px] xl:text-[42px] font-semibold tracking-[-0.025em] text-[#181B32] tabular-nums group-hover:text-[#5B4EE0] transition-colors">
                {submittedCount}
              </span>
              <span className="text-[22px] xl:text-[24px] font-normal text-[#63677E] ml-0.5 tabular-nums">
                /{activeSession.totalStudents}
              </span>
            </div>
            <div className="text-[14.5px] text-[#7A7D92] mt-1.5">已提交</div>
          </button>
        </div>

        <span aria-hidden="true" className="w-px h-[60px] bg-[#E8E6EE] shrink-0" />

        {/* Four Frosted Translucent 2.5D Classroom Tool Icons */}
        <div className="flex-1 flex items-center justify-around gap-3 xl:gap-6 px-1">
          {(
            [
              { kind: 'checkin', label: '签到', modal: 'checkin' },
              { kind: 'picker', label: '选人', modal: 'picker' },
              { kind: 'buzzer', label: '抢答', modal: 'buzzer' },
              { kind: 'poll', label: '投票', modal: 'poll' },
            ] as const
          ).map((tool) => (
            <button
              key={tool.kind}
              type="button"
              onClick={() => {
                setActiveModal(tool.modal);
                if (tool.modal === 'picker') handleRandomPick();
              }}
              className="group flex flex-col items-center gap-1 px-2 py-0.5 rounded-[14px] hover:bg-white/65 transition-colors cursor-pointer"
            >
              <TeacherToolIcon kind={tool.kind} size={82} />
              <span className="text-[15.5px] font-medium text-[#2A2D42] group-hover:text-[#5B4EE0] transition-colors">
                {tool.label}
              </span>
            </button>
          ))}
        </div>

        <span aria-hidden="true" className="w-px h-[60px] bg-[#E8E6EE] shrink-0" />

        {/* All Tools Trigger */}
        <button
          type="button"
          onClick={() => setActiveModal('all_tools')}
          className="inline-flex items-center gap-1 text-[15px] font-normal text-[#4E5167] hover:text-[#5B4EE0] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <span>全部工具</span>
          <ChevronRight size={16} strokeWidth={1.7} />
        </button>
      </section>

      {/* Hairline Divider below Today's Class */}
      <div className="mx-8 xl:mx-11 border-t border-[#ECEAEF]" />

      {/* ================================================================= */}
      {/* BAND 3: LOWER SPLIT — 课堂活动 (Left 64%) | 课后待办 & 下节课      */}
      {/* ================================================================= */}
      <section className="flex-1 px-8 xl:px-11 pt-7 xl:pt-8 pb-7 grid grid-cols-12 gap-10 xl:gap-12 items-start">
        {/* LEFT COLUMN (64%): 课堂活动 */}
        <div className="col-span-12 lg:col-span-8">
          <div className="flex items-baseline gap-4">
            <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
              课堂活动
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-0.5 text-[14.5px] font-medium text-[#5256BC] hover:text-[#3E41A8] cursor-pointer transition-colors"
            >
              <span>活动管理</span>
              <ArrowUpRight size={15} strokeWidth={1.85} />
            </button>
          </div>

          {/* Featured Active Activity Card: 戴维南等效微测 */}
          <div className="mt-4.5 teacher-activity-card rounded-[18px] min-h-[178px] xl:min-h-[188px] px-7 py-6 relative overflow-hidden flex items-center justify-between gap-4">
            {/* Subtle Diagonal Frosted Light Fold Across Card (Exact Reference Detail) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(118deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.42) 45%, rgba(217,223,252,0.45) 45.4%, rgba(255,255,255,0) 64%)',
              }}
            />

            <div className="relative z-10 min-w-0">
              <div className="flex items-center flex-wrap gap-3">
                <h3 className="teacher-editorial-serif text-[26px] xl:text-[28px] font-bold text-[#181B32] leading-tight">
                  戴维南等效微测
                </h3>
                <span className="inline-flex items-center px-3 py-0.5 rounded-[7px] bg-[#DEF1E7] text-[#2F8A56] text-[13.5px] font-medium">
                  进行中
                </span>
              </div>
              <p className="mt-3 text-[15px] text-[#5D6076] tabular-nums">
                15:35 截止 · {submittedCount} 人已提交
              </p>
            </div>

            {/* Authentic Vector Circuit Diagram (Vs, R1, R2 Open Output Terminals) */}
            <div className="relative z-10 shrink-0 pr-3 -mt-6 hidden sm:block">
              <TheveninCircuitSchematic className="w-[228px] xl:w-[248px] h-[112px] xl:h-[120px]" />
            </div>

            {/* Frosted Bottom-Right Action Pill */}
            <button
              type="button"
              onClick={() => setActiveModal('submissions')}
              className="absolute right-4 bottom-3.5 z-20 h-[36px] px-4.5 rounded-full bg-white/88 hover:bg-white border border-white text-[#484DB4] text-[14.5px] font-medium inline-flex items-center gap-1.5 shadow-[0_4px_14px_-6px_rgba(78,86,168,0.28)] cursor-pointer transition-all"
            >
              <span>查看提交</span>
              <ArrowRight size={15} strokeWidth={1.9} />
            </button>
          </div>

          {/* Newly Launched Extra Activities (if teacher created one in session) */}
          {extraActivities.map((act) => (
            <div
              key={act.id}
              className="mt-3.5 px-4 py-3 rounded-[12px] bg-white/85 border border-[#ECEAF4] flex items-center justify-between view-enter"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#38AD6E]" />
                <span className="text-[15px] font-semibold text-[#1D2035]">{act.title}</span>
                <span className="px-2 py-0.5 rounded-[6px] bg-[#DEF1E7] text-[#2F8A56] text-[12px] font-medium">
                  {act.status}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('submissions')}
                className="text-[13px] text-[#5256BC] hover:underline cursor-pointer"
              >
                实时进度
              </button>
            </div>
          ))}

          {/* Completed Activity Row: 第四章课堂签到 [已结束] */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setActiveModal('checkin')}
              className="inline-flex items-center gap-3 py-1 group cursor-pointer"
            >
              <span className="w-[20px] h-[20px] rounded-[5px] border-[1.6px] border-[#666A80] flex items-center justify-center text-[#555970]">
                <Check size={13} strokeWidth={2.2} />
              </span>
              <span className="text-[16.5px] font-semibold text-[#1D2035] group-hover:text-[#5B4EE0] transition-colors">
                第四章课堂签到
              </span>
              <span className="px-3 py-0.5 rounded-[6px] bg-[#EFEFF5] text-[#7A7D92] text-[13px] font-medium">
                已结束
              </span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (36%): 课后待办 + 下节课 */}
        <div className="col-span-12 lg:col-span-4 lg:pl-2">
          {/* 课后待办 */}
          <div>
            <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
              课后待办
            </h2>

            <button
              type="button"
              onClick={() => onNavigate('grading')}
              className="mt-5 w-full py-1.5 flex items-center justify-between gap-3 group cursor-pointer text-left"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <FileText size={20} strokeWidth={1.6} className="text-[#696D82] shrink-0" />
                <span className="text-[16.5px] font-semibold text-[#1D2035] group-hover:text-[#5B4EE0] truncate transition-colors">
                  第四章课后作业
                </span>
              </span>
              <span className="shrink-0 px-3.5 py-1 rounded-[8px] bg-[#FDECD8] text-[#B77130] text-[13.5px] font-medium tabular-nums">
                {pendingGradingCount} 份待批阅
              </span>
            </button>
          </div>

          <div className="my-7 border-t border-[#ECEAEF]" />

          {/* 下节课 */}
          <div>
            <h2 className="teacher-editorial-serif text-[25px] xl:text-[26px] font-bold text-[#181B32]">
              下节课
            </h2>

            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="mt-5 inline-flex items-center gap-3 text-[16.5px] text-[#35384D] hover:text-[#5B4EE0] transition-colors cursor-pointer"
            >
              <Calendar size={20} strokeWidth={1.6} className="text-[#696D82] shrink-0" />
              <span className="tabular-nums">{activeSession.nextClass}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* INTERACTIVE CLASSROOM TOOL MODALS (Live Functional Experience)    */}
      {/* ================================================================= */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-[#181B32]/25 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="surface-elevated view-enter w-full max-w-[500px] p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 1. LAUNCH ACTIVITY MODAL */}
            {activeModal === 'launch' && (
              <form onSubmit={handleLaunchActivity} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <div>
                    <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">发起课堂活动</h3>
                    <p className="text-[12px] text-[#7D8094] mt-0.5">当前面向：{activeSession.label}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { k: 'checkin', label: '随堂签到' },
                      { k: 'picker', label: '随机选人' },
                      { k: 'buzzer', label: '课堂抢答' },
                      { k: 'poll', label: '即时投票' },
                    ] as const
                  ).map((it) => (
                    <button
                      key={it.k}
                      type="button"
                      onClick={() => {
                        setActiveModal(it.k);
                        if (it.k === 'picker') handleRandomPick();
                      }}
                      className="p-2.5 rounded-[12px] border border-[#EBE9F3] hover:border-[#CBC5EE] bg-[#FAF9FD] flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <TeacherToolIcon kind={it.k} size={38} />
                      <span className="text-[12px] text-[#282B40] font-medium">{it.label}</span>
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-medium text-[#5D6074]">快速发布随堂微测</label>
                  <input
                    value={newActivityTitle}
                    onChange={(e) => setNewActivityTitle(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-[10px] border border-[#E4E2EC] bg-white text-[13.5px] text-[#1D2035] outline-none focus:border-[#6256E4]"
                    placeholder="输入微测或活动标题…"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('ai_assistant', { prompt: '结合第四章戴维南等效定理，生成 2 道 5 分钟课堂微测题' });
                    }}
                    className="text-[12.5px] text-[#5B4EE0] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles size={13.5} />
                    <span>让问铃后 AI 帮我出题</span>
                  </button>
                  <button
                    type="submit"
                    className="h-9.5 px-5 rounded-full bg-[#5B4EE0] hover:bg-[#4E41D2] text-white text-[13px] font-medium cursor-pointer transition-colors"
                  >
                    立即发布
                  </button>
                </div>
              </form>
            )}

            {/* 2. CHECK-IN MODAL */}
            {activeModal === 'checkin' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">课堂签到实况</h3>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-4 rounded-[14px] bg-[#F5F4FC] flex items-center justify-between">
                  <div>
                    <div className="text-[12px] text-[#75788C]">当前签到人数</div>
                    <div className="teacher-editorial-serif text-[32px] font-semibold text-[#181B32] mt-0.5 tabular-nums">
                      {checkedInCount} <span className="text-[18px] text-[#75788C]">/ {activeSession.totalStudents}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11.5px] text-[#75788C]">四位签到口令</div>
                    <div className="font-mono-num text-[24px] font-bold tracking-[0.18em] text-[#5B4EE0]">4826</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[13px] text-[#66697E]">
                  <span>未签学生：{Math.max(0, activeSession.totalStudents - checkedInCount)} 人</span>
                  <button
                    type="button"
                    disabled={checkedInCount >= activeSession.totalStudents}
                    onClick={() => {
                      setExtraCheckins((n) => n + 1);
                      triggerToast('已收到补签记录，签到人数 +1');
                    }}
                    className="h-8.5 px-3.5 rounded-full bg-[#EFEDFB] text-[#5B4EE0] font-medium disabled:opacity-45 cursor-pointer"
                  >
                    模拟补签 +1
                  </button>
                </div>
              </div>
            )}

            {/* 3. RANDOM PICKER MODAL */}
            {activeModal === 'picker' && (
              <div className="space-y-5 text-center">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB] text-left">
                  <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">课堂随机选人</h3>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="py-6 rounded-[16px] bg-gradient-to-br from-[#F3F2FC] to-[#FAF5F0]">
                  <div className="text-[12px] text-[#7A7D92]">本次抽中发言同学</div>
                  <div className="teacher-editorial-serif text-[36px] font-semibold text-[#1A1D32] mt-2">
                    {pickedStudent || '林清晏'}
                  </div>
                  <div className="text-[12.5px] text-[#6A6D82] mt-1">{activeSession.label}</div>
                </div>
                <div className="flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRandomPick}
                    disabled={pickingAnim}
                    className="h-10 px-5 rounded-full bg-[#5B4EE0] hover:bg-[#4D40D0] text-white text-[13.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle size={14} />
                    <span>{pickingAnim ? '抽取中…' : '再抽一位'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 4. BUZZER MODAL */}
            {activeModal === 'buzzer' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">课堂抢答</h3>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-5 rounded-[16px] bg-[#FAF6F2] text-center space-y-2">
                  <Zap size={24} className="mx-auto text-[#D98D4F]" />
                  <div className="text-[14.5px] font-semibold text-[#1D2035]">
                    {buzzerWinner ? `首位抢答成功：${buzzerWinner}（0.84 秒）` : '准备开启本轮抢答'}
                  </div>
                  <p className="text-[12px] text-[#7D8094]">学生端手机将同步弹出抢答按钮</p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const winner = rosterNames[Math.floor(Math.random() * rosterNames.length)];
                      setBuzzerWinner(winner);
                      triggerToast(`${winner} 抢答成功！`);
                    }}
                    className="h-9.5 px-5 rounded-full bg-[#5B4EE0] hover:bg-[#4D40D0] text-white text-[13px] font-medium cursor-pointer"
                  >
                    {buzzerWinner ? '开启下一轮抢答' : '开始抢答'}
                  </button>
                </div>
              </div>
            )}

            {/* 5. POLL MODAL */}
            {activeModal === 'poll' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">随堂即时投票</h3>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="text-[14px] font-semibold text-[#1E2034]">
                  「含受控源戴维南等效电阻」是否需要再精讲一道真题？
                </div>
                <div className="space-y-2.5">
                  {['A. 需要，外加电源法易错', 'B. 已掌握，可直接做微测', 'C. 希望对比开路短路法'].map((opt, idx) => {
                    const total = pollVotes.reduce((a, b) => a + b, 0);
                    const pct = Math.round((pollVotes[idx] / Math.max(1, total)) * 100);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setPollVotes((prev) => prev.map((v, i) => (i === idx ? v + 1 : v)))
                        }
                        className="w-full text-left p-3 rounded-[12px] bg-[#F6F5FB] hover:bg-[#EFEDF9] cursor-pointer transition-colors"
                      >
                        <div className="flex justify-between text-[13px] text-[#22253A]">
                          <span>{opt}</span>
                          <span className="font-mono-num text-[#5B4EE0] font-semibold">
                            {pollVotes[idx]} 票 · {pct}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 rounded-full bg-white overflow-hidden">
                          <div className="h-full rounded-full bg-[#685CE8]" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. LIVE QUIZ SUBMISSIONS MODAL */}
            {activeModal === 'submissions' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <div>
                    <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">
                      戴维南等效微测 · 实时提交
                    </h3>
                    <p className="text-[12px] text-[#7D8094] mt-0.5">
                      已交 {submittedCount}/{activeSession.totalStudents} 人 · 平均正确率 82%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-2 max-h-[240px] overflow-y-auto">
                  {[
                    { name: '林清晏', time: '15:18', score: '100 分', note: '外加电源法推导规范' },
                    { name: '沈知行', time: '15:21', score: '92 分', note: '等效电阻方向符号已自纠' },
                    { name: '许嘉宁', time: '15:24', score: '88 分', note: '开路电压计算清晰' },
                    { name: '陈思远', time: '15:26', score: '68 分', note: '受控源误置零，建议课堂点拨' },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="px-3.5 py-2.5 rounded-[11px] bg-[#F7F6FB] flex items-center justify-between gap-2 text-[13px]"
                    >
                      <div>
                        <span className="font-semibold text-[#1D2035]">{row.name}</span>
                        <span className="text-[11.5px] text-[#83869A] ml-2 tabular-nums">{row.time}</span>
                        <div className="text-[11.5px] text-[#6B6E82] mt-0.5">{row.note}</div>
                      </div>
                      <span className="font-mono-num text-[12.5px] font-semibold text-[#5B4EE0] shrink-0">
                        {row.score}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExtraSubmissions((n) => n + 1);
                      triggerToast('收到 1 份新提交');
                    }}
                    className="text-[12.5px] text-[#696D82] hover:text-[#5B4EE0] cursor-pointer"
                  >
                    + 刷新最新提交
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('grading');
                    }}
                    className="h-9.5 px-4.5 rounded-full bg-[#5B4EE0] hover:bg-[#4D40D0] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>进入作业批阅中心</span>
                    <ArrowRight size={13.5} />
                  </button>
                </div>
              </div>
            )}

            {/* 7. ALL TOOLS & DAILY AI PATROL MODAL */}
            {activeModal === 'all_tools' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFECEB]">
                  <div>
                    <h3 className="teacher-editorial-serif text-[19px] font-semibold text-[#181B32]">全部教学工具</h3>
                    <p className="text-[12px] text-[#7D8094] mt-0.5">课堂互动 · 学情洞察 · 07:00 AI 教研巡检</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#7E8196] hover:bg-[#F4F2FA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('analytics');
                    }}
                    className="p-3 rounded-[12px] border border-[#EBE9F3] hover:border-[#CBC5EE] flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <BarChart3 size={16} className="text-[#5B4EE0] shrink-0" />
                    <div>
                      <div className="font-semibold text-[#1E2035]">学情洞察</div>
                      <div className="text-[11px] text-[#7D8094]">掌握率分布与预警</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('plaza');
                    }}
                    className="p-3 rounded-[12px] border border-[#EBE9F3] hover:border-[#CBC5EE] flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <MessagesSquare size={16} className="text-[#5B4EE0] shrink-0" />
                    <div>
                      <div className="font-semibold text-[#1E2035]">教研广场</div>
                      <div className="text-[11px] text-[#7D8094]">同行案例与讨论</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('grading');
                    }}
                    className="p-3 rounded-[12px] border border-[#EBE9F3] hover:border-[#CBC5EE] flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <FileText size={16} className="text-[#C47D38] shrink-0" />
                    <div>
                      <div className="font-semibold text-[#1E2035]">作业批阅</div>
                      <div className="text-[11px] text-[#7D8094]">{pendingGradingCount} 份待批阅</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onNavigate('classes');
                    }}
                    className="p-3 rounded-[12px] border border-[#EBE9F3] hover:border-[#CBC5EE] flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <Users size={16} className="text-[#38AD6E] shrink-0" />
                    <div>
                      <div className="font-semibold text-[#1E2035]">平行班联动</div>
                      <div className="text-[11px] text-[#7D8094]">{state.classes.length} 个班级进度</div>
                    </div>
                  </button>
                </div>

                {/* 07:00 AI Patrol Drafts Checklist */}
                <div className="pt-2 border-t border-[#EFECEB] space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[#75788C]">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={12} />
                      <span>07:00 AI 教研巡检建议（上次 {state.dailyRun.runTime}）</span>
                    </span>
                    <button
                      type="button"
                      onClick={onRerunDailyJob}
                      className="text-[#5B4EE0] inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <RefreshCw size={11} />
                      <span>重跑</span>
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                    {state.dailyRun.toolDrafts.map((draft) => {
                      const done = draft.status === 'approved';
                      return (
                        <button
                          key={draft.id}
                          type="button"
                          onClick={() => onApproveDraft(draft.id)}
                          className="w-full px-3 py-2 rounded-[10px] bg-[#F7F6FB] hover:bg-[#EFEDF9] flex items-center justify-between gap-2 text-left text-[12.5px] cursor-pointer"
                        >
                          <span className={done ? 'line-through text-[#8E91A4]' : 'text-[#22253A] font-medium'}>
                            {draft.title}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${
                              done ? 'bg-[#DEF1E7] text-[#2F8A56]' : 'bg-[#EFEDFB] text-[#5B4EE0]'
                            }`}
                          >
                            {done ? '已采用' : '待拍板'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
