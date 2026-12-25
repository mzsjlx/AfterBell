import { loadPage } from './components/loadPage';
import { circuitExamples } from './data/circuitExamples';
import { filesForLesson, summarizePoll, lessonId, paceOf, recapText, roundsOf } from './services/lesson';
import { analyzeArchive } from './services/progress';
import {applyMail} from './services/mailbox';
import { MobileAppearance } from './preferences';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canWrite, submitPaper, reviewPaper, batchReview, type Review, type BatchReview } from './services/taskSubmission';
import { INITIAL_STATE } from './data/initialData';
import {
  computeStudentGradeBreakdown,
  enrichTaskPackagesForLargeClasses,
  ensureRealisticClassRoster,
  INITIAL_LESSON_RECAPS,
} from './data/rosterGenerator';
import { changeGrant, inMyLibrary, migrateMaterials, sharedWith } from './services/materialLibrary';
import { formatYMDHM, normalizeAppStateDates } from './utils/dateFormat';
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
} from './types';
import { preGradeSubmission } from './services/aiService';
import { AtmosphericBackdrop } from './components/ui/AtmosphericBackdrop';

const STATE_KEY = 'afterbell_v4_app_state';

type UserRole = 'teacher' | 'student';

function currentRole(): UserRole {
  return /^#\/?teacher(?:\/|$)/i.test(window.location.hash) ? 'teacher' : 'student';
}

