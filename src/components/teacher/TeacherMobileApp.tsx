import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  Cpu,
  Download,
  FileCheck2,
  FileText,
  Film,
  Flame,
  FlaskConical,
  FolderOpen,
  Home,
  Lightbulb,
  MessageCircleQuestion,
  MessageSquare,
  MessagesSquare,
  Pin,
  Plus,
  Presentation,
  Search,
  Send,
  Sparkles,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { AppState, PlazaDiscussionTopic, PlazaPost, ResourceFile, StudentProfile, Submission } from '../../types';
import { generateTeacherCopilotReply } from '../../services/aiService';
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
  InlineThemeSwitcher,
  LatticeLoader,
  RecessedSearchInput,
  SpecularButton,
  StatusMark,
  StatusPill,
} from '../ui/Primitives';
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
  onTriggerNudge: (studentId: string) => void;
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
}

type TeacherMobileTab = 'agent' | 'classes' | 'plaza' | 'grading';
type MobileFolderKey = 'PPT' | 'PDF' | '实践案例' | '演示视频' | 'ai_mounted' | 'bookmarked';

const MOBILE_TOPIC_STYLE: Record<
  PlazaDiscussionTopic,
  {
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    bg: string;
    color: string;
  }
> = {
  教学痛点: { icon: Flame, bg: 'rgba(216, 108, 108, 0.14)', color: '#B84A4A' },
  教法共创: { icon: Lightbulb, bg: 'rgba(57, 142, 119, 0.14)', color: '#2F7D67' },
  命题与评价: { icon: FileCheck2, bg: 'rgba(217, 138, 60, 0.16)', color: '#A86424' },
  'AI 助教实践': { icon: Sparkles, bg: 'rgba(108, 92, 231, 0.14)', color: '#6C5CE7' },
};

const ALL_TOPICS: PlazaDiscussionTopic[] = ['教学痛点', '教法共创', '命题与评价', 'AI 助教实践'];

