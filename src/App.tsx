import React, { useEffect, useMemo, useState } from 'react';
import { INITIAL_STATE } from './data/initialData';
import { StudentPortal, StudentTab } from './components/StudentPortal';
import { AgentSession, INITIAL_AGENT_SESSIONS } from './components/TeacherAIWorkbench';
import { TeacherPortal, TeacherTab, getTeacherNavItems } from './components/TeacherPortal';
import { WorkspaceShell } from './components/WorkspaceShell';
import {
  AIConfig,
  AppState,
  MicroQuest,
  OpsConfig,
  ResourceFile,
  Submission,
  SubmissionStatus,
  TeacherRoleScope,
  TutorPersona,
  UITheme,
  ViewMode,
} from './types';

const STORAGE_KEY = 'afterbell_circuits_v7';
const THEME_KEY = 'afterbell_ui_theme_v1';

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.students && parsed.resources && parsed.plazaPosts && parsed.teacherInbox && parsed.teacherRole) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_STATE;
}

function loadTheme(): UITheme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'cloud') return saved;
  } catch {
    // ignore
  }
  return 'dark'; // Default: 曜石深玻璃 (1-click switchable to 极简钛灰 & 云境顶栏)
}

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [uiTheme, setUiTheme] = useState<UITheme>(loadTheme);
  const [viewMode, setViewMode] = useState<ViewMode>('teacher');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('ai');
  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [agentSessions, setAgentSessions] = useState<AgentSession[]>(INITIAL_AGENT_SESSIONS);
  const [activeAgentSessionId, setActiveAgentSessionId] = useState<string>('sess-new');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', uiTheme);
    try {
      localStorage.setItem(THEME_KEY, uiTheme);
    } catch {
      // ignore
    }
  }, [uiTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  const availableMajors = useMemo(
    () => Array.from(new Set(state.students.map((s) => s.major))),
    [state.students]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout((window as unknown as { __toastTimer?: number }).__toastTimer);
    (window as unknown as { __toastTimer?: number }).__toastTimer = window.setTimeout(() => setToast(null), 2600);
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
    setAgentSessions(INITIAL_AGENT_SESSIONS);
    setActiveAgentSessionId('sess-new');
    showToast('已重置演示数据');
  };

  const handleSelectTheme = (next: UITheme) => {
    setUiTheme(next);
    const labelMap: Record<UITheme, string> = {
      dark: '曜石深玻璃（深色侧栏）',
      light: '极简钛灰（浅灰侧栏）',
      cloud: '云境顶栏（顶部胶囊 + Bento 看板）',
    };
    showToast(`已切换至：${labelMap[next]}`);
  };

  const handleChangeRoleScope = (role: TeacherRoleScope, major?: string) => {
    setState((prev) => ({
      ...prev,
      teacherRole: role,
      activeMajor: role === 'course_lead' ? '全部专业' : major || availableMajors[0] || '电气工程',
    }));
    showToast(role === 'course_lead' ? '已切换为课程负责人（全专业视图）' : `已切换为任课老师（${major || availableMajors[0]}）`);
  };

  const handleSelectStudent = (studentId: string) => {
    setState((prev) => ({ ...prev, currentStudentId: studentId }));
  };

  // Student Learning Actions (Live syncs wrongKpIds -> Teacher error counts!)
  const handleCompleteQuest = (questId: string, selectedIndex: number, isCorrect: boolean) => {
    setState((prev) => {
      const target = prev.microQuests.find((q) => q.id === questId);
      if (!target || target.completed) return prev;
      return {
        ...prev,
        microQuests: prev.microQuests.map((q) =>
          q.id === questId ? { ...q, completed: true, selectedIndex } : q
        ),
        students: prev.students.map((st) => {
          if (st.id !== prev.currentStudentId) return st;
          const nextWrong = isCorrect
            ? st.wrongKpIds.filter((id) => id !== target.kpId)
            : Array.from(new Set([...st.wrongKpIds, target.kpId]));
          return {
            ...st,
            wrongKpIds: nextWrong,
            recentActivity: `完成「${target.title}」`,
          };
        }),
      };
    });
  };

  const handleAddChatMessages = (userText: string, aiText: string, kpId?: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      chatHistory: [
        ...prev.chatHistory,
        { id: `u-${Date.now()}`, role: 'user', content: userText, timestamp: now },
        { id: `a-${Date.now() + 1}`, role: 'assistant', content: aiText, timestamp: now, suggestedKpId: kpId },
      ],
    }));
  };

  const handleChangePersona = (persona: TutorPersona) => {
    setState((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, persona } }));
  };

  const handleCreateSubmission = (sub: Submission) => {
    setState((prev) => ({
      ...prev,
      submissions: [sub, ...prev.submissions],
      students: prev.students.map((st) =>
        st.id === sub.studentId ? { ...st, submittedCount: st.submittedCount + 1 } : st
      ),
    }));
  };

  const handleVerifySubmission = (subId: string, passed: boolean) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) => (s.id === subId ? { ...s, verificationPassed: passed } : s)),
    }));
  };

  const handleUpvoteQuestion = (qId: string) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        const already = Boolean(q.upvotedByMe);
        return { ...q, upvotedByMe: !already, upvotes: already ? Math.max(0, q.upvotes - 1) : q.upvotes + 1 };
      }),
    }));
  };

  const handleAskQuestion = (kpId: string, content: string, isAnonymous: boolean) => {
    setState((prev) => {
      const stu = prev.students.find((s) => s.id === prev.currentStudentId) || prev.students[0];
      const kp = prev.knowledgePoints.find((k) => k.id === kpId);
      const newQ = {
        id: `q-${Date.now()}`,
        code: '',
        kpId,
        clusterTitle: content.slice(0, 18) + (content.length > 18 ? '…' : ''),
        authorName: isAnonymous ? '匿名' : stu.name,
        isAnonymous,
        content,
        upvotes: 1,
        upvotedByMe: true,
        status: 'open' as const,
        aiDraftReply: kp ? `核心要点：${kp.keyTakeaway}。注意避坑：${kp.commonPitfall}` : '已记录，待教师统一回复。',
        studentConfirmed: 'pending' as const,
        createdAt: '刚刚',
      };
      return {
        ...prev,
        questions: [newQ, ...prev.questions],
        students: prev.students.map((s) =>
          s.id === prev.currentStudentId ? { ...s, qaCount: s.qaCount + 1 } : s
        ),
      };
    });
  };

  const handleConfirmQuestionStatus = (qId: string, status: 'understood' | 'still_confused') => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === qId ? { ...q, studentConfirmed: status } : q)),
    }));
  };

  // Student Peer / Teacher Messaging (Live two-way sync with Teacher Message Center!)
  const handleMarkFriendRead = (friendId: string) => {
    setState((prev) => ({
      ...prev,
      friends: prev.friends.map((f) => (f.id === friendId ? { ...f, unread: 0 } : f)),
    }));
  };

  const handleSendPeerMessage = (friendId: string, text: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const target = state.friends.find((f) => f.id === friendId);
    const activeStudent = state.students.find((s) => s.id === state.currentStudentId) || state.students[0];

    setState((prev) => {
      const nextFriends = prev.friends.map((f) =>
        f.id === friendId
          ? { ...f, unread: 0, messages: [...f.messages, { id: `pm-${Date.now()}`, sender: 'me' as const, text, time: now }] }
          : f
      );

      // If student messages the Teacher, push directly into Teacher's Message Center!
      if (target?.role === 'teacher') {
        const exists = prev.teacherInbox.some((t) => t.studentId === activeStudent.id);
        const nextInbox = exists
          ? prev.teacherInbox.map((t) =>
              t.studentId === activeStudent.id
                ? {
                    ...t,
                    unread: t.unread + 1,
                    messages: [...t.messages, { id: `tm-${Date.now()}`, sender: 'student' as const, text, time: now }],
                  }
                : t
            )
          : [
              {
                id: `ti-${Date.now()}`,
                studentId: activeStudent.id,
                studentName: activeStudent.name,
                major: activeStudent.major,
                unread: 1,
                messages: [{ id: `tm-${Date.now()}`, sender: 'student' as const, text, time: now }],
              },
              ...prev.teacherInbox,
            ];
        return { ...prev, friends: nextFriends, teacherInbox: nextInbox };
      }

      return { ...prev, friends: nextFriends };
    });

    if (target && target.role === 'classmate') {
      window.setTimeout(() => {
        const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
        setState((prev) => ({
          ...prev,
          friends: prev.friends.map((f) =>
            f.id === friendId
              ? {
                  ...f,
                  messages: [
                    ...f.messages,
                    { id: `pm-r-${Date.now()}`, sender: 'peer', text: '收到！我刚也在看电路原理这一节，一会儿发你我的推导草稿。', time: replyTime },
                  ],
                }
              : f
          ),
        }));
      }, 700);
    }
  };

  const handleRespondFriendRequest = (reqId: string, accept: boolean) => {
    const req = state.friendRequests.find((r) => r.id === reqId);
    if (!req) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      friendRequests: prev.friendRequests.map((r) =>
        r.id === reqId ? { ...r, status: accept ? 'accepted' : 'ignored' } : r
      ),
      friends: accept
        ? [
            {
              id: `fr-${Date.now()}`,
              name: req.name,
              subtitle: `${req.major} · 同班好友`,
              role: 'classmate',
              online: true,
              unread: 1,
              messages: [{ id: `pm-hi-${Date.now()}`, sender: 'peer', text: '已通过好友验证，以后一起交流电路原理习题！', time: now }],
            },
            ...prev.friends,
          ]
        : prev.friends,
    }));
    showToast(accept ? `已添加 ${req.name} 为好友` : '已忽略申请');
  };

  const handleAddClassmateFriend = (name: string, major: string) => {
    if (state.friends.some((f) => f.name === name)) {
      showToast(`${name} 已在好友列表中`);
      return;
    }
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      friends: [
        {
          id: `fr-${Date.now()}`,
          name,
          subtitle: `${major} · 同班好友`,
          role: 'classmate',
          online: true,
          unread: 0,
          messages: [{ id: `pm-new-${Date.now()}`, sender: 'me', text: '你好，同修电路原理，加个学习好友。', time: now }],
        },
        ...prev.friends,
      ],
    }));
    showToast(`已与 ${name} 互加好友`);
  };

  // Teacher Actions
  const handleBatchApproveNormal = () => {
    const count = state.submissions.filter((s) => s.status === 'pending_review' && s.aiFlag === 'normal').length;
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.status === 'pending_review' && s.aiFlag === 'normal'
          ? { ...s, status: 'approved' as SubmissionStatus, teacherComment: '常规项批量通过' }
          : s
      ),
    }));
    return count;
  };

  const handleUpdateSubmissionStatus = (subId: string, status: SubmissionStatus, comment?: string) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === subId ? { ...s, status, teacherComment: comment || s.teacherComment } : s
      ),
    }));
  };

  const handlePublishClusterReply = (qId: string, reply: string) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId ? { ...q, officialReply: reply, status: 'teacher_answered', studentConfirmed: 'pending' } : q
      ),
    }));
  };

  const handleAddStudentNote = (studentId: string, text: string) => {
    const today = new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }).replace('/', '-');
    setState((prev) => ({
      ...prev,
      students: prev.students.map((st) =>
        st.id === studentId
          ? { ...st, privateNotes: [{ id: `n-${Date.now()}`, date: today, text }, ...st.privateNotes] }
          : st
      ),
    }));
  };

  const handleTriggerGentleNudge = (studentId: string) => {
    setState((prev) => {
      const target = prev.students.find((s) => s.id === studentId);
      if (!target) return prev;
      const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
      return {
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, nudgeCount: s.nudgeCount + 1 } : s)),
        nudgeLogs: [
          { id: `log-${Date.now()}`, timestamp: now, studentName: target.name, stage: 'gentle_ai', message: '教师触发首步拆解提醒。' },
          ...prev.nudgeLogs,
        ],
      };
    });
  };

  const handlePublishMicroQuests = (quests: MicroQuest[]) => {
    setState((prev) => ({ ...prev, microQuests: [...quests, ...prev.microQuests] }));
  };

  // Teacher Inbox Actions (Syncs back to Student Phone!)
  const handleMarkInboxRead = (threadId: string) => {
    setState((prev) => ({
      ...prev,
      teacherInbox: prev.teacherInbox.map((t) => (t.id === threadId ? { ...t, unread: 0 } : t)),
    }));
  };

  const handleReplyStudentInbox = (threadId: string, text: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => {
      const thread = prev.teacherInbox.find((t) => t.id === threadId);
      const nextInbox = prev.teacherInbox.map((t) =>
        t.id === threadId
          ? { ...t, unread: 0, messages: [...t.messages, { id: `tm-${Date.now()}`, sender: 'teacher' as const, text, time: now }] }
          : t
      );
      // Sync to Student's teacher chat if same student
      const nextFriends =
        thread && thread.studentId === prev.currentStudentId
          ? prev.friends.map((f) =>
              f.role === 'teacher'
                ? { ...f, unread: f.unread + 1, messages: [...f.messages, { id: `pm-${Date.now()}`, sender: 'peer' as const, text, time: now }] }
                : f
            )
          : prev.friends;
      return { ...prev, teacherInbox: nextInbox, friends: nextFriends };
    });
  };

  // Database & Plaza Actions
  const handleUploadResource = (file: ResourceFile) => {
    setState((prev) => ({ ...prev, resources: [file, ...prev.resources] }));
  };

  const handleToggleResourcePlaza = (resId: string) => {
    const target = state.resources.find((r) => r.id === resId);
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === resId ? { ...r, publishedToPlaza: !r.publishedToPlaza } : r
      ),
    }));
    if (target) {
      showToast(target.publishedToPlaza ? '已从广场撤回（仍保留在私有资料库）' : '已同步公开至教研广场');
    }
  };

  const handleToggleResourceAI = (resId: string) => {
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === resId ? { ...r, mountedToAI: !r.mountedToAI } : r)),
    }));
    showToast('已更新助教知识库挂载状态');
  };

  const handleDeleteResource = (resId: string) => {
    setState((prev) => ({ ...prev, resources: prev.resources.filter((r) => r.id !== resId) }));
    showToast('已从资料库移除文件');
  };

  const handleAddPlazaPost = (title: string, content: string, kpId?: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      plazaPosts: [
        {
          id: `pp-${Date.now()}`,
          authorName: prev.opsConfig.teacherName,
          authorRole: `${prev.opsConfig.courseTitle} · 主讲教师`,
          title,
          content,
          kpId,
          createdAt: `今天 ${now}`,
          likes: 0,
        },
        ...prev.plazaPosts,
      ],
    }));
  };

  const handleToggleLikeResource = (resId: string) => {
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === resId ? { ...r, likedByMe: !r.likedByMe, likes: r.likedByMe ? Math.max(0, r.likes - 1) : r.likes + 1 } : r
      ),
    }));
  };

  const handleToggleLikePost = (postId: string) => {
    setState((prev) => ({
      ...prev,
      plazaPosts: prev.plazaPosts.map((p) =>
        p.id === postId ? { ...p, likedByMe: !p.likedByMe, likes: p.likedByMe ? Math.max(0, p.likes - 1) : p.likes + 1 } : p
      ),
    }));
  };

  const handleUpdateOpsConfig = (next: OpsConfig) => setState((prev) => ({ ...prev, opsConfig: next }));
  const handleUpdateAIConfig = (next: AIConfig) => setState((prev) => ({ ...prev, aiConfig: next }));

  const handleRunAutoSweep = () => {
    const atRisk = state.students.filter((s) => s.riskLevel !== 'safe');
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.riskLevel !== 'safe' ? { ...s, nudgeCount: s.nudgeCount + 1 } : s)),
      nudgeLogs: [
        ...atRisk.map((st, idx) => ({
          id: `log-${Date.now()}-${idx}`,
          timestamp: now,
          studentName: st.name,
          stage: (st.riskLevel === 'high_risk' ? 'teacher_alert' : 'gentle_ai') as 'teacher_alert' | 'gentle_ai',
          message: `存在 ${st.wrongKpIds.length} 处错题模块，已发送巩固提醒。`,
        })),
        ...prev.nudgeLogs,
      ],
    }));
    return atRisk.length;
  };

  const handleNudgeMissingStudents = (studentIds: string[], message: string) => {
    if (studentIds.length === 0) return 0;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const idSet = new Set(studentIds);
    setState((prev) => {
      const existingStudentIds = new Set(prev.teacherInbox.map((t) => t.studentId));
      const updatedInbox = prev.teacherInbox.map((t) =>
        idSet.has(t.studentId)
          ? { ...t, messages: [...t.messages, { id: `tm-nudge-${Date.now()}-${t.studentId}`, sender: 'teacher' as const, text: message, time: now }] }
          : t
      );
      const newThreads = prev.students
        .filter((st) => idSet.has(st.id) && !existingStudentIds.has(st.id))
        .map((st) => ({
          id: `ti-${Date.now()}-${st.id}`,
          studentId: st.id,
          studentName: st.name,
          major: st.major,
          unread: 0,
          messages: [{ id: `tm-nudge-${Date.now()}-${st.id}`, sender: 'teacher' as const, text: message, time: now }],
        }));

      const nextFriends = idSet.has(prev.currentStudentId)
        ? prev.friends.map((f) =>
            f.role === 'teacher'
              ? { ...f, unread: f.unread + 1, messages: [...f.messages, { id: `pm-nudge-${Date.now()}`, sender: 'peer' as const, text: message, time: now }] }
              : f
          )
        : prev.friends;

      return {
        ...prev,
        teacherInbox: [...newThreads, ...updatedInbox],
        friends: nextFriends,
        students: prev.students.map((s) => (idSet.has(s.id) ? { ...s, nudgeCount: s.nudgeCount + 1 } : s)),
      };
    });
    return studentIds.length;
  };

  return (
    <>
      {viewMode === 'teacher' ? (
        <WorkspaceShell
          courseTitle={state.opsConfig.courseTitle}
          teacherName={state.opsConfig.teacherName}
          navItems={getTeacherNavItems(state)}
          activeTab={teacherTab}
          onChangeTab={(k) => setTeacherTab(k as TeacherTab)}
          uiTheme={uiTheme}
          onSelectTheme={handleSelectTheme}
          teacherRole={state.teacherRole}
          activeMajor={state.activeMajor}
          availableMajors={availableMajors}
          onChangeRoleScope={handleChangeRoleScope}
          onOpenStudentSimulator={() => setViewMode('student_preview')}
          onResetDemo={handleResetDemo}
          flushMain={teacherTab === 'ai'}
        >
          <TeacherPortal
            state={state}
            uiTheme={uiTheme}
            availableMajors={availableMajors}
            onChangeRoleScope={handleChangeRoleScope}
            activeTab={teacherTab}
            agentSessions={agentSessions}
            activeAgentSessionId={activeAgentSessionId}
            onSelectAgentSession={setActiveAgentSessionId}
            onUpdateAgentSessions={setAgentSessions}
            onNudgeMissingStudents={handleNudgeMissingStudents}
            onNavigateTab={setTeacherTab}
            onBatchApproveNormal={handleBatchApproveNormal}
            onUpdateSubmissionStatus={handleUpdateSubmissionStatus}
            onPublishClusterReply={handlePublishClusterReply}
            onAddStudentNote={handleAddStudentNote}
            onTriggerGentleNudge={handleTriggerGentleNudge}
            onPublishMicroQuests={handlePublishMicroQuests}
            onUpdateOpsConfig={handleUpdateOpsConfig}
            onUpdateAIConfig={handleUpdateAIConfig}
            onRunAutoSweep={handleRunAutoSweep}
            onMarkInboxRead={handleMarkInboxRead}
            onReplyStudentInbox={handleReplyStudentInbox}
            onUploadResource={handleUploadResource}
            onToggleResourcePlaza={handleToggleResourcePlaza}
            onToggleResourceAI={handleToggleResourceAI}
            onDeleteResource={handleDeleteResource}
            onAddPlazaPost={handleAddPlazaPost}
            onToggleLikeResource={handleToggleLikeResource}
            onToggleLikePost={handleToggleLikePost}
            showToast={showToast}
          />
        </WorkspaceShell>
      ) : (
        <StudentPortal
          state={state}
          activeTab={studentTab}
          onChangeTab={setStudentTab}
          onSelectStudent={handleSelectStudent}
          onExitSimulator={() => setViewMode('teacher')}
          onCompleteQuest={handleCompleteQuest}
          onAddChatMessages={handleAddChatMessages}
          onChangePersona={handleChangePersona}
          onCreateSubmission={handleCreateSubmission}
          onVerifySubmission={handleVerifySubmission}
          onUpvoteQuestion={handleUpvoteQuestion}
          onAskQuestion={handleAskQuestion}
          onConfirmQuestionStatus={handleConfirmQuestionStatus}
          onMarkFriendRead={handleMarkFriendRead}
          onSendPeerMessage={handleSendPeerMessage}
          onRespondFriendRequest={handleRespondFriendRequest}
          onAddClassmateFriend={handleAddClassmateFriend}
          showToast={showToast}
        />
      )}

      {/* Whisper-quiet Obsidian Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 no-print pointer-events-none px-4">
          <div className="bg-[#141928] text-white px-4 py-2 rounded-[11px] shadow-lg text-[12.5px] font-medium">
            {toast}
          </div>
        </div>
      )}
    </>
  );
}
