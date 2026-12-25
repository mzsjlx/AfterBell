import {checkObjectiveCorrect} from '../../services/taskSubmission';
export {checkObjectiveCorrect};
import { QuestionDiagram } from './QuestionDiagram';
import { usePreferences } from '../../preferences';
import { ExtensionNotebook, countExtensions } from './ExtensionNotebook';
import {
  ArrowRight as StudyNext,
  ArrowUpRight as Further,
  CalendarDays as DayMark,
  LayoutGrid as Bookshelf,
  Clock3,
  CheckCircle2 as Tick,
  Layers2,
  FileText as PaperText,
  PencilLine,
  ChartNoAxesCombined as StudyTrend,
  NotebookPen,
  Timer,
  Camera,
  Grid2X2,
  List as RowList,
  LibraryBig,
  BookOpenCheck as SunBook,
  NotepadText as SunNote,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  SunLinks,
  SunLine,
  MuseHomeTopBar,
  MusePeekCarousel,
  MuseSubpageHeader,
} from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import { SoftBellIcon, SoftCalendarIcon, SoftPlayIcon } from './MuseIcons';
import {
  AfterBellBunnySprite,
  AfterBellExpandableImage,
  AfterBellSoundBars,
  SPRING_ELASTIC,
  TrendPoint,
} from './AfterBellMotionUI';
import { StudentLiveClassView, StudentLiveIslandBanner, StudentLiveTool } from './StudentLiveClassView';
import {
  StudentLessonSummaryDetailView,
  StudentLessonSummaryListView,
} from './StudentLessonSummariesView';

export type StudentPkgStage = 'pending' | 'ungraded' | 'graded';

export type StudentHomeView =
  | { level: 'home' }
  | { level: 'courses' }
  | { level: 'course_detail'; courseId: string }
  | { level: 'course_materials'; courseId: string; initialMaterialId?: string }
  | { level: 'course_tasks'; courseId: string }
  | { level: 'course_analytics'; courseId: string; page?: 'score' | 'chapters' | 'records'; kpId?: string; recapId?: string; activityId?: string }
  | { level: 'lesson_summaries'; courseId?: string }
  | { level: 'lesson_summary_detail'; recapId: string; courseId?: string }
  | { level: 'live_class'; initialTool?: StudentLiveTool }
  | { level: 'homework'; initialStatus?: StudentPkgStage }
  | { level: 'task_detail'; packageId: string }
  | { level: 'task_solving'; packageId: string; readOnly?: boolean; questionIndex?: number }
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