function currentLayout() {
  if (window.innerWidth < 768) return 'phone';
  if (window.innerWidth < 1024 || /\/mobile(?:\/|$)/i.test(window.location.hash)) return 'framed';
  return 'desktop';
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

        // Existing check-ins and lesson timestamps belong to this run, even after a long break.
        const upgradedLive = parsed.liveSession || null;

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
const TeacherMobileApp = loadPage(() => import('./components/teacher/TeacherMobileApp').then(m => m.TeacherMobileApp));
const StudentApp = loadPage(() => import('./components/student/StudentApp').then(m => m.StudentApp));

export default function App() {
  const [role, setRole] = useState<UserRole>(currentRole);
  const [layout, setLayout] = useState(currentLayout);
  const [state, setState] = useState<AppState>(loadState);

  useEffect(() => {
    const onResize = () => setLayout(currentLayout());
    const onHash = () => {
      setRole(currentRole());
      onResize();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const [saveFailed, setSaveFailed] = useState(false);
  const lastSaved = useRef('');
  const writeState = (next:AppState) => {
    try {
      const raw = JSON.stringify(next);
      if (lastSaved.current !== raw) localStorage.setItem(STATE_KEY, raw);
      lastSaved.current = raw;
      setSaveFailed(false);
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    }
  };
  useEffect(() => { writeState(state); }, [state]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STATE_KEY || !e.newValue || saveFailed) return;
      // Read the latest snapshot once, even when a fast typist queued multiple events.
      const latest = loadState();
      lastSaved.current = JSON.stringify(latest);
      setState(latest);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [saveFailed]);

  // A receipt or a move to the next paper requires a successful local write.
  function commitTask(id:string, update:(pkg:TaskPackage, studentId:string)=>TaskPackage|null) {
    const pkg=state.taskPackages.find(p=>p.id===id);
    const student=state.students.find(s=>s.id===state.currentStudentId)||state.students[0];
    if(!pkg||!student||saveFailed)return false;
    const changed=update(pkg,student.id);
    if(!changed)return false;
    const next={...state,taskPackages:state.taskPackages.map(p=>p===pkg?changed:p)};
    try {
      const current=localStorage.getItem(STATE_KEY);
      if(current && current!==lastSaved.current && JSON.stringify(loadState())!==lastSaved.current)return false;
    }catch{return false}
    if(!writeState(next))return false;
    setState(next);
    return true;
  }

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
    return persistChange((prev) => {
      if (!list.length || list.some(p =>
        !prev.classes.some(c => c.id === p.classId && c.name === p.className) ||
        prev.taskPackages.some(old => old.id === p.id) ||
        p.sourceMaterialIds?.some(id => !prev.resources.some(r => r.id === id))
      )) return prev;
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
        pkg.id === packageId && canWrite(pkg, prev.currentStudentId)
          ? { ...pkg, studentAnswers: { ...(pkg.studentAnswers || {}), [questionId]: answer } }
          : pkg
      ),
    }));

  const handleSaveTaskAttachment = (packageId: string, questionId: string, images: string[]) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId && canWrite(pkg, prev.currentStudentId)
          ? { ...pkg, studentAttachments: { ...(pkg.studentAttachments || {}), [questionId]: images } }
          : pkg
      ),
    }));

  const handleSubmitTaskPackage = (id: string) => commitTask(id, (pkg, studentId) =>
    submitPaper(pkg, state.students.find(s=>s.id===studentId)!)
  );
  const handleReviewTaskSubmission:Review = (id, subId, status, score, comment) =>
    commitTask(id, (pkg, studentId) => reviewPaper(pkg, studentId, subId, status, score, comment));
  const handleBatchConfirmAIReview:BatchReview = (id, ids) => commitTask(id, pkg=>batchReview(pkg, ids));

  const handleSaveExtensionAnswer = (packageId: string, extKey: string, answer: string) =>
    setState((prev) => ({
      ...prev,
      taskPackages: (prev.taskPackages || []).map((pkg) =>
        pkg.id === packageId
          ? { ...pkg, extensionAnswers: { ...(pkg.extensionAnswers || {}), [extKey]: answer } }
          : pkg
      ),
    }));

  const handleToggleMountAI = (id: string, mounted: boolean) =>
    setState((prev) => ({ ...prev, resources: prev.resources.map((r) => (r.id === id ? { ...r, mountedToAI: mounted } : r)) }));

  const handleUploadResource = (file: ResourceFile) =>
    setState((prev) => ({ ...prev, resources: [file, ...prev.resources] }));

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

  const handleReplyPlazaPost = (postId: string, text: string) => {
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
      return persistChange((prev) => ({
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
    onBookLabSlot: (slotId: string, booked: boolean) =>
      persistChange((prev) => {
        const target = prev.labSlots.find(slot => slot.id === slotId);
        if (!target || target.booked !== booked || (!booked && target.seatsLeft <= 0)) return prev;
        return {
          ...prev,
          labSlots: prev.labSlots.map(slot => slot !== target ? slot :
            { ...slot, booked: !booked, seatsLeft: slot.seatsLeft + (booked ? 1 : -1) }),
        };
      }),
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
    const pace = paceOf(sess);
    const pollSummary = sess.activePoll ? summarizePoll(sess.activePoll, classStudents) : undefined;
    const nowStamp = formatYMDHM();
    const aiRecap = recapText(sess, classStudents.length, nowStamp);
    return {
      id: lessonId(sess),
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
      durationLabel: elapsedMin + ' 分钟',
      room: sess.room,
      presentCount: sess.presentIds.length,
      presentIds: [...sess.presentIds],
      totalCount: classStudents.length,
      paceGoodPct: pace.pct,
      paceCount: pace.count,
      paceGoodCount: pace.count - pace.slow,
      polls: roundsOf(sess).map(p => ({ ...p, active: false })),
      studentTakeawaySaved: sess.studentNoteSaved,
      materialCount: filesForLesson(prev.resources, sess.classId, sess.lessonTitle).length,
      interactionRecords: sess.rollHistory.map((r) => ({
        recordId: r.id,
        time: r.time,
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

  // Acknowledge publishing and classroom actions only after the complete write.
  function persistChange(update: (prev: AppState) => AppState) {
    if (saveFailed && !writeState(state)) return false;
    let prev = state;
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw && raw !== lastSaved.current) {
        prev = loadState();
        lastSaved.current = JSON.stringify(prev);
        setState(prev);
      }
    } catch {
      setSaveFailed(true);
      return false;
    }
    const next = update(prev);
    if (next === prev || !writeState(next)) return false;
    setState(next);
    return true;
  }

  function changeLive(update: (prev: AppState) => AppState) {
    return persistChange(prev =>
      prev.liveSession?.startedAtMs !== state.liveSession?.startedAtMs ||
      prev.liveSession?.active !== state.liveSession?.active ? prev : update(prev));
  }

  function saveLesson(end: boolean, generate = false) {
    let saved: LessonRecapRecord | null = null;
    const ok = changeLive(prev => {
      const session = prev.liveSession;
      if (!session?.active) return prev;
      const recap = buildRecapFromSession(prev, session);
      saved = recap;
      const liveSession = end ? {
        ...session, active: false, checkinOpen: false, endedAtMs: Date.now(),
        activePoll: session.activePoll && { ...session.activePoll, active: false },
      } : generate ? { ...session, aiRecapDraft: recap.aiRecap } : session;
      return { ...prev, liveSession,
        lessonRecaps: [recap, ...(prev.lessonRecaps || []).filter(r => r.id !== recap.id)] };
    });
    return ok ? saved : null;
  }

  const liveActions: LiveClassActions = {
    startClass: (classId: string) => {
      changeLive((prev) => {
        if (prev.liveSession?.active) return prev;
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
        const prevSameClass = prev.liveSession && !prev.liveSession.endedAtMs &&
          prev.liveSession.classId === cls.id && !prev.lessonRecaps?.some(r=>r.id === lessonId(prev.liveSession!))
          ? prev.liveSession : null;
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
            raisedHandIds: prevSameClass?.raisedHandIds || classStudents.filter(s => s.id === 'stu-03').map(s=>s.id),
            approvedRushIds: prevSameClass?.approvedRushIds || [],
            activePoll: null,
            paceVotes: seedPace,
            doubts:
              prevSameClass && prevSameClass.doubts.length > 0
                ? prevSameClass.doubts
                : prev.opsConfig.courseTitle === '电路原理' && cls.id === 'cls-ee2401' ? buildStandbySession(prev, cls.id).doubts : [],
            currentRollCall: null,
            rollHistory: [],
          },
        };
      });
    },
    endClass: () => saveLesson(true),
    saveRecapSnapshot: () => saveLesson(false),
    generateAIRecap: (recapId?: string) => {
      const nowStamp = formatYMDHM();
      if (!recapId) {
        saveLesson(false, true);
        return;
      }
      changeLive((prev) => {
          return {
            ...prev,
            lessonRecaps: (prev.lessonRecaps || []).map((r) => {
              if (r.id !== recapId) return r;
              return {
                ...r,
                aiRecap: analyzeArchive(r, nowStamp),
              };
            }),
          };
      });
    },
    refreshCheckinCode: () => {
      const oldCode = state.liveSession?.checkinCode;
      const candidate = String(1000 + Math.floor(Math.random() * 9000));
      const nextCode = candidate === oldCode ? String(1000 + ((Number(candidate) - 999) % 9000)) : candidate;
      changeLive((prev) =>
        prev.liveSession
          ? { ...prev, liveSession: { ...prev.liveSession, checkinCode: nextCode, checkinOpen: true } }
          : prev
      );
    },
    toggleCheckinOpen: () => {
      changeLive((prev) =>
        prev.liveSession
          ? { ...prev, liveSession: { ...prev.liveSession, checkinOpen: !prev.liveSession.checkinOpen } }
          : prev
      );
    },
    toggleStudentPresent: (studentId: string) => {
      changeLive((prev) => {
        if (!prev.liveSession) return prev;
        const exists = prev.liveSession.presentIds.includes(studentId);
        if (exists !== state.liveSession?.presentIds.includes(studentId)) return prev;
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
      if (sess.presentIds.includes(state.currentStudentId)) return { ok: true };
      const ok = changeLive((prev) => {
        if (!prev.liveSession?.active || !prev.liveSession.checkinOpen || prev.liveSession.checkinCode !== code.trim()) return prev;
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
      return ok ? { ok: true } : { ok: false, reason: '签到未保存，请核对最新口令后重试' };
    },
    studentRequestLateCheckin: () => {
      changeLive((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const cur = sess.lateRequestIds || [];
        if (!sess.active || sess.checkinOpen || sess.presentIds.includes(prev.currentStudentId) || cur.includes(prev.currentStudentId)) return prev;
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
      changeLive((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        if (sess.endedAtMs) return prev;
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
      changeLive((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        const target = prev.students.find((s) => s.id === studentId);
        if (!target || !sess.active || !sess.raisedHandIds?.includes(studentId)) return prev;
        const rec = {
          id: `rc-rush-${Date.now()}`,
          studentId: target.id,
          studentName: target.name,
          time: now,
          mode: 'rush' as const,
          approvalStatus: 'approved' as const,
          acknowledged: false,
        };
        const approvedSet = new Set([...(sess.approvedRushIds || []), studentId]);
        return {
          ...prev,
          liveSession: {
            ...sess,
            raisedHandIds: (sess.raisedHandIds || []).filter((id) => id !== studentId),
            approvedRushIds: Array.from(approvedSet),
            currentRollCall: rec,
            rollHistory: [rec, ...sess.rollHistory.filter((r) => r.id !== rec.id)],
          },
        };
      });
    },
    pushPoll: (question: string, options?: string[]) => {
      const now = new Date().toTimeString().slice(0, 5);
      const cleanQ = question.trim();
      if (!cleanQ) return false;
      return changeLive((prev) => {
        if (!prev.liveSession) return prev;
        if (!prev.liveSession.active || prev.liveSession.activePoll?.id !== state.liveSession?.activePoll?.id) return prev;
        const pollHistory = roundsOf(prev.liveSession).map(p => ({ ...p, active: false }));
        const isChoice = Array.isArray(options) && options.length > 0;
        const peers = prev.students
          .filter((s) => s.classId === prev.liveSession!.classId && s.id !== prev.currentStudentId)
          .slice(0, prev.liveSession.courseName === '电路原理' ? 14 : 0);

        if (isChoice) {
          const opts = options!.map((label, idx) => ({ id: `opt-${idx}`, label }));
          const peerVotes: Record<string, string> = {};
          peers.forEach((s, idx) => {
            peerVotes[s.id] = opts[idx % 4 === 0 ? Math.min(1, opts.length - 1) : idx % 7 === 0 ? Math.min(2, opts.length - 1) : 0].id;
          });
          return {
            ...prev,
            liveSession: {
              ...prev.liveSession,
              pollHistory,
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

        const examples = circuitExamples(cleanQ);
        const responses = (examples.length ? peers : []).map((s, idx) => ({
          studentId: s.id,
          studentName: s.name,
          text: examples[idx % examples.length],
          simulated: true,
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
            pollHistory,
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
      changeLive((prev) =>
        prev.liveSession?.activePoll?.active && prev.liveSession.activePoll.id === state.liveSession?.activePoll?.id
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
      changeLive((prev) => {
        if (!prev.liveSession?.activePoll?.active || prev.liveSession.activePoll.id !== state.liveSession?.activePoll?.id) return prev;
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
      if (!clean) return false;
      const now = new Date().toTimeString().slice(0, 5);
      return changeLive((prev) => {
        if (!prev.liveSession?.activePoll?.active || prev.liveSession.activePoll.id !== state.liveSession?.activePoll?.id) return prev;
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
                { studentId: me.id, studentName: me.name, text: clean, time: now, bonusAwarded: existing.find(r=>r.studentId===me.id)?.bonusAwarded },
                ...restResponses,
              ],
            },
          },
        };
      });
    },
    awardQuickAnswerBonus: (studentId: string, delta = 1) => {
      changeLive((prev) => {
        if (!prev.liveSession?.active || !prev.liveSession.activePoll ||
            prev.liveSession.activePoll.id !== state.liveSession?.activePoll?.id ||
            !prev.liveSession.activePoll.responses?.some(r=>r.studentId===studentId)) return prev;
        const responses = (prev.liveSession.activePoll.responses || []).map((r) => {
          if (r.studentId !== studentId) return r;
          const nextBonus = (r.bonusAwarded || 0) > 0 ? 0 : delta;
          return { ...r, bonusAwarded: nextBonus };
        });
        const targetResp = (prev.liveSession.activePoll.responses || []).find((r) => r.studentId === studentId);
        const seen = state.liveSession?.activePoll?.responses?.find(r=>r.studentId===studentId);
        if (targetResp?.bonusAwarded !== seen?.bonusAwarded || targetResp?.text !== seen?.text) return prev;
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
      changeLive((prev) => {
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
      if (!clean) return false;
      return changeLive((prev) => {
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
      changeLive((prev) => {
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
    setArchivedDoubt: (recapId, doubtId, resolved) => persistChange(prev => {
      const rec = prev.lessonRecaps?.find(r => r.id === recapId);
      if (!rec?.doubtsSummary.some(d => d.id === doubtId)) return prev;
      const session = prev.liveSession;
      return {
        ...prev,
        lessonRecaps: prev.lessonRecaps?.map(r => r.id !== recapId ? r : {
          ...r, doubtsSummary: r.doubtsSummary.map(d => d.id === doubtId ? {...d, resolved} : d)
        }),
        liveSession: session && lessonId(session) === recapId ? {
          ...session, doubts: session.doubts.map(d => d.id === doubtId ? {...d, resolved} : d)
        } : session,
      };
    }),
    resolveDoubt: (doubtId: string) => {
      changeLive((prev) => {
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
      changeLive((prev) => {
        if (!prev.liveSession) return prev;
        const target = prev.students.find((s) => s.id === studentId);
        if (!target || target.classId !== prev.liveSession.classId || !prev.liveSession.active) return prev;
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
            rollHistory: [rec, ...prev.liveSession.rollHistory],
          },
        };
      });
    },
    evaluateRollCall: (recordId: string, payload: { tag?: RollCallEvalTag; bonusPoints?: number }) => {
      changeLive((prev) => {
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
      changeLive((prev) => {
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
      changeLive((prev) => {
        if (!prev.liveSession?.currentRollCall) return prev;
        if (prev.liveSession.currentRollCall.studentId !== prev.currentStudentId ||
            prev.liveSession.currentRollCall.id !== state.liveSession?.currentRollCall?.id) return prev;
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
      changeLive((prev) => {
        const sess = prev.liveSession || buildStandbySession(prev);
        return {
          ...prev,
          lessonRecaps: sess.endedAtMs ? prev.lessonRecaps?.map(r => r.id === lessonId(sess)
            ? { ...r, studentTakeawaySaved: !sess.studentNoteSaved } : r) : prev.lessonRecaps,
          liveSession: {
            ...sess,
            studentNoteSaved: !sess.studentNoteSaved,
          },
        };
      });
    },
    toggleRecapTakeawaySaved: (recapId: string) => {
      changeLive((prev) => ({
        ...prev,
        liveSession: prev.liveSession && lessonId(prev.liveSession) === recapId
          ? { ...prev.liveSession, studentNoteSaved: !prev.lessonRecaps?.find(r=>r.id === recapId)?.studentTakeawaySaved }
          : prev.liveSession,
        lessonRecaps: (prev.lessonRecaps || []).map((r) =>
          r.id === recapId ? { ...r, studentTakeawaySaved: !r.studentTakeawaySaved } : r
        ),
      }));
    },
  };

  function switchRole(next: UserRole) {
    setRole(next);
    const suffix = /\/mobile(?:\/|$)/i.test(window.location.hash) ? '/mobile' : '';
    window.history.replaceState(window.history.state, '', `#${next}${suffix}`);
  }

  const framed = layout === 'framed';
  const screen =
    role === 'teacher' ? (
      <TeacherMobileApp
        state={personalState}
        framed={framed}
        onSwitchRole={() => switchRole('student')}
        onAnswerQuestion={(id, text, previous) => persistChange(prev => {
          const target = prev.questions.find(q => q.id === id);
          if (!target || !text.trim() || target.officialReply !== previous) return prev;
          return {
            ...prev,
            questions: prev.questions.map(q => q !== target ? q :
              { ...q, officialReply: text.trim(), status: 'teacher_answered', studentConfirmed: 'pending' }),
          };
        })}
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
        dispatchMail={op=>persistChange(prev=>applyMail(prev,true,op))}
        onMarkNoticeRead={handleMarkNoticeRead}
        onCreatePlazaPost={handleCreatePlazaPost}
        onToggleLikePlazaPost={handleToggleLikePlazaPost}
        onReplyPlazaPost={handleReplyPlazaPost}
        liveActions={liveActions}
      />
    ) : (
      <StudentApp
        {...studentSharedProps}
        dispatchMail={op=>persistChange(prev=>applyMail(prev,false,op))}
        liveActions={liveActions}
        framed={framed}
        onSwitchRole={() => switchRole('teacher')}
      />
    );

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center">
      {layout !== 'desktop' && <AtmosphericBackdrop blurPx={16} veilOpacity={0.34} />}
      <div className="relative z-10 flex w-full justify-center">
        <MobileAppearance teacher={role==='teacher'} desktop={layout === 'desktop'} framed={framed} courseTitle={personalState.opsConfig.courseTitle}>
          {screen}
          {saveFailed && <div className="hw-save-error" role="alert">本机存储不足或不可用，修改尚未保存。请勿刷新。
            <button onClick={()=>writeState(state)}>重试保存</button></div>}
        </MobileAppearance>
      </div>
    </div>
  );
}
