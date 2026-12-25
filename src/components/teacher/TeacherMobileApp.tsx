import { loadPage } from '../loadPage';
import {Account,useTools} from '../desktop/DesktopTools';
import {DesktopInbox,mailRows} from '../desktop/DesktopInbox';
import {useBell} from '../desktop/useBell';
import type {MailDispatch} from '../../services/mailbox';
import { usePageMotion } from '../../usePageMotion';
import { usePreferences } from '../../preferences';
import { TeacherDesktop } from '../desktop/TeacherDesktop';
import { lastPage, progressSection, teacherPage, teacherWork,teacherProgress } from '../desktop/CourseUI';
import type { Review, BatchReview } from '../../services/taskSubmission';
import { MySpace, Inbox } from '../mobile/PersonalPages';
import { useConversationDisplay } from '../mobile/useConversationDisplay';
import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { AfterBellChatView } from '../mobile/AfterBellChatView';
import { AfterBellSettingsViews, ServiceRoute } from '../mobile/AfterBellSettingsViews';
import {
  AppState,
  LiveClassActions,
  MicroQuest,
  PlazaDiscussionTopic,
  ResourceFile,
  TaskPackage,
} from '../../types';
import { AssistantChat } from '../assistant/AssistantChat';
import { MobileDock } from '../shared/MobileDock';
import { MobileAssistantHeader, useMobileLayout } from '../shared/MobileLayout';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { TeacherHomeFlow, TeacherHomeView } from '../mobile/TeacherHomeFlow';
import { MessageCenterDrawer } from '../shared/MessageCenterDrawer';

