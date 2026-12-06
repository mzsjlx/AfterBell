import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Film,
  FlaskConical,
  Headphones,
  Info,
  MapPin,
  Menu,
  MessageCircleQuestion,
  Palette,
  Plus,
  PlusCircle,
  Presentation,
  ScanLine,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { ClassMaterials } from '../shared/ClassMaterials';
import { MessageCenterDrawer } from '../shared/MessageCenterDrawer';
import { evaluateVerificationAnswer, generateLifesaverGuide, generateTutorReply, preGradeSubmission } from '../../services/aiService';
import { AppState, QuestionCategory, QuestionItem, ResourceFileType } from '../../types';
import {
  DimensionBar,
  EmptyState,
  HardwareSwitch,
  LatticeLoader,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
} from '../ui/Primitives';
import {
  AfterBellDuskEmblem,
  CenterAIOrbIcon,
  ChecklistProgressRing,
  ProfileSpaceIcon,
  QuickIconAsset,
  STUDENT_ASSET_BASE,
  StudentDockIcon,
} from './StudentDuskAssets';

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

type StudentMobileTab = 'home' | 'messages' | 'research' | 'profile';
type StudentSheet =
  | null
  | 'courseware'
  | 'homework'
  | 'quiz'
  | 'tutor'
  | 'lifesaver'
  | 'schedule'
  | 'checklist'
  | 'lab_booking'
  | 'mistakes'
  | 'learning_archive'
  | 'settings'
  | 'about'
  | 'more';

interface ScheduleSlide {
  id: string;
  weekLabel: string;
  title: string;
  time: string;
  room: string;
  chapter: string;
  teacher: string;
}

interface RichConversation {
  id: string;
  linkedFriendId?: string;
  name: string;
  roleLabel: string;
  category: 'direct' | 'group';
  avatarKind: 'photo' | 'group_purple' | 'group_peach';
  avatarSrc?: string;
  preview: string;
  time: string;
  unread: boolean;
  messages: { id: string; sender: 'me' | 'peer'; text: string; time: string }[];
}

const SCHEDULE_SLIDES: ScheduleSlide[] = [
  {
    id: 'sc-circuits',
    weekLabel: '第12周',
    title: '电路原理',
    time: '14:00 - 15:40',
    room: '教学楼 A302',
    chapter: '第四章 · 戴维南与诺顿等效',
    teacher: '周明远 教授',
  },
  {
    id: 'sc-transient',
    weekLabel: '第12周',
    title: '电工实验课',
    time: '16:00 - 17:40',
    room: '实验楼 B204',
    chapter: '实验三 · 一阶 RC 阶跃响应测量',
    teacher: '周明远 教授',
  },
  {
    id: 'sc-math',
    weekLabel: '第12周',
    title: '高等数学（下）',
    time: '周三 08:00 - 09:40',
    room: '理教 201',
    chapter: '第八章 · 多元函数微分法',
    teacher: '陈致远 教授',
  },
  {
    id: 'sc-signals',
    weekLabel: '第12周',
    title: '信号与系统',
    time: '周四 10:10 - 11:50',
    room: '教学楼 A208',
    chapter: '第五章 · 傅里叶变换与频谱分析',
    teacher: '林书衡 副教授',
  },
  {
    id: 'sc-physics',
    weekLabel: '第12周',
    title: '大学物理（电磁）',
    time: '周五 14:00 - 15:40',
    room: '教三 306',
    chapter: '第十一章 · 电磁感应与麦克斯韦方程',
    teacher: '赵清和 教授',
  },
];

const INITIAL_CONVERSATIONS: RichConversation[] = [
  {
    id: 'conv-zhou',
    name: '周明远',
    roleLabel: '主讲教师 · 电路原理',
    category: 'direct',
    avatarKind: 'photo',
    avatarSrc: `${STUDENT_ASSET_BASE}/avatar-zhou.png`,
    preview: '记得先画换路瞬间等效图，再求电流。',
    time: '11:05',
    unread: true,
    messages: [
      { id: 'cz-1', sender: 'me', text: '周老师，一阶电路换路瞬间电容的电流为什么可以跃变？', time: '10:58' },
      { id: 'cz-2', sender: 'peer', text: '很好！因为电容电压不能跃变，但电流由外电路电阻决定。记得先画换路瞬间等效图，再求电流。', time: '11:05' },
    ],
  },
  {
    id: 'conv-course-group',
    name: '电路原理 · 课程群',
    roleLabel: '全专业课程通知群 · 142 人',
    category: 'group',
    avatarKind: 'group_purple',
    preview: '下周实验预约已开放，大家注意时间。',
    time: '10:32',
    unread: true,
    messages: [
      { id: 'cg-1', sender: 'peer', text: '【助教提醒】第四章戴维南等效讲义与例题视频已更新至课程资料目录。', time: '09:15' },
      { id: 'cg-2', sender: 'peer', text: '下周实验预约已开放，大家注意时间。', time: '10:32' },
    ],
  },
  {
    id: 'conv-shen',
    name: '沈知行',
    roleLabel: '电气工程 · 2401 班同学',
    category: 'direct',
    avatarKind: 'photo',
    avatarSrc: `${STUDENT_ASSET_BASE}/avatar-shen.png`,
    preview: '第四章的课后题你做完了吗？',
    time: '昨天',
    unread: false,
    messages: [
      { id: 'cs-1', sender: 'peer', text: '第四章的课后题你做完了吗？', time: '昨天' },
    ],
  },
  {
    id: 'conv-xu',
    name: '许嘉宁',
    roleLabel: '自动化 · 同组研学伙伴',
    category: 'direct',
    avatarKind: 'photo',
    avatarSrc: `${STUDENT_ASSET_BASE}/avatar-xu.png`,
    preview: '好的，谢谢！',
    time: '昨天',
    unread: false,
    messages: [
      { id: 'cx-1', sender: 'me', text: '我把示波器测得的 RC 充电时间常数表格发到共享文档里了。', time: '昨天' },
      { id: 'cx-2', sender: 'peer', text: '好的，谢谢！', time: '昨天' },
    ],
  },
  {
    id: 'conv-lab-group',
    name: '实验学习小组',
    roleLabel: '实验楼 B204 第 3 小组 · 4 人',
    category: 'group',
    avatarKind: 'group_peach',
    preview: '明天下午实验室见。',
    time: '周一',
    unread: false,
    messages: [
      { id: 'cl-1', sender: 'peer', text: '我已经预约好 B204 的 6 号示波器工位，明天带好预习报告。', time: '周一' },
      { id: 'cl-2', sender: 'peer', text: '明天下午实验室见。', time: '周一' },
    ],
  },
];

const WEEK_OPTIONS = ['第12周 · 周二', '第12周 · 周三', '第12周 · 周四', '第13周 · 预览'];
const QUESTION_TYPES: ('全部' | QuestionCategory)[] = ['全部', '概念辨析', '计算求解', '实验现象', '考试真题'];

function detectInitialTab(): StudentMobileTab {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.toLowerCase();
  if (hash.includes('/messages')) return 'messages';
  if (hash.includes('/profile')) return 'profile';
  if (hash.includes('/research')) return 'research';
  return 'home';
}

