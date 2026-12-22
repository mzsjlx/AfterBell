import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AppState,
  LiveClassActions,
  ResourceFile,
  StudentProfile,
  TaskCategory,
  TaskClassSubmission,
  TaskOrigin,
  TaskPackage,
  TaskQuestion,
  TaskQuestionKind,
} from '../../types';
import { computeStudentGradeBreakdown } from '../../data/rosterGenerator';
import { preGradeSubmission } from '../../services/aiService';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { BunnyIcon } from '../assistant/Bunny';
import { softPress } from '../shared/SoftPress';
import {
  MuseCarouselItem,
  MuseFeatureCard,
  MuseHomeTopBar,
  MusePeekCarousel,
  MuseSubpageHeader,
} from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftBellIcon,
  SoftBookIcon,
  SoftCalendarIcon,
  SoftCameraIcon,
  SoftChartIcon,
  SoftCheckIcon,
  SoftChevronIcon,
  SoftCloseIcon,
  SoftFolderIcon,
  SoftGridIcon,
  SoftInfoIcon,
  SoftListIcon,
  SoftPlayIcon,
  SoftSheetCirclesIcon,
  SoftTaskIcon,
} from './MuseIcons';
import {
  AfterBellArcGauge,
  AfterBellBunnySprite,
  AfterBellCollisionBubbles,
  AfterBellEmptyState,
  AfterBellExpandableImage,
  AfterBellFolderStack,
  AfterBellParallaxStage,
  AfterBellSegmentedTabs,
  AfterBellSoundBars,
  AfterBellTrendCurve,
  SPRING_ELASTIC,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  TrendPoint,
} from './AfterBellMotionUI';
import { AfterBellChapterMaterials } from './AfterBellChapterMaterials';
import {
  StudentLiveClassView,
  StudentLiveIslandBanner,
  StudentLiveTool,
} from './StudentLiveClassView';
import {
  StudentLessonSummaryDetailView,
  StudentLessonSummaryListView,
} from './StudentLessonSummariesView';

export type StudentPkgStage = 'pending' | 'ungraded' | 'graded';

export type StudentHomeView =
  | { level: 'home' }
  | { level: 'courses' }
  | { level: 'course_detail'; courseId: string }
  | { level: 'course_materials'; courseId: string }
  | { level: 'course_tasks'; courseId: string }
  | { level: 'course_analytics'; courseId: string }
  | { level: 'lesson_summaries'; courseId?: string }
  | { level: 'lesson_summary_detail'; recapId: string; courseId?: string }
  | { level: 'live_class'; initialTool?: StudentLiveTool }
  | { level: 'homework'; initialStatus?: StudentPkgStage }
  | { level: 'task_detail'; packageId: string }
  | { level: 'task_solving'; packageId: string; readOnly?: boolean }
  | { level: 'task_submitted'; packageId: string }
  | { level: 'task_extensions'; packageId: string };

interface StudentCourseMeta {
  id: string;
  title: string;
  teacher: string;
  time: string;
  room: string;
  chapter: string;
  progress: number;
  isPrimaryCircuitCourse: boolean;
}

interface StudentHomeFlowProps {
  state: AppState;
  student: StudentProfile;
  framed: boolean;
  unreadNotices: number;
  view: StudentHomeView;
  fromProfile?: boolean;
  onPushView: (next: StudentHomeView) => void;
  onPopView: (steps?: number) => void;
  onReplaceView: (next: StudentHomeView) => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onAskAssistant: (prompt?: string) => void;
  onCompleteQuest: (questId: string, selectedIndex: number) => void;
  onSubmitHomework: (
    assignmentId: string,
    content: string,
    aiRes: Awaited<ReturnType<typeof preGradeSubmission>>
  ) => void;
  onPassVerification: (submissionId: string) => void;
  onSaveTaskAnswer?: (packageId: string, questionId: string, answer: string | number) => void;
  onSaveTaskAttachment?: (packageId: string, questionId: string, images: string[]) => void;
  onSubmitTaskPackage?: (packageId: string) => void;
  onSaveExtensionAnswer?: (packageId: string, extKey: string, answer: string) => void;
  liveActions?: LiveClassActions;
}

const KIND_LABEL: Record<TaskQuestionKind, string> = {
  choice: '选择题',
  blank: '填空题',
  short: '简答题',
};

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

function getStudentOriginLabel(origin?: TaskOrigin): string {
  return origin === 'lesson_post' ? '课后巩固' : '资料练习';
}

function isQuestionAnswered(
  q: TaskQuestion,
  answers?: Record<string, string | number>,
  attachments?: Record<string, string[]>
): boolean {
  const val = answers?.[q.id];
  if (q.kind === 'choice') return typeof val === 'number';
  const hasText = typeof val === 'string' && val.trim().length > 0;
  const hasImg = q.kind === 'short' && Array.isArray(attachments?.[q.id]) && attachments![q.id].length > 0;
  return hasText || hasImg;
}

function checkObjectiveCorrect(q: TaskQuestion, val: string | number | undefined): boolean | null {
  if (q.kind === 'choice') {
    if (typeof val !== 'number') return false;
    return val === (q.correctIndex ?? 0);
  }
  if (q.kind === 'blank') {
    if (typeof val !== 'string' || !val.trim()) return false;
    const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
    return norm(val) === norm(q.referenceAnswer || '');
  }
  return null;
}

export function resolveStudentPkgStatus(
  pkg: TaskPackage,
  studentId: string
): {
  stage: StudentPkgStage;
  sub: TaskClassSubmission | null;
  finalScore: number | null;
  comment: string;
} {
  const sub = (pkg.classSubmissions || []).find((s) => s.studentId === studentId) || null;
  const isSubmitted = Boolean(pkg.submitted || sub);
  if (!isSubmitted) {
    return { stage: 'pending', sub: null, finalScore: null, comment: '' };
  }
  if (sub && sub.reviewStatus === 'needs_teacher') {
    return {
      stage: 'ungraded',
      sub,
      finalScore: null,
      comment: '答卷已提交，主观题与推导过程正在等待老师批阅确认。',
    };
  }
  const score = sub ? sub.teacherScore ?? sub.aiScore : 90;
  const comment =
    sub?.teacherComment ||
    sub?.aiNote ||
    '已完成批阅，点击题号可逐题核对对错与标准解析。';
  return { stage: 'graded', sub, finalScore: score, comment };
}

