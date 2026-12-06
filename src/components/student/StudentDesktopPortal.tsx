import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  Compass,
  Cpu,
  ExternalLink,
  Flame,
  FlaskConical,
  Globe,
  Home,
  MessageCircleQuestion,
  Monitor,
  Play,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  ThumbsUp,
  X,
  Zap,
} from 'lucide-react';
import { AppState, QuestionCategory, QuestionItem } from '../../types';
import { evaluateVerificationAnswer, generateLifesaverGuide, generateTutorReply, preGradeSubmission } from '../../services/aiService';
import { AfterBellLockup } from '../ui/AfterBellBrand';
import {
  Image3SparkleIcon,
  SquircleIcon,
} from '../ui/IconTiles';
import { FocusRingWidget, WeeklyPillBarChart } from '../ui/LiquidCharts';
import {
  EmptyState,
  HardwareSwitch,
  InlineThemeSwitcher,
  LatticeLoader,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
} from '../ui/Primitives';
import { MessageCenterDrawer } from '../shared/MessageCenterDrawer';
import { ClassMaterials } from '../shared/ClassMaterials';

interface StudentDesktopPortalProps {
  state: AppState;
  onSwitchRole: () => void;
  onSwitchViewport: () => void;
  onBackToLanding: () => void;
  onToggleUpvoteQuestion: (id: string) => void;
  onPostQuestion: (payload: {
    kpId: string;
    questionType: QuestionCategory;
    title: string;
    content: string;
    isAnonymous: boolean;
  }) => void;
  onConfirmQuestion: (id: string, result: 'understood' | 'still_confused') => void;
  onCompleteQuest: (questId: string, selectedIndex: number) => void;
  onBookLabSlot: (slotId: string) => void;
  onSubmitHomework: (assignmentId: string, content: string, aiRes: Awaited<ReturnType<typeof preGradeSubmission>>) => void;
  onPassVerification: (submissionId: string) => void;
  onReplyMessage: (threadId: string, text: string) => void;
  onMarkNoticeRead: (noticeId: string) => void;
}

type StudentWebNav = 'home' | 'tutor' | 'research' | 'qa' | 'tasks';
const QUESTION_TYPES: ('全部' | QuestionCategory)[] = ['全部', '概念辨析', '计算求解', '实验现象', '考试真题'];

