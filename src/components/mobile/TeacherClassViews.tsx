import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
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
import { BunnyIcon } from '../assistant/Bunny';
import { MuseSubpageHeader } from './MobileHomeChrome';
import {
  SoftBellIcon,
  SoftCalendarIcon,
  SoftChartIcon,
  SoftCheckIcon,
  SoftChevronIcon,
  SoftFolderIcon,
  SoftGridIcon,
  SoftInfoIcon,
  SoftLayersIcon,
  SoftListIcon,
  SoftPlayIcon,
  SoftPlusIcon,
  SoftQuizPenIcon,
  SoftSheetCirclesIcon,
  SoftTaskIcon,
  SoftUsersIcon,
} from './MuseIcons';
import {
  AfterBellArcGauge,
  AfterBellCollisionBubbles,
  AfterBellEmptyState,
  AfterBellExpandableImage,
  AfterBellFolderStack,
  AfterBellParallaxStage,
  AfterBellSegmentedTabs,
  AfterBellSoundBars,
  AfterBellTrendCurve,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  TrendPoint,
} from './AfterBellMotionUI';
import { AfterBellChapterMaterials } from './AfterBellChapterMaterials';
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

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

function parseLessonParts(nextLesson: string): { topic: string; schedule: string } {
  if (nextLesson.includes('·')) {
    const [schedule, ...rest] = nextLesson.split('·');
    return { topic: rest.join('·').trim(), schedule: schedule.trim() };
  }
  return { topic: nextLesson, schedule: '' };
}

function getOriginLabel(origin?: TaskOrigin): string {
  return origin === 'lesson_post' ? '课后巩固' : '资料专题';
}

