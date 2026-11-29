import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Copy,
  Database,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  generateMicroQuestsFromNotes,
  generateTeacherCopilotReply,
  generateTeacherDiagnosisBrief,
} from '../services/aiService';
import { AppState, MicroQuest, ResourceFile } from '../types';
import { MinimalSwitch } from './MinimalWidgets';

type AIMode = 'chat' | 'quiz' | 'diagnose';

export interface TeacherAIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedTitle?: string;
  suggestedKpId?: string;
  savedToDb?: boolean;
}

const KP_SHORT_LABELS: Record<string, string> = {
  'kp-kcl': '基尔霍夫',
  'kp-thevenin': '戴维南等效',
  'kp-node': '节点与网孔',
  'kp-transient': '一阶暂态',
  'kp-phasor': '正弦相量',
  'kp-resonance': '谐振与三相',
};

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#141928]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface TeacherAIWorkbenchProps {
  state: AppState;
  chatMessages: TeacherAIMessage[];
  onUpdateChatMessages: React.Dispatch<React.SetStateAction<TeacherAIMessage[]>>;
  onPublishMicroQuests: (quests: MicroQuest[]) => void;
  onUploadResource: (file: ResourceFile) => void;
  onToggleResourceAI: (resId: string) => void;
  onOpenModelSettings: () => void;
  showToast: (msg: string) => void;
}

