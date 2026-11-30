import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  Flame,
  Home,
  Info,
  Loader2,
  MessageCircle,
  PlayCircle,
  Search,
  Send,
  Settings,
  Sparkles,
  ThumbsUp,
  User,
  UserPlus,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  evaluateVerificationAnswer,
  generateLifesaverGuide,
  generateTutorReply,
  preGradeSubmission,
} from '../services/aiService';
import { AppState, Submission, TutorPersona } from '../types';
import {
  IconBubbleCluster,
  IconCircuitTask,
  IconFormulaWave,
  IconLabReport,
  IconMentorCore,
  IconOrbitalMastery,
  IconPrismSpark,
  IconPulseQuiz,
  IconResonanceCoil,
  IconTargetFocus,
} from './BespokeIcons';
import { GroupHeader, MinimalSwitch, StatusDot } from './MinimalWidgets';

export type StudentTab = 'home' | 'messages' | 'study' | 'profile';

type SubPage =
  | null
  | { type: 'quizzes' }
  | { type: 'assignments_hub' }
  | { type: 'assignment_detail'; assignmentId: string }
  | { type: 'submission_history' }
  | { type: 'mastery' }
  | { type: 'qa' }
  | { type: 'lifesaver' }
  | { type: 'tutor' }
  | { type: 'formulas' }
  | { type: 'weak_focus' }
  | { type: 'sim_lab' }
  | { type: 'course_materials' }
  | { type: 'lab_booking' }
  | { type: 'chat'; friendId: string }
  | { type: 'add_friend' }
  | { type: 'preferences' }
  | { type: 'course_info' };

const KP_SHORT_MAP: Record<string, string> = {
  'kp-kcl': '基尔霍夫',
  'kp-thevenin': '戴维南',
  'kp-node': '节点网孔',
  'kp-transient': '一阶暂态',
  'kp-phasor': '正弦相量',
  'kp-resonance': '谐振三相',
};

const BOTTOM_TABS: { key: StudentTab; label: string; icon: (active: boolean) => React.ReactNode }[] = [
  {
    key: 'home',
    label: '首页',
    icon: (a) => (
      <Home
        className={`w-[20px] h-[20px] transition-colors ${a ? 'stroke-[2.1] text-[#3F48CC] fill-[#3F48CC]/14' : 'stroke-[1.7] text-[#8690A4]'}`}
      />
    ),
  },
  {
    key: 'messages',
    label: '消息',
    icon: (a) => (
      <MessageCircle
        className={`w-[20px] h-[20px] transition-colors ${a ? 'stroke-[2.1] text-[#3F48CC] fill-[#3F48CC]/14' : 'stroke-[1.7] text-[#8690A4]'}`}
      />
    ),
  },
  {
    key: 'study',
    label: '研学',
    icon: (a) => (
      <Compass
        className={`w-[20px] h-[20px] transition-transform duration-300 ${a ? 'stroke-[2.1] text-[#3F48CC] fill-[#3F48CC]/14 rotate-[18deg]' : 'stroke-[1.7] text-[#8690A4]'}`}
      />
    ),
  },
  {
    key: 'profile',
    label: '我的',
    icon: (a) => (
      <User
        className={`w-[20px] h-[20px] transition-colors ${a ? 'stroke-[2.1] text-[#3F48CC] fill-[#3F48CC]/14' : 'stroke-[1.7] text-[#8690A4]'}`}
      />
    ),
  },
];

interface StudentSimulatorProps {
  state: AppState;
  activeTab: StudentTab;
  onChangeTab: (tab: StudentTab) => void;
  onSelectStudent: (studentId: string) => void;
  onExitSimulator: () => void;
  onCompleteQuest: (questId: string, selectedIndex: number, isCorrect: boolean) => void;
  onAddChatMessages: (userText: string, aiText: string, kpId?: string) => void;
  onChangePersona: (persona: TutorPersona) => void;
  onCreateSubmission: (sub: Submission) => void;
  onVerifySubmission: (subId: string, passed: boolean) => void;
  onUpvoteQuestion: (qId: string) => void;
  onAskQuestion: (kpId: string, content: string, isAnonymous: boolean) => void;
  onConfirmQuestionStatus: (qId: string, status: 'understood' | 'still_confused') => void;
  onMarkFriendRead: (friendId: string) => void;
  onSendPeerMessage: (friendId: string, text: string) => void;
  onRespondFriendRequest: (reqId: string, accept: boolean) => void;
  onAddClassmateFriend: (name: string, major: string) => void;
  showToast: (msg: string) => void;
}