export const TeacherMobileApp: React.FC<TeacherMobileAppProps> = ({
  state,
  framed = false,
  onSwitchRole,
  onBackToLanding,
  onApproveDraft,
  onReviewSubmission,
  onBatchApproveNormal,
  onToggleMountAI,
  onTriggerNudge,
  onReplyThread,
  onMarkNoticeRead,
  onCreatePlazaPost,
  onToggleLikePlazaPost,
  onReplyPlazaPost,
}) => {
  const [tab, setTab] = useState<TeacherMobileTab>('agent');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [messagesOpen, setMessagesOpen] = useState(false);

  // Agent quick sheet
  const [agentSheetOpen, setAgentSheetOpen] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotReply, setCopilotReply] = useState<string>('');
  const [draftSheetOpen, setDraftSheetOpen] = useState(false);

  // Dedicated 2-level Course Resources Sheet (separated from Teacher Discussion Plaza!)
  const [resourcesSheetOpen, setResourcesSheetOpen] = useState(false);
  const [resourceSearch, setResourceSearch] = useState('');
  const [resourceFolder, setResourceFolder] = useState<MobileFolderKey | null>(null);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  // Teacher Discussion Plaza states
  const [plazaSearch, setPlazaSearch] = useState('');
  const [plazaTopic, setPlazaTopic] = useState<'all' | PlazaDiscussionTopic>('all');
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [composePostOpen, setComposePostOpen] = useState(false);
  const [newTopic, setNewTopic] = useState<PlazaDiscussionTopic>('教法共创');
  const [newChapter, setNewChapter] = useState(state.knowledgePoints[0]?.chapter || '第 6 章');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');

  // Search & detail states
  const [homeSearch, setHomeSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [detailStudent, setDetailStudent] = useState<StudentProfile | null>(null);
  const [gradeSearch, setGradeSearch] = useState('');
  const [detailSub, setDetailSub] = useState<Submission | null>(null);
  const [batchOk, setBatchOk] = useState(false);

  const mobileFolders: {
    key: MobileFolderKey;
    title: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    tone: SquircleTone;
    match: (r: ResourceFile) => boolean;
  }[] = [
    { key: 'PPT', title: '课程课件', icon: Presentation, tone: 'amber', match: (r) => r.fileType === 'PPT' },
    {
      key: 'PDF',
      title: '讲义真题',
      icon: FileText,
      tone: 'blue',
      match: (r) => r.fileType !== 'PPT' && r.fileType !== '实践案例' && r.fileType !== '演示视频',
    },
    { key: '实践案例', title: '实验案例', icon: FlaskConical, tone: 'mint', match: (r) => r.fileType === '实践案例' },
    { key: '演示视频', title: '演示视频', icon: Film, tone: 'lavender', match: (r) => r.fileType === '演示视频' },
    { key: 'ai_mounted', title: 'AI 知识库', icon: Cpu, tone: 'copper', match: (r) => r.mountedToAI },
    { key: 'bookmarked', title: '我的收藏', icon: Bookmark, tone: 'vermilion', match: (r) => !!r.bookmarked },
  ];

  const activeMobileFolder = mobileFolders.find((f) => f.key === resourceFolder) || null;
  const chapterOptions = useMemo(() => {
    const uniq = Array.from(new Set(state.knowledgePoints.map((k) => k.chapter)));
    return uniq.length ? uniq : ['第 1 章', '第 4 章', '第 6 章', '第 8 章', '第 9 章'];
  }, [state.knowledgePoints]);

  const scopedStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return state.students.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;
      if (q && !`${s.name} ${s.studentNo} ${s.major} ${s.aiDiagnosis}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.students, selectedClassId, studentSearch]);

  const scopedSubs = useMemo(() => {
    const q = gradeSearch.trim().toLowerCase();
    return state.submissions.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;
      if (q && !`${s.studentName} ${s.aiSummary} ${s.content}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.submissions, selectedClassId, gradeSearch]);

  const filteredResources = useMemo(() => {
    const q = resourceSearch.trim().toLowerCase();
    return state.resources.filter((r) => {
      if (activeMobileFolder && !q && !activeMobileFolder.match(r)) return false;
      if (q && !`${r.name} ${r.summary} ${r.chapter} ${r.uploaderName} ${r.fileType}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.resources, activeMobileFolder, resourceSearch]);

  const filteredPosts = useMemo(() => {
    const q = plazaSearch.trim().toLowerCase();
    return state.plazaPosts.filter((p) => {
      if (plazaTopic !== 'all' && p.topic !== plazaTopic) return false;
      if (q) {
        const hay = `${p.title} ${p.content} ${p.authorName} ${p.authorRole} ${p.topic || ''} ${p.chapter || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.plazaPosts, plazaTopic, plazaSearch]);

  const detailPost: PlazaPost | null = useMemo(
    () => state.plazaPosts.find((p) => p.id === detailPostId) || null,
    [state.plazaPosts, detailPostId]
  );

  const homeSearchHits = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    if (!q) return null;
    return {
      students: state.students.filter((s) => `${s.name} ${s.major} ${s.aiDiagnosis}`.toLowerCase().includes(q)).slice(0, 2),
      resources: state.resources.filter((r) => `${r.name} ${r.chapter} ${r.fileType}`.toLowerCase().includes(q)).slice(0, 2),
      posts: state.plazaPosts.filter((p) => `${p.title} ${p.authorName} ${p.topic || ''}`.toLowerCase().includes(q)).slice(0, 2),
      submissions: state.submissions.filter((s) => `${s.studentName} ${s.aiSummary}`.toLowerCase().includes(q)).slice(0, 2),
    };
  }, [homeSearch, state.students, state.resources, state.plazaPosts, state.submissions]);

  const pendingCount = state.submissions.filter((s) => s.status === 'pending_review').length;
  const pendingDraftCount = state.dailyRun.toolDrafts.filter((d) => d.status === 'pending').length;
  const unreadCount = state.teacherInbox.filter((t) => t.unreplied).length + state.systemNotices.filter((n) => n.unread).length;
  const avgMastery = useMemo(() => {
    if (!state.students.length) return 0;
    return Math.round(state.students.reduce((acc, s) => acc + s.predictedGrade, 0) / state.students.length);
  }, [state.students]);

  const runCopilot = async (customText?: string) => {
    const q = (customText ?? promptInput).trim();
    if (!q || copilotLoading) return;
    setAgentSheetOpen(true);
    setPromptInput('');
    setCopilotLoading(true);
    const res = await generateTeacherCopilotReply(q, state);
    setCopilotReply(res.reply);
    setCopilotLoading(false);
  };

  const openResourcesSheet = (initialQuery = '') => {
    setResourceFolder(null);
    setResourceSearch(initialQuery);
    setResourcesSheetOpen(true);
  };

  const approvedDraftCount = state.dailyRun.toolDrafts.filter((d) => d.status === 'approved').length;

  /* Exact Image 2 Horizontal Swipeable "教学延展" Cards */
  const teacherExtensions = [
    {
      tag: '班级学情',
      tagBg: 'rgba(108, 92, 231, 0.12)',
      tagColor: '#6C5CE7',
      title: `掌握率 ${avgMastery}%`,
      sub: `${state.classes.length} 个平行班 · ${state.students.length} 人`,
      onClick: () => setTab('classes'),
    },
    {
      tag: '作业初审',
      tagBg: 'rgba(226, 152, 88, 0.18)',
      tagColor: '#B87234',
      title: `待审 ${pendingCount} 份作业`,
      sub: 'AI 异常置顶 · 批量放行',
      onClick: () => setTab('grading'),
    },
    {
      tag: '课程资料',
      tagBg: 'rgba(57, 142, 119, 0.14)',
      tagColor: '#398E77',
      title: `${state.resources.length} 份课程资料`,
      sub: '图标目录 · 下载与 AI 挂载',
      onClick: () => openResourcesSheet(),
    },
    {
      tag: '教研讨论',
      tagBg: 'rgba(86, 120, 220, 0.15)',
      tagColor: '#5678DC',
      title: `${state.plazaPosts.length} 个同行议题`,
      sub: '教法共创 · 命题研讨',
      onClick: () => setTab('plaza'),
    },
  ];

  /* 8 Core Product Entrances on Teacher Mobile Home (4x2 Tactile Icon Matrix!) */
  const teacherCoreMatrix: {
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    tone: SquircleTone;
    badge?: string;
    onClick: () => void;
  }[] = [
    { label: 'AI 助教', icon: Image3SparkleIcon, tone: 'lavender', onClick: () => runCopilot('汇总 3 个平行班今日错题与待跟进名单') },
    { label: '作业初审', icon: CheckSquare, tone: 'mint', badge: pendingCount > 0 ? String(pendingCount) : undefined, onClick: () => setTab('grading') },
    { label: '班级学情', icon: Users, tone: 'blue', onClick: () => setTab('classes') },
    { label: '资料目录', icon: FolderOpen, tone: 'amber', onClick: () => openResourcesSheet() },
    { label: '教研讨论', icon: MessagesSquare, tone: 'indigo', badge: String(state.plazaPosts.length), onClick: () => setTab('plaza') },
    { label: '智能出题', icon: Sparkles, tone: 'copper', onClick: () => runCopilot('基于第六章一阶暂态课件出2道微测') },
    { label: '同问群发', icon: MessageCircleQuestion, tone: 'blue', onClick: () => runCopilot('汇总同问高频困惑并起草统一答复') },
    { label: '待拍板', icon: ClipboardCheck, tone: 'vermilion', badge: pendingDraftCount > 0 ? String(pendingDraftCount) : undefined, onClick: () => setDraftSheetOpen(true) },
  ];

  const handleSubmitNewPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onCreatePlazaPost({
      topic: newTopic,
      chapter: newChapter,
      title: newTitle.trim(),
      content: newContent.trim(),
    });
    setNewTitle('');
    setNewContent('');
    setComposePostOpen(false);
    setPlazaTopic('all');
    setTab('plaza');
  };

  const handleSubmitMobileReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailPost || !replyText.trim()) return;
    onReplyPlazaPost(detailPost.id, replyText.trim());
    setReplyText('');
  };

  const shellCls = framed
    ? 'w-[388px] h-[min(776px,calc(100dvh-110px))] rounded-[46px] phone-frame overflow-hidden'
    : 'w-full max-w-[430px] min-h-dvh bg-white/55 backdrop-blur-2xl';

  return (
    <div className={`${shellCls} text-[var(--text-primary)] flex flex-col relative`}>
      {/* Main Content */}
      <main className="flex-1 overflow-y-auto no-scrollbar view-enter" key={tab}>
        {/* ==================== TAB 1: 首页 (完整产品主入口: 全局搜索 + 渐变Hero + 4x2核心功能矩阵 + 延展与待拍板!) ==================== */}
        {tab === 'agent' && (
          <div className="min-h-full px-4.5 pt-3.5 pb-6 space-y-4 flex flex-col">
            {framed && (
              <div className="flex items-center justify-between px-1.5 text-[12px] font-semibold text-[var(--brand-ink)]/85">
                <span className="font-mono-num">9:41</span>
                <div className="w-[82px] h-[20px] rounded-full bg-white/75 border border-white shadow-inner" />
                <span className="text-[11px] font-mono-num opacity-70">5G</span>
              </div>
            )}

            {/* Top Bar */}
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
                    切学生端
                  </button>
                )}
                {!framed && <InlineThemeSwitcher compact />}
                <span className="h-8 px-3 rounded-full bg-white/85 border border-white text-[11.5px] font-semibold text-[var(--accent)] shadow-[0_6px_16px_-8px_rgba(108,92,231,0.28)] inline-flex items-center whitespace-nowrap">
                  教师端 · {avgMastery}%
                </span>
                <button
                  type="button"
                  onClick={() => setMessagesOpen(true)}
                  aria-label="消息通知"
                  className="relative w-8.5 h-8.5 rounded-full bg-white/85 border border-white shadow-xs flex items-center justify-center text-[var(--brand-ink)] cursor-pointer shrink-0"
                >
                  <Bell size={15} strokeWidth={1.7} />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--danger)] ring-2 ring-white" />
                  )}
                </button>
              </div>
            </div>

            {/* Prominent Frosted Global Search Entry on Mobile Home */}
            <div className="relative">
              <div className="surface-recessed h-10 px-3.5 rounded-full flex items-center gap-2 bg-white/75">
                <Search size={14} className="text-[var(--accent)] shrink-0" />
                <input
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && homeSearch.trim()) {
                      runCopilot(homeSearch.trim());
                      setHomeSearch('');
                    }
                  }}
                  placeholder="搜学生、资料、教研讨论，或问 AI…"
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
                  {homeSearchHits.students.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setDetailStudent(st);
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)]">学生 · {st.name}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{st.major}</span>
                    </button>
                  ))}
                  {homeSearchHits.resources.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        openResourcesSheet(res.name);
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)] truncate">资料 · {res.name}</span>
                      <span className="text-[11px] text-[var(--accent)] shrink-0 ml-2">{res.fileType}</span>
                    </button>
                  ))}
                  {homeSearchHits.posts.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        setTab('plaza');
                        setDetailPostId(post.id);
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)] truncate">讨论 · {post.title}</span>
                      <span className="text-[11px] text-[var(--accent)] shrink-0 ml-2">{post.topic}</span>
                    </button>
                  ))}
                  {homeSearchHits.submissions.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setDetailSub(sub);
                        setHomeSearch('');
                      }}
                      className="w-full px-3 py-2 rounded-[12px] bg-white/75 hover:bg-white flex items-center justify-between text-left text-[12.5px] cursor-pointer"
                    >
                      <span className="font-semibold text-[var(--brand-ink)]">作业 · {sub.studentName}</span>
                      <span className="font-mono-num text-[11px] text-[var(--accent)]">{sub.aiScore}分</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      runCopilot(homeSearch.trim());
                      setHomeSearch('');
                    }}
                    className="w-full px-3 py-2 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] text-[12px] font-semibold flex items-center justify-between cursor-pointer"
                  >
                    <span className="truncate">问铃后 AI：「{homeSearch.trim()}」</span>
                    <ChevronRight size={13} className="shrink-0" />
                  </button>
                </div>
              )}
            </div>

            {/* Compact Rich Full-Bleed Hero Card */}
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
                  07:00 巡检完成 · 掌握率 {avgMastery}% · 待审 {pendingCount} 份
                </div>
                <h1 className="text-[18.5px] font-bold tracking-[-0.01em] leading-snug">
                  铃声之后，教研仍在继续
                </h1>
              </div>

              <div className="relative z-10 flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => runCopilot('汇总 3 个平行班今日错题与待跟进名单')}
                  className="h-8.5 px-4.5 rounded-full bg-white text-[var(--brand-ink)] text-[12.5px] font-semibold shadow-md hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  问铃后
                </button>
                <button
                  type="button"
                  onClick={() => setTab('grading')}
                  className="h-8.5 px-4.5 rounded-full bg-white/24 hover:bg-white/34 backdrop-blur-md border border-white/40 text-white text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  作业初审
                </button>
              </div>
            </section>

            {/* 4x2 Core Product Feature Icon Matrix */}
            <section className="surface-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">核心教研功能</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">8 项直达</span>
              </div>

              <div className="grid grid-cols-4 gap-y-3.5 gap-x-1.5">
                {teacherCoreMatrix.map((item) => (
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

            {/* Horizontal Swipeable "教学延展" Cards */}
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">教学延展</h2>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">左右轻滑</span>
              </div>

              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x">
                {teacherExtensions.map((card) => (
                  <button
                    key={card.tag}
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

            {/* Interactive "今日待拍板" Card */}
            <section className="surface-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h2 className="text-[14.5px] font-bold text-[var(--brand-ink)]">今日待拍板</h2>
                </div>
                <span className="font-mono-num text-[12px] font-semibold text-[var(--accent)]">
                  {approvedDraftCount}/{state.dailyRun.toolDrafts.length}
                </span>
              </div>

              <div className="space-y-2">
                {state.dailyRun.toolDrafts.slice(0, 3).map((draft) => {
                  const done = draft.status === 'approved';
                  return (
                    <button
                      key={draft.id}
                      type="button"
                      onClick={() => onApproveDraft(draft.id)}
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
                        {draft.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ==================== TAB 2: 班级与学情 ==================== */}
        {tab === 'classes' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-3.5">
              <h1 className="text-[20px] font-bold">班级与学情</h1>
              <p className="text-[12px] text-[var(--text-secondary)]">按平行班筛选学生与错题证据链</p>
            </header>

            <div className="p-4 space-y-3.5">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedClassId('all')}
                  className={`h-7 px-3 rounded-full text-[12px] shrink-0 cursor-pointer ${
                    selectedClassId === 'all'
                      ? 'bg-[var(--accent)] text-white font-medium'
                      : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  全部班级
                </button>
                {state.classes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedClassId(c.id)}
                    className={`h-7 px-3 rounded-full text-[12px] shrink-0 cursor-pointer ${
                      selectedClassId === c.id
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-white border border-[var(--border)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.name.replace(' 班', '')}
                  </button>
                ))}
              </div>

              <RecessedSearchInput value={studentSearch} onChange={setStudentSearch} placeholder="搜学生姓名、学号…" className="w-full" />

              <div className="space-y-2.5">
                {scopedStudents.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setDetailStudent(st)}
                    className="w-full surface-card p-3.5 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold">{st.name}</span>
                        <span className="text-[11.5px] text-[var(--text-muted)]">{st.major}</span>
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                        错点 {st.wrongKpIds.length} 处 · 过程 {st.predictedGrade} 分
                      </div>
                    </div>
                    <StatusPill
                      label={st.riskLevel === 'high_risk' ? '重点关注' : st.riskLevel === 'watch' ? '有思路' : '稳健'}
                      tone={st.riskLevel === 'high_risk' ? 'danger' : st.riskLevel === 'watch' ? 'warn' : 'positive'}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: 教研广场 (教师同行讨论社区 — 彻底区分于课程资料库!) ==================== */}
        {tab === 'plaza' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="melodify-bar" />
                  <h1 className="text-[20px] font-bold text-[var(--brand-ink)]">教研广场</h1>
                </div>
                <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">跨校教师同行讨论 · 教法共创</p>
              </div>
              <button
                type="button"
                onClick={() => setComposePostOpen(true)}
                className="h-8.5 px-3 rounded-full specular-btn-primary text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={13} />
                <span>发帖</span>
              </button>
            </header>

            <div className="p-4 space-y-3.5">
              <div className="flex items-center gap-2">
                <RecessedSearchInput
                  value={plazaSearch}
                  onChange={setPlazaSearch}
                  placeholder="搜议题、章节、发言老师…"
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={() => openResourcesSheet()}
                  className="h-9.5 px-3 rounded-full bg-white/80 border border-white text-[11.5px] font-medium text-[var(--brand-ink)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderOpen size={13} className="text-[var(--accent)]" />
                  <span>资料库</span>
                </button>
              </div>

              {/* Topic Filter Pills */}
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setPlazaTopic('all')}
                  className={`h-7.5 px-3 rounded-full text-[11.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    plazaTopic === 'all'
                      ? 'bg-[var(--accent)] text-white font-semibold'
                      : 'bg-white/75 border border-white text-[var(--text-secondary)]'
                  }`}
                >
                  全部 ({state.plazaPosts.length})
                </button>
                {ALL_TOPICS.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setPlazaTopic(tp)}
                    className={`h-7.5 px-3 rounded-full text-[11.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      plazaTopic === tp
                        ? 'bg-[var(--accent)] text-white font-semibold'
                        : 'bg-white/75 border border-white text-[var(--text-secondary)]'
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>

              {/* Discussion Cards */}
              {filteredPosts.length === 0 ? (
                <EmptyState title="暂无匹配讨论" description="切换话题或发起一条新讨论。" />
              ) : (
                <div className="space-y-3 view-enter">
                  {filteredPosts.map((post) => {
                    const topicKey: PlazaDiscussionTopic = post.topic || '教法共创';
                    const style = MOBILE_TOPIC_STYLE[topicKey];
                    const TopicIcon = style.icon;
                    return (
                      <article
                        key={post.id}
                        onClick={() => setDetailPostId(post.id)}
                        className="surface-card surface-card-interactive p-4 space-y-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className="inline-flex items-center gap-1 h-5.5 px-2 rounded-full text-[10.5px] font-semibold"
                              style={{ backgroundColor: style.bg, color: style.color }}
                            >
                              <TopicIcon size={10.5} />
                              <span>{topicKey}</span>
                            </span>
                            {post.chapter && (
                              <span className="h-5.5 px-2 rounded-full bg-white/80 text-[10.5px] text-[var(--text-secondary)] inline-flex items-center">
                                {post.chapter}
                              </span>
                            )}
                          </div>
                          {post.pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                              <Pin size={10} />
                              <span>精选</span>
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <h2 className="text-[14px] font-bold text-[var(--brand-ink)] leading-snug line-clamp-2">
                            {post.title}
                          </h2>
                          <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                            {post.content}
                          </p>
                        </div>

                        {post.aiConsensus && (
                          <div className="px-2.5 py-1.5 rounded-[11px] bg-[var(--accent-soft)]/70 flex items-center gap-1.5 text-[11px] text-[var(--brand-ink)]/85">
                            <Sparkles size={11.5} className="text-[var(--accent)] shrink-0" />
                            <span className="truncate">{post.aiConsensus}</span>
                          </div>
                        )}

                        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            <span className="font-semibold text-[var(--brand-ink)]">{post.authorName}</span>
                            <span> · {post.createdAt}</span>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setDetailPostId(post.id)}
                              className="h-6.5 px-2 rounded-full bg-white/80 text-[11px] font-mono-num text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare size={11} />
                              <span>{post.replies?.length || 0}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleLikePlazaPost(post.id)}
                              className={`h-6.5 px-2 rounded-full text-[11px] font-mono-num inline-flex items-center gap-1 cursor-pointer ${
                                post.likedByMe
                                  ? 'bg-[var(--accent)] text-white font-semibold'
                                  : 'bg-white/80 text-[var(--text-secondary)]'
                              }`}
                            >
                              <ThumbsUp size={11} />
                              <span>{post.likes}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: 作业初审 ==================== */}
        {tab === 'grading' && (
          <div className="flex flex-col min-h-full">
            <header className="header-wash px-5 pt-5 pb-3.5">
              <h1 className="text-[20px] font-bold">作业初审</h1>
              <p className="text-[12px] text-[var(--text-secondary)]">AI 异常复核优先 · 常规作业批量放行</p>
            </header>

            <div className="p-4 space-y-3.5">
              <div className="flex items-center gap-2">
                <RecessedSearchInput value={gradeSearch} onChange={setGradeSearch} placeholder="搜学生作业…" className="flex-1" />
                <SpecularButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onBatchApproveNormal(selectedClassId);
                    setBatchOk(true);
                    window.setTimeout(() => setBatchOk(false), 1500);
                  }}
                >
                  {batchOk ? <StatusMark size={14} /> : <CheckCheck size={14} />}
                  <span>放行</span>
                </SpecularButton>
              </div>
              {scopedSubs.length === 0 ? (
                <EmptyState title="暂无匹配作业" description="换个关键词试试。" />
              ) : (
                <div className="space-y-2.5">
                  {scopedSubs.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setDetailSub(sub)}
                      className="w-full surface-card p-3.5 text-left space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[14px] font-semibold">{sub.studentName}</span>
                        <span className="font-mono-num text-[14px] font-bold text-[var(--accent)]">{sub.aiScore} 分</span>
                      </div>
                      <p className="text-[12px] text-[var(--text-secondary)] truncate">{sub.aiSummary}</p>
                      <div className="flex items-center justify-between pt-1">
                        <StatusPill
                          label={sub.aiFlag !== 'normal' ? '重点关注' : sub.status === 'approved' ? '已解决' : '待复核'}
                          tone={sub.aiFlag !== 'normal' ? 'danger' : sub.status === 'approved' ? 'positive' : 'accent'}
                        />
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{sub.submittedAt}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Frosted Bottom Dock + Center Elevated Soft-Neumorphic AI Sparkle Orb */}
      <nav className="shrink-0 h-[66px] bg-white/76 backdrop-blur-2xl border-t border-white/85 grid grid-cols-5 items-center pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_28px_-14px_rgba(68,60,142,0.16)] relative">
        {[
          { key: 'agent' as const, label: '首页', icon: Home },
          { key: 'classes' as const, label: '班级', icon: Users },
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

        {/* Center Raised Floating Soft-Neumorphic AI Star Orb */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              setAgentSheetOpen(true);
              if (!copilotReply) runCopilot('汇总 3 个平行班今日错题与待跟进名单');
            }}
            aria-label="唤起铃后 AI 教研助教"
            className="floating-ai-orb -mt-7 w-[54px] h-[54px] rounded-full flex items-center justify-center cursor-pointer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <defs>
                <linearGradient id="orb-star-tea" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6C5CE7" />
                  <stop offset="52%" stopColor="#5EC4B6" />
                  <stop offset="100%" stopColor="#FFB86C" />
                </linearGradient>
              </defs>
              <path
                d="M12 2.5C12.9 7.8 16.2 11.1 21.5 12C16.2 12.9 12.9 16.2 12 21.5C11.1 16.2 7.8 12.9 2.5 12C7.8 11.1 11.1 7.8 12 2.5Z"
                fill="url(#orb-star-tea)"
              />
            </svg>
          </button>
        </div>

        {[
          { key: 'plaza' as const, label: '广场', icon: MessagesSquare },
          { key: 'grading' as const, label: '初审', icon: ClipboardCheck },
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

      {/* ==================== DEDICATED COURSE RESOURCES SHEET (2-LEVEL ICON FOLDERS) ==================== */}
      {resourcesSheetOpen && (
        <div className="absolute inset-0 z-40 bg-white/92 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeMobileFolder || resourceSearch.trim()) {
                  setResourceFolder(null);
                  setResourceSearch('');
                } else {
                  setResourcesSheetOpen(false);
                }
              }}
              className="inline-flex items-center gap-1 text-[13px] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>{activeMobileFolder || resourceSearch.trim() ? '目录' : '返回'}</span>
            </button>
            <span className="text-[14.5px] font-bold">
              {activeMobileFolder && !resourceSearch.trim() ? activeMobileFolder.title : '课程资料库'}
            </span>
            <span className="font-mono-num text-[11.5px] text-[var(--text-muted)] w-10 text-right">
              {activeMobileFolder || resourceSearch.trim() ? filteredResources.length : state.resources.length} 份
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            <RecessedSearchInput
              value={resourceSearch}
              onChange={setResourceSearch}
              placeholder="跨目录搜课件、讲义、案例、视频…"
              className="w-full"
            />

            {!activeMobileFolder && !resourceSearch.trim() ? (
              <div className="grid grid-cols-2 gap-3.5 view-enter">
                {mobileFolders.map((folder) => {
                  const count = state.resources.filter(folder.match).length;
                  return (
                    <button
                      key={folder.key}
                      type="button"
                      onClick={() => setResourceFolder(folder.key)}
                      className="surface-card surface-card-interactive p-5 flex flex-col items-center text-center gap-3 cursor-pointer"
                    >
                      <SquircleIcon icon={folder.icon} tone={folder.tone} size="lg" />
                      <div>
                        <div className="text-[14px] font-bold text-[var(--brand-ink)]">{folder.title}</div>
                        <div className="text-[11.5px] font-mono-num text-[var(--text-muted)] mt-0.5">{count} 份</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : filteredResources.length === 0 ? (
              <EmptyState title="暂无匹配资料" description="换个关键词或返回目录查看。" />
            ) : (
              <div className="space-y-2.5 view-enter">
                {filteredResources.map((res) => {
                  const sq = getResourceSquircleProps(res.fileType);
                  return (
                    <div key={res.id} className="surface-card p-3.5 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <SquircleIcon icon={sq.icon} tone={sq.tone} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[var(--brand-ink)] truncate">{res.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)] font-mono-num whitespace-nowrap mt-0.5">
                            {res.chapter} · {res.sizeLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setDownloadedId(res.id);
                            window.setTimeout(() => setDownloadedId(null), 1400);
                          }}
                          className="h-7.5 px-2.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          {downloadedId === res.id ? <StatusMark size={11} /> : <Download size={11} />}
                          <span>{downloadedId === res.id ? '已下' : '下载'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMountAI(res.id, !res.mountedToAI)}
                          title="挂载 AI"
                          className={`w-7.5 h-7.5 rounded-full flex items-center justify-center cursor-pointer ${
                            res.mountedToAI ? 'bg-[var(--positive-soft)] text-[var(--positive)]' : 'bg-[var(--l4-recessed)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Cpu size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== DISCUSSION DETAIL & REPLY SHEET ==================== */}
      {detailPost && (
        <div className="absolute inset-0 z-40 bg-white/92 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setDetailPostId(null)}
              className="inline-flex items-center gap-1 text-[13px] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">教研讨论</span>
            <button
              type="button"
              onClick={() => onToggleLikePlazaPost(detailPost.id)}
              className={`h-7 px-2.5 rounded-full text-[11.5px] font-mono-num inline-flex items-center gap-1 cursor-pointer ${
                detailPost.likedByMe
                  ? 'bg-[var(--accent)] text-white font-semibold'
                  : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
              }`}
            >
              <ThumbsUp size={11} />
              <span>{detailPost.likes}</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {detailPost.topic && <StatusPill label={detailPost.topic} tone="accent" />}
                {detailPost.chapter && <StatusPill label={detailPost.chapter} tone="neutral" />}
              </div>
              <h2 className="text-[16.5px] font-bold text-[var(--brand-ink)] leading-snug">{detailPost.title}</h2>
              <div className="text-[11.5px] text-[var(--text-muted)]">
                {detailPost.authorName} · {detailPost.authorRole} · {detailPost.createdAt}
              </div>
              <p className="text-[13px] text-[var(--text-primary)] leading-[1.7] pt-1 whitespace-pre-line">
                {detailPost.content}
              </p>
            </div>

            {detailPost.aiConsensus && (
              <div className="p-3.5 rounded-[16px] bg-[var(--accent-soft)]/75 border border-white space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--accent)]">
                    <Sparkles size={12.5} />
                    <span>AI 提炼教研共识</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const prompt = `结合教研讨论《${detailPost.title}》（共识：${detailPost.aiConsensus}），生成 10 分钟微课设计与 2 道随堂微测。`;
                      setDetailPostId(null);
                      runCopilot(prompt);
                    }}
                    className="text-[11px] font-semibold text-[var(--accent)] underline cursor-pointer"
                  >
                    生成教案
                  </button>
                </div>
                <p className="text-[12.5px] text-[var(--brand-ink)] leading-relaxed">{detailPost.aiConsensus}</p>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="text-[13px] font-bold text-[var(--brand-ink)]">
                同行回复（{detailPost.replies?.length || 0}）
              </div>
              {!detailPost.replies || detailPost.replies.length === 0 ? (
                <div className="surface-card p-4 text-center text-[12px] text-[var(--text-muted)]">
                  暂无同行回复，欢迎抢先分享你的课堂实践。
                </div>
              ) : (
                detailPost.replies.map((rep) => (
                  <div key={rep.id} className="surface-card p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold text-[var(--brand-ink)]">{rep.authorName}</span>
                      <span className="font-mono-num text-[10.5px] text-[var(--text-muted)]">{rep.time}</span>
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{rep.authorRole}</div>
                    <p className="text-[12.5px] text-[var(--text-primary)] leading-relaxed pt-0.5">{rep.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleSubmitMobileReply}
            className="p-3 bg-white border-t border-[var(--border)] flex items-center gap-2 shrink-0"
          >
            <input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="写下你的教研见解…"
              className="flex-1 h-9.5 px-3.5 rounded-full surface-recessed text-[12.5px] outline-none"
            />
            <button
              type="submit"
              disabled={!replyText.trim()}
              className="h-9.5 px-3.5 rounded-full specular-btn-primary text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send size={12} />
              <span>回复</span>
            </button>
          </form>
        </div>
      )}

      {/* ==================== COMPOSE NEW DISCUSSION SHEET ==================== */}
      {composePostOpen && (
        <div className="absolute inset-0 z-40 bg-white/92 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setComposePostOpen(false)}
              className="inline-flex items-center gap-1 text-[13px] cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>取消</span>
            </button>
            <span className="text-[14.5px] font-bold">发起教研讨论</span>
            <span className="w-10" />
          </div>
          <form onSubmit={handleSubmitNewPost} className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {ALL_TOPICS.map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setNewTopic(tp)}
                  className={`h-9 rounded-[11px] border text-[12px] font-medium cursor-pointer ${
                    newTopic === tp
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-semibold'
                      : 'bg-white border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5 flex-wrap">
              {chapterOptions.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setNewChapter(ch)}
                  className={`h-7 px-2.5 rounded-full text-[11px] cursor-pointer ${
                    newChapter === ch
                      ? 'bg-[var(--accent)] text-white font-medium'
                      : 'bg-[var(--l4-recessed)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>

            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="议题标题，如：复阻抗物理直觉怎么讲更透彻？"
              className="w-full h-10 px-3.5 rounded-[12px] surface-recessed text-[13px] outline-none"
            />
            <textarea
              required
              rows={5}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="分享课堂痛点、演示技巧或命题构思，邀请跨校同行一起研讨…"
              className="w-full p-3.5 rounded-[12px] surface-recessed text-[13px] leading-relaxed outline-none resize-none"
            />
            <SpecularButton type="submit" variant="primary" size="md" className="w-full">
              发布到教研广场
            </SpecularButton>
          </form>
        </div>
      )}

      {/* 07:00 Pending Drafts Sheet */}
      {draftSheetOpen && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between">
            <button type="button" onClick={() => setDraftSheetOpen(false)} className="inline-flex items-center gap-1 text-[13px] cursor-pointer">
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">07:00 待拍板建议</span>
            <span className="w-10" />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {state.dailyRun.toolDrafts.map((d) => (
              <div key={d.id} className="surface-card p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold">{d.title}</div>
                  <div className="text-[12px] text-[var(--text-secondary)] mt-0.5">{d.summary}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1">{d.evidence}</div>
                </div>
                {d.status === 'approved' ? (
                  <span className="text-[12px] text-[var(--positive)] inline-flex items-center gap-0.5 shrink-0">
                    <StatusMark size={13} />
                    <span>已采</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onApproveDraft(d.id)}
                    className="h-8 px-3 rounded-full specular-btn-primary text-[12px] font-medium shrink-0 cursor-pointer"
                  >
                    采用
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Agent Sheet */}
      {agentSheetOpen && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between">
            <button type="button" onClick={() => setAgentSheetOpen(false)} className="inline-flex items-center gap-1 text-[13px] cursor-pointer">
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">AI 教研助教</span>
            <span className="w-10" />
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {copilotLoading ? (
              <LatticeLoader label="正在结合多班学情生成…" />
            ) : (
              <div className="surface-card p-4 text-[13px] leading-relaxed whitespace-pre-line">{copilotReply}</div>
            )}
          </div>
        </div>
      )}

      {/* Student Evidence Detail Sheet */}
      {detailStudent && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between">
            <button type="button" onClick={() => setDetailStudent(null)} className="inline-flex items-center gap-1 text-[13px] cursor-pointer">
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">{detailStudent.name} · 证据链</span>
            <span className="w-10" />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            <div className="bento-blue p-4 space-y-2">
              <div className="text-[13px]">{detailStudent.aiDiagnosis}</div>
              <SpecularButton variant="primary" size="sm" onClick={() => onTriggerNudge(detailStudent.id)}>
                发送帮扶提醒
              </SpecularButton>
            </div>
            {detailStudent.evidenceLogs.map((ev) => (
              <div key={ev.id} className="surface-card p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <StatusPill label={ev.sourceType} tone={ev.sourceType === '预警' ? 'danger' : 'accent'} />
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{ev.date}</span>
                </div>
                <div className="text-[13.5px] font-semibold">{ev.title}</div>
                <p className="text-[12px] text-[var(--text-secondary)]">{ev.excerpt}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grading Detail Sheet */}
      {detailSub && (
        <div className="absolute inset-0 z-40 bg-white/90 backdrop-blur-2xl flex flex-col view-enter">
          <div className="h-[52px] px-4 bg-white border-b border-[var(--border)] flex items-center justify-between">
            <button type="button" onClick={() => setDetailSub(null)} className="inline-flex items-center gap-1 text-[13px] cursor-pointer">
              <ArrowLeft size={16} />
              <span>返回</span>
            </button>
            <span className="text-[14.5px] font-bold">{detailSub.studentName} · {detailSub.aiScore}分</span>
            <span className="w-10" />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="surface-card p-4 divide-y divide-[var(--border)]">
              {detailSub.dimensions.map((d) => (
                <DimensionBar key={d.label} title={d.label} valueLabel={`${d.score}/${d.maxScore}`} percent={Math.round((d.score / d.maxScore) * 100)} note={d.note} />
              ))}
            </div>
            <div className="surface-card p-4 text-[13px] leading-relaxed">{detailSub.content}</div>
            <div className="flex gap-2">
              <SpecularButton
                variant="danger"
                size="sm"
                className="flex-1"
                onClick={() => {
                  onReviewSubmission(detailSub.id, 'needs_revision', '请补齐实测数据后重交。');
                  setDetailSub(null);
                }}
              >
                退回修订
              </SpecularButton>
              <SpecularButton
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={() => {
                  onReviewSubmission(detailSub.id, 'approved', detailSub.aiSummary);
                  setDetailSub(null);
                }}
              >
                <Check size={14} />
                <span>确认通过</span>
              </SpecularButton>
            </div>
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
