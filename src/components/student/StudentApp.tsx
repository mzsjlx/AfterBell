import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Compass,
  Cpu,
  ExternalLink,
  FileText,
  Film,
  FlaskConical,
  Home,
  MessageCircleQuestion,
  MessageSquare,
  Plus,
  Presentation,
  Search,
  Send,
  Sparkles,
  ThumbsUp,
  User,
  X,
  Zap,
} from 'lucide-react';
import { AppState, QuestionCategory, QuestionItem, ResourceFileType } from '../../types';
import { evaluateVerificationAnswer, generateLifesaverGuide, generateTutorReply, preGradeSubmission } from '../../services/aiService';
import { AfterBellLogo } from '../ui/AfterBellBrand';
import {
  getResourceSquircleProps,
  Image3SparkleIcon,
  SquircleIcon,
  SquircleTone,
} from '../ui/IconTiles';
import {
  DimensionBar,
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

interface StudentAppProps {
  state: AppState;
  framed?: boolean;
  onSwitchRole?: () => void;
  onBackToLanding?: () => void;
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

type StudentMobileTab = 'home' | 'messages' | 'research' | 'profile' | 'qa';
const QUESTION_TYPES: ('全部' | QuestionCategory)[] = ['全部', '概念辨析', '计算求解', '实验现象', '考试真题'];

export const StudentApp: React.FC<StudentAppProps> = ({
  state,
  framed = false,
  onSwitchRole,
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
  const [tab, setTab] = useState<StudentMobileTab>('home');
  const [messagesOpen, setMessagesOpen] = useState(false);

  // Message inline reply state
  const [activeFriendId, setActiveFriendId] = useState<string>(state.friends[0]?.id || '');
  const [peerDraft, setPeerDraft] = useState('');

  // Sub-sheets
  const [sheet, setSheet] = useState<'courseware' | 'homework' | 'quiz' | 'tutor' | 'lifesaver' | null>(null);
  const [activeQuestIdx, setActiveQuestIdx] = useState(0);
  const [hwText, setHwText] = useState('');
  const [hwSubmitting, setHwSubmitting] = useState(false);
  const [pendingVerifySubId, setPendingVerifySubId] = useState<string | null>(null);
  const [verifyPrompt, setVerifyPrompt] = useState('');
  const [verifyAnswer, setVerifyAnswer] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const [tutorMsgs, setTutorMsgs] = useState(state.chatHistory);
  const [tutorInput, setTutorInput] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [lifesaverMd, setLifesaverMd] = useState('');
  const [lifesaverLoading, setLifesaverLoading] = useState(false);

  // Research tab filter
  const [labFilter, setLabFilter] = useState<'全部' | '仿真实验' | '实践案例' | '实验视频' | '项目预习'>('全部');

  // QA Plaza state (Search + 2-Row Classification + Clean Cards)
  const [qaSearch, setQaSearch] = useState('');
  const [qaKp, setQaKp] = useState<string>('all');
  const [qaType, setQaType] = useState<'全部' | QuestionCategory>('全部');
  const [qaSort, setQaSort] = useState<'hot' | 'latest' | 'unanswered'>('hot');
  const [detailQuestionId, setDetailQuestionId] = useState<string | null>(null);
  const [askModalOpen, setAskModalOpen] = useState(false);
  const [askTitle, setAskTitle] = useState('');
  const [askContent, setAskContent] = useState('');
  const [askKp, setAskKp] = useState(state.knowledgePoints[1]?.id || 'kp-thevenin');
  const [askType, setAskType] = useState<QuestionCategory>('概念辨析');
  const [askAnon, setAskAnon] = useState(true);

  const student = useMemo(
    () => state.students.find((s) => s.id === state.currentStudentId) || state.students[0],
    [state.students, state.currentStudentId]
  );

  const studentClass = useMemo(
    () => state.classes.find((c) => c.id === student.classId) || state.classes[0],
    [state.classes, student.classId]
  );

  const unreadBellCount = useMemo(
    () => state.friends.reduce((acc, f) => acc + f.unread, 0) + state.systemNotices.filter((n) => n.unread).length,
    [state.friends, state.systemNotices]
  );

  const studentMessageThreads = useMemo(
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
      if (q) {
        const hay = `${item.clusterTitle} ${item.content} ${item.questionType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (qaSort === 'hot') return [...list].sort((a, b) => b.upvotes - a.upvotes);
    return list;
  }, [state.questions, qaSearch, qaKp, qaType, qaSort]);

  const detailQuestion: QuestionItem | null = useMemo(
    () => state.questions.find((q) => q.id === detailQuestionId) || null,
    [state.questions, detailQuestionId]
  );

  const openLifesaver = async () => {
    setSheet('lifesaver');
    if (lifesaverMd) return;
    setLifesaverLoading(true);
    const md = await generateLifesaverGuide(student, state.knowledgePoints, state.aiConfig);
    setLifesaverMd(md);
    setLifesaverLoading(false);
  };

  const handleSubmitAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!askTitle.trim() || !askContent.trim()) return;
    onPostQuestion({
      kpId: askKp,
      questionType: askType,
      title: askTitle.trim(),
      content: askContent.trim(),
      isAnonymous: askAnon,
    });
    setQaKp(askKp);
    setQaType(askType);
    setAskTitle('');
    setAskContent('');
    setAskModalOpen(false);
  };

  const handleSendTutor = async () => {
    const q = tutorInput.trim();
    if (!q || tutorLoading) return;
    setTutorInput('');
    setTutorMsgs((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: q, timestamp: '刚刚' }]);
    setTutorLoading(true);
    const res = await generateTutorReply(q, student, state.knowledgePoints, state.aiConfig);
    setTutorLoading(false);
    setTutorMsgs((prev) => [
      ...prev,
      { id: `a-${Date.now()}`, role: 'assistant', content: res.reply, timestamp: '刚刚', suggestedKpId: res.matchedKpId },
    ]);
  };

  const handleHwSubmit = async () => {
    if (!hwText.trim() || hwSubmitting) return;
    const asg = state.assignments[0];
    setHwSubmitting(true);
    const res = await preGradeSubmission(hwText, asg.rubric, asg.title, state.aiConfig);
    setHwSubmitting(false);
    const newId = `sub-stu-${Date.now()}`;
    onSubmitHomework(asg.id, hwText, res);
    setPendingVerifySubId(newId);
    setVerifyPrompt(res.verificationQuestion);
    setVerifyFeedback(null);
    setHwText('');
  };

  const handleVerifyAnswer = async () => {
    if (!verifyAnswer.trim()) return;
    const res = await evaluateVerificationAnswer(verifyAnswer, state.aiConfig);
    setVerifyFeedback(res.feedback);
    if (res.passed && pendingVerifySubId) onPassVerification(pendingVerifySubId);
  };

  // Home global search & courseware 2-level folder state
  const [homeSearch, setHomeSearch] = useState('');
  const [coursewareFolder, setCoursewareFolder] = useState<ResourceFileType | null>(null);

  // Interactive Image-2 "今日小记" checklist state
  const [notesChecked, setNotesChecked] = useState<Record<string, boolean>>({
    n1: true,
    n2: true,
    n3: false,
    n4: false,
  });

  const dailyNotes = [
    { id: 'n1', label: '整理《电路原理》戴维南等效笔记' },
    { id: 'n2', label: '翻阅一阶三要素错题记忆卡' },
    { id: 'n3', label: '完成 2 道课后微测检验掌握度' },
    { id: 'n4', label: '提交本周 RC 过渡过程作业验真' },
  ];

  const checkedCount = Object.values(notesChecked).filter(Boolean).length;

  /* Exact Image 2 Horizontal Swipeable "课后延展" Cards */
  const extensionCards = [
    {
      tag: '电路原理',
      tagBg: 'rgba(108, 92, 231, 0.12)',
      tagColor: '#6C5CE7',
      title: '戴维南等效直觉',
      sub: '3 分钟图解 · 本节资料',
      onClick: () => setSheet('courseware'),
    },
    {
      tag: '同问广场',
      tagBg: 'rgba(226, 152, 88, 0.18)',
      tagColor: '#B87234',
      title: '高频错题与同问',
      sub: `${state.questions.length} 条热议讨论`,
      onClick: () => setTab('qa'),
    },
    {
      tag: '课后微测',
      tagBg: 'rgba(57, 142, 119, 0.14)',
      tagColor: '#398E77',
      title: '一阶电路微闯关',
      sub: '2 道微测 · 即刻验真',
      onClick: () => setSheet('quiz'),
    },
    {
      tag: '作业中心',
      tagBg: 'rgba(86, 120, 220, 0.15)',
      tagColor: '#5678DC',
      title: '10 秒作业验真',
      sub: 'RC 过渡过程实测',
      onClick: () => setSheet('homework'),
    },
    {
      tag: '考前急救',
      tagBg: 'rgba(200, 93, 111, 0.13)',
      tagColor: '#C85D6F',
      title: '专属错题急救单',
      sub: `${student.wrongKpIds.length} 簇错题定制`,
      onClick: openLifesaver,
    },
  ];

  const homeSearchHits = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return null;
    return {
      questions: state.questions.filter((item) => `${item.clusterTitle} ${item.content}`.toLowerCase().includes(q)).slice(0, 3),
      resources: state.resources
        .filter((r) => r.publishedToPlaza && `${r.name} ${r.chapter} ${r.fileType}`.toLowerCase().includes(q))
        .slice(0, 3),
      labs: state.labExperiments.filter((ex) => `${ex.title} ${ex.summary}`.toLowerCase().includes(q)).slice(0, 2),
    };
  }, [homeSearch, state.questions, state.resources, state.labExperiments]);

  /* 8 Core Student Product Entrances on Mobile Home (4x2 Tactile Icon Matrix!) */
  const studentCoreMatrix: {
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    tone: SquircleTone;
    badge?: string;
    onClick: () => void;
  }[] = [
    { label: 'AI 助教', icon: Image3SparkleIcon, tone: 'lavender', onClick: () => setSheet('tutor') },
    { label: '同问广场', icon: MessageCircleQuestion, tone: 'blue', badge: String(state.questions.length), onClick: () => setTab('qa') },
    { label: '课后微测', icon: CheckSquare, tone: 'mint', onClick: () => setSheet('quiz') },
    { label: '作业验真', icon: ClipboardList, tone: 'copper', onClick: () => setSheet('homework') },
    { label: '资料目录', icon: BookOpen, tone: 'amber', onClick: () => { setCoursewareFolder(null); setSheet('courseware'); } },
    { label: '电路仿真', icon: Cpu, tone: 'indigo', onClick: () => setTab('research') },
    { label: '考前急救', icon: Zap, tone: 'vermilion', onClick: openLifesaver },
    { label: '错题本', icon: Sparkles, tone: 'plum', badge: `${student.wrongKpIds.length}`, onClick: () => setTab('profile') },
  ];

  const shellCls = framed
    ? 'w-[388px] h-[min(776px,calc(100dvh-110px))] rounded-[46px] phone-frame overflow-hidden'
    : 'w-full max-w-[430px] min-h-dvh bg-white/55 backdrop-blur-2xl';

  const activeFriend = state.friends.find((f) => f.id === activeFriendId) || state.friends[0];

  return (
    <div className={`${shellCls} text-[var(--text-primary)] flex flex-col relative`}>
      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto no-scrollbar view-enter" key={tab}>
        {/* ==================== TAB 1: 首页 (完整产品主入口: 全局搜索 + 渐变Hero + 4x2核心功能矩阵 + 课后延展与今日小记!) ==================== */}
        {tab === 'home' && (
          <div className="min-h-full px-4.5 pt-3.5 pb-6 space-y-4 flex flex-col">
            {framed && (
              <div className="flex items-center justify-between px-1.5 text-[12px] font-semibold text-[var(--brand-ink)]/85">
                <span className="font-mono-num">9:41</span>
                <div className="w-[82px] h-[20px] rounded-full bg-white/75 border border-white shadow-inner" />
                <span className="text-[11px] font-mono-num opacity-70">5G</span>
              </div>
            )}

            {/* Top Bar: Logo + 铃后 | 第 12 周胶囊 + 通知铃铛 */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onBackToLanding}
                  title="返回产品官网"
                  className="cursor-pointer"
                >
                  <AfterBellLogo size={30} />
                </button>
                <span className="text-[17px] font-bold tracking-[0.04em] text-[var(--brand-ink)]">铃后</span>
              </div>

              <div className="flex items-center gap-1.5">
                {!framed && onSwitchRole && (
                  <button
                    type="button"
                    onClick={onSwitchRole}
                    className="h-8 px-2.5 rounded-full bg-white/85 text-[var(--accent)] text-[11px] font-semibold shadow-xs cursor-pointer"
                  >
                    切教师端
                  </button>
                )}
                {!framed && <InlineThemeSwitcher compact />}
                <span className="h-8 px-3 rounded-full bg-white/85 border border-white text-[11.5px] font-semibold text-[var(--accent)] shadow-[0_6px_16px_-8px_rgba(108,92,231,0.28)] inline-flex items-center whitespace-nowrap">
                  第 12 周
                </span>
                <button
                  type="button"
                  onClick={() => setMessagesOpen(true)}
                  aria-label="消息通知"
                  className="relative w-8.5 h-8.5 rounded-full bg-white/85 border border-white shadow-xs flex items-center justify-center text-[var(--brand-ink)] cursor-pointer shrink-0"
                >
                  <Bell size={15} strokeWidth={1.7} />
                  {unreadBellCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--danger)] ring-2 ring-white" />
                  )}
                </button>
              </div>
            </div>

            {/* NEW! Prominent Frosted Global Search Entry on Student Mobile Home */}
            <div className="relative">
              <div className="surface-recessed h-10 px-3.5 rounded-full flex items-center gap-2 bg-white/75">
                <Search size={14} className="text-[var(--accent)] shrink-0" />
                <input
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && homeSearch.trim()) {
                      setTutorInput(homeSearch.trim());
                      setSheet('tutor');
                      setHomeSearch('');
                    }
                  }}
                  placeholder="搜同问、知识点、课件，或问 AI 助教…"
                  className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
                />
                {homeSearch && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    onClick={() => setHomeSearch('')}
                    className="text-[var(--text-muted)] hover:text-[var(--brand-ink)] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {homeSearchHits && (
                <div className="mt-2 surface-elevated p-3 space-y-2 view-enter">
                  {homeSearchHits.questions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDetailQuestionId(item.id);
                        setTab('qa');
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)] truncate">同问 · {item.clusterTitle}</span>
                      <span className="text-[11px] text-[var(--accent)] shrink-0 ml-2">{item.upvotes}赞</span>
                    </button>
                  ))}
                  {homeSearchHits.resources.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setCoursewareFolder(res.fileType);
                        setSheet('courseware');
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)] truncate">资料 · {res.name}</span>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0 ml-2">{res.fileType}</span>
                    </button>
                  ))}
                  {homeSearchHits.labs.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        setTab('research');
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)] truncate">实验 · {ex.title}</span>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0 ml-2">{ex.kind}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setTutorInput(homeSearch.trim());
                      setSheet('tutor');
                      setHomeSearch('');
                    }}
                    className="w-full px-3 py-2 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-semibold flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">问铃后 AI 助教：「{homeSearch.trim()}」</span>
                    <ChevronRight size={13} className="shrink-0" />
                  </button>
                </div>
              )}
            </div>

            {/* Compact Rich Full-Bleed Purple -> Blue -> Sunrise Peach Hero Card */}
            <section className="afterbell-hero-banner px-5 py-4 text-white space-y-2.5">
              <svg
                aria-hidden="true"
                viewBox="0 0 260 140"
                fill="none"
                className="pointer-events-none absolute right-0 bottom-0 w-[195px] h-[120px] opacity-35"
              >
                <path d="M40 140 C85 74, 175 56, 260 82 L260 140 Z" fill="rgba(255,255,255,0.28)" />
                <path d="M95 140 C138 88, 200 76, 260 104" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" />
              </svg>

              <div className="relative z-10 space-y-1">
                <div className="text-[11px] font-medium text-white/85">
                  学习没有终点 · {student.name} · 过程预估 {student.predictedGrade} 分
                </div>
                <h1 className="text-[18.5px] font-bold tracking-[-0.01em] leading-snug">
                  铃声之后，求知仍在继续
                </h1>
              </div>

              <div className="relative z-10 flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setSheet('tutor')}
                  className="h-8.5 px-4.5 rounded-full bg-white text-[var(--brand-ink)] text-[12.5px] font-semibold shadow-md hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  问铃后
                </button>
                <button
                  type="button"
                  onClick={() => setSheet('quiz')}
                  className="h-8.5 px-4.5 rounded-full bg-white/24 hover:bg-white/34 backdrop-blur-md border border-white/40 text-white text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  去静修
                </button>
              </div>
            </section>

            {/* NEW! 4x2 Core Student Feature Icon Matrix (Full Product Entrances on Home!) */}
            <section className="surface-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">核心伴学功能</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">8 项直达</span>
              </div>

              <div className="grid grid-cols-4 gap-y-3.5 gap-x-1.5">
                {studentCoreMatrix.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div className="group-active:scale-95 group-hover:-translate-y-0.5 transition-transform">
                      <SquircleIcon icon={item.icon} tone={item.tone} size="md" badge={item.badge} />
                    </div>
                    <span className="text-[11px] font-medium text-[var(--brand-ink)] whitespace-nowrap">{item.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Horizontal Swipeable "课后延展" Carousel */}
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">课后延展</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">左右轻滑</span>
              </div>

              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x">
                {extensionCards.map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={card.onClick}
                    className="snap-start shrink-0 w-[156px] surface-card surface-card-interactive p-3.5 text-left space-y-2 cursor-pointer"
                  >
                    <span
                      className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: card.tagBg, color: card.tagColor }}
                    >
                      {card.tag}
                    </span>
                    <div>
                      <div className="text-[13.5px] font-bold text-[var(--brand-ink)] leading-snug truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">{card.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Interactive "今日小记" Card */}
            <section className="surface-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">今日小记</h2>
                </div>
                <span className="font-mono-num text-[12px] font-semibold text-[var(--accent)]">
                  {checkedCount}/{dailyNotes.length}
                </span>
              </div>

              <div className="space-y-2">
                {dailyNotes.slice(0, 3).map((item) => {
                  const done = !!notesChecked[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setNotesChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                      className={`w-full px-3 py-2 rounded-[13px] border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                        done
                          ? 'bg-white/48 border-white/65'
                          : 'bg-white/76 border-white/90 hover:bg-white'
                      }`}
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-[6px] flex items-center justify-center shrink-0 transition-colors ${
                          done ? 'bg-[var(--accent)] text-white' : 'bg-white border border-[var(--border-strong)]'
                        }`}
                      >
                        {done && <Check size={11} strokeWidth={2.6} />}
                      </span>
                      <span
                        className={`text-[12px] truncate ${
                          done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--brand-ink)] font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ==================== TAB 2: 消息 (Unified Messages + Quick Jump to 同问广场) ==================== */}
        {tab === 'messages' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-3.5 flex items-center justify-between">
              <div>
                <h1 className="text-[20px] font-bold">消息与互动</h1>
                <p className="text-[12px] text-[var(--text-secondary)]">师生私信 · 课程通知 · 同问讨论</p>
              </div>
              <button
                type="button"
                onClick={() => setTab('qa')}
                className="h-8 px-3 rounded-full bg-white text-[var(--accent)] text-[12px] font-medium shadow-xs cursor-pointer"
              >
                同问广场 ›
              </button>
            </header>

            <div className="p-4 space-y-3.5">
              {/* System Notices */}
              <div className="surface-card p-3.5 space-y-2">
                <div className="text-[12.5px] font-semibold text-[var(--text-secondary)]">课程与作业通知</div>
                {state.systemNotices.slice(0, 2).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onMarkNoticeRead(n.id)}
                    className="w-full p-2.5 rounded-[12px] bg-[var(--l4-recessed)]/70 flex items-start justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate">{n.title}</div>
                      <div className="text-[11.5px] text-[var(--text-secondary)] truncate mt-0.5">{n.summary}</div>
                    </div>
                    {n.unread && <span className="w-2 h-2 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />}
                  </button>
                ))}
              </div>

              {/* Friend / Teacher Chat Selector */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {state.friends.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFriendId(f.id)}
                    className={`h-8 px-3.5 rounded-full text-[12px] shrink-0 cursor-pointer transition-colors ${
                      activeFriend?.id === f.id
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>

              {activeFriend && (
                <div className="surface-card p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                    <div>
                      <div className="text-[14px] font-semibold">{activeFriend.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{activeFriend.subtitle}</div>
                    </div>
                    <StatusPill label={activeFriend.online ? '在线' : '离线'} tone={activeFriend.online ? 'positive' : 'neutral'} />
                  </div>
                  <div className="space-y-2 max-h-[210px] overflow-y-auto">
                    {activeFriend.messages.map((m) => (
                      <div key={m.id} className={m.sender === 'me' ? 'flex justify-end' : 'flex justify-start'}>
                        <div
                          className={`max-w-[82%] px-3 py-2 rounded-[13px] text-[12.5px] ${
                            m.sender === 'me'
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-[var(--l4-recessed)] text-[var(--text-primary)]'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input
                      value={peerDraft}
                      onChange={(e) => setPeerDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && peerDraft.trim()) {
                          onReplyMessage(activeFriend.id, peerDraft.trim());
                          setPeerDraft('');
                        }
                      }}
                      placeholder={`发消息给 ${activeFriend.name}…`}
                      className="surface-recessed flex-1 h-9 px-3 text-[12.5px] outline-none"
                    />
                    <SpecularButton
                      variant="primary"
                      size="sm"
                      disabled={!peerDraft.trim()}
                      onClick={() => {
                        onReplyMessage(activeFriend.id, peerDraft.trim());
                        setPeerDraft('');
                      }}
                    >
                      <Send size={13} />
                    </SpecularButton>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: 研学 ==================== */}
        {tab === 'research' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-3.5">
              <h1 className="text-[20px] font-bold">研学实践</h1>
              <p className="text-[12px] text-[var(--text-secondary)]">在线仿真示波器与实验室预约</p>
            </header>

            <div className="p-4 space-y-4">
              <section className="surface-card p-3.5">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[13.5px] font-semibold inline-flex items-center gap-1.5">
                    <Calendar size={14} className="text-[var(--accent)]" />
                    <span>实验室预约</span>
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">点击预约</span>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {state.labSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onBookLabSlot(slot.id)}
                      className={`shrink-0 w-[104px] rounded-[13px] p-2.5 border text-left cursor-pointer ${
                        slot.booked
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                          : 'bg-[var(--l4-recessed)] border-transparent'
                      }`}
                    >
                      <div className="flex justify-between text-[12px] font-semibold">
                        <span>{slot.dayLabel}</span>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{slot.dateNum}</span>
                      </div>
                      <div className="font-mono-num text-[10.5px] text-[var(--text-secondary)] mt-1">{slot.timeRange}</div>
                      <div className="mt-2">
                        <StatusPill label={slot.booked ? '已预约' : `余 ${slot.seatsLeft}`} tone={slot.booked ? 'accent' : 'neutral'} />
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {(['全部', '仿真实验', '实践案例', '实验视频', '项目预习'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLabFilter(k)}
                    className={`h-7 px-3 rounded-full text-[12px] shrink-0 cursor-pointer ${
                      labFilter === k
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {state.labExperiments
                  .filter((ex) => labFilter === '全部' || ex.kind === labFilter)
                  .map((ex) => (
                    <div key={ex.id} className="surface-card p-3.5 flex items-center gap-3">
                      <SquircleIcon icon={FlaskConical} tone={ex.externalUrl ? 'mint' : 'blue'} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[13.5px] font-semibold truncate">{ex.title}</h3>
                          {ex.externalUrl && (
                            <a
                              href={ex.externalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-[var(--accent)] font-medium"
                            >
                              <span>仿真</span>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                        <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">{ex.summary}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SUB-VIEW: 同问广场 (Search + 2-Row Classification + Inline 提问!) ==================== */}
        {tab === 'qa' && (
          <div className="relative">
            <div className="sticky top-0 z-10 header-wash bg-white/82 backdrop-blur-xl border-b border-[var(--border)] px-4 pt-4 pb-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setTab('home')}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--text-secondary)] cursor-pointer"
                >
                  <ArrowLeft size={15} />
                  <span>返回首页</span>
                </button>
                <span className="text-[15px] font-bold">同问广场</span>
                <span className="w-14" />
              </div>

              <div className="flex items-center gap-2">
                <RecessedSearchInput value={qaSearch} onChange={setQaSearch} placeholder="搜索同问问题关键词…" className="flex-1" />
                <button
                  type="button"
                  onClick={() => setAskModalOpen(true)}
                  className="h-9 px-3 rounded-[11px] specular-btn-primary text-[12.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>提问</span>
                </button>
              </div>

              {/* Row 1: Knowledge Points */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setQaKp('all')}
                  className={`h-7 px-2.5 rounded-full text-[11.5px] shrink-0 cursor-pointer ${
                    qaKp === 'all'
                      ? 'bg-[var(--accent)] text-white font-medium'
                      : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  全部
                </button>
                {state.knowledgePoints.map((kp) => (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() => setQaKp(kp.id)}
                    className={`h-7 px-2.5 rounded-full text-[11.5px] shrink-0 cursor-pointer ${
                      qaKp === kp.id
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {kp.shortLabel}
                  </button>
                ))}
              </div>

              {/* Row 2: Question Type */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {QUESTION_TYPES.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setQaType(tp)}
                    className={`h-6 px-2.5 rounded-[7px] text-[11px] shrink-0 cursor-pointer ${
                      qaType === tp
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-medium'
                        : 'bg-[var(--l4-recessed)] text-[var(--text-muted)]'
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-mono-num text-[var(--text-muted)]">{filteredQuestions.length} 条讨论</span>
                <div className="flex items-center gap-1">
                  {([
                    { key: 'hot', label: '最热' },
                    { key: 'latest', label: '最新' },
                    { key: 'unanswered', label: '待解答' },
                  ] as const).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setQaSort(s.key)}
                      className={`px-2 py-0.5 rounded-[6px] cursor-pointer ${
                        qaSort === s.key ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              {filteredQuestions.length === 0 ? (
                <EmptyState
                  title="没有找到相关问题"
                  description="换个关键词，或直接发起同问。"
                  action={
                    <SpecularButton variant="primary" size="sm" onClick={() => setAskModalOpen(true)}>
                      直接提问
                    </SpecularButton>
                  }
                />
              ) : (
                filteredQuestions.map((item) => {
                  const kp = state.knowledgePoints.find((k) => k.id === item.kpId);
                  return (
                    <article
                      key={item.id}
                      onClick={() => setDetailQuestionId(item.id)}
                      className="surface-card surface-card-interactive p-3.5 cursor-pointer"
                    >
                      <h3 className="text-[14px] font-semibold leading-snug line-clamp-2">{item.clusterTitle}</h3>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusPill label={kp?.shortLabel || ''} tone="neutral" />
                          <StatusPill label={item.questionType} tone="neutral" />
                          <StatusPill
                            label={item.status === 'teacher_answered' ? '已解决' : item.status === 'ai_answered' ? '有思路' : '待解答'}
                            tone={item.status === 'teacher_answered' ? 'positive' : item.status === 'ai_answered' ? 'warn' : 'accent'}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleUpvoteQuestion(item.id);
                          }}
                          className={`h-7 px-2 rounded-[8px] font-mono-num text-[11.5px] inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                            item.upvotedByMe ? 'bg-[var(--accent)] text-white' : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <ThumbsUp size={11} />
                          <span>{item.upvotes}</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: 我的 (错题本 + 掌握度) ==================== */}
        {tab === 'profile' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-[16px] bg-[var(--accent)] text-white font-bold text-[17px] flex items-center justify-center shadow-sm">
                    {student.name.slice(0, 1)}
                  </div>
                  <div>
                    <div className="text-[17px] font-bold">{student.name}</div>
                    <div className="text-[12px] text-[var(--text-secondary)]">{studentClass.name}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-num text-[22px] font-bold text-[var(--accent)]">{student.predictedGrade}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">过程预估</div>
                </div>
              </div>
            </header>

            <div className="p-4 space-y-4">
              <section className="surface-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14.5px] font-bold">错题本（按知识点聚类）</h2>
                  <span className="font-mono-num text-[11.5px] text-[var(--text-muted)]">{student.wrongKpIds.length} 簇</span>
                </div>
                {student.wrongKpIds.map((kpId) => {
                  const kp = state.knowledgePoints.find((k) => k.id === kpId);
                  if (!kp) return null;
                  return (
                    <div key={kp.id} className="bento-warm p-3.5 space-y-1">
                      <div className="flex justify-between text-[13px] font-semibold" style={{ color: 'var(--bento-warm-title)' }}>
                        <span>{kp.shortLabel}</span>
                        <span className="font-mono-num">{student.mastery[kp.id]}%</span>
                      </div>
                      <p className="text-[12px]" style={{ color: 'var(--bento-warm-sub)' }}>{kp.commonPitfall}</p>
                    </div>
                  );
                })}
              </section>

              <section className="surface-card p-4">
                <h2 className="text-[14.5px] font-bold mb-1">各章节掌握度</h2>
                <div className="divide-y divide-[var(--border)]">
                  {state.knowledgePoints.map((kp) => (
                    <DimensionBar
                      key={kp.id}
                      title={kp.shortLabel}
                      valueLabel={`${student.mastery[kp.id] ?? 0}%`}
                      percent={student.mastery[kp.id] ?? 0}
                    />
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Exact Image 2 Frosted Bottom Dock + Center Elevated Soft-Neumorphic AI Sparkle Orb */}
      <nav
        aria-label="学生端底部导航"
        className="shrink-0 h-[66px] bg-white/76 backdrop-blur-2xl border-t border-white/85 grid grid-cols-5 items-center pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_28px_-14px_rgba(68,60,142,0.16)] relative"
      >
        {[
          { key: 'home' as const, label: '首页', icon: Home },
          { key: 'messages' as const, label: '消息', icon: MessageSquare },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key || (tab === 'qa' && item.key === 'home');
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2 : 1.65} />
              <span className="text-[10.5px] leading-none">{item.label}</span>
            </button>
          );
        })}

        {/* Center Raised Floating Soft-Neumorphic AI Star Orb (Exact Image 2 Bottom Center!) */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setSheet('tutor')}
            aria-label="唤起铃后 AI 助教"
            className="floating-ai-orb -mt-7 w-[54px] h-[54px] rounded-full flex items-center justify-center cursor-pointer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <defs>
                <linearGradient id="orb-star-stu" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6C5CE7" />
                  <stop offset="52%" stopColor="#5EC4B6" />
                  <stop offset="100%" stopColor="#FFB86C" />
                </linearGradient>
              </defs>
              <path
                d="M12 2.5C12.9 7.8 16.2 11.1 21.5 12C16.2 12.9 12.9 16.2 12 21.5C11.1 16.2 7.8 12.9 2.5 12C7.8 11.1 11.1 7.8 12 2.5Z"
                fill="url(#orb-star-stu)"
              />
            </svg>
          </button>
        </div>

        {[
          { key: 'research' as const, label: '研学', icon: Compass },
          { key: 'profile' as const, label: '我的', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2 : 1.65} />
              <span className="text-[10.5px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Detail Question Sheet */}
      {detailQuestion && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setDetailQuestionId(null)}
              className="inline-flex items-center gap-1 text-[13px] text-[var(--text-secondary)] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>返回同问</span>
            </button>
            <StatusPill label={detailQuestion.questionType} tone="neutral" />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <h2 className="text-[16.5px] font-bold leading-snug">{detailQuestion.clusterTitle}</h2>
            <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">{detailQuestion.content}</p>
            <div className="bento-blue p-4 space-y-1.5">
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--bento-blue-title)' }}>AI 启发参考思路</div>
              <p className="text-[13px] leading-relaxed">{detailQuestion.aiDraftReply}</p>
            </div>
            {detailQuestion.officialReply && (
              <div className="bento-mint p-4 space-y-1.5">
                <div className="text-[12.5px] font-semibold" style={{ color: 'var(--bento-mint-title)' }}>教师权威解答</div>
                <p className="text-[13px] leading-relaxed">{detailQuestion.officialReply}</p>
              </div>
            )}
            <div className="flex gap-2">
              <SpecularButton
                variant={detailQuestion.studentConfirmed === 'understood' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => onConfirmQuestion(detailQuestion.id, 'understood')}
              >
                懂了
              </SpecularButton>
              <SpecularButton
                variant={detailQuestion.studentConfirmed === 'still_confused' ? 'danger' : 'secondary'}
                size="sm"
                onClick={() => onConfirmQuestion(detailQuestion.id, 'still_confused')}
              >
                还有点懵
              </SpecularButton>
            </div>
          </div>
        </div>
      )}

      {/* Ask Modal */}
      {askModalOpen && (
        <div className="absolute inset-0 z-40 bg-black/35 flex items-end" onClick={() => setAskModalOpen(false)}>
          <form
            onSubmit={handleSubmitAsk}
            onClick={(e) => e.stopPropagation()}
            className="surface-elevated view-enter w-full rounded-b-none rounded-t-[24px] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-bold">发起同问</h3>
              <button type="button" onClick={() => setAskModalOpen(false)} className="text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={askKp}
                onChange={(e) => setAskKp(e.target.value)}
                className="h-9 px-2.5 rounded-[10px] surface-recessed text-[12.5px] outline-none"
              >
                {state.knowledgePoints.map((kp) => (
                  <option key={kp.id} value={kp.id} className="bg-white">
                    {kp.shortLabel}
                  </option>
                ))}
              </select>
              <select
                required
                value={askType}
                onChange={(e) => setAskType(e.target.value as QuestionCategory)}
                className="h-9 px-2.5 rounded-[10px] surface-recessed text-[12.5px] outline-none"
              >
                {(['概念辨析', '计算求解', '实验现象', '考试真题'] as const).map((t) => (
                  <option key={t} value={t} className="bg-white">
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={askTitle}
              onChange={(e) => setAskTitle(e.target.value)}
              placeholder="一句话问题标题…"
              className="w-full h-9 px-3 rounded-[10px] surface-recessed text-[13px] outline-none"
            />
            <textarea
              required
              rows={3}
              value={askContent}
              onChange={(e) => setAskContent(e.target.value)}
              placeholder="补充你的推导步骤或困惑…"
              className="w-full p-3 rounded-[10px] surface-recessed text-[13px] outline-none"
            />
            <div className="flex items-center justify-between">
              <HardwareSwitch checked={askAnon} onChange={setAskAnon} label="匿名发布" size="sm" />
              <SpecularButton type="submit" variant="primary" size="sm">
                发布
              </SpecularButton>
            </div>
          </form>
        </div>
      )}

      {/* Home Tool Sub-Sheets */}
      {sheet && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="inline-flex items-center gap-1 text-[13px] text-[var(--text-secondary)] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">
              {sheet === 'tutor'
                ? 'AI 智能助教'
                : sheet === 'courseware'
                ? '本节资料'
                : sheet === 'homework'
                ? '作业中心'
                : sheet === 'quiz'
                ? '课后微测'
                : '考前急救单'}
            </span>
            <span className="w-10" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {sheet === 'tutor' && (
              <div className="flex flex-col h-full justify-between space-y-3">
                <div className="space-y-2.5">
                  {tutorMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-[15px] text-[13px] leading-relaxed whitespace-pre-line ${
                        m.role === 'user' ? 'bg-[var(--accent)] text-white ml-8' : 'surface-card'
                      }`}
                    >
                      {m.content}
                    </div>
                  ))}
                  {tutorLoading && <LatticeLoader label="正在引导拆解…" />}
                </div>
                <div className="flex gap-2 pt-2">
                  <input
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendTutor()}
                    placeholder="输入卡壳的电路步骤…"
                    className="surface-recessed flex-1 h-9 px-3 text-[13px] outline-none"
                  />
                  <SpecularButton variant="primary" size="sm" onClick={handleSendTutor} disabled={!tutorInput.trim()}>
                    <Send size={13} />
                  </SpecularButton>
                </div>
              </div>
            )}

            {sheet === 'courseware' && (() => {
              const stuFolders: { key: ResourceFileType; title: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; tone: SquircleTone }[] = [
                { key: 'PPT', title: '课程课件', icon: Presentation, tone: 'amber' },
                { key: 'PDF', title: '讲义真题', icon: FileText, tone: 'blue' },
                { key: '实践案例', title: '实验案例', icon: FlaskConical, tone: 'mint' },
                { key: '演示视频', title: '演示视频', icon: Film, tone: 'lavender' },
              ];
              const publicList = state.resources.filter((r) => r.publishedToPlaza);
              if (!coursewareFolder) {
                return (
                  <div className="grid grid-cols-2 gap-3.5 pt-1 view-enter">
                    {stuFolders.map((f) => {
                      const cnt = publicList.filter((r) => r.fileType === f.key).length;
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setCoursewareFolder(f.key)}
                          className="surface-card surface-card-interactive p-5 flex flex-col items-center text-center gap-3 cursor-pointer"
                        >
                          <SquircleIcon icon={f.icon} tone={f.tone} size="lg" />
                          <div>
                            <div className="text-[14px] font-bold text-[var(--brand-ink)]">{f.title}</div>
                            <div className="text-[11.5px] font-mono-num text-[var(--text-muted)] mt-0.5">{cnt} 份</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              }
              const folderFiles = publicList.filter((r) => r.fileType === coursewareFolder);
              return (
                <div className="space-y-3 view-enter">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setCoursewareFolder(null)}
                      className="h-8 px-3 rounded-full specular-btn-secondary text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft size={13} />
                      <span>返回目录</span>
                    </button>
                    <span className="text-[12.5px] font-semibold text-[var(--brand-ink)]">
                      {stuFolders.find((f) => f.key === coursewareFolder)?.title} ({folderFiles.length})
                    </span>
                  </div>
                  {folderFiles.map((r) => {
                    const sq = getResourceSquircleProps(r.fileType);
                    return (
                      <div key={r.id} className="surface-card p-3.5 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <SquircleIcon icon={sq.icon} tone={sq.tone} size="sm" />
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-[var(--brand-ink)] truncate">{r.name}</div>
                            <div className="text-[11.5px] text-[var(--text-muted)] font-mono-num whitespace-nowrap">
                              {r.chapter} · {r.sizeLabel}
                            </div>
                          </div>
                        </div>
                        <StatusPill label={r.fileType} tone="neutral" />
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {sheet === 'homework' && (
              <div className="space-y-3.5">
                <div className="bento-blue p-4 space-y-1.5">
                  <div className="font-bold text-[14.5px]" style={{ color: 'var(--bento-blue-title)' }}>
                    {state.assignments[0].title}
                  </div>
                  <p className="text-[12.5px]" style={{ color: 'var(--bento-blue-sub)' }}>
                    {state.assignments[0].description}
                  </p>
                </div>
                {!pendingVerifySubId ? (
                  <>
                    <textarea
                      rows={5}
                      value={hwText}
                      onChange={(e) => setHwText(e.target.value)}
                      placeholder="写下你的实验参数、63.2% 测点与误差原因…"
                      className="w-full p-3 rounded-[12px] surface-recessed text-[13px] outline-none"
                    />
                    <SpecularButton
                      variant="primary"
                      className="w-full"
                      disabled={!hwText.trim() || hwSubmitting}
                      onClick={handleHwSubmit}
                    >
                      {hwSubmitting ? <LatticeLoader label="AI 初审中…" /> : <span>提交并验真</span>}
                    </SpecularButton>
                  </>
                ) : (
                  <div className="surface-card p-4 space-y-3">
                    <div className="text-[13px] font-semibold text-[var(--accent)]">10 秒理解验真</div>
                    <p className="text-[13px]">{verifyPrompt}</p>
                    <input
                      value={verifyAnswer}
                      onChange={(e) => setVerifyAnswer(e.target.value)}
                      placeholder="用一句话回答依据…"
                      className="w-full h-9 px-3 rounded-[10px] surface-recessed text-[13px] outline-none"
                    />
                    <SpecularButton variant="primary" size="sm" onClick={handleVerifyAnswer}>
                      提交验真
                    </SpecularButton>
                    {verifyFeedback && (
                      <p className="text-[12px] text-[var(--positive)] flex items-center gap-1">
                        <StatusMark size={13} />
                        <span>{verifyFeedback}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {sheet === 'quiz' && (() => {
              const mq = state.microQuests[activeQuestIdx] || state.microQuests[0];
              return (
                <div className="space-y-3.5">
                  <div className="surface-card p-4 space-y-3">
                    <div className="text-[14.5px] font-bold">{mq.title}</div>
                    <p className="text-[13px]">{mq.question}</p>
                    <div className="space-y-2">
                      {mq.options.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => onCompleteQuest(mq.id, oi)}
                          className={`w-full text-left p-3 rounded-[11px] border text-[13px] cursor-pointer ${
                            mq.completed && oi === mq.correctIndex
                              ? 'bg-[var(--positive-soft)] border-[var(--positive-border)]'
                              : mq.selectedIndex === oi
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                              : 'bg-[var(--l4-recessed)] border-transparent'
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </button>
                      ))}
                    </div>
                    {mq.completed && <p className="text-[12px] text-[var(--text-secondary)]">解析：{mq.explanation}</p>}
                  </div>
                  <div className="flex justify-between">
                    <SpecularButton
                      variant="secondary"
                      size="sm"
                      disabled={activeQuestIdx === 0}
                      onClick={() => setActiveQuestIdx((i) => Math.max(0, i - 1))}
                    >
                      上一题
                    </SpecularButton>
                    <SpecularButton
                      variant="primary"
                      size="sm"
                      disabled={activeQuestIdx >= state.microQuests.length - 1}
                      onClick={() => setActiveQuestIdx((i) => Math.min(state.microQuests.length - 1, i + 1))}
                    >
                      下一题
                    </SpecularButton>
                  </div>
                </div>
              );
            })()}

            {sheet === 'lifesaver' && (
              <div className="surface-card p-4">
                {lifesaverLoading ? (
                  <LatticeLoader label="正在汇总你的个人错题…" />
                ) : (
                  <div className="text-[13px] leading-relaxed whitespace-pre-line">{lifesaverMd}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Messages Drawer */}
      <MessageCenterDrawer
        open={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        threads={studentMessageThreads}
        notices={state.systemNotices}
        onReplyThread={onReplyMessage}
        onMarkNoticeRead={onMarkNoticeRead}
        mode="student"
      />
    </div>
  );
};
