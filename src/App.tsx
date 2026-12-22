import { MobileAppearance } from './preferences';
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Globe, Monitor, Smartphone, X } from 'lucide-react';
import { INITIAL_STATE } from './data/initialData';
import {
  computeStudentGradeBreakdown,
  enrichTaskPackagesForLargeClasses,
  ensureRealisticClassRoster,
  INITIAL_LESSON_RECAPS,
} from './data/rosterGenerator';
import { changeGrant, inMyLibrary, LOCAL_TEACHER, migrateMaterials, sharedWith } from './services/materialLibrary';
import { formatYMD, formatYMDHM, normalizeAppStateDates } from './utils/dateFormat';
import {
  AppState,
  LessonRecapRecord,
  LiveClassActions,
  LiveClassSession,
  MicroQuest,
  PlazaDiscussionTopic,
  QuestionCategory,
  ResourceFile,
  RollCallEvalTag,
  TaskPackage,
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
        const roster = ensureRealisticClassRoster(
          parsed.classes,
          Array.isArray(parsed.students) && parsed.students.length > 0 ? parsed.students : INITIAL_STATE.students
        );
        const mergedPosts =
          Array.isArray(parsed.plazaPosts) && parsed.plazaPosts.some((p) => p.topic)
            ? parsed.plazaPosts
            : INITIAL_STATE.plazaPosts;
        const rawPackages =
          Array.isArray(parsed.taskPackages) && parsed.taskPackages.length > 0
            ? parsed.taskPackages.map((p) => {
                const seed = INITIAL_STATE.taskPackages.find((s) => s.id === p.id);
                const resolvedDuration =
                  p.durationLabel && !(p.category !== '作业' && p.durationLabel === '不限时' && seed?.durationLabel)
                    ? p.durationLabel
                    : seed?.durationLabel ||
                      (p.category === '考试' ? '90 分钟' : p.category === '测试' ? '25 分钟' : '不限时');
                const resolvedSubs =
                  p.classSubmissions && p.classSubmissions.length > 0
                    ? p.classSubmissions
                    : seed?.classSubmissions && seed.classSubmissions.length > 0
                    ? seed.classSubmissions
                    : [];
                return {
                  ...p,
                  courseName: p.courseName || seed?.courseName || '电路原理',
                  durationLabel: resolvedDuration,
                  notice: p.notice || seed?.notice || '提交前可随时切换题号修改；简答题支持文字或拍照上传。',
                  sourceMaterialNames:
                    p.sourceMaterialNames && p.sourceMaterialNames.length > 0
                      ? p.sourceMaterialNames
                      : seed?.sourceMaterialNames || (p.sourceMaterialName ? [p.sourceMaterialName] : []),
                  classSubmissions: resolvedSubs,
                };
              })
            : INITIAL_STATE.taskPackages;

        const enrichedPackages = enrichTaskPackagesForLargeClasses(
          rawPackages,
          roster.classes,
          roster.students
        );

        let upgradedLive = parsed.liveSession || null;
        if (upgradedLive && upgradedLive.active) {
          const clsStudents = roster.students.filter((s) => s.classId === upgradedLive!.classId);
          let presentIds = upgradedLive.presentIds || [];
          if (presentIds.length <= 6 && clsStudents.length >= 30) {
            const curStuId = parsed.currentStudentId || 'stu-01';
            presentIds = clsStudents
              .filter((s, idx) => s.id !== curStuId && idx !== 4 && idx !== 11 && idx !== 19)
              .map((s) => s.id);
          }
          const startedAtMs =
            Date.now() - upgradedLive.startedAtMs > 45 * 60 * 1000
              ? Date.now() - 14 * 60 * 1000
              : upgradedLive.startedAtMs;
          upgradedLive = {
            ...upgradedLive,
            presentIds,
            startedAtMs,
          };
        }

        const mergedRecaps = (() => {
          const saved = Array.isArray(parsed.lessonRecaps) && parsed.lessonRecaps.length > 0
            ? parsed.lessonRecaps
            : [];
          const byId = new Map<string, LessonRecapRecord>();
          INITIAL_LESSON_RECAPS.forEach((seed) => byId.set(seed.id, seed));
          saved.forEach((r) => {
            const seed = byId.get(r.id);
            byId.set(r.id, {
              ...seed,
              ...r,
              lessonType: r.lessonType || seed?.lessonType || (/实验/.test(r.lessonTitle) ? '实验课' : /复习/.test(r.lessonTitle) ? '复习课' : /习题|等效/.test(r.lessonTitle) ? '习题课' : '新授课'),
              materialCount: r.materialCount ?? seed?.materialCount ?? 1,
            });
          });
          // Preserve custom live recaps first, then seed recaps
          const savedIds = new Set(saved.map((x) => x.id));
          const ordered = [
            ...saved.map((x) => byId.get(x.id)!),
            ...INITIAL_LESSON_RECAPS.filter((x) => !savedIds.has(x.id)),
          ];
          return ordered.length > 0 ? ordered : INITIAL_LESSON_RECAPS;
        })();

        return normalizeAppStateDates(
          migrateMaterials({
            ...INITIAL_STATE,
            ...parsed,
            classes: roster.classes,
            students: roster.students,
            plazaPosts: mergedPosts,
            taskPackages: enrichedPackages,
            lessonRecaps: mergedRecaps,
            liveSession: upgradedLive,
          } as AppState)
        );
      }
    }
  } catch {
    // ignore
  }
  const freshRoster = ensureRealisticClassRoster(INITIAL_STATE.classes, INITIAL_STATE.students);
  return normalizeAppStateDates(
    migrateMaterials({
      ...INITIAL_STATE,
      classes: freshRoster.classes,
      students: freshRoster.students,
      taskPackages: enrichTaskPackagesForLargeClasses(
        INITIAL_STATE.taskPackages,
        freshRoster.classes,
        freshRoster.students
      ),
      lessonRecaps: INITIAL_LESSON_RECAPS,
    })
  );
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
    const onHash = () => {
      const h = window.location.hash.replace(/^#\/?/, '').toLowerCase();
      if (h.startsWith('student')) {
        setShowLanding(false);
        setRole('student');
      } else if (h.startsWith('teacher')) {
        setShowLanding(false);
        setRole('teacher');
      }
      if (h.includes('mobile')) setDevice('mobile');
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  // Cross-tab real-time sync so Teacher & Student tabs stay live-synced
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STATE_KEY && e.newValue) {
        setState(loadState());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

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

  const handleTriggerNudge = (studentId: string, contextTitle?: string) => {
    const now = new Date().toTimeString().slice(0, 5);
    setState((prev) => {
      const target = prev.students.find((s) => s.id === studentId);
      if (!target) return prev;
      const taskLabel = contextTitle || '近期课后任务';
      const msgText = `【作业提醒】${target.name.slice(1) || target.name}同学，《${taskLabel}》即将截止，请按时完成提交，遇到卡壳步骤可随时问我或小铃。`;

      // 1. 同步写入教师端会话收件箱
      const hasThread = prev.teacherInbox.some((t) => t.studentId === studentId);
      const nextInbox = hasThread
        ? prev.teacherInbox.map((t) =>
            t.studentId === studentId
              ? {
                  ...t,
                  unreplied: false,
                  messages: [...t.messages, { id: `tm-nudge-${Date.now()}`, sender: 'teacher' as const, text: msgText, time: formatYMDHM() }],
                }
              : t
          )
        : [
            {
              id: `ti-nudge-${studentId}`,
              studentId: target.id,
              studentName: target.name,
              major: prev.classes.find((c) => c.id === target.classId)?.name || target.major,
              peerRole: 'student' as const,
              unread: 0,
              unreplied: false,
              messages: [{ id: `tm-nudge-${Date.now()}`, sender: 'teacher' as const, text: msgText, time: formatYMDHM() }],
            },
            ...prev.teacherInbox,
          ];

      // 2. 若提醒的是当前登录学生（如林清晏），同步实时投递到学生端「周明远老师」私信与通知红点！
      const isCurrentStu = studentId === prev.currentStudentId || studentId === 'stu-01';
      const nextFriends = isCurrentStu
        ? prev.friends.map((f) =>
            f.role === 'teacher'
              ? {
                  ...f,
                  unread: f.unread + 1,
                  messages: [...f.messages, { id: `pm-nudge-${Date.now()}`, sender: 'peer' as const, text: msgText, time: now }],
                }
              : f
          )
        : prev.friends;

      const nextNotices = isCurrentStu
        ? [
            {
              id: `sn-nudge-${Date.now()}`,
              channel: 'homework' as const,
              title: `${prev.opsConfig.teacherName}老师发来提醒：${taskLabel}`,
              summary: msgText,
              time: formatYMDHM(),
              unread: true,
            },
            ...prev.systemNotices,
          ]
        : prev.systemNotices;

      return {
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId
            ? {
                ...s,
                nudgeCount: s.nudgeCount + 1,
                evidenceLogs: [
                  {
                    id: `ev-${Date.now()}`,
                    date: formatYMDHM(),
                    sourceType: '催办',
                    title: `老师发送提醒：${taskLabel}`,
                    excerpt: '已通过消息中心推送截止提醒。',
                  },
                  ...s.evidenceLogs,
                ],
              }
            : s
        ),
        teacherInbox: nextInbox,
        friends: nextFriends,
        systemNotices: nextNotices,
      };
    });
  };

  const handlePublishQuests = (quests: MicroQuest[]) =>
    setState((prev) => ({ ...prev, microQuests: [...quests, ...prev.microQuests] }));

  const handlePublishTaskPackage = (pkg: TaskPackage | TaskPackage[]) => {
    const list = Array.isArray(pkg) ? pkg : [pkg];
    const now = new Date().toTimeString().slice(0, 5);
    setState((prev) => {
      const curStudent = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
      const forMyClass = list.find((p) => p.classId === curStudent?.classId);
      const nextFriends = forMyClass
        ? prev.friends.map((f) =>
            f.role === 'teacher'
              ? {
                  ...f,
                  unread: f.unread + 1,
                  messages: [
                    ...f.messages,
                    {
                      id: `pm-pub-${Date.now()}`,
                      sender: 'peer' as const,
                      text: `【新${forMyClass.category}发布】《${forMyClass.title}》（共 ${forMyClass.questions.length} 题，${forMyClass.deadline} 截止）已下发至${forMyClass.className || '本班'}，请按时完成。`,
                      time: now,
                    },
                  ],
                }
              : f
          )
        : prev.friends;
      return {
        ...prev,
        taskPackages: [...list, ...(prev.taskPackages || [])],
        friends: nextFriends,
      };
    });
  };

  const handleSaveTaskAnswer = (packageId: string, questionId: string, answer: string | number) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? { ...pkg, studentAnswers: { ...(pkg.studentAnswers || {}), [questionId]: answer } }
          : pkg
      ),
    }));

  const handleSaveTaskAttachment = (packageId: string, questionId: string, images: string[]) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? { ...pkg, studentAttachments: { ...(pkg.studentAttachments || {}), [questionId]: images } }
          : pkg
      ),
    }));

  const handleSubmitTaskPackage = (packageId: string) => {
    const now = new Date().toTimeString().slice(0, 5);
    setState((prev) => {
      const curStudent = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
      return {
        ...prev,
        taskPackages: (prev.taskPackages || []).map((pkg) => {
          if (pkg.id !== packageId) return pkg;
          const ans = pkg.studentAnswers || {};
          const atts = pkg.studentAttachments || {};
          const shortQs = pkg.questions.filter((q) => q.kind === 'short');
          const shortTexts = shortQs
            .map((q) => (typeof ans[q.id] === 'string' ? ans[q.id] : ''))
            .filter(Boolean)
            .join('；');
          const allImgs = shortQs.flatMap((q) => atts[q.id] || []);
          const hasShortOrImg = shortQs.length > 0 && (allImgs.length > 0 || shortTexts.length > 0);
          const aiScore = Math.min(96, 78 + Object.keys(ans).length * 4 + (allImgs.length > 0 ? 4 : 0));
          const newRecord = {
            id: `tcs-stu-${Date.now()}`,
            studentId: curStudent.id,
            studentName: curStudent.name,
            studentNo: curStudent.studentNo,
            submittedAt: formatYMDHM(),
            answers: { ...ans },
            shortAnswerText: shortTexts || undefined,
            attachmentImages: allImgs.length > 0 ? allImgs : undefined,
            aiScore,
            aiNote: hasShortOrImg
              ? '客观题已自动批阅；简答题及上传图片已由 AI 完成初审并给出建议分。'
              : '客观题与填空题已由 AI 自动核对完毕。',
            aiConfidence: hasShortOrImg ? ('uncertain' as const) : ('high' as const),
            uncertainReason: hasShortOrImg
              ? allImgs.length > 0
                ? '包含拍照上传的手写解题图，AI 对局部公式化简步骤把握度一般，请老师过目确认。'
                : '简答题表述较精炼，AI 建议老师复核推导细节是否给满分。'
              : undefined,
            reviewStatus: hasShortOrImg ? ('needs_teacher' as const) : ('ai_passed' as const),
          };
          const existing = (pkg.classSubmissions || []).filter((s) => s.studentId !== curStudent.id);
          return {
            ...pkg,
            submitted: true,
            submittedAt: formatYMDHM(),
            classSubmissions: [newRecord, ...existing],
          };
        }),
      };
    });
  };

  const handleReviewTaskSubmission = (
    packageId: string,
    submissionId: string,
    reviewStatus: 'teacher_confirmed' | 'needs_revision',
    teacherScore?: number,
    teacherComment?: string
  ) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? {
              ...pkg,
              classSubmissions: (pkg.classSubmissions || []).map((sub) =>
                sub.id === submissionId
                  ? {
                      ...sub,
                      reviewStatus,
                      teacherScore: teacherScore ?? sub.aiScore,
                      teacherComment: teacherComment ?? sub.teacherComment,
                    }
                  : sub
              ),
            }
          : pkg
      ),
    }));

  const handleBatchConfirmAIReview = (packageId: string) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? {
              ...pkg,
              classSubmissions: (pkg.classSubmissions || []).map((sub) =>
                sub.reviewStatus === 'needs_teacher' || sub.reviewStatus === 'ai_passed'
                  ? { ...sub, reviewStatus: 'teacher_confirmed', teacherScore: sub.teacherScore ?? sub.aiScore }
                  : sub
              ),
            }
          : pkg
      ),
    }));

  const handleSaveExtensionAnswer = (packageId: string, extKey: string, answer: string) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? { ...pkg, extensionAnswers: { ...(pkg.extensionAnswers || {}), [extKey]: answer } }
          : pkg
      ),
    }));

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
      uploadedAt: formatYMD(),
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
          createdAt: formatYMDHM(),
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
                  time: formatYMDHM(),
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
    setState((prev) => {
      const targetThread = prev.teacherInbox.find((t) => t.id === threadId);
      const isCurrentStudent = targetThread && targetThread.studentId === prev.currentStudentId;
      return {
        ...prev,
        teacherInbox: prev.teacherInbox.map((t) =>
          t.id === threadId
            ? {
                ...t,
                unread: 0,
                unreplied: false,
                messages: [...t.messages, { id: `tm-${Date.now()}`, sender: 'teacher', text, time: now }],
              }
            : t
        ),
        friends: isCurrentStudent
          ? prev.friends.map((f) =>
              f.role === 'teacher'
                ? {
                    ...f,
                    unread: (f.unread || 0) + 1,
                    messages: [
                      ...f.messages,
                      { id: `fm-${Date.now()}`, sender: 'peer', text, time: now },
                    ],
                  }
                : f
            )
          : prev.friends,
      };
    });
  };

  const handleMarkNoticeRead = (noticeId: string) =>
    setState((prev) => ({ ...prev, systemNotices: prev.systemNotices.map((n) => (n.id === noticeId ? { ...n, unread: false } : n)) }));

  const handleExportReport = async () => {
    setReportModal({ open: true, loading: true, content: '', copied: false });
    const md = await generateTeacherReport('mastery', state);
    setReportModal({ open: true, loading: false, content: md, copied: false });
  };

  const handleGrantClassResource = (resourceId: string, classId: string, enabled: boolean) =>
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === resourceId ? changeGrant(r, 'class', classId, enabled) : r)),
    }));

  const personalState = useMemo(() => ({ ...state, resources: state.resources.filter(inMyLibrary) }), [state]);
  const studentSharedProps = {
    state: {
      ...state,
      resources: state.resources.filter(
        (r) =>
          inMyLibrary(r) &&
          sharedWith(
            r,
            'class',
            (state.students.find((s) => s.id === state.currentStudentId) ?? state.students[0])?.classId ?? ''
          )
      ),
    },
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
            createdAt: formatYMDHM(),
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
      setState((prev) => {
        const targetFriend = prev.friends.find((f) => f.id === threadId);
        const isToTeacher = targetFriend?.role === 'teacher';
        return {
          ...prev,
          friends: prev.friends.map((f) =>
            f.id === threadId
              ? { ...f, unread: 0, messages: [...f.messages, { id: `pm-${Date.now()}`, sender: 'me', text, time: now }] }
              : f
          ),
          teacherInbox: isToTeacher
            ? prev.teacherInbox.map((t) =>
                t.studentId === prev.currentStudentId
                  ? {
                      ...t,
                      unread: (t.unread || 0) + 1,
                      unreplied: true,
                      messages: [
                        ...t.messages,
                        { id: `tm-stu-${Date.now()}`, sender: 'student', text, time: now },
                      ],
                    }
                  : t
              )
            : prev.teacherInbox,
        };
      });
    },
    onMarkNoticeRead: handleMarkNoticeRead,
    onSaveTaskAnswer: handleSaveTaskAnswer,
    onSaveTaskAttachment: handleSaveTaskAttachment,
    onSubmitTaskPackage: handleSubmitTaskPackage,
    onSaveExtensionAnswer: handleSaveExtensionAnswer,
  };

  /* ---------- Two-Way Live Classroom Actions (Teacher ↔ Student Real-Time Sync) ---------- */
  const buildStandbySession = (prev: AppState, classId?: string): LiveClassSession => {
    const curStu = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
    const cls =
      prev.classes.find((c) => c.id === (classId || curStu?.classId)) || prev.classes[0];
    const cleanLesson = cls.nextLesson.includes('·')
      ? cls.nextLesson.split('·').slice(1).join('·').trim()
      : cls.nextLesson;
    return {
      active: false,
      classId: cls.id,
      className: cls.name,
      courseName: prev.opsConfig.courseTitle,
      lessonTitle: cleanLesson,
      room: cls.room,
      startedAtMs: Date.now(),
      checkinCode: '4829',
      checkinOpen: false,
      presentIds: [] as string[],
      lateRequestIds: [] as string[],
      raisedHandIds: [] as string[],
      approvedRushIds: [] as string[],
      studentNoteSaved: false,
      activePoll: null,
      paceVotes: {} as Record<string, 'good' | 'slow'>,
      doubts: [
        {
          id: 'ld-seed-1',
          studentId: 'stu-03',
          studentName: '周书瑶',
          text: '求时间常数时，受控源的控制量支路需要一起保留吗？',
          time: '2 分钟前',
          upvoterIds: ['stu-03', 'stu-07', 'stu-10'],
          resolved: false,
        },
        {
          id: 'ld-seed-2',
          studentId: 'stu-02',
          studentName: '沈知行',
          text: '示波器测 63.2% 稳态点时波形底噪抖动，光标怎么对齐更准？',
          time: '5 分钟前',
          upvoterIds: ['stu-02', 'stu-07'],
          resolved: false,
        },
      ],
      currentRollCall: null,
      rollHistory: [],
    };
  };

  const buildRecapFromSession = (prev: AppState, sess: LiveClassSession): LessonRecapRecord => {
    const classStudents = prev.students.filter((s) => s.classId === sess.classId);
    const elapsedMin = Math.max(1, Math.round((Date.now() - sess.startedAtMs) / 60000));
    const goodCount = Object.values(sess.paceVotes || {}).filter((v) => v === 'good').length;
    const slowCount = Object.values(sess.paceVotes || {}).filter((v) => v === 'slow').length;
    const paceGoodPct =
      goodCount + slowCount > 0 ? Math.round((goodCount / (goodCount + slowCount)) * 100) : 88;

    let pollSummary: LessonRecapRecord['pollSummary'] = undefined;
    if (sess.activePoll) {
      const poll = sess.activePoll;
      if (poll.kind === 'free_text' || (poll.responses && poll.responses.length > 0)) {
        const resps = poll.responses || [];
        pollSummary = {
          question: poll.question,
          answeredCount: resps.length,
          topOptionLabel: `已收 ${resps.length} 份自由作答`,
          studentResponses: resps.map((r) => ({
            studentId: r.studentId,
            studentName: r.studentName,
            answerLabel: r.text,
          })),
        };
      } else {
        const entries = Object.entries(poll.votes || {});
        const studentResponses = entries.map(([sid, optId]) => {
          const st = prev.students.find((s) => s.id === sid);
          const opt = poll.options.find((o) => o.id === optId);
          return {
            studentId: sid,
            studentName: st?.name || '同学',
            answerLabel: opt?.label || optId || '',
          };
        });
        const counts = poll.options.map((o) => ({
          label: o.label,
          cnt: entries.filter(([, v]) => v === o.id).length,
        }));
        counts.sort((a, b) => b.cnt - a.cnt);
        const top = counts[0];
        pollSummary = {
          question: poll.question,
          answeredCount: entries.length,
          topOptionLabel: top ? `${top.label}（${top.cnt} 人）` : '暂无作答',
          studentResponses,
        };
      }
    }

    const nowStamp = formatYMDHM();
    const aiRecap = sess.aiRecapDraft || {
      generatedAt: nowStamp,
      highlights: `本堂实到 ${sess.presentIds.length}/${classStudents.length} 人，课堂同频度 ${paceGoodPct}%；累计完成 ${sess.rollHistory.length} 人次课堂互动加分记录。`,
      painPoints:
        sess.doubts.length > 0
          ? `课堂集中疑问聚焦于「${sess.doubts[0].text.slice(0, 22)}…」（共 ${sess.doubts[0].upvoterIds.length} 人同问）。`
          : '课堂节奏平稳，未出现集中卡点疑问。',
      nextAdvice: `建议下课后基于本堂高频互动点下发 3~4 题「课后巩固」练习，并在下节课前用 3 分钟快速回顾易混边界。`,
    };

    return {
      id: `recap-live-${sess.classId}-${new Date().toISOString().slice(0, 10)}`,
      classId: sess.classId,
      className: sess.className,
      courseName: sess.courseName,
      lessonTitle: sess.lessonTitle,
      lessonType: /实验/.test(sess.lessonTitle)
        ? '实验课'
        : /复习/.test(sess.lessonTitle)
        ? '复习课'
        : /习题/.test(sess.lessonTitle)
        ? '习题课'
        : '新授课',
      dateLabel: nowStamp,
      durationLabel: `${Math.min(45, elapsedMin)} 分钟`,
      room: sess.room,
      presentCount: sess.presentIds.length,
      totalCount: classStudents.length,
      paceGoodPct,
      materialCount: prev.resources.filter(
        (r) =>
          (r.lessonTitle && sess.lessonTitle && r.lessonTitle.includes(sess.lessonTitle.slice(0, 4))) ||
          r.grants?.some((g) => g.kind === 'class' && g.target === sess.classId)
      ).length,
      interactionRecords: sess.rollHistory.map((r) => ({
        studentId: r.studentId,
        studentName: r.studentName,
        modeLabel: r.mode === 'rush' ? '抢答' : r.mode === 'direct' ? '点名互动' : '随机互动',
        tag: r.tag,
        bonusPoints: r.bonusPoints ?? 0,
      })),
      pollSummary,
      doubtsSummary: sess.doubts.map((d) => ({
        id: d.id,
        studentName: d.studentName,
        text: d.text,
        upvotes: d.upvoterIds.length,
        resolved: d.resolved,
      })),
      aiRecap,
    };
  };

  const liveActions: LiveClassActions = {
    startClass: (classId: string) => {
      setState((prev) => {
        if (prev.liveSession?.active && prev.liveSession.classId === classId) return prev;
        const cls = prev.classes.find((c) => c.id === classId) || prev.classes[0];
        const classStudents = prev.students.filter((s) => s.classId === cls.id);
        const existingCur = prev.students.find((s) => s.id === prev.currentStudentId);
        const matchedStudentId =
          existingCur && existingCur.classId === cls.id
            ? existingCur.id
            : classStudents[0]?.id || prev.currentStudentId;

        // 35人规模班级：默认 31 人已签，留当前学生（林清晏）与另外 3 名同学未签以便真实演示签到/补签
        const seedPresent = classStudents
          .filter((s, idx) => s.id !== matchedStudentId && idx !== 4 && idx !== 11 && idx !== 19)
          .map((s) => s.id);
        const seedPace: Record<string, 'good' | 'slow'> = {};
        classStudents
          .filter((s) => s.id !== matchedStudentId)
          .forEach((s, idx) => {
            seedPace[s.id] = idx % 8 === 3 ? 'slow' : 'good';
          });
        const prevSameClass = prev.liveSession && prev.liveSession.classId === cls.id ? prev.liveSession : null;
        if (prevSameClass?.paceVotes[matchedStudentId]) {
          seedPace[matchedStudentId] = prevSameClass.paceVotes[matchedStudentId];
        }
        const cleanLesson = cls.nextLesson.includes('·')
          ? cls.nextLesson.split('·').slice(1).join('·').trim()
          : cls.nextLesson;
        return {
          ...prev,
          currentStudentId: matchedStudentId,
          liveSession: {
            active: true,
            classId: cls.id,
            className: cls.name,
            courseName: prev.opsConfig.courseTitle,
            lessonTitle: cleanLesson,
            room: cls.room,
            startedAtMs: Date.now(),
            checkinCode: String(1000 + Math.floor(Math.random() * 9000)),
            checkinOpen: true,
            presentIds: seedPresent,
            lateRequestIds: [],
            raisedHandIds: prevSameClass?.raisedHandIds || ['stu-03'],
            approvedRushIds: prevSameClass?.approvedRushIds || [],
            activePoll: null,
            paceVotes: seedPace,
            doubts:
              prevSameClass && prevSameClass.doubts.length > 0
                ? prevSameClass.doubts
                : buildStandbySession(prev, cls.id).doubts,
            currentRollCall: null,
            rollHistory: [],
          },
        };
      });
    },
    endClass: () => {
      let created: LessonRecapRecord | null = null;
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const recap = buildRecapFromSession(prev, prev.liveSession);
        created = recap;
        const others = (prev.lessonRecaps || []).filter((r) => r.id !== recap.id);
        return {
          ...prev,
          lessonRecaps: [recap, ...others],
          liveSession: { ...prev.liveSession, active: false, checkinOpen: false },
        };
      });
      return created;
    },
    saveRecapSnapshot: () => {
      let saved: LessonRecapRecord | null = null;
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const recap = buildRecapFromSession(prev, prev.liveSession);
        saved = recap;
        const others = (prev.lessonRecaps || []).filter((r) => r.id !== recap.id);
        return {
          ...prev,
          lessonRecaps: [recap, ...others],
        };
      });
      return saved;
    },
    generateAIRecap: (recapId?: string) => {
      const nowStamp = formatYMDHM();
      setState((prev) => {
        if (recapId) {
          return {
            ...prev,
            lessonRecaps: (prev.lessonRecaps || []).map((r) => {
              if (r.id !== recapId) return r;
              return {
                ...r,
                aiRecap: {
                  generatedAt: nowStamp,
                  highlights: `本堂到课 ${r.presentCount}/${r.totalCount} 人，同频度 ${r.paceGoodPct}%；${
                    r.interactionRecords.length > 0
                      ? `${r.interactionRecords.map((x) => x.studentName).slice(0, 3).join('、')}等同学积极抢答获加分`
                      : '课堂推进有序'
                  }${r.pollSummary ? `，快答已收集 ${r.pollSummary.answeredCount} 份反馈` : ''}。`,
                  painPoints:
                    r.doubtsSummary.length > 0
                      ? `学生主要困惑集中在「${r.doubtsSummary[0].text.slice(0, 24)}…」（${r.doubtsSummary[0].upvotes} 人同问），部分同学对耦合支路边界仍需强化。`
                      : '本讲基础概念吸收良好，个别同学需加强多步骤推导熟练度。',
                  nextAdvice: `建议下发 3~4 题「课后巩固」专项作业，下节课前花 3 分钟结合典型错例快速复盘。`,
                },
              };
            }),
          };
        }
        if (!prev.liveSession) return prev;
        const sess = prev.liveSession;
        const total = prev.students.filter((s) => s.classId === sess.classId).length;
        const goodCount = Object.values(sess.paceVotes || {}).filter((v) => v === 'good').length;
        const slowCount = Object.values(sess.paceVotes || {}).filter((v) => v === 'slow').length;
        const pct = goodCount + slowCount > 0 ? Math.round((goodCount / (goodCount + slowCount)) * 100) : 88;
        const pollCnt = sess.activePoll ? Object.keys(sess.activePoll.votes).length : 0;
        const draft = {
          generatedAt: nowStamp,
          highlights: `本堂实到 ${sess.presentIds.length}/${total} 人，课堂同频度 ${pct}%；已完成 ${sess.rollHistory.length} 人次课堂互动${pollCnt > 0 ? `，快答实时回收 ${pollCnt} 份学生提交` : ''}。`,
          painPoints:
            sess.doubts.length > 0
              ? `高频疑问集中在「${sess.doubts[0].text.slice(0, 24)}…」（${sess.doubts[0].upvoterIds.length} 人同问）${slowCount > 2 ? `，且有 ${slowCount} 名同学希望放慢推导节奏` : ''}。`
              : '课堂整体吸收顺畅，建议重点检验换路与受控源边界应用。',
          nextAdvice: `已归档本节学情快照；建议下课时直接生成 4 题「课后巩固」推送给 ${sess.className}。`,
        };
        const updatedSess = { ...sess, aiRecapDraft: draft };
        const recap = buildRecapFromSession(prev, updatedSess);
        const others = (prev.lessonRecaps || []).filter((r) => r.id !== recap.id);
        return {
          ...prev,
          liveSession: updatedSess,
          lessonRecaps: [recap, ...others],
        };
      });
    },
    refreshCheckinCode: () => {
      const nextCode = String(1000 + Math.floor(Math.random() * 9000));
      setState((prev) =>
        prev.liveSession
          ? { ...prev, liveSession: { ...prev.liveSession, checkinCode: nextCode, checkinOpen: true } }
          : prev
      );
    },
    toggleCheckinOpen: () => {
      setState((prev) =>
        prev.liveSession
          ? { ...prev, liveSession: { ...prev.liveSession, checkinOpen: !prev.liveSession.checkinOpen } }
          : prev
      );
    },
    toggleStudentPresent: (studentId: string) => {
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const exists = prev.liveSession.presentIds.includes(studentId);
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            presentIds: exists
              ? prev.liveSession.presentIds.filter((id) => id !== studentId)
              : [...prev.liveSession.presentIds, studentId],
            lateRequestIds: (prev.liveSession.lateRequestIds || []).filter((id) => id !== studentId),
          },
        };
      });
    },
    studentCheckin: (code: string) => {
      const sess = state.liveSession;
      if (!sess || !sess.active) return { ok: false, reason: '老师尚未开始上课签到' };
      if (!sess.checkinOpen) return { ok: false, reason: '签到已收口，可点击下方申请补签' };
      if (code.trim() !== sess.checkinCode) return { ok: false, reason: '口令不对，请核对四位数字' };
      setState((prev) => {
        if (!prev.liveSession) return prev;
        if (prev.liveSession.presentIds.includes(prev.currentStudentId)) return prev;
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            presentIds: [...prev.liveSession.presentIds, prev.currentStudentId],
            lateRequestIds: (prev.liveSession.lateRequestIds || []).filter((id) => id !== prev.currentStudentId),
          },
        };
      });
      return { ok: true };
    },
    studentRequestLateCheckin: () => {
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const cur = sess.lateRequestIds || [];
        if (cur.includes(prev.currentStudentId)) return prev;
        return {
          ...prev,
          liveSession: {
            ...sess,
            lateRequestIds: [...cur, prev.currentStudentId],
          },
        };
      });
    },
    studentToggleRaiseHand: () => {
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const cur = sess.raisedHandIds || [];
        const has = cur.includes(prev.currentStudentId);
        return {
          ...prev,
          liveSession: {
            ...sess,
            raisedHandIds: has
              ? cur.filter((id) => id !== prev.currentStudentId)
              : [prev.currentStudentId, ...cur],
            approvedRushIds: has
              ? (sess.approvedRushIds || []).filter((id) => id !== prev.currentStudentId)
              : sess.approvedRushIds || [],
          },
        };
      });
    },
    approveStudentRush: (studentId: string) => {
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const target = prev.students.find((s) => s.id === studentId);
        if (!target) return prev;
        const rec = {
          id: `rc-rush-${Date.now()}`,
          studentId: target.id,
          studentName: target.name,
          time: now,
          mode: 'rush' as const,
          approvalStatus: 'approved' as const,
          acknowledged: true,
        };
        const approvedSet = new Set([...(sess.approvedRushIds || []), studentId]);
        return {
          ...prev,
          liveSession: {
            ...sess,
            raisedHandIds: (sess.raisedHandIds || []).filter((id) => id !== studentId),
            approvedRushIds: Array.from(approvedSet),
            currentRollCall: rec,
            rollHistory: [rec, ...sess.rollHistory.filter((r) => r.id !== rec.id)].slice(0, 20),
          },
        };
      });
    },
    pushPoll: (question: string, options?: string[]) => {
      const now = new Date().toTimeString().slice(0, 5);
      const cleanQ = question.trim();
      if (!cleanQ) return;
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const isChoice = Array.isArray(options) && options.length > 0;
        const peers = prev.students
          .filter((s) => s.classId === prev.liveSession!.classId && s.id !== prev.currentStudentId)
          .slice(0, 14);

        if (isChoice) {
          const opts = options!.map((label, idx) => ({ id: `opt-${idx}`, label }));
          const peerVotes: Record<string, string> = {};
          peers.forEach((s, idx) => {
            peerVotes[s.id] = opts[idx % 4 === 0 ? 1 : idx % 7 === 0 ? Math.min(2, opts.length - 1) : 0].id;
          });
          return {
            ...prev,
            liveSession: {
              ...prev.liveSession,
              activePoll: {
                id: `poll-${Date.now()}`,
                question: cleanQ,
                kind: 'choice',
                options: opts,
                active: true,
                sentAt: now,
                votes: peerVotes,
                responses: [],
              },
            },
          };
        }

        const sampleFreeAnswers = [
          '受控源表征的是电路内部的耦合控制关系，并非外部独立激励，所以求等效电阻时只能将独立源置零，保留受控源并在端口外加测试电源 u_0，通过求解伏安比 u_0/i_0 得到 R_eq。',
          '独立源置零（电压源短路、电流源开路），受控源必须保留原支路，再外加测试激励求端口比值。',
          '因为电容储存的电场能量有限，端电压 u_C 不能突变；但在 0+ 换路瞬间回路拓扑改变，电阻支路重新分压，所以电容电流 i_C = C·du_C/dt 可以瞬间跃变。',
          '外加测试电源法最稳妥，特别遇到无独立源单口网络时，开路电压和短路电流都是 0，只有外加测试源才能算出真实的等效阻值（甚至可能出现负阻）。',
          '先标清关联参考方向，再保留控制量支路列 KCL/KVL 方程，不然很容易算反负号。',
          '串联谐振时感抗与容抗数值相等、相位相反，二者压降互相抵消，总阻抗达到最小值 R，电流剧增，所以电感和电容两端的电压有效值都会放大为电源电压的 Q 倍。',
          '我理解的是：独立源像电池可以拆掉，受控源像内部齿轮联动拆不掉，所以必须带入端口方程一起消元。',
          '步骤：1）所有独立源置零；2）保留受控源及其控制量支路；3）端口施加测试电压 U_0 或电流 I_0；4）列写节点或网孔方程消去控制量，最终求 R_eq = U_0 / I_0。',
          '先判断稳态初值 u_C(0-)，由换路定则得 u_C(0+)，把电容画成恒压源代入 0+ 电路就能直接解出初始电流。',
          '纯电感和纯电容一个周期内前半周期从电源吸能、后半周期把等量能量回馈给电源，所以平均有功功率严格为零，只存在无功功率交换。',
          '注意控制量支路不要在化简时误合并，保留原支路变量才好代换。',
          '我觉得用开路电压除以短路电流在有独立源时挺快，但如果出现零比零就必须改用外加测试电源法。',
          '换路定则只约束电容电压和电感电流连续，其他支路电流和电阻电压都可以突变。',
          '实验时探头地线共地，采样电阻要放接地端，否则会直接把电容支路短接掉。',
        ];
        const responses = peers.map((s, idx) => ({
          studentId: s.id,
          studentName: s.name,
          text: sampleFreeAnswers[idx % sampleFreeAnswers.length],
          time: now,
        }));
        const peerVotes: Record<string, string> = {};
        responses.forEach((r) => {
          peerVotes[r.studentId] = r.text;
        });

        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            activePoll: {
              id: `poll-${Date.now()}`,
              question: cleanQ,
              kind: 'free_text',
              options: [],
              active: true,
              sentAt: now,
              votes: peerVotes,
              responses,
            },
          },
        };
      });
    },
    closePoll: () => {
      setState((prev) =>
        prev.liveSession?.activePoll
          ? {
              ...prev,
              liveSession: {
                ...prev.liveSession,
                activePoll: { ...prev.liveSession.activePoll, active: false },
              },
            }
          : prev
      );
    },
    studentVotePoll: (optionId: string) => {
      setState((prev) => {
        if (!prev.liveSession?.activePoll) return prev;
        const restVotes = { ...prev.liveSession.activePoll.votes };
        delete restVotes[prev.currentStudentId];
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            activePoll: {
              ...prev.liveSession.activePoll,
              votes: {
                [prev.currentStudentId]: optionId,
                ...restVotes,
              },
            },
          },
        };
      });
    },
    studentSubmitQuickAnswer: (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => {
        if (!prev.liveSession?.activePoll) return prev;
        const me = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
        const existing = prev.liveSession.activePoll.responses || [];
        const restResponses = existing.filter((r) => r.studentId !== me.id);
        const restVotes = { ...prev.liveSession.activePoll.votes };
        delete restVotes[me.id];
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            activePoll: {
              ...prev.liveSession.activePoll,
              kind: 'free_text',
              votes: { [me.id]: clean, ...restVotes },
              responses: [
                { studentId: me.id, studentName: me.name, text: clean, time: now },
                ...restResponses,
              ],
            },
          },
        };
      });
    },
    awardQuickAnswerBonus: (studentId: string, delta = 1) => {
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => {
        if (!prev.liveSession?.activePoll) return prev;
        const responses = (prev.liveSession.activePoll.responses || []).map((r) => {
          if (r.studentId !== studentId) return r;
          const nextBonus = (r.bonusAwarded || 0) > 0 ? 0 : delta;
          return { ...r, bonusAwarded: nextBonus };
        });
        const targetResp = (prev.liveSession.activePoll.responses || []).find((r) => r.studentId === studentId);
        const diff = (targetResp?.bonusAwarded || 0) > 0 ? -(targetResp?.bonusAwarded || 0) : delta;
        const nextStudents = prev.students.map((st) => {
          if (st.id !== studentId) return st;
          const curGb = computeStudentGradeBreakdown(st);
          const nextGb = computeStudentGradeBreakdown(st, Math.max(0, curGb.classroomBonus + diff));
          const evId = `ev-qa-${prev.liveSession?.activePoll?.id}-${studentId}`;
          const restLogs = st.evidenceLogs.filter((e) => e.id !== evId);
          return {
            ...st,
            points: Math.max(0, st.points + diff * 10),
            predictedGrade: nextGb.finalRegularScore,
            gradeBreakdown: nextGb,
            evidenceLogs:
              diff > 0
                ? [
                    {
                      id: evId,
                      date: formatYMDHM(),
                      sourceType: '课堂' as const,
                      title: `随堂快答精选 +${diff} 分`,
                      excerpt: targetResp?.text.slice(0, 36) || '随堂自由快答准确',
                      bonusDelta: diff,
                    },
                    ...restLogs,
                  ]
                : restLogs,
          };
        });
        return {
          ...prev,
          students: nextStudents,
          liveSession: {
            ...prev.liveSession,
            activePoll: {
              ...prev.liveSession.activePoll,
              responses,
            },
          },
        };
      });
    },
    studentVotePace: (pace: 'good' | 'slow') => {
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        return {
          ...prev,
          liveSession: {
            ...sess,
            paceVotes: {
              ...sess.paceVotes,
              [prev.currentStudentId]: pace,
            },
          },
        };
      });
    },
    studentSubmitDoubt: (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const me = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
        return {
          ...prev,
          liveSession: {
            ...sess,
            doubts: [
              {
                id: `ld-${Date.now()}`,
                studentId: me.id,
                studentName: me.name,
                text: clean,
                time: '刚刚',
                upvoterIds: [me.id],
                resolved: false,
              },
              ...sess.doubts,
            ],
          },
        };
      });
    },
    studentUpvoteDoubt: (doubtId: string) => {
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        return {
          ...prev,
          liveSession: {
            ...sess,
            doubts: sess.doubts.map((d) => {
              if (d.id !== doubtId) return d;
              const has = d.upvoterIds.includes(prev.currentStudentId);
              return {
                ...d,
                upvoterIds: has
                  ? d.upvoterIds.filter((id) => id !== prev.currentStudentId)
                  : [...d.upvoterIds, prev.currentStudentId],
              };
            }),
          },
        };
      });
    },
    resolveDoubt: (doubtId: string) => {
      setState((prev) => {
        if (!prev.liveSession) return prev;
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            doubts: prev.liveSession.doubts.map((d) =>
              d.id === doubtId ? { ...d, resolved: !d.resolved } : d
            ),
          },
        };
      });
    },
    rollCallStudent: (studentId: string, mode: 'random' | 'direct' | 'rush' = 'direct') => {
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const target = prev.students.find((s) => s.id === studentId);
        if (!target) return prev;
        const rec = {
          id: `rc-${Date.now()}`,
          studentId: target.id,
          studentName: target.name,
          time: now,
          mode,
          approvalStatus: mode === 'rush' ? ('approved' as const) : undefined,
          acknowledged: mode === 'rush',
        };
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            raisedHandIds: (prev.liveSession.raisedHandIds || []).filter((id) => id !== studentId),
            currentRollCall: rec,
            rollHistory: [rec, ...prev.liveSession.rollHistory].slice(0, 20),
          },
        };
      });
    },
    evaluateRollCall: (recordId: string, payload: { tag?: RollCallEvalTag; bonusPoints?: number }) => {
      const now = new Date().toTimeString().slice(0, 5);
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const targetRec =
          prev.liveSession.currentRollCall?.id === recordId
            ? prev.liveSession.currentRollCall
            : prev.liveSession.rollHistory.find((r) => r.id === recordId);
        if (!targetRec) return prev;

        const prevBonus = targetRec.bonusPoints ?? 0;
        const nextTag = payload.tag !== undefined ? payload.tag : targetRec.tag;
        const nextBonus = payload.bonusPoints !== undefined ? payload.bonusPoints : prevBonus;
        const bonusDiff = nextBonus - prevBonus;

        const updatedRec = {
          ...targetRec,
          tag: nextTag,
          bonusPoints: nextBonus,
        };

        const nextStudents =
          bonusDiff !== 0 || payload.tag
            ? prev.students.map((st) => {
                if (st.id !== targetRec.studentId) return st;
                const curGb = computeStudentGradeBreakdown(st);
                const totalBonus = Math.max(0, curGb.classroomBonus + bonusDiff);
                const nextGb = computeStudentGradeBreakdown(st, totalBonus);
                const logEntry = {
                  id: `ev-live-${recordId}`,
                  date: formatYMDHM(),
                  sourceType: '课堂' as const,
                  title: `课堂互动${nextBonus > 0 ? ` +${nextBonus} 分` : ''}${nextTag ? ` · ${nextTag}` : ''}`,
                  excerpt: `${prev.liveSession?.lessonTitle || '本堂课'}互动表现记录`,
                  bonusDelta: nextBonus,
                };
                const filteredLogs = st.evidenceLogs.filter((e) => e.id !== logEntry.id);
                return {
                  ...st,
                  points: Math.max(0, st.points + bonusDiff * 10),
                  predictedGrade: nextGb.finalRegularScore,
                  gradeBreakdown: nextGb,
                  evidenceLogs: [logEntry, ...filteredLogs],
                };
              })
            : prev.students;

        return {
          ...prev,
          students: nextStudents,
          liveSession: {
            ...prev.liveSession,
            currentRollCall:
              prev.liveSession.currentRollCall?.id === recordId ? updatedRec : prev.liveSession.currentRollCall,
            rollHistory: prev.liveSession.rollHistory.map((r) => (r.id === recordId ? updatedRec : r)),
          },
        };
      });
    },
    tagRollCall: (recordId: string, tag: '流畅' | '需引导') => {
      setState((prev) => {
        if (!prev.liveSession) return prev;
        const current =
          prev.liveSession.currentRollCall?.id === recordId
            ? { ...prev.liveSession.currentRollCall, tag }
            : prev.liveSession.currentRollCall;
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            currentRollCall: current,
            rollHistory: prev.liveSession.rollHistory.map((r) => (r.id === recordId ? { ...r, tag } : r)),
          },
        };
      });
    },
    studentAckRollCall: () => {
      setState((prev) => {
        if (!prev.liveSession?.currentRollCall) return prev;
        if (prev.liveSession.currentRollCall.studentId !== prev.currentStudentId) return prev;
        const updated = { ...prev.liveSession.currentRollCall, acknowledged: true };
        return {
          ...prev,
          liveSession: {
            ...prev.liveSession,
            currentRollCall: updated,
            rollHistory: prev.liveSession.rollHistory.map((r) => (r.id === updated.id ? updated : r)),
          },
        };
      });
    },
    toggleStudentLessonNoteSaved: () => {
      setState((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        return {
          ...prev,
          liveSession: {
            ...sess,
            studentNoteSaved: !sess.studentNoteSaved,
          },
        };
      });
    },
    toggleRecapTakeawaySaved: (recapId: string) => {
      setState((prev) => ({
        ...prev,
        lessonRecaps: (prev.lessonRecaps || []).map((r) =>
          r.id === recapId ? { ...r, studentTakeawaySaved: !r.studentTakeawaySaved } : r
        ),
      }));
    },
  };

  function switchMobileRole(next: UserRole) {
    setRole(next);
    window.history.replaceState(window.history.state, '', `#${next}/mobile`);
  }

  /* ---------- DEFAULT ENTRY: BRAND PRODUCT SHOWCASE LANDING PAGE (IMAGE 3 + MELODIFY GLASS + PROMINENT LOGIN) ---------- */
  if (showLanding) {
    return (
      <ProductLandingPage
        onLogin={(nextRole, nextDevice) => {
          if (isMobileViewport || nextDevice === 'mobile') switchMobileRole(nextRole);
          else setRole(nextRole);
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
    const returnToLanding = () => {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      setShowLanding(true);
    };
    const phoneScreen =
      role === 'teacher' ? (
        <TeacherMobileApp
          state={personalState}
          framed={!isMobileViewport}
          onSwitchRole={() => switchMobileRole('student')}
          onBackToLanding={returnToLanding}
          onApproveDraft={handleApproveDraft}
          onReviewSubmission={handleReviewSubmission}
          onBatchApproveNormal={handleBatchApproveNormal}
          onToggleMountAI={handleToggleMountAI}
          onPublishQuests={handlePublishQuests}
          onPublishTaskPackage={handlePublishTaskPackage}
          onReviewTaskSubmission={handleReviewTaskSubmission}
          onBatchConfirmAIReview={handleBatchConfirmAIReview}
          onUploadResource={handleUploadResource}
          onGrantClassResource={handleGrantClassResource}
          onTriggerNudge={handleTriggerNudge}
          onReplyThread={handleReplyTeacherThread}
          onMarkNoticeRead={handleMarkNoticeRead}
          onCreatePlazaPost={handleCreatePlazaPost}
          onToggleLikePlazaPost={handleToggleLikePlazaPost}
          onReplyPlazaPost={handleReplyPlazaPost}
          liveActions={liveActions}
        />
      ) : (
        <StudentApp
          {...studentSharedProps}
          liveActions={liveActions}
          framed={!isMobileViewport}
          onSwitchRole={() => switchMobileRole('teacher')}
          onBackToLanding={returnToLanding}
        />
      );

    const mobileContent = (
      <MobileAppearance framed={!isMobileViewport} courseTitle={personalState.opsConfig.courseTitle}>
        {phoneScreen}
      </MobileAppearance>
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
          <div className="flex items-center gap-3 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={returnToLanding}
              className="text-left cursor-pointer hover:opacity-85 transition-opacity min-w-0 overflow-hidden"
              title="返回铃后产品宣传官网"
            >
              <AfterBellLockup
                size="sm"
                subtitle={`${state.opsConfig.courseTitle} · ${role === 'teacher' ? '教师端' : '学生端'}`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={returnToLanding}
              className="h-9 px-3.5 rounded-full specular-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe size={13} className="text-[var(--accent)]" />
              <span>产品官网</span>
            </button>

            <InlineThemeSwitcher />

            <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px] shrink-0">
              <button
                type="button"
                onClick={() => switchMobileRole('teacher')}
                className={`h-7 px-3 rounded-full whitespace-nowrap cursor-pointer transition-all ${
                  role === 'teacher'
                    ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                教师端
              </button>
              <button
                type="button"
                onClick={() => switchMobileRole('student')}
                className={`h-7 px-3 rounded-full whitespace-nowrap cursor-pointer transition-all ${
                  role === 'student'
                    ? 'segmented-thumb text-[var(--brand-ink)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                学生端
              </button>
            </div>

            <div className="h-9 p-1 rounded-full segmented-track flex items-center text-[12px] shrink-0">
              <button
                type="button"
                onClick={() => setDevice('web')}
                className="h-7 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Monitor size={13} />
                <span>网页端</span>
              </button>
              <span className="h-7 px-3 rounded-full specular-btn-primary font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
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