/** Crisp Dark/Light Simulated iOS Status Bar */
const PhoneStatusBar: React.FC<{ tone: 'light' | 'dark' }> = ({ tone }) => {
  const isLight = tone === 'light';
  const colorCls = isLight
    ? 'text-white drop-shadow-[0_1px_2px_rgba(32,22,64,0.35)]'
    : 'text-[#181624]';
  return (
    <div className={`flex items-center justify-between px-5 pt-2.5 pb-1 text-[12px] font-semibold tracking-tight ${colorCls}`}>
      <span className="font-mono-num">9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="15" height="10" viewBox="0 0 15 10" fill="currentColor" aria-hidden="true">
          <rect x="0.5" y="6.6" width="2.3" height="3.2" rx="0.6" />
          <rect x="4.2" y="4.6" width="2.3" height="5.2" rx="0.6" />
          <rect x="7.9" y="2.6" width="2.3" height="7.2" rx="0.6" />
          <rect x="11.6" y="0.6" width="2.3" height="9.2" rx="0.6" opacity="0.95" />
        </svg>
        <Wifi size={13} strokeWidth={2.2} />
        <div
          className={`w-[20px] h-[10px] rounded-[2.8px] border p-[1.3px] flex items-center relative ${
            isLight ? 'border-white/90' : 'border-[#181624]/85'
          }`}
        >
          <div className={`w-full h-full rounded-[1px] ${isLight ? 'bg-white' : 'bg-[#181624]'}`} />
          <span
            className={`absolute -right-[2.5px] top-1/2 -translate-y-1/2 w-[1.5px] h-[3.8px] rounded-r-full ${
              isLight ? 'bg-white/85' : 'bg-[#181624]/80'
            }`}
          />
        </div>
      </div>
    </div>
  );
};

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
  const [tab, setTab] = useState<StudentMobileTab>(() => detectInitialTab());
  const [messagesOpen, setMessagesOpen] = useState(false);

  // Home Hero Carousel & Week selector state
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [selectedWeekLabel, setSelectedWeekLabel] = useState(WEEK_OPTIONS[0]);
  const [weekMenuOpen, setWeekMenuOpen] = useState(false);
  const [homeSearch, setHomeSearch] = useState('');

  // Messages Page state (5 crisp reference conversations + live interactive chat)
  const [conversations, setConversations] = useState<RichConversation[]>(() => {
    const teacherFriend = state.friends.find((f) => f.role === 'teacher');
    return INITIAL_CONVERSATIONS.map((c) =>
      c.id === 'conv-zhou' && teacherFriend ? { ...c, linkedFriendId: teacherFriend.id } : c
    );
  });
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [msgFilterOpen, setMsgFilterOpen] = useState(false);
  const [msgFilter, setMsgFilter] = useState<'all' | 'unread' | 'direct' | 'group'>('all');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [convDraft, setConvDraft] = useState('');

  // Profile Copy ID & Preferences state
  const [idCopied, setIdCopied] = useState(false);
  const [remindDaily, setRemindDaily] = useState(true);
  const [nightQuiet, setNightQuiet] = useState(false);
  const [serviceToast, setServiceToast] = useState<string | null>(null);

  // Sub-sheets
  const [sheet, setSheet] = useState<StudentSheet>(null);
  const [coursewareFolder, setCoursewareFolder] = useState<ResourceFileType | null>(null);
  const [activeQuestIdx, setActiveQuestIdx] = useState(0);

  // Homework & Verification state
  const [hwText, setHwText] = useState('');
  const [hwSubmitting, setHwSubmitting] = useState(false);
  const [pendingVerifySubId, setPendingVerifySubId] = useState<string | null>(null);
  const [verifyPrompt, setVerifyPrompt] = useState('');
  const [verifyAnswer, setVerifyAnswer] = useState('');
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  // AI Tutor & Lifesaver state
  const [tutorMsgs, setTutorMsgs] = useState(state.chatHistory);
  const [tutorInput, setTutorInput] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [lifesaverMd, setLifesaverMd] = useState('');
  const [lifesaverLoading, setLifesaverLoading] = useState(false);

  // Research (Lab & Plaza) state
  const [researchSegment, setResearchSegment] = useState<'lab' | 'qa'>('lab');
  const [labFilter, setLabFilter] = useState<'全部' | '仿真实验' | '实践案例' | '实验视频' | '项目预习'>('全部');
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

  // Interactive Checklist state (2 / 4 items matching reference!)
  const [notesChecked, setNotesChecked] = useState<Record<string, boolean>>({
    n1: true,
    n2: true,
    n3: false,
    n4: false,
  });

  const dailyNotes = [
    { id: 'n1', label: '整理《电路原理》戴维南等效笔记', sub: '第四章 · 已归档' },
    { id: 'n2', label: '翻阅一阶三要素错题记忆卡', sub: '错题本 · 10 分钟' },
    { id: 'n3', label: '完成 2 道课后微测检验掌握度', sub: '课后微测 · 预计 4 分钟' },
    { id: 'n4', label: '提交本周 RC 过渡过程作业验真', sub: '作业中心 · 今日截止' },
  ];
  const checkedCount = Object.values(notesChecked).filter(Boolean).length;

  const student = useMemo(
    () => state.students.find((s) => s.id === state.currentStudentId) || state.students[0],
    [state.students, state.currentStudentId]
  );

  const studentClass = useMemo(
    () => state.classes.find((c) => c.id === student.classId) || state.classes[0],
    [state.classes, student.classId]
  );

  const unreadBellCount = useMemo(
    () => conversations.filter((c) => c.unread).length + state.systemNotices.filter((n) => n.unread).length,
    [conversations, state.systemNotices]
  );

  const activeSlide = SCHEDULE_SLIDES[heroSlideIdx] || SCHEDULE_SLIDES[0];

  const visibleConversations = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (msgFilter === 'unread' && !c.unread) return false;
      if (msgFilter === 'direct' && c.category !== 'direct') return false;
      if (msgFilter === 'group' && c.category !== 'group') return false;
      if (q && !`${c.name} ${c.preview}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [conversations, msgSearch, msgFilter]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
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

  const homeSearchHits = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return null;
    return {
      questions: state.questions.filter((item) => `${item.clusterTitle} ${item.content}`.toLowerCase().includes(q)).slice(0, 3),
      resources: state.resources.filter((r) => `${r.name} ${r.chapter} ${r.fileType}`.toLowerCase().includes(q)).slice(0, 3),
      labs: state.labExperiments.filter((ex) => `${ex.title} ${ex.summary}`.toLowerCase().includes(q)).slice(0, 2),
    };
  }, [homeSearch, state.questions, state.resources, state.labExperiments]);

  const triggerToast = (msg: string) => {
    setServiceToast(msg);
    window.setTimeout(() => setServiceToast((cur) => (cur === msg ? null : cur)), 2000);
  };

  const openLifesaver = async () => {
    setSheet('lifesaver');
    if (lifesaverMd) return;
    setLifesaverLoading(true);
    const md = await generateLifesaverGuide(student, state.knowledgePoints, state.aiConfig);
    setLifesaverMd(md);
    setLifesaverLoading(false);
  };

  const handleOpenConversation = (convId: string) => {
    setActiveConvId(convId);
    setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unread: false } : c)));
  };

  const handleSendConvReply = () => {
    const txt = convDraft.trim();
    if (!txt || !activeConv) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setConvDraft('');
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              unread: false,
              preview: txt,
              time: now,
              messages: [...c.messages, { id: `m-${Date.now()}`, sender: 'me', text: txt, time: now }],
            }
          : c
      )
    );
    if (activeConv.linkedFriendId) {
      onReplyMessage(activeConv.linkedFriendId, txt);
    }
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

  const handleSendTutor = async (preset?: string) => {
    const q = (preset ?? tutorInput).trim();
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

  const shellCls = framed
    ? 'w-[396px] h-[min(786px,calc(100dvh-96px))] rounded-[46px] student-dusk-phone overflow-hidden'
    : 'w-full max-w-[430px] h-dvh overflow-hidden';

  const quickEntries: {
    key: 'ai' | 'materials' | 'quiz' | 'lab' | 'mistakes' | 'more';
    label: string;
    onClick: () => void;
  }[] = [
    { key: 'ai', label: 'AI 助教', onClick: () => setSheet('tutor') },
    {
      key: 'materials',
      label: '课程资料',
      onClick: () => {
        setCoursewareFolder(null);
        setSheet('courseware');
      },
    },
    { key: 'quiz', label: '课后微测', onClick: () => setSheet('quiz') },
    { key: 'lab', label: '实验预约', onClick: () => setSheet('lab_booking') },
    { key: 'mistakes', label: '错题本', onClick: () => setSheet('mistakes') },
    { key: 'more', label: '更多', onClick: () => setSheet('more') },
  ];

  const profileSpaceItems: {
    key: 'courses' | 'homework' | 'mistakes' | 'report' | 'materials' | 'lab' | 'notes' | 'qa';
    label: string;
    onClick: () => void;
  }[] = [
    { key: 'courses', label: '我的课程', onClick: () => setSheet('schedule') },
    { key: 'homework', label: '我的作业', onClick: () => setSheet('homework') },
    { key: 'mistakes', label: '错题本', onClick: () => setSheet('mistakes') },
    { key: 'report', label: '学习报告', onClick: () => setSheet('learning_archive') },
    {
      key: 'materials',
      label: '课程资料',
      onClick: () => {
        setCoursewareFolder(null);
        setSheet('courseware');
      },
    },
    { key: 'lab', label: '实验预约', onClick: () => setSheet('lab_booking') },
    { key: 'notes', label: '我的笔记', onClick: () => setSheet('checklist') },
    {
      key: 'qa',
      label: '我的同问',
      onClick: () => {
        setResearchSegment('qa');
        setTab('research');
      },
    },
  ];

  // Page canvas adapts cleanly per tab: Home = dusk lavender, Messages & Profile = pure crisp white
  const pageSurfaceCls =
    tab === 'messages' || tab === 'profile' ? 'student-clean-canvas' : 'student-dusk-app';

  return (
    <div
      className={`${shellCls} ${pageSurfaceCls} text-[#1E1A2D] flex flex-col relative select-none`}
      onClick={() => weekMenuOpen && setWeekMenuOpen(false)}
    >
      {/* Subtle Internal Toast */}
      {serviceToast && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-[#1E1A2D]/90 text-white text-[11.5px] shadow-lg pointer-events-none view-enter">
          {serviceToast}
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <main className="flex-1 overflow-y-auto no-scrollbar relative" key={tab}>
        {/* ================================================================= */}
        {/* TAB 1: 首页 — Exact Dusk-Lavender Campus Reference                */}
        {/* ================================================================= */}
        {tab === 'home' && (
          <div className="min-h-full flex flex-col pb-3 relative">
            {/* 1. FULL-BLEED TWILIGHT CAMPUS PHOTOGRAPHY HEADER */}
            <section className="relative h-[194px] w-full shrink-0 overflow-hidden">
              <img
                src={`${STUDENT_ASSET_BASE}/hero-campus-dusk.jpg`}
                alt="校园暮色风光"
                className="absolute inset-0 w-full h-full object-cover object-top select-none"
                draggable={false}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[62px] z-10"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(244,234,243,0) 0%, rgba(244,234,243,0.68) 64%, #F4EAF3 100%)',
                }}
              />

              {framed && (
                <div className="absolute top-0 inset-x-0 z-20">
                  <PhoneStatusBar tone="light" />
                </div>
              )}

              {/* Header Bar */}
              <div className={`relative z-20 px-3 flex items-center gap-2 ${framed ? 'pt-[36px]' : 'pt-4'}`}>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    title="返回铃后官网"
                    className="cursor-pointer active:scale-95 transition-transform"
                  >
                    <AfterBellDuskEmblem size={31} />
                  </button>
                  <div className="leading-none">
                    <div className="student-dusk-serif text-[13px] font-medium text-white tracking-[0.01em] whitespace-nowrap drop-shadow-[0_1px_5px_rgba(44,32,84,0.44)]">
                      晚上好，{student.name}
                    </div>
                    <div className="relative mt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setWeekMenuOpen((v) => !v);
                        }}
                        className="student-week-pill inline-flex items-center gap-0.5 px-2 py-[2px] rounded-full text-[9px] text-white/95 cursor-pointer"
                      >
                        <span className="whitespace-nowrap">{selectedWeekLabel}</span>
                        <ChevronDown size={9.5} className="opacity-85" />
                      </button>

                      {weekMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-full mt-1.5 w-[124px] rounded-[14px] bg-white/95 backdrop-blur-xl border border-white shadow-[0_14px_28px_-10px_rgba(68,52,128,0.28)] p-1 z-40"
                        >
                          {WEEK_OPTIONS.map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() => {
                                setSelectedWeekLabel(w);
                                setWeekMenuOpen(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-[9px] text-left text-[11px] cursor-pointer transition-colors ${
                                selectedWeekLabel === w
                                  ? 'bg-[#F0EAFA] text-[#5C47A3] font-medium'
                                  : 'text-[#3C3552] hover:bg-[#F7F3FB]'
                              }`}
                            >
                              {w}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Frosted Search Pill */}
                <div className="student-sky-search flex-1 min-w-0 h-[29px] rounded-full px-2 flex items-center gap-1">
                  <Search size={11.5} className="text-[#564E70] shrink-0" strokeWidth={2} />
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
                    placeholder="搜索课程、资料、同学或提问…"
                    className="w-full min-w-0 bg-transparent text-[9.5px] text-[#221C35] placeholder:text-[#655E7B] outline-none"
                  />
                  {homeSearch && (
                    <button
                      type="button"
                      aria-label="清空"
                      onClick={() => setHomeSearch('')}
                      className="text-[#655E7B] hover:text-[#1E1A2D] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-white">
                  <button
                    type="button"
                    onClick={() => (onSwitchRole && !framed ? onSwitchRole() : setSheet('schedule'))}
                    aria-label="课表速览"
                    className="p-0.5 hover:opacity-85 active:scale-95 transition-all cursor-pointer drop-shadow-[0_1px_3px_rgba(44,32,84,0.38)]"
                  >
                    <ScanLine size={16.5} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMessagesOpen(true)}
                    aria-label="消息通知"
                    className="relative p-0.5 hover:opacity-85 active:scale-95 transition-all cursor-pointer drop-shadow-[0_1px_3px_rgba(44,32,84,0.38)]"
                  >
                    <Bell size={16.5} strokeWidth={1.75} />
                    {unreadBellCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-[6.5px] h-[6.5px] rounded-full bg-[#F28258] ring-[1.5px] ring-white/85" />
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* Instant Search Dropdown */}
            {homeSearchHits && (
              <div className="mx-3.5 -mt-12 mb-14 relative z-30 rounded-[18px] bg-white/95 backdrop-blur-xl border border-white shadow-[0_18px_36px_-14px_rgba(68,52,128,0.28)] p-3 space-y-1.5 view-enter">
                {homeSearchHits.questions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDetailQuestionId(item.id);
                      setResearchSegment('qa');
                      setTab('research');
                      setHomeSearch('');
                    }}
                    className="w-full px-3 py-2 rounded-[11px] bg-[#F7F3FB] hover:bg-[#EFE8FA] flex items-center justify-between text-left text-[12px] cursor-pointer"
                  >
                    <span className="font-medium text-[#1E1A2D] truncate">同问 · {item.clusterTitle}</span>
                    <span className="text-[10.5px] text-[#6A52B8] shrink-0 ml-2">{item.upvotes} 赞</span>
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
                    className="w-full px-3 py-2 rounded-[11px] bg-[#F7F3FB] hover:bg-[#EFE8FA] flex items-center justify-between text-left text-[12px] cursor-pointer"
                  >
                    <span className="font-medium text-[#1E1A2D] truncate">资料 · {res.name}</span>
                    <span className="text-[10.5px] text-[#7D7594] shrink-0 ml-2">{res.fileType}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setTutorInput(homeSearch.trim());
                    setSheet('tutor');
                    setHomeSearch('');
                  }}
                  className="w-full px-3 py-2 rounded-[11px] bg-[#EFE9FA] text-[#5B46A4] text-[11.5px] font-medium flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">问铃后 AI 助教：「{homeSearch.trim()}」</span>
                  <ChevronRight size={13} className="shrink-0" />
                </button>
              </div>
            )}

            {/* 2. FLOATING HORIZONTAL PEEK CAROUSEL */}
            <section className="relative -mt-[52px] z-10 overflow-hidden pb-1">
              <div className="relative flex items-center justify-center">
                <button
                  type="button"
                  aria-label="上一课程"
                  onClick={() => setHeroSlideIdx((i) => (i - 1 + SCHEDULE_SLIDES.length) % SCHEDULE_SLIDES.length)}
                  className="student-dusk-peek absolute left-0 top-1/2 -translate-y-1/2 w-[31px] h-[112px] rounded-r-[18px] overflow-hidden cursor-pointer hover:w-[35px] transition-all"
                >
                  <img
                    src={`${STUDENT_ASSET_BASE}/peek-left-flask.png`}
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover object-right select-none"
                    draggable={false}
                  />
                </button>

                <div className="student-dusk-hero-card w-[79%] min-h-[132px] rounded-[22px] px-4 py-3.5 relative overflow-hidden">
                  <img
                    src={`${STUDENT_ASSET_BASE}/card-hero-book.png`}
                    alt=""
                    aria-hidden="true"
                    className="student-art-fade-left pointer-events-none select-none absolute right-0 top-0 h-full w-[55%] object-cover object-right"
                    draggable={false}
                  />

                  <div className="relative z-10 max-w-[66%]">
                    <div className="flex items-center gap-1 text-[10.5px]">
                      <Calendar size={11.5} className="text-[#6953B5] shrink-0" strokeWidth={2} />
                      <span className="font-medium text-[#3B3454]">今日课表</span>
                      <span className="text-[#9E95B6]">·</span>
                      <span className="text-[#786F92]">{activeSlide.weekLabel}</span>
                    </div>

                    <h1 className="student-dusk-serif text-[21px] font-semibold text-[#1E1A2D] leading-[1.22] mt-1 tracking-[0.01em] truncate">
                      {activeSlide.title}
                    </h1>

                    <div className="mt-1.5 flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-[#4E4766]">
                      <span className="inline-flex items-center gap-1 font-mono-num whitespace-nowrap">
                        <Clock size={10.5} className="text-[#6B56B5] shrink-0" strokeWidth={2} />
                        <span>{activeSlide.time}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                        <MapPin size={10.5} className="text-[#6B56B5] shrink-0" strokeWidth={2} />
                        <span>{activeSlide.room}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSheet('schedule')}
                      className="student-dusk-cta mt-2.5 h-[27px] px-4 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>查看课表</span>
                      <svg width="11" height="9" viewBox="0 0 12 10" fill="none" aria-hidden="true">
                        <path
                          d="M1 8.5C4.2 7.8 6.5 5.4 10.2 1.8M10.2 1.8H6.4M10.2 1.8V5.4"
                          stroke="currentColor"
                          strokeWidth="1.35"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="下一课程"
                  onClick={() => setHeroSlideIdx((i) => (i + 1) % SCHEDULE_SLIDES.length)}
                  className="student-dusk-peek absolute right-0 top-1/2 -translate-y-1/2 w-[31px] h-[112px] rounded-l-[18px] overflow-hidden cursor-pointer hover:w-[35px] transition-all"
                >
                  <img
                    src={`${STUDENT_ASSET_BASE}/peek-right-calendar.png`}
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover object-left select-none"
                    draggable={false}
                  />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-center gap-1.5">
                {SCHEDULE_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`切换到 ${s.title}`}
                    onClick={() => setHeroSlideIdx(idx)}
                    className={`rounded-full transition-all cursor-pointer ${
                      idx === heroSlideIdx ? 'w-[6.5px] h-[6.5px] bg-[#6C4EBE]' : 'w-[5.5px] h-[5.5px] bg-[#D6CCE2]'
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* 3. SIX-COLUMN 3D QUICK-ENTRY ROW */}
            <section className="px-3 pt-2.5 pb-1">
              <div className="grid grid-cols-6 gap-0.5">
                {quickEntries.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="group flex flex-col items-center gap-1 py-0.5 cursor-pointer"
                  >
                    <QuickIconAsset kind={item.key} size={37} />
                    <span className="text-[10px] font-medium text-[#272236] leading-tight whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* 4. ASYMMETRIC BENTO SHOWCASE */}
            <section className="px-3.5 pt-3 grid grid-cols-[1.16fr_0.84fr] gap-2.5">
              <button
                type="button"
                onClick={openLifesaver}
                className="student-dusk-exam-card min-h-[152px] rounded-[20px] p-3.5 relative overflow-hidden flex flex-col justify-between text-left cursor-pointer active:scale-[0.985] transition-transform"
              >
                <img
                  src={`${STUDENT_ASSET_BASE}/card-exam-books.png`}
                  alt=""
                  aria-hidden="true"
                  className="student-art-fade-wide pointer-events-none select-none absolute right-0 bottom-0 h-full w-[62%] object-cover object-right-bottom"
                  draggable={false}
                />

                <div className="relative z-10 flex flex-col items-start">
                  <span className="inline-flex items-center px-2.5 py-[3px] rounded-full bg-[#7A6FA6]/80 text-white text-[9.5px] font-medium leading-none">
                    考前专栏
                  </span>

                  <div className="relative inline-flex items-center mt-2">
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 12 12"
                      fill="none"
                      aria-hidden="true"
                      className="absolute -left-1.5 -top-0.5 text-[#E6AE67]"
                    >
                      <path
                        d="M6 0.8L7.2 4.8L11.2 6L7.2 7.2L6 11.2L4.8 7.2L0.8 6L4.8 4.8L6 0.8Z"
                        fill="currentColor"
                      />
                    </svg>
                    <h2 className="student-dusk-serif text-[19.5px] font-semibold text-[#1D192B] leading-tight tracking-[0.01em]">
                      考前急救
                    </h2>
                  </div>

                  <p className="text-[10px] text-[#5F5874] mt-1">重难点梳理 · 真题训练</p>
                </div>

                <div className="relative z-10 pt-2">
                  <span className="inline-flex items-center gap-1 h-[27px] px-3.5 rounded-full bg-white/92 border border-white text-[10.5px] font-medium text-[#221D34] shadow-[0_4px_12px_-5px_rgba(94,74,148,0.24)]">
                    <span>立即进入</span>
                    <ArrowRight size={11} strokeWidth={2} />
                  </span>
                </div>
              </button>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setSheet('lab_booking')}
                  className="student-dusk-lab-card flex-1 min-h-[71px] rounded-[18px] px-3 py-2.5 relative overflow-hidden flex flex-col justify-center text-left cursor-pointer active:scale-[0.985] transition-transform"
                >
                  <img
                    src={`${STUDENT_ASSET_BASE}/card-lab-flasks.png`}
                    alt=""
                    aria-hidden="true"
                    className="student-art-fade-left pointer-events-none select-none absolute right-0 top-0 h-full w-[48%] object-cover object-right"
                    draggable={false}
                  />
                  <div className="relative z-10 pr-8">
                    <div className="student-dusk-serif text-[14.5px] font-semibold text-[#1E1A2D] leading-tight inline-flex items-center gap-1">
                      <span>实验预约</span>
                      <ArrowRight size={12} className="text-[#3C3454]" strokeWidth={2} />
                    </div>
                    <div className="text-[9.5px] text-[#6F6780] mt-1 whitespace-nowrap">选择实验时间与设备</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSheet('checklist')}
                  className="student-dusk-checklist-card flex-1 min-h-[71px] rounded-[18px] px-3 py-2 flex items-center justify-between gap-1 text-left cursor-pointer active:scale-[0.985] transition-transform"
                >
                  <div className="min-w-0">
                    <div className="student-dusk-serif text-[14.5px] font-semibold text-[#1E1A2D] leading-tight">
                      学习清单
                    </div>
                    <div className="text-[10px] text-[#6C647F] mt-1 font-mono-num whitespace-nowrap">
                      今日 {checkedCount} / {dailyNotes.length} 项
                    </div>
                  </div>
                  <ChecklistProgressRing done={checkedCount} total={dailyNotes.length} size={42} />
                </button>
              </div>
            </section>

            {/* 5. 专题推荐 */}
            <section className="px-3.5 pt-3.5">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-[3.5px] h-[13px] rounded-full rotate-[14deg] bg-gradient-to-b from-[#E7A37A] to-[#C87E6B] inline-block"
                  />
                  <h2 className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D] tracking-[0.01em]">
                    专题推荐
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResearchSegment('lab');
                    setTab('research');
                  }}
                  className="inline-flex items-center gap-0.5 text-[10.5px] text-[#6E6782] hover:text-[#5B46A4] cursor-pointer"
                >
                  <span>查看更多</span>
                  <ChevronRight size={11.5} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setLabFilter('实践案例');
                    setResearchSegment('lab');
                    setTab('research');
                  }}
                  className="student-dusk-topic-lab h-[104px] rounded-[18px] p-2.5 pl-3 relative overflow-hidden text-left cursor-pointer active:scale-[0.985] transition-transform"
                >
                  <img
                    src={`${STUDENT_ASSET_BASE}/card-topic-breadboard.png`}
                    alt=""
                    aria-hidden="true"
                    className="student-art-fade-wide pointer-events-none select-none absolute right-0 bottom-0 h-[92%] w-[56%] object-cover object-right-bottom"
                    draggable={false}
                  />
                  <div className="relative z-10 pt-0.5">
                    <div className="student-dusk-serif text-[14px] font-semibold text-[#1E1A2D] leading-tight">
                      电路实验室
                    </div>
                    <div className="text-[9.5px] text-[#6F6780] mt-1">让抽象原理看得见</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLabFilter('仿真实验');
                    setResearchSegment('lab');
                    setTab('research');
                  }}
                  className="student-dusk-topic-sim h-[104px] rounded-[18px] p-2.5 pl-3 relative overflow-hidden text-left cursor-pointer active:scale-[0.985] transition-transform"
                >
                  <img
                    src={`${STUDENT_ASSET_BASE}/card-topic-oscilloscope.png`}
                    alt=""
                    aria-hidden="true"
                    className="student-art-fade-wide pointer-events-none select-none absolute right-0 bottom-0 h-[92%] w-[55%] object-cover object-right-bottom"
                    draggable={false}
                  />
                  <div className="relative z-10 pt-0.5">
                    <div className="student-dusk-serif text-[14px] font-semibold text-[#1E1A2D] leading-tight">
                      电路仿真工坊
                    </div>
                    <div className="text-[9.5px] text-[#6F6780] mt-1">在线搭建 · 即时验证</div>
                  </div>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: 消息 — Exact Minimal Pure-White Reference Design           */}
        {/* ================================================================= */}
        {tab === 'messages' && (
          <div className="min-h-full flex flex-col">
            {framed && <PhoneStatusBar tone="dark" />}

            {/* Minimalist Top Bar: Hamburger | 消息 | Search + PlusCircle */}
            <header className="px-5 pt-3 pb-3.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="筛选消息"
                onClick={() => setMsgFilterOpen((v) => !v)}
                className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
              >
                <Menu size={22.5} strokeWidth={1.75} />
              </button>

              <h1 className="text-[19.5px] font-semibold text-[#15141F] tracking-[0.03em]">消息</h1>

              <div className="flex items-center gap-3 -mr-0.5">
                <button
                  type="button"
                  aria-label="搜索会话"
                  onClick={() => setMsgSearchOpen((v) => !v)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
                >
                  <Search size={21.5} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="发起提问或新消息"
                  onClick={() => setAskModalOpen(true)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
                >
                  <PlusCircle size={22} strokeWidth={1.7} />
                </button>
              </div>
            </header>

            {/* Optional Expandable Filter Strip (when Hamburger tapped) */}
            {msgFilterOpen && (
              <div className="px-5 pb-3 flex items-center gap-1.5 view-enter">
                {(
                  [
                    { key: 'all', label: '全部' },
                    { key: 'unread', label: '未读' },
                    { key: 'direct', label: '师生私信' },
                    { key: 'group', label: '课程与小组群' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setMsgFilter(f.key)}
                    className={`h-7 px-3 rounded-full text-[11.5px] cursor-pointer transition-colors ${
                      msgFilter === f.key
                        ? 'bg-[#6E56DF] text-white font-medium'
                        : 'bg-[#F5F3FA] text-[#5F5A72]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {/* Optional Expandable Search Bar (when Search icon tapped) */}
            {msgSearchOpen && (
              <div className="px-5 pb-3 view-enter">
                <div className="h-9 px-3 rounded-full bg-[#F5F3FA] flex items-center gap-2">
                  <Search size={14} className="text-[#868098]" />
                  <input
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder="搜索教师、同学或群消息…"
                    className="flex-1 bg-transparent text-[12.5px] text-[#1E1A2D] placeholder:text-[#9690A8] outline-none"
                    autoFocus
                  />
                  {msgSearch && (
                    <button type="button" onClick={() => setMsgSearch('')} className="text-[#868098] cursor-pointer">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Clean Conversation List matching Reference Spacing & Dividers */}
            <div className="flex-1 px-5">
              {visibleConversations.length === 0 ? (
                <div className="py-16 text-center text-[13px] text-[#8E88A0]">暂无匹配的会话记录</div>
              ) : (
                visibleConversations.map((conv, idx) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleOpenConversation(conv.id)}
                    className="w-full py-[15px] flex items-center gap-3.5 text-left group cursor-pointer active:bg-[#FAFAFC] transition-colors"
                  >
                    {/* Avatar (50x50 exact size + top-right coral unread dot) */}
                    <div className="relative shrink-0">
                      {conv.avatarKind === 'photo' && conv.avatarSrc ? (
                        <img
                          src={conv.avatarSrc}
                          alt={conv.name}
                          className="w-[50px] h-[50px] rounded-full object-cover select-none"
                          draggable={false}
                        />
                      ) : conv.avatarKind === 'group_purple' ? (
                        <div className="w-[50px] h-[50px] rounded-[19px] bg-[#E3E2FA] flex items-center justify-center text-[#8B83DE]">
                          <Users size={24} strokeWidth={1.8} fill="#8E86E0" fillOpacity="0.9" />
                        </div>
                      ) : (
                        <div className="w-[50px] h-[50px] rounded-full bg-[#FDECE0] flex items-center justify-center text-[#DE9256]">
                          <FlaskConical size={23} strokeWidth={1.7} />
                        </div>
                      )}

                      {conv.unread && (
                        <span className="absolute -top-[1px] -right-[1px] w-[9.5px] h-[9.5px] rounded-full bg-[#EE5A4B] ring-[2px] ring-white" />
                      )}
                    </div>

                    {/* Text Body + Inset Hairline Divider */}
                    <div
                      className={`flex-1 min-w-0 py-0.5 ${
                        idx < visibleConversations.length - 1 ? 'border-b border-[#F2F1F6] pb-[15px] -mb-[15px]' : ''
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[16px] font-semibold text-[#181722] truncate leading-snug">
                          {conv.name}
                        </span>
                        <span className="text-[12px] text-[#8E8B9B] tabular-nums shrink-0">{conv.time}</span>
                      </div>
                      <p className="text-[13px] text-[#6D6A7C] truncate mt-1 leading-snug">{conv.preview}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: 研学 (电路实验室 / 仿真工坊 + 同问广场)                     */}
        {/* ================================================================= */}
        {tab === 'research' && (
          <div className="min-h-full flex flex-col pb-4 student-dusk-app">
            {framed && <PhoneStatusBar tone="dark" />}

            <header className="px-4.5 pt-3 pb-3 flex items-center justify-between gap-2">
              <div>
                <h1 className="student-dusk-serif text-[20px] font-semibold text-[#1E1A2D]">研学实践</h1>
                <p className="text-[11px] text-[#786F92] mt-0.5">电路实验室 · 仿真工坊 · 同问广场</p>
              </div>
              <div className="inline-flex p-0.5 rounded-full bg-white/80 border border-white shadow-xs">
                <button
                  type="button"
                  onClick={() => setResearchSegment('lab')}
                  className={`px-3 py-1 rounded-full text-[11px] cursor-pointer transition-all ${
                    researchSegment === 'lab' ? 'bg-[#6E56DF] text-white font-medium shadow-xs' : 'text-[#6A6280]'
                  }`}
                >
                  实验工坊
                </button>
                <button
                  type="button"
                  onClick={() => setResearchSegment('qa')}
                  className={`px-3 py-1 rounded-full text-[11px] cursor-pointer transition-all ${
                    researchSegment === 'qa' ? 'bg-[#6E56DF] text-white font-medium shadow-xs' : 'text-[#6A6280]'
                  }`}
                >
                  同问广场
                </button>
              </div>
            </header>

            {researchSegment === 'lab' ? (
              <div className="px-4 space-y-3.5">
                <section className="student-dusk-subcard rounded-[18px] p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-[13px] font-semibold text-[#1E1A2D] inline-flex items-center gap-1.5">
                      <Calendar size={13.5} className="text-[#6C54B8]" />
                      <span>实验室工位预约</span>
                    </span>
                    <span className="text-[10.5px] text-[#807798]">点击即时预约</span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {state.labSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => onBookLabSlot(slot.id)}
                        className={`shrink-0 w-[104px] rounded-[13px] p-2.5 border text-left cursor-pointer transition-colors ${
                          slot.booked
                            ? 'bg-[#EFE9FB] border-[#C9BCEB]'
                            : 'bg-[#F8F4FB] border-transparent hover:border-[#DDD3F2]'
                        }`}
                      >
                        <div className="flex justify-between text-[11.5px] font-semibold text-[#1E1A2D]">
                          <span>{slot.dayLabel}</span>
                          <span className="font-mono-num text-[10.5px] text-[#7D7496]">{slot.dateNum}</span>
                        </div>
                        <div className="font-mono-num text-[10px] text-[#635C78] mt-1">{slot.timeRange}</div>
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
                      className={`h-7 px-3 rounded-full text-[11.5px] shrink-0 cursor-pointer transition-colors ${
                        labFilter === k ? 'bg-[#6E56DF] text-white font-medium' : 'bg-white/85 border border-white text-[#67607C]'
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
                      <div key={ex.id} className="student-dusk-subcard rounded-[16px] p-3.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-[12px] bg-[#F2ECFA] flex items-center justify-center shrink-0">
                          <FlaskConical size={18} className="text-[#6B54B6]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-[13px] font-semibold text-[#1E1A2D] truncate">{ex.title}</h3>
                            {ex.externalUrl && (
                              <a
                                href={ex.externalUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-[#6B54B6] font-medium"
                              >
                                <span>进入仿真</span>
                                <ExternalLink size={11} />
                              </a>
                            )}
                          </div>
                          <p className="text-[11.5px] text-[#6E6684] truncate mt-0.5">{ex.summary}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              <div className="px-4 space-y-3">
                <div className="flex items-center gap-2">
                  <RecessedSearchInput value={qaSearch} onChange={setQaSearch} placeholder="搜索同问问题关键词…" className="flex-1" />
                  <button
                    type="button"
                    onClick={() => setAskModalOpen(true)}
                    className="student-dusk-cta h-9 px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus size={13.5} />
                    <span>提问</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setQaKp('all')}
                    className={`h-7 px-2.5 rounded-full text-[11px] shrink-0 cursor-pointer ${
                      qaKp === 'all' ? 'bg-[#6E56DF] text-white font-medium' : 'bg-white/85 text-[#67607C]'
                    }`}
                  >
                    全部
                  </button>
                  {state.knowledgePoints.map((kp) => (
                    <button
                      key={kp.id}
                      type="button"
                      onClick={() => setQaKp(kp.id)}
                      className={`h-7 px-2.5 rounded-full text-[11px] shrink-0 cursor-pointer ${
                        qaKp === kp.id ? 'bg-[#6E56DF] text-white font-medium' : 'bg-white/85 text-[#67607C]'
                      }`}
                    >
                      {kp.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {QUESTION_TYPES.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setQaType(tp)}
                      className={`h-6 px-2.5 rounded-[7px] text-[10.5px] shrink-0 cursor-pointer ${
                        qaType === tp ? 'bg-[#EFE9FB] text-[#5D48A6] font-medium' : 'bg-white/60 text-[#7A7290]'
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-num text-[#7E7694]">{filteredQuestions.length} 条同问</span>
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
                          qaSort === s.key ? 'bg-[#EFE9FB] text-[#5D48A6] font-medium' : 'text-[#827A98]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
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
                          className="student-dusk-subcard rounded-[16px] p-3.5 cursor-pointer hover:bg-white transition-colors"
                        >
                          <h3 className="text-[13.5px] font-semibold text-[#1E1A2D] leading-snug line-clamp-2">
                            {item.clusterTitle}
                          </h3>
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
                              className={`h-7 px-2 rounded-[8px] font-mono-num text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                                item.upvotedByMe ? 'bg-[#6E56DF] text-white' : 'bg-[#F4EFF9] text-[#5F5874]'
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
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: 我的 — Exact Sky-Leaf Portrait + 学习空间 + 通用服务       */}
        {/* ================================================================= */}
        {tab === 'profile' && (
          <div className="min-h-full flex flex-col pb-2 relative">
            {/* Top Dreamy Pale-Sky & Sunlit Leaf Canopy Backdrop */}
            <div className="relative shrink-0">
              <img
                src={`${STUDENT_ASSET_BASE}/profile-sky-header.jpg`}
                alt=""
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-x-0 top-0 w-full h-[156px] object-cover object-top"
                draggable={false}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[76px] h-[82px]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.68) 54%, rgba(255,255,255,0.96) 86%, #FFFFFF 100%)',
                }}
              />

              <div className="relative z-10">
                {framed && <PhoneStatusBar tone="dark" />}

                {/* Top-right Settings Gear */}
                <div className={`px-5 flex justify-end ${framed ? 'pt-0.5' : 'pt-3'}`}>
                  <button
                    type="button"
                    aria-label="个性化设置"
                    onClick={() => setSheet('settings')}
                    className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-[#1F1D2B] hover:bg-white/60 cursor-pointer transition-colors"
                  >
                    <Settings size={20.5} strokeWidth={1.65} />
                  </button>
                </div>

                {/* Student Identity Row */}
                <div className="px-5 -mt-0.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={`${STUDENT_ASSET_BASE}/avatar-lin.png`}
                      alt={student.name}
                      className="w-[78px] h-[78px] rounded-full object-cover ring-[2px] ring-white/95 shadow-[0_8px_20px_-8px_rgba(74,62,130,0.24)] shrink-0 select-none"
                      draggable={false}
                    />
                    <div className="min-w-0">
                      <div className="text-[21px] font-semibold text-[#181722] leading-tight tracking-[0.01em]">
                        {student.name}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#6D6B7D]">
                        <span className="tabular-nums">ID: 20240103</span>
                        <button
                          type="button"
                          aria-label="复制学号"
                          onClick={() => {
                            navigator.clipboard?.writeText('20240103');
                            setIdCopied(true);
                            triggerToast('已复制学号 20240103');
                            window.setTimeout(() => setIdCopied(false), 1600);
                          }}
                          className="text-[#7D7A8D] hover:text-[#715CE2] cursor-pointer"
                        >
                          {idCopied ? <Check size={13} className="text-[#3E8E72]" /> : <Copy size={13} strokeWidth={1.65} />}
                        </button>
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-[#6D6B7D]">电气工程 · 2401 班</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label="查看学习档案"
                    onClick={() => setSheet('learning_archive')}
                    className="p-1 text-[#9996A8] hover:text-[#715CE2] cursor-pointer shrink-0"
                  >
                    <ChevronRight size={17} strokeWidth={1.7} />
                  </button>
                </div>

                {/* 3-Column Minimalist Stat Strip (12 学习记录 | 8 我的收藏 | 4 实验预约) */}
                <div className="px-5 pt-3 pb-2.5 grid grid-cols-3 items-center text-center">
                  {[
                    { val: 12, label: '学习记录', onClick: () => setSheet('learning_archive') },
                    { val: 8, label: '我的收藏', onClick: () => { setCoursewareFolder(null); setSheet('courseware'); } },
                    { val: Math.max(4, state.labSlots.filter((s) => s.booked).length + 3), label: '实验预约', onClick: () => setSheet('lab_booking') },
                  ].map((st, idx) => (
                    <button
                      key={st.label}
                      type="button"
                      onClick={st.onClick}
                      className="relative py-0.5 cursor-pointer group"
                    >
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-px h-[22px] bg-[#ECEAF2]"
                        />
                      )}
                      <div className="tabular-nums text-[18.5px] font-semibold text-[#181722] leading-tight group-hover:text-[#715CE2] transition-colors">
                        {st.val}
                      </div>
                      <div className="text-[11.5px] text-[#727082] mt-1">{st.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Featured Banner Card: 我的学习档案 */}
            <div className="px-4">
              <button
                type="button"
                onClick={() => setSheet('learning_archive')}
                className="student-profile-archive-card w-full min-h-[78px] rounded-[21px] px-4.5 py-3 relative overflow-hidden flex items-center justify-between text-left cursor-pointer active:scale-[0.985] transition-transform"
              >
                <img
                  src={`${STUDENT_ASSET_BASE}/profile-archive-books.png`}
                  alt=""
                  aria-hidden="true"
                  className="student-art-fade-left pointer-events-none select-none absolute right-[28px] top-0 h-full w-[45%] object-cover object-center"
                  draggable={false}
                />

                <div className="relative z-10">
                  <div className="student-dusk-serif text-[18.5px] font-semibold text-[#1B1829] leading-tight">
                    我的学习档案
                  </div>
                  <div className="text-[11px] text-[#6F6C80] mt-1.5">学习进度 · 知识掌握 · 成长分析</div>
                </div>

                <span className="relative z-10 w-[24px] h-[24px] rounded-full bg-white/95 shadow-[0_2px_8px_rgba(98,84,158,0.12)] flex items-center justify-center text-[#585074] shrink-0">
                  <ChevronRight size={14} strokeWidth={2} />
                </span>
              </button>
            </div>

            {/* 学习空间 (4x2 Pastel 3D Icons Grid) */}
            <section className="px-4.5 pt-3.5">
              <div className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-[3.5px] h-[14px] rounded-full rotate-[14deg] bg-gradient-to-b from-[#AEA3EE] to-[#8C7DDC] inline-block"
                />
                <h2 className="text-[15.5px] font-semibold text-[#181722]">学习空间</h2>
              </div>

              <div className="grid grid-cols-4 gap-y-2 gap-x-1 pt-2 pb-3 border-b border-[#F2F1F6]">
                {profileSpaceItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="group flex flex-col items-center gap-0.5 cursor-pointer"
                  >
                    <ProfileSpaceIcon kind={item.key} size={42} />
                    <span className="text-[11.5px] font-medium text-[#2A2838] whitespace-nowrap">{item.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* 通用服务 (4 Crisp Minimalist Outline Rows) */}
            <section className="px-4.5 pt-3 pb-2">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span
                  aria-hidden="true"
                  className="w-[3.5px] h-[14px] rounded-full rotate-[14deg] bg-gradient-to-b from-[#AEA3EE] to-[#8C7DDC] inline-block"
                />
                <h2 className="text-[15.5px] font-semibold text-[#181722]">通用服务</h2>
              </div>

              <div>
                {[
                  { icon: Palette, label: '个性化设置', onClick: () => setSheet('settings') },
                  { icon: ShieldCheck, label: '账号与安全', onClick: () => triggerToast('当前账号已绑定校园统一认证（安全状态良好）') },
                  { icon: Headphones, label: '帮助与反馈', onClick: () => { setTutorInput('我想反馈使用建议：'); setSheet('tutor'); } },
                  { icon: Info, label: '关于铃后', onClick: () => setSheet('about') },
                ].map((row, idx, arr) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.label}
                      type="button"
                      onClick={row.onClick}
                      className="w-full py-[9.5px] flex items-center justify-between text-left cursor-pointer hover:bg-[#FAFAFD] rounded-[10px] px-1 -mx-1 transition-colors relative"
                    >
                      <span className="inline-flex items-center gap-3 text-[13.5px] font-normal text-[#1E1D2A]">
                        <Icon size={19} strokeWidth={1.55} className="text-[#3E3C4C]" />
                        <span>{row.label}</span>
                      </span>
                      <ChevronRight size={15.5} strokeWidth={1.6} className="text-[#A4A0B4]" />
                      {idx < arr.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-[34px] right-1 bottom-0 h-px bg-[#F3F2F7]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* UNIFIED FLOATING CAPSULE DOCK + CENTER RAISED LAVENDER AI ORB     */}
      {/* (首页 / 消息 / [AI 助教星芒球] / 研学 / 我的)                      */}
      {/* ================================================================= */}
      <div className="shrink-0 px-2.5 pt-1 pb-[max(0.55rem,env(safe-area-inset-bottom))] relative z-20">
        <nav
          aria-label="学生端底部导航"
          className="student-floating-dock h-[58px] rounded-[29px] grid grid-cols-5 items-center px-1 relative"
        >
          {(['home', 'messages'] as const).map((key) => {
            const active = tab === key;
            const label = key === 'home' ? '首页' : '消息';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative flex flex-col items-center justify-center gap-[3px] py-1 cursor-pointer transition-colors ${
                  active ? 'text-[#715CE2] font-medium' : 'text-[#5C596B] font-normal'
                }`}
              >
                <span className="relative inline-flex">
                  <StudentDockIcon kind={key} active={active} />
                  {key === 'messages' && unreadBellCount > 0 && !active && tab !== 'profile' && (
                    <span className="absolute -top-0.5 -right-1 w-[6.5px] h-[6.5px] rounded-full bg-[#EE5A4B] ring-[1.5px] ring-white" />
                  )}
                </span>
                <span className="text-[10.5px] leading-none">{label}</span>
              </button>
            );
          })}

          {/* Center Raised Soft-Neumorphic Lavender Sparkle AI Orb */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setSheet('tutor')}
              aria-label="唤起铃后 AI 助教"
              title="铃后 AI 助教"
              className="student-dock-ai-orb -mt-2 w-[56px] h-[56px] rounded-full flex items-center justify-center cursor-pointer"
            >
              <CenterAIOrbIcon />
            </button>
          </div>

          {(['research', 'profile'] as const).map((key) => {
            const active = tab === key;
            const label = key === 'research' ? '研学' : '我的';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative flex flex-col items-center justify-center gap-[3px] py-1 cursor-pointer transition-colors ${
                  active ? 'text-[#715CE2] font-medium' : 'text-[#5C596B] font-normal'
                }`}
              >
                <StudentDockIcon kind={key} active={active} />
                <span className="text-[10.5px] leading-none">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ================================================================= */}
      {/* LIVE INTERACTIVE CONVERSATION CHAT DETAIL SHEET                   */}
      {/* ================================================================= */}
      {activeConv && (
        <div className="absolute inset-0 z-40 bg-[#FAF8FC] flex flex-col view-enter">
          {framed && (
            <div className="bg-white">
              <PhoneStatusBar tone="dark" />
            </div>
          )}
          <div className="h-[50px] px-4 bg-white border-b border-[#F1EEF7] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setActiveConvId(null)}
              className="inline-flex items-center gap-1 text-[13px] text-[#555068] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>消息</span>
            </button>
            <div className="text-center min-w-0">
              <div className="text-[14.5px] font-semibold text-[#181624] truncate">{activeConv.name}</div>
              <div className="text-[10px] text-[#8A849C] truncate">{activeConv.roleLabel}</div>
            </div>
            <span className="w-10" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
            {activeConv.messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[82%] px-3.5 py-2.5 rounded-[16px] text-[13px] leading-relaxed ${
                    m.sender === 'me'
                      ? 'bg-[#6E56DF] text-white rounded-br-[5px]'
                      : 'bg-white border border-[#EFEBF6] text-[#1E1A2D] rounded-bl-[5px] shadow-2xs'
                  }`}
                >
                  {m.text}
                </div>
                <span className="text-[10px] text-[#9A94AC] mt-1 px-1 font-mono-num">{m.time}</span>
              </div>
            ))}
          </div>

          <div className="p-3 bg-white border-t border-[#F1EEF7] flex items-center gap-2 shrink-0">
            <input
              value={convDraft}
              onChange={(e) => setConvDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendConvReply()}
              placeholder={`发消息给 ${activeConv.name}…`}
              className="flex-1 h-9.5 px-3.5 rounded-full bg-[#F5F3FA] text-[12.5px] text-[#1E1A2D] placeholder:text-[#928CA4] outline-none focus:bg-white focus:ring-1 focus:ring-[#6E56DF]/40"
            />
            <button
              type="button"
              disabled={!convDraft.trim()}
              onClick={handleSendConvReply}
              className="student-dusk-cta w-9.5 h-9.5 rounded-full flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send size={13.5} />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DETAIL QUESTION SHEET                                             */}
      {/* ================================================================= */}
      {detailQuestion && (
        <div className="absolute inset-0 z-40 student-dusk-app flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white/86 backdrop-blur-xl border-b border-white flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setDetailQuestionId(null)}
              className="inline-flex items-center gap-1 text-[12.5px] text-[#5E5774] cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>返回同问</span>
            </button>
            <StatusPill label={detailQuestion.questionType} tone="neutral" />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            <h2 className="student-dusk-serif text-[17px] font-semibold text-[#1E1A2D] leading-snug">
              {detailQuestion.clusterTitle}
            </h2>
            <p className="text-[13px] text-[#57506B] leading-relaxed">{detailQuestion.content}</p>
            <div className="student-dusk-subcard rounded-[16px] p-4 space-y-1.5">
              <div className="text-[12px] font-semibold text-[#644EB0]">AI 启发参考思路</div>
              <p className="text-[12.5px] text-[#352F4A] leading-relaxed">{detailQuestion.aiDraftReply}</p>
            </div>
            {detailQuestion.officialReply && (
              <div className="rounded-[16px] bg-gradient-to-br from-[#FBF2EE] to-[#F3EAFA] border border-white p-4 space-y-1.5">
                <div className="text-[12px] font-semibold text-[#5944A2]">教师权威解答</div>
                <p className="text-[12.5px] text-[#352F4A] leading-relaxed">{detailQuestion.officialReply}</p>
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

      {/* ================================================================= */}
      {/* ASK QUESTION MODAL                                                */}
      {/* ================================================================= */}
      {askModalOpen && (
        <div className="absolute inset-0 z-40 bg-[#1E1834]/35 backdrop-blur-xs flex items-end" onClick={() => setAskModalOpen(false)}>
          <form
            onSubmit={handleSubmitAsk}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[24px] bg-[#FBF8FD] border-t border-white p-5 space-y-3 view-enter"
          >
            <div className="flex items-center justify-between">
              <h3 className="student-dusk-serif text-[16px] font-semibold text-[#1E1A2D]">发起同问</h3>
              <button type="button" onClick={() => setAskModalOpen(false)} className="text-[#7D7594] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={askKp}
                onChange={(e) => setAskKp(e.target.value)}
                className="h-9 px-2.5 rounded-[10px] bg-white border border-[#E5DDF2] text-[12px] outline-none"
              >
                {state.knowledgePoints.map((kp) => (
                  <option key={kp.id} value={kp.id}>
                    {kp.shortLabel}
                  </option>
                ))}
              </select>
              <select
                required
                value={askType}
                onChange={(e) => setAskType(e.target.value as QuestionCategory)}
                className="h-9 px-2.5 rounded-[10px] bg-white border border-[#E5DDF2] text-[12px] outline-none"
              >
                {(['概念辨析', '计算求解', '实验现象', '考试真题'] as const).map((t) => (
                  <option key={t} value={t}>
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
              className="w-full h-9 px-3 rounded-[10px] bg-white border border-[#E5DDF2] text-[12.5px] outline-none"
            />
            <textarea
              required
              rows={3}
              value={askContent}
              onChange={(e) => setAskContent(e.target.value)}
              placeholder="补充你的推导步骤或困惑…"
              className="w-full p-3 rounded-[10px] bg-white border border-[#E5DDF2] text-[12.5px] outline-none"
            />
            <div className="flex items-center justify-between">
              <HardwareSwitch checked={askAnon} onChange={setAskAnon} label="匿名发布" size="sm" />
              <button type="submit" className="student-dusk-cta h-8.5 px-5 rounded-full text-[12px] font-medium cursor-pointer">
                发布
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* FULL-SCREEN INTERACTIVE SUB-SHEETS                                */}
      {/* ================================================================= */}
      {sheet && (
        <div className="absolute inset-0 z-40 student-dusk-app flex flex-col view-enter">
          {framed && (
            <div className="bg-white/84">
              <PhoneStatusBar tone="dark" />
            </div>
          )}
          <div className="h-[50px] px-4 bg-white/84 backdrop-blur-xl border-b border-white flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="inline-flex items-center gap-1 text-[12.5px] text-[#5C5472] cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>返回</span>
            </button>
            <span className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D]">
              {sheet === 'tutor'
                ? 'AI 助教'
                : sheet === 'courseware'
                ? '课程资料'
                : sheet === 'homework'
                ? '作业中心'
                : sheet === 'quiz'
                ? '课后微测'
                : sheet === 'lifesaver'
                ? '考前急救'
                : sheet === 'schedule'
                ? '我的课程与课表'
                : sheet === 'checklist'
                ? '学习清单与笔记'
                : sheet === 'lab_booking'
                ? '实验预约'
                : sheet === 'mistakes'
                ? '错题本'
                : sheet === 'learning_archive'
                ? '我的学习档案'
                : sheet === 'settings'
                ? '个性化设置'
                : sheet === 'about'
                ? '关于铃后'
                : '更多学习工具'}
            </span>
            <span className="w-10" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
            {/* LEARNING ARCHIVE / REPORT SHEET */}
            {sheet === 'learning_archive' && (
              <div className="space-y-3.5">
                <div className="student-profile-archive-card rounded-[20px] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-[#6F668A]">综合学情过程预估</div>
                    <div className="font-mono-num text-[28px] font-semibold text-[#5B45AC] leading-tight mt-0.5">
                      {student.predictedGrade} <span className="text-[12px] font-normal text-[#79718E]">分</span>
                    </div>
                    <div className="text-[11px] text-[#756D8A] mt-1">{studentClass.name} · 第 12 教学周</div>
                  </div>
                  <ChecklistProgressRing done={student.predictedGrade} total={100} size={56} />
                </div>

                <section className="student-dusk-subcard rounded-[18px] p-4">
                  <h2 className="student-dusk-serif text-[14.5px] font-semibold text-[#1E1A2D] mb-1">各章节知识掌握度</h2>
                  <div className="divide-y divide-[#EFE8F6]">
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
            )}

            {/* MISTAKES LEDGER SHEET */}
            {sheet === 'mistakes' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[12px] text-[#726A88]">按知识点自动聚类</span>
                  <span className="font-mono-num text-[11.5px] text-[#6E56DF] font-medium">
                    共 {student.wrongKpIds.length} 簇待固
                  </span>
                </div>
                {student.wrongKpIds.map((kpId) => {
                  const kp = state.knowledgePoints.find((k) => k.id === kpId);
                  if (!kp) return null;
                  return (
                    <div key={kp.id} className="student-dusk-subcard rounded-[18px] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D]">{kp.shortLabel}</span>
                        <span className="font-mono-num text-[11.5px] px-2 py-0.5 rounded-full bg-[#F2ECFA] text-[#6850BA]">
                          掌握度 {student.mastery[kp.id]}%
                        </span>
                      </div>
                      <p className="text-[12px] text-[#635C78] leading-relaxed">易错点：{kp.commonPitfall}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSheet('tutor');
                          handleSendTutor(`请帮我梳理「${kp.title}」的解题避坑步骤`);
                        }}
                        className="student-dusk-cta h-7.5 px-3.5 rounded-full text-[11px] font-medium cursor-pointer"
                      >
                        让 AI 助教精讲
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* SETTINGS SHEET */}
            {sheet === 'settings' && (
              <div className="space-y-3">
                <div className="student-dusk-subcard rounded-[18px] divide-y divide-[#F2EEF7]">
                  <div className="p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[13.5px] font-medium text-[#1E1A2D]">每日学习清单提醒</div>
                      <div className="text-[11px] text-[#7E7792] mt-0.5">晚间 20:00 推送未完成微测与作业</div>
                    </div>
                    <HardwareSwitch checked={remindDaily} onChange={setRemindDaily} label="" size="sm" />
                  </div>
                  <div className="p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[13.5px] font-medium text-[#1E1A2D]">深夜免打扰模式</div>
                      <div className="text-[11px] text-[#7E7792] mt-0.5">23:00 – 07:00 静音课程群提醒</div>
                    </div>
                    <HardwareSwitch checked={nightQuiet} onChange={setNightQuiet} label="" size="sm" />
                  </div>
                </div>
                {onSwitchRole && (
                  <button
                    type="button"
                    onClick={onSwitchRole}
                    className="w-full h-10 rounded-full bg-white border border-[#E5DDF2] text-[12.5px] font-medium text-[#5A46A2] cursor-pointer"
                  >
                    切换至教师工作台
                  </button>
                )}
              </div>
            )}

            {/* ABOUT AFTERBELL SHEET */}
            {sheet === 'about' && (
              <div className="student-dusk-hero-card rounded-[22px] p-5 text-center space-y-3">
                <div className="flex justify-center">
                  <AfterBellDuskEmblem size={56} />
                </div>
                <div className="student-dusk-serif text-[20px] font-semibold text-[#1E1A2D]">铃后 AFTERBELL</div>
                <p className="text-[12px] text-[#605975] leading-relaxed">
                  铃声之后，求知仍在继续。面向大学生与高校教师的新一代 AI 智能伴学与教学协同空间。
                </p>
                {onBackToLanding && (
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    className="student-dusk-cta h-9 px-5 rounded-full text-[12px] font-medium cursor-pointer"
                  >
                    访问铃后产品官网
                  </button>
                )}
              </div>
            )}

            {/* SCHEDULE SHEET */}
            {sheet === 'schedule' && (
              <div className="space-y-2.5">
                {SCHEDULE_SLIDES.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setHeroSlideIdx(idx);
                      setSheet(null);
                    }}
                    className={`w-full rounded-[18px] p-3.5 text-left transition-all cursor-pointer ${
                      idx === heroSlideIdx ? 'student-dusk-hero-card' : 'student-dusk-subcard'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="student-dusk-serif text-[16px] font-semibold text-[#1E1A2D]">{item.title}</span>
                      <span className="text-[10.5px] text-[#6B54B6] font-mono-num">{item.time}</span>
                    </div>
                    <div className="text-[11.5px] text-[#665E7C] mt-1">{item.chapter}</div>
                    <div className="text-[10.5px] text-[#837B99] mt-1">
                      {item.room} · {item.teacher}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* CHECKLIST SHEET */}
            {sheet === 'checklist' && (
              <div className="space-y-3">
                <div className="student-dusk-checklist-card rounded-[20px] p-4 flex items-center justify-between">
                  <div>
                    <div className="student-dusk-serif text-[17px] font-semibold text-[#1E1A2D]">今日学习进度</div>
                    <div className="text-[11.5px] text-[#6E6684] mt-0.5 font-mono-num">
                      已完成 {checkedCount} / {dailyNotes.length} 项任务
                    </div>
                  </div>
                  <ChecklistProgressRing done={checkedCount} total={dailyNotes.length} size={52} />
                </div>

                <div className="space-y-2">
                  {dailyNotes.map((item) => {
                    const done = !!notesChecked[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setNotesChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                        className="student-dusk-subcard w-full rounded-[16px] p-3.5 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            done ? 'bg-[#6E56DF] text-white' : 'bg-[#F4EFF9] border border-[#D4C8EB]'
                          }`}
                        >
                          {done && <Check size={12} strokeWidth={2.6} />}
                        </span>
                        <div className="min-w-0">
                          <div className={`text-[13px] ${done ? 'line-through text-[#8D85A2]' : 'font-medium text-[#1E1A2D]'}`}>
                            {item.label}
                          </div>
                          <div className="text-[10.5px] text-[#847C99] mt-0.5">{item.sub}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LAB BOOKING SHEET */}
            {sheet === 'lab_booking' && (
              <div className="space-y-3">
                <div className="student-dusk-lab-card rounded-[18px] p-4">
                  <div className="student-dusk-serif text-[16px] font-semibold text-[#1E1A2D]">选择实验时间与示波器工位</div>
                  <p className="text-[11.5px] text-[#6C647F] mt-1">预约后将自动同步至课程实验考勤表，可随时取消改期。</p>
                </div>
                <div className="space-y-2.5">
                  {state.labSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onBookLabSlot(slot.id)}
                      className={`w-full rounded-[16px] p-3.5 flex items-center justify-between text-left border transition-all cursor-pointer ${
                        slot.booked ? 'bg-[#EFE9FB] border-[#C9BCEB]' : 'student-dusk-subcard border-white'
                      }`}
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#1E1A2D]">
                          {slot.dayLabel}（{slot.dateNum}）· {slot.timeRange}
                        </div>
                        <div className="text-[11px] text-[#756D8A] mt-0.5">电工电子实验中心 B204 · 示波器工位</div>
                      </div>
                      <StatusPill label={slot.booked ? '已预约' : `余 ${slot.seatsLeft} 位`} tone={slot.booked ? 'accent' : 'neutral'} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MORE TOOLS SHEET */}
            {sheet === 'more' && (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { title: '作业中心与验真', sub: '提交实验报告 + 10 秒验真', icon: ClipboardList, onClick: () => setSheet('homework') },
                  {
                    title: '同问广场',
                    sub: `${state.questions.length} 条高频同学提问`,
                    icon: MessageCircleQuestion,
                    onClick: () => {
                      setSheet(null);
                      setResearchSegment('qa');
                      setTab('research');
                    },
                  },
                  {
                    title: '电路仿真工坊',
                    sub: '在线搭建电路与实时波形',
                    icon: FlaskConical,
                    onClick: () => {
                      setSheet(null);
                      setLabFilter('仿真实验');
                      setResearchSegment('lab');
                      setTab('research');
                    },
                  },
                  { title: '考前急救单', sub: '基于个人错题一键生成', icon: Zap, onClick: openLifesaver },
                  { title: '今日完整课表', sub: '查看本周 5 门在修课程', icon: Calendar, onClick: () => setSheet('schedule') },
                  { title: '学习清单打卡', sub: `今日进度 ${checkedCount}/${dailyNotes.length}`, icon: Sparkles, onClick: () => setSheet('checklist') },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={item.onClick}
                      className="student-dusk-subcard rounded-[18px] p-4 text-left space-y-2.5 cursor-pointer hover:bg-white transition-colors"
                    >
                      <div className="w-9 h-9 rounded-[11px] bg-[#F1EBFA] text-[#6A52B8] flex items-center justify-center">
                        <Icon size={17} />
                      </div>
                      <div>
                        <div className="text-[13px] font-semibold text-[#1E1A2D]">{item.title}</div>
                        <div className="text-[10.5px] text-[#78708D] mt-0.5">{item.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* AI TUTOR SHEET */}
            {sheet === 'tutor' && (
              <div className="flex flex-col h-full justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {['含受控源求等效电阻', '换路瞬间电容电压', '串联谐振过压原因'].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSendTutor(q)}
                        className="px-2.5 py-1 rounded-full bg-white/85 border border-white text-[11px] text-[#5B499B] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  {tutorMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-[16px] text-[12.5px] leading-relaxed whitespace-pre-line ${
                        m.role === 'user' ? 'bg-[#6E56DF] text-white ml-8' : 'student-dusk-subcard text-[#221D35]'
                      }`}
                    >
                      {m.content}
                    </div>
                  ))}
                  {tutorLoading && <LatticeLoader label="正在引导拆解…" />}
                </div>
                <div className="flex gap-2 pt-2 sticky bottom-0">
                  <input
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendTutor()}
                    placeholder="输入卡壳的电路步骤…"
                    className="flex-1 h-9.5 px-3.5 rounded-full bg-white/90 border border-[#E6DDF2] text-[12.5px] outline-none focus:border-[#6E56DF]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendTutor()}
                    disabled={!tutorInput.trim()}
                    className="student-dusk-cta w-9.5 h-9.5 rounded-full flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send size={13} />
                  </button>
                </div>
              </div>
            )}

            {/* COURSEWARE SHEET */}
            {sheet === 'courseware' && (() => {
              const stuFolders: { key: ResourceFileType; title: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
                { key: 'PPT', title: '课程课件', icon: Presentation },
                { key: 'PDF', title: '讲义真题', icon: FileText },
                { key: '实践案例', title: '实验案例', icon: FlaskConical },
                { key: '演示视频', title: '演示视频', icon: Film },
              ];
              const publicList = state.resources;
              for (const type of ['DOC', 'MD', '其他'] as const) {
                if (publicList.some((r) => r.fileType === type)) {
                  stuFolders.push({ key: type, title: type === '其他' ? '其他资料' : `${type} 文档`, icon: BookOpen });
                }
              }
              if (!coursewareFolder) {
                return (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {stuFolders.map((f) => {
                      const Icon = f.icon;
                      const cnt = publicList.filter((r) => r.fileType === f.key).length;
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setCoursewareFolder(f.key)}
                          className="student-dusk-subcard rounded-[18px] p-5 flex flex-col items-center text-center gap-2.5 cursor-pointer hover:bg-white transition-colors"
                        >
                          <div className="w-11 h-11 rounded-[14px] bg-[#F1EBFA] text-[#6952B6] flex items-center justify-center">
                            <Icon size={20} strokeWidth={1.7} />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold text-[#1E1A2D]">{f.title}</div>
                            <div className="text-[11px] font-mono-num text-[#7E7694] mt-0.5">{cnt} 份</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              }
              const folderFiles = publicList.filter((r) => r.fileType === coursewareFolder);
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setCoursewareFolder(null)}
                      className="h-8 px-3 rounded-full bg-white/88 border border-white text-[12px] font-medium text-[#4D4468] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft size={13} />
                      <span>返回目录</span>
                    </button>
                    <span className="text-[12.5px] font-semibold text-[#1E1A2D]">
                      {stuFolders.find((f) => f.key === coursewareFolder)?.title} ({folderFiles.length})
                    </span>
                  </div>
                  <ClassMaterials items={folderFiles} />
                </div>
              );
            })()}

            {/* HOMEWORK SHEET */}
            {sheet === 'homework' && (
              <div className="space-y-3.5">
                <div className="student-dusk-hero-card rounded-[18px] p-4 space-y-1.5">
                  <div className="student-dusk-serif font-semibold text-[15px] text-[#1E1A2D]">{state.assignments[0].title}</div>
                  <p className="text-[12px] text-[#5B5470] leading-relaxed">{state.assignments[0].description}</p>
                </div>
                {!pendingVerifySubId ? (
                  <>
                    <textarea
                      rows={5}
                      value={hwText}
                      onChange={(e) => setHwText(e.target.value)}
                      placeholder="写下你的实验参数、63.2% 测点与误差原因…"
                      className="w-full p-3.5 rounded-[14px] bg-white/90 border border-[#E5DDF2] text-[12.5px] outline-none focus:border-[#6E56DF]"
                    />
                    <button
                      type="button"
                      disabled={!hwText.trim() || hwSubmitting}
                      onClick={handleHwSubmit}
                      className="student-dusk-cta w-full h-10 rounded-full text-[12.5px] font-medium disabled:opacity-45 cursor-pointer"
                    >
                      {hwSubmitting ? 'AI 初审中…' : '提交并验真'}
                    </button>
                  </>
                ) : (
                  <div className="student-dusk-subcard rounded-[18px] p-4 space-y-3">
                    <div className="text-[13px] font-semibold text-[#6952B6]">10 秒理解验真</div>
                    <p className="text-[12.5px] text-[#2B253E]">{verifyPrompt}</p>
                    <input
                      value={verifyAnswer}
                      onChange={(e) => setVerifyAnswer(e.target.value)}
                      placeholder="用一句话回答依据…"
                      className="w-full h-9 px-3 rounded-[10px] bg-white border border-[#E5DDF2] text-[12.5px] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyAnswer}
                      className="student-dusk-cta h-8.5 px-4 rounded-full text-[12px] font-medium cursor-pointer"
                    >
                      提交验真
                    </button>
                    {verifyFeedback && (
                      <p className="text-[12px] text-[#3E8E72] flex items-center gap-1">
                        <StatusMark size={13} />
                        <span>{verifyFeedback}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* QUIZ SHEET */}
            {sheet === 'quiz' && (() => {
              const mq = state.microQuests[activeQuestIdx] || state.microQuests[0];
              return (
                <div className="space-y-3.5">
                  <div className="student-dusk-subcard rounded-[18px] p-4 space-y-3">
                    <div className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D]">{mq.title}</div>
                    <p className="text-[12.5px] text-[#352F4A] leading-relaxed">{mq.question}</p>
                    <div className="space-y-2">
                      {mq.options.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => onCompleteQuest(mq.id, oi)}
                          className={`w-full text-left p-3 rounded-[12px] border text-[12.5px] cursor-pointer transition-colors ${
                            mq.completed && oi === mq.correctIndex
                              ? 'bg-[#E9F7F1] border-[#A7DFC8] text-[#1D5E46]'
                              : mq.selectedIndex === oi
                              ? 'bg-[#EFE9FB] border-[#C9BCEB] text-[#4E3A96]'
                              : 'bg-[#F8F5FC] border-transparent text-[#2B253E]'
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </button>
                      ))}
                    </div>
                    {mq.completed && <p className="text-[12px] text-[#665E7C] leading-relaxed">解析：{mq.explanation}</p>}
                  </div>
                  <div className="flex justify-between">
                    <button
                      type="button"
                      disabled={activeQuestIdx === 0}
                      onClick={() => setActiveQuestIdx((i) => Math.max(0, i - 1))}
                      className="h-8.5 px-4 rounded-full bg-white/88 border border-white text-[12px] text-[#4F4768] disabled:opacity-40 cursor-pointer"
                    >
                      上一题
                    </button>
                    <button
                      type="button"
                      disabled={activeQuestIdx >= state.microQuests.length - 1}
                      onClick={() => setActiveQuestIdx((i) => Math.min(state.microQuests.length - 1, i + 1))}
                      className="student-dusk-cta h-8.5 px-4 rounded-full text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                    >
                      下一题
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* LIFESAVER SHEET */}
            {sheet === 'lifesaver' && (
              <div className="student-dusk-exam-card rounded-[20px] p-4">
                {lifesaverLoading ? (
                  <LatticeLoader label="正在汇总你的个人错题…" />
                ) : (
                  <div className="text-[12.5px] text-[#28223C] leading-relaxed whitespace-pre-line">{lifesaverMd}</div>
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
