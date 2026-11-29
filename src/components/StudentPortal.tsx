import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  Inbox,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  ThumbsUp,
  Wifi,
  X,
} from 'lucide-react';
import {
  evaluateVerificationAnswer,
  generateLifesaverGuide,
  generateTutorReply,
  preGradeSubmission,
} from '../services/aiService';
import { AppState, Submission, TutorPersona } from '../types';
import { GlassRadialGauge, GroupHeader, StatusDot } from './MinimalWidgets';

export type StudentTab = 'tasks' | 'tutor' | 'assignments' | 'community';

const MOBILE_TABS: { key: StudentTab; label: string; icon: React.ReactNode }[] = [
  { key: 'tasks', label: '微测', icon: <Inbox className="w-[18px] h-[18px] stroke-[1.6]" /> },
  { key: 'tutor', label: '助教', icon: <Bot className="w-[18px] h-[18px] stroke-[1.6]" /> },
  { key: 'assignments', label: '作业', icon: <FileCheck2 className="w-[18px] h-[18px] stroke-[1.6]" /> },
  { key: 'community', label: '同问', icon: <MessageSquare className="w-[18px] h-[18px] stroke-[1.6]" /> },
];

interface StudentSimulatorProps {
  state: AppState;
  activeTab: StudentTab;
  onChangeTab: (tab: StudentTab) => void;
  onSelectStudent: (studentId: string) => void;
  onExitSimulator: () => void;
  onCompleteQuest: (questId: string, selectedIndex: number, isCorrect: boolean) => void;
  onAddChatMessages: (userText: string, aiText: string, kpId?: string) => void;
  onChangePersona: (persona: TutorPersona) => void;
  onCreateSubmission: (sub: Submission) => void;
  onVerifySubmission: (subId: string, passed: boolean) => void;
  onUpvoteQuestion: (qId: string) => void;
  onAskQuestion: (kpId: string, content: string, isAnonymous: boolean) => void;
  onConfirmQuestionStatus: (qId: string, status: 'understood' | 'still_confused') => void;
  showToast: (msg: string) => void;
}