// 主课由运营设置及学生所在班级提供。其余条目沿用项目既有课表，未接入预览课程。
export function getStudentCourses(state: AppState, student: StudentProfile): StudentCourseMeta[] {
  const studentClass = state.classes.find((c) => c.id === student.classId) || state.classes[0];
  const vals = Object.values(student.mastery);
  const avgMastery = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  const nextLesson = studentClass?.nextLesson?.split(/\s*·\s*/) ?? [];
  const lessonTime = nextLesson[0]?.match(/\b\d{1,2}:\d{2}\b/)?.[0];
  const primaryChapter =
    (nextLesson.length > 1 ? nextLesson.slice(1) : lessonTime ? [] : nextLesson).join(' · ') ||
    state.opsConfig.courseTitle;
  const primaryRoom = studentClass?.room || '地点待定';
  const primarySchedule = lessonTime ? nextLesson[0] : '时间待定';
  return [
    {
      id: 'course-circuits',
      title: state.opsConfig.courseTitle,
      teacher: state.opsConfig.teacherName,
      time: primarySchedule,
      room: primaryRoom,
      chapter: primaryChapter,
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
  ];
}

// The shelf belongs to the student session, independent of which panel opened it.
export function useStudentShelf() {
  const [recentRead, setRecentRead] = useState<string[]>([]);
  const [stuBookmarkedIds, setStuBookmarkedIds] = useState<Record<string, boolean>>({
    'res-1': true,
    'res-2': true,
  });
  const [stuReadIds, setStuReadIds] = useState<Record<string, boolean>>({
    'res-1': true,
    'res-2': true,
    'res-5': true,
  });
  return { recentRead, setRecentRead, stuBookmarkedIds, setStuBookmarkedIds, stuReadIds, setStuReadIds };
}

interface StudentHomeFlowProps {
  shelf: ReturnType<typeof useStudentShelf>;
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
  onSubmitTaskPackage?: (packageId: string) => boolean;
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

export function isQuestionAnswered(
  q: TaskQuestion,
  answers?: Record<string, string | number>,
  attachments?: Record<string, string[]>
): boolean {
  const val = answers?.[q.id];
  if (q.kind === 'choice') return typeof val === 'number';
  const hasText = typeof val === 'string' && val.trim().length > 0;
  const hasImg =
    q.kind === 'short' && Array.isArray(attachments?.[q.id]) && attachments![q.id].length > 0;
  return hasText || hasImg;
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
  if (sub?.reviewStatus === 'needs_revision') {
    return { stage:'pending', sub, finalScore:null, comment:sub.teacherComment || '请检查作答后重新提交。' };
  }
  if (sub && sub.reviewStatus === 'needs_teacher') {
    return {
      stage: 'ungraded',
      sub,
      finalScore: null,
      comment: '答卷已提交，主观题与推导过程正在等待老师批阅确认。',
    };
  }
  const score = sub ? (sub.teacherScore ?? sub.aiScore) : null;
  const comment = sub?.teacherComment || sub?.aiNote || '已完成批阅，点击题号可逐题核对对错与标准解析。';
  return { stage: 'graded', sub, finalScore: score, comment };
}

export const StudentHomeFlow: React.FC<StudentHomeFlowProps> = ({
  shelf,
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
  const [materialSheet, setMaterialSheet] = useState<ResourceFile | null>(() =>
    view.level === 'course_materials'
      ? state.resources.find(r => r.id === view.initialMaterialId) ?? null
      : null
  );
  // 学生的课程资料书架状态
  const [stuMatTab, setStuMatTab] = useState<'all' | 'slides' | 'practice' | 'saved'>('all');
  const [stuMatQuery, setStuMatQuery] = useState('');
  const { recentRead, setRecentRead, stuBookmarkedIds, setStuBookmarkedIds, stuReadIds, setStuReadIds } = shelf;
  const readingId = materialSheet?.id;
  useEffect(() => {
    if (!readingId) return;
    setRecentRead(list => [readingId, ...list.filter(id => id !== readingId)]);
    setStuReadIds(prev => ({ ...prev, [readingId]: true }));
  }, [readingId, setRecentRead, setStuReadIds]);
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
  const [solvingIndex, setSolvingIndex] = useState(view.level === 'task_solving' ? view.questionIndex ?? 0 : 0);
  const [sheetCardOpen, setSheetCardOpen] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const { theme } = usePreferences();
  const circuits = state.opsConfig.courseTitle === '电路原理';
  const [extensionCursors, setExtensionCursors] = useState<Record<string, [number, number]>>({});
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

  const studentClass = useMemo(
    () => state.classes.find((c) => c.id === student.classId) || state.classes[0],
    [state.classes, student.classId]
  );

  const classmates = useMemo(
    () => state.students.filter((s) => s.classId === (state.liveSession?.classId || studentClass?.id)),
    [state.students, state.liveSession?.classId, studentClass?.id]
  );

  const courses = useMemo(() => getStudentCourses(state, student), [state, student]);
  const { chapter: primaryChapter, room: primaryRoom } = courses[0];
  const primaryTime = courses[0].time.match(/\b\d{1,2}:\d{2}\b/)?.[0] || '待定';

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
        tag: '下节课程',
        badge: primaryTime,
        title: state.opsConfig.courseTitle,
        subtitle: primaryChapter.replace(/^第\s*\d+\s*[讲章]\s*·?\s*/, '') + ' · ' + primaryRoom,
        meta: `${studentClass?.name || '我的班级'} · ${classmates.length} 人`,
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
        title: '我的作业',
        subtitle: pendingPackages[0] ? pendingPackages[0].title : '回顾作业与错题',
        meta: `已批改 ${gradedPackages.length} 份`,
        tone: 'warm',
        bunnyPose: 'curious',
        onClick: () => openGlobalHomework(),
      },
      {
        id: 'stu-slide-3',
        tag: '课堂档案',
        badge: `${myRecaps.length} 讲`,
        title: '课堂小结',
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
        title: '平时成绩',
        subtitle: '课堂表现与作业成绩',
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
      primaryChapter,
      primaryRoom,
      primaryTime,
      classmates.length,
    ]
  );

  // ==================== L1: STUDENT HOME ====================
  const homeScreen = view.level === 'home' && !fromProfile && (
    <main className="sun-home sun-student flex-1 min-h-0 overflow-y-auto no-scrollbar relative">
      <div className="min-h-full flex flex-col pb-4 relative">
        <MuseHomeTopBar
          framed={framed}
          avatarSrc={`${STUDENT_ASSET_BASE}/avatar-lin.png`}
          avatarAlt={`${student.name} 头像`}
          onCourses={() => onPushView({ level: 'courses' })}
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
        <MusePeekCarousel
          items={carouselItems}
          index={slideIdx}
          onSelect={setSlideIdx}
          live={state.liveSession?.active}
          enter={() => onPushView({ level: 'live_class' })}
        />
        <div className="sun-pages">
          <AnimatePresence>
            {state.liveSession?.active && (
              <StudentLiveIslandBanner
                liveSession={state.liveSession}
                student={student}
                onEnter={(tool) => onPushView({ level: 'live_class', initialTool: tool })}
              />
            )}
          </AnimatePresence>

          <SunLinks
            items={[
              ['我的课程', () => onPushView({ level: 'courses' })],
              ['我的作业', () => openGlobalHomework()],
              ['往期小结', () => onPushView({ level: 'lesson_summaries' })],
              ['我的学情', () => onPushView({ level: 'course_analytics', courseId: 'course-circuits' })],
            ]}
          />
          <section className="sun-today">
            <div>
              <h2>学习动态</h2>
              <button onClick={() => openGlobalHomework()}>
                全部作业
                <ChevronRight size={14} />
              </button>
            </div>
            {!myPackages.length && <p className="st-empty">暂无作业</p>}
            {[
              ...new Set(
                [pendingPackages[0], ungradedPackages[0], gradedPackages[0], ...myPackages].filter(
                  Boolean
                )
              ),
            ]
              .slice(0, 3)
              .map((p, i) => {
                const stage = resolveStudentPkgStatus(p, student.id);
                return (
                  <SunLine
                    key={p.id}
                    title={p.title}
                    sub={
                      p.category +
                      ' · ' +
                      (stage.stage === 'pending'
                        ? p.deadline + ' 截止'
                        : stage.sub?.submittedAt || p.submittedAt || '已提交')
                    }
                    info={
                      stage.stage === 'pending'
                        ? '去完成'
                        : stage.stage === 'graded'
                          ? stage.finalScore === null ? '已批改' : stage.finalScore + ' 分'
                          : '待批改'
                    }
                    note={stage.stage === 'pending'}
                    icon={i === 0 ? <NotebookPen /> : i === 1 ? <SunNote /> : <SunBook />}
                    onClick={() => openTaskDetail(p.id)}
                  />
                );
              })}
          </section>
        </div>
      </div>
    </main>
  );

  // ==================== L2: 我的课程 ====================
  const [byTime, setByTime] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [focusedLesson, setFocusedLesson] = useState(false);
  const dayOf = (course: StudentCourseMeta) => course.time.split(' ')[0];
  // Printed covers identify each volume without prescribing a discipline.
  const cover = (index: number) =>
    theme === 'studio' ? (
      <svg viewBox="0 0 80 100" fill="none" aria-hidden="true" className="shore-volume">
        {index === 0 ? (
          <>
            <path fill="#484f94" d="M0 0h80v100H0z" />
            <circle cx="46" cy="41" r="23" fill="#f1b055" />
            <path fill="#ffedc7" d="M0 95Q4 36 83 43L78 72L46 100H0Z" />
            <path fill="#b84630" d="M6 100Q30 50 80 59V100Z" />
            <path
              stroke="#fff0ce"
              strokeWidth="1.3"
              d="M26 100Q46 69 80 70M37 100Q56 79 80 80M49 100Q63 88 80 89"
            />
          </>
        ) : index === 1 ? (
          <>
            <path fill="#f4c56a" d="M0 0h80v100H0z" />
            <circle cx="41" cy="54" r="29" fill="#f7eee0" />
            <path d="M17 100Q70 65 74 18Q32 24 17 100" fill="#be442d" />
            <path d="M9 100Q14 56 73 55Q60 87 9 100" fill="#2e335a" />
          </>
        ) : index === 2 ? (
          <>
            <path fill="#e3def3" d="M0 0h80v100H0z" />
            <path d="M13 100V40a19 19 0 0 1 38 0v60Z" fill="#5758a0" />
            <path d="M33 100V56a19 19 0 0 1 38 0v44Z" fill="#ffefa8" />
            <path d="M33 100V72a19 19 0 0 1 38 0v28Z" fill="#e5896f" />
            <circle cx="49" cy="43" r="8" fill="#fffceb" />
          </>
        ) : (
          <>
            <path fill="#cd644e" d="M0 0h80v100H0z" />
            <circle cx="48" cy="42" r="24" fill="#ffbc53" />
            <path d="M0 47Q53 47 53 100H0Z" fill="#ffe3bf" />
            <path d="M80 54Q31 54 31 100H80Z" fill="#343665" />
          </>
        )}
        <path d="M0 0h4v100H0Z" fill="#251732" opacity=".17" />
        <path stroke="#fffcf0" opacity=".4" d="M5 0v100" />
      </svg>
    ) : (
      <svg viewBox="0 0 120 90" fill="none" aria-hidden="true" className="st-cover-art">
        {index === 0 && circuits ? (
          <>
            <g stroke="#9c5526" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 48h107M39 12v72" opacity=".32" />
              <path d="M13 74h110M13 22h110M75 12v72M111 12v72" strokeDasharray="1 4" opacity=".35" />
              <path d="M17 48C26 13 43 13 53 48S80 83 89 48S116 13 125 48" strokeWidth="3.2" />
              <path
                d="M17 65C26 61 34 36 50 36S70 65 88 65S105 36 121 36"
                opacity=".58"
                strokeDasharray="4 4"
              />
              <circle cx="53" cy="48" r="4" fill="#fffdf5" />
              <circle cx="89" cy="48" r="4" fill="#fffdf5" />
            </g>
          </>
        ) : index === 0 ? (
          <>
            <circle cx="94" cy="36" r="16" fill="#ffc161" />
            <path d="M0 68Q26 36 53 52T120 57V90H0" fill="#eb935a" />
            <path d="M0 76Q28 82 65 66T120 59V90H0" fill="#bf6537" />
            <path
              d="M23 27q7-4 12 2 3-8 11-9M48 37q6-4 10 0 0-6 8-9"
              stroke="#714630"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </>
        ) : index === 1 ? (
          <>
            <path d="M18 77h97M35 87V5" stroke="#fff" strokeWidth="2" />
            <path d="M7 8q22 92 52 61t53-52v60H11" fill="#75a6d6" />
            <path d="M7 8q22 92 52 61t53-52" stroke="#385e89" strokeWidth="3" />
            <circle cx="86" cy="42" r="7" fill="#ffd468" stroke="white" strokeWidth="2" />
          </>
        ) : index === 2 ? (
          <>
            <path d="M0 72q28-10 55 8t65-16v26H0" fill="#f8a67b" />
            <path
              d="M18 61H38V29H59V61H80V29H101V61H120"
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
              stroke="#b05344"
            />
            <path
              d="M19 44H119M19 77H119"
              strokeWidth="1.2"
              strokeDasharray="3 5"
              stroke="#b05344"
              opacity=".42"
            />
            <path d="M87 18h14M87 24h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="85" cy="39" r="31" fill="#ffb565" />
            <path d="M25 87V46a20 20 0 1 1 40 0v41" stroke="#5a799e" strokeWidth="14" />
            <path d="M0 86 112 57 120 93H0Z" fill="#d8774c" />
            <circle cx="33" cy="66" r="12" fill="#fff8ee" />
          </>
        )}
      </svg>
    );
  const noItems = (msg: string) => (
    <div className="st-empty">
      <AfterBellBunnySprite pose="curious" size={104} />
      <p>{msg}</p>
    </div>
  );
  const coursesScreen = view.level === 'courses' && (
    <div className="muse-subpage st-page">
      <MuseSubpageHeader
        framed={framed}
        title="我的课程"
        onBack={() => onPopView()}
        rightSlot={
          <button
            className="st-round"
            aria-label={byTime ? '切换课程书架' : '切换每周课表'}
            onClick={() => setByTime(!byTime)}
          >
            {byTime ? <Bookshelf size={19} /> : <DayMark size={19} />}
          </button>
        }
      />
      <div className="st-scroll">
        {state.liveSession?.active && (
          <StudentLiveIslandBanner
            liveSession={state.liveSession}
            student={student}
            onEnter={(tool) => onPushView({ level: 'live_class', initialTool: tool })}
          />
        )}
        <div className="st-inset">
          <div className="st-section">
            <h2>
              {byTime ? '每周课表' : '本学期'}
              <sup>{courses.length} 门</sup>
            </h2>
            <small>{state.opsConfig.semester}</small>
          </div>
          <motion.div
            key={String(byTime)}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className={byTime ? 'st-calendar' : 'st-books'}
          >
            {(byTime ? [...courses].sort((a, b) => a.time.localeCompare(b.time)) : courses).map(
              (course, idx, orderedCourses) => {
                const coverIdx = courses.indexOf(course);
                const isCourseLive = course.isPrimaryCircuitCourse && !!state.liveSession?.active;
                const [day, begin = '', , end = ''] = course.time.split(' ');
                return (
                  <React.Fragment key={course.id}>
                    {byTime && (!idx || day !== dayOf(orderedCourses[idx - 1])) && <h3>{day}</h3>}
                    <button
                      className={'st-book st-coat' + coverIdx}
                      onClick={(e) => {
                        softPress(e.currentTarget, 0.35);
                        setMaterialSheet(null);
                        setFocusedLesson(false);
                        onPushView({ level: 'course_detail', courseId: course.id });
                      }}
                    >
                      {byTime && (
                        <span className="st-clock">
                          <strong>{begin}</strong>
                          {end}
                        </span>
                      )}
                      <div className="st-jacket">
                        <div className="st-spine" />
                        {cover(coverIdx)}
                        <div className="st-label">
                          <span>{course.teacher}</span>
                          <strong
                            style={
                              theme === 'sunny' && course.title.length >= 6
                                ? { fontSize: 'clamp(15px,calc(6cqw - 4px),21px)', textWrap: 'balance' }
                                : undefined
                            }
                          >
                            {course.title}
                          </strong>
                        </div>
                        {isCourseLive && (
                          <small>
                            <AfterBellSoundBars active size="sm" color="#b25624" /> 授课中
                          </small>
                        )}
                      </div>
                      <div className="st-schedule">
                        <b>{byTime ? course.title : day.replace(/^\d{4}-/, '') + ' ' + begin}</b>
                        <span>{course.room}</span>
                      </div>
                      <div className="st-complete">
                        <i>
                          <b style={{ width: course.progress + '%' }} />
                        </i>
                        {course.progress}%
                      </div>
                    </button>
                  </React.Fragment>
                );
              }
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );

  // 课程主页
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

      const coverIdx = courses.indexOf(activeCourse);
      const chapter = (isLiveNow && state.liveSession?.lessonTitle) || activeCourse.chapter;
      const sections = chapter.replace(/^(第\s*\d+\s*[讲章])\s+(?!·)/, '$1 · ').split(/\s*·\s*/);
      const courseId = activeCourse.id;
      const pending = courseScopedPackages.filter(
        (p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'
      );
      const task = pending[0] || courseScopedPackages[0];
      const lesson = activeCourse.isPrimaryCircuitCourse ? myRecaps[0] : undefined;
      return (
        <div className="muse-subpage st-page st-course">
          <MuseSubpageHeader
            framed={framed}
            title={activeCourse.title}
            onBack={() => onPopView()}
            subtitle={
              studentClass?.name ? studentClass.name + ' · ' + classmates.length + ' 人' : undefined
            }
          />
          <div className="st-scroll st-inset">
            <section className={'st-sky st-scene' + coverIdx}>
              <div>
                {isLiveNow ? (
                  <b>
                    <AfterBellSoundBars active size="sm" color="#a24514" /> 授课中
                  </b>
                ) : (
                  <b>{sections.length > 1 ? sections[0] : activeCourse.title}</b>
                )}
                <h1>{sections.length > 1 ? sections.slice(1).join(' · ') : chapter}</h1>
                <p>
                  {activeCourse.teacher} · {isLiveNow ? state.liveSession!.room : activeCourse.room}
                </p>
                <button
                  onClick={() =>
                    activeCourse.isPrimaryCircuitCourse
                      ? onPushView({ level: 'live_class' })
                      : setFocusedLesson(true)
                  }
                >
                  <SoftPlayIcon size={14} />
                  {isLiveNow ? '进入实时课堂' : '进入课堂'}
                </button>
              </div>
            </section>
            <div className="st-date">
              <DayMark size={16} />
              {activeCourse.time}
              <div className="st-complete">
                <i>
                  <b style={{ width: activeCourse.progress + '%' }} />
                </i>
                {activeCourse.progress}%
              </div>
            </div>
            <div className="st-section">
              <h2>
                本课练习
                <sup>
                  {coursePendingCount > 0
                    ? coursePendingCount + ' 待做'
                    : courseScopedPackages.length + ' 份'}
                </sup>
              </h2>
              <button onClick={() => onPushView({ level: 'course_tasks', courseId })}>
                全部练习
                <ChevronRight size={15} />
              </button>
            </div>
            <button
              className="st-reminder"
              onClick={() =>
                task ? openTaskDetail(task.id) : onPushView({ level: 'course_tasks', courseId })
              }
            >
              <i>
                <NotebookPen size={23} />
              </i>
              <div>
                <strong>{task?.title || '暂无练习'}</strong>
                {task && (
                  <small>
                    {task.questions.length} 题 · {pending.length ? task.deadline + ' 截止' : '查看作答'}
                  </small>
                )}
              </div>
              <span>
                <StudyNext size={19} />
              </span>
            </button>
            <div className="st-section">
              <h2>学习档案</h2>
            </div>
            <div className="st-vault">
              <button onClick={() => onPushView({ level: 'course_materials', courseId })}>
                <i>
                  <LibraryBig size={21} />
                </i>
                <div>
                  <strong>课程资料</strong>
                  <small>{courseScopedResources[0]?.name || '暂无资料'}</small>
                </div>
                <span>{courseScopedResources.length} 份</span>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => onPushView({ level: 'lesson_summaries', courseId })}>
                <i>
                  <BookOpen size={21} />
                </i>
                <div>
                  <strong>往期小结</strong>
                  <small>{courseRecapCount && lesson ? lesson.lessonTitle : '暂无小结'}</small>
                </div>
                <span>{courseRecapCount} 讲</span>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => onPushView({ level: 'course_analytics', courseId })}>
                <i>
                  <StudyTrend size={21} />
                </i>
                <div>
                  <strong>平时分与学情</strong>
                  {activeCourse.isPrimaryCircuitCourse && <small>出勤 {gb.attendanceLabel}</small>}
                </div>
                <span>
                  {activeCourse.isPrimaryCircuitCourse
                    ? gb.finalRegularScore + ' 分'
                    : activeCourse.progress + '%'}
                </span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          {focusedLesson && (
            <div className="muse-sheet-backdrop" onClick={() => setFocusedLesson(false)}>
              <div className="muse-sheet-panel st-course-sheet" onClick={(e) => e.stopPropagation()}>
                <i className="muse-sheet-handle" />
                <AfterBellBunnySprite size={100} pose="calm" />
                <h2>{activeCourse.title} · 暂未开课</h2>
                <p>
                  {activeCourse.time} · {activeCourse.room}
                </p>
                <button
                  className="muse-pill-dark"
                  onClick={() => {
                    setFocusedLesson(false);
                    onPushView({ level: 'live_class' });
                  }}
                >
                  进入{state.opsConfig.courseTitle}课堂
                </button>
                <button className="muse-soft-btn" onClick={() => setFocusedLesson(false)}>
                  返回课程
                </button>
              </div>
            </div>
          )}
        </div>
      );
    })();

  const openStuMat = (r: ResourceFile) => {
    setMaterialSheet(r);
  };

  // 资料书架
  const courseMaterialsScreen =
    view.level === 'course_materials' &&
    activeCourse &&
    (() => {
      const q = stuMatQuery.trim().toLowerCase();
      const filteredMats = courseScopedResources.filter((r) => {
        const grp = r.materialGroup || '课堂课件';
        if (stuMatTab === 'slides' && !(grp === '课堂课件' || grp === '平时补充' || grp === '拓展阅读'))
          return false;
        if (stuMatTab === 'practice' && !(grp === '习题试卷' || grp === '参考答案' || grp === '实验指导'))
          return false;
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
      const recentItems = [...courseScopedResources]
        .sort((a, b) => {
          const rank = (id: string) =>
            recentRead.includes(id) ? recentRead.indexOf(id) : stuReadIds[id] ? 1000 : 1001;
          return rank(a.id) - rank(b.id);
        })
        .slice(0, 2);

      const toggleStuBookmark = (id: string) => {
        setStuBookmarkedIds((prev) => ({ ...prev, [id]: !prev[id] }));
      };

      return (
        <div className="muse-subpage st-page">
          <MuseSubpageHeader
            framed={framed}
            title="课程资料"
            subtitle={activeCourse.title}
            onBack={() => onPopView()}
            rightSlot={
              <button
                className="st-round"
                aria-label={listMode ? '显示继续学习' : '精简列表'}
                onClick={() => setListMode(!listMode)}
              >
                {listMode ? <Bookshelf size={19} /> : <RowList size={20} />}
              </button>
            }
          />
          <div className="st-scroll">
            <div className="st-search">
              <Search size={17} />
              <input
                value={stuMatQuery}
                onChange={(e) => setStuMatQuery(e.target.value)}
                placeholder="搜索课件、例题或章节"
              />
              {stuMatQuery && (
                <button aria-label="清空搜索" onClick={() => setStuMatQuery('')}>
                  <X size={16} />
                </button>
              )}
            </div>
            {!listMode && !q && stuMatTab === 'all' && recentItems.length > 0 && (
              <div className="st-shelf st-inset">
                <div className="st-section">
                  <h2>继续学习</h2>
                  <span>
                    已读 {readTotal}/{courseScopedResources.length} 份
                  </span>
                </div>
                <div className="st-recent">
                  {recentItems.map((r, rank) => {
                    const idx = courseScopedResources.indexOf(r) % 4;
                    const art = /相量|谐振|正弦/.test(r.name)
                      ? 'phase'
                      : /暂态|微分/.test(r.name)
                        ? 'transient'
                        : 'network';
                    return (
                      <button
                        key={r.id}
                        data-art={art}
                        className={'st-jacket st-coat' + idx}
                        onClick={() => openStuMat(r)}
                      >
                        <div className="st-spine" />{' '}
                        {theme === 'studio' ? (
                          cover(rank === 0 ? 0 : 2)
                        ) : circuits && art === 'network' ? (
                          <svg className="st-cover-art" viewBox="0 0 120 90" fill="none" aria-hidden>
                            <g stroke="currentColor" strokeLinecap="round" strokeWidth="2.7">
                              <path d="M36 44V24H52M84 24H107M36 70V81H107M107 24V33M107 65V81" />
                              <circle cx="36" cy="57" r="13" />
                              <rect x="52" y="17" width="32" height="14" />
                              <rect x="100" y="33" width="14" height="32" />
                              <path d="M32 53h8m-4 4v-8m-4 14h8" strokeWidth="2" />
                            </g>
                          </svg>
                        ) : (
                          cover(circuits ? (art === 'phase' ? 0 : 1) : idx)
                        )}
                        <div className="st-label">
                          <span>
                            {getDisplayExt(r.fileType, r.attachmentName)} · {compactSize(r.sizeLabel)}
                          </span>
                          <strong>{r.name}</strong>
                        </div>
                        <small>
                          {stuReadIds[r.id] ? '继续阅读' : '开始阅读'} <StudyNext size={14} />
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <nav className="st-tabs st-inset">
              {(
                [
                  { key: 'all', label: '全部资料' },
                  { key: 'slides', label: '课件讲义' },
                  { key: 'practice', label: '习题参考' },
                  { key: 'saved', label: '已收藏' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  aria-pressed={stuMatTab === t.key}
                  onClick={() => setStuMatTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </nav>
            <div className="st-inset">
              {groupedByChapter.length === 0
                ? noItems(q ? '未找到相关资料' : stuMatTab === 'saved' ? '暂未收藏资料' : '暂无课程资料')
                : groupedByChapter.map((grp) => (
                    <section key={grp.chapter} className="st-mats">
                      <h3>{grp.chapter}</h3>
                      {grp.items.map((r) => (
                        <div key={r.id}>
                          <button onClick={() => openStuMat(r)}>
                            <MuseFileTypeIcon
                              fileType={r.fileType}
                              attachmentName={r.attachmentName}
                              size={33}
                            />
                            <div>
                              <strong>{r.name}</strong>
                              <small>
                                {getDisplayExt(r.fileType, r.attachmentName)} · {compactSize(r.sizeLabel)}{' '}
                                · {stuReadIds[r.id] ? '已学习' : '未读'}
                              </small>
                            </div>
                          </button>
                          <button
                            aria-label="收藏资料"
                            aria-pressed={!!stuBookmarkedIds[r.id]}
                            onClick={() => toggleStuBookmark(r.id)}
                          >
                            <Bookmark size={19} fill={stuBookmarkedIds[r.id] ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      ))}
                    </section>
                  ))}
            </div>
          </div>
        </div>
      );
    })();

  const courseTasksScreen =
    view.level === 'course_tasks' &&
    activeCourse &&
    (() => {
      const postTasks = courseScopedPackages.filter((p) => p.taskOrigin === 'lesson_post');
      const matTasks = courseScopedPackages.filter(
        (p) => (p.taskOrigin || 'material_self') === 'material_self'
      );
      const shownTasks = courseTaskOrigin === 'lesson_post' ? postTasks : matTasks;

      const completed = shownTasks.filter(
        (p) => resolveStudentPkgStatus(p, student.id).stage !== 'pending'
      ).length;
      return (
        <div className="muse-subpage st-page">
          <MuseSubpageHeader
            framed={framed}
            title="课程练习"
            subtitle={activeCourse.title}
            onBack={() => onPopView()}
          />
          <nav className="st-tabs st-inset st-wide">
            {(['lesson_post', 'material_self'] as const).map((key) => (
              <button
                key={key}
                aria-pressed={courseTaskOrigin === key}
                onClick={() => setCourseTaskOrigin(key)}
              >
                {key === 'lesson_post' ? '课后巩固' : '资料练习'}{' '}
                <span>{key === 'lesson_post' ? postTasks.length : matTasks.length}</span>
                {(key === 'lesson_post' ? postTasks : matTasks).some(
                  (p) => resolveStudentPkgStatus(p, student.id).stage === 'pending'
                ) && <i />}
              </button>
            ))}
          </nav>
          <div className="st-scroll st-inset">
            {shownTasks.length === 0 ? (
              noItems(courseTaskOrigin === 'lesson_post' ? '暂无课后巩固题' : '暂无资料练习题')
            ) : (
              <>
                <div className="st-section">
                  <h2>练习进度</h2>
                  <span>
                    已交 {completed} / {shownTasks.length}
                  </span>
                </div>
                {theme === 'studio' && (
                  <div className="shore-progress" aria-hidden="true">
                    {shownTasks.map((pkg) => (
                      <i key={pkg.id} data-step={resolveStudentPkgStatus(pkg, student.id).stage} />
                    ))}
                  </div>
                )}
                <div className="st-checkline">
                  {shownTasks.map((pkg, idx) => {
                    const status = resolveStudentPkgStatus(pkg, student.id);
                    const caption =
                      courseTaskOrigin === 'lesson_post' ? pkg.lessonTitle : pkg.sourceMaterialName;
                    return (
                      <button
                        key={pkg.id}
                        className={'st-chapter ' + status.stage}
                        onClick={() => openTaskDetail(pkg.id)}
                      >
                        <i>
                          {status.stage === 'pending' ? (
                            String(idx + 1).padStart(2, '0')
                          ) : (
                            <Check size={17} />
                          )}
                        </i>
                        <div>
                          <small>{caption || getStudentOriginLabel(pkg.taskOrigin)}</small>
                          <strong>{pkg.title}</strong>
                          <p>
                            {pkg.category} · {pkg.questions.length} 题
                          </p>
                          <b>
                            {status.stage === 'pending'
                              ? pkg.deadline + ' 截止'
                              : status.stage === 'graded'
                                ? status.finalScore === null ? '已批改' : '已批改 · ' + status.finalScore + ' 分'
                                : '待批改'}
                          </b>
                        </div>
                        <ChevronRight size={16} />
                      </button>
                    );
                  })}
                </div>
              </>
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
      classNameLabel={studentClass?.name || '我的班级'}
      recaps={view.courseId && view.courseId !== 'course-circuits' ? [] : myRecaps}
      resources={state.resources}
      packages={myPackages}
      onBack={() => onPopView()}
      onSelectRecap={(recapId) =>
        onPushView({ level: 'lesson_summary_detail', recapId, courseId: view.courseId })
      }
    />
  );

  const activeRecapDetail =
    view.level === 'lesson_summary_detail' ? myRecaps.find((r) => r.id === view.recapId) || null : null;

  const lessonSummaryDetailScreen = view.level === 'lesson_summary_detail' && activeRecapDetail && (
    <StudentLessonSummaryDetailView
      framed={framed}
      student={student}
      recap={activeRecapDetail}
      resources={state.resources}
      packages={myPackages}
      onBack={() => onPopView()}
      onToggleSaveNote={(recapId) => liveActions?.toggleRecapTakeawaySaved?.(recapId)}
      onOpenTaskDetail={(packageId) => openTaskDetail(packageId)}
      onOpenMaterialSheet={openStuMat}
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

  // 平时分与学情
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

      const scale = [
        ['课堂', gb.classroomScore, 20],
        ['作业', gb.homeworkScore, 35],
        ['测试', gb.testScore, 20],
        ['考试', gb.examScore, 25],
      ] as const;
      const minVal = Math.min(...stuTrendPoints.map((x) => x.score)) - 4;
      const range = Math.max(7, Math.max(...stuTrendPoints.map((x) => x.score)) - minVal);
      return (
        <div className="muse-subpage st-page">
          <MuseSubpageHeader
            framed={framed}
            title="平时分与学情"
            subtitle={activeCourse.title}
            onBack={() => onPopView()}
          />
          <div className="st-scroll st-inset">
            {!activeCourse.isPrimaryCircuitCourse ? (
              <>
                <div className="st-section">
                  <h2>学习进度</h2>
                  <span>{activeCourse.progress}%</span>
                </div>
                <div className="st-complete">
                  <i>
                    <b style={{ width: activeCourse.progress + '%' }} />
                  </i>
                </div>
                {noItems('暂无平时分记录')}
              </>
            ) : (
              <>
                <section className="st-results">
                  <div className="st-score">
                    {theme !== 'studio' && (
                      <svg viewBox="0 0 140 140" aria-hidden="true">
                        {scale.map(([key, , pct], i) => (
                          <circle
                            key={key}
                            cx="70"
                            cy="70"
                            r="61"
                            fill="none"
                            pathLength="100"
                            strokeWidth={11}
                            strokeLinecap="round"
                            strokeDasharray={pct - 3.8 + ' ' + (100 - pct + 3.8)}
                            strokeDashoffset={-[1.9, 21.9, 56.9, 76.9][i]}
                            transform="rotate(-90 70 70)"
                          />
                        ))}
                      </svg>
                    )}
                    <small>综合平时分</small>
                    <strong>{gb.finalRegularScore}</strong>
                    {gb.classroomBonus > 0 && <span>含互动 +{gb.classroomBonus}</span>}
                  </div>
                  <ul>
                    {scale.map(([label, score, weight]) => (
                      <li key={label}>
                        <i />
                        {label}
                        <small>{weight}%</small>
                        <strong>{score}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
                {theme === 'studio' && (
                  <div aria-hidden="true" className="shore-bands">
                    {scale.map(([name, , weight]) => (
                      <i key={name} style={{ flex: weight }} />
                    ))}
                  </div>
                )}
                <div className="st-facts">
                  <span>
                    出勤 <b>{gb.attendanceLabel}</b>
                  </span>
                  <span>
                    任务完成 <b>{student.taskCompletionRate}%</b>
                  </span>
                </div>
                <div className="st-section">
                  <h2>成绩趋势（估算）</h2>
                  <span>
                    {curPt.label} · <b>{curPt.score} 分</b>
                  </span>
                </div>
                <div className="st-histogram">
                  {stuTrendPoints.map((pt, idx) => (
                    <button
                      key={pt.label}
                      aria-pressed={idx === stuTrendIdx}
                      onClick={() => setStuTrendIdx(idx)}
                    >
                      <b>{pt.score}</b>
                      <i style={{ height: 20 + Math.round(((pt.score - minVal) / range) * 72) }} />
                      {pt.label}
                    </button>
                  ))}
                </div>
                <nav className="st-tabs">
                  {(
                    [
                      { key: 'mastery', label: '章节掌握' },
                      { key: 'weak', label: '待巩固 ' + weakKps.length },
                      { key: 'logs', label: '表现记录' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      aria-pressed={analyticsTab === t.key}
                      onClick={() => setAnalyticsTab(t.key)}
                    >
                      {t.label}
                    </button>
                  ))}
                </nav>
                {analyticsTab === 'mastery' &&
                  myKps.map(({ kp, val }) => (
                    <div key={kp.id} className="st-mastery">
                      <strong>{kp.shortLabel}</strong>
                      <div className="st-complete">
                        <i>
                          <b
                            style={{
                              width: val + '%',
                              background:
                                val >= 80 ? 'var(--shore-blue,#7c9bc1)' : 'var(--shore-gold,#ffbb5d)',
                            }}
                          />
                        </i>
                        {val}%
                      </div>
                      <button
                        onClick={() =>
                          onAskAssistant('帮我针对「' + kp.title + '」出一道巩固题并分步讲解')
                        }
                      >
                        去练习
                        <Further size={13} />
                      </button>
                    </div>
                  ))}
                {analyticsTab === 'weak' &&
                  (weakKps.length
                    ? weakKps.map(({ kp, val }) => (
                        <div className="st-log" key={kp.id}>
                          <h3>
                            {kp.shortLabel} · {val}%{' '}
                            <button
                              onClick={() =>
                                onAskAssistant(
                                  '我目前「' +
                                    kp.title +
                                    '」掌握度为 ' +
                                    val +
                                    '%，请用直观例子帮我补齐易错点'
                                )
                              }
                            >
                              专项突破
                              <Further size={15} />
                            </button>
                          </h3>
                          <p>{kp.commonPitfall}</p>
                        </div>
                      ))
                    : noItems('各章节均已达标'))}
                {analyticsTab === 'logs' &&
                  student.evidenceLogs.slice(0, 8).map((ev) => (
                    <article key={ev.id} className="st-log">
                      <h3>
                        {ev.title}
                        <small>{ev.date}</small>
                      </h3>
                      <p>{ev.excerpt}</p>
                    </article>
                  ))}
              </>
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

      const ordered = filtered
        .map((pkg, i) => ({ pkg, i }))
        .sort(({ pkg: a, i: x }, { pkg: b, i: y }) => {
          const start = Date.parse(a.deadline.replace(' ', 'T')),
            end = Date.parse(b.deadline.replace(' ', 'T'));
          return statusTab === 'pending' && Number.isFinite(start) && Number.isFinite(end)
            ? start - end
            : x - y;
        });
      return (
        <div className="muse-subpage st-page">
          <MuseSubpageHeader
            framed={framed}
            title="我的作业"
            onBack={() => onPopView()}
            rightSlot={
              <button className="st-filter" onClick={() => setHwFilterSheetOpen(true)}>
                <SlidersHorizontal size={16} />
                筛选{activeFilters > 0 && <b>{activeFilters}</b>}
              </button>
            }
          />
          <nav className="st-tabs st-inset">
            {(
              [
                { key: 'pending', label: '待完成', count: pendingPackages.length },
                { key: 'ungraded', label: '待批改', count: ungradedPackages.length },
                { key: 'graded', label: '已批改', count: gradedPackages.length },
              ] as const
            ).map((t) => (
              <button key={t.key} aria-pressed={statusTab === t.key} onClick={() => setStatusTab(t.key)}>
                {t.label} <span>{t.count}</span>
              </button>
            ))}
          </nav>
          <div className="st-scroll st-inset">
            {activeFilters > 0 && (
              <div className="st-activefilters">
                {originFilter !== 'all' && (
                  <button onClick={() => setOriginFilter('all')}>
                    {getStudentOriginLabel(originFilter)}
                    <X size={13} />
                  </button>
                )}
                {categoryFilter !== '全部' && (
                  <button onClick={() => setCategoryFilter('全部')}>
                    {categoryFilter}
                    <X size={13} />
                  </button>
                )}
              </div>
            )}
            {ordered.length === 0 ? (
              noItems(
                activeFilters
                  ? '没有匹配的作业'
                  : statusTab === 'pending'
                    ? '已完成所有任务'
                    : statusTab === 'graded'
                      ? '暂无已批改作业'
                      : '暂无待批改作业'
              )
            ) : (
              <motion.div
                key={statusTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                {ordered.map(({ pkg }, i) => {
                  const stInfo = resolveStudentPkgStatus(pkg, student.id);
                  const stage = stInfo.stage;
                  const done = pkg.questions.filter((q) =>
                    isQuestionAnswered(q, pkg.studentAnswers || {}, pkg.studentAttachments)
                  ).length;
                  if (i === 0 && stage === 'pending')
                    return (
                      <button key={pkg.id} className="st-priority" onClick={() => openTaskDetail(pkg.id)}>
                        {theme === 'studio' && /^\d{4}-\d{2}-\d{2}/.test(pkg.deadline) && (
                          <time className="shore-date" aria-hidden="true">
                            {Number(pkg.deadline.slice(5, 7))} 月
                            <strong>{pkg.deadline.slice(8, 10)}</strong>
                          </time>
                        )}
                        <small>
                          <Clock3 size={15} />
                          {pkg.deadline} 截止
                        </small>
                        <h2>{pkg.title}</h2>
                        <p>
                          {getStudentOriginLabel(pkg.taskOrigin)} · {pkg.category} ·{' '}
                          {pkg.questions.length} 题
                        </p>
                        <div>
                          <b>
                            {done ? '继续做题' : '去完成'}
                            <StudyNext size={15} />
                          </b>
                        </div>
                      </button>
                    );
                  return (
                    <button
                      key={pkg.id}
                      onClick={() => openTaskDetail(pkg.id)}
                      className={'st-work ' + stage}
                    >
                      <i>
                        {pkg.category === '考试' ? (
                          <Layers2 />
                        ) : pkg.category === '测试' ? (
                          <Timer />
                        ) : (
                          <PencilLine />
                        )}
                      </i>
                      <div>
                        <small>
                          {getStudentOriginLabel(pkg.taskOrigin)} · {pkg.category} ·{' '}
                          {pkg.questions.length} 题
                        </small>
                        <strong>{pkg.title}</strong>
                        <small>{pkg.deadline} 截止</small>
                      </div>
                      {stage === 'graded' ? (
                        <b>{stInfo.finalScore === null ? '已批改' : stInfo.finalScore + ' 分'}</b>
                      ) : stage === 'ungraded' ? (
                        <b>批阅中</b>
                      ) : null}
                      <ChevronRight size={16} />
                    </button>
                  );
                })}
              </motion.div>
            )}
          </div>
          {hwFilterSheetOpen && (
            <div className="muse-sheet-backdrop z-50" onClick={() => setHwFilterSheetOpen(false)}>
              <div className="muse-sheet-panel exam-sift" onClick={(e) => e.stopPropagation()}>
                <div className="muse-sheet-handle" />
                <header>
                  <h2>筛选作业</h2>
                  <button
                    onClick={() => {
                      setOriginFilter('all');
                      setCategoryFilter('全部');
                    }}
                  >
                    重置
                  </button>
                </header>
                <h3>任务来源</h3>
                <div className="exam-origins">
                  {(
                    [
                      { key: 'all', label: '全部来源', Icon: Layers2 },
                      { key: 'lesson_post', label: '课后巩固', Icon: NotebookPen },
                      { key: 'material_self', label: '资料练习', Icon: PaperText },
                    ] as const
                  ).map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      aria-pressed={originFilter === key}
                      onClick={() => setOriginFilter(key)}
                    >
                      <Icon size={20} />
                      {label}
                      {originFilter === key && <Check size={13} />}
                    </button>
                  ))}
                </div>
                <h3>任务类型</h3>
                <div className="exam-kinds">
                  {(['全部', '作业', '测试', '考试'] as const).map((cat) => (
                    <button
                      key={cat}
                      aria-pressed={categoryFilter === cat}
                      onClick={() => setCategoryFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <button className="muse-pill-dark" onClick={() => setHwFilterSheetOpen(false)}>
                  查看 {filtered.length} 项作业
                </button>
              </div>
            </div>
          )}
        </div>
      );
    })();

  // 试卷详情及答题卡
  const taskDetailScreen =
    view.level === 'task_detail' &&
    activePackage &&
    (() => {
      const stInfo = resolveStudentPkgStatus(activePackage, student.id);
      const isGraded = stInfo.stage === 'graded';
      const isUngraded = stInfo.stage === 'ungraded';
      const effectiveAnswers = (stInfo.stage === 'pending' ? activePackage.studentAnswers : stInfo.sub?.answers) || activePackage.studentAnswers || {};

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
        <div className="muse-subpage st-page exam-page">
          <MuseSubpageHeader framed={framed} title={infoLabel} onBack={() => onPopView()} />

          <div className="st-scroll st-inset">
            <section className={'exam-cover ' + stInfo.stage}>
              <div className="exam-badge">
                {getStudentOriginLabel(activePackage.taskOrigin)}　·　{activePackage.category}　·
                {activePackage.questions.length} 题
              </div>
              <h1>
                {theme === 'studio'
                  ? activePackage.title
                  : activePackage.title
                      .replace(/^(.{5,8})(课后巩固)$/u, '$1\n$2')
                      .split('\n')
                      .map((line, i) => (
                        <React.Fragment key={i}>
                          {i > 0 && <br />}
                          {line}
                        </React.Fragment>
                      ))}
              </h1>
              <p>{activePackage.courseName || state.opsConfig.courseTitle}</p>
              {isGraded && stInfo.finalScore !== null ? (
                <span className="exam-mark">
                  <b>{stInfo.finalScore}</b>分
                </span>
              ) : (
                <div className={'letter-pet ' + (isUngraded ? 'pose-mail' : 'pose-headset')} />
              )}
              <div className="exam-date">
                <span>
                  <Clock3 size={15} />
                  {activePackage.deadline} 截止
                </span>
                <span>
                  <Timer size={15} />
                  {activePackage.durationLabel || '不限时'}
                </span>
              </div>
            </section>
            {activePackage.notice && (
              <div className="exam-note">
                <NotebookPen size={17} />
                <p>{activePackage.notice}</p>
              </div>
            )}
            {stInfo.sub?.reviewStatus === 'needs_revision' && (
              <section className="exam-letter"><h3>待订正</h3><p>{stInfo.comment}</p></section>
            )}
            {isUngraded && (
              <div className="exam-received">
                <i>
                  <Check size={14} />
                </i>
                已提交
                <span />
                <i>2</i>等待老师批改
                <span />
                <i>3</i>查看成绩
              </div>
            )}
            {isGraded && (
              <section className="exam-letter">
                <h3>
                  <PencilLine size={17} />
                  批改反馈
                </h3>
                <p>{stInfo.comment}</p>
                {(rightCount > 0 || wrongCount > 0) && (
                  <small>
                    客观题　答对 {rightCount} 题　·　答错 {wrongCount} 题
                  </small>
                )}
              </section>
            )}
            <section className="exam-map">
              <div className="st-section">
                <h2>{isGraded ? '批改答题卡' : '答题卡'}</h2>
                <div className="exam-key">
                  {isGraded ? (
                    <>
                      <span>正确</span>
                      <span>错误</span>
                      <span>主观</span>
                    </>
                  ) : (
                    <>
                      <strong>
                        {answeredTotal} / {activePackage.questions.length} 已答
                      </strong>
                    </>
                  )}
                </div>
              </div>
              {!isGraded && (
                <div className="exam-meter">
                  <div
                    style={{
                      width: (answeredTotal * 100) / Math.max(1, activePackage.questions.length) + '%',
                    }}
                  />
                </div>
              )}

              {grouped.map((group) => (
                <div key={group.kind} className="exam-line">
                  <h3>
                    {group.label}
                    <small>{group.items.length} 题</small>
                  </h3>
                  <div>
                    {group.items.map(({ q, index }) => {
                      const done = isQuestionAnswered(
                        q,
                        effectiveAnswers,
                        activePackage.studentAttachments
                      );
                      const objRes = isGraded ? checkObjectiveCorrect(q, effectiveAnswers[q.id]) : null;

                      const mark = isGraded
                        ? objRes === true
                          ? 'yes'
                          : objRes === false
                            ? 'no'
                            : 'short'
                        : done
                          ? 'filled'
                          : 'empty';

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
                          className={'exam-number ' + mark}
                          aria-label={'第 ' + (index + 1) + ' 题'}
                        >
                          {index + 1}
                          {isGraded && objRes !== null && <sup>{objRes ? '✓' : '×'}</sup>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          </div>

          <div className="exam-footer px-5 py-3.5 border-t border-[#F1F0F6] bg-white shrink-0">
            {stInfo.stage === 'pending' ? (
              <button
                type="button"
                onClick={() => {
                  setPendingStartIndex(0);
                  setStartConfirmOpen(true);
                }}
                className="muse-pill-dark w-full"
              >
                {stInfo.sub?.reviewStatus === 'needs_revision' ? '开始订正' : '开始做题'}
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSolvingIndex(
                      isGraded
                        ? Math.max(
                            0,
                            activePackage.questions.findIndex(
                              (q) => checkObjectiveCorrect(q, effectiveAnswers[q.id]) === false
                            )
                          )
                        : 0
                    );
                    onPushView({ level: 'task_solving', packageId: activePackage.id, readOnly: true });
                  }}
                  className="muse-pill-dark flex-1"
                >
                  {isGraded ? (wrongCount ? '查看错题与解析' : '查看答案与解析') : '查看作答'}
                </button>
                {activePackage.enableExtension && (
                  <button
                    type="button"
                    onClick={() => {
                      onPushView({ level: 'task_extensions', packageId: activePackage.id });
                    }}
                    className="muse-soft-btn flex-1"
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
                <div
                  className="letter-pet pose-headset"
                  style={{ width: 82, margin: '-50px auto 6px' }}
                />
                <h3 className="text-center font-bold text-[19px]">开始做题</h3>
                <p className="text-center mt-2 text-[14px] text-[#715e4b]">
                  {activePackage.title} · {activePackage.questions.length} 题 ·{' '}
                  {activePackage.durationLabel || '不限时'}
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
      const answers = (readOnly && stInfo.sub?.answers) || activePackage.studentAnswers || {};
      const attachments = activePackage.studentAttachments || {};
      const totalQuestions = activePackage.questions.length;
      const safeIdx = Math.min(solvingIndex, Math.max(0, totalQuestions - 1));
      const currentQ = activePackage.questions[safeIdx];
      const currentVal = currentQ ? answers[currentQ.id] : undefined;
      const currentImgs = currentQ
        ? attachments[currentQ.id] ||
          (readOnly && currentQ.kind === 'short' && !stInfo.sub?.questionImages ? stInfo.sub?.attachmentImages || [] : [])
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

      const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!currentQ) return;
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        e.target.value = '';
        // 一次回写整批图片，避免多个 FileReader 竞争，导致只留下最后一张。
        const images = await Promise.all(
          files.map(
            (file) =>
              new Promise<string | null>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
                reader.onerror = reader.onabort = () => resolve(null);
                reader.readAsDataURL(file);
              })
          )
        );
        const successful = images.filter((image): image is string => !!image);
        if (successful.length) {
          onSaveTaskAttachment?.(activePackage.id, currentQ.id, [...currentImgs, ...successful]);
        }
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
        if ((e.target as Element).closest('input,textarea,button')) return;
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
        <div className="muse-subpage st-page solve-page">
          <MuseSubpageHeader
            framed={framed}
            title={isGradedReview && stInfo.finalScore !== null ? `解析 · ${stInfo.finalScore} 分` : activePackage.category}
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
                  className="w-10 h-10 grid place-items-center cursor-pointer"
                >
                  <Grid2X2 size={20} strokeWidth={1.75} />
                </button>
              </div>
            }
          />

          {/* 进度条支持直接跳题 */}
          <div className="solve-track">
            {activePackage.questions.map((q, i) => {
              const active = i === safeIdx;
              const answered = isQuestionAnswered(q, answers, attachments);
              const obj = isGradedReview ? checkObjectiveCorrect(q, answers[q.id]) : null;
              const status = isGradedReview
                ? obj === true
                  ? 'yes'
                  : obj === false
                    ? 'no'
                    : 'short'
                : answered
                  ? 'yes'
                  : 'empty';
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={`跳至第 ${i + 1} 题`}
                  onClick={() => setSolvingIndex(i)}
                  className={status}
                  aria-current={active ? 'step' : undefined}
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
            className="st-scroll st-inset solve-sheet"
          >
            {currentQ && (
              <div className="solve-work">
                <div className="solve-head">
                  <div className="solve-no">
                    <b>{String(safeIdx + 1).padStart(2, '0')}</b>
                    <span>{KIND_LABEL[currentQ.kind]}</span>
                    {isGradedReview && currentObjRight === true && (
                      <span className="text-[#3a6996] font-medium inline-flex items-center gap-1">
                        <Check size={13} strokeWidth={2.4} />
                        <span>回答正确</span>
                      </span>
                    )}
                    {isGradedReview && currentObjRight === false && (
                      <span className="text-[#b64137] font-medium">回答有误</span>
                    )}
                    {isGradedReview && currentObjRight === null && (
                      <span className="text-[#925022] font-medium">主观题已阅</span>
                    )}
                  </div>

                  <p>{currentQ.prompt}</p>
                  <QuestionDiagram prompt={currentQ.prompt} />
                </div>

                {currentQ.kind === 'choice' && currentQ.options && (
                  <div className="solve-list">
                    {currentQ.options.map((opt, optIdx) => {
                      const selected = currentVal === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={readOnly}
                          data-selected={selected}
                          onClick={() => onSaveTaskAnswer?.(activePackage.id, currentQ.id, optIdx)}
                          aria-pressed={selected}
                          data-mark={
                            isGradedReview
                              ? optIdx === currentQ.correctIndex
                                ? 'yes'
                                : selected
                                  ? 'no'
                                  : ''
                              : ''
                          }
                          className="solve-answer"
                        >
                          <i>{String.fromCharCode(65 + optIdx)}</i>
                          <span>{opt}</span>
                          {isGradedReview && optIdx === currentQ.correctIndex ? (
                            <em>正确</em>
                          ) : isGradedReview && selected ? (
                            <em>你的选择</em>
                          ) : selected ? (
                            <Check size={19} />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQ.kind === 'blank' && (
                  <div className="solve-blank">
                    <label htmlFor="fillAnswer">
                      <PencilLine size={17} />
                      填入答案
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={typeof currentVal === 'string' ? currentVal : ''}
                      onChange={(e) => onSaveTaskAnswer?.(activePackage.id, currentQ.id, e.target.value)}
                      placeholder="请在此输入答案"
                      id="fillAnswer"
                      className="solve-field"
                    />
                  </div>
                )}

                {currentQ.kind === 'short' && (
                  <div className="space-y-4 solve-short">
                    <label>
                      <PencilLine size={17} />
                      我的作答
                    </label>
                    <textarea
                      rows={5}
                      disabled={readOnly}
                      value={
                        typeof currentVal === 'string' ? currentVal : (readOnly && !stInfo.sub?.answers && stInfo.sub?.shortAnswerText) || ''
                      }
                      onChange={(e) => onSaveTaskAnswer?.(activePackage.id, currentQ.id, e.target.value)}
                      placeholder="写下你的理解…"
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
                            <Camera size={18} strokeWidth={1.75} />
                            <span>拍照 / 上传图片</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAttachSamplePhoto}
                            className="h-10 px-3.5 rounded-full text-[13px] font-medium text-[#925022] bg-[#ffe5b8] cursor-pointer"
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
                  <div className="solve-feedback pt-4 border-t border-[#eceae8] space-y-2 text-[14px]">
                    {currentQ.kind === 'choice' && (
                      <div className="flex items-center gap-4 flex-wrap">
                        <span>
                          你的答案：
                          <strong
                            className={currentObjRight ? 'text-[#3a6996] ml-1' : 'text-[#b84625] ml-1'}
                          >
                            {typeof currentVal === 'number'
                              ? String.fromCharCode(65 + currentVal)
                              : '未作答'}
                          </strong>
                        </span>
                        <span>
                          标准答案：
                          <strong className="text-[#3a6996] ml-1">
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
                            className={currentObjRight ? 'text-[#3a6996] ml-1' : 'text-[#b84625] ml-1'}
                          >
                            {typeof currentVal === 'string' && currentVal.trim() ? currentVal : '未填写'}
                          </strong>
                        </span>
                        <span>
                          标准答案：
                          <strong className="text-[#3a6996] ml-1">
                            {currentQ.referenceAnswer || '见解析'}
                          </strong>
                        </span>
                      </div>
                    )}

                    {currentQ.kind === 'short' && (
                      <div className="space-y-1">
                        <div className="text-[12.5px] font-semibold text-[#925022]">
                          参考答案与评分标准
                        </div>
                        <p className="text-[13.5px] text-[#454052] leading-[1.6]">
                          {currentQ.referenceAnswer || '请结合题干和老师的评语复习。'}
                        </p>
                      </div>
                    )}

                    {currentQ.explanation && (
                      <p>
                        <b>解析</b>　{currentQ.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {currentQ && (
              <div className="solve-coach">
                <small>{activePackage.title}</small>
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

          <div className="exam-footer px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] flex items-center justify-between gap-2.5 shrink-0">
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
              <div className="exam-modal muse-sheet-panel space-y-4" onClick={(e) => e.stopPropagation()}>
                <div className="muse-sheet-handle" />
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-semibold text-[#1d1b20] tabular-nums">
                    {isGradedReview ? '批改答题卡' : `答题卡（${doneIndices.length}/${totalQuestions}）`}
                  </span>
                  {isGradedReview ? (
                    <div className="flex items-center gap-2.5 text-[12px] text-[#7a7680]">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#497ab2]" />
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
                        <span className="w-2.5 h-2.5 rounded-full bg-[#386391]" />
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
                          background: '#386391',
                          color: '#ffffff',
                          boxShadow: current ? '0 0 0 3px #ffcf6b' : undefined,
                        }
                      : {
                          border: current ? '2px solid #925022' : '1.5px solid #d4d0db',
                          color: current ? '#925022' : '#5d5966',
                        };

                    if (isGradedReview) {
                      style =
                        objRes === true
                          ? { background: '#e6f1ff', color: '#3a6996', border: '1.5px solid #b1d0f1' }
                          : objRes === false
                            ? { background: '#fceee9', color: '#b84625', border: '1.5px solid #efb9a8' }
                            : { background: '#fff0cf', color: '#8c5625', border: '1.5px solid #edd0a2' };
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setSolvingIndex(idx);
                          setSheetCardOpen(false);
                        }}
                        className="exam-number"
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
              <div className="muse-dialog-card exam-final" onClick={(e) => e.stopPropagation()}>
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

                <div className="check-exam">
                  {undoneIndices.length > 0 ? (
                    <>
                      <span>还有 {undoneIndices.length} 题未答</span>
                      <p>第 {undoneIndices.join('、')} 题</p>
                    </>
                  ) : (
                    <span>
                      <Tick size={17} />
                      已完成全部 {doneIndices.length} 题
                    </span>
                  )}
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
                      if (!onSubmitTaskPackage?.(activePackage.id)) {
                        window.alert('提交未完成，请检查本机存储及答卷状态后重试。');
                        return;
                      }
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

  // 提交完成后可回到答卷或进入题目前的页面
  const taskSubmittedScreen =
    view.level === 'task_submitted' &&
    activePackage &&
    (() => {
      const waitingForReview = resolveStudentPkgStatus(activePackage, student.id).stage === 'ungraded';
      return (
        <div className="st-page exam-receipt muse-subpage">
          <MuseSubpageHeader framed={framed} title="已提交" onBack={() => onPopView(2)} />

          <div className="flex-1 overflow-y-auto px-5 pt-8 pb-6 flex flex-col justify-between no-scrollbar">
            <div>
              <div className="receipt-scene">
                <div className="letter-pet pose-medal" />
              </div>
              <h2 className="mt-3 text-[22px] font-semibold text-[#1d1b20]">
                {waitingForReview ? '已提交，等待老师复核' : '已提交并完成批改'}
              </h2>
              <p className="mt-1.5 text-[14.5px] text-[#7a7680]">
                {activePackage.title} · {waitingForReview ? '待批改' : '已批改'}
              </p>

              {activePackage.enableExtension && (
                <div className="receipt-next mt-8 pt-6 border-t border-[#eceae8] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[16.5px] font-semibold text-[#1d1b20]">拓展问答</span>
                    <span className="h-6 px-2.5 rounded-full bg-[#fff0cf] text-[12px] font-semibold text-[#925022] inline-flex items-center">
                      选做
                    </span>
                  </div>
                  <p className="text-[14.5px] text-[#55515c] leading-[1.65]">按兴趣选做，不计入成绩。</p>
                  <button
                    type="button"
                    onClick={() => {
                      onReplaceView({ level: 'task_extensions', packageId: activePackage.id });
                    }}
                    className="muse-pill-dark w-full h-11.5 text-[15px] font-medium mt-2"
                  >
                    探索拓展问答（{countExtensions(activePackage)} 问）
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
                {waitingForReview ? '查看已交答卷' : '查看批改对错'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusTab(waitingForReview ? 'ungraded' : 'graded');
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

  const packageKey = activePackage ? JSON.stringify([student.id, activePackage.id]) : '';
  const taskExtensionsScreen = view.level === 'task_extensions' && activePackage && (
    <ExtensionNotebook
      key={packageKey}
      framed={framed}
      pkg={activePackage}
      cursor={extensionCursors[packageKey] ?? [0, 0]}
      setCursor={(cursor) => setExtensionCursors((old) => ({ ...old, [packageKey]: cursor }))}
      labels={KIND_LABEL}
      onReturn={() => onPopView()}
      onAsk={onAskAssistant}
      onSave={onSaveExtensionAnswer}
    />
  );

  // 计算实时课堂对应的本节课资料与课后巩固
  const currentLessonTitle =
    state.liveSession?.lessonTitle || courses[0]?.chapter || state.opsConfig.courseTitle;
  const liveLessonResources = useMemo(() => {
    const exact = state.resources.filter((r) => r.lessonTitle && r.lessonTitle === currentLessonTitle);
    if (exact.length > 0) return exact;
    const num = currentLessonTitle.match(/第\s*(\d+)\s*[讲章]/)?.[1];
    return num
      ? state.resources.filter((r) => r.chapter.includes(num) || r.lessonTitle?.includes(num))
      : state.resources.slice(0, 2);
  }, [state.resources, currentLessonTitle]);

  const liveLessonTasks = useMemo(() => {
    const postTasks = myPackages.filter((pkg) => pkg.taskOrigin === 'lesson_post');
    const exact = postTasks.filter((pkg) => pkg.lessonTitle === currentLessonTitle);
    if (exact.length) return exact;
    // 旧课表和任务包中同一课次可能分别使用“章”和“讲”。
    const lessonNo = (title?: string) => title?.match(/第\s*(\d+)\s*[讲章]/)?.[1];
    const number = lessonNo(currentLessonTitle);
    return number ? postTasks.filter((pkg) => lessonNo(pkg.lessonTitle) === number) : [];
  }, [myPackages, currentLessonTitle]);

  const liveClassScreen = view.level === 'live_class' && liveActions && (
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
      onOpenMaterial={openStuMat}
      onOpenLessonTask={(packageId) => openTaskDetail(packageId)}
      onBack={() => onPopView()}
    />
  );

  // 通用课程资料预览抽屉（在课程资料、实时课堂、往期小结详情中均可用）
  const sharedMaterialSheet = materialSheet && (
    <div className="muse-sheet-backdrop z-50" onClick={() => setMaterialSheet(null)}>
      <div className="muse-sheet-panel exam-file" onClick={(e) => e.stopPropagation()}>
        <div className="muse-sheet-handle" />
        <div className="exam-file-top">
          <div className="exam-file-cover">
            {cover(0)}
            <b>{getDisplayExt(materialSheet.fileType, materialSheet.attachmentName)}</b>
          </div>
          <div>
            <small>{materialSheet.lessonTitle?.split(' · ')[0] || materialSheet.chapter}</small>
            <h2>{materialSheet.name}</h2>
            <small>
              {compactSize(materialSheet.sizeLabel)}　·
              {getDisplayExt(materialSheet.fileType, materialSheet.attachmentName)}
            </small>
          </div>
          <button
            aria-label="收藏当前资料"
            aria-pressed={!!stuBookmarkedIds[materialSheet.id]}
            onClick={() =>
              setStuBookmarkedIds((m) => ({ ...m, [materialSheet.id]: !m[materialSheet.id] }))
            }
          >
            <Bookmark size={19} fill={stuBookmarkedIds[materialSheet.id] ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p>{materialSheet.summary}</p>
        {myPackages
          .filter(
            (p) =>
              p.sourceMaterialIds?.includes(materialSheet.id) ??
              (p.sourceMaterialNames?.includes(materialSheet.name) || p.sourceMaterialName === materialSheet.name)
          )
          .slice(0, 2)
          .map((p) => (
            <button
              key={p.id}
              className="exam-link"
              onClick={() => {
                setMaterialSheet(null);
                openTaskDetail(p.id);
              }}
            >
              <NotebookPen size={18} />
              <span>{p.title}</span>
              <small>{p.questions.length} 题</small>
              <ChevronRight size={16} />
            </button>
          ))}
        <button
          className="muse-pill-dark"
          onClick={() => {
            const name = materialSheet.name;
            setMaterialSheet(null);
            onAskAssistant(`帮我讲讲《${name}》的重点内容`);
          }}
        >
          <BunnyIcon size={20} strokeWidth={2} />
          让小铃导读这份资料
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
