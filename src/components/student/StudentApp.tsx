import { loadPage } from '../loadPage';
import {Account,useTools} from '../desktop/DesktopTools';
import {DesktopInbox,mailRows} from '../desktop/DesktopInbox';
import {useBell} from '../desktop/useBell';
import type {MailDispatch} from '../../services/mailbox';
import { usePageMotion } from '../../usePageMotion';
import { usePreferences } from '../../preferences';
import { StudentDesktop } from '../desktop/StudentDesktop';
import { lastPage, studentPage, studentWork,studentProgress } from '../desktop/CourseUI';
import { MySpace, Inbox } from '../mobile/PersonalPages';
import { useConversationDisplay } from '../mobile/useConversationDisplay';
import { MobileAssistantHeader, PhoneStatusBar, useMobileLayout } from '../shared/MobileLayout';
import { MobileDock } from '../shared/MobileDock';
import { AssistantChat } from '../assistant/AssistantChat';
import { getStudentCourses, resolveStudentPkgStatus, StudentHomeFlow, StudentHomeView, useStudentShelf } from '../mobile/StudentHomeFlow';
import { AfterBellChatView } from '../mobile/AfterBellChatView';
import { AfterBellSettingsViews, ServiceRoute } from '../mobile/AfterBellSettingsViews';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  ExternalLink,
  FileText,
  Film,
  FlaskConical,
  MessageCircleQuestion,
  Plus,
  Presentation,
  ThumbsUp,
  X,
  Zap,
} from 'lucide-react';
import { ClassMaterials } from '../shared/ClassMaterials';
import { MessageCenterDrawer } from '../shared/MessageCenterDrawer';
import {
  evaluateVerificationAnswer,
  generateLifesaverGuide,
  preGradeSubmission,
} from '../../services/aiService';
import { AppState, LiveClassActions, QuestionCategory, QuestionItem, ResourceFileType } from '../../types';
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
  ChecklistProgressRing,
  STUDENT_ASSET_BASE,
} from './StudentDuskAssets';

interface StudentAppProps {
  state: AppState;
  framed?: boolean;
  onSwitchRole?: () => void;
  dispatchMail:MailDispatch;
  onToggleUpvoteQuestion: (id: string) => void;
  onPostQuestion: (payload: {
    kpId: string;
    questionType: QuestionCategory;
    title: string;
    content: string;
    isAnonymous: boolean;
  }) => boolean;
  onConfirmQuestion: (id: string, result: 'understood' | 'still_confused') => void;
  onCompleteQuest: (questId: string, selectedIndex: number) => void;
  onBookLabSlot: (slotId: string, booked: boolean) => boolean;
  onSubmitHomework: (
    assignmentId: string,
    content: string,
    aiRes: Awaited<ReturnType<typeof preGradeSubmission>>
  ) => void;
  onPassVerification: (submissionId: string) => void;
  onReplyMessage: (threadId: string, text: string) => void;
  onMarkNoticeRead: (noticeId: string) => void;
  onSaveTaskAnswer?: (packageId: string, questionId: string, answer: string | number) => void;
  onSaveTaskAttachment?: (packageId: string, questionId: string, images: string[]) => void;
  onSubmitTaskPackage?: (packageId: string) => boolean;
  onSaveExtensionAnswer?: (packageId: string, extKey: string, answer: string) => void;
  liveActions?: LiveClassActions;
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
    time: '2026-12-21 08:00 - 09:40',
    room: '理教 201',
    chapter: '第八章 · 多元函数微分法',
    teacher: '陈致远 教授',
  },
  {
    id: 'sc-signals',
    weekLabel: '第12周',
    title: '信号与系统',
    time: '2026-12-22 10:10 - 11:50',
    room: '教学楼 A208',
    chapter: '第五章 · 傅里叶变换与频谱分析',
    teacher: '林书衡 副教授',
  },
  {
    id: 'sc-physics',
    weekLabel: '第12周',
    title: '大学物理（电磁）',
    time: '2026-12-23 14:00 - 15:40',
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
    time: '2026-12-20 11:05',
    unread: true,
    messages: [
      { id: 'cz-1', sender: 'me', text: '周老师，一阶电路换路瞬间电容的电流为什么可以跃变？', time: '10:58' },
      {
        id: 'cz-2',
        sender: 'peer',
        text: '很好！因为电容电压不能跃变，但电流由外电路电阻决定。记得先画换路瞬间等效图，再求电流。',
        time: '11:05',
      },
    ],
  },
  {
    id: 'conv-course-group',
    name: '电路原理 · 课程群',
    roleLabel: '全专业课程通知群 · 142 人',
    category: 'group',
    avatarKind: 'group_purple',
    preview: '下周实验预约已开放，大家注意时间。',
    time: '2026-12-20 10:32',
    unread: true,
    messages: [
      {
        id: 'cg-1',
        sender: 'peer',
        text: '【助教提醒】第四章戴维南等效讲义与例题视频已更新至课程资料目录。',
        time: '09:15',
      },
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
    time: '2026-12-19',
    unread: false,
    messages: [{ id: 'cs-1', sender: 'peer', text: '第四章的课后题你做完了吗？', time: '2026-12-19 19:20' }],
  },
  {
    id: 'conv-xu',
    name: '许嘉宁',
    roleLabel: '自动化 · 同组研学伙伴',
    category: 'direct',
    avatarKind: 'photo',
    avatarSrc: `${STUDENT_ASSET_BASE}/avatar-xu.png`,
    preview: '好的，谢谢！',
    time: '2026-12-18',
    unread: false,
    messages: [
      {
        id: 'cx-1',
        sender: 'me',
        text: '我把示波器测得的 RC 充电时间常数表格发到共享文档里了。',
        time: '2026-12-18 16:05',
      },
      { id: 'cx-2', sender: 'peer', text: '好的，谢谢！', time: '2026-12-18 16:12' },
    ],
  },
  {
    id: 'conv-lab-group',
    name: '实验学习小组',
    roleLabel: '实验楼 B204 第 3 小组 · 4 人',
    category: 'group',
    avatarKind: 'group_peach',
    preview: '2026-12-21 下午实验室见。',
    time: '2026-12-17',
    unread: false,
    messages: [
      {
        id: 'cl-1',
        sender: 'peer',
        text: '我已经预约好 B204 的 6 号示波器工位，记得带好预习报告。',
        time: '2026-12-17 14:15',
      },
      { id: 'cl-2', sender: 'peer', text: '2026-12-21 下午实验室见。', time: '2026-12-17 14:18' },
    ],
  },
];