export const StudentPortal: React.FC<StudentSimulatorProps> = ({
  state,
  activeTab,
  onChangeTab,
  onSelectStudent,
  onExitSimulator,
  onCompleteQuest,
  onAddChatMessages,
  onChangePersona,
  onCreateSubmission,
  onVerifySubmission,
  onUpvoteQuestion,
  onAskQuestion,
  onConfirmQuestionStatus,
  onMarkFriendRead,
  onSendPeerMessage,
  onRespondFriendRequest,
  onAddClassmateFriend,
  showToast,
}) => {
  const student = state.students.find((s) => s.id === state.currentStudentId) || state.students[0];
  const { knowledgePoints, microQuests, assignments, submissions, questions, chatHistory, aiConfig, opsConfig, friends, friendRequests } = state;

  // Navigation stack (Level-1 tabs -> Level-2 / Level-3 pages)
  const [navStack, setNavStack] = useState<Exclude<SubPage, null>[]>([]);
  const currentSubPage: SubPage = navStack.length > 0 ? navStack[navStack.length - 1] : null;

  const pushPage = (page: Exclude<SubPage, null>) => setNavStack((s) => [...s, page]);
  const popPage = () => setNavStack((s) => s.slice(0, -1));
  const switchTab = (tab: StudentTab) => {
    setNavStack([]);
    onChangeTab(tab);
  };

  // Quiz state
  const [openDone, setOpenDone] = useState(false);
  const [activeQuestId, setActiveQuestId] = useState<string | null>(microQuests.find((q) => !q.completed)?.id || null);
  const [draftChoice, setDraftChoice] = useState<Record<string, number>>({});

  // Lifesaver state
  const [lifesaverLoading, setLifesaverLoading] = useState(false);
  const [lifesaverText, setLifesaverText] = useState('');

  // AI Tutor state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const tutorEndRef = useRef<HTMLDivElement>(null);

  // Assignment detail + 10s verification state
  const [submissionText, setSubmissionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeVerifySub, setActiveVerifySub] = useState<Submission | null>(null);
  const [verifyAnswer, setVerifyAnswer] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ passed: boolean; feedback: string } | null>(null);

  // Q&A state
  const [newQKpId, setNewQKpId] = useState(knowledgePoints[1]?.id || knowledgePoints[0].id);
  const [newQContent, setNewQContent] = useState('');
  const [newQAnon, setNewQAnon] = useState(true);
  const [expandedQId, setExpandedQId] = useState<string | null>(questions[0]?.id || null);

  // Messages / Friends state
  const [msgSearch, setMsgSearch] = useState('');
  const [peerInput, setPeerInput] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const peerEndRef = useRef<HTMLDivElement>(null);

  // Local profile preference toggles
  const [remindDaily, setRemindDaily] = useState(true);
  const [verifyHint, setVerifyHint] = useState(true);

  const pendingQuests = useMemo(() => microQuests.filter((q) => !q.completed), [microQuests]);
  const doneQuests = useMemo(() => microQuests.filter((q) => q.completed), [microQuests]);
  const mySubmissions = useMemo(() => submissions.filter((s) => s.studentId === student.id), [submissions, student.id]);
  const weakKps = useMemo(() => knowledgePoints.filter((kp) => student.wrongKpIds.includes(kp.id)), [knowledgePoints, student.wrongKpIds]);
  const publicResources = useMemo(() => state.resources.filter((r) => r.publishedToPlaza), [state.resources]);
  const hotQuestion = useMemo(
    () => [...questions].sort((a, b) => b.upvotes - a.upvotes)[0],
    [questions]
  );
  const nextQuest = pendingQuests[0];
  const latestVideo = useMemo(
    () => publicResources.find((r) => r.category === 'video') || publicResources[0],
    [publicResources]
  );
  const pendingRequests = useMemo(() => friendRequests.filter((r) => r.status === 'pending'), [friendRequests]);
  const totalUnread = useMemo(
    () => friends.reduce((sum, f) => sum + f.unread, 0) + pendingRequests.length,
    [friends, pendingRequests.length]
  );

  const filteredFriends = useMemo(() => {
    const q = msgSearch.trim();
    if (!q) return friends;
    return friends.filter((f) => f.name.includes(q) || f.subtitle.includes(q));
  }, [friends, msgSearch]);

  const discoverableClassmates = useMemo(() => {
    const q = friendSearch.trim();
    return state.students
      .filter((s) => s.id !== student.id && !friends.some((f) => f.name === s.name))
      .filter((s) => !q || s.name.includes(q) || s.major.includes(q) || s.studentNo.includes(q));
  }, [state.students, student.id, friends, friendSearch]);

  const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

  const openLifesaverPage = async () => {
    pushPage({ type: 'lifesaver' });
    setLifesaverLoading(true);
    const md = await generateLifesaverGuide(student, knowledgePoints, aiConfig);
    setLifesaverText(md);
    setLifesaverLoading(false);
  };

  const handleSendTutor = async (preset?: string) => {
    const text = (preset ?? chatInput).trim();
    if (!text || chatSending) return;
    setChatInput('');
    setChatSending(true);
    const { reply, matchedKpId } = await generateTutorReply(text, student, knowledgePoints, aiConfig);
    onAddChatMessages(text, reply, matchedKpId);
    setChatSending(false);
    setTimeout(() => tutorEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  const handleSubmitAssignment = async (assignmentId: string) => {
    const asg = assignments.find((a) => a.id === assignmentId);
    if (!asg || !submissionText.trim() || submitting) return;
    setSubmitting(true);
    const res = await preGradeSubmission(submissionText, asg.rubric, asg.title, aiConfig);
    const sub: Submission = {
      id: `sub-${Date.now()}`,
      assignmentId: asg.id,
      studentId: student.id,
      studentName: student.name,
      studentNo: student.studentNo,
      content: submissionText.trim(),
      submittedAt: '刚刚',
      aiScore: res.aiScore,
      aiSummary: res.aiSummary,
      aiStrengths: res.aiStrengths,
      aiGaps: res.aiGaps,
      aiFlag: res.aiFlag,
      aiFlagReason: res.aiFlagReason,
      status: 'pending_review',
      verificationQuestion: res.verificationQuestion,
      verificationPassed: !state.opsConfig.automation.antiCopyVerify,
    };
    onCreateSubmission(sub);
    setSubmitting(false);
    setSubmissionText('');
    if (state.opsConfig.automation.antiCopyVerify) {
      setActiveVerifySub(sub);
      setVerifyAnswer('');
      setVerifyFeedback(null);
    } else {
      showToast(`已提交，初评 ${sub.aiScore} 分`);
    }
  };

  const handleVerify = async () => {
    if (!activeVerifySub || !verifyAnswer.trim() || verifying) return;
    setVerifying(true);
    const res = await evaluateVerificationAnswer(verifyAnswer, aiConfig);
    setVerifyFeedback(res);
    setVerifying(false);
    if (res.passed) {
      onVerifySubmission(activeVerifySub.id, true);
      showToast('验真通过');
    }
  };

  const getSubPageTitle = (page: Exclude<SubPage, null>): string => {
    switch (page.type) {
      case 'quizzes':
        return '课后微测';
      case 'assignments_hub':
        return '作业中心';
      case 'assignment_detail':
        return assignments.find((a) => a.id === page.assignmentId)?.title || '作业详情';
      case 'submission_history':
        return '提交记录';
      case 'mastery':
        return '错题记录';
      case 'qa':
        return '同问广场';
      case 'lifesaver':
        return '考前急救单';
      case 'tutor':
        return '智能助教';
      case 'formulas':
        return '电路速查';
      case 'weak_focus':
        return '薄弱巩固';
      case 'sim_lab':
        return '外部仿真实验';
      case 'course_materials':
        return '课程资料与视频';
      case 'lab_booking':
        return '项目预习与预约';
      case 'chat':
        return friends.find((f) => f.id === page.friendId)?.name || '好友对话';
      case 'add_friend':
        return '添加好友';
      case 'preferences':
        return '提醒与偏好';
      case 'course_info':
        return '课程信息';
    }
  };

  return (
    <div className="relative w-full h-screen flex flex-col items-center justify-between overflow-hidden">
      {/* Glacier ambient backdrop */}
      <div className="fixed inset-0 pointer-events-none ambient-field -z-10" aria-hidden="true" />

      {/* Top Desktop Simulator Bar */}
      <div className="w-full px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0 z-20">
        <button
          type="button"
          onClick={onExitSimulator}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] glacial-card-subtle text-[12.5px] font-medium text-[#141928] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>返回教师端</span>
        </button>

        <div className="flex items-center gap-2 text-[12px]">
          <span className="hidden sm:inline text-[#5C6A80]">学生手机端模拟</span>
          <select
            value={student.id}
            onChange={(e) => {
              onSelectStudent(e.target.value);
              setNavStack([]);
            }}
            aria-label="切换模拟学生"
            className="rounded-[9px] glacial-card-subtle px-2.5 py-1.5 text-[12px] font-medium text-[#141928] outline-none cursor-pointer"
          >
            {state.students.map((s) => (
              <option key={s.id} value={s.id}>
                视角：{s.name}（{s.major}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Shipped-App Phone Simulator Frame on Desktop / Native Fullscreen on Phones */}
      <div className="flex-1 w-full flex items-center justify-center sm:px-4 sm:pb-5 min-h-0">
        <div className="w-full h-full sm:w-[396px] sm:h-[min(820px,100%)] sm:rounded-[46px] sm:p-[10px] sm:student-phone-bezel flex flex-col overflow-hidden">
          <div className="relative w-full h-full sm:rounded-[37px] student-app flex flex-col overflow-hidden sm:border sm:border-[#E5E8F0]">
            {/* Desktop Simulated Status Bar */}
            <div className="hidden sm:flex items-center justify-between px-6 pt-3 pb-1 text-[11px] font-semibold text-[#181A24] shrink-0 select-none">
              <span className="tabular">{nowStr}</span>
              <div className="w-20 h-[18px] rounded-full bg-[#181A24]" />
              <div className="flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 stroke-[2]" />
                <div className="w-5 h-2.5 rounded-[3px] border border-[#181A24]/75 p-[1.5px] flex items-center">
                  <div className="w-full h-full rounded-[1px] bg-[#181A24]" />
                </div>
              </div>
            </div>

            {/* DYNAMIC HEADER: Level-2 Back Bar OR Level-1 Brand Header */}
            {currentSubPage ? (
              <header className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 bg-white/90 border-b border-[#ECEEF3]">
                <button
                  type="button"
                  onClick={popPage}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[9px] text-[13px] font-medium text-[#181A24] hover:bg-[#F3F4F8] transition-colors cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-4 h-4 stroke-[2]" />
                  <span>返回</span>
                </button>
                <span className="text-[14.5px] font-semibold text-[#181A24] truncate">
                  {getSubPageTitle(currentSubPage)}
                </span>
                <div className="w-12 shrink-0" />
              </header>
            ) : (
              <header className="px-4 pt-2.5 pb-2 flex items-center justify-between gap-2 shrink-0">
                {activeTab === 'home' && (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* 「铃后」 Independent Brand Emblem */}
                      <div className="relative w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#3F48CC] to-[#5B63E3] text-white flex items-center justify-center shrink-0 shadow-[0_4px_10px_-3px_rgba(63,72,204,0.45)]">
                        <Bell className="w-4 h-4 stroke-[2]" />
                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#F26A3E] border-2 border-[#F5F6FA]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#3F48CC] tracking-wide">铃后</span>
                          <span className="text-[11px] text-[#98A0B2]">·</span>
                          <span className="text-[11px] text-[#646D82] truncate">{opsConfig.courseTitle}</span>
                        </div>
                        <div className="text-[17px] font-bold tracking-tight text-[#181A24] leading-tight truncate">
                          你好，{student.name}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchTab('messages')}
                      aria-label="查看消息"
                      className="relative w-9 h-9 rounded-full bg-white border border-[#EAECEF] flex items-center justify-center text-[#2E3548] shadow-[0_1px_4px_rgba(17,24,39,0.05)] cursor-pointer shrink-0"
                    >
                      <Bell className="w-4 h-4 stroke-[1.8]" />
                      {totalUnread > 0 && (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F26A3E] ring-2 ring-white" />
                      )}
                    </button>
                  </>
                )}
                {activeTab === 'messages' && (
                  <>
                    <div className="text-[18px] font-bold tracking-tight text-[#181A24]">消息</div>
                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'add_friend' })}
                      className="bento-card relative inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#EAECEF] text-[12px] font-medium text-[#181A24] cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#3F48CC]" />
                      <span>加好友</span>
                      {pendingRequests.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F26A3E]" />
                      )}
                    </button>
                  </>
                )}
                {activeTab === 'study' && (
                  <div className="flex items-center justify-between w-full">
                    <div>
                      <div className="text-[11px] font-medium text-[#3F48CC]">铃后 · 理实结合</div>
                      <div className="text-[18px] font-bold tracking-tight text-[#181A24] leading-tight">研学空间</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#EEF0FF] text-[#3F48CC] text-[11px] font-medium">
                      {opsConfig.courseTitle}
                    </span>
                  </div>
                )}
                {activeTab === 'profile' && (
                  <div className="text-[18px] font-bold tracking-tight text-[#181A24]">我的</div>
                )}
              </header>
            )}

            {/* SCROLLABLE MOBILE BODY */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4 min-h-0">
              {/* ================================================================= */}
              {/* TAB 1 · 首页 (70% Minimal Modern AI + 30% Brand Vitality & Density) */}
              {/* ================================================================= */}
              {!currentSubPage && activeTab === 'home' && (
                <div className="space-y-3 pt-1">
                  {/* 1. BRAND HERO ANCHOR: Current Lesson + Embedded Pure-Number Pulse */}
                  <div className="student-hero-card rounded-[20px] p-4 space-y-3.5">
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/18 text-[11px] font-medium text-white">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FFB088]" />
                        正在学习 · 第四章
                      </span>
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'sim_lab' })}
                        className="inline-flex items-center gap-0.5 text-[11px] text-white/85 hover:text-white cursor-pointer"
                      >
                        <span>下节：一阶暂态</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="relative z-10">
                      <div className="text-[18px] font-bold tracking-tight text-white leading-snug">
                        戴维南与诺顿等效
                      </div>
                      <div className="text-[12px] text-white/78 mt-0.5">
                        含受控源单口网络 · 外加测试电源法推导
                      </div>
                    </div>

                    {/* Integrated Pure-Number Pulse Row (Saves an entire redundant card!) */}
                    <div className="relative z-10 grid grid-cols-3 gap-2 pt-0.5 tabular">
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'quizzes' })}
                        className="rounded-[12px] bg-white/14 hover:bg-white/20 py-2 px-2 text-center transition-colors cursor-pointer"
                      >
                        <div className="text-[17px] font-bold text-white leading-none">{pendingQuests.length}</div>
                        <div className="text-[10.5px] text-white/80 mt-1">待做微测</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'assignments_hub' })}
                        className="rounded-[12px] bg-white/14 hover:bg-white/20 py-2 px-2 text-center transition-colors cursor-pointer"
                      >
                        <div className="text-[17px] font-bold text-white leading-none">{assignments.length}</div>
                        <div className="text-[10.5px] text-white/80 mt-1">课后作业</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'mastery' })}
                        className="rounded-[12px] bg-white/14 hover:bg-white/20 py-2 px-2 text-center transition-colors cursor-pointer"
                      >
                        <div className="text-[17px] font-bold text-white leading-none">{weakKps.length}</div>
                        <div className="text-[10.5px] text-white/80 mt-1">待固错点</div>
                      </button>
                    </div>
                  </div>

                  {/* 2. COMPACT 4-ICON FUNCTIONAL QUICK BAR (Crisp Colorful Icons, Zero Bloat) */}
                  <div className="bg-white border border-[#EAECEF] rounded-[16px] px-2 py-2.5 grid grid-cols-4 gap-1 shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)]">
                    {[
                      {
                        label: '本节资料',
                        icon: <BookOpen className="w-[17px] h-[17px]" />,
                        bg: 'bg-[#EEF0FF] text-[#3F48CC]',
                        onClick: () => pushPage({ type: 'course_materials' }),
                      },
                      {
                        label: '电路仿真',
                        icon: <Cpu className="w-[17px] h-[17px]" />,
                        bg: 'bg-[#FFF1EC] text-[#E85D2A]',
                        onClick: () => pushPage({ type: 'sim_lab' }),
                      },
                      {
                        label: '智能助教',
                        icon: <Sparkles className="w-[17px] h-[17px]" />,
                        bg: 'bg-[#F3EEFF] text-[#734AE8]',
                        onClick: () => pushPage({ type: 'tutor' }),
                      },
                      {
                        label: '考前急救',
                        icon: <Zap className="w-[17px] h-[17px]" />,
                        bg: 'bg-[#FEF6E6] text-[#C87814]',
                        onClick: openLifesaverPage,
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        className="bento-card flex flex-col items-center justify-center gap-1.5 py-1 rounded-[12px] hover:bg-[#F7F8FC] cursor-pointer"
                      >
                        <span className={`w-9 h-9 rounded-[11px] flex items-center justify-center ${item.bg}`}>
                          {item.icon}
                        </span>
                        <span className="text-[11px] font-medium text-[#2C3346]">{item.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* 3. ASYMMETRIC DIFFERENTIATED BENTO GRID (Primary Tall Left + 2 Compact Right) */}
                  <div className="grid grid-cols-12 gap-2.5">
                    {/* Left Featured Primary Card: 课后微测 (Shows Real Next Quest Preview!) */}
                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'quizzes' })}
                      className="bento-card col-span-6 student-tint-indigo rounded-[18px] p-3.5 flex flex-col justify-between min-h-[164px] text-left cursor-pointer"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="w-8 h-8 rounded-[10px] bg-[#3F48CC] text-white flex items-center justify-center shadow-[0_4px_10px_-3px_rgba(63,72,204,0.45)]">
                            <ClipboardList className="w-4 h-4" />
                          </span>
                          {pendingQuests.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FFF1EC] text-[#E85D2A] text-[10.5px] font-semibold tabular">
                              {pendingQuests.length} 题待做
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="text-[15px] font-bold text-[#181A24]">课后微测</div>
                          <p className="text-[11.5px] text-[#565E73] leading-snug mt-1 line-clamp-2">
                            {nextQuest ? `下一题：${nextQuest.title}` : '本周微测已全部完成'}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#3F48CC] text-white text-[11px] font-medium">
                          <span>{nextQuest ? '立即自测' : '回顾错题'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </button>

                    {/* Right Stacked 2 Compact Differentiated Cards */}
                    <div className="col-span-6 flex flex-col gap-2.5">
                      {/* Top Compact Card: 作业中心 */}
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'assignments_hub' })}
                        className="bento-card flex-1 bg-white border border-[#EAECEF] rounded-[16px] p-3 flex flex-col justify-between text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded-[7px] bg-[#EEF0FF] text-[#3F48CC] flex items-center justify-center">
                              <FileText className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[13.5px] font-bold text-[#181A24]">作业中心</span>
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#98A0B2]" />
                        </div>
                        <div className="mt-1.5">
                          <div className="text-[11px] text-[#646D82] truncate">
                            {assignments[0]?.title.slice(0, 10)}…
                          </div>
                          <div className="text-[10.5px] font-medium text-[#3F48CC] mt-0.5 tabular">
                            {assignments.length} 项任务 · {assignments[0]?.deadline || '周日截止'}
                          </div>
                        </div>
                      </button>

                      {/* Bottom Compact Card: 错题本 (Displays Actual Weak KP Chips!) */}
                      <button
                        type="button"
                        onClick={() => pushPage({ type: 'mastery' })}
                        className="bento-card flex-1 bg-white border border-[#EAECEF] rounded-[16px] p-3 flex flex-col justify-between text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded-[7px] bg-[#FFF1EC] text-[#E85D2A] flex items-center justify-center">
                              <Flame className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[13.5px] font-bold text-[#181A24]">错题本</span>
                          </span>
                          {weakKps.length > 0 && (
                            <span className="text-[11px] font-semibold text-[#E85D2A] tabular">{weakKps.length} 处</span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {weakKps.length === 0 ? (
                            <span className="text-[11px] text-[#7A8399]">暂无错题记录</span>
                          ) : (
                            weakKps.slice(0, 2).map((kp) => (
                              <span
                                key={kp.id}
                                className="px-1.5 py-0.5 rounded-[6px] bg-[#FFF4F0] text-[#D25225] text-[10px] font-medium"
                              >
                                {KP_SHORT_MAP[kp.id] || kp.title.slice(0, 4)}
                              </span>
                            ))
                          )}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* 4. REAL-APP COMMUNITY TICKER: 同问广场 (Live Hottest Question!) */}
                  <button
                    type="button"
                    onClick={() => pushPage({ type: 'qa' })}
                    className="bento-card w-full bg-white border border-[#EAECEF] rounded-[15px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#FFF1EC] text-[#E85D2A] text-[10.5px] font-bold shrink-0">
                        同问广场
                      </span>
                      <span className="text-[12.5px] font-medium text-[#22283A] truncate">
                        {hotQuestion ? hotQuestion.clusterTitle : '匿名提问与查看高频共性答疑'}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-[#8690A4] shrink-0 tabular">
                      <span>{hotQuestion ? `${hotQuestion.upvotes}人` : `${questions.length}条`}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  {/* 5. NEXT LESSON COMPACT PREVIEW BAR */}
                  <button
                    type="button"
                    onClick={() => pushPage({ type: 'lab_booking' })}
                    className="bento-card w-full bg-white border border-[#EAECEF] rounded-[15px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left shadow-[0_1px_5px_-2px_rgba(17,24,39,0.03)] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#3F48CC] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[12px] font-semibold text-[#181A24]">下节预习 · 一阶暂态三要素法</span>
                        <span className="text-[11px] text-[#7A8399] ml-1.5">周三 14:00</span>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-[#3F48CC] shrink-0">实验预约 ›</span>
                  </button>
                </div>
              )}

              {/* TAB 2 · 消息 (Friends, Add Classmates, Peer Chat) */}
              {!currentSubPage && activeTab === 'messages' && (
                <div className="space-y-3 pt-1">
                  {/* Minimal Search */}
                  <div className="recessed-input rounded-[12px] px-3 py-2 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-[#7A869A] shrink-0" />
                    <input
                      type="text"
                      value={msgSearch}
                      onChange={(e) => setMsgSearch(e.target.value)}
                      placeholder="搜索好友或老师…"
                      className="flex-1 bg-transparent text-[12.5px] text-[#141928] placeholder:text-[#7C8799] outline-none"
                    />
                  </div>

                  {/* Incoming Friend Request Entry Banner */}
                  {pendingRequests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'add_friend' })}
                      className="bento-card w-full glacial-card rounded-[16px] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-[12px] bg-[#EEF0FF] text-[#3F48CC] flex items-center justify-center shrink-0">
                          <UserPlus className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-[#181A24]">新的好友申请</div>
                          <div className="text-[11.5px] text-[#646D82] truncate">
                            {pendingRequests.map((r) => r.name).join('、')} 请求加你为学习好友
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#F26A3E] text-white text-[10.5px] font-semibold tabular shrink-0">
                        {pendingRequests.length}
                      </span>
                    </button>
                  )}

                  {/* Friend Conversations */}
                  <div className="space-y-2">
                    {filteredFriends.map((f) => {
                      const lastMsg = f.messages[f.messages.length - 1];
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            onMarkFriendRead(f.id);
                            pushPage({ type: 'chat', friendId: f.id });
                          }}
                          className="bento-card w-full glacial-card-subtle rounded-[15px] px-3.5 py-3 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="relative shrink-0">
                            <div
                              className={`w-10 h-10 rounded-[12px] flex items-center justify-center text-[14px] font-semibold ${
                                f.role === 'teacher'
                                  ? 'bg-[#3F48CC] text-white'
                                  : 'bg-[#F2F3F9] text-[#2A3042]'
                              }`}
                            >
                              {f.name.slice(0, 1)}
                            </div>
                            {f.online && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#3F48CC] border-2 border-white" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[13.5px] font-semibold text-[#181A24] truncate">{f.name}</span>
                                {f.role === 'teacher' && (
                                  <span className="px-1.5 py-0.5 rounded-[5px] bg-[#EEF0FF] text-[10px] font-medium text-[#3F48CC] shrink-0">
                                    教师
                                  </span>
                                )}
                              </div>
                              <span className="text-[10.5px] text-[#98A0B2] tabular shrink-0">{lastMsg?.time || ''}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <span className="text-[12px] text-[#646D82] truncate">{lastMsg?.text || f.subtitle}</span>
                              {f.unread > 0 && (
                                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#F26A3E] text-white text-[10px] font-semibold flex items-center justify-center tabular shrink-0">
                                  {f.unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3 · 研学 (70% Minimal Modern AI + 30% Practice Brand Vitality) */}
              {!currentSubPage && activeTab === 'study' && (
                <div className="space-y-3 pt-1">
                  {/* Brand Hero Practice Card -> External Circuit Simulation Platforms */}
                  <button
                    type="button"
                    onClick={() => pushPage({ type: 'sim_lab' })}
                    className="bento-card w-full student-hero-card rounded-[20px] p-4 text-left cursor-pointer space-y-2.5"
                  >
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/18 text-[10.5px] font-medium text-white">
                        理实结合 · 在线仿真
                      </span>
                      <span className="w-8 h-8 rounded-[10px] bg-white/16 text-white flex items-center justify-center">
                        <Cpu className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="relative z-10">
                      <div className="text-[17px] font-bold text-white">电路仿真实验台</div>
                      <div className="text-[12px] text-white/80 mt-0.5">
                        直连 Multisim / Falstad 验证暂态波形与串联谐振
                      </div>
                    </div>
                    <div className="relative z-10 flex items-center gap-2 pt-0.5">
                      <span className="px-2 py-0.5 rounded-[6px] bg-white/16 text-[10.5px] text-white">Falstad</span>
                      <span className="px-2 py-0.5 rounded-[6px] bg-white/16 text-[10.5px] text-white">Multisim Live</span>
                      <span className="ml-auto text-[11.5px] font-medium text-white">立即体验 →</span>
                    </div>
                  </button>

                  {/* Differentiated Practice & Tool Modules with Real Info Density */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'course_materials' })}
                      className="bento-card bg-white border border-[#EAECEF] rounded-[16px] p-3.5 flex flex-col justify-between min-h-[124px] text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="w-8 h-8 rounded-[10px] bg-[#FFF1EC] text-[#E85D2A] flex items-center justify-center">
                          <PlayCircle className="w-4 h-4" />
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#E85D2A] tabular">{publicResources.length} 份</span>
                      </div>
                      <div className="mt-2">
                        <div className="text-[13.5px] font-bold text-[#181A24]">实验视频与资料</div>
                        <div className="text-[11px] text-[#646D82] mt-0.5 line-clamp-1">
                          {latestVideo ? latestVideo.name : '同步教师公开课件'}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'lab_booking' })}
                      className="bento-card bg-white border border-[#EAECEF] rounded-[16px] p-3.5 flex flex-col justify-between min-h-[124px] text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="w-8 h-8 rounded-[10px] bg-[#FEF6E6] text-[#C87814] flex items-center justify-center">
                          <CalendarCheck2 className="w-4 h-4" />
                        </span>
                        <span className="text-[10.5px] font-medium text-[#C87814]">可预约</span>
                      </div>
                      <div className="mt-2">
                        <div className="text-[13.5px] font-bold text-[#181A24]">项目预习与预约</div>
                        <div className="text-[11px] text-[#646D82] mt-0.5 truncate">周三 18:30 · 电工楼 304</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'tutor' })}
                      className="bento-card bg-white border border-[#EAECEF] rounded-[16px] p-3.5 flex flex-col justify-between min-h-[118px] text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-[10px] bg-[#F3EEFF] text-[#734AE8] flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <div className="mt-2">
                        <div className="text-[13.5px] font-bold text-[#181A24]">智能助教</div>
                        <div className="text-[11px] text-[#646D82] mt-0.5">分步点拨不直接吐答案</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'formulas' })}
                      className="bento-card bg-white border border-[#EAECEF] rounded-[16px] p-3.5 flex flex-col justify-between min-h-[118px] text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-[10px] bg-[#EEF0FF] text-[#3F48CC] flex items-center justify-center">
                        <BookOpen className="w-4 h-4" />
                      </span>
                      <div className="mt-2">
                        <div className="text-[13.5px] font-bold text-[#181A24]">电路速查</div>
                        <div className="text-[11px] text-[#646D82] mt-0.5">六大核心结论与避坑</div>
                      </div>
                    </button>
                  </div>

                  {/* Quick Entry to Exam Lifesaver */}
                  <button
                    type="button"
                    onClick={openLifesaverPage}
                    className="bento-card w-full bg-white border border-[#EAECEF] rounded-[16px] px-3.5 py-3 flex items-center justify-between text-left shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)] cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-[10px] bg-[#FEF6E6] text-[#C87814] flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-[13.5px] font-bold text-[#181A24]">一键生成考前急救单</div>
                        <div className="text-[11px] text-[#646D82]">汇总个人近期错题与 15 分钟复习清单</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#98A0B2]" />
                  </button>
                </div>
              )}

              {/* TAB 4 · 我的 (Clean Shipped-App Profile — Brand Indigo Avatar + Crisp Lists) */}
              {!currentSubPage && activeTab === 'profile' && (
                <div className="space-y-3 pt-1">
                  {/* Profile Identity Card */}
                  <div className="bg-white border border-[#EAECEF] rounded-[18px] p-4 flex items-center gap-3.5 shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)]">
                    <div className="w-13 h-13 rounded-[15px] bg-gradient-to-br from-[#3F48CC] to-[#5B63E3] text-white flex items-center justify-center text-[19px] font-bold shrink-0">
                      {student.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[16px] font-bold text-[#181A24] truncate">{student.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#EEF0FF] text-[#3F48CC] text-[10px] font-semibold">
                          铃后学员
                        </span>
                      </div>
                      <div className="text-[12px] text-[#646D82] mt-0.5 truncate">{student.major}</div>
                      <div className="text-[11px] text-[#98A0B2] tabular">{student.studentNo}</div>
                    </div>
                  </div>

                  {/* 3-Column Pure-Number Stat Strip */}
                  <div className="bg-white border border-[#EAECEF] rounded-[16px] py-3 grid grid-cols-3 divide-x divide-[#F0F2F7] text-center shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)]">
                    {[
                      { label: '已完成微测', val: `${doneQuests.length}/${microQuests.length}` },
                      { label: '待固错点', val: `${weakKps.length}` },
                      { label: '学习好友', val: `${friends.length}` },
                    ].map((item) => (
                      <div key={item.label} className="px-1">
                        <div className="text-[16px] font-bold text-[#181A24] tabular">{item.val}</div>
                        <div className="text-[10.5px] text-[#7A8399] mt-0.5">{item.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Clean Grouped Lists */}
                  <div className="bg-white border border-[#EAECEF] rounded-[16px] divide-y divide-[#F0F2F7] overflow-hidden shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)]">
                    {[
                      { icon: <Flame className="w-4 h-4 text-[#E85D2A]" />, bg: 'bg-[#FFF1EC]', label: '我的错题本', meta: `${weakKps.length} 处`, onClick: () => pushPage({ type: 'mastery' }) },
                      { icon: <FileText className="w-4 h-4 text-[#3F48CC]" />, bg: 'bg-[#EEF0FF]', label: '我的作业记录', meta: `${mySubmissions.length} 份`, onClick: () => pushPage({ type: 'submission_history' }) },
                      { icon: <MessageCircle className="w-4 h-4 text-[#734AE8]" />, bg: 'bg-[#F3EEFF]', label: '我的同问与答疑', meta: `${questions.length} 条`, onClick: () => pushPage({ type: 'qa' }) },
                    ].map((row) => (
                      <button
                        key={row.label}
                        type="button"
                        onClick={row.onClick}
                        className="w-full px-3.5 py-3 flex items-center justify-between hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 text-[13.5px] font-medium text-[#181A24]">
                          <span className={`w-7 h-7 rounded-[8px] ${row.bg} flex items-center justify-center`}>{row.icon}</span>
                          <span>{row.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[12px] text-[#8690A4] tabular">
                          <span>{row.meta}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="bg-white border border-[#EAECEF] rounded-[16px] divide-y divide-[#F0F2F7] overflow-hidden shadow-[0_1px_6px_-2px_rgba(17,24,39,0.04)]">
                    {[
                      { icon: <Settings className="w-4 h-4 text-[#646D82]" />, bg: 'bg-[#F2F4F8]', label: '提醒与学习偏好', meta: '', onClick: () => pushPage({ type: 'preferences' }) },
                      { icon: <Info className="w-4 h-4 text-[#C87814]" />, bg: 'bg-[#FEF6E6]', label: '课程与班级信息', meta: opsConfig.courseTitle, onClick: () => pushPage({ type: 'course_info' }) },
                    ].map((row) => (
                      <button
                        key={row.label}
                        type="button"
                        onClick={row.onClick}
                        className="w-full px-3.5 py-3 flex items-center justify-between hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 text-[13.5px] font-medium text-[#181A24]">
                          <span className={`w-7 h-7 rounded-[8px] ${row.bg} flex items-center justify-center`}>{row.icon}</span>
                          <span>{row.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[12px] text-[#8690A4]">
                          <span>{row.meta}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* LEVEL 2 & LEVEL 3 SUB-PAGES (SLIDE-IN TRANSITION)                 */}
              {/* ================================================================= */}

              {/* L2: 课后微测 */}
              {currentSubPage?.type === 'quizzes' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="space-y-2">
                    {pendingQuests.length === 0 ? (
                      <div className="glacial-card rounded-[16px] py-10 text-center text-[13px] text-[#6B7689]">
                        当前全部课后微测已完成
                      </div>
                    ) : (
                      pendingQuests.map((q) => {
                        const expanded = activeQuestId === q.id;
                        const picked = draftChoice[q.id];
                        return (
                          <div key={q.id} className="space-y-2">
                            <button
                              type="button"
                              onClick={() => setActiveQuestId(expanded ? null : q.id)}
                              className={`w-full px-3.5 py-3 rounded-[13px] flex items-center gap-2.5 text-left cursor-pointer ${
                                expanded ? 'hatched-row' : 'glacial-card-subtle'
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4 text-[#5C6D84] shrink-0" />
                              <span className="text-[13px] font-medium text-[#141928] truncate">{q.title}</span>
                            </button>
                            {expanded && (
                              <div className="glacial-card rounded-[16px] p-3.5 space-y-2.5">
                                <p className="text-[12.5px] text-[#1C2436] leading-relaxed">{q.question}</p>
                                <div className="space-y-1.5">
                                  {q.options.map((opt, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setDraftChoice((p) => ({ ...p, [q.id]: idx }))}
                                      className={`w-full px-3 py-2 rounded-[10px] text-left text-[12px] border transition-colors cursor-pointer ${
                                        picked === idx
                                          ? 'bg-[#141928] text-white border-[#141928]'
                                          : 'bg-white/75 text-[#2C3548] border-white hover:bg-white'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex justify-end pt-1">
                                  <button
                                    type="button"
                                    disabled={picked === undefined}
                                    onClick={() => {
                                      if (picked === undefined) return;
                                      const ok = picked === q.correctIndex;
                                      onCompleteQuest(q.id, picked, ok);
                                      setActiveQuestId(null);
                                      showToast(ok ? '回答正确，该错点已巩固' : `已记录错点：${q.explanation}`);
                                    }}
                                    className="px-4 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] font-medium cursor-pointer"
                                  >
                                    提交答案
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div>
                    <GroupHeader title="已完成" count={doneQuests.length} open={openDone} onToggle={() => setOpenDone((v) => !v)} />
                    {openDone && (
                      <div className="space-y-1.5 mt-1">
                        {doneQuests.map((q) => (
                          <div
                            key={q.id}
                            className="px-3 py-2 rounded-[11px] bg-white/45 border border-white/75 flex items-center gap-2 text-[12px] text-[#6B7689]"
                          >
                            <Check className="w-3.5 h-3.5 text-[#2E7D5B] shrink-0" />
                            <span className="truncate line-through decoration-slate-400/60">{q.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* L2: 作业中心 (MODULAR ENTRANCE CARDS ONLY -> PUSHES L3 DETAIL) */}
              {currentSubPage?.type === 'assignments_hub' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="text-[11.5px] text-[#637288] px-1">选择作业模块进入提交与验真</div>

                  <div className="space-y-2.5">
                    {assignments.map((asg, idx) => {
                      const submitted = mySubmissions.some((s) => s.assignmentId === asg.id);
                      return (
                        <button
                          key={asg.id}
                          type="button"
                          onClick={() => {
                            setActiveVerifySub(null);
                            setSubmissionText('');
                            pushPage({ type: 'assignment_detail', assignmentId: asg.id });
                          }}
                          className="bento-card w-full glacial-card rounded-[20px] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {idx === 0 ? <IconLabReport /> : <IconResonanceCoil />}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-[#5B7491] font-medium">
                                  {idx === 0 ? '实验报告' : '测绘简报'}
                                </span>
                                <span className="text-[10.5px] text-[#8A96A8]">· 截止 {asg.deadline}</span>
                              </div>
                              <div className="text-[14px] font-semibold text-[#141928] mt-0.5 truncate">
                                {asg.title}
                              </div>
                              <div className="text-[11.5px] text-[#6B7689] mt-0.5">
                                {submitted ? '已提交，可再次修订' : '点击进入作答与验真'}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#7A869A] shrink-0" />
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => pushPage({ type: 'submission_history' })}
                      className="bento-card w-full glacial-card-subtle rounded-[18px] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <IconCircuitTask size="sm" />
                        <div>
                          <div className="text-[13.5px] font-semibold text-[#141928]">历史提交与初评记录</div>
                          <div className="text-[11px] text-[#6B7689]">共 {mySubmissions.length} 份记录</div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7A869A]" />
                    </button>
                  </div>
                </div>
              )}

              {/* L3: 作业提交与 10 秒验真详情页 */}
              {currentSubPage?.type === 'assignment_detail' && (() => {
                const asg = assignments.find((a) => a.id === currentSubPage.assignmentId);
                if (!asg) return null;
                return (
                  <div className="animate-page-push space-y-3 pt-3">
                    <div className="glacial-card rounded-[18px] p-4 space-y-3">
                      <div className="flex items-center justify-between text-[11px] text-[#6B7689]">
                        <span>截止：{asg.deadline}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSubmissionText(
                                '取电阻 10 千欧、电容 0.1 微法，理论时间常数为 1.00 毫秒。换路瞬间电容初始电压 0 伏不跃变，稳态 5 伏。示波器测得升至 3.16 伏耗时 1.04 毫秒，偏大 4%，主因为电容容差及信号源内阻叠加。'
                              )
                            }
                            className="px-2 py-0.5 rounded-[6px] bg-white/75 border border-white text-[#2D384D] cursor-pointer"
                          >
                            示例作答
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSubmissionText(
                                '综上所述，随着现代电子技术的飞速发展，一阶动态电路起着至关重要的作用。一方面时间常数决定响应快慢；另一方面三要素法非常有效。总而言之，掌握暂态分析十分关键。'
                              )
                            }
                            className="px-2 py-0.5 rounded-[6px] bg-white/75 border border-white text-[#2D384D] cursor-pointer"
                          >
                            模板测试
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {asg.rubric.map((r, i) => (
                          <div key={i} className="text-[11.5px] text-[#4E5C70] px-2.5 py-1.5 rounded-[8px] glass-well">
                            {r}
                          </div>
                        ))}
                      </div>

                      <textarea
                        rows={5}
                        value={submissionText}
                        onChange={(e) => setSubmissionText(e.target.value)}
                        placeholder="输入元件参数、实测波形读数与误差分析…"
                        className="w-full rounded-[12px] bg-white/65 border border-white/85 p-3 text-[12.5px] text-[#141928] outline-none focus:bg-white/95"
                      />

                      <button
                        type="button"
                        disabled={submitting || !submissionText.trim()}
                        onClick={() => handleSubmitAssignment(asg.id)}
                        className="w-full py-2.5 rounded-[11px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                        <span>{submitting ? '初评中' : '提交并验真'}</span>
                      </button>
                    </div>

                    {activeVerifySub && (
                      <div className="glacial-card rounded-[18px] p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#141928]">
                            <StatusDot tone={activeVerifySub.aiFlag === 'normal' ? 'ok' : 'risk'} />
                            10 秒验真
                          </span>
                          <span className="id-chip px-2 py-0.5 rounded-[6px] text-[11px] font-medium">
                            {activeVerifySub.aiFlag === 'normal' ? '初评通过' : '建议补充'}
                          </span>
                        </div>
                        {activeVerifySub.aiFlag !== 'normal' && (
                          <div className="text-[11.5px] text-[#8E3939] bg-[#B84A4A]/[0.08] px-2.5 py-1.5 rounded-[8px]">
                            {activeVerifySub.aiFlagReason}
                          </div>
                        )}
                        <div className="text-[12px] text-[#4C586D]">{activeVerifySub.aiSummary}</div>
                        <div className="text-[12.5px] font-medium text-[#141928]">
                          追问：{activeVerifySub.verificationQuestion}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={verifyAnswer}
                            onChange={(e) => setVerifyAnswer(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                            placeholder="一句话作答…"
                            className="flex-1 rounded-[9px] bg-white/70 border border-white/85 px-2.5 py-1.5 text-[12px] outline-none"
                          />
                          <button
                            type="button"
                            disabled={verifying || !verifyAnswer.trim()}
                            onClick={handleVerify}
                            className="px-3.5 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] cursor-pointer"
                          >
                            确认
                          </button>
                        </div>
                        {verifyFeedback && (
                          <div className={`text-[11.5px] ${verifyFeedback.passed ? 'text-[#2E7D5B]' : 'text-[#A66A20]'}`}>
                            {verifyFeedback.feedback}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* L2: 提交记录 (Zero Score Numbers) */}
              {currentSubPage?.type === 'submission_history' && (
                <div className="animate-page-push space-y-2.5 pt-3">
                  {mySubmissions.length === 0 ? (
                    <div className="glacial-card rounded-[16px] py-10 text-center text-[12.5px] text-[#6B7689]">
                      暂无提交记录
                    </div>
                  ) : (
                    mySubmissions.map((s) => (
                      <div key={s.id} className="glacial-card rounded-[16px] p-3.5 space-y-1.5 text-[12px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1E2D45] truncate">
                            {assignments.find((a) => a.id === s.assignmentId)?.title || '课后作业'}
                          </span>
                          <span className="id-chip px-2 py-0.5 rounded-[6px] text-[11px] shrink-0">
                            {s.status === 'approved' ? '已通过' : s.status === 'needs_revision' ? '待补充' : '已提交'}
                          </span>
                        </div>
                        <div className="text-[#4C586D]">{s.aiSummary}</div>
                        <div className="text-[11px] text-[#8A96A8]">
                          {s.verificationPassed ? '已过验真' : '待验真'} · {s.submittedAt}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* L2: 错题记录 (Pure Clean Module List — ZERO Percentages!) */}
              {currentSubPage?.type === 'mastery' && (
                <div className="animate-page-push space-y-2.5 pt-3">
                  {weakKps.length === 0 ? (
                    <div className="glacial-card rounded-[18px] py-10 text-center text-[13px] text-[#2E7D5B]">
                      当前没有待巩固的错题记录
                    </div>
                  ) : (
                    weakKps.map((kp) => (
                      <div key={kp.id} className="glacial-card rounded-[18px] p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[14px] font-semibold text-[#1E2D45]">{kp.title}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[#E87E91]/14 text-[#B94A5E]">
                            有错题
                          </span>
                        </div>
                        <div className="text-[12px] text-[#354965] leading-relaxed">要点：{kp.keyTakeaway}</div>
                        <div className="text-[11.5px] text-[#6B7D95] glass-well px-2.5 py-1.5 rounded-[8px]">
                          避坑：{kp.commonPitfall}
                        </div>
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              pushPage({ type: 'tutor' });
                              handleSendTutor(`请帮我梳理「${kp.title}」的易错步骤`);
                            }}
                            className="px-3 py-1 rounded-[8px] bg-[#141928] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            请助教讲解
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* L2: 同问广场 */}
              {currentSubPage?.type === 'qa' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="glacial-card rounded-[15px] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={newQKpId}
                        onChange={(e) => setNewQKpId(e.target.value)}
                        className="bg-white/80 rounded-[8px] px-2 py-1 text-[11.5px] text-[#2A3346] border border-white outline-none max-w-[190px]"
                      >
                        {knowledgePoints.map((kp) => (
                          <option key={kp.id} value={kp.id}>
                            {kp.title}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#6B7689] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQAnon}
                          onChange={(e) => setNewQAnon(e.target.checked)}
                          className="accent-[#141928]"
                        />
                        匿名
                      </label>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newQContent}
                        onChange={(e) => setNewQContent(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newQContent.trim()) {
                            onAskQuestion(newQKpId, newQContent.trim(), newQAnon);
                            setNewQContent('');
                            showToast('已发布至同问广场');
                          }
                        }}
                        placeholder="写下你的电路困惑…"
                        className="flex-1 rounded-[9px] bg-white/70 border border-white/85 px-2.5 py-1.5 text-[12px] outline-none"
                      />
                      <button
                        type="button"
                        disabled={!newQContent.trim()}
                        onClick={() => {
                          onAskQuestion(newQKpId, newQContent.trim(), newQAnon);
                          setNewQContent('');
                          showToast('已发布至同问广场');
                        }}
                        className="px-3 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[11.5px] cursor-pointer"
                      >
                        发布
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {[...questions]
                      .sort((a, b) => b.upvotes - a.upvotes)
                      .map((q) => {
                        const expanded = expandedQId === q.id;
                        return (
                          <div key={q.id} className="space-y-1.5">
                            <div
                              onClick={() => setExpandedQId(expanded ? null : q.id)}
                              className={`px-3 py-2.5 rounded-[13px] flex items-center justify-between gap-2 cursor-pointer ${
                                expanded ? 'hatched-row' : 'glacial-card-subtle'
                              }`}
                            >
                              <span className="text-[12.5px] font-medium text-[#1C2436] truncate">{q.clusterTitle}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpvoteQuestion(q.id);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] text-[11px] tabular cursor-pointer shrink-0 ${
                                  q.upvotedByMe ? 'bg-[#141928] text-white' : 'bg-white/80 text-[#3B475C] border border-white'
                                }`}
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span>{q.upvotes}</span>
                              </button>
                            </div>
                            {expanded && (
                              <div className="glacial-card rounded-[15px] p-3.5 space-y-2 text-[12px]">
                                <div className="text-[#4B576C]">{q.content}</div>
                                <div className="p-2.5 rounded-[10px] glass-well text-[#1F2739] leading-relaxed">
                                  <span className="text-[10.5px] font-semibold text-[#5A677C] block mb-0.5">
                                    {q.officialReply ? '教师统一回复' : '参考思路'}
                                  </span>
                                  {q.officialReply || q.aiDraftReply}
                                </div>
                                {q.officialReply && (
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onConfirmQuestionStatus(q.id, 'understood');
                                        showToast('已标记已懂');
                                      }}
                                      className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                                        q.studentConfirmed === 'understood' ? 'bg-[#141928] text-white' : 'bg-white/75 text-[#2F3A4E]'
                                      }`}
                                    >
                                      已懂
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onConfirmQuestionStatus(q.id, 'still_confused');
                                        showToast('已回流至教师待办');
                                      }}
                                      className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                                        q.studentConfirmed === 'still_confused' ? 'bg-[#B84A4A] text-white' : 'bg-white/75 text-[#2F3A4E]'
                                      }`}
                                    >
                                      仍存疑
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* L2: 考前急救单 */}
              {currentSubPage?.type === 'lifesaver' && (
                <div className="animate-page-push pt-3 space-y-3">
                  <div className="glacial-card rounded-[18px] p-4 text-[12.5px] text-[#222B3D] leading-relaxed whitespace-pre-line">
                    {lifesaverLoading ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-[#6B7689]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>生成专属急救单中…</span>
                      </div>
                    ) : (
                      lifesaverText
                    )}
                  </div>
                  {!lifesaverLoading && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(lifesaverText);
                        showToast('已复制急救单');
                      }}
                      className="w-full py-2.5 rounded-[12px] bg-[#141928] text-white text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>复制急救清单</span>
                    </button>
                  )}
                </div>
              )}

              {/* L2: 智能助教 */}
              {currentSubPage?.type === 'tutor' && (
                <div className="animate-page-push flex flex-col h-full pt-2.5">
                  <div className="flex items-center justify-between pb-2">
                    <div className="inline-flex p-0.5 rounded-[9px] glass-track">
                      {(
                        [
                          { key: 'gentle', label: '引导' },
                          { key: 'concise', label: '精简' },
                          { key: 'mentor', label: '反问' },
                        ] as { key: TutorPersona; label: string }[]
                      ).map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => onChangePersona(p.key)}
                          className={`px-2.5 py-0.5 rounded-[6px] text-[11px] cursor-pointer ${
                            aiConfig.persona === p.key ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar">
                    {['含受控源求等效电阻', '电容电流能否跃变', '复阻抗为何矢量合成', '串联谐振过压原因'].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSendTutor(prompt)}
                        className="px-2.5 py-1 rounded-[8px] bg-white/70 border border-white text-[11.5px] text-[#3B475C] whitespace-nowrap cursor-pointer shrink-0"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 space-y-2.5 py-1">
                    {chatHistory.map((m) => (
                      <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[86%] rounded-[14px] px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-line ${
                            m.role === 'user' ? 'bg-[#141928] text-white' : 'glacial-card text-[#1F2739]'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    ))}
                    {chatSending && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[11px] bg-white/75 text-[11.5px] text-[#6B7689]">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>思考中</span>
                      </div>
                    )}
                    <div ref={tutorEndRef} />
                  </div>

                  <div className="recessed-input rounded-[12px] px-2.5 py-1.5 flex items-center gap-2 mt-2 sticky bottom-0">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendTutor()}
                      placeholder="输入电路问题或思路…"
                      className="flex-1 bg-transparent text-[12.5px] text-[#141928] placeholder:text-[#7C8799] outline-none"
                    />
                    <button
                      type="button"
                      disabled={chatSending || !chatInput.trim()}
                      onClick={() => handleSendTutor()}
                      className="w-7 h-7 rounded-[8px] bg-[#141928] disabled:bg-[#C6D1DE] text-white flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* L2: 电路速查 */}
              {currentSubPage?.type === 'formulas' && (
                <div className="animate-page-push space-y-2.5 pt-3">
                  {knowledgePoints.map((kp) => (
                    <div key={kp.id} className="glacial-card rounded-[16px] p-3.5 space-y-1.5">
                      <div className="text-[13.5px] font-semibold text-[#141928]">{kp.title}</div>
                      <div className="text-[12px] text-[#2C3649] leading-relaxed">要点：{kp.keyTakeaway}</div>
                      <div className="text-[11.5px] text-[#7A5628] bg-[#B47B2B]/[0.08] px-2.5 py-1.5 rounded-[8px]">
                        避坑：{kp.commonPitfall}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* L2: 薄弱巩固 (Zero Circular Percentages!) */}
              {currentSubPage?.type === 'weak_focus' && (
                <div className="animate-page-push space-y-3 pt-3">
                  {weakKps.length === 0 ? (
                    <div className="glacial-card rounded-[18px] py-10 text-center text-[13px] text-[#2E7D5B]">
                      当前没有待巩固的薄弱知识点
                    </div>
                  ) : (
                    weakKps.map((kp) => (
                      <div key={kp.id} className="glacial-card rounded-[18px] p-4 space-y-2">
                        <div className="text-[14px] font-semibold text-[#1E2D45]">{kp.title}</div>
                        <div className="text-[12px] text-[#6B7D95] leading-relaxed">{kp.commonPitfall}</div>
                        <button
                          type="button"
                          onClick={() => {
                            pushPage({ type: 'tutor' });
                            handleSendTutor(`请针对「${kp.title}」做一次分步梳理`);
                          }}
                          className="px-3 py-1 rounded-[8px] bg-[#141928] text-white text-[11.5px] font-medium cursor-pointer"
                        >
                          请助教梳理
                        </button>
                      </div>
                    ))
                  )}
                  {publicResources.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="text-[11.5px] text-[#74869D] px-1">教师公开参考课件</div>
                      {publicResources.map((r) => (
                        <div key={r.id} className="glacial-card-subtle rounded-[14px] p-3 text-[12px]">
                          <div className="font-medium text-[#1E2D45]">{r.name}</div>
                          <div className="text-[#6B7D95] mt-0.5">{r.summary}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* L2: 好友私聊页 */}
              {currentSubPage?.type === 'chat' && (() => {
                const peer = friends.find((f) => f.id === currentSubPage.friendId);
                if (!peer) return null;
                return (
                  <div className="animate-page-push flex flex-col h-full pt-2.5">
                    <div className="flex-1 space-y-2.5 pb-2">
                      {peer.messages.map((m) => (
                        <div key={m.id} className={`flex ${m.sender === 'me' ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[82%] rounded-[14px] px-3 py-2 text-[12.5px] leading-relaxed ${
                              m.sender === 'me' ? 'bg-[#141928] text-white' : 'glacial-card text-[#1F2739]'
                            }`}
                          >
                            <div>{m.text}</div>
                            <div className={`text-[10px] mt-1 ${m.sender === 'me' ? 'text-white/55 text-right' : 'text-[#8B97AA]'}`}>
                              {m.time}
                            </div>
                          </div>
                        </div>
                      ))}
                      <div ref={peerEndRef} />
                    </div>

                    <div className="recessed-input rounded-[12px] px-2.5 py-1.5 flex items-center gap-2 mt-2 sticky bottom-0">
                      <input
                        type="text"
                        value={peerInput}
                        onChange={(e) => setPeerInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && peerInput.trim()) {
                            onSendPeerMessage(peer.id, peerInput.trim());
                            setPeerInput('');
                            setTimeout(() => peerEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
                          }
                        }}
                        placeholder={`给 ${peer.name} 发消息…`}
                        className="flex-1 bg-transparent text-[12.5px] text-[#141928] placeholder:text-[#7C8799] outline-none"
                      />
                      <button
                        type="button"
                        disabled={!peerInput.trim()}
                        onClick={() => {
                          if (!peerInput.trim()) return;
                          onSendPeerMessage(peer.id, peerInput.trim());
                          setPeerInput('');
                          setTimeout(() => peerEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
                        }}
                        className="w-7 h-7 rounded-[8px] bg-[#141928] disabled:bg-[#C6D1DE] text-white flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* L2: 添加好友与新申请 */}
              {currentSubPage?.type === 'add_friend' && (
                <div className="animate-page-push space-y-4 pt-3">
                  <div className="recessed-input rounded-[12px] px-3 py-2 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-[#7A869A]" />
                    <input
                      type="text"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder="按姓名、专业或学号找同学…"
                      className="flex-1 bg-transparent text-[12.5px] outline-none"
                    />
                  </div>

                  {pendingRequests.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11.5px] font-medium text-[#637288] px-1">收到的好友申请</div>
                      {pendingRequests.map((req) => (
                        <div key={req.id} className="glacial-card rounded-[16px] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-[11px] id-chip flex items-center justify-center text-[13px] font-semibold">
                                {req.name.slice(0, 1)}
                              </div>
                              <div>
                                <div className="text-[13.5px] font-semibold text-[#141928]">{req.name}</div>
                                <div className="text-[11px] text-[#7A869A]">{req.major}</div>
                              </div>
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => onRespondFriendRequest(req.id, true)}
                                className="px-2.5 py-1 rounded-[8px] bg-[#141928] text-white text-[11.5px] cursor-pointer"
                              >
                                同意
                              </button>
                              <button
                                type="button"
                                onClick={() => onRespondFriendRequest(req.id, false)}
                                className="px-2.5 py-1 rounded-[8px] bg-white/75 border border-white text-[#5B677B] text-[11.5px] cursor-pointer"
                              >
                                忽略
                              </button>
                            </div>
                          </div>
                          <div className="text-[11.5px] text-[#5B677B] glass-well px-2.5 py-1.5 rounded-[8px]">
                            {req.note}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[11.5px] font-medium text-[#637288] px-1">同班同学</div>
                    {discoverableClassmates.length === 0 ? (
                      <div className="text-center py-6 text-[12px] text-[#7A869A]">暂无更多待添加同学</div>
                    ) : (
                      discoverableClassmates.map((c) => (
                        <div
                          key={c.id}
                          className="glacial-card-subtle rounded-[15px] px-3.5 py-3 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-[11px] id-chip flex items-center justify-center text-[13px] font-semibold">
                              {c.name.slice(0, 1)}
                            </div>
                            <div>
                              <div className="text-[13px] font-medium text-[#141928]">{c.name}</div>
                              <div className="text-[11px] text-[#7A869A]">
                                {c.major} · {c.studentNo}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onAddClassmateFriend(c.name, c.major)}
                            className="px-3 py-1 rounded-[8px] bg-[#141928] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            加好友
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* L2: 提醒与学习偏好 */}
              {currentSubPage?.type === 'preferences' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="glacial-card rounded-[18px] divide-y divide-white/75">
                    <div className="px-4 py-3.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[13px] text-[#141928]">
                        <Bell className="w-4 h-4 text-[#5C6D84]" /> 课后复习提醒
                      </span>
                      <MinimalSwitch checked={remindDaily} onChange={() => setRemindDaily((v) => !v)} label="课后复习提醒" />
                    </div>
                    <div className="px-4 py-3.5 flex items-center justify-between">
                      <span className="text-[13px] text-[#141928]">提交作业前验真提示</span>
                      <MinimalSwitch checked={verifyHint} onChange={() => setVerifyHint((v) => !v)} label="验真提示" />
                    </div>
                  </div>

                  <div className="glacial-card rounded-[18px] p-4 space-y-2.5">
                    <div className="text-[12.5px] font-medium text-[#141928]">助教默认引导风格</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { key: 'gentle', label: '温和引导' },
                          { key: 'concise', label: '精简要点' },
                          { key: 'mentor', label: '启发反问' },
                        ] as { key: TutorPersona; label: string }[]
                      ).map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => {
                            onChangePersona(p.key);
                            showToast(`已切换为${p.label}`);
                          }}
                          className={`py-2 rounded-[10px] text-[12px] cursor-pointer ${
                            aiConfig.persona === p.key
                              ? 'bg-[#141928] text-white font-medium'
                              : 'bg-white/70 border border-white text-[#4C586D]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* L2: 外部仿真实验平台 */}
              {currentSubPage?.type === 'sim_lab' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="glacial-card rounded-[18px] p-4 space-y-2">
                    <div className="text-[14px] font-semibold text-[#1E2D45]">外部在线电路仿真入口</div>
                    <p className="text-[12px] text-[#6B7D95] leading-relaxed">
                      对照课堂公式亲手搭接元件参数，观察换路瞬态波形与谐振峰，打通理论推导与实验现象。
                    </p>
                  </div>
                  {[
                    {
                      name: 'Falstad 在线电路交互仿真',
                      desc: '零安装打开即用，实时动态显示电流流动方向与 RC 充电曲线',
                      url: 'https://www.falstad.com/circuit/circuitjs.html',
                      tag: '推荐：一阶暂态',
                    },
                    {
                      name: 'NI Multisim Live 云仿真',
                      desc: '贴合高校电工电子实验台仪器界面，支持双通道示波器与交流扫频',
                      url: 'https://www.multisim.com/',
                      tag: '推荐：串联谐振',
                    },
                  ].map((sim) => (
                    <a
                      key={sim.name}
                      href={sim.url}
                      target="_blank"
                      rel="noreferrer"
                      className="bento-card block glacial-card rounded-[16px] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[#1E2D45]">{sim.name}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0" />
                      </div>
                      <p className="text-[12px] text-[#6B7D95] leading-snug">{sim.desc}</p>
                      <span className="inline-block px-2 py-0.5 rounded-[6px] bg-[#5694F2]/15 text-[#2F6ED4] text-[10.5px] font-medium">
                        {sim.tag}
                      </span>
                    </a>
                  ))}
                </div>
              )}

              {/* L2: 公开课程资料与实验视频（联动教师端已公开至广场的资源！） */}
              {currentSubPage?.type === 'course_materials' && (
                <div className="animate-page-push space-y-2.5 pt-3">
                  {state.resources
                    .filter((r) => r.publishedToPlaza)
                    .map((res) => (
                      <div key={res.id} className="glacial-card rounded-[16px] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[#2F6ED4] font-medium">
                            {res.category === 'video'
                              ? '演示视频'
                              : res.category === 'case'
                              ? '实践案例'
                              : res.fileType}
                          </span>
                          <span className="text-[#8A98AC]">{res.sizeLabel}</span>
                        </div>
                        <div className="text-[13.5px] font-semibold text-[#1E2D45]">{res.name}</div>
                        <p className="text-[12px] text-[#6B7D95] leading-snug">{res.summary}</p>
                        <div className="pt-1 flex items-center justify-between text-[11px] text-[#7A8DA6]">
                          <span>{res.uploaderName}</span>
                          <button
                            type="button"
                            onClick={() => showToast(`已打开「${res.name}」预览`)}
                            className="px-2.5 py-1 rounded-[8px] glacial-card-subtle text-[#141928] font-medium cursor-pointer"
                          >
                            查看资料
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* L2: 项目预习与线下实验预约 */}
              {currentSubPage?.type === 'lab_booking' && (
                <div className="animate-page-push space-y-3 pt-3">
                  <div className="glacial-card rounded-[18px] p-4 space-y-1.5">
                    <div className="text-[14px] font-semibold text-[#1E2D45]">电路实验室工位预约</div>
                    <p className="text-[12px] text-[#6B7D95]">完成课前预习后，任选开放时段预约示波器实验台。</p>
                  </div>
                  {[
                    { id: 'slot-1', title: '实验三：一阶 RC 阶跃响应测量', time: '周三 18:30 – 20:30', room: '电工楼 304', left: 6 },
                    { id: 'slot-2', title: '实验四：RLC 串联谐振与品质因数', time: '周五 14:00 – 16:00', room: '电工楼 306', left: 9 },
                  ].map((slot) => (
                    <div key={slot.id} className="glacial-card rounded-[16px] p-3.5 space-y-2">
                      <div className="text-[13.5px] font-semibold text-[#1E2D45]">{slot.title}</div>
                      <div className="text-[12px] text-[#6B7D95]">
                        {slot.time} · {slot.room} · 余 {slot.left} 工位
                      </div>
                      <button
                        type="button"
                        onClick={() => showToast(`已预约：${slot.title}（${slot.time}）`)}
                        className="w-full py-2 rounded-[10px] bg-[#141928] text-white text-[12px] font-medium cursor-pointer"
                      >
                        确认预约工位
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* L2: 课程信息 */}
              {currentSubPage?.type === 'course_info' && (
                <div className="animate-page-push pt-3">
                  <div className="glacial-card rounded-[18px] divide-y divide-white/75 text-[13px]">
                    {[
                      { k: '课程名称', v: opsConfig.courseTitle },
                      { k: '授课学期', v: opsConfig.semester },
                      { k: '任课教师', v: opsConfig.teacherName },
                      { k: '班级入班码', v: opsConfig.inviteCode },
                    ].map((row) => (
                      <div key={row.k} className="px-4 py-3.5 flex items-center justify-between">
                        <span className="text-[#7A869A]">{row.k}</span>
                        <span className="font-medium text-[#141928] tabular">{row.v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PINNED NATIVE FLAT 4-TAB BOTTOM BAR (Hidden in Level-2/3 sub-pages) */}
            {!currentSubPage && (
              <nav aria-label="学生端底部导航" className="student-tabbar px-2 pt-1.5 pb-2 shrink-0">
                <div className="grid grid-cols-4 gap-1">
                  {BOTTOM_TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => switchTab(tab.key)}
                        className={`relative flex flex-col items-center justify-center py-1 rounded-[10px] transition-colors cursor-pointer ${
                          active ? 'text-[#3F48CC] font-semibold' : 'text-[#8690A4]'
                        }`}
                      >
                        <span className={active ? 'animate-tab-pop' : ''}>{tab.icon(active)}</span>
                        <span className="text-[10.5px] mt-0.5 leading-tight">{tab.label}</span>
                        {tab.key === 'messages' && totalUnread > 0 && (
                          <span className="absolute top-0.5 right-5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#F26A3E] text-white text-[9.5px] font-bold flex items-center justify-center tabular">
                            {totalUnread}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="hidden sm:block w-28 h-1 rounded-full bg-[#181A24]/18 mx-auto mt-1.5" />
              </nav>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
