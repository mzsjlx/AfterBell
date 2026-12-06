import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Globe, Monitor, Smartphone, X } from 'lucide-react';
import { INITIAL_STATE } from './data/initialData';
import { changeGrant, inMyLibrary, LOCAL_TEACHER, migrateMaterials, sharedWith } from './services/materialLibrary';
import {
  AppState,
  MicroQuest,
  PlazaDiscussionTopic,
  QuestionCategory,
  ResourceFile,
  TeacherNavKey,
  TeacherRoleMode,
} from './types';
import { generateTeacherReport, preGradeSubmission } from './services/aiService';
import { ThemeProvider } from './context/ThemeContext';
import { ProductLandingPage } from './components/landing/ProductLandingPage';
import { TeacherShell } from './components/teacher/TeacherShell';
import { TeacherMobileApp } from './components/teacher/TeacherMobileApp';
import { WorkbenchView } from './components/teacher/WorkbenchView';
import { ClassHubTabKey, ClassManagementHub } from './components/teacher/ClassManagementHub';
import { AIAssistantView } from './components/teacher/AIAssistantView';
import { ResourcesView } from './components/teacher/ResourcesView';
import { PlazaView } from './components/teacher/PlazaView';
import { GradingView } from './components/teacher/GradingView';
import { MessageCenterView } from './components/teacher/MessageCenterView';
import { CommandPalette } from './components/shared/CommandPalette';
import { MessageCenterDrawer } from './components/shared/MessageCenterDrawer';
import { InlineThemeSwitcher, LatticeLoader, SpecularButton } from './components/ui/Primitives';
import { AfterBellLockup } from './components/ui/AfterBellBrand';
import { AtmosphericBackdrop } from './components/ui/AtmosphericBackdrop';
import { StudentApp } from './components/student/StudentApp';
import { StudentDesktopPortal } from './components/student/StudentDesktopPortal';
import { OpsPortal } from './components/ops/OpsPortal';

const STATE_KEY = 'afterbell_v4_app_state';

type UserRole = 'teacher' | 'student';
type DeviceMode = 'web' | 'mobile';

function detectInitialEntry(): { landing: boolean; role: UserRole } {
  if (typeof window === 'undefined') return { landing: true, role: 'teacher' };
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash.startsWith('student')) return { landing: false, role: 'student' };
  if (hash.startsWith('teacher')) return { landing: false, role: 'teacher' };
  return { landing: true, role: 'teacher' };
}

function detectInitialDevice(): DeviceMode {
  if (typeof window === 'undefined') return 'web';
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash.includes('mobile')) return 'mobile';
  return window.innerWidth < 768 ? 'mobile' : 'web';
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (parsed.classes && parsed.dailyRun && parsed.labExperiments && parsed.systemNotices) {
        const mergedPosts =
          Array.isArray(parsed.plazaPosts) && parsed.plazaPosts.some((p) => p.topic)
            ? parsed.plazaPosts
            : INITIAL_STATE.plazaPosts;
        return migrateMaterials({ ...INITIAL_STATE, ...parsed, plazaPosts: mergedPosts } as AppState);
      }
    }
  } catch {
    // ignore
  }
  return migrateMaterials(INITIAL_STATE);
}

