import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Globe,
  Headphones,
  Info,
  Menu,
  Palette,
  PlusCircle,
  Search,
  Send,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  AppState,
  LiveClassActions,
  MicroQuest,
  PlazaDiscussionTopic,
  ResourceFile,
  Submission,
  TaskPackage,
} from '../../types';
import { generateTeacherCopilotReply } from '../../services/aiService';
import type { ChatTurn } from '../../services/aiService';
import { AssistantChat } from '../assistant/AssistantChat';
import { MobileDock } from '../shared/MobileDock';
import { MobileAssistantHeader, PhoneStatusBar, ProfileSky, useMobileLayout } from '../shared/MobileLayout';
import { ProfileSpaceIcon, STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { TeacherHomeFlow, TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { MessageCenterDrawer } from '../shared/MessageCenterDrawer';

interface TeacherMobileAppProps {
  state: AppState;
  framed?: boolean;
  onSwitchRole?: () => void;
  onBackToLanding?: () => void;
  onApproveDraft: (draftId: string) => void;
  onReviewSubmission: (id: string, status: 'approved' | 'needs_revision', comment: string) => void;
  onBatchApproveNormal: (classId: string) => void;
  onToggleMountAI: (id: string, mounted: boolean) => void;
  onPublishQuests: (quests: MicroQuest[]) => void;
  onPublishTaskPackage: (pkg: TaskPackage | TaskPackage[]) => void;
  onReviewTaskSubmission: (
    packageId: string,
    submissionId: string,
    status: 'teacher_confirmed' | 'needs_revision',
    teacherScore?: number,
    teacherComment?: string
  ) => void;
  onBatchConfirmAIReview: (packageId: string) => void;
  onUploadResource: (file: ResourceFile) => void;
  onGrantClassResource?: (resourceId: string, classId: string, enabled: boolean) => void;
  onTriggerNudge: (studentId: string, contextTitle?: string) => void;
  onReplyThread: (threadId: string, text: string) => void;
  onMarkNoticeRead: (noticeId: string) => void;
  onCreatePlazaPost: (payload: {
    topic: PlazaDiscussionTopic;
    chapter: string;
    title: string;
    content: string;
  }) => void;
  onToggleLikePlazaPost: (postId: string) => void;
  onReplyPlazaPost: (postId: string, text: string) => void;
  liveActions: LiveClassActions;
}

type TeacherMobileTab = 'home' | 'messages' | 'profile';
type ClassChat = { messages: (ChatTurn & { id: string })[]; input: string; busy: boolean };
const emptyChat: ClassChat = { messages: [], input: '', busy: false };

interface TeacherRichConversation {
  id: string;
  linkedThreadId?: string;
  name: string;
  roleLabel: string;
  category: 'student' | 'group' | 'colleague';
  avatarKind: 'photo' | 'group_purple' | 'group_amber' | 'initial';
  avatarSrc?: string;
  initialChar?: string;
  preview: string;
  time: string;
  unread: boolean;
  messages: { id: string; sender: 'me' | 'peer'; text: string; time: string }[];
}

function avatarForThread(studentId: string): string | undefined {
  if (studentId === 'stu-01') return `${STUDENT_ASSET_BASE}/avatar-lin.png`;
  if (studentId === 'stu-02') return `${STUDENT_ASSET_BASE}/avatar-shen.png`;
  if (studentId === 'stu-07') return `${STUDENT_ASSET_BASE}/avatar-xu.png`;
  return undefined;
}

export const TeacherMobileApp: React.FC<TeacherMobileAppProps> = ({
  state,
  framed = false,
  onSwitchRole,
  onBackToLanding,
  onToggleMountAI,
  onPublishQuests,
  onPublishTaskPackage,
  onReviewTaskSubmission,
  onBatchConfirmAIReview,
  onUploadResource,
  onGrantClassResource,
  onTriggerNudge,
  onReplyThread,
  onMarkNoticeRead,
  liveActions,
}) => {
  const [tab, setTab] = useState<TeacherMobileTab>('home');

  // 独立双导航栈：首页栈（homeStack） 与 我的页面内嵌子栈（profileStack）
  // 保证从「我的」点进任何二级/三级界面，点返回时层层原路回到「我的」，绝不串回「首页」！
  const [homeStack, setHomeStack] = useState<TeacherHomeView[]>([{ level: 'home' }]);
  const [profileStack, setProfileStack] = useState<TeacherHomeView[]>([]);

  const [selectedClassId] = useState<string>('all');
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastClassId, setBroadcastClassId] = useState<string>('cls-ee2401');
  const [broadcastText, setBroadcastText] = useState('');

  // Profile toast & copy state
  const [idCopied, setIdCopied] = useState(false);
  const [profileToast, setProfileToast] = useState<string | null>(null);
  const [autoAiPregrade, setAutoAiPregrade] = useState(true);
  const [syncRegularScore, setSyncRegularScore] = useState(true);

  const [agentSheetOpen, setAgentSheetOpen] = useState(() =>
    /^#\/?teacher\/mobile\/ai$/.test(window.location.hash)
  );
  const { phone, shellCls } = useMobileLayout(framed, agentSheetOpen);
  const [chats, setChats] = useState<Record<string, ClassChat>>({});
  const { messages, input: promptInput, busy: copilotLoading } = chats[selectedClassId] ?? emptyChat;
  const updateChat = (change: (current: ClassChat) => Partial<ClassChat>) => {
    setChats((prev) => {
      const current = prev[selectedClassId] ?? emptyChat;
      return { ...prev, [selectedClassId]: { ...current, ...change(current) } };
    });
  };
  const setPromptInput = (input: string) => updateChat(() => ({ input }));

  // Messages Page state
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [msgFilterOpen, setMsgFilterOpen] = useState(false);
  const [msgFilter, setMsgFilter] = useState<'all' | 'unread' | 'student' | 'group' | 'colleague'>('all');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [convDraft, setConvDraft] = useState('');

  // Home stack helpers
  const currentHomeView = homeStack[homeStack.length - 1] || { level: 'home' };
  const pushHomeView = (next: TeacherHomeView) => setHomeStack((s) => [...s, next]);
  const popHomeView = (steps = 1) =>
    setHomeStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : [{ level: 'home' }]));
  const replaceHomeView = (next: TeacherHomeView) =>
    setHomeStack((s) => [...s.slice(0, Math.max(0, s.length - 1)), next]);

  // Profile sub-stack helpers (returns cleanly to Profile root when popped empty!)
  const currentProfileSubView =
    profileStack.length > 0 ? profileStack[profileStack.length - 1] : null;
  const pushProfileView = (next: TeacherHomeView) => setProfileStack((s) => [...s, next]);
  const popProfileView = (steps = 1) =>
    setProfileStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : []));
  const replaceProfileView = (next: TeacherHomeView) =>
    setProfileStack((s) =>
      s.length > 0 ? [...s.slice(0, s.length - 1), next] : [next]
    );

  const buildConversations = (appState: AppState): TeacherRichConversation[] => {
    const inboxItems: TeacherRichConversation[] = appState.teacherInbox.map((t) => {
      const last = t.messages[t.messages.length - 1];
      const photo = avatarForThread(t.studentId);
      const isTeacherPeer = t.peerRole === 'teacher';
      return {
        id: `tconv-${t.id}`,
        linkedThreadId: t.id,
        name: t.studentName,
        roleLabel: `${t.major}${isTeacherPeer ? '' : ' · 课程学生'}`,
        category: isTeacherPeer ? 'colleague' : 'student',
        avatarKind: photo ? 'photo' : 'initial',
        avatarSrc: photo,
        initialChar: t.studentName.replace(/教授|老师|讲师|\s+/g, '').slice(-1),
        preview: last ? last.text : '点击开始对话',
        time: last ? last.time : '刚刚',
        unread: (t.unread || 0) > 0,
        messages: t.messages.map((m) => ({
          id: m.id,
          sender: (m.sender === 'teacher' ? 'me' : 'peer') as 'me' | 'peer',
          text: m.text,
          time: m.time,
        })),
      };
    });

    const classGroups: TeacherRichConversation[] = appState.classes.map((cls, idx) => {
      const count = appState.students.filter((s) => s.classId === cls.id).length;
      return {
        id: `tgroup-${cls.id}`,
        name: `${cls.name} · 课程群`,
        roleLabel: `${appState.opsConfig.courseTitle} · ${count} 人 · ${cls.room}`,
        category: 'group',
        avatarKind: idx === 1 ? 'group_amber' : 'group_purple',
        preview:
          idx === 0
            ? '【课程通知】本周一阶暂态课后巩固与实验讲义已同步，请按时完成。'
            : idx === 1
            ? '宋砚白：周老师，第四章综合例题的推导步骤大家都收到了！'
            : '周五串联谐振实验分组名单已确认，请提前预习接线注意事项。',
        time: idx === 0 ? '10:32' : idx === 1 ? '昨天' : '周二',
        unread: false,
        messages: [
          {
            id: `gm-${cls.id}-1`,
            sender: 'me',
            text: `各位同学，${cls.name} 本周《${appState.opsConfig.courseTitle}》课件与课后巩固题已更新，遇到疑问随时在群内或私信反馈。`,
            time: '09:20',
          },
          {
            id: `gm-${cls.id}-2`,
            sender: 'peer',
            text:
              idx === 0
                ? '林清晏：收到周老师！正在整理三要素推导笔记。'
                : '宋砚白：收到老师，大家都在做课后巩固题了！',
            time: '10:32',
          },
        ],
      };
    });

    return [
      ...inboxItems.filter((x) => x.category === 'student'),
      classGroups[0],
      ...inboxItems.filter((x) => x.category === 'colleague'),
      ...classGroups.slice(1),
    ].filter(Boolean);
  };

  const [groupOverrides, setGroupOverrides] = useState<
    Record<
      string,
      {
        preview: string;
        time: string;
        messages: { id: string; sender: 'me' | 'peer'; text: string; time: string }[];
      }
    >
  >({});
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setReadIds((prev) => {
      const next = { ...prev };
      state.teacherInbox.forEach((t) => {
        if ((t.unread || 0) > 0) delete next[`tconv-${t.id}`];
      });
      return next;
    });
  }, [state.teacherInbox]);

  const teacherConversations = useMemo(() => {
    const base = buildConversations(state);
    return base.map((c) => {
      const ov = groupOverrides[c.id];
      const merged = ov ? { ...c, preview: ov.preview, time: ov.time, messages: ov.messages } : c;
      if (readIds[c.id]) return { ...merged, unread: false };
      return merged;
    });
  }, [state, groupOverrides, readIds]);

  const visibleTeacherConversations = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return teacherConversations.filter((c) => {
      if (msgFilter === 'unread' && !c.unread) return false;
      if (msgFilter === 'student' && c.category !== 'student') return false;
      if (msgFilter === 'group' && c.category !== 'group') return false;
      if (msgFilter === 'colleague' && c.category !== 'colleague') return false;
      if (q && !`${c.name} ${c.preview} ${c.roleLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [teacherConversations, msgSearch, msgFilter]);

  const activeTeacherConv = useMemo(
    () => teacherConversations.find((c) => c.id === activeConvId) || null,
    [teacherConversations, activeConvId]
  );

  const triggerToast = (msg: string) => {
    setProfileToast(msg);
    window.setTimeout(() => setProfileToast((cur) => (cur === msg ? null : cur)), 2200);
  };

  const pendingTaskReviewCount = useMemo(
    () =>
      (state.taskPackages || []).reduce(
        (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
        0
      ),
    [state.taskPackages]
  );

  const unreadConvCount = useMemo(
    () => teacherConversations.filter((c) => c.unread).length,
    [teacherConversations]
  );
  const unreadNoticeTotal = unreadConvCount + state.systemNotices.filter((n) => n.unread).length;

  const totalStudentsCount = state.students.length;
  const lessonRecapsCount = (state.lessonRecaps || []).length;

  const runCopilot = async (text: string) => {
    const q = text.trim();
    if (!q) return;
    setAgentSheetOpen(true);
    if (copilotLoading) {
      setPromptInput(q);
      return;
    }
    updateChat(() => ({ input: '', busy: true }));
    const append = (role: ChatTurn['role'], content: string) => {
      const turn = { role, content, id: role + Date.now() };
      updateChat((current) => ({ messages: [...current.messages, turn] }));
    };
    append('user', q);
    const inClass = (item: { classId: string }) => selectedClassId === 'all' || item.classId === selectedClassId;
    try {
      const res = await generateTeacherCopilotReply(
        q,
        {
          ...state,
          students: state.students.filter(inClass),
          submissions: state.submissions.filter(inClass) as Submission[],
          questions: state.questions.filter(inClass),
        },
        undefined,
        messages
      );
      append('assistant', res.reply);
    } catch {
      append('assistant', '暂时无法回复，请稍后重试。');
    } finally {
      updateChat(() => ({ busy: false }));
    }
  };

  const classLabel = state.classes.find((c) => c.id === selectedClassId)?.name ?? '全部班级';

  const navigate = (next: TeacherMobileTab) => {
    setAgentSheetOpen(false);
    setSettingsSheetOpen(false);
    setActiveConvId(null);
    if (next === 'home' && tab === 'home') {
      setHomeStack([{ level: 'home' }]);
    }
    if (next === 'profile' && tab === 'profile') {
      setProfileStack([]);
    }
    setTab(next);
  };

  const handleOpenTeacherConversation = (convId: string) => {
    setActiveConvId(convId);
    setReadIds((prev) => ({ ...prev, [convId]: true }));
  };

  const handleSendTeacherConvReply = () => {
    const txt = convDraft.trim();
    if (!txt || !activeTeacherConv) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setConvDraft('');

    if (activeTeacherConv.linkedThreadId) {
      onReplyThread(activeTeacherConv.linkedThreadId, txt);
    } else {
      setGroupOverrides((prev) => ({
        ...prev,
        [activeTeacherConv.id]: {
          preview: txt,
          time: now,
          messages: [
            ...activeTeacherConv.messages,
            { id: `gm-${Date.now()}`, sender: 'me', text: txt, time: now },
          ],
        },
      }));
    }
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = broadcastText.trim();
    if (!txt) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const groupConvId = `tgroup-${broadcastClassId}`;
    const existingGroup = teacherConversations.find((c) => c.id === groupConvId);
    const cls = state.classes.find((c) => c.id === broadcastClassId);

    setGroupOverrides((prev) => ({
      ...prev,
      [groupConvId]: {
        preview: `【教师通知】${txt}`,
        time: now,
        messages: [
          ...(existingGroup?.messages || []),
          { id: `bc-${Date.now()}`, sender: 'me', text: `【教师通知】${txt}`, time: now },
        ],
      },
    }));

    const curStu = state.students.find((s) => s.id === state.currentStudentId);
    if (curStu && curStu.classId === broadcastClassId) {
      const stuThread = state.teacherInbox.find((t) => t.studentId === curStu.id);
      if (stuThread) {
        onReplyThread(stuThread.id, `【${cls?.name || '班级'}通知】${txt}`);
      }
    }

    setBroadcastText('');
    setBroadcastOpen(false);
    setActiveConvId(groupConvId);
  };

  // 「我的 -> 教学空间」：严格只包含「首页」与「班级主页」真实存在的核心模块，零编造、零多余项！
  // 点击后推入 profileStack，按返回键层层退回「我的」，绝不跳到「首页」！
  const firstClassId = state.classes[0]?.id || 'cls-ee2401';
  const teacherSpaceItems: {
    key: 'courses' | 'materials' | 'homework' | 'notes' | 'report' | 'mistakes';
    label: string;
    onClick: () => void;
  }[] = [
    {
      key: 'courses',
      label: '我的课程',
      onClick: () => pushProfileView({ level: 'courses' }),
    },
    {
      key: 'materials',
      label: '我的资料',
      onClick: () => pushProfileView({ level: 'materials' }),
    },
    {
      key: 'homework',
      label: '作业与批阅',
      onClick: () => pushProfileView({ level: 'global_review_list' }),
    },
    {
      key: 'notes',
      label: '课堂复盘',
      onClick: () => pushProfileView({ level: 'class_recaps' }),
    },
    {
      key: 'report',
      label: '平时分导出',
      onClick: () => pushProfileView({ level: 'class_members', classId: firstClassId }),
    },
    {
      key: 'mistakes',
      label: '表现档案',
      onClick: () => pushProfileView({ level: 'class_performance', classId: firstClassId }),
    },
  ];

  const isRenderingProfileSubpage = tab === 'profile' && currentProfileSubView !== null;

  const surface = agentSheetOpen
    ? 'mobile-chat-surface'
    : tab === 'home' || isRenderingProfileSubpage
    ? 'muse-mobile-surface'
    : 'bg-white';

  return (
    <div ref={phone} className={`${shellCls} ${surface} teacher-mobile text-[#25222a] flex flex-col relative`}>
      {agentSheetOpen && (
        <>
          <MobileAssistantHeader framed={framed} onBack={() => setAgentSheetOpen(false)} />
          <AssistantChat
            mobile
            audience="teacher"
            greeting={`${state.opsConfig.teacherName.slice(0, 1)}老师好，我是小铃`}
            subtitle={`《${state.opsConfig.courseTitle}》· ${classLabel}（共 ${totalStudentsCount} 人），今天想从哪里开始？`}
            messages={messages}
            busy={copilotLoading}
            draft={promptInput}
            onDraft={setPromptInput}
            onSend={runCopilot}
            prompts={['核对未交作业名单', '汇总最近课堂复盘高频卡点', '生成下节课 10 分钟复讲提纲']}
          />
        </>
      )}

      {/* ==================== TAB 1: 首页（独立 homeStack） ==================== */}
      {!agentSheetOpen && tab === 'home' && (
        <TeacherHomeFlow
          state={state}
          framed={framed}
          unreadNotices={unreadNoticeTotal}
          view={currentHomeView}
          onPushView={pushHomeView}
          onPopView={popHomeView}
          onReplaceView={replaceHomeView}
          onOpenProfile={() => navigate('profile')}
          onOpenNotifications={() => navigate('messages')}
          onAskAssistant={(prompt) => {
            if (prompt) runCopilot(prompt);
            else setAgentSheetOpen(true);
          }}
          onPublishQuests={onPublishQuests}
          onPublishTaskPackage={onPublishTaskPackage}
          onReviewTaskSubmission={onReviewTaskSubmission}
          onBatchConfirmAIReview={onBatchConfirmAIReview}
          onToggleMountAI={onToggleMountAI}
          onUploadResource={onUploadResource}
          onGrantClassResource={onGrantClassResource}
          onTriggerNudge={onTriggerNudge}
          liveActions={liveActions}
        />
      )}

      {/* ==================== TAB 4 子页面栈：从「我的」点进来的多级页面，点返回必回「我的」！ ==================== */}
      {!agentSheetOpen && isRenderingProfileSubpage && currentProfileSubView && (
        <TeacherHomeFlow
          state={state}
          framed={framed}
          unreadNotices={unreadNoticeTotal}
          view={currentProfileSubView}
          fromProfile
          onPushView={pushProfileView}
          onPopView={popProfileView}
          onReplaceView={replaceProfileView}
          onOpenProfile={() => setProfileStack([])}
          onOpenNotifications={() => navigate('messages')}
          onAskAssistant={(prompt) => {
            if (prompt) runCopilot(prompt);
            else setAgentSheetOpen(true);
          }}
          onPublishQuests={onPublishQuests}
          onPublishTaskPackage={onPublishTaskPackage}
          onReviewTaskSubmission={onReviewTaskSubmission}
          onBatchConfirmAIReview={onBatchConfirmAIReview}
          onToggleMountAI={onToggleMountAI}
          onUploadResource={onUploadResource}
          onGrantClassResource={onGrantClassResource}
          onTriggerNudge={onTriggerNudge}
          liveActions={liveActions}
        />
      )}

      {!agentSheetOpen && tab !== 'home' && !isRenderingProfileSubpage && (
        <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar relative bg-white" key={tab}>
          {/* ================================================================= */}
          {/* TAB 2: 消息 — 与学生端一致的纯白极简 IM 会话列表                     */}
          {/* ================================================================= */}
          {tab === 'messages' && (
            <div className="min-h-full flex flex-col bg-white pb-4">
              {framed && <PhoneStatusBar tone="dark" />}

              <header className="px-5 pt-3 pb-3.5 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="筛选消息"
                  onClick={() => setMsgFilterOpen((v) => !v)}
                  className="w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
                >
                  <Menu size={22} strokeWidth={1.75} />
                </button>

                <h1 className="text-[19.5px] font-semibold text-[#15141F] tracking-[0.03em]">消息</h1>

                <div className="flex items-center gap-3 -mr-0.5">
                  <button
                    type="button"
                    aria-label="搜索会话"
                    onClick={() => setMsgSearchOpen((v) => !v)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
                  >
                    <Search size={21} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="发布班级通知"
                    onClick={() => setBroadcastOpen(true)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#161520] hover:bg-[#F5F4F8] cursor-pointer transition-colors"
                  >
                    <PlusCircle size={21.5} strokeWidth={1.7} />
                  </button>
                </div>
              </header>

              {msgFilterOpen && (
                <div className="px-5 pb-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar view-enter">
                  {(
                    [
                      { key: 'all', label: '全部' },
                      { key: 'unread', label: '未读' },
                      { key: 'student', label: '学生私信' },
                      { key: 'group', label: '班级课程群' },
                      { key: 'colleague', label: '同行老师' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setMsgFilter(f.key)}
                      className={`h-7 px-3 rounded-full text-[11.5px] shrink-0 cursor-pointer transition-colors ${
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

              {msgSearchOpen && (
                <div className="px-5 pb-3 view-enter">
                  <div className="h-9 px-3 rounded-full bg-[#F5F3FA] flex items-center gap-2">
                    <Search size={14} className="text-[#868098]" />
                    <input
                      value={msgSearch}
                      onChange={(e) => setMsgSearch(e.target.value)}
                      placeholder="搜索学生、班级群或同行老师…"
                      className="flex-1 bg-transparent text-[12.5px] text-[#1E1A2D] placeholder:text-[#9690A8] outline-none"
                      autoFocus
                    />
                    {msgSearch && (
                      <button
                        type="button"
                        onClick={() => setMsgSearch('')}
                        className="text-[#868098] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex-1 px-5">
                {visibleTeacherConversations.length === 0 ? (
                  <div className="py-16 text-center text-[13px] text-[#8E88A0]">暂无匹配的会话记录</div>
                ) : (
                  visibleTeacherConversations.map((conv, idx) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => handleOpenTeacherConversation(conv.id)}
                      className="w-full py-[15px] flex items-center gap-3.5 text-left group cursor-pointer active:bg-[#FAFAFC] transition-colors"
                    >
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
                        ) : conv.avatarKind === 'group_amber' ? (
                          <div className="w-[50px] h-[50px] rounded-[19px] bg-[#FDECE0] flex items-center justify-center text-[#DE9256]">
                            <Users size={24} strokeWidth={1.8} fill="#DE9256" fillOpacity="0.85" />
                          </div>
                        ) : (
                          <div className="w-[50px] h-[50px] rounded-full bg-[#F1EEFA] flex items-center justify-center text-[#6752BA] text-[17px] font-semibold">
                            {conv.initialChar || conv.name.slice(0, 1)}
                          </div>
                        )}

                        {conv.unread && (
                          <span className="absolute -top-[1px] -right-[1px] w-[9.5px] h-[9.5px] rounded-full bg-[#EE5A4B] ring-[2px] ring-white" />
                        )}
                      </div>

                      <div
                        className={`flex-1 min-w-0 py-0.5 ${
                          idx < visibleTeacherConversations.length - 1
                            ? 'border-b border-[#F2F1F6] pb-[15px] -mb-[15px]'
                            : ''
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
          {/* TAB 4: 我的 — 严格与首页模块一一对应，内嵌独立导航栈，返回绝不串到首页  */}
          {/* ================================================================= */}
          {tab === 'profile' && (
            <div className="min-h-full flex flex-col pb-4 relative bg-white">
              {profileToast && (
                <div className="fixed top-4 inset-x-6 z-50 mx-auto max-w-[320px] rounded-full bg-[#23202a] text-white px-4 py-2 text-[12.5px] text-center shadow-lg">
                  {profileToast}
                </div>
              )}

              <div className="relative shrink-0">
                <ProfileSky />
                <div className="relative z-10">
                  {framed && <PhoneStatusBar tone="dark" />}

                  <div className={`px-5 flex justify-end ${framed ? 'pt-0.5' : 'pt-3'}`}>
                    <button
                      type="button"
                      aria-label="教学与评分设置"
                      onClick={() => setSettingsSheetOpen(true)}
                      className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-[#1F1D2B] hover:bg-white/60 cursor-pointer transition-colors"
                    >
                      <Settings size={20.5} strokeWidth={1.65} />
                    </button>
                  </div>

                  <div className="px-5 -mt-0.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={`${STUDENT_ASSET_BASE}/avatar-zhou.png`}
                        alt={state.opsConfig.teacherName}
                        className="w-[78px] h-[78px] rounded-full object-cover ring-[2px] ring-white/95 shadow-[0_8px_20px_-8px_rgba(74,62,130,0.24)] shrink-0 select-none"
                        draggable={false}
                      />
                      <div className="min-w-0">
                        <div className="text-[21px] font-semibold text-[#181722] leading-tight tracking-[0.01em]">
                          {state.opsConfig.teacherName}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#6D6B7D]">
                          <span className="tabular-nums">工号: T-{state.opsConfig.inviteCode}</span>
                          <button
                            type="button"
                            aria-label="复制工号"
                            onClick={() => {
                              const code = `T-${state.opsConfig.inviteCode}`;
                              navigator.clipboard?.writeText(code);
                              setIdCopied(true);
                              triggerToast(`已复制工号 ${code}`);
                              window.setTimeout(() => setIdCopied(false), 1600);
                            }}
                            className="text-[#7D7A8D] hover:text-[#715CE2] cursor-pointer"
                          >
                            {idCopied ? (
                              <Check size={13} className="text-[#3E8E72]" />
                            ) : (
                              <Copy size={13} strokeWidth={1.65} />
                            )}
                          </button>
                        </div>
                        <div className="mt-0.5 text-[12.5px] text-[#6D6B7D]">
                          电气工程学院 · 《{state.opsConfig.courseTitle}》主讲
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label="查看课堂复盘档案"
                      onClick={() => pushProfileView({ level: 'class_recaps' })}
                      className="p-1 text-[#9996A8] hover:text-[#715CE2] cursor-pointer shrink-0"
                    >
                      <ChevronRight size={17} strokeWidth={1.7} />
                    </button>
                  </div>

                  {/* 三列核心指标（均对应首页真实功能，点进后按返回直接回「我的」） */}
                  <div className="px-5 pt-3 pb-2.5 grid grid-cols-3 items-center text-center">
                    {[
                      {
                        val: state.classes.length,
                        label: '我的课程',
                        onClick: () => pushProfileView({ level: 'courses' }),
                      },
                      {
                        val: state.resources.length,
                        label: '我的资料',
                        onClick: () => pushProfileView({ level: 'materials' }),
                      },
                      {
                        val: lessonRecapsCount,
                        label: '课堂复盘',
                        onClick: () => pushProfileView({ level: 'class_recaps' }),
                      },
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

              {/* 横幅卡：平时分台账与成绩导出（对应班级成员与平时分） */}
              <div className="px-4">
                <button
                  type="button"
                  onClick={() => pushProfileView({ level: 'class_members', classId: firstClassId })}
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
                    <div className="student-dusk-serif text-[18px] font-semibold text-[#1B1829] leading-tight">
                      班级成员与平时分台账
                    </div>
                    <div className="text-[11px] text-[#6F6C80] mt-1.5">
                      共 {totalStudentsCount} 名学生 · 四维平时分 · Excel/PDF 导出
                    </div>
                  </div>

                  <span className="relative z-10 w-[24px] h-[24px] rounded-full bg-white/95 shadow-[0_2px_8px_rgba(98,84,158,0.12)] flex items-center justify-center text-[#585074] shrink-0">
                    <ChevronRight size={14} strokeWidth={2} />
                  </span>
                </button>
              </div>

              {/* 教学空间 (3×2 纯粹 6 项，100% 映射首页已有功能，删掉一切首页没有的孤立项！) */}
              <section className="px-4.5 pt-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-[3.5px] h-[14px] rounded-full rotate-[14deg] bg-gradient-to-b from-[#AEA3EE] to-[#8C7DDC] inline-block"
                    />
                    <h2 className="text-[15.5px] font-semibold text-[#181722]">教学空间</h2>
                  </div>
                  {pendingTaskReviewCount > 0 && (
                    <button
                      type="button"
                      onClick={() => pushProfileView({ level: 'global_review_list' })}
                      className="text-[11.5px] font-semibold text-[#6855b5] cursor-pointer tabular-nums"
                    >
                      {pendingTaskReviewCount} 份答卷待过目 →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-y-3 gap-x-2 pt-3 pb-4 border-b border-[#F2F1F6]">
                  {teacherSpaceItems.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className="group flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <ProfileSpaceIcon kind={item.key} size={44} />
                      <span className="text-[12px] font-medium text-[#2A2838] whitespace-nowrap">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* 通用服务 */}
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
                    ...(onSwitchRole
                      ? [
                          {
                            icon: Users,
                            label: '切换到学生端体验',
                            meta: '查看学生端同步课堂与资料',
                            onClick: onSwitchRole,
                          },
                        ]
                      : []),
                    {
                      icon: Palette,
                      label: '评分权重与 AI 助教设置',
                      meta: '课堂 20% · 作业 35%',
                      onClick: () => setSettingsSheetOpen(true),
                    },
                    {
                      icon: Headphones,
                      label: '帮助与意见反馈',
                      meta: undefined,
                      onClick: () => {
                        setPromptInput('我想咨询平时分导出或课堂资料上传：');
                        setAgentSheetOpen(true);
                      },
                    },
                    ...(onBackToLanding
                      ? [
                          {
                            icon: Globe,
                            label: '返回铃后产品官网',
                            meta: undefined,
                            onClick: onBackToLanding,
                          },
                        ]
                      : [
                          {
                            icon: Info,
                            label: '关于铃后教师端',
                            meta: 'v4.3',
                            onClick: () => triggerToast('铃后 AFTERBELL · 高校智慧教学智能体 v4.3'),
                          },
                        ]),
                  ].map((row, idx, arr) => {
                    const Icon = row.icon;
                    return (
                      <button
                        key={row.label}
                        type="button"
                        onClick={row.onClick}
                        className="w-full py-[10.5px] flex items-center justify-between text-left cursor-pointer hover:bg-[#FAFAFD] rounded-[10px] px-1 -mx-1 transition-colors relative"
                      >
                        <span className="inline-flex items-center gap-3 text-[13.5px] font-normal text-[#1E1D2A]">
                          <Icon size={19} strokeWidth={1.55} className="text-[#3E3C4C]" />
                          <span>{row.label}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#9691A6]">
                          {row.meta && <span>{row.meta}</span>}
                          <ChevronRight size={15.5} strokeWidth={1.6} className="text-[#A4A0B4]" />
                        </span>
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
      )}

      <MobileDock
        role="教师"
        items={[
          { icon: 'home', label: '首页', active: !agentSheetOpen && tab === 'home', onClick: () => navigate('home') },
          {
            icon: 'messages',
            label: '消息',
            active: !agentSheetOpen && tab === 'messages',
            unread: unreadConvCount > 0,
            onClick: () => navigate('messages'),
          },
          { icon: 'ai', label: '小铃', active: agentSheetOpen, onClick: () => setAgentSheetOpen(true) },
          {
            icon: 'profile',
            label: '我的',
            active: !agentSheetOpen && tab === 'profile',
            unread: pendingTaskReviewCount > 0,
            onClick: () => navigate('profile'),
          },
        ]}
      />

      {/* ==================== TEACHER LIVE CONVERSATION CHAT DETAIL SHEET ==================== */}
      {activeTeacherConv && (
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
              <div className="text-[14.5px] font-semibold text-[#181624] truncate">{activeTeacherConv.name}</div>
              <div className="text-[10px] text-[#8A849C] truncate">{activeTeacherConv.roleLabel}</div>
            </div>
            <span className="w-10" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
            {activeTeacherConv.messages.map((m) => (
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
                <span className="text-[10px] text-[#9A94AC] mt-1 px-1 tabular-nums">{m.time}</span>
              </div>
            ))}
          </div>

          <div className="p-3 bg-white border-t border-[#F1EEF7] flex items-center gap-2 shrink-0">
            <input
              value={convDraft}
              onChange={(e) => setConvDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendTeacherConvReply();
                }
              }}
              placeholder={`回复 ${activeTeacherConv.name}…`}
              className="flex-1 h-9.5 px-3.5 rounded-full bg-[#F5F3FA] text-[13px] text-[#1E1A2D] placeholder:text-[#9690A8] outline-none"
            />
            <button
              type="button"
              disabled={!convDraft.trim()}
              onClick={handleSendTeacherConvReply}
              className="h-9.5 px-4 rounded-full bg-[#6E56DF] text-white text-[12.5px] font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Send size={13} />
              <span>发送</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== 发布班级群通知弹窗 ==================== */}
      {broadcastOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setBroadcastOpen(false)}>
          <form
            onSubmit={handleSendBroadcast}
            onClick={(e) => e.stopPropagation()}
            className="muse-sheet-panel space-y-3.5"
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[16.5px] font-semibold text-[#1d1b24]">发布班级课程通知</span>
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {state.classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBroadcastClassId(c.id)}
                  className={`h-8 px-3.5 rounded-full text-[12.5px] font-medium shrink-0 cursor-pointer transition-colors ${
                    broadcastClassId === c.id
                      ? 'bg-[#6855b5] text-white'
                      : 'bg-[#f3f2f6] text-[#5e596c]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={broadcastText}
              onChange={(e) => setBroadcastText(e.target.value)}
              placeholder="输入要发送到班级群及学生消息中心的通知内容…"
              className="w-full rounded-[14px] bg-[#f4f3f7] p-3.5 text-[14px] text-[#1d1b24] outline-none resize-none"
            />
            <button type="submit" className="muse-pill-dark w-full h-11 text-[14.5px] font-medium">
              立即发送通知
            </button>
          </form>
        </div>
      )}

      {/* ==================== 评分权重与 AI 助教设置抽屉 ==================== */}
      {settingsSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setSettingsSheetOpen(false)}>
          <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[17px] font-semibold text-[#1d1b24]">平时分构成与助教设置</span>
              <button
                type="button"
                onClick={() => setSettingsSheetOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-[16px] bg-[#f7f6fb] p-3.5 space-y-2 text-[13px]">
              <div className="font-semibold text-[#1d1b24]">当前平时成绩核算权重（总计 100% + 课堂加分）</div>
              <div className="grid grid-cols-2 gap-2 text-[#555064] tabular-nums">
                <div>课堂表现与出勤：20%</div>
                <div>课后作业完成：35%</div>
                <div>随堂与阶段测试：20%</div>
                <div>期中综合考核：25%</div>
              </div>
              <div className="text-[12px] text-[#6855b5]">
                课堂抢答与互动加分（+1/+2/+3）自动实时叠加至平时总评。
              </div>
            </div>

            <div className="divide-y divide-[#eceae8] text-[14px]">
              <div className="py-3 flex items-center justify-between">
                <span>简答与拍照作业 AI 先行初审</span>
                <button
                  type="button"
                  onClick={() => setAutoAiPregrade((v) => !v)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                    autoAiPregrade ? 'bg-[#6750b8] justify-end' : 'bg-[#dcd8e2] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </button>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span>课堂互动加分实时同步至成绩单</span>
                <button
                  type="button"
                  onClick={() => setSyncRegularScore((v) => !v)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                    syncRegularScore ? 'bg-[#6750b8] justify-end' : 'bg-[#dcd8e2] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSettingsSheetOpen(false);
                triggerToast('教学与评分偏好已保存');
              }}
              className="muse-pill-dark w-full h-11 text-[14.5px] font-medium"
            >
              完成
            </button>
          </div>
        </div>
      )}

      <MessageCenterDrawer
        open={messagesOpen}
        onClose={() => setMessagesOpen(false)}
        threads={state.teacherInbox}
        notices={state.systemNotices}
        onReplyThread={onReplyThread}
        onMarkNoticeRead={onMarkNoticeRead}
        mode="teacher"
      />
    </div>
  );
};