const QUESTION_TYPES: ('全部' | QuestionCategory)[] = [
  '全部',
  '概念辨析',
  '计算求解',
  '实验现象',
  '考试真题',
];

function detectInitialTab(): StudentMobileTab {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.toLowerCase();
  if (hash.includes('/messages')) return 'messages';
  if (hash.includes('/profile')) return 'profile';
  if (hash.includes('/research')) return 'research';
  return 'home';
}

const ResearchDesk = loadPage(() => import('../desktop/ResearchDesk').then(m => m.ResearchDesk));
const BellDesk = loadPage(() => import('../desktop/BellDesk').then(m => m.BellDesk));
const LiveRoom = loadPage(() => import('../desktop/LiveRoom').then(m => m.LiveRoom));
const StudentCourses = loadPage(() => import('../desktop/StudentCourses').then(m => m.StudentCourses));
const StudentHomework = loadPage(() => import('../desktop/StudentHomework').then(m => m.StudentHomework));
const StudentProgress = loadPage(() => import('../desktop/StudentProgress').then(m => m.StudentProgress));

export const StudentApp: React.FC<StudentAppProps> = ({
  state,
  framed = false,
  onSwitchRole,
  dispatchMail,
  onToggleUpvoteQuestion,
  onPostQuestion,
  onConfirmQuestion,
  onCompleteQuest,
  onBookLabSlot,
  onSubmitHomework,
  onPassVerification,
  onReplyMessage,
  onMarkNoticeRead,
  onSaveTaskAnswer,
  onSaveTaskAttachment,
  onSubmitTaskPackage,
  onSaveExtensionAnswer,
  liveActions,
}) => {
  const { desktop } = usePreferences();
  const [initialTab] = useState(detectInitialTab);
  const [tab, setTab] = useState<StudentMobileTab>(desktop ? 'home' : initialTab);
  const tools = useTools(false, ({
    home: null, messages: '消息', research: '研学实践', profile: '个人中心',
  } as const)[initialTab]);
  const shelf = useStudentShelf();
  // 独立双导航栈：首页栈（homeStack） 与 我的页面内嵌子栈（profileStack）
  // 无论点进多少级页面，点返回必按原路回退；从「我的」点进去的子页返回必回到「我的」，绝不跳到「首页」！
  const [homeStack, setHomeStack] = useState<StudentHomeView[]>([{ level: 'home' }]);
  const [profileStack, setProfileStack] = useState<StudentHomeView[]>([]);
  const [serviceStack, setServiceStack] = useState<ServiceRoute[]>([]);
  const [messagesOpen, setMessagesOpen] = useState(false);

  const currentHomeView = homeStack[homeStack.length - 1] || { level: 'home' };
  const pushHomeView = (next: StudentHomeView) => setHomeStack((s) => [...s, next]);
  const popHomeView = (steps = 1) =>
    setHomeStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : [{ level: 'home' }]));
  const replaceHomeView = (next: StudentHomeView) =>
    setHomeStack((s) => [...s.slice(0, Math.max(0, s.length - 1)), next]);

  const currentProfileSubView = profileStack.length > 0 ? profileStack[profileStack.length - 1] : null;
  const pushProfileView = (next: StudentHomeView) => setProfileStack((s) => [...s, next]);
  const popProfileView = (steps = 1) =>
    setProfileStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : []));
  const replaceProfileView = (next: StudentHomeView) =>
    setProfileStack((s) => (s.length > 0 ? [...s.slice(0, s.length - 1), next] : [next]));

  // Home Hero Carousel state (used by schedule sheet)
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  // Messages Page state (5 crisp reference conversations + live reactive sync with Teacher reminders & chat)
  const teacherFriend = useMemo(() => state.friends.find((f) => f.role === 'teacher'), [state.friends]);
  const [conversations, setConversations] = useState<RichConversation[]>(() => {
    const tf = state.friends.find((f) => f.role === 'teacher');
    return INITIAL_CONVERSATIONS.map((c) => {
      if (c.id !== 'conv-zhou' || !tf) return c;
      const last = tf.messages[tf.messages.length - 1];
      return {
        ...c,
        linkedFriendId: tf.id,
        unread: tf.unread > 0 || c.unread,
        preview: last ? last.text : c.preview,
        time: last ? last.time : c.time,
        messages:
          tf.messages.length > 0
            ? tf.messages.map((m) => ({
                id: m.id,
                sender: (m.sender === 'me' ? 'me' : 'peer') as 'me' | 'peer',
                text: m.text,
                time: m.time,
              }))
            : c.messages,
      };
    });
  });

  useEffect(() => {
    if (!teacherFriend || teacherFriend.messages.length === 0) return;
    const last = teacherFriend.messages[teacherFriend.messages.length - 1];
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== 'conv-zhou') return c;
        return {
          ...c,
          linkedFriendId: teacherFriend.id,
          unread: teacherFriend.unread > 0,
          preview: last.text,
          time: last.time,
          messages: teacherFriend.messages.map((m) => ({
            id: m.id,
            sender: (m.sender === 'me' ? 'me' : 'peer') as 'me' | 'peer',
            text: m.text,
            time: m.time,
          })),
        };
      })
    );
  }, [teacherFriend]);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const { prefs, setPrefs, hideHistory, localChat } = useConversationDisplay();
  const [msgFilter, setMsgFilter] = useState<'all' | 'unread' | 'direct' | 'group'>('all');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  // Profile Copy ID & Preferences state
  const [remindDaily, setRemindDaily] = useState(true);
  const [nightQuiet, setNightQuiet] = useState(false);

  // Sub-sheets
  const [sheet, setSheet] = useState<StudentSheet>(() =>
    /^#\/?student\/mobile\/ai$/.test(window.location.hash) ? 'tutor' : null
  );
  const { phone, shellCls } = useMobileLayout(framed, sheet === 'tutor');
  const navigate = (next: StudentMobileTab) => {
    setSheet(null);
    setActiveConvId(null);
    if (next === 'home' && tab === 'home') {
      setHomeStack([{ level: 'home' }]);
    }
    if (next === 'profile' && tab === 'profile') {
      setProfileStack([]);
      setServiceStack([]);
    }
    setTab(next);
  };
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
  const [lifesaverMd, setLifesaverMd] = useState('');
  const [lifesaverLoading, setLifesaverLoading] = useState(false);

  // Research (Lab & Plaza) state
  const [researchSegment, setResearchSegment] = useState<'lab' | 'qa'>('lab');
  const [labFilter, setLabFilter] = useState<'全部' | '仿真实验' | '实践案例' | '实验视频' | '项目预习'>(
    '全部'
  );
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
    () =>
      conversations.filter((c) => c.unread && !prefs[c.id]?.muted).length +
      state.systemNotices.filter((n) => n.unread).length,
    [conversations, state.systemNotices, prefs]
  );


  const visibleConversations = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return conversations
      .map((c) => localChat(c))
      .filter((c) => {
        if (msgFilter === 'unread' && !c.unread) return false;
        if (msgFilter === 'direct' && c.category !== 'direct') return false;
        if (msgFilter === 'group' && c.category !== 'group') return false;
        if (q && !`${c.name} ${c.preview}`.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [conversations, msgSearch, msgFilter, localChat]);

  const activeConv = useMemo(
    () => conversations.map((c) => localChat(c)).find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId, localChat]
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

  const handleOpenConversation = (convId: string) => {
    setActiveConvId(convId);
    setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unread: false } : c)));
  };

  const handleSubmitAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!askTitle.trim() || !askContent.trim()) return;
    if (!onPostQuestion({
      kpId: askKp,
      questionType: askType,
      title: askTitle.trim(),
      content: askContent.trim(),
      isAnonymous: askAnon,
    })) return;
    setQaKp(askKp);
    setQaType(askType);
    setAskTitle('');
    setAskContent('');
    setAskModalOpen(false);
  };

  const bell=useBell(state,student);
  const {messages:tutorMsgs,input:tutorInput,busy:tutorLoading}=bell.active;
  const setTutorInput=bell.draft;
  const handleSendTutor=(preset?:string)=>bell.send(preset);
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

  const studentRecapsCount = useMemo(
    () => (state.lessonRecaps || []).filter((r) => !r.classId || r.classId === student.classId).length,
    [state.lessonRecaps, student.classId]
  );

  const studentPackagesCount = useMemo(
    () => (state.taskPackages || []).filter((p) => !p.classId || p.classId === student.classId).length,
    [state.taskPackages, student.classId]
  );

  // 「我的 -> 学习空间」：严格只保留首页真实有的核心模块（与教师端「我的」对称），删除实验预约、我的同问等首页没有的多余项！
  const profileSpaceItems: {
    key: 'courses' | 'materials' | 'homework' | 'notes' | 'mistakes' | 'report';
    label: string;
    onClick: () => void;
  }[] = [
    {
      key: 'courses',
      label: '我的课程',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'courses' });
      },
    },
    {
      key: 'materials',
      label: '课程资料',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'course_materials', courseId: 'course-circuits' });
      },
    },
    {
      key: 'homework',
      label: '我的作业',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'homework', initialStatus: 'pending' });
      },
    },
    {
      key: 'notes',
      label: '往期小结',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'lesson_summaries', courseId: 'course-circuits' });
      },
    },
    {
      key: 'mistakes',
      label: '已批改答卷',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'homework', initialStatus: 'graded' });
      },
    },
    {
      key: 'report',
      label: '平时分与学情',
      onClick: () => {
        setSheet(null);
        openSpacePage({ level: 'course_analytics', courseId: 'course-circuits' });
      },
    },
  ];

  const isRenderingProfileSubpage = tab === 'profile' && currentProfileSubView !== null;

  const pageDepth =
    tab === 'home' ? homeStack.length - 1 : tab === 'profile' ? profileStack.length + serviceStack.length : 0;
  const pageId = tab === 'home' ? currentHomeView.level : tab + '/' + pageDepth;
  usePageMotion(
    phone,
    sheet === 'tutor' ? 'assistant' : pageId,
    sheet === 'tutor' ? pageDepth + 1 : pageDepth
  );
  const pageSurfaceCls =
    sheet === 'tutor'
      ? 'mobile-chat-surface'
      : tab === 'home' || isRenderingProfileSubpage
        ? 'muse-mobile-surface'
        : tab === 'messages' || tab === 'profile'
          ? 'student-clean-canvas'
          : 'student-dusk-app';


  const [origin,setOrigin]=useState<'个人中心'|'小铃'>();
  const pageIndex = lastPage(homeStack, studentPage);
  const panel = tab !== 'home' || pageIndex !== homeStack.length - 1 || sheet !== null;
  const desktopOpen = (next: StudentHomeView) => {
    if(next.level==='lesson_summary_detail'){
      setHomeStack([{level:'home'},{level:'lesson_summaries',courseId:next.courseId},next]);
    } else if (next.level === 'task_detail') {
      setHomeStack([{ level: 'home' }, {level:'homework'}, next]);
    } else if (next.level === 'course_materials') {
      setHomeStack([{ level: 'home' }, {level: 'course_detail', courseId: next.courseId}, next]);
    } else if (studentPage(next)) {
      setHomeStack([{ level: 'home' }, next]);
    } else pushHomeView(next);
  };
  function openSpacePage(next: StudentHomeView) {
    if (!desktop) return pushProfileView(next);
    setOrigin(tools.area==='个人中心'?'个人中心':undefined);
    tools.leave();
    navigate('home');
    desktopOpen(next);
  }
  const mail=useMemo(()=>desktop?mailRows(state,conversations,student).map(c=>localChat(c)):[],[desktop,state,conversations,student,localChat]);
  const fromBell=(v:StudentHomeView)=>{setOrigin('小铃');tools.leave();setHomeStack([{level:'home'},v])};
  const desktopBack=()=>{
    if(pageIndex===1&&origin){tools.show(origin);setOrigin(undefined)}
    popHomeView();
  };
  const desk=tools.display(tools.area==='研学实践'?<ResearchDesk key={student.id} state={state} back={tools.leave} student={student} ask={onPostQuestion} book={onBookLabSlot} vote={onToggleUpvoteQuestion} confirm={onConfirmQuestion} />:tools.area==='消息'?<DesktopInbox key={student.id} student={student} state={state} rows={mail} prefs={prefs} setPrefs={setPrefs}
    hideHistory={hideHistory} back={tools.leave} dispatch={dispatchMail} notice={onMarkNoticeRead} ask={onPostQuestion}/>:
    tools.area==='小铃'?<BellDesk student={student} state={state} bell={bell} back={tools.leave} dispatch={dispatchMail} paper={(packageId,questionIndex)=>fromBell({level:'task_solving',packageId,questionIndex,readOnly:true})}
    read={initialMaterialId=>fromBell({level:'course_materials',courseId:'course-circuits',initialMaterialId})}/>:tools.area?
    <Account key={tools.area} student={student} state={state} area={tools.area} show={tools.show} back={tools.leave} switchRole={onSwitchRole} items={profileSpaceItems} count={state.taskPackages.filter(p=>(!p.classId||p.classId===student.classId)&&resolveStudentPkgStatus(p,student.id).stage==='pending').length} primary={()=>openSpacePage({level:'course_analytics',courseId:'course-circuits'})} pending={()=>openSpacePage({level:'homework',initialStatus:'pending'})}/>:null);
  const mobile = (
    <div
      ref={phone}
      className={`${shellCls} ${pageSurfaceCls} text-[#1E1A2D] flex flex-col relative select-none`}
    >
      {sheet === 'tutor' && (
        <>
          <MobileAssistantHeader framed={framed} onBack={() => setSheet(null)} />
          <AssistantChat
            audience="student"
            greeting="你好呀，我是小铃"
            subtitle={`今天想一起弄懂《${state.opsConfig.courseTitle}》的哪一题？`}
            messages={tutorMsgs}
            draft={tutorInput}
            onDraft={setTutorInput}
            onSend={handleSendTutor}
            busy={!!tutorLoading}
            prompts={
              state.opsConfig.courseTitle === '电路原理'
                ? ['含受控源的电路怎么求等效电阻？', '换路瞬间电容电压会变吗？', '串联谐振为什么会出现过压？']
                : ['帮我梳理本节课的重点', '我的薄弱点有哪些？', '出一道巩固练习']
            }
          />
        </>
      )}

      <div style={{ display: sheet !== 'tutor' ? 'contents' : 'none' }}>
        {tab === 'home' && (
          <StudentHomeFlow
            shelf={shelf}
            state={state}
            student={student}
            framed={framed}
            unreadNotices={unreadBellCount}
            view={currentHomeView}
            onPushView={pushHomeView}
            onPopView={popHomeView}
            onReplaceView={replaceHomeView}
            onOpenProfile={() => navigate('profile')}
            onOpenNotifications={() => navigate('messages')}
            onAskAssistant={(prompt) => {
              setSheet('tutor');
              if (prompt) handleSendTutor(prompt);
            }}
            onCompleteQuest={onCompleteQuest}
            onSubmitHomework={onSubmitHomework}
            onPassVerification={onPassVerification}
            onSaveTaskAnswer={onSaveTaskAnswer}
            onSaveTaskAttachment={onSaveTaskAttachment}
            onSubmitTaskPackage={onSubmitTaskPackage}
            onSaveExtensionAnswer={onSaveExtensionAnswer}
            liveActions={liveActions}
          />
        )}

        {/* 从「我的」点进去的通用服务二三级子页面栈 */}
        {sheet !== 'tutor' && tab === 'profile' && serviceStack.length > 0 && (
          <AfterBellSettingsViews
            role="student"
            framed={framed}
            userName={student.name}
            userCode={student.studentNo}
            stack={serviceStack}
            onPush={(next) => setServiceStack((s) => [...s, next])}
            onPop={() => setServiceStack((s) => s.slice(0, -1))}
            onSwitchRole={onSwitchRole}
          />
        )}

        {/* 从「我的」点进去的子页面栈：点返回层层回到「我的」，绝不跳到「首页」！ */}
        {isRenderingProfileSubpage && currentProfileSubView && serviceStack.length === 0 && (
          <StudentHomeFlow
            shelf={shelf}
            state={state}
            student={student}
            framed={framed}
            unreadNotices={unreadBellCount}
            view={currentProfileSubView}
            fromProfile
            onPushView={pushProfileView}
            onPopView={popProfileView}
            onReplaceView={replaceProfileView}
            onOpenProfile={() => setProfileStack([])}
            onOpenNotifications={() => navigate('messages')}
            onAskAssistant={(prompt) => {
              setSheet('tutor');
              if (prompt) handleSendTutor(prompt);
            }}
            onCompleteQuest={onCompleteQuest}
            onSubmitHomework={onSubmitHomework}
            onPassVerification={onPassVerification}
            onSaveTaskAnswer={onSaveTaskAnswer}
            onSaveTaskAttachment={onSaveTaskAttachment}
            onSubmitTaskPackage={onSubmitTaskPackage}
            onSaveExtensionAnswer={onSaveExtensionAnswer}
            liveActions={liveActions}
          />
        )}

        {/* Main Scrollable Viewport for non-home tabs */}
      </div>
      {sheet !== 'tutor' &&
        tab !== 'home' &&
        !isRenderingProfileSubpage &&
        !(tab === 'profile' && serviceStack.length > 0) && (
          <main className="flex-1 overflow-y-auto no-scrollbar relative" key={tab}>
            {/* ================================================================= */}
            {/* TAB 2: 消息 — Exact Minimal Pure-White Reference Design           */}
            {/* ================================================================= */}
            {tab === 'messages' && (
              <Inbox
                teacher={false}
                framed={framed}
                visible={visibleConversations}
                all={conversations}
                open={handleOpenConversation}
                search={msgSearch}
                setSearch={setMsgSearch}
                searching={msgSearchOpen}
                setSearching={setMsgSearchOpen}
                filter={msgFilter}
                filterBy={(v) => setMsgFilter(v as typeof msgFilter)}
                create={() => setAskModalOpen(true)}
                prefs={prefs}
              />
            )}

            {/* ================================================================= */}
            {/* TAB 3: 研学 (电路实验室 / 仿真工坊 + 同问广场)                     */}
            {/* ================================================================= */}
            {tab === 'research' && (
              <div className="mobile-lab">
                {framed && <PhoneStatusBar tone="dark" />}
                <header>
                  <div>
                    <h1>研学实践</h1>
                    <p>{state.opsConfig.courseTitle}</p>
                  </div>
                  <nav aria-label="研学栏目">
                    <button
                      aria-pressed={researchSegment === 'lab'}
                      onClick={() => setResearchSegment('lab')}
                    >
                      实验工坊
                    </button>
                    <button aria-pressed={researchSegment === 'qa'} onClick={() => setResearchSegment('qa')}>
                      同问广场
                    </button>
                  </nav>
                </header>
                {researchSegment === 'lab' ? (
                  <div className="px-4 space-y-3.5">
                    <section className="lab-book">
                      <h2>
                        <Calendar size={18} />
                        工位预约
                      </h2>
                      <div className="lab-days no-scrollbar">
                        {state.labSlots.map((slot) => (
                          <button
                            key={slot.id}
                            onClick={() => onBookLabSlot(slot.id, slot.booked)}
                            aria-pressed={slot.booked}
                          >
                            <strong>
                              {slot.dayLabel}
                              {!slot.dayLabel.includes('-') && slot.dateNum && ` · ${slot.dateNum}`}
                            </strong>
                            <span>{slot.timeRange}</span>
                            <em>{slot.booked ? '已预约' : `余 ${slot.seatsLeft} 位`}</em>
                          </button>
                        ))}
                      </div>
                    </section>

                    <div className="lab-filters no-scrollbar">
                      {(['全部', '仿真实验', '实践案例', '实验视频', '项目预习'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setLabFilter(k)}
                          className="lab-option"
                          aria-pressed={labFilter === k}
                        >
                          {k}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2.5">
                      {state.labExperiments
                        .filter((ex) => labFilter === '全部' || ex.kind === labFilter)
                        .map((ex) => (
                          <div key={ex.id} className="lab-experiment">
                            <div className="lab-symbol">
                              <FlaskConical size={18} aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[15px] font-semibold">{ex.title}</h3>
                                {ex.externalUrl && (
                                  <a
                                    href={ex.externalUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="shrink-0 inline-flex items-center gap-0.5 text-[12px] text-[var(--active-ink)] font-medium"
                                  >
                                    <span>进入仿真</span>
                                    <ExternalLink size={11} />
                                  </a>
                                )}
                              </div>
                              <p className="text-[13px] text-[var(--mute)] mt-0.5">{ex.summary}</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="px-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <RecessedSearchInput
                        value={qaSearch}
                        onChange={setQaSearch}
                        placeholder="搜索同问问题关键词…"
                        className="flex-1"
                      />
                      <button type="button" onClick={() => setAskModalOpen(true)} className="lab-action">
                        <Plus size={13.5} />
                        <span>提问</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setQaKp('all')}
                        className="lab-option"
                        aria-pressed={qaKp === 'all'}
                      >
                        全部
                      </button>
                      {state.knowledgePoints.map((kp) => (
                        <button
                          key={kp.id}
                          type="button"
                          onClick={() => setQaKp(kp.id)}
                          className="lab-option"
                          aria-pressed={qaKp === kp.id}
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
                          className="lab-option"
                          aria-pressed={qaType === tp}
                        >
                          {tp}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="tabular-nums text-[var(--mute)]">
                        {filteredQuestions.length} 条同问
                      </span>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { key: 'hot', label: '最热' },
                            { key: 'latest', label: '最新' },
                            { key: 'unanswered', label: '待解答' },
                          ] as const
                        ).map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setQaSort(s.key)}
                            className="lab-option"
                            aria-pressed={qaSort === s.key}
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
                              className="lab-question"
                            >
                              <h3>
                                <button
                                  type="button"
                                  className="text-left"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setDetailQuestionId(item.id);
                                  }}
                                >
                                  {item.clusterTitle}
                                </button>
                              </h3>
                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <div className="lab-tags">
                                  {kp?.shortLabel && <span>{kp.shortLabel}</span>}
                                  <span>{item.questionType}</span>
                                  <b>
                                    {item.status === 'teacher_answered'
                                      ? '已解决'
                                      : item.status === 'ai_answered'
                                        ? '有思路'
                                        : '待解答'}
                                  </b>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleUpvoteQuestion(item.id);
                                  }}
                                  aria-label={`同问 ${item.upvotes}`}
                                  aria-pressed={item.upvotedByMe}
                                  className="lab-option lab-like"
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
              <MySpace
                teacher={false}
                framed={framed}
                user={student.name}
                code={student.studentNo}
                description={studentClass.name}
                counts={{
                  courses: getStudentCourses(state, student).length,
                  notes: studentRecapsCount,
                  homework: studentPackagesCount,
                }}
                items={profileSpaceItems}
                primary={() => openSpacePage({ level: 'course_analytics', courseId: 'course-circuits' })}
                service={(v) => setServiceStack([v])}
                viewAll={() => openSpacePage({ level: 'homework' })}
              />
            )}
          </main>
        )}

      {/* ================================================================= */}
      {!desktop && !(tab === 'profile' && serviceStack.length > 0) && (
        <MobileDock
          role="学生"
          items={[
            {
              icon: 'home',
              label: '首页',
              active: sheet !== 'tutor' && tab === 'home',
              onClick: () => navigate('home'),
            },
            {
              icon: 'messages',
              label: '消息',
              active: sheet !== 'tutor' && tab === 'messages',
              unread: unreadBellCount > 0 && tab !== 'profile',
              onClick: () => navigate('messages'),
            },
            { icon: 'ai', label: '小铃', active: sheet === 'tutor', onClick: () => setSheet('tutor') },
            {
              icon: 'profile',
              label: '我的',
              active: sheet !== 'tutor' && tab === 'profile',
              onClick: () => navigate('profile'),
            },
          ]}
        />
      )}

      {/* FLAGSHIP IM CONVERSATION CHAT ROOM + L2 CHAT INFO                 */}
      {/* ================================================================= */}
      {activeConv && (
        <AfterBellChatView
          role="student"
          framed={framed}
          thread={{
            id: activeConv.id,
            name: activeConv.name,
            roleLabel: activeConv.roleLabel,
            isGroup: activeConv.category === 'group',
            avatarKind: activeConv.avatarKind,
            avatarSrc: activeConv.avatarSrc,
            messages: activeConv.messages,
          }}
          groupMemberNames={state.students.filter((s) => s.classId === student.classId).map((s) => s.name)}
          preferences={prefs[activeConv.id]}
          onPreferencesChange={(p) => setPrefs((old) => ({ ...old, [activeConv.id]: p }))}
          onClearHistory={() => hideHistory(activeConv)}
          onBack={() => setActiveConvId(null)}
          onSend={(rawText) => {
            const txt = rawText.trim();
            if (!txt) return;
            const now = new Date().toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConv.id
                  ? {
                      ...c,
                      preview: txt,
                      time: now,
                      unread: false,
                      messages: [
                        ...c.messages,
                        { id: `m-${Date.now()}`, sender: 'me', text: txt, time: now },
                      ],
                    }
                  : c
              )
            );
            if (activeConv.linkedFriendId) {
              onReplyMessage(activeConv.linkedFriendId, txt);
            }
          }}
        />
      )}

      {/* ================================================================= */}
      {/* DETAIL QUESTION SHEET                                             */}
      {/* ================================================================= */}
      {detailQuestion && (
        <div className="absolute inset-0 z-40 mobile-lab lab-detail flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white/86 backdrop-blur-xl border-b border-white flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setDetailQuestionId(null)}
              className="inline-flex items-center gap-1 text-[12.5px] text-[var(--active-ink)] cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>返回同问</span>
            </button>
            <span className="text-sm text-[var(--mute)]">{detailQuestion.questionType}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            <h2 className="text-[21px] font-semibold text-[#1E1A2D] leading-snug">
              {detailQuestion.clusterTitle}
            </h2>
            <p className="text-[15px] text-[var(--ink-pref)] leading-relaxed">{detailQuestion.content}</p>
            <div className="lab-response space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--active-ink)]">AI 启发参考思路</div>
              <p className="text-[15px] text-[var(--ink-pref)] leading-relaxed">
                {detailQuestion.aiDraftReply}
              </p>
            </div>
            {detailQuestion.officialReply && (
              <div className="lab-response space-y-1.5">
                <div className="text-[12px] font-semibold text-[var(--active-ink)]">教师权威解答</div>
                <p className="text-[15px] text-[var(--ink-pref)] leading-relaxed">
                  {detailQuestion.officialReply}
                </p>
              </div>
            )}
            <div className="flex gap-2">
              <button
                className="lab-option"
                aria-pressed={detailQuestion.studentConfirmed === 'understood'}
                onClick={() => onConfirmQuestion(detailQuestion.id, 'understood')}
              >
                懂了
              </button>
              <button
                className="lab-option"
                aria-pressed={detailQuestion.studentConfirmed === 'still_confused'}
                onClick={() => onConfirmQuestion(detailQuestion.id, 'still_confused')}
              >
                还有点懵
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ASK QUESTION MODAL                                                */}
      {/* ================================================================= */}
      {askModalOpen && (
        <div
          className="absolute inset-0 z-40 bg-[#1E1834]/35 backdrop-blur-xs flex items-end"
          onClick={() => setAskModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitAsk}
            onClick={(e) => e.stopPropagation()}
            className="compose-sun w-full rounded-t-[24px] bg-[#FBF8FD] border-t border-white p-5 space-y-3 view-enter"
          >
            <div className="compose-handle" />
            <div className="compose-header">
              <b>发起同问</b>
              <button
                type="button"
                onClick={() => setAskModalOpen(false)}
                className="text-[#7D7594] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="compose-filters">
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
              placeholder="说说你遇到的困难…"
              className="w-full p-3 rounded-[10px] bg-white border border-[#E5DDF2] text-[12.5px] outline-none"
            />
            <div className="compose-send">
              <HardwareSwitch checked={askAnon} onChange={setAskAnon} label="匿名发布" size="sm" />
              <button
                type="submit"
                className="student-dusk-cta h-8.5 px-5 rounded-full text-[12px] font-medium cursor-pointer"
              >
                发布
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* FULL-SCREEN INTERACTIVE SUB-SHEETS                                */}
      {/* ================================================================= */}
      {sheet && sheet !== 'tutor' && (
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
              {sheet === 'courseware'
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
                    <div className="tabular-nums text-[28px] font-semibold text-[#5B45AC] leading-tight mt-0.5">
                      {student.predictedGrade}{' '}
                      <span className="text-[12px] font-normal text-[#79718E]">分</span>
                    </div>
                    <div className="text-[11px] text-[#756D8A] mt-1">{studentClass.name} · 第 12 教学周</div>
                  </div>
                  <ChecklistProgressRing done={student.predictedGrade} total={100} size={56} />
                </div>

                <section className="student-dusk-subcard rounded-[18px] p-4">
                  <h2 className="student-dusk-serif text-[14.5px] font-semibold text-[#1E1A2D] mb-1">
                    各章节知识掌握度
                  </h2>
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
                  <span className="tabular-nums text-[11.5px] text-[#6E56DF] font-medium">
                    共 {student.wrongKpIds.length} 簇待固
                  </span>
                </div>
                {student.wrongKpIds.map((kpId) => {
                  const kp = state.knowledgePoints.find((k) => k.id === kpId);
                  if (!kp) return null;
                  return (
                    <div key={kp.id} className="student-dusk-subcard rounded-[18px] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D]">
                          {kp.shortLabel}
                        </span>
                        <span className="tabular-nums text-[11.5px] px-2 py-0.5 rounded-full bg-[#F2ECFA] text-[#6850BA]">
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
                <div className="student-dusk-serif text-[20px] font-semibold text-[#1E1A2D]">
                  铃后 AFTERBELL
                </div>
                <p className="text-[12px] text-[#605975] leading-relaxed">
                  铃声之后，求知仍在继续。面向大学生与高校教师的新一代 AI 智能伴学与教学协同空间。
                </p>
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
                      <span className="student-dusk-serif text-[16px] font-semibold text-[#1E1A2D]">
                        {item.title}
                      </span>
                      <span className="text-[10.5px] text-[#6B54B6] tabular-nums">{item.time}</span>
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
                    <div className="student-dusk-serif text-[17px] font-semibold text-[#1E1A2D]">
                      今日学习进度
                    </div>
                    <div className="text-[11.5px] text-[#6E6684] mt-0.5 tabular-nums">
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
                          <div
                            className={`text-[13px] ${done ? 'line-through text-[#8D85A2]' : 'font-medium text-[#1E1A2D]'}`}
                          >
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
                  <div className="student-dusk-serif text-[16px] font-semibold text-[#1E1A2D]">
                    选择实验时间与示波器工位
                  </div>
                  <p className="text-[11.5px] text-[#6C647F] mt-1">
                    预约后将自动同步至课程实验考勤表，可随时取消改期。
                  </p>
                </div>
                <div className="space-y-2.5">
                  {state.labSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onBookLabSlot(slot.id, slot.booked)}
                      className={`w-full rounded-[16px] p-3.5 flex items-center justify-between text-left border transition-all cursor-pointer ${
                        slot.booked ? 'bg-[#EFE9FB] border-[#C9BCEB]' : 'student-dusk-subcard border-white'
                      }`}
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#1E1A2D]">
                          {slot.dayLabel}（{slot.dateNum}）· {slot.timeRange}
                        </div>
                        <div className="text-[11px] text-[#756D8A] mt-0.5">
                          电工电子实验中心 B204 · 示波器工位
                        </div>
                      </div>
                      <StatusPill
                        label={slot.booked ? '已预约' : `余 ${slot.seatsLeft} 位`}
                        tone={slot.booked ? 'accent' : 'neutral'}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MORE TOOLS SHEET */}
            {sheet === 'more' && (
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    title: '作业中心与验真',
                    sub: '提交实验报告 + 10 秒验真',
                    icon: ClipboardList,
                    onClick: () => setSheet('homework'),
                  },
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
                  {
                    title: '今日完整课表',
                    sub: '查看本周 5 门在修课程',
                    icon: Calendar,
                    onClick: () => setSheet('schedule'),
                  },
                  {
                    title: '学习清单打卡',
                    sub: `今日进度 ${checkedCount}/${dailyNotes.length}`,
                    icon: ClipboardList,
                    onClick: () => setSheet('checklist'),
                  },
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

            {/* COURSEWARE SHEET */}
            {sheet === 'courseware' &&
              (() => {
                const stuFolders: {
                  key: ResourceFileType;
                  title: string;
                  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
                }[] = [
                  { key: 'PPT', title: '课程课件', icon: Presentation },
                  { key: 'PDF', title: '讲义真题', icon: FileText },
                  { key: '实践案例', title: '实验案例', icon: FlaskConical },
                  { key: '演示视频', title: '演示视频', icon: Film },
                ];
                const publicList = state.resources;
                for (const type of ['DOC', 'MD', '其他'] as const) {
                  if (publicList.some((r) => r.fileType === type)) {
                    stuFolders.push({
                      key: type,
                      title: type === '其他' ? '其他资料' : `${type} 文档`,
                      icon: BookOpen,
                    });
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
                              <div className="text-[11px] tabular-nums text-[#7E7694] mt-0.5">{cnt} 份</div>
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
                  <div className="student-dusk-serif font-semibold text-[15px] text-[#1E1A2D]">
                    {state.assignments[0].title}
                  </div>
                  <p className="text-[12px] text-[#5B5470] leading-relaxed">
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
            {sheet === 'quiz' &&
              (() => {
                const mq = state.microQuests[activeQuestIdx] || state.microQuests[0];
                return (
                  <div className="space-y-3.5">
                    <div className="student-dusk-subcard rounded-[18px] p-4 space-y-3">
                      <div className="student-dusk-serif text-[15px] font-semibold text-[#1E1A2D]">
                        {mq.title}
                      </div>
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
                      {mq.completed && (
                        <p className="text-[12px] text-[#665E7C] leading-relaxed">解析：{mq.explanation}</p>
                      )}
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
                        onClick={() =>
                          setActiveQuestIdx((i) => Math.min(state.microQuests.length - 1, i + 1))
                        }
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
                  <div className="text-[12.5px] text-[#28223C] leading-relaxed whitespace-pre-line">
                    {lifesaverMd}
                  </div>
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

  return (
    <>
      {desktop && (
        <StudentDesktop
          tools={desk}
          workspace={pageIndex ? {
            section: homeStack[pageIndex].level === 'live_class' ? '实时课堂' : studentWork(homeStack[pageIndex]) ? '我的作业' : studentProgress(homeStack[pageIndex]) ? homeStack[pageIndex].level==='course_analytics'?'我的学情':'往期小结' : '我的课程',
            home: () => {setOrigin(undefined);setHomeStack([{ level: 'home' }])},
            pages: homeStack.map((view, index) => studentPage(view) && (
              <section className="cu-page" key={index + ':' + view.level} hidden={index !== pageIndex || !!tools.area}>
                {
                  view.level === 'live_class' && liveActions ? <LiveRoom
                    state={state} student={student} actions={liveActions} visible={!tools.area && index === pageIndex && !panel}
                    back={desktopBack} open={pushHomeView} initial={view.initialTool}
                    ask={(prompt) => { setSheet('tutor'); handleSendTutor(prompt); }}
                  /> : studentProgress(view) ? <StudentProgress nested={index>1} state={state} student={student} view={view}
                    actions={liveActions} back={desktopBack} open={pushHomeView} replace={replaceHomeView}
                    ask={prompt=>{setSheet('tutor');handleSendTutor(prompt)}}/>
                  : studentWork(view) ? <StudentHomework
                  view={view} state={state} student={student}
                  open={pushHomeView} back={(steps=1)=>steps===1?desktopBack():popHomeView(steps)} replace={replaceHomeView}
                  root={() => {
                    const at = homeStack.findIndex(v => v.level === 'homework' || v.level === 'course_tasks');
                    if (at >= 0) setHomeStack(homeStack.slice(0, at + 1));
                    else desktopOpen({ level: 'homework' });
                  }}
                  save={onSaveTaskAnswer} photos={onSaveTaskAttachment}
                  extend={onSaveExtensionAnswer} submit={onSubmitTaskPackage}
                  ask={(prompt) => { setSheet('tutor'); handleSendTutor(prompt); }}
                /> : <StudentCourses
                  view={view}
                  state={state}
                  back={desktopBack}
                  open={pushHomeView}
                  replace={replaceHomeView}
                  root={() => {
                    const at = homeStack.findIndex(v => v.level === 'courses');
                    if (at >= 0) setHomeStack(homeStack.slice(0, at + 1));
                    else desktopOpen({ level: 'courses' });
                  }}
                  student={student}
                  shelf={shelf}
                  research={tools.actions.community}
                  ask={(prompt) => { setSheet('tutor'); handleSendTutor(prompt); }}
                />}
              </section>
            )),
          } : undefined}
          state={state}
          panel={panel}
          student={student}
          unread={mail.filter(c=>c.unread&&!prefs[c.id]?.muted).length+state.systemNotices.filter(n=>n.unread).length}
          research={tools.actions.community}
          {...tools.actions}
          askBell={query => {
            bell.start(undefined, query);
            tools.actions.assistant();
          }}
          open={next=>{setOrigin(undefined);desktopOpen(next)}}
          switchRole={onSwitchRole}
          close={() => {
            navigate('home');
            setHomeStack(homeStack.slice(0, pageIndex + 1));
            setProfileStack([]);
            setServiceStack([]);
            setMessagesOpen(false);
            setCoursewareFolder(null);
          }}
        />
      )}
      {(!desktop || panel) && mobile}
    </>
  );
};
