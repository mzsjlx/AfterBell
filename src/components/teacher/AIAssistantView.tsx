import { AssistantChat } from '../assistant/AssistantChat';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  FilePlus2,
  ListChecks,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  UserX,
  Wrench,
} from 'lucide-react';
import { AppState, MicroQuest, TeacherNavKey } from '../../types';
import { generateMicroQuestsFromNotes, generateTeacherCopilotReply } from '../../services/aiService';
import { LatticeLoader, SpecularButton, StatusMark, StatusPill, WarmTooltip } from '../ui/Primitives';

interface AIAssistantViewProps {
  state: AppState;
  selectedClassId: string;
  initialPrompt?: string;
  materialId?: string;
  onPublishQuests: (quests: MicroQuest[]) => void;
  onSaveToResources: (title: string, content: string, kpId?: string) => void;
  onApproveDraft: (draftId: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onTriggerNudge: (studentId: string) => void;
  onNavigate: (nav: TeacherNavKey) => void;
}

type RailTab = 'chat' | 'quiz' | 'missing' | 'grade_auto';

interface CopilotTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedTitle?: string;
  suggestedKpId?: string;
  saved?: boolean;
}

interface ClassChat {
  turns: CopilotTurn[];
  input: string;
  busy: boolean;
}

const emptyChat: ClassChat = { turns: [], input: '', busy: false };

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  state,
  selectedClassId,
  initialPrompt,
  materialId,
  onPublishQuests,
  onSaveToResources,
  onApproveDraft,
  onDiscardDraft,
  onTriggerNudge,
  onNavigate,
}) => {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railTab, setRailTab] = useState<RailTab>('chat');

  const [chats, setChats] = useState<Record<string, ClassChat>>({});
  const { turns, input: chatInput, busy: chatLoading } = chats[selectedClassId] ?? emptyChat;
  // In-flight replies belong to the class where the question was asked.
  function updateChat(change: (chat: ClassChat) => Partial<ClassChat>) {
    setChats(prev => {
      const current = prev[selectedClassId] ?? emptyChat;
      return { ...prev, [selectedClassId]: { ...current, ...change(current) } };
    });
  }
  const setChatInput = (input: string) => updateChat(() => ({ input }));
  const setChatLoading = (busy: boolean) => updateChat(() => ({ busy }));
  const setTurns = (change: (prev: CopilotTurn[]) => CopilotTurn[]) =>
    updateChat(chat => ({ turns: change(chat.turns) }));
  const sentInitial = useRef<string | undefined>(undefined);
  const [expandedToolId, setExpandedToolId] = useState<string | null>(null);

  const [quizStep, setQuizStep] = useState<1 | 2 | 3>(1);
  const [selectedKpId, setSelectedKpId] = useState<string>(state.knowledgePoints[1]?.id || 'kp-thevenin');
  const [quizNotes, setQuizNotes] = useState('含受控源戴维南等效电阻必须保留受控源，仅独立源置零，外加测试电源求端口电压电流比。');
  const [quizLoading, setQuizLoading] = useState(false);
  const [draftQuests, setDraftQuests] = useState<MicroQuest[]>([]);
  const [targetPushClass, setTargetPushClass] = useState<string>(selectedClassId === 'all' ? 'all' : selectedClassId);
  const [pushedDone, setPushedDone] = useState(false);
  const [nudgedStudents, setNudgedStudents] = useState<Record<string, boolean>>({});

  const scopedStudents = useMemo(
    () => (selectedClassId === 'all' ? state.students : state.students.filter((s) => s.classId === selectedClassId)),
    [state.students, selectedClassId]
  );

  const missingStudents = useMemo(
    () => scopedStudents.filter((s) => s.submittedCount < state.assignments.length),
    [scopedStudents, state.assignments.length]
  );

  const scopeLabel = state.classes.find(c => c.id === selectedClassId)?.name ?? '全部班级';
  const inScope = (item: { classId: string }) => selectedClassId === 'all' || item.classId === selectedClassId;
  const drafts = state.dailyRun.toolDrafts.filter(inScope);
  const classData = {
    ...state, students: scopedStudents,
    questions: state.questions.filter(inScope), submissions: state.submissions.filter(inScope),
  };

  const handleSendChat = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? chatInput).trim();
    if (!prompt || chatLoading) return;
    setChatInput('');
    setTurns(prev => [...prev, { id: 'u-' + Date.now(), role: 'user', content: prompt }]);
    setChatLoading(true);
    try {
      const res = await generateTeacherCopilotReply(prompt, classData, materialId, turns);
      setTurns(prev => [...prev, {
        id: 'a-' + Date.now(), role: 'assistant', content: res.reply,
        suggestedTitle: res.suggestedTitle, suggestedKpId: res.suggestedKpId,
      }]);
    } catch {
      setTurns(prev => [...prev, { id: 'error-' + Date.now(), role: 'assistant', content: '暂时无法回复，请稍后重试。' }]);
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && sentInitial.current !== initialPrompt) {
      sentInitial.current = initialPrompt;
      setRailTab('chat');
      void handleSendChat(initialPrompt);
    }
  }, [initialPrompt]);

  const handleGenerateQuests = async () => {
    const kp = state.knowledgePoints.find((k) => k.id === selectedKpId) || state.knowledgePoints[0];
    setQuizLoading(true);
    const list = await generateMicroQuestsFromNotes(quizNotes, kp, state.aiConfig);
    setQuizLoading(false);
    setDraftQuests(list);
    setQuizStep(2);
    setPushedDone(false);
  };

  const railItems: { key: RailTab; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
    { key: 'chat', label: '智能对话', icon: MessageSquare },
    { key: 'quiz', label: '出题推送', icon: Sparkles },
    { key: 'missing', label: '未交名单', icon: UserX },
    { key: 'grade_auto', label: '批改队列', icon: CheckCircle2 },
  ];

  return (
    <div className="surface-card overflow-hidden flex h-full min-h-[480px]">
      {/* Collapsible Vertical Rail (156px / 58px Icon-Only + Tooltip) */}
      <aside
        className={`shrink-0 border-r border-[var(--border)] bg-[var(--l4-recessed)]/50 flex flex-col transition-[width] duration-150 ${
          railCollapsed ? 'w-[58px]' : 'w-[160px]'
        }`}
      >
        <div className="h-12 px-3 border-b border-[var(--border)] flex items-center justify-between">
          {!railCollapsed && <span className="text-[12.5px] font-semibold">技能切换</span>}
          <WarmTooltip label={railCollapsed ? '展开' : '折叠为图标'} side="right">
            <button
              type="button"
              onClick={() => setRailCollapsed((v) => !v)}
              className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--neutral-soft)] cursor-pointer mx-auto"
            >
              {railCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </WarmTooltip>
        </div>

        <nav className="p-2 space-y-1 flex-1">
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = railTab === item.key;
            const btn = (
              <button
                type="button"
                onClick={() => setRailTab(item.key)}
                className={`w-full h-10 rounded-[11px] flex items-center gap-2.5 transition-colors cursor-pointer ${
                  railCollapsed ? 'justify-center px-0' : 'px-3'
                } ${
                  active
                    ? 'bg-[var(--l1-surface)] text-[var(--accent)] font-semibold shadow-xs border border-[var(--border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--neutral-soft)]'
                }`}
              >
                <Icon size={16} strokeWidth={1.7} />
                {!railCollapsed && <span className="text-[13px] truncate">{item.label}</span>}
              </button>
            );
            return railCollapsed ? (
              <WarmTooltip key={item.key} label={item.label} side="right">
                {btn}
              </WarmTooltip>
            ) : (
              <div key={item.key}>{btn}</div>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col overflow-y-auto">
        {railTab === 'chat' && (
          <AssistantChat
            key={selectedClassId}
            audience="teacher"
            greeting={`${state.opsConfig.teacherName.slice(0, 1)}老师好，我是小铃`}
            subtitle={`《${state.opsConfig.courseTitle}》· ${scopeLabel}，今天想从哪里开始？`}
            busy={chatLoading}
            draft={chatInput}
            onDraft={setChatInput}
            onSend={handleSendChat}
            prompts={['核对未交作业名单', '梳理高频错点复讲提纲', '生成分层跟进名单', '起草作业讲评脚本']}
            messages={turns.map(turn => ({
              ...turn,
              action: turn.suggestedTitle && (
                <div className="flex justify-end mt-3">
                  <SpecularButton variant="secondary" size="sm" disabled={turn.saved} onClick={() => {
                    onSaveToResources(turn.suggestedTitle!, turn.content, turn.suggestedKpId);
                    setTurns(prev => prev.map(item => item.id === turn.id ? { ...item, saved: true } : item));
                  }}>
                    {turn.saved ? <StatusMark size={13} /> : <FilePlus2 size={13} />}
                    {turn.saved ? '已存入资料库' : '存入资料库'}
                  </SpecularButton>
                </div>
              ),
            }))}
            toolbar={drafts.length > 0 && (
              <details className="bell-toolbar" onKeyDown={event => {
                if (event.key === 'Escape') event.currentTarget.open = false;
              }} onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}>
                <summary><Wrench size={15} />教学草稿 · {drafts.length}</summary>
                <div className="space-y-2">
                {drafts.map((td) => {
                  const open = expandedToolId === td.id;
                  return (
                    <div key={td.id} className="rounded-[13px] border border-[var(--border)] bg-[var(--l4-recessed)]/65 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedToolId(open ? null : td.id)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Wrench size={13} className="text-[var(--accent)] shrink-0" />
                          <span className="text-[12.5px] font-medium truncate">{td.title}</span>
                        </div>
                        <ChevronRight size={14} className={`text-[var(--text-muted)] shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
                      </button>
                      {open && (
                        <div className="px-3.5 pb-3 pt-2 border-t border-[var(--border)] space-y-2">
                          <p className="text-[12px] text-[var(--text-secondary)]">{td.content}</p>
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-[var(--text-muted)]">{td.evidence}</span>
                            {td.status === 'pending' ? (
                              <div className="flex gap-1.5">
                                <SpecularButton variant="primary" size="sm" onClick={() => onApproveDraft(td.id)}>采用</SpecularButton>
                                <SpecularButton variant="ghost" size="sm" onClick={() => onDiscardDraft(td.id)}>丢弃</SpecularButton>
                              </div>
                            ) : (
                              <StatusPill label={td.status === 'approved' ? '已采用' : '已丢弃'} tone={td.status === 'approved' ? 'positive' : 'neutral'} />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                </div>
              </details>
            )}
          />
        )}

        {railTab === 'quiz' && (
          <div className="p-6 max-w-[740px] space-y-5 view-enter">
            <h2 className="text-[18px] font-semibold">智能出题与定向推送</h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { n: 1 as const, label: '选知识点与要点' },
                { n: 2 as const, label: '核对微测题干' },
                { n: 3 as const, label: '推送至班级' },
              ].map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => (s.n === 1 || draftQuests.length > 0 ? setQuizStep(s.n) : undefined)}
                  className={`h-10 px-3 rounded-[11px] border text-left flex items-center gap-2 text-[13px] cursor-pointer ${
                    quizStep === s.n
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] font-medium'
                      : 'bg-[var(--l4-recessed)] border-[var(--border)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="font-mono-num text-[11px]">0{s.n}</span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>

            {quizStep === 1 && (
              <div className="space-y-3.5">
                <select
                  value={selectedKpId}
                  onChange={(e) => setSelectedKpId(e.target.value)}
                  className="w-full h-10 px-3 rounded-[11px] surface-recessed text-[13px] outline-none"
                >
                  {state.knowledgePoints.map((kp) => (
                    <option key={kp.id} value={kp.id} className="bg-[var(--l2-elevated)]">
                      {kp.chapter} · {kp.title}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={4}
                  value={quizNotes}
                  onChange={(e) => setQuizNotes(e.target.value)}
                  className="w-full p-3.5 rounded-[12px] surface-recessed text-[13px] outline-none"
                />
                <SpecularButton variant="primary" onClick={handleGenerateQuests} disabled={quizLoading}>
                  {quizLoading ? <LatticeLoader label="正在出题…" /> : <span>生成 2 道微测</span>}
                </SpecularButton>
              </div>
            )}

            {quizStep === 2 && (
              <div className="space-y-3.5">
                {draftQuests.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-[14px] bg-[var(--l4-recessed)] space-y-2">
                    <div className="font-medium text-[14px]">
                      {idx + 1}. {q.title}
                    </div>
                    <p className="text-[13px]">{q.question}</p>
                    <div className="space-y-1 text-[12.5px] text-[var(--text-secondary)]">
                      {q.options.map((opt, oi) => (
                        <div key={oi} className={oi === q.correctIndex ? 'text-[var(--positive)] font-medium' : ''}>
                          {String.fromCharCode(65 + oi)}. {opt}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  <SpecularButton variant="secondary" onClick={() => setQuizStep(1)}>重选</SpecularButton>
                  <SpecularButton variant="primary" onClick={() => setQuizStep(3)}>下一步：推送</SpecularButton>
                </div>
              </div>
            )}

            {quizStep === 3 && (
              <div className="space-y-4">
                <select
                  value={targetPushClass}
                  onChange={(e) => setTargetPushClass(e.target.value)}
                  className="w-full h-10 px-3 rounded-[11px] surface-recessed text-[13px] outline-none"
                >
                  <option value="all" className="bg-[var(--l2-elevated)]">全部班级（3 班同步）</option>
                  {state.classes.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[var(--l2-elevated)]">
                      {c.name}（{c.studentCount} 人）
                    </option>
                  ))}
                </select>
                <SpecularButton
                  variant="primary"
                  disabled={pushedDone}
                  onClick={() => {
                    onPublishQuests(draftQuests.map((q) => ({ ...q, targetClassId: targetPushClass })));
                    setPushedDone(true);
                  }}
                >
                  {pushedDone ? (
                    <>
                      <StatusMark size={14} />
                      <span>已推送到学生端</span>
                    </>
                  ) : (
                    <span>确认推送</span>
                  )}
                </SpecularButton>
              </div>
            )}
          </div>
        )}

        {railTab === 'missing' && (
          <div className="p-6 space-y-4 view-enter">
            <h2 className="text-[18px] font-semibold">未交作业名单（{missingStudents.length} 人）</h2>
            <table className="hairline-table">
              <thead>
                <tr>
                  <th>学生</th>
                  <th>班级</th>
                  <th>进度</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {missingStudents.map((st) => (
                  <tr key={st.id}>
                    <td className="font-medium">{st.name}</td>
                    <td className="text-[var(--text-secondary)]">
                      {state.classes.find((c) => c.id === st.classId)?.name}
                    </td>
                    <td className="font-mono-num">
                      {st.submittedCount} / {state.assignments.length}
                    </td>
                    <td className="text-right">
                      <SpecularButton
                        variant="secondary"
                        size="sm"
                        disabled={nudgedStudents[st.id]}
                        onClick={() => {
                          onTriggerNudge(st.id);
                          setNudgedStudents((p) => ({ ...p, [st.id]: true }));
                        }}
                      >
                        {nudgedStudents[st.id] ? (
                          <>
                            <Check size={13} />
                            <span>已提醒</span>
                          </>
                        ) : (
                          <span>发提醒</span>
                        )}
                      </SpecularButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {railTab === 'grade_auto' && (
          <div className="p-6 space-y-4 view-enter">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListChecks size={18} className="text-[var(--accent)]" />
                <h2 className="text-[18px] font-semibold">AI 初审队列速览</h2>
              </div>
              <SpecularButton variant="primary" size="sm" onClick={() => onNavigate('grading')}>
                打开完整初审台
              </SpecularButton>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {classData.submissions.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between">
                  <div>
                    <span className="font-medium mr-2">{sub.studentName}</span>
                    <span className="font-mono-num text-[13px] text-[var(--accent)]">{sub.aiScore} 分</span>
                  </div>
                  <StatusPill
                    label={sub.aiFlag !== 'normal' ? '重点关注' : sub.status === 'approved' ? '已解决' : '待解答'}
                    tone={sub.aiFlag !== 'normal' ? 'danger' : sub.status === 'approved' ? 'positive' : 'accent'}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
