import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  FilePlus2,
  FileText,
  Folder,
  Loader2,
  PanelLeft,
  Play,
  Plus,
  Search,
  Send,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  AgentGradeTierItem,
  AgentMissingHomeworkItem,
  runTeacherAgentTask,
} from '../services/aiService';
import { AppState, MicroQuest, ResourceFile } from '../types';
import { MinimalSwitch } from './MinimalWidgets';

export interface TeacherAIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  steps?: string[];
  attachedNames?: string[];
  suggestedTitle?: string;
  suggestedKpId?: string;
  savedToDb?: boolean;
  artifactDone?: boolean;
  artifact?:
    | { type: 'missing_homework'; items: AgentMissingHomeworkItem[]; nudgeDraft: string }
    | { type: 'micro_quests'; quests: MicroQuest[]; sourceLabel: string }
    | { type: 'grade_tiers'; items: AgentGradeTierItem[] };
}

export interface AgentSession {
  id: string;
  folder: string;
  title: string;
  updatedLabel: string;
  messages: TeacherAIMessage[];
}

type AgentRailView = 'chat' | 'automations' | 'customizations';
type ExecutionMode = 'auto' | 'plan';

interface SlashSkill {
  cmd: string;
  label: string;
  desc: string;
  prompt: string;
}

const SLASH_SKILLS: SlashSkill[] = [
  {
    cmd: '/未交作业名单',
    label: '未交作业自动统计',
    desc: '核查未完成作业学生并一键私信提醒',
    prompt: '自动统计未完成作业学生名单并准备提醒草稿',
  },
  {
    cmd: '/课件出微测',
    label: '基于 PPT 一键出微测',
    desc: '结合资料库课件生成 2 道微测并推送至学生端',
    prompt: '基于资料库已上传的 PPT 课件一键生成 2 道课后微测并准备推送学生端',
  },
  {
    cmd: '/实验报告分档',
    label: '实验报告按档位初评',
    desc: '按示范档 / 达标档 / 待补充复核档自动分档',
    prompt: '按档位自动初评当前已提交的实验报告',
  },
  {
    cmd: '/高频错点复讲',
    label: '高频错点 10 分钟复讲',
    desc: '根据全班各知识点做错人数起草下节复讲提纲',
    prompt: '梳理本周高频错点与下节 10 分钟复讲提纲',
  },
  {
    cmd: '/分层跟进清单',
    label: '分层课后跟进名单',
    desc: '按做错模块数量生成课后定向帮扶建议',
    prompt: '按错点数生成分层课后跟进名单',
  },
];

export const INITIAL_AGENT_SESSIONS: AgentSession[] = [
  {
    id: 'sess-new',
    folder: '电气工程',
    title: '新对话',
    updatedLabel: '刚刚',
    messages: [],
  },
  {
    id: 'sess-1',
    folder: '电气工程',
    title: '本周未交作业名单统计',
    updatedLabel: '10分钟前',
    messages: [
      {
        id: 'seed-u1',
        role: 'user',
        timestamp: '15:12',
        content: '自动统计未完成作业学生名单并准备提醒草稿',
      },
      {
        id: 'seed-a1',
        role: 'assistant',
        timestamp: '15:12',
        steps: [
          '读取全专业在读学生名单（8 人）与 2 项课后作业',
          '核对作业提交台账与验真状态',
          '定位 5 名存在未完成作业的学生并生成温和提醒草稿',
        ],
        suggestedTitle: '本周未完成作业学生名单.md',
        suggestedKpId: 'kp-transient',
        content:
          '已完成课后作业核查：共有 **5 名同学**尚未完成全部作业（总计 2 项）。你可以直接在下方卡片核对名单，并点击「一键私信提醒」同步发送至消息中心与学生手机端。',
        artifact: {
          type: 'missing_homework',
          nudgeDraft:
            '同学你好，系统监测到《电路原理》课后作业尚有未提交项，请结合课程资料库讲义及时补交并完成验真，若有推导卡点可直接私信我。',
          items: [
            { studentId: 'stu-01', studentName: '林清晏', major: '电气工程', submittedCount: 1, totalAssignments: 2, missingTitles: ['串联谐振与品质因数测绘简报'] },
            { studentId: 'stu-04', studentName: '陆星辞', major: '微电子', submittedCount: 1, totalAssignments: 2, missingTitles: ['串联谐振与品质因数测绘简报'] },
            { studentId: 'stu-05', studentName: '陈明轩', major: '自动化', submittedCount: 1, totalAssignments: 2, missingTitles: ['串联谐振与品质因数测绘简报'] },
            { studentId: 'stu-06', studentName: '赵宇航', major: '测控技术', submittedCount: 1, totalAssignments: 2, missingTitles: ['串联谐振与品质因数测绘简报'] },
            { studentId: 'stu-08', studentName: '顾言川', major: '光电信息', submittedCount: 1, totalAssignments: 2, missingTitles: ['一阶阻容阶跃响应三要素验证'] },
          ],
        },
      },
    ],
  },
  {
    id: 'sess-2',
    folder: '自动化专业',
    title: '戴维南等效 10 分钟复讲提纲',
    updatedLabel: '昨天',
    messages: [
      {
        id: 'seed-u2',
        role: 'user',
        timestamp: '昨天',
        content: '梳理戴维南与诺顿等效高频错点与下节 10 分钟复讲提纲',
      },
      {
        id: 'seed-a2',
        role: 'assistant',
        timestamp: '昨天',
        steps: [
          '读取全班戴维南与诺顿等效做错人数（5 人）',
          '检索资料库《第四章_含受控源戴维南等效典型例题精讲.pdf》',
          '整理 10 分钟课堂板书复讲提纲',
        ],
        suggestedTitle: '戴维南等效_10分钟复讲提纲.md',
        suggestedKpId: 'kp-thevenin',
        content:
          '已整理 **「戴维南与诺顿等效」** 复讲提纲（当前 **5 人** 做错）：\n\n1. **核心讲透点**：求等效电阻时仅独立源置零，含受控源必须采用外加测试电源法或开路短路法。\n2. **高频避坑**：重点纠偏「将受控源一并置零」的惯性错误。\n3. **随堂闭环**：板书手推 1 道含压控电压源端口例题后，直接发 2 道微测检验。',
      },
    ],
  },
  {
    id: 'sess-3',
    folder: '公共教研',
    title: '实验报告分档初评标准',
    updatedLabel: '2天前',
    messages: [],
  },
];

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
  sessions: AgentSession[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onUpdateSessions: React.Dispatch<React.SetStateAction<AgentSession[]>>;
  onPublishMicroQuests: (quests: MicroQuest[]) => void;
  onUploadResource: (file: ResourceFile) => void;
  onToggleResourceAI: (resId: string) => void;
  onNudgeMissingStudents: (studentIds: string[], message: string) => number;
  onBatchApproveNormal: () => number;
  onOpenModelSettings: () => void;
  showToast: (msg: string) => void;
}