/* ==================== 1. 班级主页（三层视差舞台卡 + 6 大核心模块独立入口） ==================== */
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

  const tiles: {
    key: TeacherClassSubpage;
    title: string;
    badge?: string;
    badgeAccent?: boolean;
    icon: React.ReactNode;
    iconBg: string;
    iconColor: string;
    glow: string;
  }[] = [
    {
      key: 'analytics',
      title: '班级数据',
      icon: <SoftChartIcon size={20} />,
      iconBg: '#f1ecfc',
      iconColor: '#6750b8',
      glow: 'rgba(130, 108, 224, 0.16)',
    },
    {
      key: 'materials',
      title: '课程资料',
      badge: materialCount > 0 ? `${materialCount} 份` : '上传',
      icon: <SoftFolderIcon size={20} />,
      iconBg: '#fbf0e5',
      iconColor: '#b96d34',
      glow: 'rgba(222, 148, 92, 0.17)',
    },
    {
      key: 'review_list',
      title: '作业与批阅',
      badge: needsTeacherCount > 0 ? `${needsTeacherCount} 待过目` : undefined,
      badgeAccent: needsTeacherCount > 0,
      icon: <SoftTaskIcon size={20} />,
      iconBg: '#f2eefb',
      iconColor: '#5c49ab',
      glow: 'rgba(116, 98, 214, 0.16)',
    },
    {
      key: 'recaps',
      title: '课堂复盘',
      badge: recapCount > 0 ? `${recapCount} 讲` : undefined,
      icon: <SoftCalendarIcon size={19} />,
      iconBg: '#eef3fa',
      iconColor: '#3f629e',
      glow: 'rgba(84, 128, 198, 0.15)',
    },
    {
      key: 'performance',
      title: '表现档案',
      icon: <SoftSheetCirclesIcon size={19} />,
      iconBg: '#faf0ec',
      iconColor: '#b85c3a',
      glow: 'rgba(208, 118, 84, 0.16)',
    },
    {
      key: 'members',
      title: '班级成员',
      badge: `${students.length} 人`,
      icon: <SoftUsersIcon size={20} />,
      iconBg: '#eef4f2',
      iconColor: '#3d7263',
      glow: 'rgba(84, 152, 134, 0.16)',
    },
  ];

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title={cls.name}
        subtitle={`${students.length} 人 · ${cls.room}`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6 space-y-3.5 no-scrollbar">
        <AfterBellParallaxStage bunnyPose={isLiveHere ? 'calm' : 'greet'}>
          <div className="pr-14">
            {isLiveHere && (
              <span className="inline-flex items-center gap-1.5 h-6.5 px-2.5 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[11.5px] font-medium text-[#ffdfc7] mb-1">
                <AfterBellSoundBars color="#ffdfc7" size="sm" />
                <span>授课中</span>
              </span>
            )}
            <h2 className="text-[21px] font-semibold tracking-tight leading-[1.32]">{topic}</h2>
          </div>

          <div className="mt-2 flex items-center gap-2 text-[13.5px] text-white/78">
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
            className="mt-4.5 w-full h-11.5 rounded-full bg-white text-[#231f2e] text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.45)] cursor-pointer"
          >
            {isLiveHere ? (
              <>
                <AfterBellSoundBars color="#6e5ae6" size="sm" />
                <span>回到课堂互动</span>
              </>
            ) : (
              <>
                <SoftPlayIcon size={15} />
                <span>开始上课</span>
              </>
            )}
          </motion.button>
        </AfterBellParallaxStage>

        <section className="grid grid-cols-2 gap-2.5">
          {tiles.map((item, idx) => (
            <motion.button
              key={item.key}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_GENTLE, delay: 0.03 * (idx + 1) }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onNavigate(item.key)}
              className="relative overflow-hidden rounded-[22px] bg-white border border-[#eae6f2] p-4 min-h-[104px] flex flex-col justify-between text-left cursor-pointer shadow-[0_10px_24px_-20px_rgba(48,38,88,0.2)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-5 -bottom-5 w-18 h-18 rounded-full blur-xl"
                style={{ background: item.glow }}
              />
              <div className="flex items-start justify-between gap-2">
                <span
                  className="w-10 h-10 rounded-[14px] grid place-items-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  style={{ background: item.iconBg, color: item.iconColor }}
                >
                  {item.icon}
                </span>
                {item.badge && (
                  <span
                    className={`h-5.5 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center tabular-nums ${
                      item.badgeAccent
                        ? 'bg-[#6855b5] text-white shadow-[0_4px_10px_-4px_rgba(104,85,181,0.5)]'
                        : 'bg-[#f4f3f7] text-[#6e697a]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <div className="relative z-10 text-[15.5px] font-semibold text-[#1d1b24] tracking-tight">
                {item.title}
              </div>
            </motion.button>
          ))}
        </section>
      </div>
    </div>
  );
};

/* ==================== 2. 班级数据独立页 ==================== */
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

  const trendPoints: TrendPoint[] = useMemo(
    () => [
      { label: '第1讲', score: Math.max(66, avgScore - 9), rate: Math.max(72, avgCompletion - 10) },
      { label: '第2讲', score: Math.max(68, avgScore - 6), rate: Math.max(74, avgCompletion - 7) },
      { label: '第3讲', score: Math.max(70, avgScore - 7), rate: Math.max(78, avgCompletion - 5) },
      { label: '第4讲', score: Math.max(72, avgScore - 3), rate: Math.max(80, avgCompletion - 3) },
      { label: '第5讲', score: Math.max(74, avgScore - 1), rate: Math.max(82, avgCompletion - 1) },
      { label: '本讲', score: avgScore, rate: avgCompletion },
    ],
    [avgScore, avgCompletion]
  );

  const [selectedIdx, setSelectedIdx] = useState(5);
  const activePoint = trendPoints[selectedIdx] || trendPoints[trendPoints.length - 1];

  const kpMastery = useMemo(() => {
    return state.knowledgePoints
      .map((kp) => {
        const scores = students.map((s) => s.mastery[kp.id] ?? 75);
        const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 75;
        const wrongCount = students.filter((s) => s.wrongKpIds.includes(kp.id)).length;
        return { kp, avg, wrongCount };
      })
      .sort((a, b) => a.avg - b.avg);
  }, [state.knowledgePoints, students]);

  const classQuestions = useMemo(
    () =>
      state.questions
        .filter((q) => q.classId === cls.id)
        .sort((a, b) => b.upvotes - a.upvotes)
        .slice(0, 4),
    [state.questions, cls.id]
  );

  const watchStudents = useMemo(
    () => [...students].sort((a, b) => a.predictedGrade - b.predictedGrade).slice(0, 5),
    [students]
  );

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="班级数据"
        subtitle={`${cls.name} · ${students.length} 人`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-6 space-y-4 no-scrollbar">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_GENTLE}
          className="rounded-[26px] bg-white border border-[#eae6f2] p-5 shadow-[0_12px_28px_-22px_rgba(52,40,96,0.16)]"
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="text-[12px] font-medium text-[#8d8898]">{activePoint.label}走势</div>
              <div className="mt-1 flex items-baseline gap-2">
                <motion.span
                  key={activePoint.score}
                  initial={{ y: -4, opacity: 0.4 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={SPRING_SNAPPY}
                  className="text-[32px] font-bold tracking-tight leading-none bg-clip-text text-transparent tabular-nums"
                  style={{
                    backgroundImage: 'linear-gradient(135deg, #1d192b 0%, #6855b5 75%, #c97a53 100%)',
                  }}
                >
                  {activePoint.score}
                </motion.span>
                <span className="text-[13px] text-[#7b7688] tabular-nums">
                  分 · 提交 {activePoint.rate}%
                </span>
              </div>
            </div>
            <span className="h-7 px-3 rounded-full bg-[#f3effc] text-[12px] font-semibold text-[#6855b5] inline-flex items-center tabular-nums">
              已交 {totalSubmissions} 份
            </span>
          </div>

          <AfterBellTrendCurve
            points={trendPoints}
            selectedIndex={selectedIdx}
            onSelect={setSelectedIdx}
          />
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_GENTLE, delay: 0.05 }}
          className="grid grid-cols-2 gap-3"
        >
          <div className="relative overflow-hidden rounded-[24px] bg-white/82 backdrop-blur-lg border border-white py-4 px-3 flex flex-col items-center justify-center shadow-[0_10px_24px_-18px_rgba(68,52,136,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]">
            <AfterBellArcGauge
              value={avgScore}
              unit="分"
              label="平时总评均分"
              accent="#6e5ae6"
              track="#efeaf9"
            />
          </div>
          <div className="relative overflow-hidden rounded-[24px] bg-white/82 backdrop-blur-lg border border-white py-4 px-3 flex flex-col items-center justify-center shadow-[0_10px_24px_-18px_rgba(168,96,56,0.16),inset_0_1px_0_rgba(255,255,255,0.95)]">
            <AfterBellArcGauge
              value={avgCompletion}
              unit="%"
              label="作业完成率"
              accent="#d98562"
              track="#faeee8"
            />
          </div>
        </motion.section>

        <AfterBellFolderStack
          folders={[
            {
              key: 'mastery',
              code: '01',
              label: '掌握度',
              badge: `${kpMastery.length}项`,
              tint: '#f3effc',
              content: (
                <div className="space-y-4">
                  {kpMastery.map(({ kp, avg, wrongCount }, idx) => (
                    <div key={kp.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[14px]">
                        <span className="font-medium text-[#1d1b24] truncate">
                          {kp.shortLabel}
                          {wrongCount > 0 && (
                            <span className="text-[12px] font-normal text-[#9690a3] ml-1.5 tabular-nums">
                              {wrongCount} 人薄弱
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-[#4a4556] font-semibold tabular-nums">{avg}%</span>
                          <button
                            type="button"
                            onClick={() => onGoQuizForKp(kp.id)}
                            className="h-6.5 px-2.5 rounded-full bg-[#f2eefc] text-[12px] text-[#6855b5] font-semibold cursor-pointer"
                          >
                            出题
                          </button>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-[#f2eff8] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${avg}%` }}
                          transition={{ duration: 0.65, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            background:
                              avg < 75
                                ? 'linear-gradient(90deg, #6e5ae6 0%, #9f8ef2 100%)'
                                : 'linear-gradient(90deg, #a699e8 0%, #cbbef6 100%)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ),
            },
            {
              key: 'watch',
              code: '02',
              label: '重点关注',
              badge: `${watchStudents.length}人`,
              tint: '#fbf1e8',
              content: (
                <div className="divide-y divide-[#f2eff6]">
                  {watchStudents.map((st) => (
                    <div key={st.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7.5 h-7.5 rounded-full bg-[#f2eefb] text-[#6855b5] text-[12.5px] font-semibold grid place-items-center">
                            {st.name.slice(-1)}
                          </span>
                          <span className="text-[15px] font-semibold text-[#1d1b24]">{st.name}</span>
                          <span className="text-[12px] text-[#8d8898] tabular-nums">{st.studentNo}</span>
                        </div>
                        <span className="h-6 px-2.5 rounded-full bg-[#fdf0e6] text-[#b45722] text-[12px] font-semibold inline-flex items-center tabular-nums">
                          {st.predictedGrade} 分
                        </span>
                      </div>
                      <p className="text-[13px] text-[#656072] leading-[1.58]">{st.aiDiagnosis}</p>
                    </div>
                  ))}
                </div>
              ),
            },
            {
              key: 'questions',
              code: '03',
              label: '高频提问',
              badge: `${classQuestions.length}条`,
              tint: '#edf3f8',
              content:
                classQuestions.length === 0 ? (
                  <AfterBellEmptyState title="本班暂无积压高频提问" pose="smile" />
                ) : (
                  <div className="space-y-3.5">
                    <div className="divide-y divide-[#f2eff6]">
                      {classQuestions.map((q) => (
                        <div key={q.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                          <span className="text-[14px] text-[#282433] leading-snug">{q.clusterTitle}</span>
                          <span className="h-6 px-2 rounded-full bg-[#f4f2f8] text-[11.5px] font-medium text-[#6e697d] inline-flex items-center shrink-0 tabular-nums">
                            {q.upvotes} 人
                          </span>
                        </div>
                      ))}
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() =>
                        onAskAssistant(
                          `结合${cls.name}的薄弱知识点（${kpMastery
                            .slice(0, 2)
                            .map((k) => k.kp.title)
                            .join('、')}）和高频提问，帮我生成下节课 10 分钟复讲提纲`
                        )
                      }
                      className="muse-soft-btn w-full h-10.5"
                    >
                      <BunnyIcon size={18} strokeWidth={2} />
                      <span>让小铃生成下节复讲提纲</span>
                    </motion.button>
                  </div>
                ),
            },
          ]}
        />
      </div>
    </div>
  );
};

/* ==================== 3. 资料与多资料合并出题 ==================== */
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
  onAskAssistant,
}) => {
  const [mergeMode, setMergeMode] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'chapter' | 'bento'>('chapter');
  const [focusedId, setFocusedId] = useState<string | null>(() => resources[0]?.id ?? null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedResources = resources.filter((r) => selectedIds.includes(r.id));
  const focusedMat = resources.find((r) => r.id === focusedId) || null;

  const bubbleItems = useMemo(
    () =>
      resources.slice(0, 6).map((r, i) => ({
        id: r.id,
        label: r.name.slice(0, 6),
        sub: getDisplayExt(r.fileType),
        weight: i % 3 === 0 ? 0.85 : i % 3 === 1 ? 0.5 : 0.25,
      })),
    [resources]
  );

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="课程资料"
        subtitle={`${cls.name} · 按课次同步学生端`}
        onBack={onBack}
        rightSlot={
          <div className="flex items-center gap-1.5">
            {!mergeMode && (
              <button
                type="button"
                aria-label={layoutMode === 'chapter' ? '切换双列展格' : '切换课次吸顶流'}
                onClick={() => setLayoutMode((m) => (m === 'chapter' ? 'bento' : 'chapter'))}
                className="w-8.5 h-8.5 rounded-full bg-white border border-[#ece9f2] grid place-items-center text-[#3a3546] cursor-pointer"
              >
                {layoutMode === 'chapter' ? <SoftGridIcon size={16} /> : <SoftListIcon size={17} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMergeMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`h-8.5 px-3 rounded-full text-[12.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                mergeMode ? 'bg-[#6855b5] text-white' : 'bg-[#f3f1f8] text-[#2c2838]'
              }`}
            >
              {mergeMode ? '取消合并' : '合并出题'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAddMaterial()}
              className="h-8.5 px-3 rounded-full bg-[#23202a] text-white text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <SoftPlusIcon size={14} />
              <span>上传资料</span>
            </button>
          </div>
        }
      />

      <div className="flex-1 overflow-y-auto no-scrollbar relative">
        {mergeMode ? (
          <div className="px-4 pt-2 pb-28 space-y-3.5">
            <AfterBellCollisionBubbles
              items={bubbleItems}
              selectedIds={selectedIds}
              onToggle={toggleSelect}
              hint="点选或拖动资料圆泡碰撞组合 · 也可点下方列表"
            />

            <div className="rounded-[22px] bg-white border border-[#eae6f2] divide-y divide-[#f2eff6] overflow-hidden">
              {resources.map((res) => {
                const orderNum = selectedIds.indexOf(res.id) + 1;
                const isPicked = orderNum > 0;
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => toggleSelect(res.id)}
                    className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isPicked ? 'bg-[#f4f0fc]' : 'hover:bg-[#f8f7fb]'
                    }`}
                  >
                    <span
                      className="w-6.5 h-6.5 rounded-full text-[12px] font-semibold grid place-items-center shrink-0 transition-all tabular-nums"
                      style={
                        isPicked
                          ? { background: '#6855b5', color: '#ffffff' }
                          : { border: '1.5px solid #d4d0db', color: 'transparent' }
                      }
                    >
                      {isPicked ? orderNum : ''}
                    </span>
                    <MuseFileTypeIcon fileType={res.fileType} size={30} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-medium text-[#1d1b24] truncate">{res.name}</div>
                      <div className="text-[12px] text-[#8d8898]">
                        {res.chapter} · {getDisplayExt(res.fileType)} · {compactSize(res.sizeLabel)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <AfterBellChapterMaterials
            resources={resources}
            mode={layoutMode}
            selectedId={focusedId}
            onSelect={setFocusedId}
            role="teacher"
            onQuiz={(res) => onOpenQuizForMaterials([res])}
            onAskBunny={(res) => onAskAssistant(`结合《${res.name}》为${cls.name}梳理课后复习建议`)}
            onOpenInfo={onOpenInfoMaterial}
            onUploadForLesson={(lessonTitle, chapter) => onOpenAddMaterial(lessonTitle, chapter)}
          />
        )}
      </div>

      {mergeMode ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-30">
          <motion.div
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={SPRING_SNAPPY}
            className="pointer-events-auto rounded-full bg-white/86 backdrop-blur-xl border border-white pl-4 pr-2.5 py-2 flex items-center justify-between gap-3 shadow-[0_16px_34px_-12px_rgba(44,32,92,0.26),inset_0_1px_0_rgba(255,255,255,0.95)]"
          >
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[#1d1b24]">
                已选 {selectedResources.length} 份资料
              </div>
              {selectedResources.length > 0 && (
                <div className="text-[11px] text-[#857f94] truncate max-w-[165px]">
                  {selectedResources.map((r) => r.name).join('、')}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={selectedResources.length === 0}
              onClick={() => {
                onOpenQuizForMaterials(selectedResources);
                setMergeMode(false);
                setSelectedIds([]);
              }}
              className="muse-pill-dark h-10 px-4.5 text-[13.5px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <SoftLayersIcon size={15} />
              <span>生成综合题</span>
            </button>
          </motion.div>
        </div>
      ) : (
        layoutMode === 'chapter' &&
        focusedMat && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-30">
            <motion.div
              key={focusedMat.id}
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={SPRING_SNAPPY}
              className="pointer-events-auto rounded-full bg-white/86 backdrop-blur-xl border border-white px-3 py-2 flex items-center justify-between gap-2 shadow-[0_16px_34px_-12px_rgba(44,32,92,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]"
            >
              <div className="flex items-center gap-1.5 min-w-0 pl-1.5">
                <MuseFileTypeIcon fileType={focusedMat.fileType} size={24} />
                <span className="text-[13px] font-semibold text-[#1d1b24] truncate max-w-[122px]">
                  {focusedMat.name}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onAskAssistant(`结合《${focusedMat.name}》为${cls.name}梳理课后复习建议`)
                  }
                  className="h-9 px-3 rounded-full bg-[#f1ecfc] text-[#5e49bd] text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <BunnyIcon size={16} strokeWidth={2} />
                  <span>小铃</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenQuizForMaterials([focusedMat])}
                  className="h-9 px-3.5 rounded-full bg-[#231f2e] text-white text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <SoftQuizPenIcon size={15} />
                  <span>出题</span>
                </button>
                <button
                  type="button"
                  aria-label="资料详情"
                  onClick={() => onOpenInfoMaterial(focusedMat)}
                  className="w-8.5 h-8.5 rounded-full bg-[#f4f3f8] text-[#585366] grid place-items-center cursor-pointer"
                >
                  <SoftInfoIcon size={16} />
                </button>
              </div>
            </motion.div>
          </div>
        )
      )}
    </div>
  );
};

/* ==================== 4. 作业与批阅列表（标注某某班级 + 区分「课后巩固」与「资料专题」 + 零废话） ==================== */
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

  const classMap = useMemo(() => new Map(allClasses.map((c) => [c.id, c])), [allClasses]);

  const filtered = useMemo(() => {
    return packages.filter((p) => {
      const pOrigin: TaskOrigin = p.taskOrigin || 'material_self';
      if (originFilter !== 'all' && pOrigin !== originFilter) return false;
      if (catFilter !== '全部' && p.category !== catFilter) return false;
      if (!cls && classFilter !== 'all' && p.classId !== classFilter) return false;
      return true;
    });
  }, [packages, originFilter, catFilter, cls, classFilter]);

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="作业与批阅"
        subtitle={cls ? cls.name : '全部授课班级'}
        onBack={onBack}
      />

      {/* 第一层：课后出题 vs 老师上传资料出题 分开 */}
      <div className="px-4 pt-1.5 pb-2 shrink-0 space-y-2">
        <AfterBellSegmentedTabs
          id="teacher-review-origin"
          value={originFilter}
          onChange={setOriginFilter}
          items={[
            { key: 'all', label: '全部任务' },
            { key: 'lesson_post', label: '课后巩固' },
            { key: 'material_self', label: '资料专题' },
          ]}
        />

        {/* 第二层：班级筛选（全局模式） + 类型胶囊 */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {!cls && allClasses.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setClassFilter('all')}
                className={`h-7 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                  classFilter === 'all'
                    ? 'bg-[#23202a] text-white'
                    : 'bg-[#f3f2f6] text-[#6d6878]'
                }`}
              >
                全部班级
              </button>
              {allClasses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setClassFilter(c.id)}
                  className={`h-7 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                    classFilter === c.id
                      ? 'bg-[#6855b5] text-white'
                      : 'bg-[#f3f2f6] text-[#6d6878]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
              <span className="w-[1px] h-4 bg-[#e4e1ea] mx-0.5 shrink-0" />
            </>
          )}

          {(['全部', '作业', '测试', '考试'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`h-7 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                catFilter === cat
                  ? 'bg-[#efeaf9] text-[#6855b5] font-semibold'
                  : 'bg-transparent text-[#7c7788]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* 纯纸面 1px 横线流列表（明确标注班级名称 + 来源，去除选择X·填空Y废话） */}
      <div className="flex-1 overflow-y-auto border-t border-[#eceae8] divide-y divide-[#eceae8] no-scrollbar">
        {filtered.map((pkg) => {
          const subs = pkg.classSubmissions || [];
          const uncertainCount = subs.filter((s) => s.reviewStatus === 'needs_teacher').length;
          const pkgClassName =
            pkg.className || cls?.name || classMap.get(pkg.classId)?.name || '电气 2401 班';
          const classRosterCount = cls
            ? students.length
            : allStudents.filter((s) => s.classId === pkg.classId).length || 35;
          const originLabel = getOriginLabel(pkg.taskOrigin);
          const isPostLesson = pkg.taskOrigin === 'lesson_post';

          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => onOpenPackageReview(pkg.id, pkg.classId)}
              className="w-full px-5 py-4 text-left hover:bg-[#f7f6f9] transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="h-5.5 px-2.5 rounded-full bg-[#23202a] text-white text-[11.5px] font-semibold inline-flex items-center">
                    {pkgClassName}
                  </span>
                  <span
                    className={`h-5.5 px-2 rounded-full text-[11.5px] font-medium inline-flex items-center ${
                      isPostLesson
                        ? 'bg-[#eef4f1] text-[#2f6e59]'
                        : 'bg-[#f2eefc] text-[#6855b5]'
                    }`}
                  >
                    {originLabel}
                  </span>
                  <span className="text-[12px] font-medium text-[#7b7688]">{pkg.category}</span>
                </div>

                <span
                  className={`h-6 px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center shrink-0 tabular-nums ${
                    uncertainCount > 0
                      ? 'bg-[#6855b5] text-white'
                      : 'bg-[#f3f2f6] text-[#6e697a]'
                  }`}
                >
                  {uncertainCount > 0 ? `${uncertainCount} 待过目` : '已批完'}
                </span>
              </div>

              <div className="text-[16.5px] font-semibold text-[#1d1b24] leading-snug">
                {pkg.title}
              </div>

              <div className="flex items-center justify-between text-[13px] text-[#8a8596] tabular-nums">
                <span>
                  已交 {subs.length}/{classRosterCount} 人
                </span>
                <span className="inline-flex items-center gap-1">
                  <span>{pkg.deadline} 截止</span>
                  <SoftChevronIcon size={15} className="text-[#b8b3c2]" />
                </span>
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="py-6">
            <AfterBellEmptyState
              title="当前分类下暂无任务"
              subtitle="可从课后复盘或资料库生成新题目并发放到班级"
              pose="curious"
              actionLabel="去资料库出题"
              onAction={onGoCreateTask}
            />
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== 5. 单份作业提交与答卷抽查批阅详情（Image 7 & Image 8 完整闭环） ==================== */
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
  const [inspectingSubId, setInspectingSubId] = useState<string | null>(null);
  const [showAiPassed, setShowAiPassed] = useState(true);
  const [nudgedIds, setNudgedIds] = useState<string[]>([]);
  const [nudgeToast, setNudgeToast] = useState<string | null>(null);

  const subs = pkg.classSubmissions || [];
  const uncertainSubs = subs.filter((s) => s.reviewStatus === 'needs_teacher');
  const autoPassedSubs = subs.filter((s) => s.reviewStatus !== 'needs_teacher');
  const submittedStudentIds = new Set(subs.map((s) => s.studentId));
  const missingStudents = students.filter((s) => !submittedStudentIds.has(s.id));

  const inspectingSub = useMemo(
    () => (inspectingSubId ? subs.find((s) => s.id === inspectingSubId) || null : null),
    [inspectingSubId, subs]
  );

  const showToast = (msg: string) => {
    setNudgeToast(msg);
    window.setTimeout(() => setNudgeToast(null), 2400);
  };

  // 点击任意一位已交同学（无论是需老师过目还是展开抽查），先打开完整逐题答卷页！
  if (inspectingSub) {
    return (
      <TeacherSubmissionPaperView
        framed={framed}
        pkg={pkg}
        sub={inspectingSub}
        onClose={() => setInspectingSubId(null)}
        onConfirmReview={(status, score, comment) => {
          onReviewSubmission(pkg.id, inspectingSub.id, status, score, comment);
          setInspectingSubId(null);
        }}
      />
    );
  }

  const pkgClassName = pkg.className || cls.name;
  const originLabel = getOriginLabel(pkg.taskOrigin);

  return (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="提交与批阅"
        subtitle={pkgClassName}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onOpenQuestionsPreview}
            className="h-8.5 px-3.5 rounded-full bg-[#f3f2f5] text-[13px] font-medium text-[#2c2932] cursor-pointer"
          >
            原题
          </button>
        }
      />

      {nudgeToast && (
        <div className="mx-5 mb-2 rounded-[14px] bg-[#23202a] text-white px-3.5 py-2 text-[12.5px] font-medium flex items-center justify-between">
          <span>{nudgeToast}</span>
          <SoftCheckIcon size={14} className="text-[#c6b8f7] shrink-0" />
        </div>
      )}

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {/* 纯纸面通栏头部（去除卡片套卡片，标注班级与来源） */}
        <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="h-5.5 px-2.5 rounded-full bg-[#23202a] text-white text-[11.5px] font-semibold inline-flex items-center">
                {pkgClassName}
              </span>
              <span className="h-5.5 px-2 rounded-full bg-[#f2eefc] text-[#6855b5] text-[11.5px] font-medium inline-flex items-center">
                {originLabel}
              </span>
              <span className="text-[12px] text-[#7c7689]">{pkg.category}</span>
            </div>
            <span className="text-[12.5px] text-[#8a8596]">{pkg.deadline} 截止</span>
          </div>

          <h2 className="text-[18.5px] font-semibold text-[#1d1b24] leading-snug">{pkg.title}</h2>

          <div className="flex items-center justify-between text-[13px] text-[#6b6678] tabular-nums">
            <span>
              已交 <strong className="text-[#1d1b24]">{subs.length}</strong>/{students.length} 人 · AI 已审{' '}
              {autoPassedSubs.length} 份
            </span>
            <span className={uncertainSubs.length > 0 ? 'text-[#6855b5] font-semibold' : 'text-[#8a8596]'}>
              {uncertainSubs.length > 0 ? `${uncertainSubs.length} 份待过目` : '已全部批完'}
            </span>
          </div>

          {uncertainSubs.length > 0 && (
            <button
              type="button"
              onClick={() => onBatchConfirmAI(pkg.id)}
              className="muse-soft-btn w-full h-9.5 text-[13px]"
            >
              一键全部采纳 AI 初审分数
            </button>
          )}
        </section>

        {/* 1. 需老师过目 */}
        <section className="border-b border-[#eceae8]">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-[#1d1b20] tabular-nums">
              需老师过目（{uncertainSubs.length}）
            </h3>
            <span className="text-[12px] text-[#8d8992]">轻点查看完整答卷后核分</span>
          </div>

          {uncertainSubs.length === 0 ? (
            <AfterBellEmptyState
              title="存疑简答题已全部过目"
              subtitle="你仍可在下方展开抽查任意同学的完整答卷"
              pose="smile"
            />
          ) : (
            <div className="divide-y divide-[#eceae8]">
              {uncertainSubs.map((sub) => (
                <article key={sub.id} className="px-5 py-4 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setInspectingSubId(sub.id)}
                    className="w-full flex items-baseline justify-between text-left cursor-pointer"
                  >
                    <div>
                      <span className="text-[16px] font-semibold text-[#1d1b20]">{sub.studentName}</span>
                      <span className="text-[12.5px] text-[#8d8992] ml-2 tabular-nums">
                        {sub.studentNo} · {sub.submittedAt}
                      </span>
                    </div>
                    <span className="h-6 px-2.5 rounded-full bg-[#efeafc] text-[12.5px] font-semibold text-[#5f48c2] inline-flex items-center tabular-nums">
                      AI 预评 {sub.aiScore} 分
                    </span>
                  </button>

                  {sub.uncertainReason && (
                    <div className="rounded-[13px] bg-[#f5f3fa] px-3.5 py-2 text-[13px] text-[#4e3f87] leading-[1.55]">
                      {sub.uncertainReason}
                    </div>
                  )}

                  {sub.shortAnswerText && (
                    <p className="text-[14px] text-[#3d3944] leading-[1.58] line-clamp-2">
                      简答摘要：{sub.shortAnswerText}
                    </p>
                  )}

                  {sub.attachmentImages && sub.attachmentImages.length > 0 && (
                    <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                      {sub.attachmentImages.map((src, i) => (
                        <AfterBellExpandableImage
                          key={i}
                          layoutId={`teacher-review-img-${sub.id}-${i}`}
                          src={src}
                          alt={`${sub.studentName} 手写解题拍照`}
                          thumbClassName="w-32 aspect-[4/3]"
                        />
                      ))}
                    </div>
                  )}

                  <div className="pt-1 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setInspectingSubId(sub.id)}
                      className="muse-pill-dark flex-1 h-10 text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <span>查看答卷与改分</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewSubmission(pkg.id, sub.id, 'teacher_confirmed', sub.aiScore)}
                      className="muse-soft-btn h-10 px-3.5 text-[13.5px] tabular-nums"
                    >
                      直接采纳 {sub.aiScore} 分
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 2. AI 已自动批阅 -> 点击任意学生首先展示该同学完整逐题作答情况（解决 Image 7） */}
        <section className="border-b border-[#eceae8]">
          <button
            type="button"
            onClick={() => setShowAiPassed((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-[15px] font-semibold text-[#1d1b20] tabular-nums">
              已批改答卷（{autoPassedSubs.length}）
            </span>
            <span className="text-[13px] text-[#6855b5] font-medium">
              {showAiPassed ? '收起列表' : '展开抽查答卷'}
            </span>
          </button>

          {showAiPassed && (
            <div className="divide-y divide-[#f2f0f2] border-t border-[#f2f0f2]">
              {autoPassedSubs.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setInspectingSubId(sub.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#f7f6f9] cursor-pointer transition-colors"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-medium text-[#1d1b20]">{sub.studentName}</span>
                      <span className="text-[12px] text-[#9b96a6] tabular-nums">{sub.studentNo}</span>
                    </div>
                    <div className="text-[12.5px] text-[#8d8992] truncate mt-0.5">{sub.aiNote}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-[15px] font-semibold text-[#1d1b20]">
                        {sub.teacherScore ?? sub.aiScore} 分
                      </div>
                      <div className="text-[11.5px] text-[#6855b5]">
                        {sub.reviewStatus === 'needs_revision'
                          ? '已退回 · 看答卷'
                          : sub.reviewStatus === 'teacher_confirmed'
                          ? '已复核 · 看答卷'
                          : '查看答卷'}
                      </div>
                    </div>
                    <SoftChevronIcon size={15} className="text-[#bab5c4]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 3. 未提交名单 -> 点击提醒真实投递到学生端「消息」（解决 Image 8） */}
        {missingStudents.length > 0 && (
          <section className="px-5 py-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#1d1b20] tabular-nums">
                未提交（{missingStudents.length}）
              </h3>
              {missingStudents.some((s) => !nudgedIds.includes(s.id)) && (
                <button
                  type="button"
                  onClick={() => {
                    const pending = missingStudents.filter((s) => !nudgedIds.includes(s.id));
                    pending.forEach((st) => onTriggerNudge(st.id, pkg.title));
                    setNudgedIds((prev) => Array.from(new Set([...prev, ...pending.map((p) => p.id)])));
                    showToast(`已向 ${pending.length} 名未交同学推送消息提醒`);
                  }}
                  className="h-7.5 px-3 rounded-full bg-[#efeaf9] text-[#6855b5] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <SoftBellIcon size={13} />
                  <span>一键提醒全部</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#f2f0f2]">
              {missingStudents.map((st) => {
                const reminded = nudgedIds.includes(st.id);
                return (
                  <div key={st.id} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="text-[15px] font-medium text-[#1d1b20]">{st.name}</div>
                      <div className="text-[12.5px] text-[#8d8992] tabular-nums">{st.studentNo}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onTriggerNudge(st.id, pkg.title);
                        setNudgedIds((prev) => Array.from(new Set([...prev, st.id])));
                        showToast(`已向 ${st.name} 发送提醒（学生端「消息」实时可见）`);
                      }}
                      className={`h-8 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                        reminded ? 'bg-[#efeaf9] text-[#6855b5]' : 'bg-[#f3f2f5] text-[#48444e]'
                      }`}
                    >
                      {reminded ? '已发消息提醒' : '提醒提交'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
