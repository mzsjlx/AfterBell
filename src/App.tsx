import React, { useEffect, useState } from 'react';
import { INITIAL_STATE } from './data/initialData';
import { StudentPortal, StudentTab } from './components/StudentPortal';
import { TeacherPortal, TeacherTab, getTeacherNavItems } from './components/TeacherPortal';
import { WorkspaceShell } from './components/WorkspaceShell';
import {
  AIConfig,
  AppState,
  MicroQuest,
  OpsConfig,
  PerkItem,
  Submission,
  SubmissionStatus,
  TutorPersona,
  ViewMode,
} from './types';

const STORAGE_KEY = 'afterbell_circuits_v5';

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.students && parsed.friends && parsed.friendRequests) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_STATE;
}

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [viewMode, setViewMode] = useState<ViewMode>('teacher');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('matrix');
  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout((window as unknown as { __toastTimer?: number }).__toastTimer);
    (window as unknown as { __toastTimer?: number }).__toastTimer = window.setTimeout(() => setToast(null), 2600);
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
    showToast('已重置演示数据');
  };

  const handleSelectStudent = (studentId: string) => {
    setState((prev) => ({ ...prev, currentStudentId: studentId }));
  };

  // Student Learning Actions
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
          return {
            ...st,
            predictedGrade: Math.min(100, st.predictedGrade + (isCorrect ? 2 : 1)),
            taskCompletionRate: Math.min(100, st.taskCompletionRate + 3),
            mastery: {
              ...st.mastery,
              [target.kpId]: Math.min(100, (st.mastery[target.kpId] ?? 60) + (isCorrect ? 10 : 4)),
            },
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
    }));
  };

  const handleVerifySubmission = (subId: string, passed: boolean) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) => (s.id === subId ? { ...s, verificationPassed: passed } : s)),
      students: passed
        ? prev.students.map((st) =>
            st.id === prev.currentStudentId
              ? {
                  ...st,
                  predictedGrade: Math.min(100, st.predictedGrade + 3),
                  mastery: { ...st.mastery, 'kp-transient': Math.min(100, (st.mastery['kp-transient'] ?? 60) + 8) },
                }
              : st
          )
        : prev.students,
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

  // Student Friend & Peer Messaging Actions
  const handleMarkFriendRead = (friendId: string) => {
    setState((prev) => ({
      ...prev,
      friends: prev.friends.map((f) => (f.id === friendId ? { ...f, unread: 0 } : f)),
    }));
  };

  const handleSendPeerMessage = (friendId: string, text: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const target = state.friends.find((f) => f.id === friendId);
    setState((prev) => ({
      ...prev,
      friends: prev.friends.map((f) =>
        f.id === friendId
          ? {
              ...f,
              unread: 0,
              messages: [...f.messages, { id: `pm-${Date.now()}`, sender: 'me', text, time: now }],
            }
          : f
      ),
    }));

    // Subtle simulated peer acknowledgement so chat feels alive during demo
    if (target) {
      window.setTimeout(() => {
        const replyText =
          target.role === 'teacher'
            ? '收到，这个问题很典型，我已在共性答疑区做了补充，晚上再核对一遍等效图即可。'
            : '收到！我刚也在看电路原理这一节，等会儿把我的推导草稿发你一起对一下。';
        const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
        setState((prev) => ({
          ...prev,
          friends: prev.friends.map((f) =>
            f.id === friendId
              ? {
                  ...f,
                  messages: [...f.messages, { id: `pm-r-${Date.now()}`, sender: 'peer', text: replyText, time: replyTime }],
                }
              : f
          ),
        }));
      }, 750);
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
    const exists = state.friends.some((f) => f.name === name);
    if (exists) {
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
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            studentName: target.name,
            stage: 'gentle_ai',
            message: '教师触发首步拆解提醒。',
          },
          ...prev.nudgeLogs,
        ],
      };
    });
  };

  const handlePublishMicroQuests = (quests: MicroQuest[]) => {
    setState((prev) => ({ ...prev, microQuests: [...quests, ...prev.microQuests] }));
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
          message: st.riskLevel === 'high_risk' ? `综合评估 ${st.predictedGrade} 分，已置顶预警。` : '已发送薄弱点微测提醒。',
        })),
        ...prev.nudgeLogs,
      ],
    }));
    return atRisk.length;
  };

  const handleUpdatePerk = (perkId: string, patch: Partial<PerkItem>) => {
    setState((prev) => ({
      ...prev,
      perks: prev.perks.map((p) => (p.id === perkId ? { ...p, ...patch } : p)),
    }));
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
          aiConfig={state.aiConfig}
          markedDays={[17, 21, 25, 29]}
          onOpenStudentSimulator={() => setViewMode('student_preview')}
          onResetDemo={handleResetDemo}
        >
          <TeacherPortal
            state={state}
            activeTab={teacherTab}
            onBatchApproveNormal={handleBatchApproveNormal}
            onUpdateSubmissionStatus={handleUpdateSubmissionStatus}
            onPublishClusterReply={handlePublishClusterReply}
            onAddStudentNote={handleAddStudentNote}
            onTriggerGentleNudge={handleTriggerGentleNudge}
            onPublishMicroQuests={handlePublishMicroQuests}
            onUpdateOpsConfig={handleUpdateOpsConfig}
            onUpdateAIConfig={handleUpdateAIConfig}
            onRunAutoSweep={handleRunAutoSweep}
            onUpdatePerk={handleUpdatePerk}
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
