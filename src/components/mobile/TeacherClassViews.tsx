import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  History,
  Layers,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  AppState,
  ClassGroup,
  LiveClassSession,
  ResourceFile,
  StudentProfile,
  TaskCategory,
  TaskOrigin,
  TaskPackage,
} from '../../types';
import { MuseSubpageHeader } from './MobileHomeChrome';
import { AfterBellExpandableImage, AfterBellParallaxStage, AfterBellSoundBars, SPRING_SNAPPY } from './AfterBellMotionUI';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { TeacherSubmissionPaperView } from './TeacherClassGradesAndRecaps';

export { TeacherLiveClassView } from './TeacherLiveClassView';

export type TeacherClassSubpage =
  | 'hub'
  | 'live'
  | 'analytics'
  | 'materials'
  | 'review_list'
  | 'review_detail'
  | 'recaps'
  | 'performance'
  | 'members';

function parseLessonParts(nextLesson: string): { topic: string; schedule: string } {
  if (nextLesson.includes('·')) {
    const [schedule, ...rest] = nextLesson.split('·');
    return { topic: rest.join('·').trim(), schedule: schedule.trim() };
  }
  return { topic: nextLesson, schedule: '' };
}

/* ==================== 1. 班级主页（去重「表现档案」，精简 4 大独立入口 + 复盘直达） ==================== */
export const TeacherClassHubView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  students: StudentProfile[];
  packages: TaskPackage[];
  recapCount?: number;
  materialCount?: number;
  liveSession: LiveClassSession | null | undefined;
  onBack: () => void;
  onStartOrResumeClass: () => void;
  onNavigate: (page: TeacherClassSubpage) => void;
}> = ({
  framed,
  cls,
  students,
  packages,
  recapCount = 0,
  materialCount = 0,
  liveSession,
  onBack,
  onStartOrResumeClass,
  onNavigate,
}) => {
  const needsTeacherCount = useMemo(
    () =>
      packages.reduce(
        (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
        0
      ),
    [packages]
  );

  const isLiveHere = !!(liveSession?.active && liveSession.classId === cls.id);
  const { topic, schedule } = parseLessonParts(cls.nextLesson);

  const coreEntries: {
    key: TeacherClassSubpage;
    title: string;
    meta: string;
    highlight?: boolean;
    icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
  }[] = [
    { key: 'analytics', title: '班级数据', meta: `均分 ${cls.avgScore}`, icon: BarChart3 },
    { key: 'materials', title: '课程资料', meta: `${materialCount} 份`, icon: FolderOpen },
    {
      key: 'review_list',
      title: '作业与批阅',
      meta: needsTeacherCount > 0 ? `${needsTeacherCount} 待过目` : `${packages.length} 项`,
      highlight: needsTeacherCount > 0,
      icon: ClipboardCheck,
    },
    { key: 'members', title: '班级成员', meta: `${students.length} 人`, icon: Users },
  ];

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader framed={framed} title={cls.name} onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-5 pt-3 pb-8 space-y-6 no-scrollbar">
        <AfterBellParallaxStage bunnyPose={isLiveHere ? 'calm' : 'greet'}>
          <div className="pr-14">
            {isLiveHere && (
              <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/18 backdrop-blur-md text-[11.5px] font-medium text-[#ffdfc7] mb-1.5">
                <AfterBellSoundBars color="#ffdfc7" size="sm" />
                <span>授课中</span>
              </span>
            )}
            <h2 className="text-[20px] font-semibold tracking-tight leading-[1.35]">{topic}</h2>
          </div>

          <div className="mt-2 flex items-center gap-2 text-[13px] text-white/75 tabular-nums">
            {schedule && <span>{schedule}</span>}
            {schedule && <span className="opacity-45">·</span>}
            <span>{cls.room}</span>
            <span className="opacity-45">·</span>
            <span>{students.length} 人</span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={onStartOrResumeClass}
            className="mt-4.5 w-full h-11 rounded-full bg-white text-[#181722] text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.4)] cursor-pointer"
          >
            {isLiveHere ? (
              <>
                <AfterBellSoundBars color="#6355D8" size="sm" />
                <span>回到课堂互动</span>
              </>
            ) : (
              <>
                <Play size={14} fill="currentColor" />
                <span>开始上课</span>
              </>
            )}
          </motion.button>
        </AfterBellParallaxStage>

        {/* 4 大无重复教学模块（2×2 极简纯白留白格） */}
        <section className="grid grid-cols-2 gap-3">
          {coreEntries.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                className="rounded-[18px] bg-[#FAFAFC] border border-[#F0EFF5] p-4 min-h-[96px] flex flex-col justify-between text-left active:scale-[0.98] transition-transform cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Icon size={20} strokeWidth={1.7} className="text-[#282538]" />
                  <span
                    className={`text-[12px] tabular-nums ${
                      item.highlight ? 'text-[#6355D8] font-semibold' : 'text-[#928FA2]'
                    }`}
                  >
                    {item.meta}
                  </span>
                </div>
                <div className="text-[15px] font-semibold text-[#161520]">{item.title}</div>
              </button>
            );
          })}
        </section>

        {/* 课堂复盘独立入口条 */}
        <section className="border-t border-[#F1F0F6] pt-1">
          <button
            type="button"
            onClick={() => onNavigate('recaps')}
            className="w-full py-3.5 flex items-center justify-between text-left active:bg-[#FAFAFC] cursor-pointer"
          >
            <span className="inline-flex items-center gap-3 text-[15px] font-medium text-[#161520]">
              <History size={18.5} strokeWidth={1.7} className="text-[#4E4A62]" />
              <span>本班课堂复盘</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[13px] text-[#8E8B9E] tabular-nums">
              <span>{recapCount} 讲</span>
              <ChevronRight size={15} className="text-[#B8B5C4]" />
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};

/* ==================== 2. 班级数据独立页（Copilot Money + Wise 极简柱状走势 + 发丝线分析） ==================== */
export const TeacherClassAnalyticsView: React.FC<{
  framed: boolean;
  state: AppState;
  cls: ClassGroup;
  students: StudentProfile[];
  packages: TaskPackage[];
  onBack: () => void;
  onGoQuizForKp: (kpId: string) => void;
  onAskAssistant: (prompt: string) => void;
}> = ({ framed, state, cls, students, packages, onBack, onGoQuizForKp, onAskAssistant }) => {
  const avgScore = students.length
    ? Math.round(students.reduce((a, b) => a + b.predictedGrade, 0) / students.length)
    : cls.avgScore;
  const avgCompletion = students.length
    ? Math.round(students.reduce((a, b) => a + b.taskCompletionRate, 0) / students.length)
    : cls.homeworkRate;
  const totalSubmissions = packages.reduce((sum, p) => sum + (p.classSubmissions?.length || 0), 0);

  const bars = useMemo(
    () => [
      { label: '第1讲', score: Math.max(66, avgScore - 9) },
      { label: '第2讲', score: Math.max(68, avgScore - 6) },
      { label: '第3讲', score: Math.max(70, avgScore - 7) },
      { label: '第4讲', score: Math.max(72, avgScore - 3) },
      { label: '第5讲', score: Math.max(74, avgScore - 1) },
      { label: '本讲', score: avgScore },
    ],
    [avgScore]
  );

  const [selectedBarIdx, setSelectedBarIdx] = useState(bars.length - 1);
  const [sectionTab, setSectionTab] = useState<'mastery' | 'watch' | 'doubts'>('mastery');

  const kpMastery = useMemo(() => {
    return state.knowledgePoints
      .map((kp) => {
        const vals = students.map((s) => s.mastery[kp.id] ?? 75);
        const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 78;
        const weakCount = students.filter((s) => (s.mastery[kp.id] ?? 75) < 72).length;
        return { kp, avg, weakCount };
      })
      .sort((a, b) => a.avg - b.avg);
  }, [state.knowledgePoints, students]);

  const watchStudents = useMemo(
    () => [...students].sort((a, b) => a.predictedGrade - b.predictedGrade).slice(0, 6),
    [students]
  );

  const classQuestions = useMemo(
    () => state.questions.filter((q) => q.classId === cls.id).slice(0, 5),
    [state.questions, cls.id]
  );

  const focusedBar = bars[selectedBarIdx] || bars[bars.length - 1];
  const delta = focusedBar.score - bars[0].score;

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader framed={framed} title="班级数据" subtitle={cls.name} onBack={onBack} />

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        {/* 单一主视觉舞台：大字号均分 + Wise 极简圆角柱图 */}
        <section className="px-5 pt-4 pb-6 border-b border-[#F1F0F6]">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-[12.5px] text-[#8E8B9E]">{focusedBar.label} · 平时均分</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[38px] font-semibold tracking-tight text-[#15141E] tabular-nums leading-none">
                  {focusedBar.score}
                </span>
                <span className="text-[13px] font-medium text-[#3C8D70] tabular-nums">
                  {delta >= 0 ? `+${delta}` : delta} 较首讲
                </span>
              </div>
            </div>
          </div>

          {/* Wise 极简圆角交互柱图（动态量程对比，比例舒展） */}
          {(() => {
            const minS = Math.min(...bars.map((x) => x.score)) - 5;
            const maxS = Math.max(...bars.map((x) => x.score)) + 1;
            const span = Math.max(6, maxS - minS);
            return (
              <div className="mt-5 h-[132px] grid grid-cols-6 gap-3 items-end">
                {bars.map((b, idx) => {
                  const active = idx === selectedBarIdx;
                  const barPx = Math.round(28 + ((b.score - minS) / span) * 68);
                  return (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => setSelectedBarIdx(idx)}
                      className="h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group"
                    >
                      <span
                        className={`text-[11px] tabular-nums transition-opacity ${
                          active ? 'text-[#6355D8] font-semibold opacity-100' : 'text-[#9E9BAC] opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {b.score}
                      </span>
                      <div
                        className={`w-full rounded-[10px] transition-all duration-300 ${
                          active ? 'bg-[#6355D8]' : 'bg-[#ECEAF5] group-hover:bg-[#DDD9EE]'
                        }`}
                        style={{ height: `${barPx}px` }}
                      />
                      <span
                        className={`text-[11.5px] tabular-nums ${
                          active ? 'text-[#15141E] font-semibold' : 'text-[#9A97A8]'
                        }`}
                      >
                        {b.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </section>

        {/* 3 列发丝线基础指标条（零大圆环、零套盒） */}
        <section className="px-5 py-4 grid grid-cols-3 text-center border-b border-[#F1F0F6] divide-x divide-[#F1F0F6] tabular-nums">
          <div>
            <div className="text-[19px] font-semibold text-[#161520]">{avgCompletion}%</div>
            <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">作业完成率</div>
          </div>
          <div>
            <div className="text-[19px] font-semibold text-[#161520]">{students.length}</div>
            <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">在班人数</div>
          </div>
          <div>
            <div className="text-[19px] font-semibold text-[#161520]">{totalSubmissions}</div>
            <div className="text-[11.5px] text-[#8E8B9E] mt-0.5">累计已交</div>
          </div>
        </section>

        {/* 下划线分段：章节掌握 | 重点关注 | 高频提问 */}
        <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-3">
          {(
            [
              { key: 'mastery', label: '章节掌握' },
              { key: 'watch', label: '重点关注' },
              { key: 'doubts', label: '高频提问' },
            ] as const
          ).map((t) => {
            const active = sectionTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setSectionTab(t.key)}
                className={`relative py-3 text-[13.5px] cursor-pointer ${
                  active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-7 h-[2px] rounded-full bg-[#161520]" />
                )}
              </button>
            );
          })}
        </nav>

        {sectionTab === 'mastery' && (
          <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
            {kpMastery.map(({ kp, avg, weakCount }) => (
              <div key={kp.id} className="py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium text-[#161520]">{kp.shortLabel}</span>
                    {weakCount > 0 && (
                      <span className="ml-2 text-[12px] text-[#9A97A8] tabular-nums">{weakCount} 人薄弱</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[14px] font-semibold text-[#161520] tabular-nums">{avg}%</span>
                    <button
                      type="button"
                      onClick={() => onGoQuizForKp(kp.id)}
                      className="text-[12.5px] font-medium text-[#6355D8] cursor-pointer"
                    >
                      出题
                    </button>
                  </div>
                </div>
                <div className="h-[4px] w-full rounded-full bg-[#F1F0F6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#6355D8]"
                    style={{ width: `${avg}%` }}
                  />
                </div>
              </div>
            ))}
          </section>
        )}

        {sectionTab === 'watch' && (
          <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
            {watchStudents.map((st) => (
              <div key={st.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#F5F4F8] text-[#4E4A62] text-[13px] font-semibold flex items-center justify-center shrink-0">
                    {st.name.slice(-1)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#161520]">{st.name}</div>
                    <div className="text-[12px] text-[#8E8B9E] truncate">{st.aiDiagnosis}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[15px] font-semibold text-[#161520] tabular-nums">{st.predictedGrade}</span>
                  <button
                    type="button"
                    onClick={() => onAskAssistant(`帮我分析 ${st.name} 的薄弱环节并制定跟进建议`)}
                    className="text-[12.5px] text-[#6355D8] font-medium cursor-pointer"
                  >
                    诊断
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {sectionTab === 'doubts' && (
          <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
            {classQuestions.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#9A97A8]">本班暂无集中高频提问</div>
            ) : (
              classQuestions.map((q) => (
                <div key={q.id} className="py-3.5 space-y-1">
                  <div className="text-[14.5px] font-medium text-[#161520] leading-snug">{q.clusterTitle}</div>
                  <div className="text-[12px] text-[#8E8B9E] tabular-nums">
                    {q.questionType} · {q.upvotes} 人同问
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </div>
    </div>
  );
};

/* ==================== 3. 班级「课程资料」（与「我的资料」彻底区分：Google Classroom 教学同步流） ==================== */
export const TeacherClassMaterialsView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  resources: ResourceFile[];
  onBack: () => void;
  onOpenAddMaterial: (presetLesson?: string, presetChapter?: string) => void;
  onOpenQuizForMaterials: (mats: ResourceFile[]) => void;
  onOpenInfoMaterial: (mat: ResourceFile) => void;
  onAskAssistant: (prompt: string) => void;
}> = ({
  framed,
  cls,
  resources,
  onBack,
  onOpenAddMaterial,
  onOpenQuizForMaterials,
  onOpenInfoMaterial,
}) => {
  const [groupMode, setGroupMode] = useState<'lesson' | 'category'>('lesson');
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const groups = useMemo(() => {
    const map = new Map<string, ResourceFile[]>();
    resources.forEach((r) => {
      const k =
        groupMode === 'lesson'
          ? r.lessonTitle || r.chapter || '平时补充资料'
          : r.materialGroup || '课堂课件';
      const arr = map.get(k) || [];
      arr.push(r);
      map.set(k, arr);
    });
    return Array.from(map.entries()).map(([title, items]) => ({ title, items }));
  }, [resources, groupMode]);

  const selectedResources = useMemo(
    () => resources.filter((r) => selectedIds.includes(r.id)),
    [resources, selectedIds]
  );

  return (
    <div className="muse-subpage bg-white relative">
      <MuseSubpageHeader
        framed={framed}
        title="课程资料"
        subtitle={cls.name}
        onBack={onBack}
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMergeMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                mergeMode ? 'bg-[#6355D8] text-white' : 'bg-[#F5F4F8] text-[#282638]'
              }`}
            >
              {mergeMode ? '取消多选' : '合并出题'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAddMaterial()}
              aria-label="上传本班资料"
              className="w-8 h-8 rounded-full bg-[#181722] text-white flex items-center justify-center cursor-pointer"
            >
              <Plus size={16} />
            </button>
          </div>
        }
      />

      {/* 极简视图切换：按课次进度 | 按资料类别 */}
      <div className="px-5 border-b border-[#F1F0F6] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-6">
          {(
            [
              { key: 'lesson', label: '按课次进度' },
              { key: 'category', label: '按资料类别' },
            ] as const
          ).map((m) => {
            const active = groupMode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setGroupMode(m.key)}
                className={`relative py-2.5 text-[13.5px] cursor-pointer ${
                  active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
                }`}
              >
                {m.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]" />
                )}
              </button>
            );
          })}
        </div>
        <span className="text-[12px] text-[#9A97A8] tabular-nums">已同步 {resources.length} 份</span>
      </div>

      {/* 折叠式清爽教学目录流（零臃肿两栏数字、零重复「+上传本讲」） */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-2 pb-24 space-y-5">
        {groups.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="text-[13.5px] text-[#9A97A8]">本班尚未同步课程资料</div>
            <button
              type="button"
              onClick={() => onOpenAddMaterial()}
              className="h-9 px-5 rounded-full bg-[#181722] text-white text-[13px] font-medium cursor-pointer"
            >
              上传第一份资料
            </button>
          </div>
        ) : (
          groups.map((grp) => {
            const collapsed = !!collapsedKeys[grp.title];
            return (
              <section key={grp.title}>
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedKeys((prev) => ({ ...prev, [grp.title]: !prev[grp.title] }))
                  }
                  className="w-full py-2 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-[#6E6B7E] truncate pr-2">
                    {grp.title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#A09DAE] shrink-0 tabular-nums">
                    <span>{grp.items.length}</span>
                    <ChevronDown
                      size={14}
                      className={`transition-transform ${collapsed ? '-rotate-90' : ''}`}
                    />
                  </span>
                </button>

                {!collapsed && (
                  <div className="divide-y divide-[#F3F2F7] border-t border-[#F3F2F7]">
                    {grp.items.map((r, rIdx) => {
                      const picked = selectedIds.includes(r.id);
                      const readCount = Math.min(cls.studentCount, Math.max(18, cls.studentCount - ((rIdx * 3 + 2) % 9)));
                      return (
                        <div
                          key={r.id}
                          onClick={() => (mergeMode ? toggleSelect(r.id) : onOpenInfoMaterial(r))}
                          className="py-3.5 flex items-center gap-3 cursor-pointer active:bg-[#FAFAFC]"
                        >
                          {mergeMode && (
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                picked
                                  ? 'bg-[#6355D8] border-[#6355D8] text-white'
                                  : 'border-[#D4D1DF]'
                              }`}
                            >
                              {picked && <Check size={12} strokeWidth={2.5} />}
                            </span>
                          )}

                          <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={38} />

                          <div className="flex-1 min-w-0">
                            <div className="text-[14.5px] font-medium text-[#161520] truncate">
                              {r.name}
                            </div>
                            <div className="mt-0.5 text-[12px] text-[#9693A5] tabular-nums">
                              {getDisplayExt(r.fileType, r.attachmentName)} · {r.sizeLabel.replace(/\s+/g, '')} · {readCount}/{cls.studentCount} 已看
                            </div>
                          </div>

                          {!mergeMode && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenQuizForMaterials([r]);
                                }}
                                className="h-7 px-3 rounded-full bg-[#F5F4F8] text-[#5B4BC8] text-[12px] font-medium cursor-pointer"
                              >
                                出题
                              </button>
                              <button
                                type="button"
                                aria-label="资料操作"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenInfoMaterial(r);
                                }}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[#9693A5] cursor-pointer"
                              >
                                <MoreHorizontal size={16} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>

      {/* 多资料合并出题浮动栏 */}
      {mergeMode && (
        <div className="absolute inset-x-4 bottom-4 z-30">
          <div className="rounded-full bg-[#181722] text-white pl-5 pr-2 py-2 flex items-center justify-between gap-3 shadow-xl">
            <span className="text-[13.5px] tabular-nums">已选 {selectedResources.length} 份资料</span>
            <button
              type="button"
              disabled={selectedResources.length === 0}
              onClick={() => {
                onOpenQuizForMaterials(selectedResources);
                setMergeMode(false);
                setSelectedIds([]);
              }}
              className="h-9 px-4 rounded-full bg-white text-[#181722] text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Layers size={14} />
              <span>合并出题</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 4. 作业与批阅列表（去三层胶囊噪音，Things 3 极简发丝线清单） ==================== */
export const TeacherClassReviewListView: React.FC<{
  framed: boolean;
  cls?: ClassGroup | null;
  allClasses?: ClassGroup[];
  allStudents?: StudentProfile[];
  students: StudentProfile[];
  packages: TaskPackage[];
  onBack: () => void;
  onOpenPackageReview: (packageId: string, classId: string) => void;
  onGoCreateTask: () => void;
}> = ({
  framed,
  cls,
  allClasses = [],
  allStudents = [],
  students,
  packages,
  onBack,
  onOpenPackageReview,
  onGoCreateTask,
}) => {
  const [originFilter, setOriginFilter] = useState<'all' | TaskOrigin>('all');
  const [catFilter, setCatFilter] = useState<'全部' | TaskCategory>('全部');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const classMap = useMemo(() => new Map(allClasses.map((c) => [c.id, c])), [allClasses]);

  const filtered = useMemo(() => {
    return packages.filter((p) => {
      const pOrigin: TaskOrigin = p.taskOrigin || 'material_self';
      if (originFilter !== 'all' && pOrigin !== originFilter) return false;
      if (catFilter !== '全部' && p.category !== catFilter) return false;
      if (!cls && classFilter !== 'all' && p.classId !== classFilter) return false;
      return true;
    });
  }, [packages, originFilter, catFilter, classFilter, cls]);

  const activeFilterCount = (catFilter !== '全部' ? 1 : 0) + (!cls && classFilter !== 'all' ? 1 : 0);

  return (
    <div className="muse-subpage bg-white">
      <MuseSubpageHeader
        framed={framed}
        title="作业与批阅"
        subtitle={cls ? cls.name : undefined}
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            className={`h-8 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer ${
              activeFilterCount > 0 ? 'bg-[#181722] text-white' : 'bg-[#F5F4F8] text-[#282638]'
            }`}
          >
            <SlidersHorizontal size={12.5} />
            <span>筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        }
      />

      {/* 单层极简下划线 Tab：全部 | 课后巩固 | 资料专题 */}
      <div className="px-5 border-b border-[#F1F0F6] flex items-center gap-6 shrink-0">
        {(
          [
            { key: 'all', label: '全部任务' },
            { key: 'lesson_post', label: '课后巩固' },
            { key: 'material_self', label: '资料专题' },
          ] as const
        ).map((t) => {
          const active = originFilter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setOriginFilter(t.key)}
              className={`relative py-2.5 text-[14px] cursor-pointer ${
                active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
              }`}
            >
              {t.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#161520]" />
              )}
            </button>
          );
        })}
      </div>

      {/* 纯净发丝线任务列表（彻底告别黑/绿/紫三连药丸轰炸） */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-10 divide-y divide-[#F2F1F7]">
        {filtered.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="text-[13.5px] text-[#9A97A8]">当前筛选下暂无任务</div>
            <button
              type="button"
              onClick={onGoCreateTask}
              className="h-9 px-5 rounded-full bg-[#181722] text-white text-[13px] font-medium cursor-pointer"
            >
              去资料库出题
            </button>
          </div>
        ) : (
          filtered.map((pkg) => {
            const subs = pkg.classSubmissions || [];
            const needsCount = subs.filter((s) => s.reviewStatus === 'needs_teacher').length;
            const targetClass = classMap.get(pkg.classId);
            const classTotal =
              allStudents.length > 0
                ? allStudents.filter((s) => s.classId === pkg.classId).length || targetClass?.studentCount || students.length
                : students.length;
            const classTitle = pkg.className || targetClass?.name || cls?.name || '电气 2401 班';

            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => onOpenPackageReview(pkg.id, pkg.classId)}
                className="w-full py-4 text-left flex items-center justify-between gap-3 active:bg-[#FAFAFC] cursor-pointer transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 text-[12px] text-[#8E8B9E] tabular-nums">
                    <span>{classTitle}</span>
                    <span>·</span>
                    <span>{pkg.category}</span>
                    <span>·</span>
                    <span>{pkg.deadline} 截止</span>
                  </div>

                  <div className="text-[15.5px] font-semibold text-[#161520] truncate leading-snug">
                    {pkg.title}
                  </div>

                  <div className="flex items-center gap-3 text-[12.5px] tabular-nums">
                    <span className="text-[#7D7A8E]">
                      已交 {subs.length}/{Math.max(subs.length, classTotal)}
                    </span>
                    {needsCount > 0 ? (
                      <span className="text-[#6355D8] font-semibold inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#6355D8]" />
                        {needsCount} 份待过目
                      </span>
                    ) : (
                      <span className="text-[#3C8D70]">已批完</span>
                    )}
                  </div>
                </div>

                <ChevronRight size={15.5} className="text-[#C2BFCE] shrink-0" />
              </button>
            );
          })
        )}
      </div>

      {/* 筛选抽屉（班级 + 类型整合，界面零杂乱） */}
      {filterSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setFilterSheetOpen(false)}>
          <div className="muse-sheet-panel space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#161520]">筛选任务</span>
              <button
                type="button"
                onClick={() => {
                  setCatFilter('全部');
                  setClassFilter('all');
                }}
                className="text-[13px] text-[#6355D8] cursor-pointer"
              >
                重置
              </button>
            </div>

            {!cls && allClasses.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12.5px] text-[#8E8B9E]">授课班级</div>
                <div className="flex flex-wrap gap-2">
                  {[{ id: 'all', name: '全部班级' }, ...allClasses].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClassFilter(c.id)}
                      className={`h-8.5 px-3.5 rounded-full text-[13px] cursor-pointer ${
                        classFilter === c.id
                          ? 'bg-[#181722] text-white font-medium'
                          : 'bg-[#F5F4F8] text-[#4E4A62]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[12.5px] text-[#8E8B9E]">任务类型</div>
              <div className="flex flex-wrap gap-2">
                {(['全部', '作业', '测试', '考试'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`h-8.5 px-4 rounded-full text-[13px] cursor-pointer ${
                      catFilter === cat
                        ? 'bg-[#181722] text-white font-medium'
                        : 'bg-[#F5F4F8] text-[#4E4A62]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
            >
              确认筛选
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 5. 单份作业提交与批阅详情（Google Classroom 三分段队列，适配 35–100+ 人） ==================== */
export const TeacherPackageReviewDetailView: React.FC<{
  framed: boolean;
  cls: ClassGroup;
  pkg: TaskPackage;
  students: StudentProfile[];
  onBack: () => void;
  onOpenQuestionsPreview: () => void;
  onReviewSubmission: (
    packageId: string,
    submissionId: string,
    status: 'teacher_confirmed' | 'needs_revision',
    score?: number,
    comment?: string
  ) => void;
  onBatchConfirmAI: (packageId: string) => void;
  onTriggerNudge: (studentId: string, contextTitle?: string) => void;
}> = ({
  framed,
  cls,
  pkg,
  students,
  onBack,
  onOpenQuestionsPreview,
  onReviewSubmission,
  onBatchConfirmAI,
  onTriggerNudge,
}) => {
  const subs = pkg.classSubmissions || [];
  const needsTeacher = useMemo(() => subs.filter((s) => s.reviewStatus === 'needs_teacher'), [subs]);
  const reviewedSubs = useMemo(() => subs.filter((s) => s.reviewStatus !== 'needs_teacher'), [subs]);
  const submittedIds = useMemo(() => new Set(subs.map((s) => s.studentId)), [subs]);
  const unsubmitted = useMemo(() => students.filter((s) => !submittedIds.has(s.id)), [students, submittedIds]);

  const [tab, setTab] = useState<'pending' | 'graded' | 'missing'>(() =>
    needsTeacher.length > 0 ? 'pending' : 'graded'
  );
  const [inspectingSubId, setInspectingSubId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [nudgedIds, setNudgedIds] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  const inspectingSub = useMemo(
    () => subs.find((s) => s.id === inspectingSubId) || null,
    [subs, inspectingSubId]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  };

  if (inspectingSub) {
    return (
      <TeacherSubmissionPaperView
        framed={framed}
        pkg={pkg}
        sub={inspectingSub}
        onClose={() => setInspectingSubId(null)}
        onConfirmReview={(status, score, comment) =>
          onReviewSubmission(pkg.id, inspectingSub.id, status, score, comment)
        }
      />
    );
  }

  const qLower = query.trim().toLowerCase();
  const visibleGraded = qLower
    ? reviewedSubs.filter(
        (s) => s.studentName.toLowerCase().includes(qLower) || s.studentNo.toLowerCase().includes(qLower)
      )
    : reviewedSubs;
  const visibleMissing = qLower
    ? unsubmitted.filter(
        (s) => s.name.toLowerCase().includes(qLower) || s.studentNo.toLowerCase().includes(qLower)
      )
    : unsubmitted;

  return (
    <div className="muse-subpage bg-white relative">
      {toast && (
        <div className="fixed top-14 inset-x-8 z-50 mx-auto max-w-[260px] rounded-full bg-[#181722] text-white px-4 py-2 text-[12.5px] text-center shadow-lg">
          {toast}
        </div>
      )}

      <MuseSubpageHeader
        framed={framed}
        title="提交与批阅"
        subtitle={pkg.className || cls.name}
        onBack={onBack}
        right={
          <button
            type="button"
            onClick={onOpenQuestionsPreview}
            className="h-8 px-3 rounded-full bg-[#F5F4F8] text-[#181722] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen size={13} />
            <span>原题</span>
          </button>
        }
      />

      {/* 极简任务摘要眉栏 */}
      <section className="px-5 pt-3 pb-4 border-b border-[#F1F0F6] shrink-0">
        <h2 className="text-[17px] font-semibold text-[#161520] leading-snug">{pkg.title}</h2>
        <div className="mt-1.5 flex items-center justify-between text-[12.5px] text-[#8E8B9E] tabular-nums">
          <span>
            {pkg.category} · {pkg.deadline} 截止
          </span>
          <span>
            已交 {subs.length}/{students.length}
          </span>
        </div>
      </section>

      {/* Google Classroom 式三分段队列：待过目 | 已批改 | 未提交（35 人以上绝不堆在同一屏） */}
      <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-3 shrink-0">
        {(
          [
            { key: 'pending', label: `待过目 ${needsTeacher.length}` },
            { key: 'graded', label: `已批改 ${reviewedSubs.length}` },
            { key: 'missing', label: `未提交 ${unsubmitted.length}` },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setQuery('');
              }}
              className={`relative py-3 text-[13.5px] cursor-pointer tabular-nums ${
                active ? 'text-[#161520] font-semibold' : 'text-[#8E8B9E]'
              }`}
            >
              {t.label}
              {active && (
                <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-7 h-[2px] rounded-full bg-[#161520]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* 分段 1: 待老师过目 */}
      {tab === 'pending' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-4 pb-10 space-y-4">
          {needsTeacher.length > 0 && (
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-[#8E8B9E]">AI 识别存疑答卷</span>
              <button
                type="button"
                onClick={() => {
                  onBatchConfirmAI(pkg.id);
                  showToast('已全部采纳 AI 初审分数');
                }}
                className="text-[#6355D8] font-medium cursor-pointer"
              >
                全部采纳 AI 预评
              </button>
            </div>
          )}

          {needsTeacher.length === 0 ? (
            <div className="py-16 text-center text-[13.5px] text-[#9A97A8]">全部答卷已过目完成</div>
          ) : (
            <div className="divide-y divide-[#F2F1F7]">
              {needsTeacher.map((sub) => (
                <article key={sub.id} className="py-4 first:pt-1 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-semibold text-[#161520]">{sub.studentName}</div>
                      <div className="text-[12px] text-[#8E8B9E] tabular-nums">
                        {sub.studentNo} · {sub.submittedAt}
                      </div>
                    </div>
                    <span className="text-[16px] font-semibold text-[#6355D8] tabular-nums">
                      AI {sub.aiScore} 分
                    </span>
                  </div>

                  {sub.uncertainReason && (
                    <div className="pl-3 relative">
                      <span className="absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full bg-[#D6783C]" />
                      <p className="text-[13px] leading-[1.6] text-[#4E4A62]">{sub.uncertainReason}</p>
                    </div>
                  )}

                  {sub.attachmentImages && sub.attachmentImages.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                      {sub.attachmentImages.map((img, i) => (
                        <AfterBellExpandableImage
                          key={i}
                          layoutId={`review-pending-img-${sub.id}-${i}`}
                          src={img}
                          alt="手写答卷"
                          thumbClassName="w-[100px] h-[72px] rounded-[12px] object-cover border border-[#ECEBF2]"
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setInspectingSubId(sub.id)}
                      className="flex-1 h-9.5 rounded-full bg-[#181722] text-white text-[13px] font-medium cursor-pointer"
                    >
                      查看完整答卷
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onReviewSubmission(pkg.id, sub.id, 'teacher_confirmed', sub.aiScore);
                        showToast(`已采纳 ${sub.studentName} ${sub.aiScore} 分`);
                      }}
                      className="h-9.5 px-4 rounded-full bg-[#F5F4F8] text-[#282638] text-[13px] font-medium cursor-pointer tabular-nums"
                    >
                      采纳 {sub.aiScore} 分
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 分段 2: 已批改（支持大班搜索，单行纯净排布） */}
      {tab === 'graded' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-3 pb-10">
          <div className="h-9 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2 mb-2">
            <Search size={13.5} className="text-[#9693A5] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`搜索已批改 ${reviewedSubs.length} 份答卷…`}
              className="flex-1 bg-transparent text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
            />
          </div>

          <div className="divide-y divide-[#F3F2F7]">
            {visibleGraded.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setInspectingSubId(sub.id)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FAFAFC] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#F4F3F8] text-[#4E4A62] text-[13px] font-semibold flex items-center justify-center shrink-0">
                    {sub.studentName.slice(-1)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#161520]">{sub.studentName}</div>
                    <div className="text-[12px] text-[#9693A5] tabular-nums">{sub.studentNo}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[16px] font-semibold text-[#161520] tabular-nums">
                    {sub.teacherScore ?? sub.aiScore}
                  </span>
                  <ChevronRight size={15} className="text-[#C2BFCE]" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 分段 3: 未提交（支持一键全班提醒，同步学生消息中心） */}
      {tab === 'missing' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-3 pb-10">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex-1 h-9 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2">
              <Search size={13.5} className="text-[#9693A5] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`搜索未交 ${unsubmitted.length} 人`}
                className="flex-1 bg-transparent text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
              />
            </div>
            {unsubmitted.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = { ...nudgedIds };
                  unsubmitted.forEach((st) => {
                    onTriggerNudge(st.id, pkg.title);
                    next[st.id] = true;
                  });
                  setNudgedIds(next);
                  showToast(`已向 ${unsubmitted.length} 位同学发送提醒`);
                }}
                className="h-9 px-3.5 rounded-full bg-[#181722] text-white text-[12.5px] font-medium shrink-0 cursor-pointer"
              >
                全部提醒
              </button>
            )}
          </div>

          <div className="divide-y divide-[#F3F2F7]">
            {visibleMissing.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#9A97A8]">全班同学均已按时提交</div>
            ) : (
              visibleMissing.map((st) => {
                const done = !!nudgedIds[st.id];
                return (
                  <div key={st.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#F4F3F8] text-[#4E4A62] text-[13px] font-semibold flex items-center justify-center shrink-0">
                        {st.name.slice(-1)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium text-[#161520]">{st.name}</div>
                        <div className="text-[12px] text-[#9693A5] tabular-nums">{st.studentNo}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={done}
                      onClick={() => {
                        onTriggerNudge(st.id, pkg.title);
                        setNudgedIds((prev) => ({ ...prev, [st.id]: true }));
                        showToast(`已提醒 ${st.name}`);
                      }}
                      className={`h-8 px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                        done
                          ? 'bg-[#EEF8F4] text-[#3C8D70]'
                          : 'bg-[#F5F4F8] text-[#181722]'
                      }`}
                    >
                      <Bell size={12} />
                      <span>{done ? '已提醒' : '提醒'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
