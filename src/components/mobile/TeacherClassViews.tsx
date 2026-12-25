import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  CalendarDays,
  CheckCheck,
  Folder,
  MapPin,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  NotebookText,
  Layers,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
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
import {
  AfterBellExpandableImage,
  AfterBellParallaxStage,
  AfterBellSoundBars,
  SPRING_SNAPPY,
} from './AfterBellMotionUI';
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

  const title = topic.split(/\s*·\s*/);
  const regularScores = students.map((s) => computeStudentGradeBreakdown(s).finalRegularScore);
  const avg = regularScores.length
    ? Math.round(regularScores.reduce((sum, score) => sum + score, 0) / regularScores.length)
    : cls.avgScore;
  const completion = students.length
    ? Math.round(students.reduce((sum, s) => sum + s.taskCompletionRate, 0) / students.length)
    : cls.homeworkRate;
  const graded = packages.reduce((sum, p) => sum + (p.classSubmissions?.length || 0), 0) - needsTeacherCount;
  return (
    <div className="muse-subpage tf-page tf-hub">
      <MuseSubpageHeader framed={framed} title={cls.name} onBack={onBack} />
      <main className="tf-scroll">
        <AfterBellParallaxStage bunnyPose={isLiveHere ? 'calm' : 'greet'} className="tf-hero">
          <p>
            {isLiveHere ? (
              <>
                <AfterBellSoundBars color="#b65724" active size="sm" /> 授课中
              </>
            ) : title.length > 1 ? (
              title[0]
            ) : (
              '下节课'
            )}
          </p>
          <h1>{title.length > 1 ? title.slice(1).join(' · ') : topic}</h1>
          <div className="tf-meta">
            {schedule && (
              <span>
                <CalendarDays size={14} />
                {schedule}
              </span>
            )}
            <span>
              <MapPin size={14} />
              {cls.room}
            </span>
          </div>
          <motion.button whileTap={{ scale: 0.96 }} transition={SPRING_SNAPPY} onClick={onStartOrResumeClass}>
            <Play size={14} fill="currentColor" />
            {isLiveHere ? '回到课堂' : liveSession?.active ? '返回授课班级' : '开始上课'}
          </motion.button>
        </AfterBellParallaxStage>
        <div className="tf-shortcuts">
          <button onClick={() => onNavigate('materials')}>
            <i>
              <FolderOpen />
            </i>
            <span>课程资料</span>
            <small>{materialCount} 份</small>
          </button>
          <button onClick={() => onNavigate('recaps')}>
            <i>
              <NotebookText />
            </i>
            <span>课堂复盘</span>
            <small>{recapCount} 讲</small>
          </button>
          <button onClick={() => onNavigate('members')}>
            <i>
              <Users />
            </i>
            <span>班级成员</span>
            <small>{students.length} 人</small>
          </button>
        </div>
        <button className="tf-stack" onClick={() => onNavigate('review_list')}>
          <div>
            <h2>作业与批阅</h2>
            <p>
              {packages.length} 项作业 · 已批 {graded} 份
            </p>
          </div>
          {needsTeacherCount > 0 ? <strong>{needsTeacherCount} 份待过目</strong> : <strong>查看作业</strong>}
          <ChevronRight size={16} />
        </button>
        <button className="tf-pulse" onClick={() => onNavigate('analytics')}>
          <h2>
            班级数据 <ChevronRight size={17} />
          </h2>
          <div className="tf-hub-metrics">
            <span>
              <b>{avg}</b>平时均分
            </span>
            <span>
              <b>
                {completion}
                <small>%</small>
              </b>
              作业完成率
            </span>
            <div className="tf-spark" aria-label="平时分布">
              {[0, 60, 70, 80, 90].map((floor, i) => {
                const total = regularScores.filter(
                  (score) => score >= floor && score < [60, 70, 80, 90, 101][i]
                ).length;
                return (
                  <i
                    key={floor}
                    title={total + ' 人'}
                    style={{ height: Math.max(3, (total / Math.max(1, students.length)) * 86) + 'px' }}
                  />
                );
              })}
            </div>
          </div>
        </button>
      </main>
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
    <div className="muse-subpage tf-page tf-report">
      <MuseSubpageHeader framed={framed} title="班级数据" subtitle={cls.name} onBack={onBack} />

      <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
        <section className="tf-chart">
          <div>
            <div>
              <h2>{focusedBar.label} · 平时均分</h2>
              <b key={selectedBarIdx}>
                {focusedBar.score}
                <small> 分</small>
              </b>
            </div>
            <span>
              示意 · 较首讲 {delta > 0 ? '+' : ''}
              {delta}
            </span>
          </div>
          <figure aria-label="最近六讲平时均分示意">
            {bars.map((b, idx) => {
              const height =
                32 +
                (65 * (b.score - Math.min(...bars.map((x) => x.score)))) /
                  Math.max(1, Math.max(...bars.map((x) => x.score)) - Math.min(...bars.map((x) => x.score)));
              return (
                <button
                  key={b.label}
                  aria-pressed={idx === selectedBarIdx}
                  onClick={() => setSelectedBarIdx(idx)}
                >
                  <strong>{b.score}</strong>
                  <i style={{ height }} />
                  <span>{b.label}</span>
                </button>
              );
            })}
          </figure>
        </section>
        <section className="tf-summary">
          <span>
            <b>{avgCompletion}%</b>作业完成率
          </span>
          <span>
            <b>{students.length} 人</b>班级成员
          </span>
          <span>
            <b>{totalSubmissions} 份</b>累计提交
          </span>
        </section>
        <nav className="tf-tabs">
          {(
            [
              ['mastery', '章节掌握'],
              ['watch', '重点关注'],
              ['doubts', '高频提问'],
            ] as const
          ).map(([key, name]) => (
            <button key={key} aria-pressed={sectionTab === key} onClick={() => setSectionTab(key)}>
              {name}
            </button>
          ))}
        </nav>
        {sectionTab === 'mastery' && (
          <section className="tf-mastery">
            {kpMastery.map(({ kp, avg, weakCount }) => (
              <div key={kp.id}>
                <div>
                  <span>
                    <b>{kp.shortLabel}</b>
                    {weakCount > 0 && <small>{weakCount} 人薄弱</small>} <strong>{avg}%</strong>
                  </span>
                  <i>
                    <i style={{ width: avg + '%' }} />
                  </i>
                </div>
                <button onClick={() => onGoQuizForKp(kp.id)}>出题</button>
              </div>
            ))}
          </section>
        )}
        {sectionTab === 'watch' && (
          <section className="px-5 pt-2 divide-y divide-[#efe9de]">
            {watchStudents.map((st) => (
              <div key={st.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <i className="tg-face" data-tint={st.name.charCodeAt(0) % 4}>
                    {st.name.slice(-1)}
                  </i>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#372e29]">{st.name}</div>
                    <p className="tf-attention">{st.aiDiagnosis}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[15px] font-semibold text-[#372e29] tabular-nums">
                    {st.predictedGrade}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAskAssistant(`帮我分析 ${st.name} 的薄弱环节并制定跟进建议`)}
                    className="text-[12.5px] text-[#aa4e22] font-medium cursor-pointer"
                  >
                    诊断
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {sectionTab === 'doubts' && (
          <section className="px-5 pt-2 divide-y divide-[#efe9de]">
            {classQuestions.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#776d64]">本班暂无集中高频提问</div>
            ) : (
              classQuestions.map((q) => (
                <div key={q.id} className="tf-doubt">
                  <b>
                    {q.upvotes}
                    <small>同问</small>
                  </b>
                  <div>
                    <strong>{q.content || q.clusterTitle}</strong>
                    <small>
                      {q.clusterTitle} · {q.questionType}
                    </small>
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
}> = ({ framed, cls, resources, onBack, onOpenAddMaterial, onOpenQuizForMaterials, onOpenInfoMaterial }) => {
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
        groupMode === 'lesson' ? r.lessonTitle || r.chapter || '平时补充资料' : r.materialGroup || '课堂课件';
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
    <div className="muse-subpage tf-page tf-files relative">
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
                mergeMode ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#372e29]'
              }`}
            >
              {mergeMode ? '取消多选' : '合并出题'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAddMaterial()}
              aria-label="上传本班资料"
              className="w-8 h-8 rounded-full bg-[#ffce60] text-[#452c11] flex items-center justify-center cursor-pointer"
            >
              <Plus size={16} />
            </button>
          </div>
        }
      />

      <nav className="tf-tabs">
        <button aria-pressed={groupMode === 'lesson'} onClick={() => setGroupMode('lesson')}>
          按课次进度
        </button>
        <button aria-pressed={groupMode === 'category'} onClick={() => setGroupMode('category')}>
          按资料类别
        </button>
      </nav>
      <main className="tf-scroll">
        <div className="tf-flex tf-filemark">
          <span>已同步 {resources.length} 份</span>
          {groups.length > 1 && (
            <button
              onClick={() => {
                const allClosed = groups.every((g) => collapsedKeys[g.title]);
                setCollapsedKeys(Object.fromEntries(groups.map((g) => [g.title, !allClosed])));
              }}
            >
              {groups.every((g) => collapsedKeys[g.title]) ? '全部展开' : '全部收起'}
            </button>
          )}
        </div>
        {!groups.length ? (
          <div className="tf-empty">
            本班还没有资料<button onClick={() => onOpenAddMaterial()}>上传第一份资料</button>
          </div>
        ) : (
          groups.map((grp) => {
            const collapsed = !!collapsedKeys[grp.title];
            return (
              <section key={grp.title} className="tf-directory">
                <button
                  aria-expanded={!collapsed}
                  onClick={() => setCollapsedKeys((prev) => ({ ...prev, [grp.title]: !prev[grp.title] }))}
                >
                  <Folder size={20} strokeWidth={1.85} />
                  <b>{grp.title}</b>
                  <span>{grp.items.length}</span>
                  <ChevronDown size={17} />
                </button>
                {!collapsed && (
                  <div>
                    {grp.items.map((r, rIdx) => {
                      const picked = selectedIds.includes(r.id);
                      const readCount = Math.min(
                        cls.studentCount,
                        Math.max(18, cls.studentCount - ((rIdx * 3 + 2) % 9))
                      );
                      return (
                        <div className="tf-doc" key={r.id}>
                          <button onClick={() => (mergeMode ? toggleSelect(r.id) : onOpenInfoMaterial(r))}>
                            {mergeMode && <i data-checked={picked}>{picked && <Check size={14} />}</i>}
                            <MuseFileTypeIcon
                              fileType={r.fileType}
                              attachmentName={r.attachmentName}
                              size={35}
                            />
                            <span>
                              <b>{r.name}</b>
                              <small>
                                {getDisplayExt(r.fileType, r.attachmentName)} ·{' '}
                                {r.sizeLabel.replace(/\s+/g, '')} · {readCount}/{cls.studentCount}{' '}
                                已看（示意）
                              </small>
                            </span>
                          </button>
                          {!mergeMode && (
                            <>
                              <button className="tf-cut" onClick={() => onOpenQuizForMaterials([r])}>
                                出题
                              </button>
                              <button
                                className="tf-more"
                                aria-label="资料操作"
                                onClick={() => onOpenInfoMaterial(r)}
                              >
                                <MoreHorizontal size={18} />
                              </button>
                            </>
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
      </main>
      {/* 多资料合并出题浮动栏 */}
      {mergeMode && (
        <div className="absolute inset-x-4 bottom-4 z-30">
          <div className="rounded-full bg-[#493629] text-white pl-5 pr-2 py-2 flex items-center justify-between gap-3 shadow-xl">
            <span className="text-[13.5px] tabular-nums">已选 {selectedResources.length} 份资料</span>
            <button
              type="button"
              disabled={selectedResources.length === 0}
              onClick={() => {
                onOpenQuizForMaterials(selectedResources);
                setMergeMode(false);
                setSelectedIds([]);
              }}
              className="h-9 px-4 rounded-full bg-white text-[#372e29] text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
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
    <div className="muse-subpage tf-page tf-review">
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
              activeFilterCount > 0 ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#372e29]'
            }`}
          >
            <SlidersHorizontal size={12.5} />
            <span>筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        }
      />

      <nav className="tf-tabs">
        {(
          [
            ['all', '全部任务'],
            ['lesson_post', '课后巩固'],
            ['material_self', '资料专题'],
          ] as const
        ).map(([id, title]) => (
          <button key={id} aria-pressed={originFilter === id} onClick={() => setOriginFilter(id)}>
            {title}
          </button>
        ))}
      </nav>
      {/* 纯净发丝线任务列表（彻底告别黑/绿/紫三连药丸轰炸） */}
      <div className="tf-scroll">
        <div className="tf-deskline">
          <div>
            <b>
              {filtered.reduce(
                (n, p) =>
                  n + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
                0
              )}
            </b>{' '}
            份待过目
          </div>
          <button onClick={onGoCreateTask}>
            <Plus size={15} />
            去出题
          </button>
        </div>
        {filtered.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="text-[13.5px] text-[#776d64]">当前筛选下暂无任务</div>
            <button
              type="button"
              onClick={onGoCreateTask}
              className="h-9 px-5 rounded-full bg-[#ffce60] text-[#452c11] text-[13px] font-medium cursor-pointer"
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
                ? allStudents.filter((s) => s.classId === pkg.classId).length ||
                  targetClass?.studentCount ||
                  students.length
                : students.length;
            const classTitle = pkg.className || targetClass?.name || cls?.name || '当前班级';
            const total = Math.max(subs.length, classTotal);
            return (
              <button
                className="tf-work"
                key={pkg.id}
                onClick={() => onOpenPackageReview(pkg.id, pkg.classId)}
              >
                <div
                  className="tf-deliver"
                  style={
                    {
                      '--percent': Math.round((subs.length / Math.max(1, total)) * 100) + '%',
                    } as React.CSSProperties
                  }
                >
                  <b>{subs.length}</b>
                  <span>共{total}人</span>
                </div>
                <div>
                  <span>
                    {classTitle} · {pkg.category}
                  </span>
                  <strong>{pkg.title}</strong>
                  <time>{pkg.deadline} 截止</time>
                  <p>
                    {Math.max(0, total - subs.length)} 人未交{' '}
                    <b data-focus={needsCount > 0}>
                      {needsCount ? needsCount + ' 份待过目' : subs.length ? '已批完' : '尚未提交'}
                    </b>
                  </p>
                </div>
                <ChevronRight size={17} />
              </button>
            );
          })
        )}
      </div>

      {/* 筛选抽屉（班级 + 类型整合，界面零杂乱） */}
      {filterSheetOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setFilterSheetOpen(false)}>
          <div
            className="muse-sheet-panel tf-drawer tf-filter space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#372e29]">筛选任务</span>
              <button
                type="button"
                onClick={() => {
                  setCatFilter('全部');
                  setClassFilter('all');
                }}
                className="text-[13px] text-[#aa4e22] cursor-pointer"
              >
                重置
              </button>
            </div>

            {!cls && allClasses.length > 0 && (
              <div className="space-y-2">
                <div className="text-[12.5px] text-[#776d64]">授课班级</div>
                <div className="flex flex-wrap gap-2">
                  {[{ id: 'all', name: '全部班级' }, ...allClasses].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClassFilter(c.id)}
                      className={`h-8.5 px-3.5 rounded-full text-[13px] cursor-pointer ${
                        classFilter === c.id
                          ? 'bg-[#ffce60] text-[#452c11] font-medium'
                          : 'bg-[#f6f2eb] text-[#554a41]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[12.5px] text-[#776d64]">任务类型</div>
              <div className="flex flex-wrap gap-2">
                {(['全部', '作业', '测试', '考试'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`h-8.5 px-4 rounded-full text-[13px] cursor-pointer ${
                      catFilter === cat
                        ? 'bg-[#ffce60] text-[#452c11] font-medium'
                        : 'bg-[#f6f2eb] text-[#554a41]'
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
              className="w-full h-11 rounded-full bg-[#ffce60] text-[#452c11] text-[14px] font-medium cursor-pointer"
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
  ) => boolean;
  onBatchConfirmAI: (packageId: string) => boolean;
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
  const unsubmitted = useMemo(
    () => students.filter((s) => !submittedIds.has(s.id)),
    [students, submittedIds]
  );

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
        onConfirmReview={(status, score, comment) => {
          if (!onReviewSubmission(pkg.id, inspectingSub.id, status, score, comment)) return false;
          showToast(
            inspectingSub.studentName +
              (status === 'teacher_confirmed' ? ' · 已批阅 ' + score + ' 分' : ' · 已退回订正')
          );
          return true;
        }}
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
    <div className="muse-subpage tf-page tf-queue relative">
      {toast && (
        <div className="fixed top-14 inset-x-8 z-50 mx-auto max-w-[260px] rounded-full bg-[#ffce60] text-[#452c11] px-4 py-2 text-[12.5px] text-center shadow-lg">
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
            className="h-8 px-3 rounded-full bg-[#f6f2eb] text-[#372e29] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen size={13} />
            <span>原题</span>
          </button>
        }
      />

      <section className="tf-queue-info">
        <div>
          <time>
            {pkg.category} · {pkg.deadline} 截止
          </time>
          <h2>{pkg.title}</h2>
        </div>
        <div>
          <b>
            {subs.length}
            <small> / {students.length}</small>
          </b>
          已交
        </div>
      </section>
      <nav className="tf-tabs">
        {(
          [
            ['pending', '待过目', needsTeacher.length],
            ['graded', '已批改', reviewedSubs.length],
            ['missing', '未提交', unsubmitted.length],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setQuery('');
            }}
          >
            {label} {count}
          </button>
        ))}
      </nav>
      {/* 分段 1: 待老师过目 */}
      {tab === 'pending' && (
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-4 pb-10 space-y-4">
          {needsTeacher.length > 0 && (
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-[#776d64]">AI 初审存疑</span>
              <button
                type="button"
                onClick={() => {
                  showToast(onBatchConfirmAI(pkg.id) ? '已全部采纳 AI 初审分数' : '未能保存，请重试');
                }}
                className="text-[#aa4e22] font-medium cursor-pointer"
              >
                全部采纳 AI 预评
              </button>
            </div>
          )}

          {needsTeacher.length === 0 ? (
            <div className="tf-review-done">
              <i>
                <CheckCheck size={31} />
              </i>
              <h2>已完成复核</h2>
              <p>
                {reviewedSubs.length} 份已批改 · {unsubmitted.length} 人未提交
              </p>
              <button onClick={() => setTab('graded')}>
                查看已批答卷
                <ChevronRight size={15} />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#efe9de]">
              {needsTeacher.map((sub) => (
                <article key={sub.id} className="tf-pending">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-semibold text-[#372e29]">{sub.studentName}</div>
                      <div className="text-[12px] text-[#776d64] tabular-nums">
                        {sub.studentNo} · {sub.submittedAt}
                      </div>
                    </div>
                    <span className="text-[16px] font-semibold text-[#aa4e22] tabular-nums">
                      <b className="tf-score">{sub.aiScore}</b> 分
                    </span>
                  </div>

                  {sub.uncertainReason && (
                    <div className="tf-callout">
                      <span className="absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full bg-[#D6783C]" />
                      <p className="text-[13px] leading-[1.6] text-[#554a41]">{sub.uncertainReason}</p>
                    </div>
                  )}

                  {!!(sub.questionImages ? Object.values(sub.questionImages).flat() : sub.attachmentImages)?.length && (
                    <div className="tf-notepaper">
                      {(sub.questionImages ? Object.values(sub.questionImages).flat() : sub.attachmentImages)?.map((img, i) => (
                        <AfterBellExpandableImage
                          key={i}
                          layoutId={`review-pending-img-${sub.id}-${i}`}
                          src={img}
                          alt="手写答卷"
                          thumbClassName="w-[168px] h-[103px] rounded-[9px] object-cover border border-[#e2d7c6]"
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setInspectingSubId(sub.id)}
                      className="flex-1 h-9.5 rounded-full bg-[#ffce60] text-[#452c11] text-[13px] font-medium cursor-pointer"
                    >
                      查看完整答卷
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        showToast(onReviewSubmission(pkg.id, sub.id, 'teacher_confirmed', sub.aiScore)
                          ? `已采纳 ${sub.studentName} ${sub.aiScore} 分` : '未能保存，请重试');
                      }}
                      className="h-9.5 px-4 rounded-full bg-[#f6f2eb] text-[#372e29] text-[13px] font-medium cursor-pointer tabular-nums"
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
          <div className="h-9 px-3.5 rounded-full bg-[#f6f2eb] flex items-center gap-2 mb-2">
            <Search size={13.5} className="text-[#776d64] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`搜索已批改 ${reviewedSubs.length} 份答卷…`}
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[#372e29] placeholder:text-[#8a8176] outline-none"
            />
          </div>

          <div className="divide-y divide-[#efe9de]">
            {visibleGraded.length === 0 && (
              <div className="tf-empty">{query.trim() ? '没有匹配的答卷' : '还没有已批答卷'}</div>
            )}
            {visibleGraded.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setInspectingSubId(sub.id)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#FAFAFC] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <i className="tg-face" data-tint={sub.studentName.charCodeAt(0) % 4}>
                    {sub.studentName.slice(-1)}
                  </i>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#372e29]">{sub.studentName}</div>
                    <div className="text-[12px] text-[#776d64] tabular-nums">{sub.studentNo}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <small className="tf-grade-status" data-state={sub.reviewStatus}>
                    {sub.reviewStatus === 'teacher_confirmed'
                      ? '已复核'
                      : sub.reviewStatus === 'needs_revision'
                        ? '已退回'
                        : 'AI 初审'}
                  </small>
                  <span className="text-[16px] font-semibold text-[#372e29] tabular-nums">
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
            <div className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#f6f2eb] flex items-center gap-2">
              <Search size={13.5} className="text-[#776d64] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`搜索未交 ${unsubmitted.length} 人`}
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[#372e29] placeholder:text-[#8a8176] outline-none"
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
                className="h-9 px-3.5 rounded-full bg-[#ffce60] text-[#452c11] text-[12.5px] font-medium shrink-0 cursor-pointer"
              >
                全部提醒
              </button>
            )}
          </div>

          <div className="divide-y divide-[#efe9de]">
            {visibleMissing.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#776d64]">
                {query.trim() ? '没有匹配的学生' : '全班均已提交'}
              </div>
            ) : (
              visibleMissing.map((st) => {
                const done = !!nudgedIds[st.id];
                return (
                  <div key={st.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <i className="tg-face" data-tint={st.name.charCodeAt(0) % 4}>
                        {st.name.slice(-1)}
                      </i>
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium text-[#372e29]">{st.name}</div>
                        <div className="text-[12px] text-[#776d64] tabular-nums">{st.studentNo}</div>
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
                        done ? 'bg-[#e2f0ff] text-[#38648c]' : 'bg-[#f6f2eb] text-[#372e29]'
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