interface TeacherMobileAppProps {
  state: AppState;
  framed?: boolean;
  onSwitchRole?: () => void;
  dispatchMail:MailDispatch;
  onAnswerQuestion: (id: string, value: string, previous?: string) => boolean;
  onApproveDraft: (draftId: string) => void;
  onReviewSubmission: (id: string, status: 'approved' | 'needs_revision', comment: string) => void;
  onBatchApproveNormal: (classId: string) => void;
  onToggleMountAI: (id: string, mounted: boolean) => void;
  onPublishQuests: (quests: MicroQuest[]) => void;
  onPublishTaskPackage: (pkg: TaskPackage | TaskPackage[]) => boolean;
  onReviewTaskSubmission: Review;
  onBatchConfirmAIReview: BatchReview;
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

const ResearchDesk = loadPage(() => import('../desktop/ResearchDesk').then(m => m.ResearchDesk));
const BellDesk = loadPage(() => import('../desktop/BellDesk').then(m => m.BellDesk));
const LiveRoom = loadPage(() => import('../desktop/LiveRoom').then(m => m.LiveRoom));
const TeacherCourses = loadPage(() => import('../desktop/TeacherCourses').then(m => m.TeacherCourses));
const TeacherProgress = loadPage(() => import('../desktop/TeacherProgress').then(m => m.TeacherProgress));
const TeacherQuiz = loadPage(() => import('../desktop/TeacherQuiz').then(m => m.TeacherQuiz));
const TeacherReviews = loadPage(() => import('../desktop/TeacherReviews').then(m => m.TeacherReviews));

export const TeacherMobileApp: React.FC<TeacherMobileAppProps> = ({
  state,
  framed = false,
  onSwitchRole,
  dispatchMail,
  onAnswerQuestion,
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
  const [serviceStack, setServiceStack] = useState<ServiceRoute[]>([]);

  const bell=useBell(state);
  const selectedClassId=bell.active.scope;
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastClassId, setBroadcastClassId] = useState<string>('cls-ee2401');
  const [broadcastText, setBroadcastText] = useState('');

  // Profile toast & copy state

  const [agentSheetOpen, setAgentSheetOpen] = useState(() =>
    /^#\/?teacher\/mobile\/ai$/.test(window.location.hash)
  );
  const { phone, shellCls } = useMobileLayout(framed, agentSheetOpen);
  const {messages,input:promptInput,busy:copilotLoading}=bell.active;
  const setPromptInput=bell.draft;
  // Messages Page state
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const { prefs, setPrefs, hideHistory, localChat } = useConversationDisplay();
  const [msgFilter, setMsgFilter] = useState<'all' | 'unread' | 'student' | 'group' | 'colleague'>('all');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  // Home stack helpers
  const currentHomeView = homeStack[homeStack.length - 1] || { level: 'home' };
  const [authoring, setAuthoring] = useState<Extract<TeacherHomeView,{level:'quiz_setup'}> | null>(null);
  const pushHomeView = (next: TeacherHomeView) => {
    if (desktop && next.level === 'quiz_setup') return setAuthoring(next);
    setHomeStack((s) => [...s, next]);
  };
  const popHomeView = (steps = 1) =>
    setHomeStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : [{ level: 'home' }]));
  const replaceHomeView = (next: TeacherHomeView) => {
    if (desktop && next.level === 'quiz_setup') {
      popHomeView();
      setAuthoring(next);
      return;
    }
    setHomeStack((s) => [...s.slice(0, Math.max(0, s.length - 1)), next]);
  };

  // Profile sub-stack helpers (returns cleanly to Profile root when popped empty!)
  const currentProfileSubView = profileStack.length > 0 ? profileStack[profileStack.length - 1] : null;
  const pushProfileView = (next: TeacherHomeView) => setProfileStack((s) => [...s, next]);
  const popProfileView = (steps = 1) =>
    setProfileStack((s) => (s.length > steps ? s.slice(0, s.length - steps) : []));
  const replaceProfileView = (next: TeacherHomeView) =>
    setProfileStack((s) => (s.length > 0 ? [...s.slice(0, s.length - 1), next] : [next]));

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
              : '2026-12-23 串联谐振实验分组名单已确认，请提前预习接线注意事项。',
        time: idx === 0 ? '2026-12-20 10:32' : idx === 1 ? '2026-12-19' : '2026-12-18',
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
      const merged = localChat(ov ? { ...c, preview: ov.preview, time: ov.time, messages: ov.messages } : c);
      if (readIds[c.id]) return { ...merged, unread: false };
      return merged;
    });
  }, [state, groupOverrides, readIds, localChat]);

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

  const pendingTaskReviewCount = useMemo(
    () =>
      (state.taskPackages || []).reduce(
        (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
        0
      ),
    [state.taskPackages]
  );

  const unreadConvCount = useMemo(
    () => teacherConversations.filter((c) => c.unread && !prefs[c.id]?.muted).length,
    [teacherConversations, prefs]
  );
  const unreadNoticeTotal = unreadConvCount + state.systemNotices.filter((n) => n.unread).length;

  const totalStudentsCount = state.students.length;
  const lessonRecapsCount = (state.lessonRecaps || []).length;

  const runCopilot = (text:string) => {
    setAgentSheetOpen(true);
    const scope=desktop&&'classId' in currentHomeView?currentHomeView.classId:undefined;
    return bell.send(text,scope||bell.active.scope);
  };
  const classLabel = state.classes.find((c) => c.id === selectedClassId)?.name ?? '全部班级';

  const navigate = (next: TeacherMobileTab) => {
    setAgentSheetOpen(false);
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

  const handleOpenTeacherConversation = (convId: string) => {
    setActiveConvId(convId);
    setReadIds((prev) => ({ ...prev, [convId]: true }));
  };

  const handleSendTeacherConvText = (rawText: string) => {
    const txt = rawText.trim();
    if (!txt || !activeTeacherConv) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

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
      onClick: () => openSpacePage({ level: 'courses' }),
    },
    {
      key: 'materials',
      label: '我的资料',
      onClick: () => openSpacePage({ level: 'materials' }),
    },
    {
      key: 'homework',
      label: '作业与批阅',
      onClick: () => openSpacePage({ level: 'global_review_list' }),
    },
    {
      key: 'notes',
      label: '课堂复盘',
      onClick: () => openSpacePage({ level: 'class_recaps' }),
    },
    {
      key: 'report',
      label: '班级数据',
      onClick: () => openSpacePage({ level: 'class_analytics', classId: firstClassId }),
    },
    {
      key: 'mistakes',
      label: '班级成员',
      onClick: () => openSpacePage({ level: 'class_members', classId: firstClassId }),
    },
  ];

  const isRenderingServiceSubpage = tab === 'profile' && serviceStack.length > 0;
  const isRenderingProfileSubpage =
    tab === 'profile' && currentProfileSubView !== null && !isRenderingServiceSubpage;

  const pageDepth =
    tab === 'home' ? homeStack.length - 1 : tab === 'profile' ? profileStack.length + serviceStack.length : 0;
  const pageId = tab === 'home' ? currentHomeView.level : tab + '/' + pageDepth;
  usePageMotion(phone, agentSheetOpen ? 'assistant' : pageId, agentSheetOpen ? pageDepth + 1 : pageDepth);
  const surface = agentSheetOpen
    ? 'mobile-chat-surface'
    : tab === 'home' || isRenderingProfileSubpage
      ? 'muse-mobile-surface'
      : 'bg-white';

  const { desktop } = usePreferences();
  const [published, setPublished] = useState('');
  useEffect(() => {
    if (!published) return;
    const timer = window.setTimeout(() => setPublished(''), 6500);
    return () => window.clearTimeout(timer);
  }, [published]);
  const tools=useTools(true);
  const [origin,setOrigin]=useState<'个人中心'|'小铃'>();
  const pageIndex = lastPage(homeStack, teacherPage);
  const panel = tab !== 'home' || pageIndex !== homeStack.length - 1 || agentSheetOpen;
  const desktopOpen = (next: TeacherHomeView) => {
    // A publication receipt belongs to the page that launched the quiz.
    setPublished('');
    if (next.level === 'class_recap_detail') {
      setHomeStack([{level:'home'},{level:'class_recaps',classId:next.classId},next]);
    } else if (next.level === 'class_review_detail') {
      setHomeStack([{ level: 'home' }, { level: 'global_review_list' }, next]);
    } else if (next.level === 'class_members' || next.level === 'class_materials') {
      setHomeStack([{ level: 'home' }, { level: 'class_hub', classId: next.classId }, next]);
    } else if (teacherPage(next)) {
      setHomeStack([{ level: 'home' }, next]);
    } else pushHomeView(next);
  };
  function openSpacePage(next: TeacherHomeView) {
    if (!desktop) return pushProfileView(next);
    setOrigin(tools.area==='个人中心'?'个人中心':undefined);
    tools.leave();
    navigate('home');
    desktopOpen(next);
  }
  const mail=useMemo(()=>desktop?mailRows(state,teacherConversations).map(c=>localChat(c)):[],[desktop,state,teacherConversations,localChat]);
  const fromBell=(v:TeacherHomeView)=>{setOrigin('小铃');tools.leave();setHomeStack([{level:'home'},v])};
  const desktopBack=()=>{
    if(pageIndex===1&&origin){tools.show(origin);setOrigin(undefined)}
    popHomeView();
  };
  const desk=tools.display(tools.area==='同问答疑'?<ResearchDesk state={state} back={tools.leave} answer={onAnswerQuestion} />:tools.area==='消息'?<DesktopInbox  state={state} rows={mail} prefs={prefs} setPrefs={setPrefs}
    hideHistory={hideHistory} back={tools.leave} dispatch={dispatchMail} notice={onMarkNoticeRead} />:
    tools.area==='小铃'?<BellDesk  state={state} bell={bell} back={tools.leave} dispatch={dispatchMail} recap={(recapId,classId,doubtId)=>fromBell({level:'class_recap_detail',classId,recapId,doubtId})}
    quiz={(classId,note)=>pushHomeView({level:'quiz_setup',classId,note,ids:[],origin:'lesson_post'})}/>:tools.area?
    <Account key={tools.area}  state={state} area={tools.area} show={tools.show} back={tools.leave} switchRole={onSwitchRole} items={teacherSpaceItems} count={pendingTaskReviewCount} primary={()=>openSpacePage({level:'class_performance',classId:firstClassId})} pending={()=>openSpacePage({level:'global_review_list'})}/>:null);
  const mobile = (
    <div
      ref={phone}
      className={`${shellCls} ${surface} teacher-mobile text-[#25222a] flex flex-col relative`}
    >
      {agentSheetOpen && (
        <>
          <MobileAssistantHeader framed={framed} onBack={() => setAgentSheetOpen(false)} />
          <AssistantChat
            audience="teacher"
            greeting={`${state.opsConfig.teacherName.slice(0, 1)}老师好，我是小铃`}
            subtitle={`《${state.opsConfig.courseTitle}》· ${classLabel}（共 ${totalStudentsCount} 人），今天想从哪里开始？`}
            messages={messages}
            busy={!!copilotLoading}
            draft={promptInput}
            onDraft={setPromptInput}
            onSend={runCopilot}
            prompts={['核对未交作业名单', '汇总最近课堂复盘高频卡点', '生成下节课 10 分钟复讲提纲']}
          />
        </>
      )}

      {/* ==================== TAB 1: 首页（独立 homeStack） ==================== */}
      <div style={{ display: !agentSheetOpen ? 'contents' : 'none' }}>
        {tab === 'home' && (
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
            onDesktopQuiz={setAuthoring}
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
        {isRenderingProfileSubpage && currentProfileSubView && (
          <TeacherHomeFlow
            state={state}
            framed={framed}
            unreadNotices={unreadNoticeTotal}
            view={currentProfileSubView}
            fromProfile
            onDesktopQuiz={setAuthoring}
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

        {/* ==================== TAB 4 通用服务二三级子页面栈 ==================== */}
        {!agentSheetOpen && isRenderingServiceSubpage && (
          <AfterBellSettingsViews
            role="teacher"
            framed={framed}
            userName={state.opsConfig.teacherName}
            userCode={`T-${state.opsConfig.inviteCode}`}
            stack={serviceStack}
            onPush={(next) => setServiceStack((s) => [...s, next])}
            onPop={() => setServiceStack((s) => s.slice(0, -1))}
            onSwitchRole={onSwitchRole}
          />
        )}
      </div>
      {!agentSheetOpen && tab !== 'home' && !isRenderingProfileSubpage && !isRenderingServiceSubpage && (
        <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar relative bg-white" key={tab}>
          {/* ================================================================= */}
          {/* TAB 2: 消息 — 与学生端一致的纯白极简 IM 会话列表                     */}
          {/* ================================================================= */}
          {tab === 'messages' && (
            <Inbox
              teacher={true}
              framed={framed}
              visible={visibleTeacherConversations}
              all={teacherConversations}
              open={handleOpenTeacherConversation}
              search={msgSearch}
              setSearch={setMsgSearch}
              searching={msgSearchOpen}
              setSearching={setMsgSearchOpen}
              filter={msgFilter}
              filterBy={(v) => setMsgFilter(v as typeof msgFilter)}
              create={() => setBroadcastOpen(true)}
              prefs={prefs}
            />
          )}

          {/* ================================================================= */}
          {/* TAB 4: 我的 — 严格与首页模块一一对应，内嵌独立导航栈，返回绝不串到首页  */}
          {/* ================================================================= */}
          {tab === 'profile' && (
            <MySpace
              teacher
              framed={framed}
              user={state.opsConfig.teacherName}
              code={'T-' + state.opsConfig.inviteCode}
              description={state.opsConfig.courseTitle + ' · 主讲教师'}
              counts={{
                pending: pendingTaskReviewCount,
                courses: state.classes.length,
                materials: state.resources.length,
                notes: lessonRecapsCount,
                students: totalStudentsCount,
              }}
              items={teacherSpaceItems}
              primary={() => openSpacePage({ level: 'class_performance', classId: firstClassId })}
              service={(v) => setServiceStack([v])}
            />
          )}
        </main>
      )}

      {!desktop && !isRenderingServiceSubpage && (
        <MobileDock
          role="教师"
          items={[
            {
              icon: 'home',
              label: '首页',
              active: !agentSheetOpen && tab === 'home',
              onClick: () => navigate('home'),
            },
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
      )}

      {/* ==================== TEACHER FLAGSHIP IM CHAT ROOM + L2 CHAT INFO ==================== */}
      {activeTeacherConv && (
        <AfterBellChatView
          role="teacher"
          framed={framed}
          thread={{
            id: activeTeacherConv.id,
            name: activeTeacherConv.name,
            roleLabel: activeTeacherConv.roleLabel,
            isGroup: activeTeacherConv.category === 'group',
            avatarKind: activeTeacherConv.avatarKind,
            avatarSrc: activeTeacherConv.avatarSrc,
            initialChar: activeTeacherConv.initialChar,
            messages: activeTeacherConv.messages,
          }}
          groupMemberNames={state.students
            .filter((s) => 'tgroup-' + s.classId === activeTeacherConv.id)
            .map((s) => s.name)}
          preferences={prefs[activeTeacherConv.id]}
          onPreferencesChange={(p) => setPrefs((old) => ({ ...old, [activeTeacherConv.id]: p }))}
          onClearHistory={() => hideHistory(activeTeacherConv)}
          onBack={() => setActiveConvId(null)}
          onSend={handleSendTeacherConvText}
        />
      )}

      {/* ==================== 发布班级群通知弹窗 ==================== */}
      {broadcastOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setBroadcastOpen(false)}>
          <form
            onSubmit={handleSendBroadcast}
            onClick={(e) => e.stopPropagation()}
            className="compose-sun muse-sheet-panel space-y-3.5"
          >
            <div className="compose-handle" />
            <div className="compose-header">
              <div>
                <b>发布班级通知</b>
                <small>发送至班级群与学生消息中心</small>
              </div>
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="compose-classes">
              {state.classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBroadcastClassId(c.id)}
                  aria-pressed={broadcastClassId === c.id}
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
              placeholder="写下通知内容…"
              className="w-full rounded-[14px] bg-[#f4f3f7] p-3.5 text-[14px] text-[#1d1b24] outline-none resize-none"
            />
            <button type="submit" className="muse-pill-dark w-full h-11 text-[14.5px] font-medium">
              发送通知
            </button>
          </form>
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

  return (
    <>
      {desktop && (
        <TeacherDesktop
          tools={desk}
          workspace={pageIndex ? {
            section: progressSection(homeStack[pageIndex]) || (homeStack[pageIndex].level === 'class_live' ? '实时课堂' : teacherWork(homeStack[pageIndex]) ? '作业批阅' : homeStack[pageIndex].level === 'materials' ? '我的资料' : '我的课程'),
            home: () => {setOrigin(undefined);setHomeStack([{ level: 'home' }])},
            pages: homeStack.map((view, index) => teacherPage(view) && (
              <section className="cu-page" key={index + ':' + view.level} hidden={index !== pageIndex || !!tools.area}>
                {
                  view.level === 'class_live' ? <LiveRoom
                    state={state} classId={view.classId} actions={liveActions} visible={!tools.area && index === pageIndex && !panel && !authoring}
                    back={desktopBack} open={pushHomeView} replace={replaceHomeView}
                    upload={onUploadResource}
                  /> : teacherProgress(view) ? <TeacherProgress nested={index>1} state={state} view={view} actions={liveActions}
                    back={desktopBack} open={pushHomeView} replace={replaceHomeView} ask={runCopilot} nudge={onTriggerNudge}/>
                  : teacherWork(view) ? <TeacherReviews
                  view={view} state={state} back={desktopBack} open={pushHomeView}
                  review={onReviewTaskSubmission} batch={onBatchConfirmAIReview} nudge={onTriggerNudge}
                /> : <TeacherCourses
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
                  liveActions={liveActions}
                  ask={runCopilot}
                  upload={onUploadResource}
                  grant={onGrantClassResource}
                  mount={onToggleMountAI}
                  nudge={onTriggerNudge}
                />}
              </section>
            )),
          } : undefined}
          state={state}
          panel={panel}
          liveActions={liveActions}
          pending={pendingTaskReviewCount}
          unread={mail.filter(c=>c.unread&&!prefs[c.id]?.muted).length+state.systemNotices.filter(n=>n.unread).length}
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
            setBroadcastOpen(false);
          }}
        />
      )}
      {(!desktop || panel) && mobile}
      {authoring && <TeacherQuiz
        state={state} request={authoring} publish={onPublishTaskPackage}
        from={panel ? '返回' : currentHomeView.level==='materials' ? '我的资料' : currentHomeView.level==='class_materials' ? '课程资料' : currentHomeView.level==='class_live' ? '实时课堂' : '返回'}
        close={(message) => { setAuthoring(null); setPublished(message || ''); }}
      />}
      {published && <div className="cu-toast qa-receipt" role="status">
        <span>{published}</span>
        {desktop && <button onClick={()=>{
          tools.leave();setOrigin(undefined);navigate('home');desktopOpen({level:'global_review_list'});
        }}>查看批阅</button>}
        <button onClick={()=>setPublished('')} aria-label="关闭回执"><X size={16}/></button>
      </div>}
    </>
  );
};