export const TeacherAIWorkbench: React.FC<TeacherAIWorkbenchProps> = ({
  state,
  sessions,
  activeSessionId,
  onSelectSession,
  onUpdateSessions,
  onPublishMicroQuests,
  onUploadResource,
  onToggleResourceAI,
  onNudgeMissingStudents,
  onBatchApproveNormal,
  onOpenModelSettings,
  showToast,
}) => {
  const { resources, aiConfig, opsConfig, teacherRole, activeMajor, knowledgePoints } = state;

  const [railOpen, setRailOpen] = useState(true);
  const [railView, setRailView] = useState<AgentRailView>('chat');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sessionQuery, setSessionQuery] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  // Composer & Popovers
  const [inputText, setInputText] = useState('');
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [execMode, setExecMode] = useState<ExecutionMode>('auto');
  const [running, setRunning] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Scheduled Automations state
  const [automations, setAutomations] = useState([
    {
      id: 'auto-1',
      title: '每周日 20:00 自动统计未交作业名单',
      desc: '核查所有课后作业提交情况并准备温和私信提醒草稿',
      enabled: true,
      skillPrompt: '自动统计未完成作业学生名单并准备提醒草稿',
    },
    {
      id: 'auto-2',
      title: '新 PPT 课件入库时自动草拟课后微测',
      desc: '解析新上传课件核心知识点，生成 2 道待确认自测微题',
      enabled: true,
      skillPrompt: '基于资料库已上传的 PPT 课件一键生成 2 道课后微测并准备推送学生端',
    },
    {
      id: 'auto-3',
      title: '实验报告截止前自动分档初评',
      desc: '按示范档 / 达标档 / 待补充复核档自动分类，减轻重复批改',
      enabled: false,
      skillPrompt: '按档位自动初评当前已提交的实验报告',
    },
  ]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const mountedResources = useMemo(() => resources.filter((r) => r.mountedToAI), [resources]);
  const attachedResources = useMemo(
    () => resources.filter((r) => attachedIds.includes(r.id)),
    [resources, attachedIds]
  );

  const groupedSessions = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    const list = sessions.filter((s) => !q || s.title.toLowerCase().includes(q) || s.folder.toLowerCase().includes(q));
    const map = new Map<string, AgentSession[]>();
    list.forEach((s) => {
      if (s.id === 'sess-new' && s.messages.length === 0) return;
      const arr = map.get(s.folder) || [];
      arr.push(s);
      map.set(s.folder, arr);
    });
    return Array.from(map.entries());
  }, [sessions, sessionQuery]);

  const handleCreateNewSession = () => {
    const existingEmpty = sessions.find((s) => s.messages.length === 0);
    setRailView('chat');
    if (existingEmpty) {
      onSelectSession(existingEmpty.id);
      return;
    }
    const folder = teacherRole === 'instructor' && activeMajor !== '全部专业' ? activeMajor : '电气工程';
    const nextId = `sess-${Date.now()}`;
    onUpdateSessions((prev) => [
      { id: nextId, folder, title: '新对话', updatedLabel: '刚刚', messages: [] },
      ...prev,
    ]);
    onSelectSession(nextId);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/\*\*/g, ''));
      showToast('已复制到剪贴板');
    } catch {
      showToast('已准备好文本内容');
    }
  };

  const handleSaveReplyToDatabase = (msg: TeacherAIMessage) => {
    const cleanTitle = (msg.suggestedTitle || 'AI教研纪要.md').endsWith('.md')
      ? msg.suggestedTitle || 'AI教研纪要.md'
      : `${msg.suggestedTitle}.md`;
    const plain = msg.content.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    const newRes: ResourceFile = {
      id: `res-ai-${Date.now()}`,
      name: cleanTitle,
      fileType: 'MD',
      category: 'case',
      majorScope: teacherRole === 'instructor' ? activeMajor : '全专业',
      sizeLabel: `${Math.max(12, Math.round(plain.length / 8))} KB`,
      kpId: msg.suggestedKpId || knowledgePoints[0]?.id || 'kp-transient',
      summary: plain.slice(0, 72) + (plain.length > 72 ? '…' : ''),
      uploaderName: `${opsConfig.teacherName} · AI 智能体`,
      uploadedAt: `今天 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}`,
      publishedToPlaza: false,
      mountedToAI: true,
      likes: 0,
    };
    onUploadResource(newRes);
    onUpdateSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, messages: s.messages.map((m) => (m.id === msg.id ? { ...m, savedToDb: true } : m)) }
          : s
      )
    );
    showToast('已存入私有资料库（未公开至广场）');
  };

  const handleRunPrompt = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? inputText).trim();
    if (!text || running) return;

    setRailView('chat');
    setShowMentionMenu(false);
    setShowSlashMenu(false);

    let targetSessionId = activeSession?.id;
    const targetFolder = teacherRole === 'instructor' && activeMajor !== '全部专业' ? activeMajor : '电气工程';

    if (!targetSessionId) {
      targetSessionId = `sess-${Date.now()}`;
      onUpdateSessions((prev) => [
        { id: targetSessionId!, folder: targetFolder, title: text.slice(0, 14), updatedLabel: '刚刚', messages: [] },
        ...prev,
      ]);
      onSelectSession(targetSessionId);
    }

    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const pickedFiles = [...attachedResources];
    const userMsg: TeacherAIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: now,
      attachedNames: pickedFiles.map((f) => f.name),
    };

    onUpdateSessions((prev) =>
      prev.map((s) => {
        if (s.id !== targetSessionId) return s;
        const nextTitle = s.messages.length === 0 ? text.slice(0, 16) + (text.length > 16 ? '…' : '') : s.title;
        return {
          ...s,
          folder: s.messages.length === 0 ? targetFolder : s.folder,
          title: nextTitle,
          updatedLabel: '刚刚',
          messages: [...s.messages, userMsg],
        };
      })
    );

    if (!overridePrompt) setInputText('');
    setAttachedIds([]);
    setRunning(true);

    const result = await runTeacherAgentTask(text, state, pickedFiles);
    const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const assistantMsg: TeacherAIMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: result.reply,
      timestamp: replyTime,
      steps: result.steps,
      suggestedTitle: result.suggestedTitle,
      suggestedKpId: result.suggestedKpId,
      artifact: result.artifact,
    };

    onUpdateSessions((prev) =>
      prev.map((s) => (s.id === targetSessionId ? { ...s, updatedLabel: '刚刚', messages: [...s.messages, assistantMsg] } : s))
    );
    setRunning(false);
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 80);
  };

  const handleMarkArtifactDone = (msgId: string) => {
    onUpdateSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, messages: s.messages.map((m) => (m.id === msgId ? { ...m, artifactDone: true } : m)) }
          : s
      )
    );
  };

  const handleRemoveQuestFromArtifact = (msgId: string, questId: string) => {
    onUpdateSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              messages: s.messages.map((m) => {
                if (m.id !== msgId || m.artifact?.type !== 'micro_quests') return m;
                return {
                  ...m,
                  artifact: {
                    ...m.artifact,
                    quests: m.artifact.quests.filter((q) => q.id !== questId),
                  },
                };
              }),
            }
          : s
      )
    );
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    if (val.endsWith('@')) {
      setShowMentionMenu(true);
      setShowSlashMenu(false);
    } else if (val === '/' || val.endsWith(' /')) {
      setShowSlashMenu(true);
      setShowMentionMenu(false);
    } else if (!val.includes('@') && !val.startsWith('/')) {
      setShowMentionMenu(false);
      setShowSlashMenu(false);
    }
  };

  const toggleAttachResource = (resId: string) => {
    setAttachedIds((prev) => (prev.includes(resId) ? prev.filter((id) => id !== resId) : [...prev, resId]));
    setInputText((prev) => (prev.endsWith('@') ? prev.slice(0, -1) : prev));
    setShowMentionMenu(false);
    inputRef.current?.focus();
  };

  const isEmptyChat = railView === 'chat' && (!activeSession || activeSession.messages.length === 0);

  return (
    <div className="h-full w-full flex overflow-hidden">
      {/* ================================================================= */}
      {/* INNER AGENT LEFT RAIL (Antigravity Style: New / Auto / Custom / Spaces) */}
      {/* ================================================================= */}
      {railOpen && (
        <aside className="hidden md:flex w-[236px] shrink-0 h-full agent-rail flex-col justify-between p-3 overflow-hidden">
          <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
            {/* Compact Top Utility Icons */}
            <div className="flex items-center justify-between px-1 mb-2.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRailOpen(false)}
                  title="收起智能体会话栏"
                  aria-label="收起智能体会话栏"
                  className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#637085] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
                >
                  <PanelLeft className="w-4 h-4 stroke-[1.6]" />
                </button>
                <span className="text-[12px] font-semibold text-[#141928]">智能体中枢</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  setSessionQuery('');
                }}
                title="搜索会话"
                aria-label="搜索会话"
                className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#637085] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 stroke-[1.7]" />
              </button>
            </div>

            {searchOpen && (
              <div className="mb-2.5 shrink-0">
                <input
                  type="text"
                  value={sessionQuery}
                  onChange={(e) => setSessionQuery(e.target.value)}
                  placeholder="筛选历史会话…"
                  className="w-full h-8 px-2.5 rounded-[9px] recessed-input text-[12px] text-[#141928] outline-none"
                />
              </div>
            )}

            {/* + 新建对话 (Matches Antigravity's Top White/Glass Pill) */}
            <button
              type="button"
              onClick={handleCreateNewSession}
              className="w-full mb-2 px-3 py-2 rounded-[11px] glacial-card flex items-center gap-2 text-[13px] font-medium text-[#141928] hover:opacity-95 transition-opacity cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 text-[#637085]" />
              <span>新建对话</span>
            </button>

            {/* Automations & Customizations */}
            <div className="space-y-0.5 mb-3 shrink-0">
              <button
                type="button"
                onClick={() => setRailView('automations')}
                className={`w-full px-2.5 py-2 rounded-[10px] flex items-center justify-between text-[12.5px] transition-colors cursor-pointer ${
                  railView === 'automations'
                    ? 'glacial-card text-[#141928] font-medium'
                    : 'text-[#4D596E] hover:bg-white/50 hover:text-[#141928]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#637085]" />
                  <span>定时巡检</span>
                </span>
                <span className="text-[11px] text-[#7A869A] tabular">
                  {automations.filter((a) => a.enabled).length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRailView('customizations')}
                className={`w-full px-2.5 py-2 rounded-[10px] flex items-center justify-between text-[12.5px] transition-colors cursor-pointer ${
                  railView === 'customizations'
                    ? 'glacial-card text-[#141928] font-medium'
                    : 'text-[#4D596E] hover:bg-white/50 hover:text-[#141928]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#637085]" />
                  <span>技能与规则</span>
                </span>
                <span className="text-[11px] text-[#7A869A] tabular">{mountedResources.length}</span>
              </button>
            </div>

            {/* Grouped Sessions by Major / Teaching Space (Antigravity Projects style) */}
            <div className="flex items-center justify-between px-2 mb-1.5 shrink-0">
              <span className="text-[11px] font-medium text-[#7A869A]">教学空间</span>
              <span className="text-[10.5px] text-[#8B97AA] tabular">{sessions.filter((s) => s.messages.length > 0).length}</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
              {groupedSessions.map(([folder, items]) => {
                const isClosed = Boolean(collapsedFolders[folder]);
                return (
                  <div key={folder} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => setCollapsedFolders((p) => ({ ...p, [folder]: !p[folder] }))}
                      className="w-full px-2 py-1 rounded-[8px] flex items-center gap-1.5 text-[12px] font-medium text-[#4D596E] hover:bg-white/40 cursor-pointer"
                    >
                      <Folder className="w-3.5 h-3.5 text-[#7A869A] shrink-0" />
                      <span className="truncate flex-1 text-left">{folder}</span>
                      {isClosed ? (
                        <ChevronRight className="w-3 h-3 text-[#8B97AA]" />
                      ) : (
                        <ChevronDown className="w-3 h-3 text-[#8B97AA]" />
                      )}
                    </button>

                    {!isClosed && (
                      <div className="space-y-0.5 pl-2">
                        {items.map((sess) => {
                          const selected = railView === 'chat' && activeSession?.id === sess.id;
                          return (
                            <button
                              key={sess.id}
                              type="button"
                              onClick={() => {
                                setRailView('chat');
                                onSelectSession(sess.id);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-[9px] flex items-center justify-between gap-2 text-[12px] transition-colors cursor-pointer ${
                                selected
                                  ? 'glacial-card text-[#141928] font-medium'
                                  : 'text-[#5A677C] hover:bg-white/45 hover:text-[#141928]'
                              }`}
                            >
                              <span className="truncate text-left">{sess.title}</span>
                              <span className="text-[10.5px] text-[#8B97AA] shrink-0">{sess.updatedLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Settings Entry inside Agent Rail */}
          <div className="pt-2.5 mt-2 border-t border-white/60 shrink-0">
            <button
              type="button"
              onClick={onOpenModelSettings}
              className="w-full px-2.5 py-1.5 rounded-[9px] flex items-center gap-2 text-[12px] text-[#5A677C] hover:bg-white/50 hover:text-[#141928] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>模型与引擎设置</span>
            </button>
          </div>
        </aside>
      )}

      {/* ================================================================= */}
      {/* RIGHT MAIN AGENT CANVAS                                           */}
      {/* ================================================================= */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Subtle Canvas Top Strip */}
        <div className="h-11 px-4 flex items-center justify-between gap-2 shrink-0 border-b border-white/50">
          <div className="flex items-center gap-2 min-w-0">
            {!railOpen && (
              <button
                type="button"
                onClick={() => setRailOpen(true)}
                title="展开智能体会话栏"
                aria-label="展开智能体会话栏"
                className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#637085] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
              >
                <PanelLeft className="w-4 h-4 stroke-[1.6]" />
              </button>
            )}
            <span className="text-[12.5px] font-medium text-[#4D596E] truncate">
              {railView === 'automations'
                ? '定时巡检'
                : railView === 'customizations'
                ? '技能与知识挂载'
                : isEmptyChat
                ? '新建教学智能体会话'
                : activeSession?.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCreateNewSession}
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] glacial-card-subtle text-[11.5px] text-[#334157] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>新对话</span>
            </button>
            <button
              type="button"
              onClick={() => setRailView((v) => (v === 'customizations' ? 'chat' : 'customizations'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] glacial-card-subtle text-[11.5px] text-[#4D596E] hover:text-[#141928] cursor-pointer"
            >
              <Database className="w-3 h-3 text-[#2F6ED4]" />
              <span>已挂载 {mountedResources.length} 份资料</span>
            </button>
          </div>
        </div>

        {/* SUB-VIEW B: 定时巡检 (Automations) */}
        {railView === 'automations' && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-7">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold text-[#141928]">智能体定时巡检</h2>
                  <p className="text-[12.5px] text-[#6B778C] mt-0.5">
                    开启后由课下智能体按周期自动执行核查与草稿整理，减少教师重复事务。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRailView('chat')}
                  className="px-3 py-1.5 rounded-[9px] glacial-card-subtle text-[12px] text-[#4D596E] cursor-pointer"
                >
                  返回对话
                </button>
              </div>

              <div className="space-y-3">
                {automations.map((job) => (
                  <div key={job.id} className="glacial-card rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#2F6ED4] shrink-0" />
                        <span className="text-[14px] font-semibold text-[#141928]">{job.title}</span>
                      </div>
                      <p className="text-[12.5px] text-[#6B778C]">{job.desc}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRunPrompt(job.skillPrompt)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] glacial-card-subtle text-[12px] font-medium text-[#141928] cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>立即试运行</span>
                      </button>
                      <MinimalSwitch
                        checked={job.enabled}
                        onChange={() => {
                          setAutomations((prev) =>
                            prev.map((a) => (a.id === job.id ? { ...a, enabled: !a.enabled } : a))
                          );
                          showToast(job.enabled ? '已暂停该定时任务' : '已启用该定时任务');
                        }}
                        label={job.title}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SUB-VIEW C: 技能与规则 (Customizations & Knowledge Mount) */}
        {railView === 'customizations' && (
          <div className="flex-1 overflow-y-auto p-5 sm:p-7">
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold text-[#141928]">智能体技能与知识挂载</h2>
                  <p className="text-[12.5px] text-[#6B778C] mt-0.5">
                    控制 AI 智能体可检索的资料库课件，以及实验报告分档初评规则。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRailView('chat')}
                  className="px-3 py-1.5 rounded-[9px] glacial-card-subtle text-[12px] text-[#4D596E] cursor-pointer"
                >
                  返回对话
                </button>
              </div>

              {/* Mounted Resources Grid */}
              <div className="glacial-card rounded-[18px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-semibold text-[#141928]">资料库课件挂载</span>
                  <span className="text-[12px] text-[#6B778C] tabular">
                    已挂载 {mountedResources.length} / {resources.length} 份
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                          {res.majorScope} · {res.fileType} · {res.publishedToPlaza ? '已公开至广场' : '仅库内留存'}
                        </div>
                      </div>
                      <MinimalSwitch
                        checked={res.mountedToAI}
                        onChange={() => {
                          onToggleResourceAI(res.id);
                          showToast(res.mountedToAI ? '已从智能体知识库卸载' : '已挂载到智能体');
                        }}
                        label={`挂载 ${res.name}`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Grading Tier & Discipline Rules */}
              <div className="glacial-card rounded-[18px] p-4 space-y-3">
                <div className="text-[13.5px] font-semibold text-[#141928]">实验报告分档初评准则（无主观打分）</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[12px]">
                  <div className="glacial-card-subtle rounded-[12px] p-3 space-y-1">
                    <div className="font-semibold text-[#141928]">示范档</div>
                    <p className="text-[#6B778C]">电路方程、实测波形数据与误差分析闭环完整，且通过 10 秒验真。</p>
                  </div>
                  <div className="glacial-card-subtle rounded-[12px] p-3 space-y-1">
                    <div className="font-semibold text-[#141928]">达标档</div>
                    <p className="text-[#6B778C]">核心步骤准确、结论合理，可直接批量通过，无需逐字批阅。</p>
                  </div>
                  <div className="glacial-card-subtle rounded-[12px] p-3 space-y-1">
                    <div className="font-semibold text-[#CF5E72]">待补充复核档</div>
                    <p className="text-[#6B778C]">存在模板套话、推导过短或未通过验真，交由教师重点复核。</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUB-VIEW A: AGENT CHAT WORKSPACE */}
        {railView === 'chat' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Scrollable Message Stream OR Centered Antigravity Greeting */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5">
              {isEmptyChat ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center max-w-2xl mx-auto px-2">
                  {/* Minimalist Sculpted Arch Emblem (Inspired by Antigravity) */}
                  <div className="mb-5 select-none" aria-hidden="true">
                    <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
                      <defs>
                        <linearGradient id="agentArchGrad" x1="32" y1="8" x2="32" y2="56" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="currentColor" stopOpacity="0.88" />
                          <stop offset="68%" stopColor="currentColor" stopOpacity="0.34" />
                          <stop offset="100%" stopColor="currentColor" stopOpacity="0.06" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M14 52C17.5 34 23.5 14 32 14C40.5 14 46.5 34 50 52C44.5 44 38.8 39 32 39C25.2 39 19.5 44 14 52Z"
                        fill="url(#agentArchGrad)"
                        className="text-[#5A6478]"
                      />
                    </svg>
                  </div>

                  <h1 className="text-[22px] sm:text-[25px] font-medium tracking-tight text-[#141928]">
                    {opsConfig.teacherName.slice(0, 1)}老师，今天先处理哪项教学任务？
                  </h1>
                  <p className="text-[13px] text-[#74869D] mt-2">
                    当前视角：{teacherRole === 'course_lead' ? '课程负责人 · 全专业' : `任课老师 · ${activeMajor}`} · 已挂载 {mountedResources.length} 份资料库课件
                  </p>

                  {/* 4 Concise One-Click Agent Starters */}
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    {SLASH_SKILLS.slice(0, 4).map((skill) => (
                      <button
                        key={skill.cmd}
                        type="button"
                        onClick={() => handleRunPrompt(skill.prompt)}
                        className="px-3.5 py-2 rounded-[12px] glacial-card-subtle text-[12.5px] text-[#334157] hover:text-[#141928] transition-colors cursor-pointer"
                      >
                        {skill.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="max-w-[780px] mx-auto space-y-6 pb-4">
                  {activeSession.messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const stepsExpanded = Boolean(expandedSteps[msg.id]);

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex flex-col items-end gap-1.5">
                          {msg.attachedNames && msg.attachedNames.length > 0 && (
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {msg.attachedNames.map((name) => (
                                <span
                                  key={name}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] glacial-card-subtle text-[11px] text-[#4D596E]"
                                >
                                  <FileText className="w-3 h-3 text-[#2F6ED4]" />
                                  <span className="max-w-[200px] truncate">{name}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="max-w-[82%] rounded-[16px] px-4 py-2.5 glacial-card text-[13.5px] text-[#141928] leading-relaxed">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="space-y-3">
                        {/* Collapsible Agent Tool Execution Trace */}
                        {msg.steps && msg.steps.length > 0 && (
                          <div className="glacial-card-subtle rounded-[12px] px-3.5 py-2">
                            <button
                              type="button"
                              onClick={() => setExpandedSteps((p) => ({ ...p, [msg.id]: !p[msg.id] }))}
                              className="w-full flex items-center justify-between text-[12px] text-[#5B687D] hover:text-[#141928] cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6ED4]" />
                                <span>已完成 {msg.steps.length} 项智能体执行步骤</span>
                              </span>
                              {stepsExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {stepsExpanded && (
                              <div className="mt-2 pt-2 border-t border-white/60 space-y-1.5 text-[12px] text-[#6B778C]">
                                {msg.steps.map((step, i) => (
                                  <div key={i} className="flex items-start gap-2">
                                    <Check className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0 mt-0.5" />
                                    <span>{step}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Editorial Agent Message Body */}
                        <div className="text-[13.5px] leading-[1.72] text-[#1E2B3E] whitespace-pre-wrap px-1">
                          {renderFormattedText(msg.content)}
                        </div>

                        {/* Interactive Artifact 1: Missing Homework List + 1-Click Nudge */}
                        {msg.artifact?.type === 'missing_homework' && (
                          <div className="glacial-card rounded-[16px] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[13.5px] font-semibold text-[#141928]">
                                未完成作业学生名单（{msg.artifact.items.length} 人）
                              </div>
                              {msg.artifact.items.length > 0 && (
                                <button
                                  type="button"
                                  disabled={msg.artifactDone}
                                  onClick={() => {
                                    const count = onNudgeMissingStudents(
                                      msg.artifact!.type === 'missing_homework'
                                        ? msg.artifact!.items.map((x) => x.studentId)
                                        : [],
                                      msg.artifact!.type === 'missing_homework' ? msg.artifact!.nudgeDraft : ''
                                    );
                                    handleMarkArtifactDone(msg.id);
                                    showToast(`已向 ${count} 名未交同学发送私信提醒（同步至消息中心与学生端）`);
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                                    msg.artifactDone
                                      ? 'bg-[#EAF3FF] text-[#2F6ED4]'
                                      : 'bg-[#141928] text-white'
                                  }`}
                                >
                                  {msg.artifactDone ? <Check className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
                                  <span>{msg.artifactDone ? '已群发私信提醒' : `一键私信提醒（${msg.artifact.items.length} 人）`}</span>
                                </button>
                              )}
                            </div>

                            {msg.artifact.items.length > 0 && (
                              <div className="space-y-1.5">
                                {msg.artifact.items.map((item) => (
                                  <div
                                    key={item.studentId}
                                    className="glacial-card-subtle rounded-[11px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-medium text-[#141928]">{item.studentName}</span>
                                      <span className="text-[11.5px] text-[#7A8DA6]">{item.major}</span>
                                      <span className="text-[11.5px] text-[#5B687D] truncate">
                                        缺交：{item.missingTitles.join('、')}
                                      </span>
                                    </div>
                                    <span className="text-[11.5px] text-[#CF5E72] tabular shrink-0">
                                      已交 {item.submittedCount} / {item.totalAssignments}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Interactive Artifact 2: Generated Micro-Quests -> Push to Student Phone */}
                        {msg.artifact?.type === 'micro_quests' && (
                          <div className="glacial-card rounded-[16px] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-[13.5px] font-semibold text-[#141928]">
                                  待推送微测题组（{msg.artifact.quests.length} 题）
                                </div>
                                <div className="text-[11.5px] text-[#74869D]">来源：{msg.artifact.sourceLabel}</div>
                              </div>
                              <button
                                type="button"
                                disabled={msg.artifactDone || msg.artifact.quests.length === 0}
                                onClick={() => {
                                  if (msg.artifact?.type !== 'micro_quests') return;
                                  onPublishMicroQuests(msg.artifact.quests);
                                  handleMarkArtifactDone(msg.id);
                                  showToast(`已推送 ${msg.artifact.quests.length} 道微测至学生手机端`);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                                  msg.artifactDone
                                    ? 'bg-[#EAF3FF] text-[#2F6ED4]'
                                    : 'bg-[#141928] text-white'
                                }`}
                              >
                                {msg.artifactDone ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                                <span>{msg.artifactDone ? '已推送至学生端' : '一键推送至学生端'}</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                              {msg.artifact.quests.map((q) => (
                                <div key={q.id} className="glacial-card-subtle rounded-[13px] p-3.5 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="text-[13px] font-semibold text-[#141928]">{q.title}</span>
                                    {!msg.artifactDone && (
                                      <button
                                        type="button"
                                        title="移除此题"
                                        onClick={() => handleRemoveQuestFromArtifact(msg.id, q.id)}
                                        className="p-1 rounded-[6px] text-[#7B889D] hover:text-[#CF5E72] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-[12.5px] text-[#354965] leading-relaxed">{q.question}</p>
                                  <div className="space-y-1">
                                    {q.options.map((opt, idx) => {
                                      const ok = idx === q.correctIndex;
                                      const cleanOpt = opt.replace(/^[A-D][.、\s]+/, '');
                                      return (
                                        <div
                                          key={idx}
                                          className={`px-2.5 py-1.5 rounded-[8px] text-[12px] flex items-center justify-between gap-2 ${
                                            ok
                                              ? 'bg-[#EAF3FF] text-[#1D5BC6] font-medium'
                                              : 'bg-white/60 text-[#4B586E]'
                                          }`}
                                        >
                                          <span>{cleanOpt}</span>
                                          {ok && <Check className="w-3 h-3 shrink-0" />}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Interactive Artifact 3: Tiered Lab Report Evaluation (Zero Numeric Scores!) */}
                        {msg.artifact?.type === 'grade_tiers' && (
                          <div className="glacial-card rounded-[16px] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[13.5px] font-semibold text-[#141928]">
                                实验报告分档初评结果（{msg.artifact.items.length} 份）
                              </div>
                              <button
                                type="button"
                                disabled={msg.artifactDone}
                                onClick={() => {
                                  const n = onBatchApproveNormal();
                                  handleMarkArtifactDone(msg.id);
                                  showToast(n > 0 ? `已批量通过 ${n} 份常规达标作业` : '当前无待审常规作业，初评建议已同步');
                                }}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                                  msg.artifactDone
                                    ? 'bg-[#EAF3FF] text-[#2F6ED4]'
                                    : 'bg-[#141928] text-white'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{msg.artifactDone ? '已同步初评建议' : '批量通过常规达标档'}</span>
                              </button>
                            </div>

                            <div className="space-y-1.5">
                              {msg.artifact.items.map((item) => (
                                <div
                                  key={item.submissionId}
                                  className="glacial-card-subtle rounded-[11px] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-[12.5px]">
                                      <span className="font-semibold text-[#141928]">{item.studentName}</span>
                                      <span className="text-[#7A8DA6] truncate">{item.assignmentTitle}</span>
                                    </div>
                                    <div className="text-[12px] text-[#5B687D] mt-0.5">{item.reason}</div>
                                  </div>
                                  <span
                                    className={`px-2.5 py-1 rounded-[8px] text-[11.5px] font-medium shrink-0 self-start sm:self-center ${
                                      item.tier === '待补充复核档'
                                        ? 'bg-[#E87E91]/15 text-[#CF5E72]'
                                        : 'bg-[#5694F2]/15 text-[#2F6ED4]'
                                    }`}
                                  >
                                    {item.tier}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Subtle Footer Utilities */}
                        <div className="flex items-center gap-2 px-1">
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] text-[#74869D] hover:text-[#141928] hover:bg-white/50 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            disabled={msg.savedToDb}
                            onClick={() => handleSaveReplyToDatabase(msg)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] text-[#74869D] hover:text-[#141928] hover:bg-white/50 cursor-pointer"
                          >
                            {msg.savedToDb ? <Check className="w-3 h-3 text-[#2F6ED4]" /> : <FilePlus2 className="w-3 h-3" />}
                            <span>{msg.savedToDb ? '已存入资料库' : '存入私有资料库'}</span>
                          </button>
                          <span className="text-[11px] text-[#8B97AA] ml-auto">{msg.timestamp}</span>
                        </div>
                      </div>
                    );
                  })}

                  {running && (
                    <div className="glacial-card-subtle rounded-[13px] px-4 py-3 inline-flex items-center gap-2.5 text-[12.5px] text-[#5B687D]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#2F6ED4]" />
                      <span>智能体正在读取课程数据并执行教学任务…</span>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>

            {/* =============================================================== */}
            {/* ANTIGRAVITY TWO-TIER FLOATING COMPOSER DOCK                     */}
            {/* =============================================================== */}
            <div className="px-4 sm:px-8 pb-4 pt-2 shrink-0">
              <div className="relative max-w-[760px] w-full mx-auto">
                {/* Floating @ Mention Picker */}
                {showMentionMenu && (
                  <div className="absolute bottom-full left-0 mb-2 w-full sm:w-[360px] glacial-card rounded-[15px] p-2 shadow-xl z-20 space-y-1">
                    <div className="px-2.5 py-1 flex items-center justify-between text-[11px] text-[#74869D]">
                      <span>引用资料库课件（@）</span>
                      <button type="button" onClick={() => setShowMentionMenu(false)} className="cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="max-h-[200px] overflow-y-auto space-y-0.5">
                      {resources.map((res) => {
                        const selected = attachedIds.includes(res.id);
                        return (
                          <button
                            key={res.id}
                            type="button"
                            onClick={() => toggleAttachResource(res.id)}
                            className="w-full px-2.5 py-2 rounded-[10px] hover:bg-white/60 flex items-center justify-between gap-2 text-left text-[12px] cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0" />
                              <span className="truncate text-[#141928] font-medium">{res.name}</span>
                            </span>
                            {selected && <Check className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Floating / Slash Skills Picker */}
                {showSlashMenu && (
                  <div className="absolute bottom-full left-0 mb-2 w-full sm:w-[390px] glacial-card rounded-[15px] p-2 shadow-xl z-20 space-y-0.5">
                    <div className="px-2.5 py-1 flex items-center justify-between text-[11px] text-[#74869D]">
                      <span>智能体教学技能（/）</span>
                      <button type="button" onClick={() => setShowSlashMenu(false)} className="cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {SLASH_SKILLS.map((skill) => (
                      <button
                        key={skill.cmd}
                        type="button"
                        onClick={() => handleRunPrompt(skill.prompt)}
                        className="w-full px-2.5 py-2 rounded-[10px] hover:bg-white/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[#141928]">{skill.cmd}</div>
                          <div className="text-[11px] text-[#74869D] truncate">{skill.desc}</div>
                        </div>
                        <Sparkles className="w-3.5 h-3.5 text-[#2F6ED4] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Outer Two-Tier Shell */}
                <div className="agent-dock-outer rounded-[20px] p-1.5">
                  {/* Top Context Bar inside Dock (Exact Antigravity Rhythm) */}
                  <div className="px-3 py-1.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[#637085]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Shield className="w-3.5 h-3.5" />
                      <span>{teacherRole === 'course_lead' ? '课程负责人 · 全专业' : `任课老师 · ${activeMajor}`}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMentionMenu((v) => !v);
                        setShowSlashMenu(false);
                      }}
                      className="inline-flex items-center gap-1.5 hover:text-[#141928] cursor-pointer"
                    >
                      <Folder className="w-3.5 h-3.5" />
                      <span>资料库 · {mountedResources.length} 份挂载</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSlashMenu((v) => !v);
                        setShowMentionMenu(false);
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#141928] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>/ 教学技能</span>
                    </button>
                  </div>

                  {/* Inner Crisp Input Card */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRunPrompt();
                    }}
                    className="agent-dock-inner rounded-[15px] px-3.5 pt-2.5 pb-2 space-y-2"
                  >
                    {/* Attached @ Resource Chips */}
                    {attachedResources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {attachedResources.map((res) => (
                          <span
                            key={res.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#EAF3FF] text-[#1D5BC6] text-[11.5px] font-medium"
                          >
                            <FileText className="w-3 h-3" />
                            <span className="max-w-[180px] truncate">{res.name}</span>
                            <button
                              type="button"
                              onClick={() => toggleAttachResource(res.id)}
                              className="hover:opacity-75 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <input
                      ref={inputRef}
                      type="text"
                      value={inputText}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder="输入指令，输入 @ 引用资料库课件，输入 / 触发智能体技能…"
                      className="w-full bg-transparent text-[13.5px] text-[#141928] placeholder:text-[#8A97AA] outline-none py-1"
                    />

                    {/* Bottom Controls Row */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowMentionMenu((v) => !v);
                            setShowSlashMenu(false);
                          }}
                          title="引用资料库课件"
                          aria-label="引用资料库课件"
                          className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#637085] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={onOpenModelSettings}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[12px] text-[#4D596E] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
                        >
                          <span className="font-medium">
                            {aiConfig.mode === 'custom' && aiConfig.apiKey.trim()
                              ? aiConfig.model || '自定义模型'
                              : '电路教研智能体'}
                          </span>
                          <ChevronDown className="w-3 h-3 text-[#7A869A]" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExecMode((m) => (m === 'auto' ? 'plan' : 'auto'))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11.5px] text-[#5B687D] hover:bg-white/60 hover:text-[#141928] cursor-pointer"
                          title="切换智能体执行策略"
                        >
                          <Zap className="w-3 h-3" />
                          <span>{execMode === 'auto' ? '自动执行' : '先规划确认'}</span>
                        </button>

                        <button
                          type="submit"
                          disabled={!inputText.trim() || running}
                          aria-label="发送指令"
                          className="w-8 h-8 rounded-full bg-[#141928] disabled:bg-[#C6D1DE] text-white flex items-center justify-center cursor-pointer transition-opacity hover:opacity-92"
                        >
                          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