const AppContent: React.FC = () => {
  const initialEntry = useMemo(() => detectInitialEntry(), []);
  const [showLanding, setShowLanding] = useState<boolean>(initialEntry.landing);
  const [role, setRole] = useState<UserRole>(initialEntry.role);
  const [device, setDevice] = useState<DeviceMode>(() => detectInitialDevice());
  const [opsOpen, setOpsOpen] = useState<boolean>(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [state, setState] = useState<AppState>(() => loadState());

  // Teacher Web State (Workbench = 1st classroom mockup; Classes = 6-tab Class Management Hub)
  const [classHubTab, setClassHubTab] = useState<ClassHubTabKey>(() => {
    const h = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (h.includes('grades')) return 'grades';
    if (h.includes('materials')) return 'materials';
    if (h.includes('assignments')) return 'assignments';
    if (h.includes('students')) return 'students';
    if (h.includes('attendance')) return 'attendance';
    return 'analytics';
  });
  const [teacherNav, setTeacherNav] = useState<TeacherNavKey>(() => {
    const h = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (h.startsWith('teacher/resources')) return 'resources';
    if (
      h.startsWith('teacher/classes') ||
      h.startsWith('teacher/analytics') ||
      h.startsWith('teacher/grades') ||
      h.startsWith('teacher/materials') ||
      h.startsWith('teacher/assignments') ||
      h.startsWith('teacher/students') ||
      h.startsWith('teacher/attendance') ||
      h.startsWith('teacher/class')
    ) {
      return 'classes';
    }
    if (h.startsWith('teacher/ai')) return 'ai_assistant';
    if (h.startsWith('teacher/grading')) return 'grading';
    if (h.startsWith('teacher/plaza')) return 'plaza';
    if (h.startsWith('teacher/messages')) return 'messages';
    return 'workbench';
  });
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [roleMode, setRoleMode] = useState<TeacherRoleMode>('course_lead');
  const [selectedMajor, setSelectedMajor] = useState<string>(INITIAL_STATE.classes[0].major);

  const [jumpQuery, setJumpQuery] = useState<string>('');
  const [jumpKpId, setJumpKpId] = useState<string>('all');
  const [jumpEntityId, setJumpEntityId] = useState<string | undefined>(undefined);
  const [jumpPrompt, setJumpPrompt] = useState<string | undefined>(undefined);
  const [materialPromptId, setMaterialPromptId] = useState<string>();

  const [searchOpen, setSearchOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [reportModal, setReportModal] = useState<{ open: boolean; loading: boolean; content: string; copied: boolean }>({
    open: false,
    loading: false,
    content: '',
    copied: false,
  });

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobileViewport(mobile);
      if (mobile) setDevice('mobile');
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  useEffect(() => {
    if (showLanding || role !== 'teacher' || device !== 'web' || opsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLanding, role, device, opsOpen]);

  const unreadTeacherMessages = useMemo(
    () => state.teacherInbox.filter((t) => t.unreplied).length + state.systemNotices.filter((n) => n.unread).length,
    [state.teacherInbox, state.systemNotices]
  );

  const pendingGradingCount = useMemo(
    () =>
      state.submissions.filter(
        (s) => s.status === 'pending_review' && (selectedClassId === 'all' || s.classId === selectedClassId)
      ).length,
    [state.submissions, selectedClassId]
  );

  /* ---------- Mutations ---------- */
  const handleApproveDraft = (draftId: string) =>
    setState((prev) => ({
      ...prev,
      dailyRun: {
        ...prev.dailyRun,
        toolDrafts: prev.dailyRun.toolDrafts.map((d) =>
          d.id === draftId ? { ...d, status: d.status === 'approved' ? 'pending' : 'approved' } : d
        ),
      },
    }));

  const handleDiscardDraft = (draftId: string) =>
    setState((prev) => ({
      ...prev,
      dailyRun: {
        ...prev.dailyRun,
        toolDrafts: prev.dailyRun.toolDrafts.map((d) => (d.id === draftId ? { ...d, status: 'discarded' } : d)),
      },
    }));

  const handleRerunDailyJob = () => {
    setState((prev) => ({ ...prev, dailyRun: { ...prev.dailyRun, status: 'running' } }));
    window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        dailyRun: { ...prev.dailyRun, status: 'completed', runTime: new Date().toTimeString().slice(0, 5) },
      }));
    }, 900);
  };

  const handleAddStudentNote = (studentId: string, text: string) => {
    const today = new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '-');
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, privateNotes: [{ id: `n-${Date.now()}`, date: today, text }, ...s.privateNotes] } : s
      ),
    }));
  };

  const handleTriggerNudge = (studentId: string) =>
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              nudgeCount: s.nudgeCount + 1,
              evidenceLogs: [
                { id: `ev-${Date.now()}`, date: '刚刚', sourceType: '催办', title: '教师触发定向跟进提醒', excerpt: '已推送步骤拆解提醒。' },
                ...s.evidenceLogs,
              ],
            }
          : s
      ),
    }));

  const handlePublishQuests = (quests: MicroQuest[]) =>
    setState((prev) => ({ ...prev, microQuests: [...quests, ...prev.microQuests] }));

  const handleSaveToResources = (title: string, content: string, kpId?: string) => {
    const kp = state.knowledgePoints.find((k) => k.id === kpId) || state.knowledgePoints[0];
    const newRes: ResourceFile = {
      id: crypto.randomUUID(),
      ownerId: LOCAL_TEACHER,
      grants: [],
      textContent: content,
      modifiedAt: Date.now(),
      sizeBytes: new Blob([content]).size,
      createdWithAI: true,
      name: title.replace(/\.md$/i, ''),
      fileType: 'MD',
      sizeLabel: Math.max(1, Math.ceil(new Blob([content]).size / 1024)) + ' KB',
      kpId: kp.id,
      chapter: kp.chapter,
      source: '本校',
      uploaderName: state.opsConfig.teacherName,
      uploadedAt: '刚刚',
      summary: content.replace(/[#*\n]+/g, ' ').slice(0, 38),
      publishedToPlaza: false,
      mountedToAI: true,
      likes: 0,
    };
    setState((prev) => ({ ...prev, resources: [newRes, ...prev.resources] }));
  };

  const handleToggleMountAI = (id: string, mounted: boolean) =>
    setState((prev) => ({ ...prev, resources: prev.resources.map((r) => (r.id === id ? { ...r, mountedToAI: mounted } : r)) }));

  const handleTogglePublishPlaza = (id: string, published: boolean) =>
    setState((prev) => ({ ...prev, resources: prev.resources.map((r) => (r.id === id ? { ...r, publishedToPlaza: published } : r)) }));

  const handleUploadResource = (file: ResourceFile) =>
    setState((prev) => ({ ...prev, resources: [file, ...prev.resources] }));

  const handleToggleBookmark = (id: string) =>
    setState((prev) => ({ ...prev, resources: prev.resources.map((r) => (r.id === id ? { ...r, bookmarked: !r.bookmarked } : r)) }));

  const handleCreatePlazaPost = (payload: { topic: PlazaDiscussionTopic; chapter: string; title: string; content: string }) =>
    setState((prev) => ({
      ...prev,
      plazaPosts: [
        {
          id: `pp-${Date.now()}`,
          authorName: `${prev.opsConfig.teacherName} 教授`,
          authorRole: '本校 · 课程负责人',
          title: payload.title,
          content: payload.content,
          chapter: payload.chapter,
          topic: payload.topic,
          createdAt: '刚刚',
          likes: 1,
          likedByMe: true,
          replies: [],
        },
        ...prev.plazaPosts,
      ],
    }));

  const handleToggleLikePlazaPost = (postId: string) =>
    setState((prev) => ({
      ...prev,
      plazaPosts: prev.plazaPosts.map((p) =>
        p.id === postId
          ? { ...p, likedByMe: !p.likedByMe, likes: p.likedByMe ? Math.max(0, p.likes - 1) : p.likes + 1 }
          : p
      ),
    }));

  const handleToggleBookmarkPlazaPost = (postId: string) =>
    setState((prev) => ({
      ...prev,
      plazaPosts: prev.plazaPosts.map((p) => (p.id === postId ? { ...p, bookmarked: !p.bookmarked } : p)),
    }));

  const handleReplyPlazaPost = (postId: string, text: string) => {
    const now = new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      plazaPosts: prev.plazaPosts.map((p) =>
        p.id === postId
          ? {
              ...p,
              replies: [
                ...(p.replies || []),
                {
                  id: `pr-${Date.now()}`,
                  authorName: `${prev.opsConfig.teacherName} 教授`,
                  authorRole: '本校 · 课程负责人',
                  text,
                  time: `今天 ${now}`,
                },
              ],
            }
          : p
      ),
    }));
  };

  const handleReviewSubmission = (id: string, status: 'approved' | 'needs_revision', comment: string) =>
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) => (s.id === id ? { ...s, status, teacherComment: comment } : s)),
    }));

  const handleBatchApproveNormal = (classId: string) =>
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.status === 'pending_review' && s.aiFlag === 'normal' && (classId === 'all' || s.classId === classId)
          ? { ...s, status: 'approved', teacherComment: s.teacherComment || '批量通过：推导与实测闭环。' }
          : s
      ),
    }));

  const handleReplyTeacherThread = (threadId: string, text: string) => {
    const now = new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      teacherInbox: prev.teacherInbox.map((t) =>
        t.id === threadId
          ? { ...t, unread: 0, unreplied: false, messages: [...t.messages, { id: `tm-${Date.now()}`, sender: 'teacher', text, time: now }] }
          : t
      ),
    }));
  };

  const handleMarkNoticeRead = (noticeId: string) =>
    setState((prev) => ({ ...prev, systemNotices: prev.systemNotices.map((n) => (n.id === noticeId ? { ...n, unread: false } : n)) }));

  const handleExportReport = async () => {
    setReportModal({ open: true, loading: true, content: '', copied: false });
    const md = await generateTeacherReport('mastery', state);
    setReportModal({ open: true, loading: false, content: md, copied: false });
  };

  const personalState = useMemo(() => ({ ...state, resources: state.resources.filter(inMyLibrary) }), [state]);
  const studentSharedProps = {
    state: { ...state, resources: state.resources.filter(r => sharedWith(r, 'class',
      (state.students.find(s => s.id === state.currentStudentId) ?? state.students[0])?.classId ?? '')) },
    onToggleUpvoteQuestion: (id: string) =>
      setState((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === id ? { ...q, upvotedByMe: !q.upvotedByMe, upvotes: q.upvotedByMe ? q.upvotes - 1 : q.upvotes + 1 } : q
        ),
      })),
    onPostQuestion: ({ kpId, questionType, title, content, isAnonymous }: {
      kpId: string;
      questionType: QuestionCategory;
      title: string;
      content: string;
      isAnonymous: boolean;
    }) => {
      const curStudent = state.students.find((s) => s.id === state.currentStudentId) || state.students[0];
      const kp = state.knowledgePoints.find((k) => k.id === kpId);
      setState((prev) => ({
        ...prev,
        questions: [
          {
            id: `q-${Date.now()}`,
            code: `QA-${prev.questions.length + 1}`,
            classId: curStudent.classId,
            kpId,
            questionType,
            clusterTitle: title,
            authorName: isAnonymous ? '匿名' : curStudent.name,
            isAnonymous,
            content,
            upvotes: 1,
            upvotedByMe: true,
            status: 'open',
            aiDraftReply: `针对「${kp?.title || '本节'}」核心抓手：${kp?.keyTakeaway || '先标参考方向再列方程'}。`,
            studentConfirmed: 'pending',
            createdAt: '刚刚',
          },
          ...prev.questions,
        ],
      }));
    },
    onConfirmQuestion: (id: string, result: 'understood' | 'still_confused') =>
      setState((prev) => ({ ...prev, questions: prev.questions.map((q) => (q.id === id ? { ...q, studentConfirmed: result } : q)) })),
    onCompleteQuest: (questId: string, selectedIndex: number) =>
      setState((prev) => ({
        ...prev,
        microQuests: prev.microQuests.map((mq) => (mq.id === questId ? { ...mq, completed: true, selectedIndex } : mq)),
      })),
    onBookLabSlot: (slotId: string) =>
      setState((prev) => ({
        ...prev,
        labSlots: prev.labSlots.map((slot) =>
          slot.id === slotId
            ? { ...slot, booked: !slot.booked, seatsLeft: slot.booked ? slot.seatsLeft + 1 : Math.max(0, slot.seatsLeft - 1) }
            : slot
        ),
      })),
    onSubmitHomework: (assignmentId: string, content: string, aiRes: Awaited<ReturnType<typeof preGradeSubmission>>) => {
      const curStudent = state.students.find((s) => s.id === state.currentStudentId) || state.students[0];
      setState((prev) => ({
        ...prev,
        submissions: [
          {
            id: `sub-stu-${Date.now()}`,
            assignmentId,
            classId: curStudent.classId,
            studentId: curStudent.id,
            studentName: curStudent.name,
            studentNo: curStudent.studentNo,
            content,
            submittedAt: '刚刚',
            aiScore: aiRes.aiScore,
            aiSummary: aiRes.aiSummary,
            aiStrengths: aiRes.aiStrengths,
            aiGaps: aiRes.aiGaps,
            aiFlag: aiRes.aiFlag,
            aiFlagReason: aiRes.aiFlagReason,
            status: 'pending_review',
            verificationQuestion: aiRes.verificationQuestion,
            verificationPassed: false,
            dimensions: [
              { label: '换路三要素推导', score: Math.round(aiRes.aiScore * 0.4), maxScore: 40, note: aiRes.aiSummary },
              { label: '实测波形验算', score: Math.round(aiRes.aiScore * 0.35), maxScore: 35, note: aiRes.aiStrengths[0] || '已作答' },
              { label: '误差分析深度', score: Math.round(aiRes.aiScore * 0.25), maxScore: 25, note: aiRes.aiGaps[0] || '可细化' },
            ],
          },
          ...prev.submissions,
        ],
      }));
    },
    onPassVerification: (subId: string) =>
      setState((prev) => ({ ...prev, submissions: prev.submissions.map((s) => (s.id === subId ? { ...s, verificationPassed: true } : s)) })),
    onReplyMessage: (threadId: string, text: string) => {
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => ({
        ...prev,
        friends: prev.friends.map((f) =>
          f.id === threadId ? { ...f, unread: 0, messages: [...f.messages, { id: `pm-${Date.now()}`, sender: 'me', text, time: now }] } : f
        ),
      }));
    },
    onMarkNoticeRead: handleMarkNoticeRead,
  };

  /* ---------- DEFAULT ENTRY: BRAND PRODUCT SHOWCASE LANDING PAGE (IMAGE 3 + MELODIFY GLASS + PROMINENT LOGIN) ---------- */
  if (showLanding) {
    return (
      <ProductLandingPage
        onLogin={(nextRole, nextDevice) => {
          setRole(nextRole);
          setDevice(isMobileViewport ? 'mobile' : nextDevice);
          setShowLanding(false);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  /* ---------- Ops Overlay ---------- */
  if (opsOpen) {
    return (
      <div className="relative min-h-dvh">
        <AtmosphericBackdrop blurPx={18} veilOpacity={0.38} />
        <div className="relative z-10">
          <OpsPortal
            state={state}
            onBackToTeacher={() => setOpsOpen(false)}
            onUpdateOpsConfig={(fn) => setState((prev) => ({ ...prev, opsConfig: fn(prev.opsConfig) }))}
            onUpdateAIConfig={(fn) => setState((prev) => ({ ...prev, aiConfig: fn(prev.aiConfig) }))}
            onResolveBug={(bugId) =>
              setState((prev) => ({ ...prev, bugReports: prev.bugReports.map((b) => (b.id === bugId ? { ...b, severity: '已解决' } : b)) }))
            }
          />
        </div>
      </div>
    );
  }

  /* ---------- MOBILE MODE (IMAGE 2 REDESIGN OVER MELODIFY ATMOSPHERIC BACKDROP) ---------- */
  if (device === 'mobile' || isMobileViewport) {
    const mobileContent =
      role === 'teacher' ? (
        <TeacherMobileApp
          state={personalState}
          framed={!isMobileViewport}
          onSwitchRole={() => setRole('student')}
          onBackToLanding={() => setShowLanding(true)}
          onApproveDraft={handleApproveDraft}
          onReviewSubmission={handleReviewSubmission}
          onBatchApproveNormal={handleBatchApproveNormal}
          onToggleMountAI={handleToggleMountAI}
          onTriggerNudge={handleTriggerNudge}
          onReplyThread={handleReplyTeacherThread}
          onMarkNoticeRead={handleMarkNoticeRead}
          onCreatePlazaPost={handleCreatePlazaPost}
          onToggleLikePlazaPost={handleToggleLikePlazaPost}
          onReplyPlazaPost={handleReplyPlazaPost}
        />
      ) : (
        <StudentApp
          {...studentSharedProps}
          framed={!isMobileViewport}
          onSwitchRole={() => setRole('teacher')}
          onBackToLanding={() => setShowLanding(true)}
        />
      );

    if (isMobileViewport) {
      return (
        <div className="min-h-dvh w-full relative flex justify-center">
          <AtmosphericBackdrop blurPx={16} veilOpacity={0.34} />
          <div className="relative z-10 w-full flex justify-center">{mobileContent}</div>
        </div>
      );
    }

    // Desktop Stage Showing Image 2 Soft-Neumorphic Mobile App over Melodify Frosted Horizon
    return (
      <div className="h-dvh w-full text-[var(--text-primary)] flex flex-col p-4 gap-3.5 overflow-hidden relative">
        <AtmosphericBackdrop blurPx={16} veilOpacity={0.32} />

        <header className="relative z-30 max-w-[1440px] w-full mx-auto h-[62px] shrink-0 liquid-shell rounded-full px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setShowLanding(true)}
              className="text-left cursor-pointer hover:opacity-85 transition-opacity"
              title="返回铃后产品宣传官网"
            >
              <AfterBellLockup
                size="sm"
                subtitle={`${state.opsConfig.courseTitle} · ${role === 'teacher' ? '教师手机端' : '学生手机端'}`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowLanding(true)}
              className="h-9 px-3.5 rounded-full specular-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe size={13} className="text-[var(--accent)]" />
              <span>产品官网</span>
            </button>

            <InlineThemeSwitcher />

            <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px]">
              <button
                type="button"
                onClick={() => setRole('teacher')}
                className={`h-7 px-3 rounded-full cursor-pointer transition-all ${
                  role === 'teacher'
                    ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                教师端
              </button>
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`h-7 px-3 rounded-full cursor-pointer transition-all ${
                  role === 'student'
                    ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                学生端
              </button>
            </div>

            <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px]">
              <button
                type="button"
                onClick={() => setDevice('web')}
                className="h-7 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Monitor size={13} />
                <span>网页端</span>
              </button>
              <span className="h-7 px-3 rounded-full specular-btn-primary font-semibold inline-flex items-center gap-1.5">
                <Smartphone size={13} />
                <span>手机端</span>
              </span>
            </div>
          </div>
        </header>

        <div className="flex-1 min-h-0 flex items-center justify-center px-4 relative z-10">
          {mobileContent}
        </div>
      </div>
    );
  }

  /* ---------- STUDENT DESKTOP WEB (IMAGE 1 REDESIGN OVER MELODIFY GLASS BACKDROP) ---------- */
  if (role === 'student') {
    return (
      <div className="relative h-dvh w-full overflow-hidden">
        <AtmosphericBackdrop blurPx={16} veilOpacity={0.34} />
        <div className="relative z-10 h-full w-full">
          <StudentDesktopPortal
            {...studentSharedProps}
            onSwitchRole={() => setRole('teacher')}
            onSwitchViewport={() => setDevice('mobile')}
            onBackToLanding={() => setShowLanding(true)}
          />
        </div>
      </div>
    );
  }

  /* ---------- TEACHER DESKTOP WEB (EDITORIAL WARM-ALABASTER WORKSPACE) ---------- */
  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div className="relative z-10 h-full w-full">
        <TeacherShell
          activeNav={teacherNav}
          onSelectNav={(nav) => {
            setJumpQuery('');
            setJumpKpId('all');
            setJumpEntityId(undefined);
            setJumpPrompt(undefined);
            setMaterialPromptId(undefined);
            setTeacherNav(nav);
          }}
          classes={state.classes}
          selectedClassId={selectedClassId}
          onSelectClassId={setSelectedClassId}
          roleMode={roleMode}
          onChangeRoleMode={(next) => {
            setRoleMode(next);
            if (next === 'course_lead') setSelectedClassId('all');
          }}
          selectedMajor={selectedMajor}
          onChangeMajor={setSelectedMajor}
          unreadMessageCount={unreadTeacherMessages}
          pendingGradingCount={pendingGradingCount}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenMessages={() => setMessagesOpen(true)}
          onSwitchToStudentWeb={() => setRole('student')}
          onSwitchToTeacherPhone={() => setDevice('mobile')}
          onBackToLanding={() => setShowLanding(true)}
          onOpenOps={() => setOpsOpen(true)}
          onExportReport={handleExportReport}
          teacherName={state.opsConfig.teacherName}
          courseTitle={state.opsConfig.courseTitle}
        >
          {teacherNav === 'workbench' && (
            <WorkbenchView
              state={state}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              onNavigate={(nav, extra) => {
                setJumpKpId(extra?.kpId || 'all');
                setJumpEntityId(extra?.studentId);
                setJumpPrompt(extra?.prompt);
                if (nav === 'analytics') {
                  setClassHubTab('analytics');
                  setTeacherNav('classes');
                  return;
                }
                if (nav === 'grading') {
                  setClassHubTab('assignments');
                  setTeacherNav('classes');
                  return;
                }
                setTeacherNav(nav);
              }}
              onApproveDraft={handleApproveDraft}
              onDiscardDraft={handleDiscardDraft}
              onRerunDailyJob={handleRerunDailyJob}
            />
          )}

          {teacherNav === 'ai_assistant' && (
            <AIAssistantView
              key={`ai-${jumpPrompt || ''}`}
              state={personalState}
              materialId={materialPromptId}
              selectedClassId={selectedClassId}
              initialPrompt={jumpPrompt}
              onPublishQuests={handlePublishQuests}
              onSaveToResources={handleSaveToResources}
              onApproveDraft={handleApproveDraft}
              onDiscardDraft={handleDiscardDraft}
              onTriggerNudge={handleTriggerNudge}
              onNavigate={setTeacherNav}
            />
          )}

          {(teacherNav === 'classes' || teacherNav === 'analytics') && (
            <ClassManagementHub
              state={state}
              activeTab={classHubTab}
              onChangeTab={setClassHubTab}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              onNavigate={(nav, extra) => {
                setJumpKpId(extra?.kpId || 'all');
                setJumpEntityId(extra?.studentId);
                setJumpPrompt(extra?.prompt);
                setTeacherNav(nav);
              }}
              onApproveDraft={handleApproveDraft}
              onDiscardDraft={handleDiscardDraft}
              onRerunDailyJob={handleRerunDailyJob}
              onTriggerNudge={handleTriggerNudge}
            />
          )}

          {teacherNav === 'resources' && (
            <ResourcesView
              key={`res-${jumpQuery}`}
              state={state}
              initialQuery={jumpQuery}
              onToggleMountAI={handleToggleMountAI}
              onTogglePublishPlaza={handleTogglePublishPlaza}
              onToggleBookmark={handleToggleBookmark}
              onUploadResource={handleUploadResource}
              shareClasses={state.classes.filter(c => roleMode === 'course_lead' || c.major === selectedMajor)}
              onUpdate={(ids, fields) => setState(prev => ({ ...prev, resources: prev.resources.map(r =>
                ids.includes(r.id) && (inMyLibrary(r) || (r.removedFromLibrary && fields.removedFromLibrary === false))
                  ? { ...r, ...fields, modifiedAt: fields.removedFromLibrary === undefined ? Date.now() : r.modifiedAt }
                  : r) }))}
              onCreateFolder={name => setState(prev => ({ ...prev, materialFolders: [...new Set([...(prev.materialFolders ?? []), name])] }))}
              onGrant={(id, kind, target, enabled) => setState(prev => ({ ...prev, resources: prev.resources.map(r =>
                r.id === id ? changeGrant(r, kind, target, enabled) : r) }))}
              onUseAI={(id, task) => {
                setMaterialPromptId(id);
                const source = personalState.resources.find(r => r.id === id && r.mountedToAI);
                if (!source) return;
                setJumpPrompt(`依据《${source.name}》${task}`);
                setTeacherNav('ai_assistant');
              }}
            />
          )}

          {teacherNav === 'plaza' && (
            <PlazaView
              key={`plaza-${jumpQuery}`}
              state={state}
              initialQuery={jumpQuery}
              initialTab={(() => {
                const h = window.location.hash.replace(/^#\/?/, '').toLowerCase();
                if (h.includes('plaza/resources')) return 'resources';
                if (h.includes('plaza/essays') || h.includes('plaza/experience')) return 'essays';
                if (h.includes('plaza/topics')) return 'topics';
                return 'feed';
              })()}
              onCreatePost={handleCreatePlazaPost}
              onBookmarkMaterial={handleToggleBookmark}
              onToggleLikePost={handleToggleLikePlazaPost}
              onToggleBookmarkPost={handleToggleBookmarkPlazaPost}
              onReplyPost={handleReplyPlazaPost}
              onSendToAI={(prompt) => {
                setMaterialPromptId(undefined);
                setJumpPrompt(prompt);
                setTeacherNav('ai_assistant');
              }}
            />
          )}

          {teacherNav === 'grading' && (
            <GradingView
              key={`grade-${jumpQuery}-${jumpEntityId || ''}`}
              state={state}
              selectedClassId={selectedClassId}
              initialQuery={jumpQuery}
              initialSubmissionId={jumpEntityId}
              onReviewSubmission={handleReviewSubmission}
              onBatchApproveNormal={handleBatchApproveNormal}
            />
          )}

          {teacherNav === 'messages' && (
            <MessageCenterView
              teacherName={state.opsConfig.teacherName}
              onOpenAssignment={() => {
                setClassHubTab('assignments');
                setTeacherNav('classes');
              }}
              onNavigate={setTeacherNav}
            />
          )}
        </TeacherShell>

        <CommandPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          state={personalState}
          onJump={(nav, q, entityId) => {
            setJumpQuery(q || '');
            setJumpEntityId(entityId);
            setTeacherNav(nav);
          }}
        />

        <MessageCenterDrawer
          open={messagesOpen}
          onClose={() => setMessagesOpen(false)}
          threads={state.teacherInbox}
          notices={state.systemNotices}
          onReplyThread={handleReplyTeacherThread}
          onMarkNoticeRead={handleMarkNoticeRead}
          onNavigate={setTeacherNav}
          mode="teacher"
        />

        {reportModal.open && (
          <div
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setReportModal((r) => ({ ...r, open: false }))}
          >
            <div
              className="surface-elevated view-enter w-full max-w-[640px] max-h-[82vh] flex flex-col p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                <h3 className="text-[16px] font-semibold">教务学情报告</h3>
                <button
                  type="button"
                  onClick={() => setReportModal((r) => ({ ...r, open: false }))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--neutral-soft)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto py-4">
                {reportModal.loading ? (
                  <div className="py-12 flex justify-center">
                    <LatticeLoader label="正在生成报告…" />
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap text-[13px] leading-[1.7] font-sans">{reportModal.content}</pre>
                )}
              </div>
              <div className="pt-3 border-t border-[var(--border)] flex justify-end">
                <SpecularButton
                  variant="primary"
                  size="sm"
                  disabled={reportModal.loading}
                  onClick={() => {
                    navigator.clipboard?.writeText(reportModal.content);
                    setReportModal((r) => ({ ...r, copied: true }));
                  }}
                >
                  {reportModal.copied ? (
                    <>
                      <Check size={13} />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>复制全文</span>
                    </>
                  )}
                </SpecularButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
