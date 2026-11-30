import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ClipboardCheck,
  Compass,
  Database,
  FileText,
  Globe,
  GripVertical,
  Heart,
  LayoutGrid,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { generateClusterReplyDraft, generateMicroQuestsFromNotes } from '../services/aiService';
import {
  AIConfig,
  AppState,
  MicroQuest,
  OpsConfig,
  ResourceCategory,
  ResourceFile,
  StudentProfile,
  SubmissionStatus,
  TeacherRoleScope,
  UITheme,
} from '../types';
import { CloudOverviewDashboard } from './CloudOverviewDashboard';
import { GroupHeader, MinimalSwitch, StatusDot } from './MinimalWidgets';
import { OpsPortal, ProfileSection } from './OpsPortal';
import { AgentSession, TeacherAIWorkbench } from './TeacherAIWorkbench';
import { NavItemDef } from './WorkspaceShell';

export type TeacherTab = 'overview' | 'ai' | 'messages' | 'database' | 'plaza' | 'review' | 'profile';

export function getTeacherNavItems(state: AppState): NavItemDef[] {
  const unreadMsgs =
    state.teacherInbox.reduce((s, t) => s + t.unread, 0) +
    state.questions.filter((q) => !q.officialReply || q.studentConfirmed === 'still_confused').length;
  const pendingSubs = state.submissions.filter((s) => s.status === 'pending_review').length;

  return [
    { key: 'overview', label: '学情错题', short: '错题', icon: <LayoutGrid className="w-[17px] h-[17px] stroke-[1.6]" /> },
    { key: 'ai', label: 'AI 助教', short: 'AI助教', icon: <Sparkles className="w-[17px] h-[17px] stroke-[1.6]" /> },
    { key: 'messages', label: '消息中心', short: '消息', count: unreadMsgs, icon: <MessageCircle className="w-[17px] h-[17px] stroke-[1.6]" /> },
    { key: 'database', label: '资料库', short: '资料库', count: state.resources.length, icon: <Database className="w-[17px] h-[17px] stroke-[1.6]" /> },
    { key: 'plaza', label: '教研广场', short: '广场', icon: <Compass className="w-[17px] h-[17px] stroke-[1.6]" /> },
    { key: 'review', label: '作业初审', short: '作业', count: pendingSubs, icon: <ClipboardCheck className="w-[17px] h-[17px] stroke-[1.6]" /> },
  ];
}

const KP_SHORT_LABELS: Record<string, string> = {
  'kp-kcl': '基尔霍夫',
  'kp-thevenin': '戴维南等效',
  'kp-node': '节点与网孔',
  'kp-transient': '一阶暂态',
  'kp-phasor': '正弦相量',
  'kp-resonance': '谐振与三相',
};

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  ppt: 'PPT 课件',
  pdf: 'PDF 讲义',
  case: '实践案例',
  video: '演示视频',
};