export const StudentPortal: React.FC<StudentSimulatorProps> = ({
  state,
  activeTab,
  onChangeTab,
  onSelectStudent,
  onExitSimulator,
  onCompleteQuest,
  onAddChatMessages,
  onChangePersona,
  onCreateSubmission,
  onVerifySubmission,
  onUpvoteQuestion,
  onAskQuestion,
  onConfirmQuestionStatus,
  showToast,
}) => {
  const student = state.students.find((s) => s.id === state.currentStudentId) || state.students[0];
  const { knowledgePoints, microQuests, assignments, submissions, questions, chatHistory, aiConfig, opsConfig } = state;

  // Tasks state
  const [quickQuestion, setQuickQuestion] = useState('');
  const [openPending, setOpenPending] = useState(true);
  const [openMastery, setOpenMastery] = useState(true);
  const [openDone, setOpenDone] = useState(false);
  const [activeQuestId, setActiveQuestId] = useState<string | null>(microQuests.find((q) => !q.completed)?.id || null);
  const [draftChoice, setDraftChoice] = useState<Record<string, number>>({});
  const [lifesaverOpen, setLifesaverOpen] = useState(false);
  const [lifesaverLoading, setLifesaverLoading] = useState(false);
  const [lifesaverText, setLifesaverText] = useState('');

  // Tutor state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Assignment state
  const [selectedAsgId, setSelectedAsgId] = useState(assignments[0]?.id || '');
  const [submissionText, setSubmissionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeVerifySub, setActiveVerifySub] = useState<Submission | null>(null);
  const [verifyAnswer, setVerifyAnswer] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ passed: boolean; feedback: string } | null>(null);

  // Q&A state
  const [newQKpId, setNewQKpId] = useState(knowledgePoints[1]?.id || knowledgePoints[0].id);
  const [newQContent, setNewQContent] = useState('');
  const [newQAnon, setNewQAnon] = useState(true);
  const [expandedQId, setExpandedQId] = useState<string | null>(questions[0]?.id || null);

  const pendingQuests = useMemo(() => microQuests.filter((q) => !q.completed), [microQuests]);
  const doneQuests = useMemo(() => microQuests.filter((q) => q.completed), [microQuests]);
  const weakestKp = useMemo(
    () => [...knowledgePoints].sort((a, b) => (student.mastery[a.id] ?? 0) - (student.mastery[b.id] ?? 0))[0],
    [knowledgePoints, student.mastery]
  );
  const currentAsg = assignments.find((a) => a.id === selectedAsgId) || assignments[0];
  const mySubmissions = submissions.filter((s) => s.studentId === student.id);

  const nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

  const handleQuickCapture = () => {
    if (!quickQuestion.trim()) return;
    onAskQuestion(weakestKp.id, quickQuestion.trim(), true);
    setQuickQuestion('');
    showToast('已匿名存入同问墙');
  };

  const handleOpenLifesaver = async () => {
    setLifesaverOpen(true);
    setLifesaverLoading(true);
    const md = await generateLifesaverGuide(student, knowledgePoints, aiConfig);
    setLifesaverText(md);
    setLifesaverLoading(false);
  };

  const handleSendChat = async (preset?: string) => {
    const text = (preset ?? chatInput).trim();
    if (!text || chatSending) return;
    setChatInput('');
    setChatSending(true);
    const { reply, matchedKpId } = await generateTutorReply(text, student, knowledgePoints, aiConfig);
    onAddChatMessages(text, reply, matchedKpId);
    setChatSending(false);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  const handleSubmitAsg = async () => {
    if (!submissionText.trim() || !currentAsg || submitting) return;
    setSubmitting(true);
    const res = await preGradeSubmission(submissionText, currentAsg.rubric, currentAsg.title, aiConfig);
    const sub: Submission = {
      id: `sub-${Date.now()}`,
      assignmentId: currentAsg.id,
      studentId: student.id,
      studentName: student.name,
      studentNo: student.studentNo,
      content: submissionText.trim(),
      submittedAt: '刚刚',
      aiScore: res.aiScore,
      aiSummary: res.aiSummary,
      aiStrengths: res.aiStrengths,
      aiGaps: res.aiGaps,
      aiFlag: res.aiFlag,
      aiFlagReason: res.aiFlagReason,
      status: 'pending_review',
      verificationQuestion: res.verificationQuestion,
      verificationPassed: !state.opsConfig.automation.antiCopyVerify,
    };
    onCreateSubmission(sub);
    setSubmitting(false);
    setSubmissionText('');
    if (state.opsConfig.automation.antiCopyVerify) {
      setActiveVerifySub(sub);
      setVerifyAnswer('');
      setVerifyFeedback(null);
    } else {
      showToast(`已提交，初评 ${sub.aiScore} 分`);
    }
  };

  const handleVerify = async () => {
    if (!activeVerifySub || !verifyAnswer.trim() || verifying) return;
    setVerifying(true);
    const res = await evaluateVerificationAnswer(verifyAnswer, aiConfig);
    setVerifyFeedback(res);
    setVerifying(false);
    if (res.passed) {
      onVerifySubmission(activeVerifySub.id, true);
      showToast('验真通过');
    }
  };

  return (
    <div className="relative w-full h-screen flex flex-col items-center justify-between overflow-hidden">
      {/* Glacier ambient backdrop */}
      <div className="fixed inset-0 pointer-events-none ambient-field -z-10" aria-hidden="true" />

      {/* Top Simulator Control Bar (Desktop + Mobile Return to Teacher Console) */}
      <div className="w-full px-4 sm:px-6 h-14 flex items-center justify-between gap-3 shrink-0 z-20">
        <button
          type="button"
          onClick={onExitSimulator}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] glacial-card-subtle text-[12.5px] font-medium text-[#141928] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>返回教师端</span>
        </button>

        <div className="flex items-center gap-2 text-[12px]">
          <span className="hidden sm:inline text-[#5C6A80]">学生手机端模拟</span>
          <select
            value={student.id}
            onChange={(e) => onSelectStudent(e.target.value)}
            aria-label="切换模拟学生"
            className="rounded-[9px] glacial-card-subtle px-2.5 py-1.5 text-[12px] font-medium text-[#141928] outline-none cursor-pointer"
          >
            {state.students.map((s) => (
              <option key={s.id} value={s.id}>
                视角：{s.name}（{s.major}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Centered Mobile Phone Simulator on Desktop / Edge-to-Edge Full Mobile on Real Phones */}
      <div className="flex-1 w-full flex items-center justify-center sm:px-4 sm:pb-5 min-h-0">
        <div className="w-full h-full sm:w-[396px] sm:h-[min(812px,100%)] sm:rounded-[46px] sm:p-[10px] sm:phone-bezel flex flex-col overflow-hidden">
          <div className="relative w-full h-full sm:rounded-[37px] phone-screen flex flex-col overflow-hidden sm:border sm:border-white/75">
            {/* Simulated Mobile Status Bar (Desktop Preview Only) */}
            <div className="hidden sm:flex items-center justify-between px-6 pt-3 pb-1.5 text-[11px] font-semibold text-[#141928] shrink-0 select-none">
              <span className="tabular">{nowStr}</span>
              <div className="w-20 h-[18px] rounded-full bg-[#141928]/90" />
              <div className="flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 stroke-[2]" />
                <div className="w-5 h-2.5 rounded-[3px] border border-[#141928]/75 p-[1.5px] flex items-center">
                  <div className="w-full h-full rounded-[1px] bg-[#141928]" />
                </div>
              </div>
            </div>

            {/* Mobile App Header */}
            <header className="px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
              <div>
                <div className="text-[16px] font-semibold tracking-tight text-[#141928]">{opsConfig.courseTitle}</div>
                <div className="text-[11px] text-[#637288]">{student.name} · {student.major}</div>
              </div>
              <button
                type="button"
                onClick={handleOpenLifesaver}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] bg-[#141928] text-white text-[11.5px] font-medium shadow-xs cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>考前急救单</span>
              </button>
            </header>

            {/* Scrollable Mobile Content Area */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 pb-4 space-y-4 min-h-0">
              {/* MOBILE TAB 1: MICRO-QUESTS + GLASS CIRCULAR MASTERY GAUGES */}
              {activeTab === 'tasks' && (
                <>
                  {/* Quick Capture */}
                  <div className="recessed-input rounded-[12px] px-3 py-2 flex items-center gap-2">
                    <Plus className="w-3.5 h-3.5 text-[#6B7689] shrink-0" />
                    <input
                      type="text"
                      value={quickQuestion}
                      onChange={(e) => setQuickQuestion(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleQuickCapture()}
                      placeholder="记一条课下疑问，匿名发至同问墙…"
                      className="flex-1 bg-transparent text-[12.5px] text-[#141928] placeholder:text-[#7C8799] outline-none min-w-0"
                    />
                  </div>

                  {/* Pending Quests (Zero Letter Prefixes, Zero Points/Duration Clutter) */}
                  <div>
                    <GroupHeader
                      title="待完成微测"
                      count={pendingQuests.length}
                      open={openPending}
                      onToggle={() => setOpenPending((v) => !v)}
                    />
                    {openPending && (
                      <div className="space-y-2 mt-1">
                        {pendingQuests.length === 0 ? (
                          <div className="py-4 text-center text-[12px] text-[#7A869A]">全部微测已完成</div>
                        ) : (
                          pendingQuests.map((q) => {
                            const expanded = activeQuestId === q.id;
                            const picked = draftChoice[q.id];
                            return (
                              <div key={q.id} className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveQuestId(expanded ? null : q.id)}
                                  className={`w-full px-3 py-2.5 rounded-[12px] flex items-center justify-between gap-2 text-left cursor-pointer ${
                                    expanded ? 'hatched-row' : 'glacial-card-subtle'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#637288] shrink-0" />
                                    <span className="text-[13px] font-medium text-[#141928] truncate">{q.title}</span>
                                  </span>
                                </button>

                                {expanded && (
                                  <div className="glacial-card rounded-[15px] p-3.5 space-y-2.5">
                                    <p className="text-[12.5px] text-[#1C2436] leading-relaxed">{q.question}</p>
                                    <div className="space-y-1.5">
                                      {q.options.map((opt, idx) => {
                                        const selected = picked === idx;
                                        return (
                                          <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setDraftChoice((p) => ({ ...p, [q.id]: idx }))}
                                            className={`w-full px-3 py-2 rounded-[10px] text-left text-[12px] border transition-colors cursor-pointer ${
                                              selected
                                                ? 'bg-[#141928] text-white border-[#141928]'
                                                : 'bg-white/75 text-[#2C3548] border-white hover:bg-white'
                                            }`}
                                          >
                                            {opt}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div className="flex justify-end pt-1">
                                      <button
                                        type="button"
                                        disabled={picked === undefined}
                                        onClick={() => {
                                          if (picked === undefined) return;
                                          const ok = picked === q.correctIndex;
                                          onCompleteQuest(q.id, picked, ok);
                                          setActiveQuestId(null);
                                          showToast(ok ? '回答正确，掌握度已提升' : `已记录错点：${q.explanation}`);
                                        }}
                                        className="px-3.5 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] font-medium cursor-pointer"
                                      >
                                        提交答案
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {/* Knowledge Mastery: 2-Column Apple Glass Circular Percentage Gauges */}
                  <div>
                    <GroupHeader
                      title="知识掌握度"
                      count={knowledgePoints.length}
                      open={openMastery}
                      onToggle={() => setOpenMastery((v) => !v)}
                    />
                    {openMastery && (
                      <div className="grid grid-cols-2 gap-2.5 mt-1">
                        {knowledgePoints.map((kp) => {
                          const val = student.mastery[kp.id] ?? 0;
                          return (
                            <button
                              key={kp.id}
                              type="button"
                              onClick={() => {
                                onChangeTab('tutor');
                                handleSendChat(`讲解「${kp.title}」的核心要点`);
                              }}
                              className="glacial-card-subtle rounded-[16px] p-3 flex flex-col items-center text-center gap-2 cursor-pointer"
                            >
                              <GlassRadialGauge value={val} size={62} strokeWidth={5.5} />
                              <span className="text-[12px] font-medium text-[#1C2436] leading-snug">{kp.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Completed */}
                  <div>
                    <GroupHeader
                      title="已完成"
                      count={doneQuests.length}
                      open={openDone}
                      onToggle={() => setOpenDone((v) => !v)}
                    />
                    {openDone && (
                      <div className="space-y-1.5 mt-1">
                        {doneQuests.map((q) => (
                          <div
                            key={q.id}
                            className="px-3 py-2 rounded-[11px] bg-white/45 border border-white/75 flex items-center gap-2 text-[12px] text-[#6B7689]"
                          >
                            <Check className="w-3.5 h-3.5 text-[#2E7D5B] shrink-0" />
                            <span className="truncate line-through decoration-slate-400/60">{q.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* MOBILE TAB 2: AI TUTOR */}
              {activeTab === 'tutor' && (
                <div className="flex flex-col h-full min-h-[440px]">
                  <div className="flex items-center justify-between pb-2.5">
                    <span className="text-[14px] font-semibold text-[#141928]">课后助教</span>
                    <div className="inline-flex p-0.5 rounded-[9px] glass-track">
                      {(
                        [
                          { key: 'gentle', label: '引导' },
                          { key: 'concise', label: '精简' },
                          { key: 'mentor', label: '反问' },
                        ] as { key: TutorPersona; label: string }[]
                      ).map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => onChangePersona(p.key)}
                          className={`px-2 py-0.5 rounded-[6px] text-[11px] cursor-pointer ${
                            aiConfig.persona === p.key ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar">
                    {['含受控源求等效电阻', '电容电流能否跃变', '复阻抗为何矢量合成', '串联谐振过压原因'].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSendChat(prompt)}
                        className="px-2.5 py-1 rounded-[8px] bg-white/70 border border-white text-[11.5px] text-[#3B475C] whitespace-nowrap cursor-pointer shrink-0"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 space-y-2.5 py-1">
                    {chatHistory.map((m) => {
                      const isUser = m.role === 'user';
                      return (
                        <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[86%] rounded-[14px] px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-line ${
                              isUser ? 'bg-[#141928] text-white' : 'glacial-card text-[#1F2739]'
                            }`}
                          >
                            {m.content}
                          </div>
                        </div>
                      );
                    })}
                    {chatSending && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[11px] bg-white/75 text-[11.5px] text-[#6B7689]">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>思考中</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="recessed-input rounded-[12px] px-2.5 py-1.5 flex items-center gap-2 mt-2 sticky bottom-0">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                      placeholder="输入电路问题或半截思路…"
                      className="flex-1 bg-transparent text-[12.5px] text-[#141928] placeholder:text-[#7C8799] outline-none"
                    />
                    <button
                      type="button"
                      disabled={chatSending || !chatInput.trim()}
                      onClick={() => handleSendChat()}
                      className="w-7 h-7 rounded-[8px] bg-[#141928] disabled:bg-[#C6D1DE] text-white flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* MOBILE TAB 3: ASSIGNMENTS + 10S VERIFICATION */}
              {activeTab === 'assignments' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {assignments.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAsgId(a.id)}
                        className={`px-2.5 py-1 rounded-[8px] text-[11.5px] cursor-pointer ${
                          selectedAsgId === a.id
                            ? 'bg-[#141928] text-white font-medium'
                            : 'bg-white/65 text-[#4D596E] border border-white'
                        }`}
                      >
                        {a.title}
                      </button>
                    ))}
                  </div>

                  {currentAsg && (
                    <div className="glacial-card rounded-[15px] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7689]">
                        <span>截止：{currentAsg.deadline}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSubmissionText(
                                '取电阻 10 千欧、电容 0.1 微法，理论时间常数为 1.00 毫秒。换路瞬间电容初始电压 0 伏不跃变，稳态 5 伏。示波器测得升至 3.16 伏耗时 1.04 毫秒，偏大 4%，主因为电容容差及信号源内阻叠加。'
                              )
                            }
                            className="px-2 py-0.5 rounded-[6px] bg-white/75 border border-white text-[#2D384D] cursor-pointer"
                          >
                            示例作答
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSubmissionText(
                                '综上所述，随着现代电子技术的飞速发展，一阶动态电路起着至关重要的作用。一方面时间常数决定响应快慢；另一方面三要素法非常有效。总而言之，掌握暂态分析十分关键。'
                              )
                            }
                            className="px-2 py-0.5 rounded-[6px] bg-white/75 border border-white text-[#2D384D] cursor-pointer"
                          >
                            模板测试
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {currentAsg.rubric.map((r, i) => (
                          <div key={i} className="text-[11px] text-[#536075] px-2 py-1 rounded-[7px] glass-well">
                            {r}
                          </div>
                        ))}
                      </div>

                      <textarea
                        rows={4}
                        value={submissionText}
                        onChange={(e) => setSubmissionText(e.target.value)}
                        placeholder="输入元件参数、实测波形读数与误差原因…"
                        className="w-full rounded-[11px] bg-white/60 border border-white/85 p-2.5 text-[12.5px] text-[#141928] outline-none focus:bg-white/90"
                      />

                      <button
                        type="button"
                        disabled={submitting || !submissionText.trim()}
                        onClick={handleSubmitAsg}
                        className="w-full py-2 rounded-[10px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                        <span>{submitting ? '初评中' : '提交并验真'}</span>
                      </button>
                    </div>
                  )}

                  {activeVerifySub && (
                    <div className="glacial-card rounded-[15px] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141928]">
                          <StatusDot tone={activeVerifySub.aiFlag === 'normal' ? 'ok' : 'risk'} />
                          10 秒验真
                        </span>
                        <span className="id-chip px-2 py-0.5 rounded-[6px] text-[11px] font-medium">
                          {activeVerifySub.aiScore} 分
                        </span>
                      </div>
                      {activeVerifySub.aiFlag !== 'normal' && (
                        <div className="text-[11.5px] text-[#8E3939] bg-[#B84A4A]/[0.08] px-2.5 py-1.5 rounded-[8px]">
                          {activeVerifySub.aiFlagReason}
                        </div>
                      )}
                      <div className="text-[12px] text-[#4C586D]">{activeVerifySub.aiSummary}</div>
                      <div className="text-[12.5px] font-medium text-[#141928]">
                        追问：{activeVerifySub.verificationQuestion}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={verifyAnswer}
                          onChange={(e) => setVerifyAnswer(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                          placeholder="一句话作答…"
                          className="flex-1 rounded-[9px] bg-white/65 border border-white/85 px-2.5 py-1.5 text-[12px] outline-none"
                        />
                        <button
                          type="button"
                          disabled={verifying || !verifyAnswer.trim()}
                          onClick={handleVerify}
                          className="px-3 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[11.5px] cursor-pointer"
                        >
                          确认
                        </button>
                      </div>
                      {verifyFeedback && (
                        <div className={`text-[11.5px] ${verifyFeedback.passed ? 'text-[#2E7D5B]' : 'text-[#A66A20]'}`}>
                          {verifyFeedback.feedback}
                        </div>
                      )}
                    </div>
                  )}

                  {mySubmissions.length > 0 && (
                    <div className="space-y-1.5">
                      {mySubmissions.map((s) => (
                        <div
                          key={s.id}
                          className="glacial-card-subtle rounded-[11px] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                        >
                          <span className="truncate text-[#263042]">{s.aiSummary}</span>
                          <span className="id-chip px-2 py-0.5 rounded-[6px] text-[11px] shrink-0">
                            {s.aiScore} 分
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MOBILE TAB 4: ANONYMOUS Q&A WALL */}
              {activeTab === 'community' && (
                <div className="space-y-3">
                  <div className="glacial-card-subtle rounded-[13px] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={newQKpId}
                        onChange={(e) => setNewQKpId(e.target.value)}
                        className="bg-white/80 rounded-[8px] px-2 py-1 text-[11.5px] text-[#2A3346] border border-white outline-none max-w-[180px]"
                      >
                        {knowledgePoints.map((kp) => (
                          <option key={kp.id} value={kp.id}>
                            {kp.title}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#6B7689] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newQAnon}
                          onChange={(e) => setNewQAnon(e.target.checked)}
                          className="accent-[#141928]"
                        />
                        匿名
                      </label>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newQContent}
                        onChange={(e) => setNewQContent(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newQContent.trim()) {
                            onAskQuestion(newQKpId, newQContent.trim(), newQAnon);
                            setNewQContent('');
                            showToast('已发布至同问墙');
                          }
                        }}
                        placeholder="提出卡点疑问…"
                        className="flex-1 rounded-[9px] bg-white/65 border border-white/85 px-2.5 py-1.5 text-[12px] outline-none"
                      />
                      <button
                        type="button"
                        disabled={!newQContent.trim()}
                        onClick={() => {
                          onAskQuestion(newQKpId, newQContent.trim(), newQAnon);
                          setNewQContent('');
                          showToast('已发布至同问墙');
                        }}
                        className="px-3 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[11.5px] cursor-pointer"
                      >
                        发布
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {[...questions]
                      .sort((a, b) => b.upvotes - a.upvotes)
                      .map((q) => {
                        const expanded = expandedQId === q.id;
                        return (
                          <div key={q.id} className="space-y-1.5">
                            <div
                              onClick={() => setExpandedQId(expanded ? null : q.id)}
                              className={`px-3 py-2.5 rounded-[12px] flex items-center justify-between gap-2 cursor-pointer ${
                                expanded ? 'hatched-row' : 'glacial-card-subtle'
                              }`}
                            >
                              <span className="text-[12.5px] font-medium text-[#1C2436] truncate">{q.clusterTitle}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpvoteQuestion(q.id);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] text-[11px] tabular cursor-pointer shrink-0 ${
                                  q.upvotedByMe
                                    ? 'bg-[#141928] text-white'
                                    : 'bg-white/80 text-[#3B475C] border border-white'
                                }`}
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span>{q.upvotes}</span>
                              </button>
                            </div>

                            {expanded && (
                              <div className="glacial-card rounded-[14px] p-3.5 space-y-2 text-[12px]">
                                <div className="text-[#4B576C]">{q.content}</div>
                                <div className="p-2.5 rounded-[10px] glass-well text-[#1F2739] leading-relaxed">
                                  <span className="text-[10.5px] font-semibold text-[#5A677C] block mb-0.5">
                                    {q.officialReply ? '教师统一回复' : '参考思路'}
                                  </span>
                                  {q.officialReply || q.aiDraftReply}
                                </div>
                                {q.officialReply && (
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onConfirmQuestionStatus(q.id, 'understood');
                                        showToast('已标记已理解');
                                      }}
                                      className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                                        q.studentConfirmed === 'understood'
                                          ? 'bg-[#141928] text-white'
                                          : 'bg-white/75 text-[#2F3A4E]'
                                      }`}
                                    >
                                      已懂
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onConfirmQuestionStatus(q.id, 'still_confused');
                                        showToast('已回流至教师待办');
                                      }}
                                      className={`px-2.5 py-1 rounded-[7px] cursor-pointer ${
                                        q.studentConfirmed === 'still_confused'
                                          ? 'bg-[#B84A4A] text-white'
                                          : 'bg-white/75 text-[#2F3A4E]'
                                      }`}
                                    >
                                      仍存疑
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Mobile Bottom Glass Dock Inside Phone Screen */}
            <nav
              aria-label="学生端手机底部导航"
              className="mobile-glass-dock px-3 pt-1.5 pb-2.5 shrink-0"
            >
              <div className="grid grid-cols-4 gap-1">
                {MOBILE_TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => onChangeTab(tab.key)}
                      className={`relative flex flex-col items-center justify-center py-1.5 rounded-[12px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/80 text-[#141928] font-medium shadow-[0_4px_10px_-4px_rgba(24,48,78,0.16)] border border-white'
                          : 'text-[#637288] border border-transparent'
                      }`}
                    >
                      <span>{tab.icon}</span>
                      <span className="text-[10px] mt-0.5">{tab.label}</span>
                      {tab.key === 'tasks' && pendingQuests.length > 0 && !active && (
                        <span className="absolute top-1.5 right-4 w-1.5 h-1.5 rounded-full bg-[#141928]" />
                      )}
                    </button>
                  );
                })}
              </div>
              {/* Simulated Home Indicator Bar on Desktop */}
              <div className="hidden sm:block w-28 h-1 rounded-full bg-[#141928]/20 mx-auto mt-2" />
            </nav>

            {/* Lifesaver Modal scoped cleanly inside the Mobile Screen */}
            {lifesaverOpen && (
              <div
                className="absolute inset-0 z-30 bg-[#141928]/30 backdrop-blur-xs flex items-end"
                onClick={() => setLifesaverOpen(false)}
              >
                <div
                  className="w-full glacial-card rounded-t-[24px] max-h-[80%] flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-4 py-3 border-b border-white/75 flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-[#141928]">个人考前急救单</span>
                    <button
                      type="button"
                      onClick={() => setLifesaverOpen(false)}
                      className="p-1 rounded-[7px] text-[#6B7689] hover:bg-white/60 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 overflow-y-auto text-[12px] text-[#263042] leading-relaxed whitespace-pre-line">
                    {lifesaverLoading ? (
                      <div className="py-8 flex items-center justify-center gap-2 text-[#6B7689]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>生成中…</span>
                      </div>
                    ) : (
                      lifesaverText
                    )}
                  </div>
                  {!lifesaverLoading && (
                    <div className="px-4 py-2.5 border-t border-white/75 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(lifesaverText);
                          showToast('已复制急救单');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#141928] text-white text-[11.5px] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复制</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