export const StudentHomeFlow: React.FC<StudentHomeFlowProps> = ({
  state,
  student,
  framed,
  unreadNotices,
  view,
  fromProfile = false,
  onPushView,
  onPopView,
  onReplaceView,
  onOpenProfile,
  onOpenNotifications,
  onAskAssistant,
  onSaveTaskAnswer,
  onSaveTaskAttachment,
  onSubmitTaskPackage,
  onSaveExtensionAnswer,
  liveActions,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [materialSheet, setMaterialSheet] = useState<ResourceFile | null>(null);
  // 学生端课程资料书架状态（微信读书 + 语雀风格，彻底区别于教师端！）
  const [stuMatTab, setStuMatTab] = useState<'all' | 'slides' | 'practice' | 'saved'>('all');
  const [stuMatQuery, setStuMatQuery] = useState('');
  const [stuBookmarkedIds, setStuBookmarkedIds] = useState<Record<string, boolean>>({
    'res-1': true,
    'res-2': true,
  });
  const [stuReadIds, setStuReadIds] = useState<Record<string, boolean>>({
    'res-1': true,
    'res-2': true,
    'res-5': true,
  });
  const [analyticsTab, setAnalyticsTab] = useState<'mastery' | 'weak' | 'logs'>('mastery');
  const [hwFilterSheetOpen, setHwFilterSheetOpen] = useState(false);

  // 全局作业页状态（未完成 / 待批改 / 已批改）
  const [statusTab, setStatusTab] = useState<StudentPkgStage>('pending');
  const [originFilter, setOriginFilter] = useState<'all' | TaskOrigin>('all');
  const [categoryFilter, setCategoryFilter] = useState<'全部' | TaskCategory>('全部');

  // 课程内专属「本课练习」页分栏（课后巩固 vs 资料练习）
  const [courseTaskOrigin, setCourseTaskOrigin] = useState<TaskOrigin>('lesson_post');

  useEffect(() => {
    if (view.level === 'homework' && view.initialStatus) {
      setStatusTab(view.initialStatus);
    }
  }, [view]);

  // 一题一页作答 & 跟手翻页状态
  const [startConfirmOpen, setStartConfirmOpen] = useState(false);
  const [pendingStartIndex, setPendingStartIndex] = useState(0);
  const [solvingIndex, setSolvingIndex] = useState(0);
  const [sheetCardOpen, setSheetCardOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [activeExtQIdx, setActiveExtQIdx] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pageDragX, setPageDragX] = useState(0);
  const [pageStretch, setPageStretch] = useState({ sx: 1, sy: 1 });
  const pageGestureRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    lockedAxis: 'x' | 'y' | null;
    active: boolean;
  } | null>(null);

  const [pickedWeakKpIds, setPickedWeakKpIds] = useState<string[]>(() =>
    student.wrongKpIds.length > 0 ? [student.wrongKpIds[0]] : []
  );

  const studentClass = useMemo(
    () => state.classes.find((c) => c.id === student.classId) || state.classes[0],
    [state.classes, student.classId]
  );

  const classmates = useMemo(
    () =>
      state.students.filter(
        (s) => s.classId === (state.liveSession?.classId || studentClass?.id)
      ),
    [state.students, state.liveSession?.classId, studentClass?.id]
  );

  const avgMastery = useMemo(() => {
    const vals = Object.values(student.mastery);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 78;
  }, [student.mastery]);

  const courses: StudentCourseMeta[] = useMemo(
    () => [
      {
        id: 'course-circuits',
        title: state.opsConfig.courseTitle,
        teacher: state.opsConfig.teacherName,
        time: '2026-12-20 14:00 - 15:40',
        room: '教三 402',
        chapter: '第 6 章 一阶暂态三要素法',
        progress: avgMastery,
        isPrimaryCircuitCourse: true,
      },
      {
        id: 'course-signals',
        title: '信号与系统',
        teacher: '林致远',
        time: '2026-12-21 08:00 - 09:40',
        room: '教学楼 B201',
        chapter: '第 5 章 拉普拉斯变换',
        progress: 72,
        isPrimaryCircuitCourse: false,
      },
      {
        id: 'course-digital',
        title: '数字电子技术',
        teacher: '陈志华',
        time: '2026-12-21 14:00 - 15:40',
        room: '教学楼 C108',
        chapter: '第 4 章 时序逻辑与触发器',
        progress: 81,
        isPrimaryCircuitCourse: false,
      },
      {
        id: 'course-lab',
        title: '电路综合实验',
        teacher: '苏婉清',
        time: '2026-12-22 14:00 - 16:30',
        room: '实验楼 B204',
        chapter: '实验四 RC 阶跃响应',
        progress: 85,
        isPrimaryCircuitCourse: false,
      },
    ],
    [state.opsConfig.courseTitle, state.opsConfig.teacherName, avgMastery]
  );

  const myPackages: TaskPackage[] = useMemo(() => {
    const list = state.taskPackages || [];
    return list.filter((p) => !p.classId || p.classId === student.classId);
  }, [state.taskPackages, student.classId]);

  const myRecaps = useMemo(
    () => (state.lessonRecaps || []).filter((r) => !r.classId || r.classId === student.classId),
    [state.lessonRecaps, student.classId]
  );

  const pendingPackages = useMemo(
    () => myPackages.filter((p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'),
    [myPackages, student.id]
  );
  const ungradedPackages = useMemo(
    () => myPackages.filter((p) => resolveStudentPkgStatus(p, student.id).stage === 'ungraded'),
    [myPackages, student.id]
  );
  const gradedPackages = useMemo(
    () => myPackages.filter((p) => resolveStudentPkgStatus(p, student.id).stage === 'graded'),
    [myPackages, student.id]
  );

  const activePackage = useMemo(() => {
    if (
      view.level === 'task_detail' ||
      view.level === 'task_solving' ||
      view.level === 'task_submitted' ||
      view.level === 'task_extensions'
    ) {
      return myPackages.find((p) => p.id === view.packageId) || null;
    }
    return null;
  }, [view, myPackages]);

  const openGlobalHomework = (initialStatus?: StudentPkgStage) => {
    setStartConfirmOpen(false);
    setSubmitConfirmOpen(false);
    setSheetCardOpen(false);
    setOriginFilter('all');
    if (initialStatus) setStatusTab(initialStatus);
    onPushView({ level: 'homework', initialStatus });
  };

  const openTaskDetail = (packageId: string) => {
    setStartConfirmOpen(false);
    setPendingStartIndex(0);
    onPushView({ level: 'task_detail', packageId });
  };

  const carouselItems: MuseCarouselItem[] = useMemo(
    () => [
      {
        id: 'stu-slide-1',
        tag: '今日课程',
        badge: '14:00',
        title: state.opsConfig.courseTitle,
        subtitle: `第 6 章 一阶暂态三要素法 · ${state.opsConfig.teacherName}`,
        meta: `${studentClass?.name || '电气 2401 班'} · ${classmates.length} 人`,
        tone: 'lavender',
        bunnyPose: 'greet',
        onClick: () => {
          onPushView({ level: 'course_detail', courseId: 'course-circuits' });
        },
      },
      {
        id: 'stu-slide-2',
        tag: '学习任务',
        badge: pendingPackages.length > 0 ? `${pendingPackages.length} 份未完成` : '已完成',
        title: '我的作业与批改',
        subtitle: pendingPackages[0] ? pendingPackages[0].title : '点击查看已批改答卷与错题解析',
        meta: `已批改 ${gradedPackages.length} 份`,
        tone: 'warm',
        bunnyPose: 'curious',
        onClick: () => openGlobalHomework(),
      },
      {
        id: 'stu-slide-3',
        tag: '课堂档案',
        badge: `${myRecaps.length} 讲`,
        title: '往期课堂小结',
        subtitle: myRecaps[0] ? myRecaps[0].lessonTitle : '回看每节课核心要点、课件与课后巩固',
        meta: state.opsConfig.courseTitle,
        tone: 'sky',
        bunnyPose: 'calm',
        onClick: () => onPushView({ level: 'lesson_summaries', courseId: 'course-circuits' }),
      },
      {
        id: 'stu-slide-4',
        tag: '平时成绩',
        badge: `${computeStudentGradeBreakdown(student).finalRegularScore} 分`,
        title: '平时分与学情档案',
        subtitle: '课堂 20% · 作业 35% · 测试 20% · 考试 25%',
        meta: `出勤 ${computeStudentGradeBreakdown(student).attendanceLabel}`,
        tone: 'sage',
        bunnyPose: 'smile',
        onClick: () => onPushView({ level: 'course_analytics', courseId: 'course-circuits' }),
      },
    ],
    [
      state.opsConfig.courseTitle,
      state.opsConfig.teacherName,
      pendingPackages,
      gradedPackages.length,
      myRecaps,
      student,
      studentClass?.name,
      classmates.length,
    ]
  );

  // ==================== L1: STUDENT HOME ====================
  const homeScreen = view.level === 'home' && !fromProfile && (
    <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar relative">
      <div className="min-h-full flex flex-col pb-4 relative">
        <MuseHomeTopBar
          framed={framed}
          avatarSrc={`${STUDENT_ASSET_BASE}/avatar-lin.png`}
          avatarAlt={`${student.name} 头像`}
          onAvatarClick={onOpenProfile}
          searchValue={searchQuery}
          searchPlaceholder="搜索课程、往期小结或作业"
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => {
            const q = searchQuery.trim();
            if (!q) return;
            if (q.includes('小结') || q.includes('往期')) {
              onPushView({ level: 'lesson_summaries' });
            } else if (
              q.includes('课堂') ||
              q.includes('签到') ||
              q.includes('抢答') ||
              q.includes('互动') ||
              q.includes('快答')
            ) {
              onPushView({ level: 'live_class' });
            } else if (q.includes('资料') || q.includes('课件')) {
              onPushView({ level: 'course_materials', courseId: 'course-circuits' });
            } else if (q.includes('作业') || q.includes('测') || q.includes('考') || q.includes('题')) {
              openGlobalHomework();
            } else if (q.includes('课')) {
              onPushView({ level: 'courses' });
            } else {
              onAskAssistant(q);
            }
            setSearchQuery('');
          }}
          rightActions={[
            {
              id: 'past-summaries',
              label: '往期课堂小结',
              icon: <SoftCalendarIcon size={18} strokeWidth={1.9} />,
              onClick: () => onPushView({ level: 'lesson_summaries' }),
            },
            {
              id: 'notices',
              label: '消息通知',
              icon: <SoftBellIcon size={18} strokeWidth={1.9} />,
              dot: unreadNotices > 0,
              onClick: onOpenNotifications,
            },
          ]}
        />

        <AnimatePresence>
          {state.liveSession?.active && (
            <StudentLiveIslandBanner
              liveSession={state.liveSession}
              student={student}
              onEnter={(tool) => onPushView({ level: 'live_class', initialTool: tool })}
            />
          )}
        </AnimatePresence>

        <MusePeekCarousel items={carouselItems} index={slideIdx} onSelect={setSlideIdx} />

        {!state.liveSession?.active && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => onPushView({ level: 'live_class' })}
            className="mx-4 mb-3 rounded-[20px] bg-white/88 backdrop-blur-md border border-[#eae6f2] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer shadow-[0_8px_20px_-16px_rgba(48,38,88,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8.5 h-8.5 rounded-full bg-[#f2eefc] text-[#6e5ae6] grid place-items-center shrink-0">
                <SoftPlayIcon size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold text-[#1d1b24] truncate">
                  {state.opsConfig.courseTitle} · 实时课堂
                </div>
                <div className="text-[12px] text-[#8a8596] truncate">
                  签到 · 互动抢答 · 随堂快答 · 本堂小结
                </div>
              </div>
            </div>
            <span className="h-8 px-3.5 rounded-full bg-[#23202a] text-white text-[12.5px] font-medium inline-flex items-center shrink-0">
              进入课堂
            </span>
          </motion.button>
        )}

        <section className="muse-two-grid" aria-label="学生核心入口">
          <MuseFeatureCard
            title="我的课程"
            subtitle={`共 ${courses.length} 门课程`}
            pillText={`往期小结 ${myRecaps.length} 讲`}
            icon={<SoftBookIcon size={22} strokeWidth={1.9} />}
            glowColor="#dcd2f7"
            iconBg="#f1ecfc"
            iconColor="#6750b8"
            onClick={() => onPushView({ level: 'courses' })}
          />

          <MuseFeatureCard
            title="我的作业"
            subtitle="未完成 · 待批改 · 已批改"
            pillText={
              pendingPackages.length > 0
                ? `${pendingPackages.length} 份未完成`
                : `已批改 ${gradedPackages.length} 份`
            }
            icon={<SoftTaskIcon size={22} strokeWidth={1.9} />}
            glowColor="#f4dfc9"
            iconBg="#faf1e6"
            iconColor="#b36d31"
            highlightDot={pendingPackages.length > 0}
            onClick={() => openGlobalHomework()}
          />
        </section>
      </div>
    </main>
  );

  // ==================== L2: 我的课程 ====================
  const coursesScreen = view.level === 'courses' && (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="我的课程"
        onBack={() => onPopView()}
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {state.liveSession?.active && (
          <div className="pt-1 pb-2">
            <StudentLiveIslandBanner
              liveSession={state.liveSession}
              student={student}
              onEnter={(tool) => onPushView({ level: 'live_class', initialTool: tool })}
            />
          </div>
        )}
        {courses.map((course, idx) => {
          const isCourseLive = idx === 0 && !!state.liveSession?.active;
          return (
            <button
              key={course.id}
              type="button"
              onClick={(e) => {
                softPress(e.currentTarget, 0.35);
                setMaterialSheet(null);
                onPushView({ level: 'course_detail', courseId: course.id });
              }}
              className="w-full px-5 py-5 border-b border-[#eceae8] flex items-center justify-between text-left hover:bg-[#f6f5f4] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[17px] font-medium text-[#1d1b20] truncate">{course.title}</span>
                  {isCourseLive && (
                    <span className="inline-flex items-center gap-1 h-5.5 px-2 rounded-full bg-[#f1ecfc] text-[11.5px] font-medium text-[#6e5ae6] shrink-0">
                      <AfterBellSoundBars color="#6e5ae6" active size="sm" />
                      <span>授课中</span>
                    </span>
                  )}
                </div>
                <div className="text-[13.5px] text-[#8d8992] mt-1">
                  {course.teacher} · {course.room}
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[15px] text-[#7a7680] shrink-0 tabular-nums">
                <span>{course.progress}%</span>
                <SoftChevronIcon size={17} className="text-[#b5b1ba]" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // ==================== L3: 学生课程主页（精简无重复 2×2：往期小结 · 课程资料 · 本课练习 · 平时分与学情） ====================
  const activeCourse =
    view.level === 'course_detail' ||
    view.level === 'course_materials' ||
    view.level === 'course_tasks' ||
    view.level === 'course_analytics'
      ? courses.find((c) => c.id === view.courseId) || courses[0]
      : null;

  const courseScopedResources = useMemo(() => {
    if (!activeCourse) return state.resources;
    return activeCourse.isPrimaryCircuitCourse ? state.resources : [];
  }, [activeCourse, state.resources]);

  const courseScopedPackages = useMemo(() => {
    if (!activeCourse) return myPackages;
    return activeCourse.isPrimaryCircuitCourse ? myPackages : [];
  }, [activeCourse, myPackages]);

  const courseDetailScreen =
    view.level === 'course_detail' &&
    activeCourse &&
    (() => {
      const isLiveNow = activeCourse.isPrimaryCircuitCourse && !!state.liveSession?.active;
      const gb = computeStudentGradeBreakdown(student);
      const coursePendingCount = courseScopedPackages.filter(
        (p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'
      ).length;
      const courseRecapCount = activeCourse.isPrimaryCircuitCourse ? myRecaps.length : 0;

      const courseTiles = [
        {
          key: 'summaries',
          title: '往期小结',
          badge: courseRecapCount > 0 ? `${courseRecapCount} 讲` : undefined,
          badgeAccent: false,
          icon: <SoftCalendarIcon size={20} />,
          iconBg: '#eef3fa',
          iconColor: '#3f629e',
          glow: 'rgba(84, 128, 198, 0.16)',
          onClick: () => onPushView({ level: 'lesson_summaries', courseId: activeCourse.id }),
        },
        {
          key: 'materials',
          title: '课程资料',
          badge: courseScopedResources.length > 0 ? `${courseScopedResources.length} 份` : '暂无',
          badgeAccent: false,
          icon: <SoftFolderIcon size={20} />,
          iconBg: '#fbf0e5',
          iconColor: '#b96d34',
          glow: 'rgba(222, 148, 92, 0.16)',
          onClick: () => onPushView({ level: 'course_materials', courseId: activeCourse.id }),
        },
        {
          key: 'course_tasks',
          title: '本课练习',
          badge:
            coursePendingCount > 0
              ? `${coursePendingCount} 待做`
              : courseScopedPackages.length > 0
              ? `${courseScopedPackages.length} 套`
              : undefined,
          badgeAccent: coursePendingCount > 0,
          icon: <SoftTaskIcon size={20} />,
          iconBg: '#f2eefb',
          iconColor: '#5c49ab',
          glow: 'rgba(116, 98, 214, 0.16)',
          onClick: () => onPushView({ level: 'course_tasks', courseId: activeCourse.id }),
        },
        {
          key: 'analytics',
          title: '平时分与学情',
          badge: activeCourse.isPrimaryCircuitCourse ? `${gb.finalRegularScore} 分` : `${activeCourse.progress}%`,
          badgeAccent: false,
          icon: <SoftChartIcon size={20} />,
          iconBg: '#eef4f2',
          iconColor: '#3d7263',
          glow: 'rgba(84, 152, 134, 0.15)',
          onClick: () => onPushView({ level: 'course_analytics', courseId: activeCourse.id }),
        },
      ];

      return (
        <div className="muse-subpage">
          <MuseSubpageHeader
            framed={framed}
            title={activeCourse.title}
            subtitle={`${studentClass?.name || '电气 2401 班'} · ${classmates.length} 人`}
            onBack={() => onPopView()}
          />

          <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6 space-y-3.5 no-scrollbar">
            <AfterBellParallaxStage bunnyPose={isLiveNow ? 'calm' : 'greet'}>
              <div className="pr-14">
                {isLiveNow && (
                  <span className="inline-flex items-center gap-1.5 h-6.5 px-2.5 rounded-full bg-white/18 backdrop-blur-md border border-white/25 text-[11.5px] font-medium text-[#ffdfc7] mb-1">
                    <AfterBellSoundBars color="#ffdfc7" size="sm" />
                    <span>授课中</span>
                  </span>
                )}
                <h2 className="text-[21px] font-semibold tracking-tight leading-[1.32]">
                  {isLiveNow ? state.liveSession!.lessonTitle : activeCourse.chapter}
                </h2>
              </div>

              <div className="mt-2 flex items-center gap-2 text-[13.5px] text-white/76">
                <span>{activeCourse.teacher}</span>
                <span className="opacity-45">·</span>
                <span>{isLiveNow ? state.liveSession!.room : activeCourse.room}</span>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SNAPPY}
                onClick={() => onPushView({ level: 'live_class' })}
                className="mt-4.5 w-full h-11.5 rounded-full bg-white text-[#231f2e] text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.45)] cursor-pointer"
              >
                {isLiveNow ? (
                  <>
                    <AfterBellSoundBars color="#6e5ae6" size="sm" />
                    <span>进入实时课堂</span>
                  </>
                ) : (
                  <>
                    <SoftPlayIcon size={15} />
                    <span>进入课堂</span>
                  </>
                )}
              </motion.button>
            </AfterBellParallaxStage>

            <section className="grid grid-cols-2 gap-3">
              {courseTiles.map((item, idx) => (
                <motion.button
                  key={item.key}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SPRING_GENTLE, delay: 0.03 * (idx + 1) }}
                  whileTap={{ scale: 0.96 }}
                  onClick={item.onClick}
                  className="relative overflow-hidden rounded-[23px] bg-white border border-[#eae6f2] p-4.5 min-h-[118px] flex flex-col justify-between text-left cursor-pointer shadow-[0_10px_24px_-20px_rgba(48,38,88,0.2)]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-5 -bottom-5 w-18 h-18 rounded-full blur-xl"
                    style={{ background: item.glow }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="w-10.5 h-10.5 rounded-[14px] grid place-items-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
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
                  <div className="relative z-10 text-[16px] font-semibold text-[#1d1b24] tracking-tight">
                    {item.title}
                  </div>
                </motion.button>
              ))}
            </section>
          </div>
        </div>
      );
    })();

  // ==================== L4A: 学生课程资料（微信读书 + 语雀 知识书架，彻底区别于教师网盘！） ====================
  const courseMaterialsScreen = view.level === 'course_materials' && activeCourse && (() => {
    const q = stuMatQuery.trim().toLowerCase();
    const filteredMats = courseScopedResources.filter((r) => {
      const grp = r.materialGroup || '课堂课件';
      if (stuMatTab === 'slides' && !(grp === '课堂课件' || grp === '平时补充' || grp === '拓展阅读')) return false;
      if (stuMatTab === 'practice' && !(grp === '习题试卷' || grp === '参考答案' || grp === '实验指导')) return false;
      if (stuMatTab === 'saved' && !stuBookmarkedIds[r.id]) return false;
      if (q && !`${r.name} ${r.lessonTitle || ''} ${r.chapter}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const groupedByChapter = (() => {
      const map = new Map<string, ResourceFile[]>();
      filteredMats.forEach((r) => {
        const key = r.lessonTitle || r.chapter || '拓展阅读';
        const arr = map.get(key) || [];
        arr.push(r);
        map.set(key, arr);
      });
      return Array.from(map.entries()).map(([chapter, items]) => ({ chapter, items }));
    })();

    const readTotal = courseScopedResources.filter((r) => stuReadIds[r.id]).length;
    const recentItems = courseScopedResources.slice(0, 2);

    const openStuMat = (r: ResourceFile) => {
      setStuReadIds((prev) => ({ ...prev, [r.id]: true }));
      setMaterialSheet(r);
    };

    const toggleStuBookmark = (id: string) => {
      setStuBookmarkedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    return (
      <div className="muse-subpage bg-white">
        <MuseSubpageHeader
          framed={framed}
          title="课程资料"
          subtitle={activeCourse.title}
          onBack={() => onPopView()}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
          {/* 搜索栏 + 学习进度极简条 */}
          <div className="px-5 pt-2 pb-3 space-y-3">
            <div className="h-9.5 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2">
              <Search size={14} className="text-[#9693A5] shrink-0" />
              <input
                value={stuMatQuery}
                onChange={(e) => setStuMatQuery(e.target.value)}
                placeholder="搜索课件、例题或章节关键词…"
                className="flex-1 bg-transparent text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
              />
              {stuMatQuery && (
                <button type="button" onClick={() => setStuMatQuery('')} className="text-[#9693A5] cursor-pointer">
                  <X size={13} />
                </button>
              )}
            </div>

            {/* 最近学习双卡（微信读书书架感，完全不同于教师端文件管理！） */}
            {!stuMatQuery && stuMatTab === 'all' && recentItems.length > 0 && (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between text-[12px] text-[#8E8B9E] tabular-nums">
                  <span>继续学习</span>
                  <span>
                    已读 {readTotal}/{courseScopedResources.length} 份
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {recentItems.map((r, i) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => openStuMat(r)}
                      className="rounded-[16px] bg-[#FAFAFC] border border-[#F0EFF5] p-3 text-left space-y-2.5 active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={30} />
                        <span className="text-[11px] text-[#8E8B9E] tabular-nums">
                          {i === 0 ? '读至 75%' : '读至 40%'}
                        </span>
                      </div>
                      <div className="text-[13px] font-semibold text-[#161520] line-clamp-2 leading-snug min-h-[36px]">
                        {r.name}
                      </div>
                      <div className="h-[3px] w-full rounded-full bg-[#ECEAF4] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#6355D8]"
                          style={{ width: i === 0 ? '75%' : '40%' }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 极简下划线分类切换 */}
          <nav className="px-5 border-b border-[#F1F0F6] flex items-center gap-6 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: '全部资料' },
                { key: 'slides', label: '课件讲义' },
                { key: 'practice', label: '习题参考' },
                { key: 'saved', label: '已收藏' },
              ] as const
            ).map((t) => {
              const active = stuMatTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStuMatTab(t.key)}
                  className={`relative py-2.5 text-[13.5px] shrink-0 cursor-pointer ${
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
          </nav>

          {/* 语雀式结构化章节目录树 */}
          <div className="px-5 pt-3 space-y-5">
            {groupedByChapter.length === 0 ? (
              <div className="py-14 text-center text-[13.5px] text-[#9A97A8]">暂无对应课程资料</div>
            ) : (
              groupedByChapter.map((grp) => (
                <section key={grp.chapter}>
                  <div className="text-[12.5px] font-semibold text-[#8E8B9E] pb-1.5 flex items-center gap-1.5">
                    <BookOpen size={13} className="text-[#9E9BAC]" />
                    <span className="truncate">{grp.chapter}</span>
                  </div>
                  <div className="divide-y divide-[#F3F2F7] border-t border-[#F3F2F7]">
                    {grp.items.map((r) => {
                      const saved = !!stuBookmarkedIds[r.id];
                      const read = !!stuReadIds[r.id];
                      return (
                        <div
                          key={r.id}
                          onClick={() => openStuMat(r)}
                          className="py-3.5 flex items-center gap-3 cursor-pointer active:bg-[#FAFAFC]"
                        >
                          <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={36} />
                          <div className="flex-1 min-w-0">
                            <div className="text-[14.5px] font-medium text-[#161520] truncate">{r.name}</div>
                            <div className="mt-0.5 text-[12px] text-[#9491A3] flex items-center gap-1.5 tabular-nums">
                              <span>{getDisplayExt(r.fileType, r.attachmentName)}</span>
                              <span>·</span>
                              <span>{r.sizeLabel.replace(/\s+/g, '')}</span>
                              <span>·</span>
                              <span className={read ? 'text-[#3C8D70]' : 'text-[#9E9BAC]'}>
                                {read ? '已学习' : '未读'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label="收藏资料"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStuBookmark(r.id);
                            }}
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                              saved ? 'text-[#6355D8]' : 'text-[#C4C1D0]'
                            }`}
                          >
                            <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
    );
  })();

  // ==================== L4B: 课程内专属「本课练习」（区分课后巩固 vs 资料练习，点返回必回课程主页！） ====================
  const courseTasksScreen =
    view.level === 'course_tasks' &&
    activeCourse &&
    (() => {
      const postTasks = courseScopedPackages.filter((p) => p.taskOrigin === 'lesson_post');
      const matTasks = courseScopedPackages.filter(
        (p) => (p.taskOrigin || 'material_self') === 'material_self'
      );
      const shownTasks = courseTaskOrigin === 'lesson_post' ? postTasks : matTasks;

      return (
        <div className="muse-subpage">
          <MuseSubpageHeader
            framed={framed}
            title={`${activeCourse.title} · 课程练习`}
            subtitle={
              courseTaskOrigin === 'lesson_post'
                ? '随每节课下发的课后巩固训练'
                : '基于老师上传课件生成的资料练习'
            }
            onBack={() => onPopView()}
          />

          <div className="px-4 pt-1 pb-2.5 shrink-0">
            <AfterBellSegmentedTabs
              id="student-course-task-origin"
              value={courseTaskOrigin}
              onChange={setCourseTaskOrigin}
              items={[
                {
                  key: 'lesson_post',
                  label: `课后巩固${postTasks.length > 0 ? ` ${postTasks.length}` : ''}`,
                  dot: postTasks.some((p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'),
                },
                {
                  key: 'material_self',
                  label: `资料练习${matTasks.length > 0 ? ` ${matTasks.length}` : ''}`,
                  dot: matTasks.some((p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'),
                },
              ]}
            />
          </div>

          <div className="flex-1 overflow-y-auto border-t border-[#eceae8] divide-y divide-[#eceae8] no-scrollbar">
            {shownTasks.map((pkg) => {
              const stInfo = resolveStudentPkgStatus(pkg, student.id);
              const subHint =
                courseTaskOrigin === 'lesson_post'
                  ? pkg.lessonTitle || '随堂课后巩固'
                  : pkg.sourceMaterialName
                  ? `资料：${pkg.sourceMaterialName}`
                  : '课程资料专项';

              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => openTaskDetail(pkg.id)}
                  className="w-full px-5 py-4 text-left hover:bg-[#f7f6fa] transition-colors cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-[#7c7689] truncate">{subHint}</span>
                    {stInfo.stage === 'graded' ? (
                      <span className="h-5.5 px-2.5 rounded-full bg-[#efeaf9] text-[#6855b5] font-semibold inline-flex items-center shrink-0 tabular-nums">
                        已批改 {stInfo.finalScore} 分
                      </span>
                    ) : stInfo.stage === 'ungraded' ? (
                      <span className="h-5.5 px-2.5 rounded-full bg-[#fbf0e6] text-[#a85928] font-semibold inline-flex items-center shrink-0">
                        待批改
                      </span>
                    ) : (
                      <span className="text-[#8a8596] shrink-0 tabular-nums">
                        {pkg.deadline} 截止
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[16px] font-semibold text-[#1d1b24] leading-snug">
                      {pkg.title}
                    </div>
                    <SoftChevronIcon size={16} className="text-[#bab5c4] shrink-0" />
                  </div>
                </button>
              );
            })}

            {shownTasks.length === 0 && (
              <div className="py-10 px-4">
                <AfterBellEmptyState
                  title={
                    courseTaskOrigin === 'lesson_post'
                      ? '本课程暂无课后巩固题'
                      : '本课程暂无资料练习题'
                  }
                  subtitle="老师下发题目后将按归属课次或关联课件自动出现在此处"
                  pose="calm"
                />
              </div>
            )}
          </div>
        </div>
      );
    })();

  // ==================== 独立二级 / 三级界面：往期课堂小结 ====================
  const lessonSummaryListScreen = view.level === 'lesson_summaries' && (
    <StudentLessonSummaryListView
      framed={framed}
      student={student}
      courseTitle={
        view.courseId
          ? courses.find((c) => c.id === view.courseId)?.title || state.opsConfig.courseTitle
          : state.opsConfig.courseTitle
      }
      classNameLabel={studentClass?.name || '电气 2401 班'}
      recaps={
        view.courseId && view.courseId !== 'course-circuits'
          ? []
          : myRecaps
      }
      resources={state.resources}
      packages={myPackages}
      onBack={() => onPopView()}
      onSelectRecap={(recapId) =>
        onPushView({ level: 'lesson_summary_detail', recapId, courseId: view.courseId })
      }
    />
  );

  const activeRecapDetail =
    view.level === 'lesson_summary_detail'
      ? myRecaps.find((r) => r.id === view.recapId) || null
      : null;

  const lessonSummaryDetailScreen =
    view.level === 'lesson_summary_detail' && activeRecapDetail && (
      <StudentLessonSummaryDetailView
        framed={framed}
        student={student}
        recap={activeRecapDetail}
        resources={state.resources}
        packages={myPackages}
        onBack={() => onPopView()}
        onToggleSaveNote={(recapId) => liveActions?.toggleRecapTakeawaySaved?.(recapId)}
        onOpenTaskDetail={(packageId) => openTaskDetail(packageId)}
        onOpenMaterialSheet={(mat) => setMaterialSheet(mat)}
        onAskAssistant={onAskAssistant}
      />
    );

  // ==================== L4C: 学生个人平时分构成与学情 ====================
  const [stuTrendIdx, setStuTrendIdx] = useState(5);
  const stuTrendPoints: TrendPoint[] = useMemo(
    () => [
      { label: '第1讲', score: Math.max(62, student.predictedGrade - 10), rate: 80 },
      { label: '第2讲', score: Math.max(65, student.predictedGrade - 7), rate: 84 },
      { label: '第3讲', score: Math.max(66, student.predictedGrade - 8), rate: 85 },
      { label: '第4讲', score: Math.max(70, student.predictedGrade - 4), rate: 88 },
      { label: '第5讲', score: Math.max(72, student.predictedGrade - 2), rate: 90 },
      { label: '本讲', score: student.predictedGrade, rate: student.taskCompletionRate },
    ],
    [student.predictedGrade, student.taskCompletionRate]
  );

  // ==================== L4D: 学生「平时分与学情」（Copilot + Wise 极简成长仪表，零卡片套叠） ====================
  const courseAnalyticsScreen =
    view.level === 'course_analytics' &&
    activeCourse &&
    (() => {
      const gb = computeStudentGradeBreakdown(student);
      const curPt = stuTrendPoints[stuTrendIdx] || stuTrendPoints[5];
      const myKps = state.knowledgePoints
        .map((kp) => ({ kp, val: student.mastery[kp.id] ?? 76 }))
        .sort((a, b) => a.val - b.val);
      const weakKps = myKps.filter((x) => x.val < 80);

      return (
        <div className="muse-subpage bg-white">
          <MuseSubpageHeader
            framed={framed}
            title="平时分与学情"
            subtitle={activeCourse.title}
            onBack={() => onPopView()}
          />

          <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
            {/* 顶部主分数 + 四维发丝条（零卡片套叠、零双圆环重复） */}
            <section className="px-5 pt-4 pb-6 border-b border-[#F1F0F6] space-y-5">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[12.5px] text-[#8E8B9E]">综合平时分</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-[40px] font-semibold tracking-tight text-[#15141E] tabular-nums leading-none">
                      {gb.finalRegularScore}
                    </span>
                    {gb.classroomBonus > 0 && (
                      <span className="text-[12.5px] font-medium text-[#6355D8] tabular-nums">
                        含互动 +{gb.classroomBonus}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right text-[12px] text-[#8E8B9E] tabular-nums">
                  <div>出勤 {gb.attendanceLabel}</div>
                  <div className="mt-0.5">任务完成 {student.taskCompletionRate}%</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-1">
                {[
                  { label: '课堂', score: gb.classroomScore, pct: '20%' },
                  { label: '作业', score: gb.homeworkScore, pct: '35%' },
                  { label: '测试', score: gb.testScore, pct: '20%' },
                  { label: '考试', score: gb.examScore, pct: '25%' },
                ].map((d) => (
                  <div key={d.label} className="space-y-1.5 min-w-0">
                    <div className="flex items-baseline justify-between gap-1 tabular-nums">
                      <span className="text-[11.5px] text-[#8E8B9E] shrink-0">{d.label}</span>
                      <span className="text-[13.5px] font-semibold text-[#161520]">{d.score}</span>
                    </div>
                    <div className="h-[3.5px] w-full rounded-full bg-[#F1F0F6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#181722]"
                        style={{ width: `${Math.min(100, d.score)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Wise 极简个人走势圆角柱图（动态量程对比） */}
            <section className="px-5 py-5 border-b border-[#F1F0F6]">
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-[13.5px] font-semibold text-[#161520]">近期成绩走势</span>
                <span className="text-[12.5px] text-[#6355D8] font-medium tabular-nums">
                  {curPt.label} · {curPt.score} 分
                </span>
              </div>
              {(() => {
                const minS = Math.min(...stuTrendPoints.map((x) => x.score)) - 5;
                const maxS = Math.max(...stuTrendPoints.map((x) => x.score)) + 1;
                const span = Math.max(6, maxS - minS);
                return (
                  <div className="h-[118px] grid grid-cols-6 gap-3 items-end">
                    {stuTrendPoints.map((pt, idx) => {
                      const active = idx === stuTrendIdx;
                      const barPx = Math.round(24 + ((pt.score - minS) / span) * 60);
                      return (
                        <button
                          key={pt.label}
                          type="button"
                          onClick={() => setStuTrendIdx(idx)}
                          className="h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer"
                        >
                          <span
                            className={`text-[11px] tabular-nums ${
                              active ? 'text-[#6355D8] font-semibold opacity-100' : 'opacity-0'
                            }`}
                          >
                            {pt.score}
                          </span>
                          <div
                            className={`w-full rounded-[9px] transition-all duration-300 ${
                              active ? 'bg-[#6355D8]' : 'bg-[#ECEAF5]'
                            }`}
                            style={{ height: `${barPx}px` }}
                          />
                          <span
                            className={`text-[11px] tabular-nums ${
                              active ? 'text-[#161520] font-semibold' : 'text-[#9A97A8]'
                            }`}
                          >
                            {pt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </section>

            {/* 极简下划线三栏：章节掌握 | 薄弱提分 | 成长记录 */}
            <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-3">
              {(
                [
                  { key: 'mastery', label: '章节掌握' },
                  { key: 'weak', label: `待巩固 (${weakKps.length})` },
                  { key: 'logs', label: '表现记录' },
                ] as const
              ).map((t) => {
                const active = analyticsTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAnalyticsTab(t.key)}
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

            {analyticsTab === 'mastery' && (
              <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
                {myKps.map(({ kp, val }) => (
                  <div key={kp.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[14px]">
                      <span className="font-medium text-[#161520]">{kp.shortLabel}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#161520] tabular-nums">{val}%</span>
                        <button
                          type="button"
                          onClick={() =>
                            onAskAssistant(`帮我针对「${kp.title}」出一道巩固题并分步讲解`)
                          }
                          className="text-[12.5px] font-medium text-[#6355D8] cursor-pointer"
                        >
                          去练习
                        </button>
                      </div>
                    </div>
                    <div className="h-[4px] w-full rounded-full bg-[#F1F0F6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6355D8]"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {analyticsTab === 'weak' && (
              <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
                {weakKps.length === 0 ? (
                  <div className="py-12 text-center text-[13px] text-[#9A97A8]">各章节均已达标</div>
                ) : (
                  weakKps.map(({ kp, val }) => (
                    <div key={kp.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium text-[#161520]">{kp.shortLabel}</div>
                        <div className="text-[12px] text-[#8E8B9E] truncate mt-0.5">{kp.commonPitfall}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onAskAssistant(`我目前「${kp.title}」掌握度为 ${val}%，请用直观例子帮我补齐易错点`)
                        }
                        className="h-8 px-3.5 rounded-full bg-[#181722] text-white text-[12px] font-medium shrink-0 cursor-pointer"
                      >
                        专项突破
                      </button>
                    </div>
                  ))
                )}
              </section>
            )}

            {analyticsTab === 'logs' && (
              <section className="px-5 pt-2 divide-y divide-[#F3F2F7]">
                {student.evidenceLogs.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[14.5px] font-medium text-[#161520]">{ev.title}</span>
                      <span className="text-[11.5px] text-[#9A97A8] shrink-0 tabular-nums">{ev.date}</span>
                    </div>
                    <p className="text-[12.5px] text-[#7D7A8E] leading-[1.55]">{ev.excerpt}</p>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      );
    })();

  // ==================== L2: 学生「我的作业」（Things 3 极简清爽列表，消灭双层药丸筛选） ====================
  const homeworkListScreen =
    view.level === 'homework' &&
    (() => {
      const baseList =
        statusTab === 'pending'
          ? pendingPackages
          : statusTab === 'ungraded'
          ? ungradedPackages
          : gradedPackages;

      const filtered = baseList.filter((p) => {
        const pOrigin: TaskOrigin = p.taskOrigin || 'material_self';
        if (originFilter !== 'all' && pOrigin !== originFilter) return false;
        if (categoryFilter !== '全部' && p.category !== categoryFilter) return false;
        return true;
      });

      const activeFilters = (originFilter !== 'all' ? 1 : 0) + (categoryFilter !== '全部' ? 1 : 0);

      return (
        <div className="muse-subpage bg-white">
          <MuseSubpageHeader
            framed={framed}
            title="我的作业"
            onBack={() => onPopView()}
            rightSlot={
              <button
                type="button"
                onClick={() => setHwFilterSheetOpen(true)}
                className={`h-8 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  activeFilters > 0 ? 'bg-[#181722] text-white' : 'bg-[#F5F4F8] text-[#282638]'
                }`}
              >
                <SlidersHorizontal size={12.5} />
                <span>筛选{activeFilters > 0 ? ` (${activeFilters})` : ''}</span>
              </button>
            }
          />

          {/* 单行下划线状态切换：待完成 | 待批改 | 已批改 */}
          <nav className="px-5 border-b border-[#F1F0F6] grid grid-cols-3 shrink-0">
            {(
              [
                { key: 'pending', label: `待完成 ${pendingPackages.length}` },
                { key: 'ungraded', label: `待批改 ${ungradedPackages.length}` },
                { key: 'graded', label: `已批改 ${gradedPackages.length}` },
              ] as const
            ).map((t) => {
              const active = statusTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusTab(t.key)}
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

          {/* 纯净发丝线任务列表（每行 2 层视觉，零彩色胶囊轰炸） */}
          <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-10 divide-y divide-[#F2F1F7]">
            {filtered.map((pkg) => {
              const stInfo = resolveStudentPkgStatus(pkg, student.id);
              const originLabel = getStudentOriginLabel(pkg.taskOrigin);

              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => openTaskDetail(pkg.id)}
                  className="w-full py-4 text-left flex items-center justify-between gap-3 active:bg-[#FAFAFC] cursor-pointer transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[12px] text-[#8E8B9E] tabular-nums">
                      {originLabel} · {pkg.category} · {pkg.deadline} 截止
                    </div>
                    <div className="text-[15.5px] font-semibold text-[#161520] truncate leading-snug">
                      {pkg.title}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {stInfo.stage === 'graded' ? (
                      <span className="text-[17px] font-semibold text-[#6355D8] tabular-nums">
                        {stInfo.finalScore}
                      </span>
                    ) : stInfo.stage === 'ungraded' ? (
                      <span className="text-[12.5px] text-[#C67434] font-medium">批阅中</span>
                    ) : null}
                    <ChevronRight size={15.5} className="text-[#C2BFCE]" />
                  </div>
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="py-16 text-center text-[13.5px] text-[#9A97A8]">当前列表暂无作业任务</div>
            )}
          </div>

          {/* 整合筛选抽屉 */}
          {hwFilterSheetOpen && (
            <div className="muse-sheet-backdrop z-50" onClick={() => setHwFilterSheetOpen(false)}>
              <div className="muse-sheet-panel space-y-5" onClick={(e) => e.stopPropagation()}>
                <div className="muse-sheet-handle" />
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-semibold text-[#161520]">筛选作业</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOriginFilter('all');
                      setCategoryFilter('全部');
                    }}
                    className="text-[13px] text-[#6355D8] cursor-pointer"
                  >
                    重置
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="text-[12.5px] text-[#8E8B9E]">任务来源</div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { key: 'all', label: '全部来源' },
                        { key: 'lesson_post', label: '课后巩固' },
                        { key: 'material_self', label: '资料练习' },
                      ] as const
                    ).map((org) => (
                      <button
                        key={org.key}
                        type="button"
                        onClick={() => setOriginFilter(org.key)}
                        className={`h-8.5 px-3.5 rounded-full text-[13px] cursor-pointer ${
                          originFilter === org.key
                            ? 'bg-[#181722] text-white font-medium'
                            : 'bg-[#F5F4F8] text-[#4E4A62]'
                        }`}
                      >
                        {org.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[12.5px] text-[#8E8B9E]">任务类型</div>
                  <div className="flex flex-wrap gap-2">
                    {(['全部', '作业', '测试', '考试'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`h-8.5 px-4 rounded-full text-[13px] cursor-pointer ${
                          categoryFilter === cat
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
                  onClick={() => setHwFilterSheetOpen(false)}
                  className="w-full h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
                >
                  完成
                </button>
              </div>
            </div>
          )}
        </div>
      );
    })();

  // ==================== 作业/考卷信息 + 圆圈答题卡（一整个纯纸面细线连贯排版，按返回精准退回来源页！） ====================
  const taskDetailScreen =
    view.level === 'task_detail' &&
    activePackage &&
    (() => {
      const stInfo = resolveStudentPkgStatus(activePackage, student.id);
      const isGraded = stInfo.stage === 'graded';
      const isUngraded = stInfo.stage === 'ungraded';
      const effectiveAnswers = stInfo.sub?.answers || activePackage.studentAnswers || {};

      const grouped: {
        kind: TaskQuestionKind;
        label: string;
        items: { q: TaskQuestion; index: number }[];
      }[] = (['choice', 'blank', 'short'] as TaskQuestionKind[])
        .map((kind) => ({
          kind,
          label: KIND_LABEL[kind],
          items: activePackage.questions
            .map((q, index) => ({ q, index }))
            .filter((entry) => entry.q.kind === kind),
        }))
        .filter((g) => g.items.length > 0);

      const answeredTotal = activePackage.questions.filter((q) =>
        isQuestionAnswered(q, effectiveAnswers, activePackage.studentAttachments)
      ).length;

      let rightCount = 0;
      let wrongCount = 0;
      if (isGraded) {
        activePackage.questions.forEach((q) => {
          const res = checkObjectiveCorrect(q, effectiveAnswers[q.id]);
          if (res === true) rightCount += 1;
          else if (res === false) wrongCount += 1;
        });
      }

      const infoLabel =
        activePackage.category === '考试'
          ? '考卷信息'
          : activePackage.category === '测试'
          ? '测试信息'
          : '作业信息';

      return (
        <div className="muse-subpage bg-white">
          <MuseSubpageHeader
            framed={framed}
            title={infoLabel}
            onBack={() => onPopView()}
          />

          <div className="flex-1 overflow-y-auto no-scrollbar">
            {/* 纯白编辑式考卷封面 */}
            <section className="px-5 pt-4 pb-5 border-b border-[#F1F0F6] space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[12.5px] text-[#8E8B9E] tabular-nums">
                  {getStudentOriginLabel(activePackage.taskOrigin)} · {activePackage.category} · {activePackage.questions.length} 题
                </span>
                {isGraded && stInfo.finalScore !== null && (
                  <span className="text-[26px] font-semibold text-[#6355D8] tabular-nums leading-none">
                    {stInfo.finalScore}
                    <span className="text-[12px] font-normal text-[#8E8B9E] ml-0.5">分</span>
                  </span>
                )}
                {isUngraded && (
                  <span className="text-[12.5px] font-medium text-[#C67434]">等待老师批改</span>
                )}
              </div>

              <h1 className="text-[20px] font-semibold text-[#161520] leading-snug">
                {activePackage.title}
              </h1>

              {isGraded && (
                <div className="pl-3 relative space-y-1">
                  <span className="absolute left-0 top-1 bottom-1 w-[2.5px] rounded-full bg-[#6355D8]" />
                  <p className="text-[13.5px] leading-[1.6] text-[#454254]">{stInfo.comment}</p>
                  {(rightCount > 0 || wrongCount > 0) && (
                    <div className="text-[12px] text-[#8E8B9E] tabular-nums">
                      客观题答对 {rightCount} 题 · 答错 {wrongCount} 题
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 极简三行发丝线考卷规格 */}
            <section className="px-5 divide-y divide-[#F3F2F7] border-b border-[#F1F0F6] text-[14px]">
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#8E8B9E]">课程</span>
                <span className="font-medium text-[#161520]">
                  {activePackage.courseName || state.opsConfig.courseTitle}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#8E8B9E]">截止</span>
                <span className="font-medium text-[#161520] tabular-nums">{activePackage.deadline}</span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-[#8E8B9E]">时长</span>
                <span className="font-medium text-[#161520]">{activePackage.durationLabel || '不限时'}</span>
              </div>
              {activePackage.notice && (
                <div className="py-3 text-[13px] text-[#6E6B7E] leading-[1.6]">
                  {activePackage.notice}
                </div>
              )}
            </section>

            {/* 极简圆形答题卡 */}
            <section className="px-5 py-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[14.5px] font-semibold text-[#161520] tabular-nums">
                  {isGraded ? '批改答题卡' : `答题卡 ${answeredTotal}/${activePackage.questions.length}`}
                </div>
                {isGraded ? (
                  <div className="flex items-center gap-3 text-[11.5px] text-[#8E8B9E]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#3C8D70]" />
                      对
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#D9534F]" />
                      错
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#6355D8]" />
                      主观
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-[11.5px] text-[#8E8B9E]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#181722]" />
                      已答
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full border border-[#CFCBD9]" />
                      未答
                    </span>
                  </div>
                )}
              </div>

              {grouped.map((group) => (
                <div key={group.kind} className="space-y-2.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#4E4A62] font-medium">{group.label}</span>
                    <span className="text-[#A09DAE] tabular-nums">{group.items.length} 题</span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {group.items.map(({ q, index }) => {
                      const done = isQuestionAnswered(
                        q,
                        effectiveAnswers,
                        activePackage.studentAttachments
                      );
                      const objRes = isGraded ? checkObjectiveCorrect(q, effectiveAnswers[q.id]) : null;

                      let circleCls = done
                        ? 'bg-[#181722] text-white'
                        : 'border border-[#DDD9E6] text-[#5C596D] bg-white';
                      if (isGraded) {
                        if (objRes === true) circleCls = 'bg-[#EEF8F4] text-[#2B7A5D] border border-[#BDE4D5]';
                        else if (objRes === false) circleCls = 'bg-[#FDF1F0] text-[#C94844] border border-[#F2C3C1]';
                        else circleCls = 'bg-[#F3F0FC] text-[#5B4BC8] border border-[#D8CFF5]';
                      }

                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            if (stInfo.stage !== 'pending') {
                              setSolvingIndex(index);
                              onPushView({
                                level: 'task_solving',
                                packageId: activePackage.id,
                                readOnly: true,
                              });
                            } else {
                              setPendingStartIndex(index);
                              setStartConfirmOpen(true);
                            }
                          }}
                          className={`w-10 h-10 rounded-full text-[14px] font-semibold grid place-items-center cursor-pointer active:scale-90 transition-transform tabular-nums ${circleCls}`}
                        >
                          {index + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          </div>

          <div className="px-5 py-3.5 border-t border-[#F1F0F6] bg-white shrink-0">
            {stInfo.stage === 'pending' ? (
              <button
                type="button"
                onClick={() => {
                  setPendingStartIndex(0);
                  setStartConfirmOpen(true);
                }}
                className="w-full h-11.5 rounded-full bg-[#181722] text-white text-[15px] font-medium cursor-pointer"
              >
                开始做题
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSolvingIndex(0);
                    onPushView({ level: 'task_solving', packageId: activePackage.id, readOnly: true });
                  }}
                  className={
                    activePackage.enableExtension
                      ? 'flex-1 h-11 rounded-full bg-[#F5F4F8] text-[#181722] text-[14px] font-medium cursor-pointer'
                      : 'w-full h-11 rounded-full bg-[#181722] text-white text-[14.5px] font-medium cursor-pointer'
                  }
                >
                  {isGraded ? '查看错题与解析' : '查看作答'}
                </button>
                {activePackage.enableExtension && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveExtQIdx(0);
                      onPushView({ level: 'task_extensions', packageId: activePackage.id });
                    }}
                    className="flex-1 h-11 rounded-full bg-[#181722] text-white text-[14px] font-medium cursor-pointer"
                  >
                    拓展问答
                  </button>
                )}
              </div>
            )}
          </div>

          {startConfirmOpen && (
            <div className="muse-dialog-backdrop" onClick={() => setStartConfirmOpen(false)}>
              <div className="muse-dialog-card" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-[18px] font-semibold text-[#1d1b20]">开始做题</h3>
                <p className="mt-2 text-[14.5px] text-[#5e5a66] leading-[1.6]">
                  {activePackage.courseName || state.opsConfig.courseTitle} · {activePackage.title}，共{' '}
                  {activePackage.questions.length} 题，时长 {activePackage.durationLabel || '不限时'}。
                </p>
                <div className="mt-6 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStartConfirmOpen(false)}
                    className="muse-soft-btn flex-1 h-11 text-[14.5px]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartConfirmOpen(false);
                      setSubmitConfirmOpen(false);
                      setSheetCardOpen(false);
                      setSolvingIndex(pendingStartIndex);
                      onPushView({ level: 'task_solving', packageId: activePackage.id });
                    }}
                    className="muse-pill-dark flex-1 h-11 text-[14.5px] font-medium"
                  >
                    开始
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    })();

  // ==================== 一题一页沉浸做题 + 已批改对错对照模式 ====================
  const taskSolvingScreen =
    view.level === 'task_solving' &&
    activePackage &&
    (() => {
      const stInfo = resolveStudentPkgStatus(activePackage, student.id);
      const isGradedReview = stInfo.stage === 'graded';
      const readOnly = Boolean(view.readOnly || stInfo.stage !== 'pending');
      const answers = stInfo.sub?.answers || activePackage.studentAnswers || {};
      const attachments = activePackage.studentAttachments || {};
      const totalQuestions = activePackage.questions.length;
      const safeIdx = Math.min(solvingIndex, Math.max(0, totalQuestions - 1));
      const currentQ = activePackage.questions[safeIdx];
      const currentVal = currentQ ? answers[currentQ.id] : undefined;
      const currentImgs = currentQ
        ? attachments[currentQ.id] ||
          (currentQ.kind === 'short' ? stInfo.sub?.attachmentImages || [] : [])
        : [];
      const isLast = safeIdx === totalQuestions - 1;

      const currentObjRight =
        isGradedReview && currentQ ? checkObjectiveCorrect(currentQ, currentVal) : null;

      const doneIndices: number[] = [];
      const undoneIndices: number[] = [];
      activePackage.questions.forEach((q, idx) => {
        if (isQuestionAnswered(q, answers, attachments)) doneIndices.push(idx + 1);
        else undoneIndices.push(idx + 1);
      });

      const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!currentQ) return;
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        files.forEach((file) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              onSaveTaskAttachment?.(activePackage.id, currentQ.id, [...currentImgs, reader.result]);
            }
          };
          reader.readAsDataURL(file);
        });
        e.target.value = '';
      };

      const handleAttachSamplePhoto = () => {
        if (!currentQ) return;
        const sample = './teacher-assets/hw-preview-lin.png';
        if (!currentImgs.includes(sample)) {
          onSaveTaskAttachment?.(activePackage.id, currentQ.id, [...currentImgs, sample]);
        }
      };

      const handleRemoveImg = (imgIdx: number) => {
        if (!currentQ) return;
        const next = currentImgs.filter((_, i) => i !== imgIdx);
        onSaveTaskAttachment?.(activePackage.id, currentQ.id, next);
      };

      const onSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        pageGestureRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastT: performance.now(),
          vx: 0,
          lockedAxis: null,
          active: true,
        };
      };

      const onSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const g = pageGestureRef.current;
        if (!g || !g.active) return;
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;

        if (!g.lockedAxis) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          g.lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        }
        if (g.lockedAxis !== 'x') return;

        const now = performance.now();
        const dt = Math.max(8, now - g.lastT);
        g.vx = ((e.clientX - g.lastX) / dt) * 1000;
        g.lastX = e.clientX;
        g.lastT = now;

        const atEdge = (safeIdx === 0 && dx > 0) || (isLast && dx < 0);
        const dampedDx = atEdge ? dx * 0.26 : dx;
        setPageDragX(Math.max(-280, Math.min(280, dampedDx)));

        const s = Math.max(0, Math.min(0.08, (Math.abs(g.vx) / 2600) * 0.08));
        setPageStretch({ sx: 1 + s, sy: 1 / (1 + s) });
      };

      const onSheetPointerEnd = () => {
        const g = pageGestureRef.current;
        pageGestureRef.current = null;
        setPageStretch({ sx: 1, sy: 1 });
        if (!g || g.lockedAxis !== 'x') {
          setPageDragX(0);
          return;
        }
        const pageW = 320;
        const goPrev = safeIdx > 0 && (pageDragX > pageW * 0.5 || g.vx > 500);
        const goNext = !isLast && (pageDragX < -pageW * 0.5 || g.vx < -500);
        setPageDragX(0);
        if (goPrev) setSolvingIndex((i) => Math.max(0, i - 1));
        else if (goNext) setSolvingIndex((i) => Math.min(totalQuestions - 1, i + 1));
      };

      return (
        <div className="muse-subpage bg-white">
          <MuseSubpageHeader
            framed={framed}
            title={isGradedReview ? `解析 · ${stInfo.finalScore} 分` : activePackage.category}
            onBack={() => onPopView()}
            rightSlot={
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-[#161520] tabular-nums">
                  {safeIdx + 1}
                  <span className="text-[#A09DAE] font-normal">/{totalQuestions}</span>
                </span>
                <button
                  type="button"
                  aria-label="答题卡"
                  onClick={() => setSheetCardOpen(true)}
                  className="w-8 h-8 rounded-full bg-[#F5F4F8] text-[#282638] grid place-items-center cursor-pointer"
                >
                  <SoftSheetCirclesIcon size={16} />
                </button>
              </div>
            }
          />

          {/* 彻底替换粗紫色横条（Image 38）：改用 Brilliant / Stories 级 2px 极细分段步进条，支持直接点击跳题 */}
          <div className="px-5 pt-1 pb-2 flex items-center gap-1.5 shrink-0">
            {activePackage.questions.map((q, i) => {
              const active = i === safeIdx;
              const answered = isQuestionAnswered(q, answers, attachments);
              const obj = isGradedReview ? checkObjectiveCorrect(q, answers[q.id]) : null;
              let segColor = 'bg-[#EFEFF5]';
              if (isGradedReview) {
                if (active) segColor = 'bg-[#181722]';
                else if (obj === true) segColor = 'bg-[#8FD0B7]';
                else if (obj === false) segColor = 'bg-[#ECA39E]';
                else segColor = 'bg-[#C4B8EE]';
              } else {
                if (active) segColor = 'bg-[#181722]';
                else if (answered) segColor = 'bg-[#B9B3CC]';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={`跳至第 ${i + 1} 题`}
                  onClick={() => setSolvingIndex(i)}
                  className={`flex-1 h-[2.5px] rounded-full transition-colors cursor-pointer ${segColor}`}
                />
              );
            })}
          </div>

          <motion.div
            key={currentQ?.id || safeIdx}
            onPointerDown={onSheetPointerDown}
            onPointerMove={onSheetPointerMove}
            onPointerUp={onSheetPointerEnd}
            onPointerCancel={onSheetPointerEnd}
            initial={{ opacity: 0.78, x: 14 }}
            animate={{
              opacity: 1,
              x: pageDragX,
              scaleX: pageStretch.sx,
              scaleY: pageStretch.sy,
            }}
            transition={pageGestureRef.current?.active ? { duration: 0.03 } : SPRING_ELASTIC}
            className="flex-1 overflow-y-auto px-5 pt-5 pb-6 flex flex-col justify-between no-scrollbar"
          >
            {currentQ && (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[#8E8B9E]">{KIND_LABEL[currentQ.kind]}</span>
                    {isGradedReview && currentObjRight === true && (
                      <span className="text-[#3C8D70] font-medium inline-flex items-center gap-1">
                        <Check size={13} strokeWidth={2.4} />
                        <span>回答正确</span>
                      </span>
                    )}
                    {isGradedReview && currentObjRight === false && (
                      <span className="text-[#D9534F] font-medium">回答有误</span>
                    )}
                    {isGradedReview && currentObjRight === null && (
                      <span className="text-[#6355D8] font-medium">主观题已阅</span>
                    )}
                  </div>

                  <p className="mt-2.5 text-[17.5px] font-medium text-[#161520] leading-[1.7]">
                    {safeIdx + 1}. {currentQ.prompt}
                  </p>
                </div>

                {currentQ.kind === 'choice' && currentQ.options && (
                  <div className="pt-2 space-y-2">
                    {currentQ.options.map((opt, optIdx) => {
                      const selected = currentVal === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={readOnly}
                          data-selected={selected}
                          onClick={() => onSaveTaskAnswer?.(activePackage.id, currentQ.id, optIdx)}
                          className="muse-choice-row"
                        >
                          <span className="muse-choice-letter">{String.fromCharCode(65 + optIdx)}</span>
                          <span className="muse-choice-text">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQ.kind === 'blank' && (
                  <div className="pt-4">
                    <input
                      type="text"
                      disabled={readOnly}
                      value={typeof currentVal === 'string' ? currentVal : ''}
                      onChange={(e) => onSaveTaskAnswer?.(activePackage.id, currentQ.id, e.target.value)}
                      placeholder="请在此输入答案"
                      className="muse-blank-input text-[16.5px]"
                    />
                  </div>
                )}

                {currentQ.kind === 'short' && (
                  <div className="space-y-4">
                    <textarea
                      rows={5}
                      disabled={readOnly}
                      value={
                        typeof currentVal === 'string'
                          ? currentVal
                          : stInfo.sub?.shortAnswerText || ''
                      }
                      onChange={(e) => onSaveTaskAnswer?.(activePackage.id, currentQ.id, e.target.value)}
                      placeholder="输入你的推导过程或解题思路…"
                      className="w-full rounded-[18px] bg-[#f4f3f6] p-4 text-[15px] text-[#1d1b20] leading-[1.68] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8] resize-none"
                    />

                    <div className="space-y-2.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleFilePicked}
                        className="hidden"
                      />

                      {!readOnly && (
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="muse-soft-btn h-10 px-4"
                          >
                            <SoftCameraIcon size={18} />
                            <span>拍照 / 上传图片</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAttachSamplePhoto}
                            className="h-10 px-3.5 rounded-full text-[13px] font-medium text-[#6855b5] bg-[#f1ecfa] cursor-pointer"
                          >
                            手写解答示例
                          </button>
                        </div>
                      )}

                      {currentImgs.length > 0 && (
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          {currentImgs.map((src, i) => (
                            <AfterBellExpandableImage
                              key={i}
                              layoutId={`student-short-img-${currentQ.id}-${i}`}
                              src={src}
                              alt={`答题图片 ${i + 1}`}
                              thumbClassName="w-full aspect-[4/3]"
                              onRemove={!readOnly ? () => handleRemoveImg(i) : undefined}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isGradedReview && (
                  <div className="pt-4 border-t border-[#eceae8] space-y-2 text-[14px]">
                    {currentQ.kind === 'choice' && (
                      <div className="flex items-center gap-4 flex-wrap">
                        <span>
                          你的答案：
                          <strong
                            className={
                              currentObjRight ? 'text-[#21664e] ml-1' : 'text-[#b84625] ml-1'
                            }
                          >
                            {typeof currentVal === 'number'
                              ? String.fromCharCode(65 + currentVal)
                              : '未作答'}
                          </strong>
                        </span>
                        <span>
                          标准答案：
                          <strong className="text-[#21664e] ml-1">
                            {String.fromCharCode(65 + (currentQ.correctIndex ?? 0))}
                          </strong>
                        </span>
                      </div>
                    )}

                    {currentQ.kind === 'blank' && (
                      <div className="flex items-center gap-4 flex-wrap">
                        <span>
                          你的填写：
                          <strong
                            className={
                              currentObjRight ? 'text-[#21664e] ml-1' : 'text-[#b84625] ml-1'
                            }
                          >
                            {typeof currentVal === 'string' && currentVal.trim()
                              ? currentVal
                              : '未填写'}
                          </strong>
                        </span>
                        <span>
                          标准答案：
                          <strong className="text-[#21664e] ml-1">
                            {currentQ.referenceAnswer || '见解析'}
                          </strong>
                        </span>
                      </div>
                    )}

                    {currentQ.kind === 'short' && (
                      <div className="space-y-1">
                        <div className="text-[12.5px] font-semibold text-[#6855b5]">
                          参考答案与评分标准
                        </div>
                        <p className="text-[13.5px] text-[#454052] leading-[1.6]">
                          {currentQ.referenceAnswer || '按关键方程与物理量符号给分。'}
                        </p>
                      </div>
                    )}

                    {currentQ.explanation && (
                      <p className="text-[13.5px] text-[#555064] leading-[1.6]">
                        解析：{currentQ.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {currentQ && (
              <div className="pt-8 flex items-center justify-between">
                <span className="text-[11.5px] text-[#a29cb0]">支持左右拖动题页翻题</span>
                <button
                  type="button"
                  onClick={(e) => {
                    softPress(e.currentTarget, 0.7);
                    onAskAssistant(
                      currentObjRight === false
                        ? `这道题我做错了，请帮我深入剖析一下为什么不能选我的答案：${currentQ.prompt}`
                        : `帮我引导一下这道${KIND_LABEL[currentQ.kind]}的思路：${currentQ.prompt}`
                    );
                  }}
                  className="muse-soft-btn"
                >
                  <BunnyIcon size={18} strokeWidth={2} />
                  <span>{currentObjRight === false ? '问小铃这道错题' : '问小铃'}</span>
                </button>
              </div>
            )}
          </motion.div>

          <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] flex items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setSolvingIndex((i) => Math.max(0, i - 1))}
              className="muse-soft-btn h-11 px-4 disabled:opacity-35"
            >
              上一题
            </button>

            <div className="flex items-center gap-2">
              {!isLast && !readOnly && (
                <button
                  type="button"
                  onClick={() => setSolvingIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                  className="muse-soft-btn h-11 px-4 text-[#6d6973]"
                >
                  跳过
                </button>
              )}

              {!isLast ? (
                <button
                  type="button"
                  onClick={() => setSolvingIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                  className="muse-pill-dark h-11 px-6 text-[14.5px] font-medium"
                >
                  下一题
                </button>
              ) : !readOnly ? (
                <button
                  type="button"
                  onClick={() => setSubmitConfirmOpen(true)}
                  className="muse-pill-dark h-11 px-7 text-[15px] font-medium"
                >
                  提交
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onPopView()}
                  className="muse-pill-dark h-11 px-6 text-[14.5px] font-medium"
                >
                  返回答题卡
                </button>
              )}
            </div>
          </div>

          {sheetCardOpen && (
            <div className="muse-sheet-backdrop" onClick={() => setSheetCardOpen(false)}>
              <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
                <div className="muse-sheet-handle" />
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-semibold text-[#1d1b20] tabular-nums">
                    {isGradedReview
                      ? '批改答题卡'
                      : `答题卡（${doneIndices.length}/${totalQuestions}）`}
                  </span>
                  {isGradedReview ? (
                    <div className="flex items-center gap-2.5 text-[12px] text-[#7a7680]">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#2f7a61]" />
                        答对
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#c95634]" />
                        答错
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-[12px] text-[#7a7680]">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#232027]" />
                        已作答
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-[#cbc6d2]" />
                        未作答
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 py-1">
                  {activePackage.questions.map((q, idx) => {
                    const done = isQuestionAnswered(q, answers, attachments);
                    const current = idx === safeIdx;
                    const objRes = isGradedReview ? checkObjectiveCorrect(q, answers[q.id]) : null;

                    let style: React.CSSProperties = done
                      ? {
                          background: '#232027',
                          color: '#ffffff',
                          boxShadow: current ? '0 0 0 3px rgba(104,85,181,0.32)' : undefined,
                        }
                      : {
                          border: current ? '2px solid #6855b5' : '1.5px solid #d4d0db',
                          color: current ? '#6855b5' : '#5d5966',
                        };

                    if (isGradedReview) {
                      style =
                        objRes === true
                          ? { background: '#e9f5f0', color: '#21664e', border: '1.5px solid #a9d9c8' }
                          : objRes === false
                          ? { background: '#fceee9', color: '#b84625', border: '1.5px solid #efb9a8' }
                          : { background: '#f1ecfc', color: '#5d47b8', border: '1.5px solid #cfc3f2' };
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setSolvingIndex(idx);
                          setSheetCardOpen(false);
                        }}
                        className="w-10 h-10 rounded-full text-[14.5px] font-semibold grid place-items-center cursor-pointer tabular-nums"
                        style={style}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetCardOpen(false);
                      setSubmitConfirmOpen(true);
                    }}
                    className="muse-pill-dark w-full h-11 text-[14.5px] font-medium"
                  >
                    提交{activePackage.category}
                  </button>
                )}
              </div>
            </div>
          )}

          {submitConfirmOpen && (
            <div className="muse-dialog-backdrop" onClick={() => setSubmitConfirmOpen(false)}>
              <div className="muse-dialog-card" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-[18px] font-semibold text-[#1d1b20]">提交{activePackage.category}</h3>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  {activePackage.questions.map((q, idx) => {
                    const done = isQuestionAnswered(q, answers, attachments);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        data-done={done}
                        onClick={() => {
                          setSubmitConfirmOpen(false);
                          setSolvingIndex(idx);
                        }}
                        className="muse-q-dot tabular-nums"
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 space-y-1 text-[13.5px] text-[#5e5a66]">
                  <div>
                    已作答：
                    {doneIndices.length > 0
                      ? `第 ${doneIndices.join('、')} 题（共 ${doneIndices.length} 题）`
                      : '暂无'}
                  </div>
                  <div>
                    未作答：
                    {undoneIndices.length > 0
                      ? `第 ${undoneIndices.join('、')} 题（共 ${undoneIndices.length} 题）`
                      : '全部已完成'}
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSubmitConfirmOpen(false)}
                    className="muse-soft-btn flex-1 h-11 text-[14.5px]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSubmitTaskPackage?.(activePackage.id);
                      setSubmitConfirmOpen(false);
                      // 用提交完成页原位替换做题页，避免点返回回到已提交的做题页
                      onReplaceView({ level: 'task_submitted', packageId: activePackage.id });
                    }}
                    className="muse-pill-dark flex-1 h-11 text-[14.5px] font-medium"
                  >
                    确认提交
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    })();

  // ==================== 提交完成页（点返回原路回到进入该题目的页面！） ====================
  const taskSubmittedScreen =
    view.level === 'task_submitted' &&
    activePackage &&
    (() => {
      const hasSubjective = activePackage.questions.some((q) => q.kind === 'short');
      return (
        <div className="muse-subpage">
          <MuseSubpageHeader
            framed={framed}
            title="已提交"
            onBack={() => onPopView(2)}
          />

          <div className="flex-1 overflow-y-auto px-5 pt-8 pb-6 flex flex-col justify-between no-scrollbar">
            <div>
              <div className="relative w-24 h-24 grid place-items-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-2 rounded-full blur-xl opacity-80"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(196,181,253,0.5) 0%, rgba(253,213,184,0.4) 70%, transparent 100%)',
                  }}
                />
                <AfterBellBunnySprite pose="smile" size={86} />
              </div>
              <h2 className="mt-3 text-[22px] font-semibold text-[#1d1b20]">
                {hasSubjective ? '已提交，等待老师复核' : '已提交并完成批改'}
              </h2>
              <p className="mt-1.5 text-[14.5px] text-[#7a7680]">
                {activePackage.title} ·{' '}
                {hasSubjective
                  ? '主观题已送达老师「需过目」队列'
                  : '客观题已自动批阅完成，可随时核对逐题对错'}
              </p>

              {activePackage.enableExtension && (
                <div className="mt-8 pt-6 border-t border-[#eceae8] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[16.5px] font-semibold text-[#1d1b20]">拓展问答</span>
                    <span className="h-6 px-2.5 rounded-full bg-[#f1ecfc] text-[12px] font-semibold text-[#6855b5] inline-flex items-center">
                      选做
                    </span>
                  </div>
                  <p className="text-[14.5px] text-[#55515c] leading-[1.65]">
                    基础题目已经完成了。如果你想再深入一点，每道题还准备了 3 个拓展思考，自由探索，不做也不影响提交。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveExtQIdx(0);
                      onReplaceView({ level: 'task_extensions', packageId: activePackage.id });
                    }}
                    className="muse-pill-dark w-full h-11.5 text-[15px] font-medium mt-2"
                  >
                    探索拓展问答（{activePackage.questions.length * 3} 问）
                  </button>
                </div>
              )}
            </div>

            <div className="pt-8 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  // 弹出 task_submitted，回到当前的作业信息卡（已变成待批改/已批改状态！）
                  onPopView(1);
                }}
                className="muse-pill-dark w-full h-11.5 text-[15px] font-medium"
              >
                {hasSubjective ? '查看已交答卷' : '查看批改对错'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusTab(hasSubjective ? 'ungraded' : 'graded');
                  // 弹出 task_submitted 与 task_detail，直接回到进入这道题之前的原页面！
                  onPopView(2);
                }}
                className="muse-soft-btn w-full h-11.5 text-[15px]"
              >
                完成返回
              </button>
            </div>
          </div>
        </div>
      );
    })();

  // ==================== 拓展问答（返回同样遵循栈回退） ====================
  const taskExtensionsScreen =
    view.level === 'task_extensions' &&
    activePackage &&
    (() => {
      const safeIdx = Math.min(activeExtQIdx, Math.max(0, activePackage.questions.length - 1));
      const currentQ = activePackage.questions[safeIdx];
      const extList = currentQ?.extensions || [
        '如果改变本题中的关键参数，结论会怎样变化？',
        '这道题对应的规律在实际电路测量中有哪些常见偏差？',
        '试着举出一个不能直接套用本题方法的反例。',
      ];
      const extAnswers = activePackage.extensionAnswers || {};

      return (
        <div className="muse-subpage">
          <MuseSubpageHeader
            framed={framed}
            title="拓展问答"
            subtitle="选做 · 自由探索"
            onBack={() => onPopView()}
          />

          <div className="px-5 py-3 border-b border-[#eceae8] flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            {activePackage.questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setActiveExtQIdx(idx)}
                className={`h-8.5 px-4 rounded-full text-[13.5px] shrink-0 transition-colors cursor-pointer tabular-nums ${
                  idx === safeIdx ? 'bg-[#232027] text-white font-medium' : 'bg-[#f3f2f5] text-[#6d6973]'
                }`}
              >
                第 {idx + 1} 题
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar">
            {currentQ && (
              <>
                <div className="px-5 py-4 border-b border-[#eceae8] bg-[#f7f6f8]">
                  <div className="text-[12.5px] text-[#8d8992]">原题 · {KIND_LABEL[currentQ.kind]}</div>
                  <p className="mt-1 text-[14.5px] text-[#3f3b46] leading-[1.6]">{currentQ.prompt}</p>
                </div>

                <div>
                  {extList.slice(0, 3).map((extPrompt, eIdx) => {
                    const extKey = `${currentQ.id}-ext-${eIdx}`;
                    const val = extAnswers[extKey] || '';
                    return (
                      <article key={extKey} className="muse-feed-item">
                        <div className="text-[12.5px] text-[#6855b5] font-semibold mb-1.5">
                          拓展 {eIdx + 1}
                        </div>
                        <p className="text-[15.5px] font-medium text-[#1d1b20] leading-[1.65]">
                          {extPrompt}
                        </p>

                        <textarea
                          rows={2}
                          value={val}
                          onChange={(e) => onSaveExtensionAnswer?.(activePackage.id, extKey, e.target.value)}
                          placeholder="写下你的想法（选填）"
                          className="mt-3 w-full rounded-[14px] bg-[#f4f3f6] p-3 text-[14px] text-[#1d1b20] leading-[1.55] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8] resize-none"
                        />

                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              softPress(e.currentTarget, 0.7);
                              onAskAssistant(
                                `关于原题「${currentQ.prompt}」，我想继续探讨这个拓展问题：${extPrompt}`
                              );
                            }}
                            className="muse-soft-btn"
                          >
                            <BunnyIcon size={18} strokeWidth={2} />
                            <span>和小铃探讨</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] flex items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onPopView()}
              className="muse-soft-btn flex-1 h-11 text-[14.5px]"
            >
              完成返回
            </button>
            {safeIdx < activePackage.questions.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveExtQIdx(safeIdx + 1)}
                className="muse-pill-dark flex-1 h-11 text-[14.5px] font-medium"
              >
                下一题拓展
              </button>
            )}
          </div>
        </div>
      );
    })();

  // 计算实时课堂对应的本节课资料与课后巩固
  const currentLessonTitle = state.liveSession?.lessonTitle || '第 6 章 正弦稳态';
  const liveLessonResources = useMemo(() => {
    const exact = state.resources.filter((r) => r.lessonTitle && r.lessonTitle === currentLessonTitle);
    if (exact.length > 0) return exact;
    const num = currentLessonTitle.match(/第\s*(\d+)\s*[讲章]/)?.[1];
    return num
      ? state.resources.filter((r) => r.chapter.includes(num) || r.lessonTitle?.includes(num))
      : state.resources.slice(0, 2);
  }, [state.resources, currentLessonTitle]);

  const liveLessonTasks = useMemo(
    () =>
      myPackages.filter(
        (p) =>
          p.taskOrigin === 'lesson_post' &&
          (p.lessonTitle === currentLessonTitle || p.id === 'tp-hw-transient')
      ),
    [myPackages, currentLessonTitle]
  );

  const liveClassScreen =
    view.level === 'live_class' &&
    liveActions && (
      <StudentLiveClassView
        framed={framed}
        student={student}
        studentClass={studentClass}
        classmates={classmates}
        courseTitle={state.opsConfig.courseTitle}
        liveSession={state.liveSession}
        lessonRecaps={myRecaps}
        lessonResources={liveLessonResources}
        lessonTasks={liveLessonTasks}
        liveActions={liveActions}
        initialTool={view.initialTool}
        onAskAssistant={onAskAssistant}
        onOpenPastSummaries={() => onPushView({ level: 'lesson_summaries', courseId: 'course-circuits' })}
        onOpenMaterial={(mat) => setMaterialSheet(mat)}
        onOpenLessonTask={(packageId) => openTaskDetail(packageId)}
        onBack={() => onPopView()}
      />
    );

  // 通用课程资料预览抽屉（在课程资料、实时课堂、往期小结详情中均可用）
  const sharedMaterialSheet = materialSheet && (
    <div className="muse-sheet-backdrop z-50" onClick={() => setMaterialSheet(null)}>
      <div className="muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="muse-sheet-handle" />
        <div className="flex items-start gap-3">
          <MuseFileTypeIcon fileType={materialSheet.fileType} size={36} />
          <div className="min-w-0 flex-1">
            <div className="text-[16.5px] font-semibold text-[#1d1b20] leading-snug">
              {materialSheet.name}
            </div>
            <div className="text-[12.5px] text-[#8d8992] mt-1 tabular-nums">
              {materialSheet.lessonTitle || materialSheet.chapter} · {getDisplayExt(materialSheet.fileType)} ·{' '}
              {compactSize(materialSheet.sizeLabel)}
            </div>
          </div>
        </div>
        <p className="text-[14.5px] text-[#48444e] leading-[1.65]">{materialSheet.summary}</p>
        <button
          type="button"
          onClick={() => {
            const name = materialSheet.name;
            setMaterialSheet(null);
            onAskAssistant(`帮我讲讲《${name}》的重点内容`);
          }}
          className="muse-pill-dark w-full h-11.5 text-[15px] font-medium inline-flex items-center justify-center gap-2"
        >
          <BunnyIcon size={20} strokeWidth={2} />
          <span>让小铃导读这份资料</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {homeScreen}
      {coursesScreen}
      {courseDetailScreen}
      {courseMaterialsScreen}
      {courseTasksScreen}
      {courseAnalyticsScreen}
      {lessonSummaryListScreen}
      {lessonSummaryDetailScreen}
      {liveClassScreen}
      {homeworkListScreen}
      {taskDetailScreen}
      {taskSolvingScreen}
      {taskSubmittedScreen}
      {taskExtensionsScreen}
      {sharedMaterialSheet}
    </>
  );
};