interface TeacherPortalProps {
  state: AppState;
  uiTheme: UITheme;
  availableMajors: string[];
  onChangeRoleScope: (role: TeacherRoleScope, major?: string) => void;
  activeTab: TeacherTab;
  agentSessions: AgentSession[];
  activeAgentSessionId: string;
  onSelectAgentSession: (sessionId: string) => void;
  onUpdateAgentSessions: React.Dispatch<React.SetStateAction<AgentSession[]>>;
  onNudgeMissingStudents: (studentIds: string[], message: string) => number;
  onNavigateTab: (tab: TeacherTab) => void;
  onBatchApproveNormal: () => number;
  onUpdateSubmissionStatus: (subId: string, status: SubmissionStatus, comment?: string) => void;
  onPublishClusterReply: (qId: string, reply: string) => void;
  onAddStudentNote: (studentId: string, text: string) => void;
  onTriggerGentleNudge: (studentId: string) => void;
  onPublishMicroQuests: (quests: MicroQuest[]) => void;
  onUpdateOpsConfig: (next: OpsConfig) => void;
  onUpdateAIConfig: (next: AIConfig) => void;
  onRunAutoSweep: () => number;
  onMarkInboxRead: (threadId: string) => void;
  onReplyStudentInbox: (threadId: string, text: string) => void;
  onUploadResource: (file: ResourceFile) => void;
  onToggleResourcePlaza: (resId: string) => void;
  onToggleResourceAI: (resId: string) => void;
  onDeleteResource: (resId: string) => void;
  onAddPlazaPost: (title: string, content: string, kpId?: string) => void;
  onToggleLikeResource: (resId: string) => void;
  onToggleLikePost: (postId: string) => void;
  showToast: (msg: string) => void;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  state,
  uiTheme,
  availableMajors,
  onChangeRoleScope,
  activeTab,
  agentSessions,
  activeAgentSessionId,
  onSelectAgentSession,
  onUpdateAgentSessions,
  onNudgeMissingStudents,
  onNavigateTab,
  onBatchApproveNormal,
  onUpdateSubmissionStatus,
  onPublishClusterReply,
  onAddStudentNote,
  onTriggerGentleNudge,
  onPublishMicroQuests,
  onUpdateOpsConfig,
  onUpdateAIConfig,
  onRunAutoSweep,
  onMarkInboxRead,
  onReplyStudentInbox,
  onUploadResource,
  onToggleResourcePlaza,
  onToggleResourceAI,
  onDeleteResource,
  onAddPlazaPost,
  onToggleLikeResource,
  onToggleLikePost,
  showToast,
}) => {
  const {
    students,
    knowledgePoints,
    submissions,
    questions,
    assignments,
    aiConfig,
    resources,
    plazaPosts,
    teacherInbox,
    opsConfig,
    teacherRole,
    activeMajor,
  } = state;

  // Differentiated Teaching Scope (Meeting 2: Course Lead = All Majors; Instructor = Selected Major)
  const scopedStudents = useMemo(() => {
    if (teacherRole === 'instructor' && activeMajor !== '全部专业') {
      return students.filter((s) => s.major === activeMajor);
    }
    return students;
  }, [students, teacherRole, activeMajor]);

  const scopedResources = useMemo(() => {
    if (teacherRole === 'instructor' && activeMajor !== '全部专业') {
      return resources.filter((r) => r.majorScope === '全专业' || r.majorScope === activeMajor);
    }
    return resources;
  }, [resources, teacherRole, activeMajor]);

  // Overview (错题人数统计 + 学生列表)
  const [selectedKpFilter, setSelectedKpFilter] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [profileInitialSection, setProfileInitialSection] = useState<ProfileSection>('course');

  // Messages Center (学生私信 + 共性答疑)
  const [msgMode, setMsgMode] = useState<'inbox' | 'qa'>('inbox');
  const [activeThreadId, setActiveThreadId] = useState<string>(teacherInbox[0]?.id || '');
  const [teacherReplyText, setTeacherReplyText] = useState('');
  const [expandedQId, setExpandedQId] = useState<string | null>(questions[0]?.id || null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [draftingQId, setDraftingQId] = useState<string | null>(null);

  // Database (课程资料库上传与管理)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadKpId, setUploadKpId] = useState<string>(knowledgePoints[1]?.id || knowledgePoints[0].id);
  const [uploadCategory, setUploadCategory] = useState<ResourceCategory>('ppt');
  const [uploadSummary, setUploadSummary] = useState('');
  const [uploadSharePlaza, setUploadSharePlaza] = useState(false);
  const [uploadMountAI, setUploadMountAI] = useState(true);
  const [generatingForFileId, setGeneratingForFileId] = useState<string | null>(null);

  // Plaza (教研广场: 按 PPT / PDF / 实践案例 / 演示视频 / 教学分享 分类)
  const [plazaFilter, setPlazaFilter] = useState<'all' | ResourceCategory | 'posts'>('all');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postKpId, setPostKpId] = useState<string>(knowledgePoints[3]?.id || knowledgePoints[0].id);

  // Review Queue
  const [openFlagged, setOpenFlagged] = useState(true);
  const [openNormal, setOpenNormal] = useState(true);
  const [openHandled, setOpenHandled] = useState(false);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(
    submissions.find((s) => s.aiFlag !== 'normal' && s.status === 'pending_review')?.id || null
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Derived metrics (PURE NUMBERS, ZERO CIRCULAR PERCENTAGES!)
  const kpErrorCounts = useMemo(
    () =>
      knowledgePoints.map((kp) => {
        const wrongStudents = scopedStudents.filter((st) => st.wrongKpIds.includes(kp.id));
        return { kp, count: wrongStudents.length, students: wrongStudents };
      }),
    [knowledgePoints, scopedStudents]
  );

  const filteredStudents = useMemo(() => {
    if (!selectedKpFilter) return scopedStudents;
    return scopedStudents.filter((st) => st.wrongKpIds.includes(selectedKpFilter));
  }, [scopedStudents, selectedKpFilter]);

  const selectedStudent: StudentProfile | null = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const flaggedPending = submissions.filter((s) => s.status === 'pending_review' && s.aiFlag !== 'normal');
  const normalPending = submissions.filter((s) => s.status === 'pending_review' && s.aiFlag === 'normal');
  const handledSubs = submissions.filter((s) => s.status !== 'pending_review');
  const unreadInboxTotal = teacherInbox.reduce((s, t) => s + t.unread, 0);
  const publicResources = useMemo(() => resources.filter((r) => r.publishedToPlaza), [resources]);
  const activeThread = teacherInbox.find((t) => t.id === activeThreadId) || teacherInbox[0];

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const ext = file.name.split('.').pop()?.toUpperCase() || '';
      const fileType: ResourceFile['fileType'] =
        ext === 'PDF'
          ? 'PDF'
          : ext === 'PPT' || ext === 'PPTX'
          ? 'PPT'
          : ext === 'DOC' || ext === 'DOCX'
          ? 'DOC'
          : ext === 'MD' || ext === 'TXT'
          ? 'MD'
          : ext === 'MP4' || ext === 'MOV'
          ? 'MP4'
          : '其他';
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
      const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

      onUploadResource({
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        fileType,
        category: uploadCategory,
        majorScope: teacherRole === 'instructor' ? activeMajor : '全专业',
        sizeLabel,
        kpId: uploadKpId,
        uploaderName: opsConfig.teacherName,
        uploadedAt: `今天 ${now}`,
        summary: uploadSummary.trim() || '教师上传至课程资料库的教学文件。',
        publishedToPlaza: uploadSharePlaza,
        mountedToAI: uploadMountAI,
        likes: 0,
      });
    });
    setUploadSummary('');
    e.target.value = '';
    showToast(uploadSharePlaza ? '已存入资料库并同步发布到教研广场' : '已存入课程私有资料库（未公开至广场）');
  };

  const handleQuickDemoFile = () => {
    const kp = knowledgePoints.find((k) => k.id === uploadKpId) || knowledgePoints[0];
    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const extByCategory: Record<ResourceCategory, { ext: string; type: ResourceFile['fileType'] }> = {
      ppt: { ext: 'pptx', type: 'PPT' },
      pdf: { ext: 'pdf', type: 'PDF' },
      case: { ext: 'md', type: 'MD' },
      video: { ext: 'mp4', type: 'MP4' },
    };
    const meta = extByCategory[uploadCategory];
    onUploadResource({
      id: `res-${Date.now()}`,
      name: `${kp.title}_课后高频错题解析.${meta.ext}`,
      fileType: meta.type,
      category: uploadCategory,
      majorScope: teacherRole === 'instructor' ? activeMajor : '全专业',
      sizeLabel: uploadCategory === 'video' ? '14.2 MB' : '1.8 MB',
      kpId: kp.id,
      uploaderName: opsConfig.teacherName,
      uploadedAt: `今天 ${now}`,
      summary: uploadSummary.trim() || `围绕「${kp.title}」整理的典型例题与避坑图解。`,
      publishedToPlaza: uploadSharePlaza,
      mountedToAI: uploadMountAI,
      likes: 0,
    });
    setUploadSummary('');
    showToast(uploadSharePlaza ? '示例文件已存入资料库并发布到广场' : '示例文件已存入私有资料库');
  };

  const handleGenerateQuestsFromFile = async (file: ResourceFile) => {
    const kp = knowledgePoints.find((k) => k.id === file.kpId) || knowledgePoints[0];
    setGeneratingForFileId(file.id);
    const quests = await generateMicroQuestsFromNotes(`${file.name}：${file.summary}`, kp, aiConfig);
    onPublishMicroQuests(quests);
    setGeneratingForFileId(null);
    showToast(`已基于「${file.name}」生成 2 道微测并派发至学生端`);
  };

  const handleDraftReply = async (qId: string) => {
    const q = questions.find((item) => item.id === qId);
    if (!q) return;
    setDraftingQId(qId);
    const kp = knowledgePoints.find((k) => k.id === q.kpId);
    const draft = await generateClusterReplyDraft(q, kp, aiConfig);
    setReplyDrafts((prev) => ({ ...prev, [qId]: draft }));
    setDraftingQId(null);
  };

  // AI WORKBENCH (左侧「AI 助教」 -> Antigravity 风格智能体中枢)
  if (activeTab === 'ai') {
    return (
      <TeacherAIWorkbench
        state={state}
        sessions={agentSessions}
        activeSessionId={activeAgentSessionId}
        onSelectSession={onSelectAgentSession}
        onUpdateSessions={onUpdateAgentSessions}
        onPublishMicroQuests={onPublishMicroQuests}
        onUploadResource={onUploadResource}
        onToggleResourceAI={onToggleResourceAI}
        onNudgeMissingStudents={onNudgeMissingStudents}
        onBatchApproveNormal={onBatchApproveNormal}
        onOpenModelSettings={() => {
          setProfileInitialSection('ai');
          onNavigateTab('profile');
        }}
        showToast={showToast}
      />
    );
  }

  // PROFILE (左下角「我的」)
  if (activeTab === 'profile') {
    return (
      <OpsPortal
        state={state}
        initialSection={profileInitialSection}
        onUpdateOpsConfig={onUpdateOpsConfig}
        onUpdateAIConfig={onUpdateAIConfig}
        onRunAutoSweep={onRunAutoSweep}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* ========================================================= */}
      {/* TAB 1: 学情错题 (Cloud Bento Overview OR Glass Overview)  */}
      {/* ========================================================= */}
      {activeTab === 'overview' && uiTheme === 'cloud' && (
        <CloudOverviewDashboard
          state={state}
          scopedStudents={scopedStudents}
          scopedResourcesCount={scopedResources.length}
          publicResourcesCount={publicResources.length}
          availableMajors={availableMajors}
          selectedKpFilter={selectedKpFilter}
          onSelectKpFilter={setSelectedKpFilter}
          onSelectStudent={setSelectedStudentId}
          onChangeRoleScope={onChangeRoleScope}
          onNavigateTab={onNavigateTab}
        />
      )}

      {activeTab === 'overview' && uiTheme !== 'cloud' && (
        <>
          {/* 4 Pure-Number Summary Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: teacherRole === 'instructor' ? `${activeMajor}学生` : '在读学生', value: scopedStudents.length, unit: '人', sub: `重点关注 ${scopedStudents.filter((s) => s.riskLevel === 'high_risk').length} 人` },
              { label: '待审作业', value: flaggedPending.length + normalPending.length, unit: '份', sub: `常规 ${normalPending.length} 份` },
              { label: '未读消息', value: unreadInboxTotal, unit: '条', sub: `待答同问 ${questions.filter((q) => !q.officialReply).length} 条` },
              { label: teacherRole === 'instructor' ? '专业资料库' : '资料库文件', value: scopedResources.length, unit: '份', sub: `已公开至广场 ${publicResources.length} 份` },
            ].map((item) => (
              <div key={item.label} className="glacial-card-subtle rounded-[16px] px-4 py-3.5">
                <div className="text-[11.5px] text-[#74869D]">{item.label}</div>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-[26px] font-semibold tracking-tight text-[#1E2D45] tabular leading-none">
                    {item.value}
                  </span>
                  <span className="text-[12px] text-[#74869D]">{item.unit}</span>
                </div>
                <div className="text-[11px] text-[#6B7D95] mt-1.5">{item.sub}</div>
              </div>
            ))}
          </div>

          {/* Knowledge Point Error Counts (Core User Requirement!) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[15.5px] font-semibold text-[#1E2D45]">各知识点做错人数</h2>
                <span className="text-[12px] text-[#74869D]">点击卡片筛选对应做错学生</span>
              </div>
              {selectedKpFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedKpFilter(null)}
                  className="text-[12px] px-2.5 py-1 rounded-[8px] bg-white/75 border border-white text-[#2F6ED4] cursor-pointer"
                >
                  清除筛选 · 显示全部
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
              {kpErrorCounts.map(({ kp, count }) => {
                const active = selectedKpFilter === kp.id;
                const highError = count >= 4;
                return (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() => setSelectedKpFilter(active ? null : kp.id)}
                    className={`rounded-[16px] p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[104px] ${
                      active ? 'hatched-row' : 'glacial-card-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[12.5px] font-medium text-[#1E2D45] leading-snug">
                        {KP_SHORT_LABELS[kp.id] || kp.title}
                      </span>
                      {highError && <StatusDot tone="risk" />}
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`text-[26px] font-semibold tracking-tight tabular leading-none ${
                            highError ? 'text-[#CF5E72]' : 'text-[#25364F]'
                          }`}
                        >
                          {count}
                        </span>
                        <span className="text-[11.5px] text-[#74869D]">人做错</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student List (ZERO Percentages, ZERO Score Prefixes!) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-semibold text-[#1E2D45]">
                {selectedKpFilter
                  ? `在「${knowledgePoints.find((k) => k.id === selectedKpFilter)?.title}」做错的学生（${filteredStudents.length} 人）`
                  : `班级学生错题概览（${filteredStudents.length} 人）`}
              </h2>
            </div>

            <div className="glacial-card rounded-[16px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900/[0.06] text-[11.5px] text-[#74869D]">
                      <th className="py-3 px-4 font-medium">学生</th>
                      <th className="py-3 px-3 font-medium">做错知识点</th>
                      <th className="py-3 px-3 text-center font-medium">错点数</th>
                      <th className="py-3 px-3 text-center font-medium">已交作业</th>
                      <th className="py-3 px-4 text-right font-medium">状态</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.05] text-[13px]">
                    {filteredStudents.map((st) => (
                      <tr
                        key={st.id}
                        onClick={() => setSelectedStudentId(st.id)}
                        className="hover:bg-white/55 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <StatusDot tone={st.riskLevel === 'high_risk' ? 'risk' : st.riskLevel === 'watch' ? 'warn' : 'ok'} />
                            <span className="font-medium text-[#1E2D45]">{st.name}</span>
                            <span className="text-[11.5px] text-[#7A8DA6]">{st.major}</span>
                            {st.privateNotes.length > 0 && <Lock className="w-3 h-3 text-[#8C9BB0]" />}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {st.wrongKpIds.length === 0 ? (
                            <span className="text-[12px] text-[#7A8DA6]">暂无明显错点</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {st.wrongKpIds.map((kid) => (
                                <span
                                  key={kid}
                                  className="px-2 py-0.5 rounded-[6px] bg-white/75 border border-white text-[11.5px] text-[#354965]"
                                >
                                  {KP_SHORT_LABELS[kid] || kid}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center tabular font-semibold text-[#1E2D45]">
                          {st.wrongKpIds.length}
                        </td>
                        <td className="py-3 px-3 text-center tabular text-[#4C5E77]">
                          {st.submittedCount} / {assignments.length}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-[6px] text-[11.5px] font-medium ${
                              st.riskLevel === 'high_risk'
                                ? 'bg-[#E87E91]/15 text-[#B94A5E]'
                                : st.riskLevel === 'watch'
                                ? 'bg-[#7A92F5]/14 text-[#4B63C7]'
                                : 'bg-[#4BA4E8]/12 text-[#2E70A8]'
                            }`}
                          >
                            {st.riskLevel === 'high_risk' ? '重点关注' : st.riskLevel === 'watch' ? '建议跟进' : '稳健'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================= */}
      {/* TAB 2: 消息中心 (Student Direct Messages + Common Q&A)     */}
      {/* ========================================================= */}
      {activeTab === 'messages' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[17px] font-semibold text-[#1E2D45]">消息中心</h1>
            <div className="inline-flex p-0.5 rounded-[10px] glass-track">
              <button
                type="button"
                onClick={() => setMsgMode('inbox')}
                className={`px-3 py-1 rounded-[7px] text-[12px] cursor-pointer ${
                  msgMode === 'inbox' ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
                }`}
              >
                学生私信（{teacherInbox.length}）
              </button>
              <button
                type="button"
                onClick={() => setMsgMode('qa')}
                className={`px-3 py-1 rounded-[7px] text-[12px] cursor-pointer ${
                  msgMode === 'qa' ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
                }`}
              >
                共性答疑（{questions.length}）
              </button>
            </div>
          </div>

          {msgMode === 'inbox' ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[520px]">
              {/* Left Thread List */}
              <div className="md:col-span-4 space-y-2">
                {teacherInbox.map((thread) => {
                  const active = activeThread?.id === thread.id;
                  const last = thread.messages[thread.messages.length - 1];
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => {
                        setActiveThreadId(thread.id);
                        onMarkInboxRead(thread.id);
                      }}
                      className={`w-full px-3.5 py-3 rounded-[14px] flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        active ? 'glacial-card' : 'glacial-card-subtle'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-[11px] id-chip flex items-center justify-center text-[13px] font-semibold text-[#1E2D45] shrink-0">
                        {thread.studentName.slice(0, 1)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-semibold text-[#1E2D45] truncate">{thread.studentName}</span>
                          <span className="text-[10.5px] text-[#8A98AC] tabular">{last?.time}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-[12px] text-[#6B7D95] truncate">{last?.text}</span>
                          {thread.unread > 0 && (
                            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#5694F2] text-white text-[10px] flex items-center justify-center tabular shrink-0">
                              {thread.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Active Conversation */}
              <div className="md:col-span-8 glacial-card rounded-[18px] flex flex-col overflow-hidden min-h-[460px]">
                {activeThread ? (
                  <>
                    <div className="px-4 py-3 border-b border-white/75 flex items-center justify-between">
                      <div>
                        <span className="text-[14px] font-semibold text-[#1E2D45]">{activeThread.studentName}</span>
                        <span className="text-[12px] text-[#74869D] ml-2">{activeThread.major}</span>
                      </div>
                      <span className="text-[11px] text-[#74869D]">与学生手机端消息同步</span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {activeThread.messages.map((m) => (
                        <div key={m.id} className={`flex ${m.sender === 'teacher' ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[80%] rounded-[14px] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                              m.sender === 'teacher'
                                ? 'bg-[#141928] text-white'
                                : 'glass-well text-[#1E2D45]'
                            }`}
                          >
                            <div>{m.text}</div>
                            <div
                              className={`text-[10px] mt-1 ${
                                m.sender === 'teacher' ? 'text-white/55 text-right' : 'text-[#8B97AA]'
                              }`}
                            >
                              {m.time}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-3 border-t border-white/75 flex items-center gap-2">
                      <input
                        type="text"
                        value={teacherReplyText}
                        onChange={(e) => setTeacherReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && teacherReplyText.trim()) {
                            onReplyStudentInbox(activeThread.id, teacherReplyText.trim());
                            setTeacherReplyText('');
                            showToast(`已回复 ${activeThread.studentName}（同步至其手机端）`);
                          }
                        }}
                        placeholder={`回复 ${activeThread.studentName}…`}
                        className="flex-1 rounded-[10px] bg-white/65 border border-white/90 px-3.5 py-2 text-[13px] outline-none focus:bg-white"
                      />
                      <button
                        type="button"
                        disabled={!teacherReplyText.trim()}
                        onClick={() => {
                          if (!teacherReplyText.trim()) return;
                          onReplyStudentInbox(activeThread.id, teacherReplyText.trim());
                          setTeacherReplyText('');
                          showToast(`已回复 ${activeThread.studentName}（同步至其手机端）`);
                        }}
                        className="px-4 py-2 rounded-[10px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>发送</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-[13px] text-[#74869D]">
                    选择左侧学生对话查看消息
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Common Q&A Cluster Sub-Tab */
            <div className="space-y-2">
              {[...questions]
                .sort((a, b) => b.upvotes - a.upvotes)
                .map((q) => {
                  const expanded = expandedQId === q.id;
                  const draftVal = replyDrafts[q.id] ?? q.officialReply ?? '';
                  const confused = q.studentConfirmed === 'still_confused';
                  return (
                    <div key={q.id} className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setExpandedQId(expanded ? null : q.id)}
                        className={`w-full px-3.5 py-3 rounded-[13px] flex items-center justify-between gap-3 text-left cursor-pointer ${
                          expanded ? 'hatched-row' : 'glacial-card-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="id-chip px-2 py-0.5 rounded-[7px] text-[11px] font-medium inline-flex items-center gap-1 shrink-0">
                            <StatusDot tone={confused ? 'risk' : q.officialReply ? 'ok' : 'warn'} />
                            <span>{q.upvotes} 人同问</span>
                          </span>
                          <span className="text-[13px] font-medium text-[#1E2D45] truncate">{q.clusterTitle}</span>
                        </div>
                        <span className="text-[11.5px] text-[#74869D] shrink-0">
                          {confused ? '已回流' : q.officialReply ? '已群发' : '待答复'}
                        </span>
                      </button>

                      {expanded && (
                        <div className="glacial-card rounded-[15px] p-4 space-y-3">
                          <div className="text-[12.5px] text-[#4B576C]">{q.content}</div>
                          <textarea
                            rows={3}
                            value={draftVal}
                            onChange={(e) => setReplyDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                            placeholder="输入统一答复或点智能拟稿…"
                            className="w-full rounded-[10px] bg-white/60 border border-white/85 p-3 text-[13px] outline-none focus:bg-white/95"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={draftingQId === q.id}
                              onClick={() => handleDraftReply(q.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white/75 border border-white text-[#1E2D45] text-[12px] font-medium hover:bg-white cursor-pointer"
                            >
                              {draftingQId === q.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                              <span>智能拟稿</span>
                            </button>
                            <button
                              type="button"
                              disabled={!draftVal.trim()}
                              onClick={() => {
                                onPublishClusterReply(q.id, draftVal.trim());
                                showToast(`已群发至 ${q.upvotes} 位同问学生`);
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[8px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] font-medium cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>群发 ({q.upvotes})</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: 资料库 (Course Database + Optional Publish to Plaza) */}
      {/* ========================================================= */}
      {activeTab === 'database' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-[17px] font-semibold text-[#1E2D45]">课程资料库</h1>
              <p className="text-[12px] text-[#74869D] mt-0.5">
                上传的文件统一存入课程数据库；只有勾选公开时才会同步展示到教研广场。
              </p>
            </div>
            <span className="text-[12px] text-[#5B6D86] tabular">共 {resources.length} 份文件</span>
          </div>

          {/* Upload Area Card */}
          <div className="glacial-card rounded-[18px] p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[#74869D] mb-1">资源分类</label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value as ResourceCategory)}
                  className="w-full rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[12.5px] text-[#1E2D45] outline-none"
                >
                  <option value="ppt">PPT 课件</option>
                  <option value="pdf">PDF 讲义</option>
                  <option value="case">实践案例</option>
                  <option value="video">演示视频</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] text-[#74869D] mb-1">关联知识点</label>
                <select
                  value={uploadKpId}
                  onChange={(e) => setUploadKpId(e.target.value)}
                  className="w-full rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[12.5px] text-[#1E2D45] outline-none"
                >
                  {knowledgePoints.map((kp) => (
                    <option key={kp.id} value={kp.id}>
                      {kp.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-[#74869D] mb-1">文件说明（选填）</label>
                <input
                  type="text"
                  value={uploadSummary}
                  onChange={(e) => setUploadSummary(e.target.value)}
                  placeholder="简要说明文件用途、适用章节或重点提示…"
                  className="w-full rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[12.5px] text-[#1E2D45] outline-none focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-5 text-[12.5px] text-[#354965]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <MinimalSwitch
                    checked={uploadSharePlaza}
                    onChange={() => setUploadSharePlaza((v) => !v)}
                    label="同步发布到广场"
                  />
                  <span>上传后同步到教研广场</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <MinimalSwitch
                    checked={uploadMountAI}
                    onChange={() => setUploadMountAI((v) => !v)}
                    label="供智能助教检索"
                  />
                  <span>供课后助教检索</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.ppt,.pptx,.doc,.docx,.md,.txt"
                  onChange={handleFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleQuickDemoFile}
                  className="px-3 py-2 rounded-[10px] bg-white/75 border border-white text-[12px] font-medium text-[#2C3F59] hover:bg-white cursor-pointer"
                >
                  快速存入示例课件
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#141928] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>上传本地文件</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stored Database Files List (Auto-matched to Teacher Major Scope!) */}
          <div className="space-y-2">
            {scopedResources.map((file) => {
              const kp = knowledgePoints.find((k) => k.id === file.kpId);
              const isGen = generatingForFileId === file.id;
              return (
                <div
                  key={file.id}
                  className="glacial-card-subtle rounded-[15px] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[11px] id-chip flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-[#3B72B8]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-[#1E2D45] truncate max-w-[340px]">
                          {file.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-[5px] bg-white/80 text-[10.5px] text-[#5B6D86] border border-white">
                          {file.fileType} · {file.sizeLabel}
                        </span>
                        {file.publishedToPlaza ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#5694F2]/14 text-[#2F6ED4] text-[10.5px] font-medium">
                            <Globe className="w-3 h-3" /> 已在广场公开
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] glass-well text-[#6B7D95] text-[10.5px]">
                            <Lock className="w-3 h-3" /> 仅库内留存
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#6B7D95] mt-1 line-clamp-1">{file.summary}</div>
                      <div className="text-[11px] text-[#8A98AC] mt-0.5">
                        {kp?.title || '通用资料'} · {file.uploaderName} · {file.uploadedAt}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleResourcePlaza(file.id)}
                      className={`px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-medium cursor-pointer transition-colors ${
                        file.publishedToPlaza
                          ? 'bg-white/75 border border-white text-[#4C5E77]'
                          : 'bg-[#5694F2]/15 text-[#2F6ED4] border border-white/80'
                      }`}
                    >
                      {file.publishedToPlaza ? '撤出广场' : '发到广场'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleResourceAI(file.id)}
                      className={`px-2.5 py-1.5 rounded-[8px] text-[11.5px] cursor-pointer ${
                        file.mountedToAI
                          ? 'bg-white/75 border border-white text-[#2E7D5B]'
                          : 'bg-white/50 text-[#7A8DA6]'
                      }`}
                    >
                      {file.mountedToAI ? '助教已挂载' : '挂载助教'}
                    </button>

                    <button
                      type="button"
                      disabled={isGen}
                      onClick={() => handleGenerateQuestsFromFile(file)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#141928] text-white text-[11.5px] font-medium cursor-pointer"
                    >
                      {isGen ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                      <span>出微测</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteResource(file.id)}
                      title="删除文件"
                      className="p-1.5 rounded-[8px] text-[#8A98AC] hover:text-[#B94A5E] hover:bg-white/60 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: 教研广场 (All Public Shared Files + Teacher Posts)   */}
      {/* ========================================================= */}
      {activeTab === 'plaza' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-[17px] font-semibold text-[#1E2D45]">教研广场</h1>
              <p className="text-[12px] text-[#74869D] mt-0.5">
                汇总所有教师自愿公开上传的课件资料与教学心得；未勾选公开的资料库文件不会出现在此。
              </p>
            </div>
            <div className="flex flex-wrap p-0.5 rounded-[10px] glass-track gap-0.5">
              {(
                [
                  { key: 'all', label: `全部（${publicResources.length + plazaPosts.length}）` },
                  { key: 'ppt', label: `PPT（${publicResources.filter((r) => r.category === 'ppt').length}）` },
                  { key: 'pdf', label: `PDF（${publicResources.filter((r) => r.category === 'pdf').length}）` },
                  { key: 'case', label: `实践案例（${publicResources.filter((r) => r.category === 'case').length}）` },
                  { key: 'video', label: `演示视频（${publicResources.filter((r) => r.category === 'video').length}）` },
                  { key: 'posts', label: `教学分享（${plazaPosts.length}）` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setPlazaFilter(f.key)}
                  className={`px-2.5 py-1 rounded-[7px] text-[11.5px] cursor-pointer ${
                    plazaFilter === f.key ? 'bg-white text-[#141928] font-medium shadow-2xs' : 'text-[#627084]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Publish New Teaching Share to Plaza */}
          <div className="glacial-card rounded-[18px] p-4 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="标题：分享一个电路原理讲解技巧、实验思路或通知…"
                className="sm:col-span-8 rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[13px] outline-none focus:bg-white"
              />
              <select
                value={postKpId}
                onChange={(e) => setPostKpId(e.target.value)}
                className="sm:col-span-4 rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[12.5px] text-[#1E2D45] outline-none"
              >
                {knowledgePoints.map((kp) => (
                  <option key={kp.id} value={kp.id}>
                    {kp.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && postTitle.trim() && postContent.trim()) {
                    onAddPlazaPost(postTitle.trim(), postContent.trim(), postKpId);
                    setPostTitle('');
                    setPostContent('');
                    showToast('已发布至教研广场');
                  }
                }}
                placeholder="输入正文内容…"
                className="flex-1 rounded-[10px] bg-white/65 border border-white/85 px-3 py-2 text-[13px] outline-none focus:bg-white"
              />
              <button
                type="button"
                disabled={!postTitle.trim() || !postContent.trim()}
                onClick={() => {
                  onAddPlazaPost(postTitle.trim(), postContent.trim(), postKpId);
                  setPostTitle('');
                  setPostContent('');
                  showToast('已发布至教研广场');
                }}
                className="px-4 py-2 rounded-[10px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12.5px] font-medium cursor-pointer shrink-0"
              >
                发到广场
              </button>
            </div>
          </div>

          {/* Unified Plaza Feed: Public Database Files (4 Categories) + Teaching Posts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {plazaFilter !== 'posts' &&
              publicResources
                .filter((res) => plazaFilter === 'all' || res.category === plazaFilter)
                .map((res) => {
                  const kp = knowledgePoints.find((k) => k.id === res.kpId);
                  return (
                    <div key={res.id} className="glacial-card rounded-[18px] p-4 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="inline-flex items-center gap-1.5 text-[#2F6ED4] font-medium">
                            <FileText className="w-3.5 h-3.5" /> {CATEGORY_LABELS[res.category] || res.fileType} · {res.majorScope}
                          </span>
                          <span className="text-[#8A98AC]">{res.uploadedAt}</span>
                        </div>
                      <div className="text-[14px] font-semibold text-[#1E2D45] leading-snug">{res.name}</div>
                      <p className="text-[12.5px] text-[#5B6D86] leading-relaxed">{res.summary}</p>
                    </div>

                    <div className="pt-2.5 border-t border-white/75 flex items-center justify-between text-[12px]">
                      <span className="text-[#74869D]">
                        {res.uploaderName} · {kp?.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleLikeResource(res.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] tabular cursor-pointer ${
                          res.likedByMe
                            ? 'bg-[#5694F2]/15 text-[#2F6ED4] font-medium'
                            : 'bg-white/70 text-[#5B6D86] border border-white'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${res.likedByMe ? 'fill-[#2F6ED4]' : ''}`} />
                        <span>{res.likes}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

            {(plazaFilter === 'all' || plazaFilter === 'posts') &&
              plazaPosts.map((post) => {
                const kp = knowledgePoints.find((k) => k.id === post.kpId);
                return (
                  <div key={post.id} className="glacial-card rounded-[18px] p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[#5B6D86] font-medium">
                          {post.authorName} · {post.authorRole}
                        </span>
                        <span className="text-[#8A98AC]">{post.createdAt}</span>
                      </div>
                      <div className="text-[14px] font-semibold text-[#1E2D45] leading-snug">{post.title}</div>
                      <p className="text-[12.5px] text-[#5B6D86] leading-relaxed">{post.content}</p>
                      {post.attachmentName && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] glass-well text-[11.5px] text-[#354965]">
                          <FileText className="w-3.5 h-3.5 text-[#3B72B8]" />
                          <span>{post.attachmentName}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-white/75 flex items-center justify-between text-[12px]">
                      <span className="text-[#74869D]">{kp?.title || '教学交流'}</span>
                      <button
                        type="button"
                        onClick={() => onToggleLikePost(post.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] tabular cursor-pointer ${
                          post.likedByMe
                            ? 'bg-[#5694F2]/15 text-[#2F6ED4] font-medium'
                            : 'bg-white/70 text-[#5B6D86] border border-white'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-[#2F6ED4]' : ''}`} />
                        <span>{post.likes}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: 作业初审 (ZERO Score Prefixes Before Student Names!) */}
      {/* ========================================================= */}
      {activeTab === 'review' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[17px] font-semibold text-[#1E2D45]">作业初审</h1>
            <button
              type="button"
              disabled={normalPending.length === 0}
              onClick={() => {
                const n = onBatchApproveNormal();
                showToast(`已一键通过 ${n} 份常规作业`);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] font-medium cursor-pointer disabled:cursor-not-allowed"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>批量通过常规项（{normalPending.length}）</span>
            </button>
          </div>

          {[
            { title: '异常待复核', items: flaggedPending, open: openFlagged, toggle: () => setOpenFlagged((v) => !v) },
            { title: '常规待审', items: normalPending, open: openNormal, toggle: () => setOpenNormal((v) => !v) },
            { title: '已处理', items: handledSubs, open: openHandled, toggle: () => setOpenHandled((v) => !v) },
          ].map((group) => (
            <div key={group.title}>
              <GroupHeader title={group.title} count={group.items.length} open={group.open} onToggle={group.toggle} />
              {group.open && (
                <div className="space-y-2 mt-1">
                  {group.items.length === 0 ? (
                    <div className="text-[12px] text-[#7A8DA6] px-2 py-3">暂无记录</div>
                  ) : (
                    group.items.map((sub) => {
                      const asg = assignments.find((a) => a.id === sub.assignmentId);
                      const expanded = expandedSubId === sub.id;
                      const isFlagged = sub.aiFlag !== 'normal';
                      const tagLabel =
                        sub.aiFlag === 'ai_copy_risk'
                          ? '模板预警'
                          : sub.aiFlag === 'superficial'
                          ? '内容偏短'
                          : '常规';

                      return (
                        <div key={sub.id} className="space-y-2">
                          <button
                            type="button"
                            onClick={() => setExpandedSubId(expanded ? null : sub.id)}
                            className={`w-full px-3.5 py-3 rounded-[13px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              expanded ? 'hatched-row' : 'glacial-card-subtle'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-[#9AA6B8] shrink-0" />
                              <StatusDot tone={isFlagged ? 'risk' : 'ok'} />
                              <span className="text-[13.5px] font-medium text-[#1E2D45] shrink-0">{sub.studentName}</span>
                              <span className="id-chip px-2 py-0.5 rounded-[6px] text-[11px] shrink-0">{tagLabel}</span>
                              <span className="text-[12px] text-[#6B7D95] truncate">
                                {asg?.title ? `${asg.title} · ` : ''}
                                {sub.aiSummary}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11.5px] text-[#7A8DA6] shrink-0">
                              <span className="hidden sm:inline">{sub.verificationPassed ? '已验真' : '未验真'}</span>
                              <span>{sub.submittedAt}</span>
                            </div>
                          </button>

                          {expanded && (
                            <div className="glacial-card rounded-[16px] p-4 space-y-3 text-[12.5px]">
                              {isFlagged && (
                                <div className="px-3 py-2 rounded-[9px] bg-[#E87E91]/12 text-[#9E3C50] text-[12px]">
                                  {sub.aiFlagReason}
                                </div>
                              )}
                              <div className="p-3 rounded-[11px] glass-well text-[#222B3D] leading-relaxed">{sub.content}</div>
                              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-[#4D596E]">
                                <span>亮点：{sub.aiStrengths.join('；')}</span>
                                <span>待补：{sub.aiGaps.join('；')}</span>
                              </div>

                              {sub.status === 'pending_review' && (
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-white/75">
                                  <input
                                    type="text"
                                    value={commentDrafts[sub.id] || ''}
                                    onChange={(e) => setCommentDrafts((p) => ({ ...p, [sub.id]: e.target.value }))}
                                    placeholder="选填评语…"
                                    className="flex-1 rounded-[9px] bg-white/60 border border-white/85 px-3 py-1.5 text-[12.5px] outline-none focus:bg-white"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateSubmissionStatus(sub.id, 'approved', commentDrafts[sub.id]);
                                        setExpandedSubId(null);
                                        showToast(`已通过 ${sub.studentName} 的作业`);
                                      }}
                                      className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-[9px] bg-[#141928] text-white text-[12px] font-medium cursor-pointer"
                                    >
                                      通过
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateSubmissionStatus(sub.id, 'needs_revision', commentDrafts[sub.id] || '请补充个人实验数据');
                                        setExpandedSubId(null);
                                        showToast(`已退回 ${sub.studentName}`);
                                      }}
                                      className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-[9px] bg-white/75 border border-white text-[#2C3649] text-[12px] font-medium hover:bg-white cursor-pointer"
                                    >
                                      退回
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* STUDENT DOSSIER MODAL (PURE COUNTS & WRONG KPS — ZERO PERCENTAGES / SCORES!) */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 bg-[#141928]/30 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedStudentId(null)}
        >
          <div
            className="w-full sm:max-w-lg glacial-card rounded-t-[24px] sm:rounded-[24px] max-h-[86vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/75 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StatusDot
                  tone={
                    selectedStudent.riskLevel === 'high_risk'
                      ? 'risk'
                      : selectedStudent.riskLevel === 'watch'
                      ? 'warn'
                      : 'ok'
                  }
                />
                <span className="text-[15px] font-semibold text-[#1E2D45]">{selectedStudent.name}</span>
                <span className="text-[12px] text-[#74869D]">{selectedStudent.major}</span>
              </div>
              <button
                type="button"
                aria-label="关闭弹窗"
                onClick={() => setSelectedStudentId(null)}
                className="p-1 rounded-[7px] text-[#6B7689] hover:bg-white/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-[12.5px]">
              <div className="grid grid-cols-3 gap-2.5 text-center tabular">
                <div className="p-3 rounded-[13px] glass-well">
                  <div className="text-[11px] text-[#74869D]">做错知识点</div>
                  <div className="text-[20px] font-semibold text-[#1E2D45] mt-0.5">{selectedStudent.wrongKpIds.length}</div>
                </div>
                <div className="p-3 rounded-[13px] glass-well">
                  <div className="text-[11px] text-[#74869D]">已交作业</div>
                  <div className="text-[20px] font-semibold text-[#1E2D45] mt-0.5">
                    {selectedStudent.submittedCount}/{assignments.length}
                  </div>
                </div>
                <div className="p-3 rounded-[13px] glass-well">
                  <div className="text-[11px] text-[#74869D]">已提醒次数</div>
                  <div className="text-[20px] font-semibold text-[#1E2D45] mt-0.5">{selectedStudent.nudgeCount}</div>
                </div>
              </div>

              <div className="p-3 rounded-[11px] glass-well text-[#2C3649]">{selectedStudent.aiDiagnosis}</div>

              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-[#5A677C]">错题分布知识点</div>
                {selectedStudent.wrongKpIds.length === 0 ? (
                  <div className="text-[12px] text-[#7A8DA6]">该生目前暂无记录的错题模块</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedStudent.wrongKpIds.map((kid) => {
                      const kp = knowledgePoints.find((k) => k.id === kid);
                      return (
                        <span
                          key={kid}
                          className="px-2.5 py-1 rounded-[8px] bg-white/80 border border-white text-[12px] text-[#2C3F59]"
                        >
                          {kp?.title || kid}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-white/75">
                <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#5A677C]">
                  <Lock className="w-3 h-3" />
                  <span>私密备注（仅教师可见）</span>
                </div>
                {selectedStudent.privateNotes.map((n) => (
                  <div key={n.id} className="px-3 py-2 rounded-[9px] glass-well text-[12px] text-[#39455A]">
                    <span className="text-[#818D9F] mr-1.5 tabular">{n.date}</span>
                    {n.text}
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && noteInput.trim()) {
                        onAddStudentNote(selectedStudent.id, noteInput.trim());
                        setNoteInput('');
                        showToast('已记录备注');
                      }
                    }}
                    placeholder="添加备注…"
                    className="flex-1 rounded-[9px] bg-white/60 border border-white/85 px-3 py-1.5 text-[12.5px] outline-none focus:bg-white/95"
                  />
                  <button
                    type="button"
                    disabled={!noteInput.trim()}
                    onClick={() => {
                      onAddStudentNote(selectedStudent.id, noteInput.trim());
                      setNoteInput('');
                      showToast('已记录备注');
                    }}
                    className="px-3 py-1.5 rounded-[9px] bg-[#141928] disabled:bg-[#C6D1DE] text-white text-[12px] cursor-pointer"
                  >
                    保存
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onTriggerGentleNudge(selectedStudent.id);
                  showToast(`已向 ${selectedStudent.name} 发送拆步提醒`);
                }}
                className="w-full py-2 rounded-[10px] bg-white/75 border border-white hover:bg-white text-[#141928] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>发送拆步提醒</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
