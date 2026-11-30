import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ClipboardCheck,
  Database,
  Eye,
  FolderOpen,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { AppState, StudentProfile, TeacherRoleScope } from '../types';
import { TeacherTab } from './TeacherPortal';

const KP_SHORT_LABELS: Record<string, string> = {
  'kp-kcl': '基尔霍夫',
  'kp-thevenin': '戴维南',
  'kp-node': '节点网孔',
  'kp-transient': '一阶暂态',
  'kp-phasor': '正弦相量',
  'kp-resonance': '谐振三相',
};

interface CloudOverviewDashboardProps {
  state: AppState;
  scopedStudents: StudentProfile[];
  scopedResourcesCount: number;
  publicResourcesCount: number;
  availableMajors: string[];
  selectedKpFilter: string | null;
  onSelectKpFilter: (kpId: string | null) => void;
  onSelectStudent: (studentId: string) => void;
  onChangeRoleScope: (role: TeacherRoleScope, major?: string) => void;
  onNavigateTab: (tab: TeacherTab) => void;
}

export const CloudOverviewDashboard: React.FC<CloudOverviewDashboardProps> = ({
  state,
  scopedStudents,
  scopedResourcesCount,
  publicResourcesCount,
  availableMajors,
  selectedKpFilter,
  onSelectKpFilter,
  onSelectStudent,
  onChangeRoleScope,
  onNavigateTab,
}) => {
  const { knowledgePoints, submissions, questions, assignments, teacherInbox, opsConfig, teacherRole, activeMajor } = state;

  const [todoTab, setTodoTab] = useState<'review' | 'qa' | 'missing'>('review');
  const [riskTab, setRiskTab] = useState<'all' | 'high_risk' | 'watch' | 'safe'>('all');
  const [studentQuery, setStudentQuery] = useState('');

  const pendingSubs = useMemo(() => submissions.filter((s) => s.status === 'pending_review'), [submissions]);
  const openQuestions = useMemo(
    () => questions.filter((q) => !q.officialReply || q.studentConfirmed === 'still_confused'),
    [questions]
  );
  const missingStudents = useMemo(
    () => scopedStudents.filter((st) => st.submittedCount < assignments.length),
    [scopedStudents, assignments.length]
  );

  // Pure-number error counts per KP (for vertical interactive bar chart!)
  const kpChartData = useMemo(() => {
    const raw = knowledgePoints.map((kp) => ({
      kp,
      short: KP_SHORT_LABELS[kp.id] || kp.title.slice(0, 4),
      count: scopedStudents.filter((st) => st.wrongKpIds.includes(kp.id)).length,
    }));
    const maxCount = Math.max(1, ...raw.map((r) => r.count));
    return { items: raw, maxCount };
  }, [knowledgePoints, scopedStudents]);

  // Filtered students for bottom table
  const tableStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return scopedStudents.filter((st) => {
      if (selectedKpFilter && !st.wrongKpIds.includes(selectedKpFilter)) return false;
      if (riskTab !== 'all' && st.riskLevel !== riskTab) return false;
      if (q && !st.name.toLowerCase().includes(q) && !st.major.toLowerCase().includes(q) && !st.studentNo.includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedStudents, selectedKpFilter, riskTab, studentQuery]);

  const highRiskCount = scopedStudents.filter((s) => s.riskLevel === 'high_risk').length;
  const watchCount = scopedStudents.filter((s) => s.riskLevel === 'watch').length;
  const safeCount = scopedStudents.filter((s) => s.riskLevel === 'safe').length;

  return (
    <div className="space-y-4">
      {/* ================================================================= */}
      {/* ROW 1: EXECUTIVE GREETING + INLINE CIRCULAR-ICON PURE-NUMBER KPIS */}
      {/* ================================================================= */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 px-1 pt-1">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-bold tracking-tight text-[#14171F] leading-tight">
            你好，{opsConfig.teacherName}老师！
          </h1>
          <p className="text-[12.5px] text-[#667289] mt-1">
            {opsConfig.semester} · 《{opsConfig.courseTitle}》 ·{' '}
            {teacherRole === 'course_lead' ? '课程负责人（全专业视图）' : `任课教师（${activeMajor}专业）`}
          </p>
        </div>

        {/* 3 Inline Pure-Number Metric Callouts (Zero Circular Percentages!) */}
        <div className="flex flex-wrap items-center gap-5 sm:gap-7">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#EEF3FF] text-[#1D5BFF] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 stroke-[1.8]" />
            </div>
            <div>
              <div className="text-[11.5px] text-[#6E7A90]">
                {teacherRole === 'instructor' ? `${activeMajor}学生` : '在读学生'}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-[22px] font-bold text-[#14171F] tabular leading-tight">
                  {scopedStudents.length}
                </span>
                <span className="text-[11.5px] text-[#F97316] font-medium">重点关注 {highRiskCount} 人</span>
              </div>
            </div>
          </div>

          <div className="hidden sm:block w-px h-8 bg-[#DCE4F5]" />

          <button
            type="button"
            onClick={() => onNavigateTab('review')}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-full bg-[#EEF3FF] text-[#1D5BFF] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <ClipboardCheck className="w-5 h-5 stroke-[1.8]" />
            </div>
            <div>
              <div className="text-[11.5px] text-[#6E7A90]">待审作业</div>
              <div className="flex items-baseline gap-2">
                <span className="text-[22px] font-bold text-[#14171F] tabular leading-tight">
                  {pendingSubs.length}
                </span>
                <span className="text-[11.5px] text-[#1D5BFF] font-medium">
                  共 {submissions.length} 份提交
                </span>
              </div>
            </div>
          </button>

          <div className="hidden sm:block w-px h-8 bg-[#DCE4F5]" />

          <button
            type="button"
            onClick={() => onNavigateTab('database')}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-full bg-[#EEF3FF] text-[#1D5BFF] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Database className="w-5 h-5 stroke-[1.8]" />
            </div>
            <div>
              <div className="text-[11.5px] text-[#6E7A90]">课程资料库</div>
              <div className="flex items-baseline gap-2">
                <span className="text-[22px] font-bold text-[#14171F] tabular leading-tight">
                  {scopedResourcesCount}
                </span>
                <span className="text-[11.5px] text-[#10B981] font-medium">广场公开 {publicResourcesCount} 份</span>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ROW 2: ROLE / MAJOR PILL STRIP + COBALT BLUE PRIMARY CTA          */}
      {/* ================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E5ECF8] text-[12.5px] text-[#3C4252] shadow-[0_4px_12px_-6px_rgba(45,74,136,0.12)]">
            <Calendar className="w-3.5 h-3.5 text-[#1D5BFF]" />
            <span>{opsConfig.semester} · 第 13 周</span>
          </div>

          <div className="inline-flex p-0.5 rounded-full bg-white border border-[#E5ECF8] shadow-[0_4px_12px_-6px_rgba(45,74,136,0.10)]">
            <button
              type="button"
              onClick={() => onChangeRoleScope('course_lead', '全部专业')}
              className={`px-3 py-1 rounded-full text-[12px] cursor-pointer transition-colors ${
                teacherRole === 'course_lead' ? 'bg-[#181A20] text-white font-medium' : 'text-[#5A657A] hover:text-[#14171F]'
              }`}
            >
              课程负责人 · 全专业
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeRoleScope('instructor', activeMajor === '全部专业' ? availableMajors[0] || '电气工程' : activeMajor)
              }
              className={`px-3 py-1 rounded-full text-[12px] cursor-pointer transition-colors ${
                teacherRole === 'instructor' ? 'bg-[#181A20] text-white font-medium' : 'text-[#5A657A] hover:text-[#14171F]'
              }`}
            >
              任课老师
            </button>
          </div>

          {teacherRole === 'instructor' && (
            <select
              value={activeMajor}
              onChange={(e) => onChangeRoleScope('instructor', e.target.value)}
              className="rounded-full bg-white border border-[#E5ECF8] px-3.5 py-1.5 text-[12px] font-medium text-[#14171F] outline-none cursor-pointer"
            >
              {availableMajors.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Stacked Student Initials */}
          <div className="hidden md:flex items-center -space-x-2 mr-1">
            {scopedStudents.slice(0, 4).map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStudent(st.id)}
                title={`${st.name} · ${st.major}`}
                className="w-8 h-8 rounded-full border-2 border-white text-[11.5px] font-semibold flex items-center justify-center cursor-pointer shadow-xs"
                style={{
                  backgroundColor: ['#1D5BFF', '#F97316', '#10B981', '#181A20'][idx % 4],
                  color: '#FFFFFF',
                }}
              >
                {st.name.slice(0, 1)}
              </button>
            ))}
            {scopedStudents.length > 4 && (
              <span className="w-8 h-8 rounded-full border-2 border-white bg-[#EEF3FF] text-[#1D5BFF] text-[11px] font-semibold flex items-center justify-center tabular">
                +{scopedStudents.length - 4}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('database')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#E5ECF8] text-[12.5px] font-medium text-[#2A3142] hover:bg-[#F7FAFF] cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#5A657A]" />
            <span>资料库</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('ai')}
            className="cloud-cta-blue inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>唤起 AI 智能体</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ROW 3: 12-COL PURE-WHITE BENTO GRID (Bar Chart / Tasks / Alerts)  */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* CARD 1 (5 cols): 各知识点做错人数 — Interactive Vertical Bar Chart */}
        <div className="lg:col-span-5 glacial-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-[#14171F]">各知识点做错人数</h2>
              <p className="text-[12px] text-[#748096] mt-0.5">
                点击任意柱条，下方列表自动筛出对应做错同学
              </p>
            </div>
            {selectedKpFilter ? (
              <button
                type="button"
                onClick={() => onSelectKpFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EEF3FF] text-[#1D5BFF] text-[11.5px] font-medium cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>清除筛选</span>
              </button>
            ) : (
              <span className="w-8 h-8 rounded-full bg-[#F5F7FC] flex items-center justify-center text-[#5A657A]">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            )}
          </div>

          {/* Vertical Bar Pillars (EXACT Reference Chart Aesthetic — Zero Percentages!) */}
          <div className="grid grid-cols-6 gap-2.5 items-end h-[176px] pt-6">
            {kpChartData.items.map(({ kp, short, count }) => {
              const active = selectedKpFilter === kp.id;
              const isPeak = count === kpChartData.maxCount && count > 0;
              const isHigh = count >= 4;
              const heightPct = Math.max(18, Math.round((count / kpChartData.maxCount) * 100));

              return (
                <button
                  key={kp.id}
                  type="button"
                  onClick={() => onSelectKpFilter(active ? null : kp.id)}
                  className="h-full flex flex-col items-center justify-end gap-2 group cursor-pointer"
                  title={`${kp.title}：${count} 人做错`}
                >
                  <div className="w-full flex-1 flex flex-col items-center justify-end relative">
                    {/* Floating Count Pill */}
                    <span
                      className={`mb-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular transition-transform group-hover:-translate-y-0.5 ${
                        active || isPeak
                          ? 'bg-[#181A20] text-white shadow-xs'
                          : isHigh
                          ? 'bg-[#FFF1E8] text-[#EA580C]'
                          : 'text-[#5A657A]'
                      }`}
                    >
                      {count}人
                    </span>

                    {/* Rounded Vertical Bar */}
                    <div
                      className={`w-full max-w-[44px] rounded-[13px] transition-all duration-200 ${
                        active
                          ? 'cloud-bar-emerald ring-2 ring-[#10B981]/30'
                          : isPeak || isHigh
                          ? 'cloud-bar-orange'
                          : 'cloud-bar-muted group-hover:brightness-95'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>

                  <span
                    className={`text-[11px] truncate w-full text-center ${
                      active ? 'text-[#14171F] font-semibold' : 'text-[#6E7A90]'
                    }`}
                  >
                    {short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CARD 2 (4 cols): 教学待办推进 (Reference `工作总结` Black-Pill Card) */}
        <div className="lg:col-span-4 glacial-card rounded-[24px] p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-[#14171F]">教学待办</h2>
              <button
                type="button"
                onClick={() => onNavigateTab(todoTab === 'qa' ? 'messages' : todoTab === 'missing' ? 'ai' : 'review')}
                className="w-8 h-8 rounded-full bg-[#F5F7FC] hover:bg-[#EAF0FB] flex items-center justify-center text-[#3C4252] cursor-pointer"
                title="进入完整模块"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {/* Black Active Pill Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { key: 'review', label: `待审作业 (${pendingSubs.length})` },
                  { key: 'qa', label: `高频同问 (${openQuestions.length})` },
                  { key: 'missing', label: `未交名单 (${missingStudents.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTodoTab(t.key)}
                  className={`px-3 py-1 rounded-full text-[11.5px] transition-colors cursor-pointer ${
                    todoTab === t.key
                      ? 'bg-[#181A20] text-white font-medium'
                      : 'text-[#647087] hover:bg-[#F3F6FC]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Clean List Rows */}
            <div className="space-y-2">
              {todoTab === 'review' &&
                (pendingSubs.length === 0 ? (
                  <div className="py-8 text-center text-[12.5px] text-[#7A869A]">当前无待审作业</div>
                ) : (
                  pendingSubs.slice(0, 3).map((sub) => {
                    const asg = assignments.find((a) => a.id === sub.assignmentId);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onNavigateTab('review')}
                        className="w-full rounded-[15px] bg-[#F7F9FD] hover:bg-[#EEF3FF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#14171F]">{sub.studentName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                                sub.aiFlag !== 'normal'
                                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                                  : 'bg-[#DCFCE7] text-[#15803D]'
                              }`}
                            >
                              {sub.aiFlag === 'ai_copy_risk'
                                ? '模板预警'
                                : sub.aiFlag === 'superficial'
                                ? '内容偏短'
                                : '常规'}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#6E7A90] truncate mt-0.5">{asg?.title}</div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[#7A869A] shrink-0" />
                      </button>
                    );
                  })
                ))}

              {todoTab === 'qa' &&
                openQuestions.slice(0, 3).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onNavigateTab('messages')}
                    className="w-full rounded-[15px] bg-[#F7F9FD] hover:bg-[#EEF3FF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#14171F] truncate">{q.clusterTitle}</div>
                      <div className="text-[11.5px] text-[#F97316] font-medium mt-0.5">{q.upvotes} 人同问 · 待群发回复</div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#7A869A] shrink-0" />
                  </button>
                ))}

              {todoTab === 'missing' &&
                missingStudents.slice(0, 3).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onNavigateTab('ai')}
                    className="w-full rounded-[15px] bg-[#F7F9FD] hover:bg-[#EEF3FF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-[#14171F]">{st.name}</span>
                        <span className="text-[11px] text-[#748096]">{st.major}</span>
                      </div>
                      <div className="text-[11.5px] text-[#DC2626] mt-0.5">
                        已交 {st.submittedCount} / {assignments.length} · 可由 AI 一键催交
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#7A869A] shrink-0" />
                  </button>
                ))}
            </div>
          </div>
        </div>

        {/* CARD 3 (3 cols): 实时消息通知 (Reference Right-Column `通知` Feed) */}
        <div className="lg:col-span-3 glacial-card rounded-[24px] p-5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-[#14171F]">实时通知</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('messages')}
                className="text-[11.5px] text-[#1D5BFF] font-medium hover:underline cursor-pointer"
              >
                全部消息
              </button>
            </div>

            <div className="space-y-2.5">
              {teacherInbox.slice(0, 4).map((thread) => {
                const last = thread.messages[thread.messages.length - 1];
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => onNavigateTab('messages')}
                    className="w-full flex items-start gap-2.5 p-2 rounded-[14px] hover:bg-[#F5F8FE] transition-colors text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#EEF3FF] text-[#1D5BFF] flex items-center justify-center text-[12px] font-semibold shrink-0">
                      {thread.studentName.slice(0, 1)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12.5px] font-semibold text-[#14171F] truncate">
                          {thread.studentName}
                        </span>
                        <span className="text-[10.5px] text-[#8A96A8] shrink-0">{last?.time || ''}</span>
                      </div>
                      <p className="text-[11.5px] text-[#667289] line-clamp-1 mt-0.5">{last?.text}</p>
                    </div>
                    {thread.unread > 0 ? (
                      <span className="w-5 h-5 rounded-full bg-[#FEE2E2] text-[#EF4444] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular">
                        {thread.unread}
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ROW 4: PURE-WHITE STUDENT LIST TABLE (Reference Image 1 Bottom)   */}
      {/* ================================================================= */}
      <div className="glacial-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF1F8] pb-3">
          {/* Underline Tabs */}
          <div className="flex items-center gap-5">
            {(
              [
                { key: 'all', label: `全部学生 (${scopedStudents.length})` },
                { key: 'high_risk', label: `重点关注 (${highRiskCount})` },
                { key: 'watch', label: `建议跟进 (${watchCount})` },
                { key: 'safe', label: `稳健 (${safeCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setRiskTab(t.key)}
                className={`pb-2 -mb-[13px] text-[13.5px] transition-colors cursor-pointer border-b-2 ${
                  riskTab === t.key
                    ? 'border-[#181A20] text-[#14171F] font-semibold'
                    : 'border-transparent text-[#748096] hover:text-[#14171F]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search Pill + Active KP Filter Indicator */}
          <div className="flex flex-wrap items-center gap-2">
            {selectedKpFilter && (
              <button
                type="button"
                onClick={() => onSelectKpFilter(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF1E8] text-[#EA580C] text-[12px] font-medium cursor-pointer"
              >
                <span>错点：{knowledgePoints.find((k) => k.id === selectedKpFilter)?.title}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="recessed-input rounded-full px-3.5 py-1.5 flex items-center gap-2 w-[210px]">
              <Search className="w-3.5 h-3.5 text-[#7A869A] shrink-0" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="搜索姓名、学号或专业…"
                className="flex-1 bg-transparent text-[12.5px] text-[#14171F] outline-none"
              />
            </div>
          </div>
        </div>

        {/* Clean Spacious Table (Zero Percentages, Zero Score Badges!) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[12px] text-[#7A869A] border-b border-[#F1F4FA]">
                <th className="py-2.5 px-3 font-medium">学号</th>
                <th className="py-2.5 px-3 font-medium">学生</th>
                <th className="py-2.5 px-3 font-medium">专业</th>
                <th className="py-2.5 px-3 font-medium">做错知识点</th>
                <th className="py-2.5 px-3 text-center font-medium">错点数</th>
                <th className="py-2.5 px-3 text-center font-medium">已交作业</th>
                <th className="py-2.5 px-3 text-center font-medium">状态</th>
                <th className="py-2.5 px-3 text-right font-medium">详情</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F6FB] text-[13px]">
              {tableStudents.map((st) => (
                <tr
                  key={st.id}
                  onClick={() => onSelectStudent(st.id)}
                  className="hover:bg-[#F7FAFF] transition-colors cursor-pointer"
                >
                  <td className="py-3 px-3 tabular text-[12.5px] text-[#6E7A90] whitespace-nowrap">{st.studentNo}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-[#EEF3FF] text-[#1D5BFF] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        {st.name.slice(0, 1)}
                      </span>
                      <span className="font-semibold text-[#14171F]">{st.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="px-2.5 py-1 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[11.5px] font-medium">
                      {st.major}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    {st.wrongKpIds.length === 0 ? (
                      <span className="text-[12px] text-[#8A96A8]">暂无明显错点</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {st.wrongKpIds.map((kid) => (
                          <span
                            key={kid}
                            className="px-2 py-0.5 rounded-full bg-[#F3F6FC] text-[#3C4252] text-[11.5px]"
                          >
                            {KP_SHORT_LABELS[kid] || kid}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center tabular font-bold text-[#14171F]">{st.wrongKpIds.length}</td>
                  <td className="py-3 px-3 text-center tabular text-[#5A657A]">
                    {st.submittedCount} / {assignments.length}
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex px-3 py-1 rounded-full text-[11.5px] font-medium ${
                        st.riskLevel === 'high_risk'
                          ? 'bg-[#DC2626] text-white'
                          : st.riskLevel === 'watch'
                          ? 'bg-[#F97316] text-white'
                          : 'bg-[#16A34A] text-white'
                      }`}
                    >
                      {st.riskLevel === 'high_risk' ? '重点关注' : st.riskLevel === 'watch' ? '建议跟进' : '稳健'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <span className="inline-flex w-8 h-8 rounded-full hover:bg-[#EEF3FF] items-center justify-center text-[#647087]">
                      <Eye className="w-4 h-4" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