export const StudentDesktopPortal: React.FC<StudentDesktopPortalProps> = ({
  state,
  onSwitchRole,
  onSwitchViewport,
  onBackToLanding,
  onToggleUpvoteQuestion,
  onPostQuestion,
  onConfirmQuestion,
  onCompleteQuest,
  onBookLabSlot,
  onSubmitHomework,
  onPassVerification,
  onReplyMessage,
  onMarkNoticeRead,
}) => {
  const [nav, setNav] = useState<StudentWebNav>('home');
  const [messagesOpen, setMessagesOpen] = useState(false);

  // Tutor state
  const [tutorMsgs, setTutorMsgs] = useState(state.chatHistory);
  const [tutorInput, setTutorInput] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [lifesaverMd, setLifesaverMd] = useState('');
  const [lifesaverLoading, setLifesaverLoading] = useState(false);

  // QA Plaza
  const [qaSearch, setQaSearch] = useState('');
  const [qaKp, setQaKp] = useState<string>('all');
  const [qaType, setQaType] = useState<'全部' | QuestionCategory>('全部');
  const [qaSort, setQaSort] = useState<'hot' | 'latest' | 'unanswered'>('hot');
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionItem | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askTitle, setAskTitle] = useState('');
  const [askContent, setAskContent] = useState('');
  const [askKp, setAskKp] = useState(state.knowledgePoints[1]?.id || 'kp-thevenin');
  const [askType, setAskType] = useState<QuestionCategory>('概念辨析');
  const [askAnon, setAskAnon] = useState(true);

  // Homework & Quiz
  const [hwText, setHwText] = useState('');
  const [hwLoading, setHwLoading] = useState(false);
  const [verifySubId, setVerifySubId] = useState<string | null>(null);
  const [verifyPrompt, setVerifyPrompt] = useState('');
  const [verifyAns, setVerifyAns] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState('');

  const student = useMemo(
    () => state.students.find((s) => s.id === state.currentStudentId) || state.students[0],
    [state.students, state.currentStudentId]
  );
  const studentClass = useMemo(
    () => state.classes.find((c) => c.id === student.classId) || state.classes[0],
    [state.classes, student.classId]
  );

  const unreadCount = useMemo(
    () => state.friends.reduce((a, f) => a + f.unread, 0) + state.systemNotices.filter((n) => n.unread).length,
    [state.friends, state.systemNotices]
  );

  const studentThreads = useMemo(
    () =>
      state.friends.map((f) => ({
        id: f.id,
        studentId: f.id,
        studentName: f.name,
        major: f.subtitle,
        peerRole: (f.role === 'teacher' ? 'teacher' : 'student') as 'student' | 'teacher',
        unread: f.unread,
        unreplied: f.unread > 0,
        messages: f.messages.map((m) => ({
          id: m.id,
          sender: (m.sender === 'me' ? 'student' : 'teacher') as 'student' | 'teacher',
          text: m.text,
          time: m.time,
        })),
      })),
    [state.friends]
  );

  const filteredQuestions = useMemo(() => {
    const q = qaSearch.trim().toLowerCase();
    const list = state.questions.filter((item) => {
      if (qaKp !== 'all' && item.kpId !== qaKp) return false;
      if (qaType !== '全部' && item.questionType !== qaType) return false;
      if (qaSort === 'unanswered' && item.status === 'teacher_answered') return false;
      if (q && !`${item.clusterTitle} ${item.content} ${item.questionType}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return qaSort === 'hot' ? [...list].sort((a, b) => b.upvotes - a.upvotes) : list;
  }, [state.questions, qaSearch, qaKp, qaType, qaSort]);

  const sendTutor = async (preset?: string) => {
    const q = (preset ?? tutorInput).trim();
    if (!q || tutorLoading) return;
    setNav('tutor');
    setTutorInput('');
    setTutorMsgs((p) => [...p, { id: `u-${Date.now()}`, role: 'user', content: q, timestamp: '刚刚' }]);
    setTutorLoading(true);
    const res = await generateTutorReply(q, student, state.knowledgePoints, state.aiConfig);
    setTutorLoading(false);
    setTutorMsgs((p) => [
      ...p,
      { id: `a-${Date.now()}`, role: 'assistant', content: res.reply, timestamp: '刚刚', suggestedKpId: res.matchedKpId },
    ]);
  };

  const handleGenerateLifesaver = async () => {
    setNav('tutor');
    setLifesaverLoading(true);
    const md = await generateLifesaverGuide(student, state.knowledgePoints, state.aiConfig);
    setLifesaverMd(md);
    setLifesaverLoading(false);
  };

  const handleHwSubmit = async () => {
    if (!hwText.trim() || hwLoading) return;
    const asg = state.assignments[0];
    setHwLoading(true);
    const res = await preGradeSubmission(hwText, asg.rubric, asg.title, state.aiConfig);
    setHwLoading(false);
    const id = `sub-stu-${Date.now()}`;
    onSubmitHomework(asg.id, hwText, res);
    setVerifySubId(id);
    setVerifyPrompt(res.verificationQuestion);
    setHwText('');
  };

  const handleVerify = async () => {
    if (!verifyAns.trim()) return;
    const res = await evaluateVerificationAnswer(verifyAns, state.aiConfig);
    setVerifyFeedback(res.feedback);
    if (res.passed && verifySubId) onPassVerification(verifySubId);
  };

  // Interactive Student Daily Plan Checklist (Image 1 Right Card)
  const [planDone, setPlanDone] = useState<Record<string, boolean>>({
    p1: true,
    p2: false,
    p3: false,
    p4: false,
  });

  // 5 concise clean outline menus matching Image 1 Sidebar
  const navItems: { key: StudentWebNav; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
    { key: 'home', label: '学习概览', icon: Home },
    { key: 'tutor', label: '智能助教', icon: Image3SparkleIcon },
    { key: 'research', label: '研学实验', icon: Compass },
    { key: 'qa', label: '同问广场', icon: MessageCircleQuestion },
    { key: 'tasks', label: '作业微测', icon: ClipboardList },
  ];

  const studyPlans = [
    { id: 'p1', title: '复习戴维南等效电路例题', meta: '第 4 章 · 15 分钟', tag: '已完成', navTarget: 'tutor' as StudentWebNav },
    { id: 'p2', title: '完成 RC 暂态作业并 10 秒验真', meta: '作业中心 · 今日 22:00 截止', tag: '作业', navTarget: 'tasks' as StudentWebNav },
    { id: 'p3', title: '刷 2 道一阶三要素课后微测', meta: '微闯关 · 约 4 分钟', tag: '微测', navTarget: 'tasks' as StudentWebNav },
    { id: 'p4', title: '浏览同问广场受控源高频答疑', meta: '同问广场 · 18 人同问', tag: '同问', navTarget: 'qa' as StudentWebNav },
  ];

  const chapterBadges = [
    { bg: 'linear-gradient(135deg, #6C5CE7 0%, #8FA8FF 100%)', tag: '核心' },
    { bg: 'linear-gradient(135deg, #E2A16E 0%, #FFD9A8 100%)', tag: '重点' },
    { bg: 'linear-gradient(135deg, #4B9B82 0%, #8FD6BE 100%)', tag: '实验' },
  ];

  return (
    <div className="h-dvh w-full p-3.5 md:p-4 flex justify-center overflow-hidden">
      <div className="liquid-shell w-full max-w-[1440px] h-full flex overflow-hidden text-[var(--text-primary)]">
        {/* Left Translucent Glass Sidebar (Exact Image 1 Hierarchy + Bottom Full-Bleed Promo Card!) */}
        <aside
          style={{ background: 'var(--l0-rail)' }}
          className="w-[228px] shrink-0 border-r border-white/70 flex flex-col h-full backdrop-blur-2xl"
        >
          <div className="h-[72px] px-5 flex items-center">
            <button
              type="button"
              onClick={onBackToLanding}
              title="返回铃后产品官网"
              className="text-left cursor-pointer hover:opacity-85 transition-opacity min-w-0"
            >
              <AfterBellLockup size="sm" subtitle={state.opsConfig.courseTitle} />
            </button>
          </div>

          <nav className="flex-1 px-3 py-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = nav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setNav(item.key)}
                  className={`relative w-full h-10 px-3.5 rounded-[14px] flex items-center gap-2.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-white/90 text-[var(--accent)] font-semibold shadow-[0_8px_20px_-12px_rgba(108,92,231,0.34)] border border-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--brand-ink)] hover:bg-white/55 border border-transparent'
                  }`}
                >
                  {active && <span className="absolute left-1.5 top-2.5 bottom-2.5 w-[3px] rounded-full brand-gradient-bar" />}
                  <Icon size={16} strokeWidth={active ? 2 : 1.65} />
                  <span className="text-[13px]">{item.label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-[var(--border)] space-y-1">
              <button
                type="button"
                onClick={handleGenerateLifesaver}
                className="w-full h-9 px-3.5 rounded-[12px] flex items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--brand-ink)] hover:bg-white/55 transition-colors cursor-pointer"
              >
                <Zap size={15} className="text-[#c47d38]" />
                <span>考前急救单</span>
              </button>
              <button
                type="button"
                onClick={onBackToLanding}
                className="w-full h-9 px-3.5 rounded-[12px] flex items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-white/55 transition-colors cursor-pointer"
              >
                <Globe size={15} />
                <span>返回产品官网</span>
              </button>
            </div>
          </nav>

          {/* Image 1 Bottom Full-Bleed Gradient Companion Card */}
          <div className="p-3.5">
            <div className="afterbell-promo-card p-4 text-white space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13.5px] font-bold">铃后 · 伴学计划</span>
                <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-white/20">{student.predictedGrade}分</span>
              </div>
              <div className="text-[11px] text-white/85 leading-relaxed">
                {studentClass.name} · 第 12 周，定制 15 分钟错题急救清单
              </div>
              <button
                type="button"
                onClick={handleGenerateLifesaver}
                className="h-8 px-4 rounded-full bg-white text-[var(--brand-ink)] text-[11.5px] font-semibold shadow-sm hover:scale-[1.02] transition-transform cursor-pointer"
              >
                立即生成
              </button>
            </div>
          </div>
        </aside>

        {/* Main Frosted Column */}
        <div className="flex-1 min-w-0 flex flex-col bg-transparent">
          {/* Frosted Glass Top Bar (Explicit relative z-30) */}
          <header className="relative z-30 h-[66px] shrink-0 px-6 flex items-center justify-between gap-3 border-b border-white/65 surface-glass">
            <div className="flex items-center gap-2.5">
              <span className="text-[14px] font-semibold text-[var(--brand-ink)]">{studentClass.name}</span>
              <StatusPill label="第 12 周 · 正弦稳态" tone="accent" />
            </div>

            <div className="flex items-center gap-2">
              <InlineThemeSwitcher />

              <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px]">
                <button
                  type="button"
                  onClick={onSwitchRole}
                  className="h-7 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  教师端
                </button>
                <span className="h-7 px-3 rounded-full segmented-thumb text-[var(--brand-ink)] font-semibold inline-flex items-center">
                  学生端
                </span>
              </div>

              <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px]">
                <span className="h-7 px-3 rounded-full specular-btn-primary font-semibold inline-flex items-center gap-1.5">
                  <Monitor size={13} />
                  <span>网页端</span>
                </span>
                <button
                  type="button"
                  onClick={onSwitchViewport}
                  className="h-7 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Smartphone size={13} />
                  <span>手机端</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMessagesOpen(true)}
                aria-label="消息通知"
                className="relative h-9 w-9 rounded-full specular-btn-secondary flex items-center justify-center text-[var(--brand-ink)] cursor-pointer"
              >
                <Bell size={15} strokeWidth={1.7} />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--danger)] text-white font-mono-num text-[10px] flex items-center justify-center ring-2 ring-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          <main className="flex-1 px-6 py-5 overflow-y-auto view-enter" key={nav}>
          {nav === 'home' && (
            <div className="space-y-5">
              {/* Greeting Row (Exact Image 1!) */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div>
                  <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[var(--brand-ink)] leading-snug">
                    下午好，{student.name}
                  </h1>
                  <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    铃声之后，求知仍在继续 — 今天也一起探索吧
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendTutor();
                  }}
                  className="flex items-center gap-2 w-full md:w-auto"
                >
                  <div className="surface-recessed h-9.5 px-3.5 rounded-full flex items-center gap-2 flex-1 md:w-[300px]">
                    <Sparkles size={14} className="text-[var(--accent)] shrink-0" />
                    <input
                      value={tutorInput}
                      onChange={(e) => setTutorInput(e.target.value)}
                      placeholder="输入卡壳的电路题目或概念，问铃后助教…"
                      className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                  <button type="submit" className="h-9.5 px-4 rounded-full specular-btn-primary text-[12.5px] font-medium shrink-0 cursor-pointer">
                    提问
                  </button>
                </form>
              </div>

              {/* ROW 1: FULL-BLEED PURPLE -> BLUE -> WARM PEACH HERO BANNER (EXACT IMAGE 1!) */}
              <section className="afterbell-hero-banner px-7 py-6 flex items-center justify-between gap-6 text-white">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 420 180"
                  fill="none"
                  className="pointer-events-none absolute right-0 bottom-0 h-full w-[420px] opacity-35"
                >
                  <path d="M40 180 C110 85, 270 55, 420 110 L420 180 Z" fill="rgba(255,255,255,0.22)" />
                  <path d="M120 180 C190 105, 310 92, 420 140" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
                </svg>

                <div className="relative z-10 space-y-3 max-w-[600px]">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[11px] font-medium">
                    <span>继续学习 · 第四章 戴维南与诺顿等效</span>
                  </div>

                  <div>
                    <h2 className="text-[26px] font-bold tracking-[-0.015em] leading-snug">
                      铃声之后，求知仍在继续。
                    </h2>
                    <p className="text-[13px] text-white/85 mt-1">
                      Beyond the bell, learning goes on. · 下节课：{studentClass.nextLesson}（{studentClass.room}）
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setNav('tasks')}
                      className="h-10 px-5 rounded-full bg-white text-[var(--brand-ink)] text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-md hover:scale-[1.02] transition-transform cursor-pointer"
                    >
                      <Play size={12} className="fill-[var(--accent)] text-[var(--accent)]" />
                      <span>开始今日学习</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNav('tutor')}
                      className="h-10 px-4.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/38 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>问铃后助教</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                {/* Right Luminous Translucent Sphere (Exact Image 1!) */}
                <div className="relative z-10 hidden lg:flex items-center justify-center shrink-0 pr-3">
                  <div
                    className="w-[106px] h-[106px] rounded-full flex flex-col items-center justify-center text-center shadow-[0_18px_40px_-14px_rgba(35,41,77,0.22),inset_0_2px_4px_rgba(255,255,255,0.9)]"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.72) 55%, rgba(255,217,168,0.55) 100%)',
                      border: '1.5px solid rgba(255,255,255,0.88)',
                    }}
                  >
                    <span className="font-mono-num text-[24px] font-bold text-[var(--brand-ink)] leading-none">
                      {student.predictedGrade}
                    </span>
                    <span className="text-[10.5px] font-medium text-[var(--text-secondary)] mt-1">过程预估分</span>
                  </div>
                </div>
              </section>

              {/* ROW 2: 4-COLUMN MELODIFY FROSTED KPI CARDS (EXACT IMAGE 1!) */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    icon: Clock,
                    bg: 'rgba(108, 92, 231, 0.13)',
                    color: '#6C5CE7',
                    badge: '+12%',
                    badgeCls: 'text-[#398e77] bg-[#398e77]/12',
                    value: '2.5',
                    unit: '小时',
                    label: '今日学习时长',
                    onClick: () => setNav('tasks'),
                  },
                  {
                    icon: Flame,
                    bg: 'rgba(226, 152, 88, 0.16)',
                    color: '#C47D38',
                    badge: '持续中',
                    badgeCls: 'text-[#c47d38] bg-[#ffd9a8]/55',
                    value: '14',
                    unit: '天',
                    label: '连续求知打卡',
                    onClick: () => setNav('research'),
                  },
                  {
                    icon: BookOpen,
                    bg: 'rgba(86, 120, 220, 0.14)',
                    color: '#5678DC',
                    badge: '第 12 周',
                    badgeCls: 'text-[#5678dc] bg-[#8fa8ff]/25',
                    value: `${studentClass.weekProgress}`,
                    unit: '%',
                    label: '当前课程进度',
                    onClick: () => setNav('research'),
                  },
                  {
                    icon: Sparkles,
                    bg: 'rgba(57, 142, 119, 0.14)',
                    color: '#398E77',
                    badge: 'AI 聚类',
                    badgeCls: 'text-[#6c5ce7] bg-[#6c5ce7]/12',
                    value: `${student.wrongKpIds.length}`,
                    unit: '簇',
                    label: '待攻克错题簇',
                    onClick: () => setNav('tutor'),
                  },
                ].map((c) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      onClick={c.onClick}
                      className="melodify-glass melodify-glass-hover p-4.5 text-left flex flex-col justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="w-8.5 h-8.5 rounded-[11px] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: c.bg, color: c.color }}
                        >
                          <Icon size={16} strokeWidth={1.8} />
                        </span>
                        <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${c.badgeCls}`}>
                          {c.badge}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-mono-num text-[24px] font-bold text-[var(--brand-ink)] leading-none">{c.value}</span>
                          <span className="text-[12px] font-medium text-[var(--text-secondary)]">{c.unit}</span>
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] mt-1">{c.label}</div>
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* ROW 3: 60% / 40% EDITORIAL FROSTED SPLIT (继续学习 + 今日计划 — EXACT IMAGE 1!) */}
              <section className="grid grid-cols-12 gap-5 items-stretch">
                {/* Left 7: 继续学习 (Spacious Horizontal Chapter Progress Rows) */}
                <div className="col-span-12 lg:col-span-7 surface-card p-6 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="melodify-bar" />
                      <h2 className="text-[15.5px] font-bold text-[var(--brand-ink)]">继续学习</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNav('research')}
                      className="text-[12px] font-medium text-[var(--accent)] inline-flex items-center gap-0.5 cursor-pointer hover:underline"
                    >
                      <span>查看全部</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {state.knowledgePoints.slice(0, 3).map((kp, idx) => {
                      const pct = student.mastery[kp.id] ?? 68;
                      const badge = chapterBadges[idx % chapterBadges.length];
                      return (
                        <div
                          key={kp.id}
                          onClick={() => setNav('tutor')}
                          className="p-3.5 rounded-[18px] bg-white/58 hover:bg-white/88 border border-white/80 transition-all flex items-center gap-3.5 cursor-pointer"
                        >
                          <div
                            className="w-11 h-11 rounded-[14px] text-white text-[12px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                            style={{ background: badge.bg }}
                          >
                            {badge.tag}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[14px] font-semibold text-[var(--brand-ink)] truncate">
                                {kp.chapter} · {kp.title}
                              </span>
                              <span className="font-mono-num text-[11.5px] font-semibold text-[var(--accent)] shrink-0">
                                {pct}%
                              </span>
                            </div>
                            <div className="text-[11.5px] text-[var(--text-muted)] truncate mt-0.5">{kp.keyTakeaway}</div>
                            <div className="mt-2 h-[5px] w-full rounded-full bg-[var(--l4-recessed)] overflow-hidden">
                              <div className="h-full rounded-full brand-gradient-bar" style={{ width: `${pct}%` }} />
                            </div>
                          </div>

                          <span className="w-8 h-8 rounded-full bg-white/80 border border-white flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                            <ChevronRight size={14} />
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Student Shortcuts Strip */}
                  <div className="pt-2 border-t border-[var(--border)] flex items-center gap-2 flex-wrap">
                    {[
                      { label: '同问广场', icon: MessageCircleQuestion, onClick: () => setNav('qa') },
                      { label: '电路仿真', icon: Cpu, onClick: () => setNav('research') },
                      { label: '作业微测', icon: ClipboardList, onClick: () => setNav('tasks') },
                      { label: '考前急救', icon: Zap, onClick: handleGenerateLifesaver },
                    ].map((s) => {
                      const Icon = s.icon;
                      return (
                        <button
                          key={s.label}
                          type="button"
                          onClick={s.onClick}
                          className="h-8 px-3 rounded-full bg-white/65 hover:bg-white border border-white/85 text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Icon size={13} className="text-[var(--accent)]" />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right 5: 今日计划 (Exact Image 1 Checklist Card!) */}
                <div className="col-span-12 lg:col-span-5 surface-card p-6 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="melodify-bar" />
                      <h2 className="text-[15.5px] font-bold text-[var(--brand-ink)]">今日计划</h2>
                    </div>
                    <span className="font-mono-num text-[12px] font-semibold text-[var(--accent)]">
                      {Object.values(planDone).filter(Boolean).length}/{studyPlans.length}
                    </span>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {studyPlans.map((item) => {
                      const checked = !!planDone[item.id];
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-[16px] border flex items-center justify-between gap-2.5 transition-all ${
                            checked ? 'bg-white/45 border-white/60' : 'bg-white/72 border-white/88 hover:bg-white/95'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setPlanDone((p) => ({ ...p, [item.id]: !p[item.id] }))}
                            className="flex items-start gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-[7px] flex items-center justify-center shrink-0 transition-colors ${
                                checked ? 'bg-[var(--accent)] text-white shadow-xs' : 'bg-white border border-[var(--border-strong)]'
                              }`}
                            >
                              {checked && <Check size={12} strokeWidth={2.5} />}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`text-[13px] font-semibold truncate ${
                                  checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--brand-ink)]'
                                }`}
                              >
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{item.meta}</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setNav(item.navTarget)}
                            className="shrink-0 text-[10.5px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                          >
                            {item.tag}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* ROW 4: 60% / 40% BOTTOM PILL BAR TREND + INTERACTIVE 25:00 FOCUS RING (EXACT IMAGE 1!) */}
              <section className="grid grid-cols-12 gap-5 items-stretch">
                <div className="col-span-12 lg:col-span-7">
                  <WeeklyPillBarChart title="本周学习趋势" subtitle="近 7 天自习" />
                </div>
                <div className="col-span-12 lg:col-span-5">
                  <FocusRingWidget
                    mode="student"
                    title="专注模式"
                    subtitle="开启 25 分钟沉浸式课后自习"
                    primaryMetric="25:00"
                    ctaLabel="开始专注"
                  />
                </div>
              </section>
            </div>
          )}

          {nav === 'tutor' && (
            <div className="grid grid-cols-12 gap-5">
              <div className="col-span-8 surface-card flex flex-col h-[calc(100dvh-130px)] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
                  <span className="font-semibold text-[15px]">苏格拉底启发式 AI 助教</span>
                  <div className="flex gap-2">
                    {['戴维南受控源怎么算', '换路瞬间电容电流会跃变吗'].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendTutor(q)}
                        className="h-7 px-3 rounded-full bg-[var(--l4-recessed)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                  {tutorMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={
                        m.role === 'user'
                          ? 'flex justify-end'
                          : 'rounded-[15px] bg-[var(--l4-recessed)]/65 p-4 text-[13.5px] leading-relaxed whitespace-pre-line'
                      }
                    >
                      {m.role === 'user' ? (
                        <div className="max-w-[70%] rounded-[14px] px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-contrast)] text-[13.5px]">
                          {m.content}
                        </div>
                      ) : (
                        m.content
                      )}
                    </div>
                  ))}
                  {tutorLoading && <LatticeLoader label="AI 助教正在拆解引导步骤…" />}
                </div>
                <div className="p-4 border-t border-[var(--border)] flex gap-2">
                  <input
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendTutor()}
                    placeholder="输入你已列出的方程或卡壳位置…"
                    className="surface-recessed flex-1 h-10 px-4 text-[13.5px] outline-none"
                  />
                  <SpecularButton variant="primary" onClick={() => sendTutor()} disabled={!tutorInput.trim() || tutorLoading}>
                    发送
                  </SpecularButton>
                </div>
              </div>

              <div className="col-span-4 surface-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold">个人考前急救单</h2>
                  <SpecularButton variant="secondary" size="sm" onClick={handleGenerateLifesaver}>
                    重新生成
                  </SpecularButton>
                </div>
                {lifesaverLoading ? (
                  <LatticeLoader label="正在结合你的错题生成…" />
                ) : lifesaverMd ? (
                  <div className="text-[13px] leading-relaxed whitespace-pre-line">{lifesaverMd}</div>
                ) : (
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    点击「重新生成」，基于你的 {student.wrongKpIds.length} 处错题簇定制 15 分钟复习清单。
                  </p>
                )}
              </div>
            </div>
          )}

          {nav === 'research' && (
            <div className="space-y-5">
              <h1 className="text-[22px] font-semibold">研学与在线仿真实验</h1>
              <ClassMaterials items={state.resources}/>
              <div className="grid grid-cols-3 gap-4">
                {state.labExperiments.map((ex) => (
                  <div key={ex.id} className="surface-card surface-card-interactive p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <SquircleIcon icon={FlaskConical} tone={ex.externalUrl ? 'copper' : 'indigo'} size="lg" />
                      <StatusPill label={ex.externalUrl ? '外部仿真' : ex.kind} tone={ex.externalUrl ? 'accent' : 'neutral'} />
                    </div>
                    <div>
                      <h2 className="text-[15px] font-semibold">{ex.title}</h2>
                      <p className="text-[12.5px] text-[var(--text-secondary)] mt-1">{ex.summary}</p>
                    </div>
                    <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-[12px]">
                      <span className="text-[var(--text-muted)]">{ex.duration}</span>
                      {ex.externalUrl ? (
                        <a
                          href={ex.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--accent)] font-medium inline-flex items-center gap-1"
                        >
                          <span>打开仿真台</span>
                          <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span className="text-[var(--text-secondary)]">站内资源</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {nav === 'qa' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h1 className="text-[22px] font-semibold">同问讨论广场</h1>
                  <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    按知识点与问题类型快速检索，点击卡片查看 AI 参考思路与教师解答
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <RecessedSearchInput value={qaSearch} onChange={setQaSearch} placeholder="快速搜索问题关键词…" className="w-[260px]" />
                  <SpecularButton variant="primary" size="sm" onClick={() => setAskOpen(true)}>
                    <Plus size={14} />
                    <span>发起同问</span>
                  </SpecularButton>
                </div>
              </div>

              {/* 2-Row Classification Chips */}
              <div className="surface-card p-4 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12px] text-[var(--text-muted)] mr-1">知识点</span>
                  <button
                    type="button"
                    onClick={() => setQaKp('all')}
                    className={`h-7 px-3 rounded-full text-[12px] cursor-pointer ${
                      qaKp === 'all' ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-medium' : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                    }`}
                  >
                    全部
                  </button>
                  {state.knowledgePoints.map((kp) => (
                    <button
                      key={kp.id}
                      type="button"
                      onClick={() => setQaKp(kp.id)}
                      className={`h-7 px-3 rounded-full text-[12px] cursor-pointer ${
                        qaKp === kp.id ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-medium' : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {kp.shortLabel}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-[var(--border)]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[12px] text-[var(--text-muted)] mr-1">类型</span>
                    {QUESTION_TYPES.map((tp) => (
                      <button
                        key={tp}
                        type="button"
                        onClick={() => setQaType(tp)}
                        className={`h-7 px-3 rounded-[8px] text-[12px] cursor-pointer ${
                          qaType === tp
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-medium'
                            : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {tp}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px]">
                    {([
                      { key: 'hot', label: '最热' },
                      { key: 'latest', label: '最新' },
                      { key: 'unanswered', label: '待解答' },
                    ] as const).map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setQaSort(s.key)}
                        className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                          qaSort === s.key ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Minimalist 3-Column Question Cards */}
              {filteredQuestions.length === 0 ? (
                <EmptyState title="没有找到匹配问题" description="试试换个关键词或直接提问。" />
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  {filteredQuestions.map((item) => {
                    const kp = state.knowledgePoints.find((k) => k.id === item.kpId);
                    return (
                      <article
                        key={item.id}
                        onClick={() => setSelectedQuestion(item)}
                        className="surface-card surface-card-interactive p-4 flex flex-col justify-between gap-3 cursor-pointer"
                      >
                        <h3 className="text-[14.5px] font-semibold leading-snug line-clamp-2">{item.clusterTitle}</h3>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusPill label={kp?.shortLabel || ''} tone="neutral" />
                            <StatusPill label={item.questionType} tone="neutral" />
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleUpvoteQuestion(item.id);
                            }}
                            className={`h-7 px-2.5 rounded-[8px] font-mono-num text-[12px] inline-flex items-center gap-1 cursor-pointer ${
                              item.upvotedByMe ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : 'bg-[var(--l4-recessed)]'
                            }`}
                          >
                            <ThumbsUp size={12} />
                            <span>{item.upvotes}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {nav === 'tasks' && (
            <div className="grid grid-cols-12 gap-5">
              <div className="col-span-6 surface-card p-5 space-y-4">
                <h2 className="text-[16px] font-semibold">课后作业提交 · {state.assignments[0].title}</h2>
                <p className="text-[13px] text-[var(--text-secondary)]">{state.assignments[0].description}</p>
                {!verifySubId ? (
                  <>
                    <textarea
                      rows={5}
                      value={hwText}
                      onChange={(e) => setHwText(e.target.value)}
                      placeholder="写出你的电阻/电容参数、63.2% 测点时间常数与误差分析…"
                      className="w-full p-3.5 rounded-[12px] surface-recessed text-[13.5px] outline-none"
                    />
                    <SpecularButton variant="primary" onClick={handleHwSubmit} disabled={!hwText.trim() || hwLoading}>
                      {hwLoading ? <LatticeLoader label="AI 初审中…" /> : <span>提交作业并验真</span>}
                    </SpecularButton>
                  </>
                ) : (
                  <div className="p-4 rounded-[14px] bg-[var(--accent-soft)] border border-[var(--accent-border)] space-y-3">
                    <div className="text-[13px] font-semibold text-[var(--accent)]">10 秒理解验真</div>
                    <p className="text-[13.5px]">{verifyPrompt}</p>
                    <div className="flex gap-2">
                      <input
                        value={verifyAns}
                        onChange={(e) => setVerifyAns(e.target.value)}
                        placeholder="用一句话写出物理依据…"
                        className="surface-recessed flex-1 h-9 px-3 text-[13px] outline-none"
                      />
                      <SpecularButton variant="primary" size="sm" onClick={handleVerify}>
                        验真
                      </SpecularButton>
                    </div>
                    {verifyFeedback && (
                      <div className="text-[12.5px] text-[var(--positive)] flex items-center gap-1.5">
                        <StatusMark size={14} />
                        <span>{verifyFeedback}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="col-span-6 surface-card p-5 space-y-4">
                <h2 className="text-[16px] font-semibold">随堂自测微闯关</h2>
                <div className="space-y-3">
                  {state.microQuests.slice(0, 3).map((mq) => (
                    <div key={mq.id} className="p-3.5 rounded-[14px] bg-[var(--l4-recessed)] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[13.5px]">{mq.title}</span>
                        <StatusPill label={mq.completed ? '已完成' : '2 分钟'} tone={mq.completed ? 'positive' : 'accent'} />
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">{mq.question}</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {mq.options.map((opt, oi) => (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => onCompleteQuest(mq.id, oi)}
                            className={`text-left px-2.5 py-2 rounded-[9px] text-[12px] border cursor-pointer ${
                              mq.completed && oi === mq.correctIndex
                                ? 'bg-[var(--positive-soft)] border-[var(--positive-border)]'
                                : mq.selectedIndex === oi
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                                : 'bg-[var(--l1-surface)] border-[var(--border)]'
                            }`}
                          >
                            {String.fromCharCode(65 + oi)}. {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
        </div>
      </div>

      {/* Question Detail Drawer */}
      {selectedQuestion && (
        <div className="fixed inset-0 z-50 bg-black/45 flex justify-end" onClick={() => setSelectedQuestion(null)}>
          <div className="surface-elevated view-enter w-[460px] h-full rounded-none rounded-l-[20px] p-6 space-y-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <StatusPill label={selectedQuestion.questionType} tone="accent" />
              <button type="button" onClick={() => setSelectedQuestion(null)} className="text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <h2 className="text-[18px] font-semibold leading-snug">{selectedQuestion.clusterTitle}</h2>
            <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">{selectedQuestion.content}</p>
            <div className="p-4 rounded-[14px] bg-[var(--l4-recessed)] space-y-1.5">
              <div className="text-[12.5px] font-semibold text-[var(--accent)]">AI 启发参考思路</div>
              <p className="text-[13px] leading-relaxed">{selectedQuestion.aiDraftReply}</p>
            </div>
            {selectedQuestion.officialReply && (
              <div className="p-4 rounded-[14px] bg-[var(--positive-soft)] border border-[var(--positive-border)] space-y-1.5">
                <div className="text-[12.5px] font-semibold text-[var(--positive)]">教师权威解答</div>
                <p className="text-[13px] leading-relaxed">{selectedQuestion.officialReply}</p>
              </div>
            )}
            <div className="flex gap-2">
              <SpecularButton variant="primary" size="sm" onClick={() => onConfirmQuestion(selectedQuestion.id, 'understood')}>
                懂了
              </SpecularButton>
              <SpecularButton variant="secondary" size="sm" onClick={() => onConfirmQuestion(selectedQuestion.id, 'still_confused')}>
                还有点懵
              </SpecularButton>
            </div>
          </div>
        </div>
      )}

      {/* Ask Modal */}
      {askOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={() => setAskOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!askTitle.trim() || !askContent.trim()) return;
              onPostQuestion({ kpId: askKp, questionType: askType, title: askTitle.trim(), content: askContent.trim(), isAnonymous: askAnon });
              setAskTitle('');
              setAskContent('');
              setAskOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="surface-elevated view-enter w-full max-w-[460px] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-semibold">发起同问</h3>
              <button type="button" onClick={() => setAskOpen(false)} className="text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select value={askKp} onChange={(e) => setAskKp(e.target.value)} className="h-9 px-3 rounded-[10px] surface-recessed text-[13px] outline-none">
                {state.knowledgePoints.map((k) => (
                  <option key={k.id} value={k.id} className="bg-[var(--l2-elevated)]">{k.shortLabel}</option>
                ))}
              </select>
              <select value={askType} onChange={(e) => setAskType(e.target.value as QuestionCategory)} className="h-9 px-3 rounded-[10px] surface-recessed text-[13px] outline-none">
                {(['概念辨析', '计算求解', '实验现象', '考试真题'] as const).map((t) => (
                  <option key={t} value={t} className="bg-[var(--l2-elevated)]">{t}</option>
                ))}
              </select>
            </div>
            <input required value={askTitle} onChange={(e) => setAskTitle(e.target.value)} placeholder="一句话问题标题…" className="w-full h-10 px-3.5 rounded-[10px] surface-recessed text-[13px] outline-none" />
            <textarea required rows={3} value={askContent} onChange={(e) => setAskContent(e.target.value)} placeholder="描述你的推导步骤或困惑…" className="w-full p-3.5 rounded-[10px] surface-recessed text-[13px] outline-none" />
            <div className="flex items-center justify-between">
              <HardwareSwitch checked={askAnon} onChange={setAskAnon} label="匿名发布" size="sm" />
              <SpecularButton type="submit" variant="primary" size="sm">发布问题</SpecularButton>
            </div>
          </form>
        </div>
      )}

      <MessageCenterDrawer
        open={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        threads={studentThreads}
        notices={state.systemNotices}
        onReplyThread={onReplyMessage}
        onMarkNoticeRead={onMarkNoticeRead}
        mode="student"
      />
    </div>
  );
};