export const TeacherAIWorkbench: React.FC<TeacherAIWorkbenchProps> = ({
  state,
  chatMessages,
  onUpdateChatMessages,
  onPublishMicroQuests,
  onUploadResource,
  onToggleResourceAI,
  onOpenModelSettings,
  showToast,
}) => {
  const { students, knowledgePoints, submissions, questions, resources, aiConfig, opsConfig } = state;

  const [mode, setMode] = useState<AIMode>('chat');
  const [showMountDrawer, setShowMountDrawer] = useState(false);

  // Live pure-number stats for grounding
  const kpWrongCounts = useMemo(
    () =>
      knowledgePoints.map((kp) => ({
        kp,
        short: KP_SHORT_LABELS[kp.id] || kp.title,
        wrongCount: students.filter((st) => st.wrongKpIds.includes(kp.id)).length,
      })),
    [knowledgePoints, students]
  );

  const sortedByWrong = useMemo(
    () => [...kpWrongCounts].sort((a, b) => b.wrongCount - a.wrongCount),
    [kpWrongCounts]
  );

  const mountedResources = useMemo(() => resources.filter((r) => r.mountedToAI), [resources]);
  const pendingSubsCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending_review').length,
    [submissions]
  );
  const flaggedSubsCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending_review' && s.aiFlag !== 'normal').length,
    [submissions]
  );
  const openQuestionsCount = useMemo(
    () => questions.filter((q) => !q.officialReply || q.studentConfirmed === 'still_confused').length,
    [questions]
  );

  // 1. Copilot Chat state (persisted across tab & simulator switches)
  const topKp = sortedByWrong[0];
  const secondKp = sortedByWrong[1];
  const welcomeMessage = useMemo<TeacherAIMessage>(
    () => ({
      id: 't-ai-welcome',
      role: 'assistant',
      timestamp: '刚刚',
      suggestedTitle: '今日学情错题速览.md',
      suggestedKpId: topKp?.kp.id,
      content: `周老师好，我已同步《${opsConfig.courseTitle}》最新课下数据：\n\n• 当前错题最集中在「${topKp?.short || '一阶暂态'}」（${topKp?.wrongCount ?? 0} 人做错）与「${secondKp?.short || '戴维南等效'}」（${secondKp?.wrongCount ?? 0} 人做错）；\n• 资料库已挂载 ${mountedResources.length} 份课件，待审作业 ${pendingSubsCount} 份，待处理高频答疑 ${openQuestionsCount} 条。\n\n可直接点选下方快捷指令，或输入任何备课、出题、复讲需求。`,
    }),
    [opsConfig.courseTitle, topKp, secondKp, mountedResources.length, pendingSubsCount, openQuestionsCount]
  );
  const messages = chatMessages.length > 0 ? chatMessages : [welcomeMessage];
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // 2. Smart Quiz Generator state
  const [selectedKpId, setSelectedKpId] = useState<string>(topKp?.kp.id || knowledgePoints[0]?.id || 'kp-transient');
  const [sourceNotes, setSourceNotes] = useState('');
  const [selectedSourceFileId, setSelectedSourceFileId] = useState<string | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [draftQuests, setDraftQuests] = useState<MicroQuest[]>([]);

  // 3. Diagnosis Brief state
  const [activeBriefKind, setActiveBriefKind] = useState<'reteach' | 'grouping' | 'homework' | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefResult, setBriefResult] = useState<{ title: string; content: string; kpId?: string; saved?: boolean } | null>(null);

  const quickPrompts = [
    '梳理本周高频错点与下节 10 分钟复讲提纲',
    '按错点数生成分层课后跟进名单',
    '针对作业预警与未验真情况起草讲评话术',
    '结合资料库已挂载课件设计课后辅导方案',
  ];

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制到剪贴板');
    } catch {
      showToast('已准备好文本内容');
    }
  };

  const handleSaveTextToDatabase = (title: string, content: string, kpId?: string, msgId?: string) => {
    const cleanTitle = title.endsWith('.md') ? title : `${title}.md`;
    const plainText = content.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    const newRes: ResourceFile = {
      id: `res-ai-${Date.now()}`,
      name: cleanTitle,
      fileType: 'MD',
      sizeLabel: `${Math.max(12, Math.round(plainText.length / 8))} KB`,
      kpId: kpId || topKp?.kp.id || knowledgePoints[0]?.id || 'kp-transient',
      summary: plainText.slice(0, 72) + (plainText.length > 72 ? '…' : ''),
      uploaderName: `${opsConfig.teacherName} · AI 助教`,
      uploadedAt: `今天 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}`,
      publishedToPlaza: false, // 严格默认仅存教师私有资料库，绝不擅自公开到广场
      mountedToAI: true,
      likes: 0,
    };
    onUploadResource(newRes);
    if (msgId) {
      onUpdateChatMessages((prev) => {
        const base = prev.length > 0 ? prev : [welcomeMessage];
        return base.map((m) => (m.id === msgId ? { ...m, savedToDb: true } : m));
      });
    }
    showToast('已存入资料库（私有留存，可在资料库选择是否发到广场）');
  };

  const handleSendChat = async (presetText?: string) => {
    const text = (presetText ?? chatInput).trim();
    if (!text || chatLoading) return;
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const userMsg: TeacherAIMessage = {
      id: `tu-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: now,
    };
    onUpdateChatMessages((prev) => {
      const base = prev.length > 0 ? prev : [welcomeMessage];
      return [...base, userMsg];
    });
    if (!presetText) setChatInput('');
    setChatLoading(true);

    const res = await generateTeacherCopilotReply(text, state);
    const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    onUpdateChatMessages((prev) => {
      const base = prev.length > 0 ? prev : [welcomeMessage];
      return [
        ...base,
        {
          id: `ta-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          timestamp: replyTime,
          suggestedTitle: res.suggestedTitle,
          suggestedKpId: res.suggestedKpId,
        },
      ];
    });
    setChatLoading(false);
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 60);
  };

  const handleGenerateQuests = async () => {
    const kp = knowledgePoints.find((k) => k.id === selectedKpId) || knowledgePoints[0];
    if (!kp || quizLoading) return;
    setQuizLoading(true);
    const notesToUse = sourceNotes.trim() || `${kp.title}：${kp.keyTakeaway}。高频易错：${kp.commonPitfall}`;
    const generated = await generateMicroQuestsFromNotes(notesToUse, kp, aiConfig);
    setDraftQuests(generated);
    setQuizLoading(false);
    showToast(`已生成 ${generated.length} 道「${KP_SHORT_LABELS[kp.id] || kp.title}」微测草稿`);
  };

  const handlePublishDrafts = () => {
    if (draftQuests.length === 0) return;
    onPublishMicroQuests(draftQuests);
    showToast(`已发布 ${draftQuests.length} 道微测到学生端`);
    setDraftQuests([]);
  };

  const handleGenerateBrief = async (kind: 'reteach' | 'grouping' | 'homework') => {
    if (briefLoading) return;
    setActiveBriefKind(kind);
    setBriefLoading(true);
    const res = await generateTeacherDiagnosisBrief(kind, state);
    setBriefResult({ ...res, saved: false });
    setBriefLoading(false);
  };

  return (
    <div className={mode === 'chat' ? 'h-full flex flex-col gap-4 min-h-0' : 'space-y-5'}>
      {/* Top Sub-Mode Segmented Bar + Context Mount Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex p-1 rounded-[12px] glacial-card-subtle">
          {[
            { key: 'chat' as const, label: '教研对话', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { key: 'quiz' as const, label: '智能出题', icon: <Wand2 className="w-3.5 h-3.5" /> },
            { key: 'diagnose' as const, label: '复讲与诊断', icon: <BookOpenCheck className="w-3.5 h-3.5" /> },
          ].map((tab) => {
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMode(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] text-[12.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/90 text-[#141928] font-medium shadow-xs'
                    : 'text-[#5A677C] hover:text-[#141928]'
                }`}
              >
                <span className={active ? 'text-[#2F6ED4]' : 'text-[#738096]'}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMountDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12px] border transition-colors cursor-pointer ${
              showMountDrawer
                ? 'bg-[#EAF3FF] text-[#1D5BC6] border-[#5694F2]/45 font-medium shadow-xs'
                : 'glacial-card-subtle border-transparent text-[#334157] hover:bg-white/80'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>知识挂载</span>
            <span
              className={`px-1.5 py-0.5 rounded-[6px] text-[11px] tabular leading-none ${
                showMountDrawer ? 'bg-[#2F6ED4]/15 text-[#1D5BC6]' : 'bg-[#5694F2]/14 text-[#2F6ED4]'
              }`}
            >
              {mountedResources.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenModelSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] glacial-card-subtle text-[12px] text-[#536278] hover:text-[#141928] cursor-pointer"
            title="前往「我的」配置模型直连"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{aiConfig.mode === 'custom' && aiConfig.apiKey.trim() ? '自定义模型' : '内置电路引擎'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Knowledge Mount Panel (Direct sync with 资料库) */}
      {showMountDrawer && (
        <div className="glacial-card rounded-[16px] p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold text-[#141928]">资料库知识挂载控制</div>
              <div className="text-[12px] text-[#6B778C]">
                勾选开启的课件将作为 AI 教研对话、智能出题与复讲提纲的参考依据
              </div>
            </div>
            <span className="text-[12px] text-[#5B687D] tabular">
              已挂载 {mountedResources.length} / {resources.length} 份
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[168px] overflow-y-auto pr-0.5">
            {resources.map((res) => (
              <div
                key={res.id}
                className="glacial-card-subtle rounded-[12px] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0" />
                    <span className="text-[12.5px] font-medium text-[#141928] truncate">{res.name}</span>
                  </div>
                  <div className="text-[11px] text-[#758297] mt-0.5 truncate">
                    {res.fileType} · {res.sizeLabel} · {res.publishedToPlaza ? '已公开至广场' : '仅库内留存'}
                  </div>
                </div>
                <MinimalSwitch
                  checked={res.mountedToAI}
                  onChange={() => {
                    onToggleResourceAI(res.id);
                    showToast(res.mountedToAI ? '已从 AI 知识库卸载' : '已挂载到 AI 助教');
                  }}
                  label={`挂载 ${res.name}`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 1: 教研对话 */}
      {mode === 'chat' && (
        <div className="glacial-card rounded-[20px] flex-1 min-h-[360px] flex flex-col overflow-hidden">
          {/* Live Grounding Summary Bar */}
          <div className="px-5 py-3 border-b border-white/75 flex flex-wrap items-center justify-between gap-2 bg-white/30">
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#5A677C]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#141928]">
                <Layers className="w-3.5 h-3.5 text-[#2F6ED4]" />
                实时接入班级上下文
              </span>
              <span className="text-[#8B97AB]">·</span>
              <span className="tabular">在读 {students.length} 人</span>
              <span className="text-[#8B97AB]">·</span>
              <span className="tabular">挂载资料 {mountedResources.length} 份</span>
              <span className="text-[#8B97AB]">·</span>
              <span className="tabular">待审作业 {pendingSubsCount} 份</span>
              <span className="text-[#8B97AB]">·</span>
              <span className="tabular">待答疑 {openQuestionsCount} 条</span>
            </div>
          </div>

          {/* Chat Thread */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[84%] rounded-[16px] px-4 py-3 text-[13.5px] leading-[1.68] whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#141928] text-white'
                        : 'bg-white/82 border border-white text-[#1E2B3E] shadow-[0_6px_18px_-12px_rgba(24,48,78,0.18)]'
                    }`}
                  >
                    {isUser ? msg.content : renderFormattedText(msg.content)}

                    {!isUser && (
                      <div className="mt-3 pt-2.5 border-t border-[#E6EEF6] flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#8491A5]">{msg.timestamp}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.content)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11.5px] text-[#55637A] hover:bg-[#EDF3FA] hover:text-[#141928] transition-colors cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            disabled={msg.savedToDb}
                            onClick={() =>
                              handleSaveTextToDatabase(
                                msg.suggestedTitle || 'AI教研纪要.md',
                                msg.content,
                                msg.suggestedKpId,
                                msg.id
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11.5px] transition-colors cursor-pointer ${
                              msg.savedToDb
                                ? 'bg-[#E9F3FF] text-[#2F6ED4]'
                                : 'bg-[#F2F6FB] text-[#28364A] hover:bg-[#E7F0FA]'
                            }`}
                          >
                            {msg.savedToDb ? <Check className="w-3 h-3" /> : <FilePlus2 className="w-3 h-3" />}
                            <span>{msg.savedToDb ? '已存入资料库' : '存入资料库'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[14px] bg-white/80 border border-white text-[13px] text-[#5B687D]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6ED4]" />
                  <span>正在结合班级错题与资料库整理建议…</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Prompts + Composer */}
          <div className="px-5 py-3.5 border-t border-white/75 bg-white/35 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => handleSendChat(qp)}
                  className="px-3 py-1.5 rounded-[10px] bg-white/75 hover:bg-white border border-white text-[12px] text-[#3B4A61] hover:text-[#141928] transition-colors cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="输入教研指令，例如：梳理戴维南等效错题原因、起草课后辅导方案…"
                className="flex-1 h-10 px-3.5 rounded-[12px] bg-white/85 border border-white text-[13.5px] text-[#141928] placeholder:text-[#8A97AA] focus:outline-none focus:ring-2 focus:ring-[#5694F2]/30"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="h-10 px-4 rounded-[12px] bg-[#141928] disabled:bg-[#B8C5D6] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>发送</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODE 2: 智能出题 */}
      {mode === 'quiz' && (
        <div className="space-y-4">
          <div className="glacial-card rounded-[20px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[#141928]">智能生成课后微测</h2>
                <p className="text-[12.5px] text-[#69768B] mt-0.5">
                  按高频错点选择目标知识点，或直接引用资料库讲义片段，生成后可一键推送至学生手机端
                </p>
              </div>
            </div>

            {/* Step 1: Select KP with live pure-number error count */}
            <div className="space-y-2">
              <div className="text-[12.5px] font-medium text-[#3F4D63]">选择出题知识点</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {kpWrongCounts.map((item) => {
                  const active = selectedKpId === item.kp.id;
                  const hot = item.wrongCount >= 4;
                  return (
                    <button
                      key={item.kp.id}
                      type="button"
                      onClick={() => setSelectedKpId(item.kp.id)}
                      className={`rounded-[13px] px-3 py-2.5 text-left transition-colors cursor-pointer border ${
                        active
                          ? 'bg-white/95 border-[#5694F2]/60 shadow-xs'
                          : 'bg-white/55 border-white hover:bg-white/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12.5px] font-medium text-[#141928] truncate">{item.short}</span>
                        {hot && <span className="w-1.5 h-1.5 rounded-full bg-[#D95B5B] shrink-0" />}
                      </div>
                      <div className="text-[11.5px] text-[#6B778C] mt-1 tabular">
                        <span className={hot ? 'text-[#C84B4B] font-semibold' : 'text-[#2B374B] font-medium'}>
                          {item.wrongCount}
                        </span>{' '}
                        人做错
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Optional pick from 资料库 */}
            <div className="space-y-2">
              <div className="text-[12.5px] font-medium text-[#3F4D63]">快速引用资料库课件（可选）</div>
              <div className="flex flex-wrap gap-2">
                {resources.map((res) => {
                  const picked = selectedSourceFileId === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setSelectedSourceFileId(picked ? null : res.id);
                        if (!picked) {
                          if (res.kpId) setSelectedKpId(res.kpId);
                          setSourceNotes(`引用课件《${res.name}》：${res.summary}`);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12px] border transition-colors cursor-pointer ${
                        picked
                          ? 'bg-[#EAF3FF] text-[#1D5BC6] border-[#5694F2]/55 font-medium shadow-xs'
                          : 'bg-white/65 text-[#3B4A61] border-white hover:bg-white'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span className="max-w-[210px] truncate">{res.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Lecture Notes Textarea */}
            <div className="space-y-2">
              <div className="text-[12.5px] font-medium text-[#3F4D63]">讲义要点或板书补充（留空则自动按知识点核心要点出题）</div>
              <textarea
                rows={3}
                value={sourceNotes}
                onChange={(e) => setSourceNotes(e.target.value)}
                placeholder="例如：强调含受控源端口求等效电阻时不能置零受控源，必须采用外加测试电源法…"
                className="w-full rounded-[13px] px-3.5 py-2.5 bg-white/80 border border-white text-[13px] text-[#141928] placeholder:text-[#8A97AA] focus:outline-none focus:ring-2 focus:ring-[#5694F2]/30 resize-none"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={quizLoading}
                onClick={handleGenerateQuests}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[11px] bg-[#141928] text-white text-[13px] font-medium hover:opacity-92 transition-opacity cursor-pointer"
              >
                {quizLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                <span>{quizLoading ? '正在生成微测草稿…' : '生成课后微测草稿'}</span>
              </button>
            </div>
          </div>

          {/* Generated Draft Preview */}
          {draftQuests.length > 0 && (
            <div className="glacial-card rounded-[20px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14.5px] font-semibold text-[#141928]">
                    待发布微测草稿（{draftQuests.length} 题）
                  </div>
                  <div className="text-[12px] text-[#6B778C]">核对题干与答案无误后，一键推送到学生手机端</div>
                </div>
                <button
                  type="button"
                  onClick={handlePublishDrafts}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[11px] bg-[#2F6ED4] text-white text-[12.5px] font-medium hover:opacity-92 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>一键发布到学生端</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {draftQuests.map((q) => (
                  <div key={q.id} className="glacial-card-subtle rounded-[15px] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13.5px] font-semibold text-[#141928]">{q.title}</div>
                      <button
                        type="button"
                        onClick={() => setDraftQuests((prev) => prev.filter((item) => item.id !== q.id))}
                        title="移除此题"
                        className="p-1 rounded-[7px] text-[#7B889D] hover:text-[#C84B4B] hover:bg-white/70 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-[13px] text-[#2B374B] leading-relaxed">{q.question}</p>

                    <div className="space-y-1.5">
                      {q.options.map((opt, idx) => {
                        const isAnswer = idx === q.correctIndex;
                        const cleanOpt = opt.replace(/^[A-D][.、\s]+/, '');
                        return (
                          <div
                            key={idx}
                            className={`px-3 py-2 rounded-[10px] text-[12.5px] flex items-center justify-between gap-2 ${
                              isAnswer
                                ? 'bg-[#EAF3FF] text-[#1B4EA6] font-medium border border-[#5694F2]/30'
                                : 'bg-white/70 text-[#4B586E] border border-white'
                            }`}
                          >
                            <span>{cleanOpt}</span>
                            {isAnswer && (
                              <span className="inline-flex items-center gap-1 text-[11px] shrink-0">
                                <Check className="w-3 h-3" />
                                参考答案
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="text-[12px] text-[#667388] pt-1 border-t border-white/70">
                      解析：{q.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: 复讲与诊断 */}
      {mode === 'diagnose' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {[
              {
                kind: 'reteach' as const,
                title: '高频错点复讲提纲',
                meta: `聚焦「${topKp?.short || '一阶暂态'}」等前 2 个错点`,
                desc: '按全班做错人数自动定位下节课 10 分钟板书复讲步骤与高频避坑例题。',
              },
              {
                kind: 'grouping' as const,
                title: '分层课后跟进清单',
                meta: `覆盖全班 ${students.length} 名学生`,
                desc: '仅按做错知识点数量分为 3 档，生成克制、可执行的定向辅导动作。',
              },
              {
                kind: 'homework' as const,
                title: '作业共性讲评卡',
                meta: `待审 ${pendingSubsCount} 份 · 预警 ${flaggedSubsCount} 份`,
                desc: '梳理模板预警、内容偏短与未通过验真的共性问题，输出 5 分钟讲评脚本。',
              },
            ].map((card) => {
              const active = activeBriefKind === card.kind;
              return (
                <button
                  key={card.kind}
                  type="button"
                  onClick={() => handleGenerateBrief(card.kind)}
                  className={`text-left rounded-[18px] p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-white/95 border border-[#5694F2]/55 shadow-[0_10px_28px_-14px_rgba(47,110,212,0.28)]'
                      : 'glacial-card hover:bg-white/85'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14.5px] font-semibold text-[#141928]">{card.title}</span>
                      <Sparkles className={`w-4 h-4 shrink-0 ${active ? 'text-[#2F6ED4]' : 'text-[#8492A8]'}`} />
                    </div>
                    <div className="text-[12px] text-[#2F6ED4] font-medium tabular">{card.meta}</div>
                    <p className="text-[12.5px] text-[#616F85] leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="text-[12px] font-medium text-[#141928]">点击一键生成 →</div>
                </button>
              );
            })}
          </div>

          {briefLoading && (
            <div className="glacial-card rounded-[18px] p-6 flex items-center justify-center gap-2.5 text-[13.5px] text-[#5B687D]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2F6ED4]" />
              <span>正在依据实时错题与作业数据撰写教研材料…</span>
            </div>
          )}

          {!briefLoading && briefResult && (
            <div className="glacial-card rounded-[20px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/75">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#2F6ED4] shrink-0" />
                  <span className="text-[14.5px] font-semibold text-[#141928] truncate">{briefResult.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyText(briefResult.content)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] glacial-card-subtle text-[12px] text-[#3B4A61] hover:text-[#141928] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>复制内容</span>
                  </button>
                  <button
                    type="button"
                    disabled={briefResult.saved}
                    onClick={() => {
                      handleSaveTextToDatabase(briefResult.title, briefResult.content, briefResult.kpId);
                      setBriefResult((prev) => (prev ? { ...prev, saved: true } : prev));
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                      briefResult.saved ? 'bg-[#E9F3FF] text-[#2F6ED4]' : 'bg-[#141928] text-white'
                    }`}
                  >
                    {briefResult.saved ? <Check className="w-3.5 h-3.5" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                    <span>{briefResult.saved ? '已存入资料库' : '存入资料库（私有）'}</span>
                  </button>
                </div>
              </div>

              <div className="text-[13.5px] leading-[1.75] text-[#1E2B3E] whitespace-pre-wrap bg-white/65 border border-white rounded-[14px] p-4">
                {renderFormattedText(briefResult.content)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
