import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDefaultDeadline } from '../../utils/dateFormat';
import { forClasses, durationFor as defaultDurationForCategory } from '../../services/authoring';
import {
  BookOpen,
  BookOpenCheck as SunBook,
  ChevronRight as SunNext,
  NotepadText as SunNote,
  NotebookPen as SunPen,
  Check,
  ClipboardList,
  FileCheck2,
  FileEdit,
  FlaskConical,
  LibraryBig,
  Presentation,
  Layers,
  MoreHorizontal,
  FileLock2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  AppState,
  ClassGroup,
  LiveClassActions,
  MicroQuest,
  ResourceFile,
  ResourceFileType,
  TaskCategory,
  TaskOrigin,
  TaskPackage,
  TaskQuestion,
  TaskQuestionKind,
  TEACHER_MATERIAL_GROUPS,
  TeacherMaterialGroup,
} from '../../types';
import { generateTaskPackageFromMaterial } from '../../services/aiService';
import { createCourseFile, PRESET_LESSONS, detectFileTypeFromName, formatBytesLabel } from '../../services/courseUpload';
import { sharedWith } from '../../services/materialLibrary';
import { usePreferences } from '../../preferences';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { softPress } from '../shared/SoftPress';
import {
  SunLinks,
  SunLine,
  MuseCarouselItem,
  MuseHomeTopBar,
  MusePeekCarousel,
  MuseSubpageHeader,
} from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftBellIcon,
  SoftCalendarIcon,
  SoftCheckIcon,
  SoftChevronIcon,
  SoftCloseIcon,
  SoftFolderPlusIcon,
  SoftPlusIcon,
  SoftQuizPenIcon,
  SoftSendIcon,
} from './MuseIcons';
import {
  TeacherClassAnalyticsView,
  TeacherClassHubView,
  TeacherClassMaterialsView,
  TeacherClassReviewListView,
  TeacherClassSubpage,
  TeacherLiveClassView,
  TeacherPackageReviewDetailView,
} from './TeacherClassViews';
import {
  TeacherClassMembersAndGradesView,
  TeacherLessonRecapArchiveView,
} from './TeacherClassGradesAndRecaps';
import { QuestionDiagram } from './QuestionDiagram';
import { AfterBellSoundBars } from './AfterBellMotionUI';

export type TeacherHomeView =
  | { level: 'home' }
  | { level: 'courses' }
  | { level: 'materials'; initialMaterialId?: string }
  | { level: 'global_review_list' }
  | { level: 'class_recaps'; classId?: string }
  | { level: 'class_recap_detail'; recapId: string; classId?: string; doubtId?: string; sequence?: string[] }
  | { level: 'class_hub'; classId: string }
  | { level: 'class_live'; classId: string }
  | { level: 'class_analytics'; classId: string; kpId?: string }
  | { level: 'class_materials'; classId: string }
  | { level: 'class_review_list'; classId: string }
  | { level: 'class_review_detail'; classId: string; packageId: string; submissionId?: string; questionIndex?: number }
  | { level: 'class_performance'; classId: string; studentId?: string; sequence?: string[] }
  | { level: 'class_members'; classId: string }
  | { level: 'task_preview'; classId: string; packageId: string }
  | { level: 'quiz_setup'; ids: string[]; classId: string; origin?: TaskOrigin; lesson?: string; note?: string; recapId?: string }
  | { level: 'quiz_draft_review' }
  | { level: 'quiz_select_classes' };

interface TeacherHomeFlowProps {
  state: AppState;
  framed: boolean;
  unreadNotices: number;
  view: TeacherHomeView;
  fromProfile?: boolean;
  onPushView: (next: TeacherHomeView) => void;
  onPopView: (steps?: number) => void;
  onReplaceView: (next: TeacherHomeView) => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onAskAssistant: (prompt?: string) => void;
  onPublishQuests: (quests: MicroQuest[]) => void;
  onPublishTaskPackage: (pkg: TaskPackage | TaskPackage[]) => boolean;
  onDesktopQuiz?: (request: Extract<TeacherHomeView,{level:'quiz_setup'}>)=>void;
  onReviewTaskSubmission: (
    packageId: string,
    submissionId: string,
    status: 'teacher_confirmed' | 'needs_revision',
    teacherScore?: number,
    teacherComment?: string
  ) => boolean;
  onBatchConfirmAIReview: (packageId: string) => boolean;
  onToggleMountAI: (id: string, mounted: boolean) => void;
  onUploadResource: (file: ResourceFile) => void;
  onGrantClassResource?: (resourceId: string, classId: string, enabled: boolean) => void;
  onTriggerNudge: (studentId: string, contextTitle?: string) => void;
  liveActions: LiveClassActions;
}

const KIND_LABEL: Record<TaskQuestionKind, string> = {
  choice: '选择题',
  blank: '填空题',
  short: '简答题',
};

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

export const TeacherHomeFlow: React.FC<TeacherHomeFlowProps> = ({
  state,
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
  onPublishTaskPackage,
  onDesktopQuiz,
  onReviewTaskSubmission,
  onBatchConfirmAIReview,
  onToggleMountAI,
  onUploadResource,
  onGrantClassResource,
  onTriggerNudge,
  liveActions,
}) => {
  const { desktop } = usePreferences();
  // A result arriving after the user left this flow must not open an empty review page.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [slideIdx, setSlideIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [publishBanner, setPublishBanner] = useState<string | null>(null);

  // Step 1: 出题配置底部抽屉
  const [quizSheetMaterials, setQuizSheetMaterials] = useState<ResourceFile[]>([]);
  const [quizOrigin, setQuizOrigin] = useState<TaskOrigin>('material_self');
  const [quizLessonTitle, setQuizLessonTitle] = useState<string>('');
  const [quizPreferredClassId, setQuizPreferredClassId] = useState<string>('');
  const [appendPickerOpen, setAppendPickerOpen] = useState(false);

  const [taskCategory, setTaskCategory] = useState<TaskCategory>('作业');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDeadline, setTaskDeadline] = useState(() => formatDefaultDeadline(3));
  const [taskDuration, setTaskDuration] = useState('不限时');
  const [choiceCount, setChoiceCount] = useState<string>('3');
  const [blankCount, setBlankCount] = useState<string>('1');
  const [shortCount, setShortCount] = useState<string>('1');
  const [enableExtension, setEnableExtension] = useState<boolean>(false);
  const [lessonNote, setLessonNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);

  // Step 2 & Step 3: 题目与答案过目草稿 + 多班级选择发放
  const [draftPkg, setDraftPkg] = useState<TaskPackage | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [selectedPublishClassIds, setSelectedPublishClassIds] = useState<string[]>([]);

  // 上传每节课课程资料抽屉（支持真实本地文件选择 + 绑定课次 + 选择下发班级）
  const [infoSheetMatId, setInfoSheetMatId] = useState<string | null>(
    view.level === 'materials' ? view.initialMaterialId ?? null : null
  );
  const [addMatOpen, setAddMatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [pickedLocalFile, setPickedLocalFile] = useState<File | null>(null);
  const [newMatName, setNewMatName] = useState('');
  const [newMatType, setNewMatType] = useState<ResourceFileType>('PPT');
  const [newMatGroup, setNewMatGroup] = useState<TeacherMaterialGroup>('课堂课件');
  const [newMatChapter, setNewMatChapter] = useState('第 6 章');
  const [newMatLessonTitle, setNewMatLessonTitle] = useState('第 6 讲 · 一阶暂态与正弦稳态');
  const [newMatClassIds, setNewMatClassIds] = useState<string[]>(() => state.classes.map((c) => c.id));
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // L2 我的资料状态（阿里云盘 + 夸克网盘 8 大真实教学分类 + 腾讯文档批量管理）
  const [matCategoryFilter, setMatCategoryFilter] = useState<'全部' | TeacherMaterialGroup>('全部');
  const [matSearch, setMatSearch] = useState('');
  const [matBatchMode, setMatBatchMode] = useState(false);
  const [matBatchIds, setMatBatchIds] = useState<string[]>([]);
  const [, setSelectedMatId] = useState<string | null>(() => state.resources[0]?.id ?? null);

  const allPackages = state.taskPackages || [];
  const lessonRecaps = state.lessonRecaps || [];
  const infoSheetMat = useMemo(
    () => (infoSheetMatId ? state.resources.find((r) => r.id === infoSheetMatId) || null : null),
    [infoSheetMatId, state.resources]
  );

  const totalStudents = useMemo(
    () => state.classes.reduce((acc, c) => acc + state.students.filter((s) => s.classId === c.id).length, 0),
    [state.classes, state.students]
  );

  const activeClassId = 'classId' in view && view.classId ? view.classId : '';
  const activeClass: ClassGroup | null = activeClassId
    ? state.classes.find((c) => c.id === activeClassId) || state.classes[0] || null
    : null;

  const activeClassStudents = useMemo(
    () => (activeClass ? state.students.filter((s) => s.classId === activeClass.id) : []),
    [state.students, activeClass]
  );

  const activeClassPackages = useMemo(
    () => (activeClass ? allPackages.filter((p) => p.classId === activeClass.id) : []),
    [allPackages, activeClass]
  );

  const activeClassResources = useMemo(
    () =>
      activeClass ? state.resources.filter((r) => sharedWith(r, 'class', activeClass.id)) : state.resources,
    [state.resources, activeClass]
  );

  const openUploadMaterialSheet = (opts?: {
    presetLesson?: string;
    presetChapter?: string;
    presetClassIds?: string[];
  }) => {
    setPickedLocalFile(null);
    setNewMatName('');
    setNewMatType('PPT');
    const category =
      opts?.presetClassIds?.length || matCategoryFilter === '全部' ? '课堂课件' : matCategoryFilter;
    setNewMatGroup(category);
    const lesson =
      opts?.presetLesson ||
      (state.liveSession?.active ? state.liveSession.lessonTitle : PRESET_LESSONS[0].lessonTitle);
    const chMatch = lesson.match(/第\s*(\d+)\s*[讲章]/);
    const ch = opts?.presetChapter || (chMatch ? `第 ${chMatch[1]} 章` : '第 6 章');
    setNewMatLessonTitle(lesson);
    setNewMatChapter(ch);
    setNewMatClassIds(
      category === '私人草稿'
        ? []
        : opts?.presetClassIds && opts.presetClassIds.length > 0
          ? opts.presetClassIds
          : state.classes.map((c) => c.id)
    );
    setSaveError(false);
    setAddMatOpen(true);
  };

  const handleLocalFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPickedLocalFile(file);
    const baseName = file.name.replace(/\.[^.]+$/, '');
    if (!newMatName.trim()) setNewMatName(baseName);
    setNewMatType(detectFileTypeFromName(file.name));
    e.target.value = '';
  };

  const buildDefaultTitle = (mats: ResourceFile[], cat: TaskCategory, origin: TaskOrigin) => {
    const prefix = origin === 'lesson_post' ? '课后巩固 · ' : '';
    if (mats.length > 1) {
      return `${prefix}${mats.length}份资料综合${cat}`;
    }
    const primary = mats[0];
    if (!primary) return `${prefix}${state.opsConfig.courseTitle}${cat}`;
    const kp = state.knowledgePoints.find((k) => k.id === primary.kpId);
    const base = kp ? kp.shortLabel.replace(/·/g, '与') : primary.name.slice(0, 10);
    return `${prefix}${base}${cat}`;
  };

  const openClassHub = (classId: string) => {
    setInfoSheetMatId(null);
    setAddMatOpen(false);
    setQuizSheetMaterials([]);
    setAppendPickerOpen(false);
    onPushView({ level: 'class_hub', classId });
  };

  // There is one shared classroom. Entering from another class must not discard a session in progress.
  const enterClass = (requestedId?: string) => {
    const inProgress = state.liveSession?.active;
    const classId = inProgress ? state.liveSession?.classId : requestedId;
    if (!classId) return;
    if (!inProgress) liveActions.startClass(classId);
    onPushView({ level: 'class_live', classId });
  };

  const navigateClassSubpage = (classId: string, page: TeacherClassSubpage) => {
    setInfoSheetMatId(null);
    setAddMatOpen(false);
    if (page === 'hub') onPushView({ level: 'class_hub', classId });
    else if (page === 'live') enterClass(classId);
    else if (page === 'analytics') onPushView({ level: 'class_analytics', classId });
    else if (page === 'materials') onPushView({ level: 'class_materials', classId });
    else if (page === 'review_list') onPushView({ level: 'class_review_list', classId });
    else if (page === 'recaps') onPushView({ level: 'class_recaps', classId });
    else if (page === 'performance') onPushView({ level: 'class_performance', classId });
    else if (page === 'members') onPushView({ level: 'class_members', classId });
  };

  const openQuizPopup = (
    mats: ResourceFile[],
    preferredClassId: string,
    options?: {
      defaultNote?: string;
      origin?: TaskOrigin;
      lessonTitle?: string;
    }
  ) => {
    if (mats.length === 0) return;
    if (desktop && onDesktopQuiz && view.level !== 'quiz_setup') {
      onDesktopQuiz({level:'quiz_setup',ids:mats.map(m=>m.id),classId:preferredClassId,
        origin:options?.origin, lesson:options?.lessonTitle, note:options?.defaultNote});
      return;
    }
    setGenerationFailed(false);
    const origin: TaskOrigin = options?.origin || 'material_self';
    setQuizSheetMaterials(mats);
    setQuizPreferredClassId(preferredClassId);
    setQuizOrigin(origin);
    setQuizLessonTitle(options?.lessonTitle || mats[0]?.lessonTitle || '');
    setAppendPickerOpen(false);
    setTaskCategory('作业');
    setTaskTitle(buildDefaultTitle(mats, '作业', origin));
    setTaskDeadline(formatDefaultDeadline(3));
    setTaskDuration(defaultDurationForCategory('作业'));
    setChoiceCount('3');
    setBlankCount('1');
    setShortCount('1');
    setEnableExtension(false);
    setLessonNote(options?.defaultNote || '');
  };

  // PC pages pass only the selected IDs into the same authoring and publishing flow.
  useEffect(() => {
    if (view.level !== 'quiz_setup') return;
    const selected = view.ids.map(id => state.resources.find(r => r.id === id)).filter(r => !!r);
    if (!selected.length) return;
    openQuizPopup(selected, view.classId, {
      origin: view.origin, lessonTitle: view.lesson, defaultNote: view.note,
    });
  }, [view]);

  const closeQuizPopup = () => {
    if (generating) return;
    setQuizSheetMaterials([]);
    setAppendPickerOpen(false);
    if (view.level === 'quiz_setup') onPopView();
  };

  const removeQuizMaterial = (id: string) => {
    setQuizSheetMaterials((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((m) => m.id !== id);
      setTaskTitle(buildDefaultTitle(next, taskCategory, quizOrigin));
      return next;
    });
  };

  const appendQuizMaterial = (mat: ResourceFile) => {
    setQuizSheetMaterials((prev) => {
      if (prev.some((m) => m.id === mat.id)) return prev;
      const next = [...prev, mat];
      setTaskTitle(buildDefaultTitle(next, taskCategory, quizOrigin));
      return next;
    });
    setAppendPickerOpen(false);
  };

  const parseCount = (val: string) => {
    const n = parseInt(val, 10);
    if (Number.isNaN(n) || n < 0) return 0;
    return Math.min(20, n);
  };

  const adjustCount = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    current: string,
    delta: number
  ) => {
    const next = Math.max(0, Math.min(20, parseCount(current) + delta));
    setter(String(next));
  };

  // Step 1 -> Step 2: 生成题目与标准答案草稿，推入「题目与答案过目」页
  const handleGenerateDraftPreview = async () => {
    const seedCls =
      state.classes.find((c) => c.id === quizPreferredClassId) || activeClass || state.classes[0];
    const cNum = parseCount(choiceCount);
    const bNum = parseCount(blankCount);
    const sNum = parseCount(shortCount);
    if (!seedCls || quizSheetMaterials.length === 0 || generating || cNum + bNum + sNum === 0) return;

    setGenerating(true);
    setGenerationFailed(false);
    const generated = await generateTaskPackageFromMaterial({
      classGroup: seedCls,
      materials: quizSheetMaterials,
      courseName: state.opsConfig.courseTitle,
      category: taskCategory,
      taskOrigin: quizOrigin,
      lessonTitle: quizLessonTitle || undefined,
      title: taskTitle.trim() || buildDefaultTitle(quizSheetMaterials, taskCategory, quizOrigin),
      deadline: taskDeadline.trim() || formatDefaultDeadline(3),
      durationLabel: taskDuration.trim() || defaultDurationForCategory(taskCategory),
      choiceCount: cNum,
      blankCount: bNum,
      shortCount: sNum,
      enableExtension,
      lessonNote,
      knowledgePoints: state.knowledgePoints,
      config: state.aiConfig,
    }).catch(() => {
      if (mounted.current) {
        setGenerating(false);
        setGenerationFailed(true);
      }
      return null;
    });

    if (!mounted.current || !generated) return;
    setDraftPkg(generated);
    setEditingQuestionId(null);
    setSelectedPublishClassIds(quizPreferredClassId ? [quizPreferredClassId] : [seedCls.id]);
    setGenerating(false);
    setQuizSheetMaterials([]);
    setAppendPickerOpen(false);
    if (view.level === 'quiz_setup') onReplaceView({ level: 'quiz_draft_review' });
    else onPushView({ level: 'quiz_draft_review' });
  };

  const handleRegenerateDraft = async () => {
    if (!draftPkg || generating) return;
    const seedCls = state.classes.find((c) => c.id === draftPkg.classId) || state.classes[0];
    const sourceNames =
      draftPkg.sourceMaterialNames || (draftPkg.sourceMaterialName ? [draftPkg.sourceMaterialName] : []);
    const useMats = draftPkg.sourceMaterialIds
      ? draftPkg.sourceMaterialIds.map(id=>state.resources.find(r=>r.id===id)).filter(r=>!!r)
      : state.resources.filter(r=>sourceNames.includes(r.name));
    if (useMats.length !== (draftPkg.sourceMaterialIds || sourceNames).length) {
      window.alert('出题资料已变更，请重新选择。原稿已保留。');
      return;
    }
    if (!seedCls || useMats.length === 0) return;

    const cNum = draftPkg.questions.filter((q) => q.kind === 'choice').length;
    const bNum = draftPkg.questions.filter((q) => q.kind === 'blank').length;
    const sNum = draftPkg.questions.filter((q) => q.kind === 'short').length;

    setGenerating(true);
    try {
      const regenerated = await generateTaskPackageFromMaterial({
        classGroup: seedCls,
        materials: useMats,
        courseName: state.opsConfig.courseTitle,
        category: draftPkg.category,
        taskOrigin: draftPkg.taskOrigin || 'material_self',
        lessonTitle: draftPkg.lessonTitle,
        title: draftPkg.title,
        deadline: draftPkg.deadline,
        durationLabel: draftPkg.durationLabel,
        choiceCount: cNum,
        blankCount: bNum,
        shortCount: sNum,
        enableExtension: draftPkg.enableExtension,
        lessonNote,
        knowledgePoints: state.knowledgePoints,
        config: state.aiConfig,
      });
      setDraftPkg(regenerated);
      setEditingQuestionId(null);
    } catch {
      window.alert('未能生成新题，已保留原稿，请稍后重试。');
    } finally {
      setGenerating(false);
    }
  };

  // Step 3: 确认发送 -> 弹出两步出题页（quiz_select_classes + quiz_draft_review），原路回到发起页！
  const handleConfirmSendToClasses = () => {
    if (!draftPkg || selectedPublishClassIds.length === 0) return;
    const chosenClasses = state.classes.filter((c) => selectedPublishClassIds.includes(c.id));
    if (chosenClasses.length === 0) return;

    if (!onPublishTaskPackage(forClasses(draftPkg,chosenClasses))) {
      window.alert('发放未完成，请检查班级和本机存储后重试。草稿已保留。');
      return;
    }
    const names = chosenClasses.map((c) => c.name).join('、');
    setPublishBanner(`已向 ${names} 下发《${draftPkg.title}》`);
    window.setTimeout(() => setPublishBanner(null), 3800);

    setDraftPkg(null);
    onPopView(2);
  };

  const updateDraftQuestion = (qid: string, updater: (q: TaskQuestion) => TaskQuestion) => {
    setDraftPkg((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) => (q.id === qid ? updater(q) : q)),
          }
        : prev
    );
  };

  const deleteDraftQuestion = (qid: string) => {
    setDraftPkg((prev) => {
      if (!prev || prev.questions.length <= 1) return prev;
      return { ...prev, questions: prev.questions.filter((q) => q.id !== qid) };
    });
  };

  // 班级顺序与开课入口保持一致。最后一张始终是批阅总览。
  const carouselItems: MuseCarouselItem[] = state.classes.map((cls) => ({
    id: 'teacher-class-' + cls.id,
    tag: state.opsConfig.courseTitle,
    badge: cls.room,
    title: cls.name,
    subtitle: cls.nextLesson,
    meta: String(state.students.filter((st) => st.classId === cls.id).length) + ' 人',
    tone: 'warm',
    bunnyPose: 'greet',
    onClick: () => openClassHub(cls.id),
  }));
  carouselItems.push({
    id: 'teacher-reviews',
    tag: '作业与批阅',
    badge: String(allPackages.length) + ' 份',
    title: '作业批阅',
    subtitle: '课后巩固与资料专题 · 共 ' + totalStudents + ' 名学生',
    meta: String(state.classes.length) + ' 个班级',
    tone: 'sky',
    bunnyPose: 'smile',
    onClick: () => onPushView({ level: 'global_review_list' }),
  });
  const selectedSlide = slideIdx % carouselItems.length;
  const pendingGlobalCount = allPackages.reduce(
    (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
    0
  );

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newMatName.trim() || pickedLocalFile?.name.replace(/\.[^.]+$/, '') || '';
    if (!cleanName || saving) return;
    const targetClasses = state.classes.filter(c => newMatClassIds.includes(c.id));
    setSaving(true);
    setSaveError(false);
    let created: ResourceFile;
    try {
      created = await createCourseFile(state, {
        name: cleanName, file: pickedLocalFile, format: newMatType, group: newMatGroup,
        chapter: newMatChapter, lesson: newMatLessonTitle, classIds: newMatClassIds, mounted: true,
      });
    } catch {
      setSaveError(true);
      return;
    } finally {
      setSaving(false);
    }
    const { id } = created;
    onUploadResource(created);
    setSelectedMatId(id);
    setPickedLocalFile(null);
    setNewMatName('');
    setAddMatOpen(false);

    const sharedNames = targetClasses.map((c) => c.name).join('、');
    setPublishBanner(
      targetClasses.length > 0
        ? `已上传《${cleanName}》并同步至 ${sharedNames}`
        : `已上传《${cleanName}》至教师私有资料库`
    );
    window.setTimeout(() => setPublishBanner(null), 3400);
  };

  // ==================== L1: TEACHER HOME ====================
  const homeScreen = view.level === 'home' && !fromProfile && (
    <main className="sun-home sun-teacher flex-1 min-h-0 overflow-y-auto no-scrollbar relative">
      <div className="min-h-full flex flex-col pb-4 relative">
        <MuseHomeTopBar
          framed={framed}
          onCourses={() => onPushView({ level: 'courses' })}
          avatarSrc={`${STUDENT_ASSET_BASE}/avatar-zhou.png`}
          avatarAlt={`${state.opsConfig.teacherName} 头像`}
          onAvatarClick={onOpenProfile}
          searchValue={searchQuery}
          searchPlaceholder="搜索班级、资料或课堂复盘"
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => {
            const q = searchQuery.trim();
            if (!q) return;
            if (q.includes('资料') || q.includes('课件') || q.includes('教材')) {
              onPushView({ level: 'materials' });
            } else if (q.includes('复盘')) {
              onPushView({ level: 'class_recaps' });
            } else if (q.includes('作业') || q.includes('批')) {
              onPushView({ level: 'global_review_list' });
            } else if (q.includes('班') || q.includes('课程')) {
              onPushView({ level: 'courses' });
            } else {
              onAskAssistant(q);
            }
            setSearchQuery('');
          }}
          rightActions={[
            {
              id: 'recaps-quick',
              label: '课堂复盘',
              icon: <SoftCalendarIcon size={18} strokeWidth={1.9} />,
              onClick: () => onPushView({ level: 'class_recaps' }),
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
          index={selectedSlide}
          onSelect={setSlideIdx}
          live={state.liveSession?.active}
          teacher
          enter={() => enterClass(state.classes[selectedSlide]?.id)}
        />
        <div className="sun-pages">
          {publishBanner && (
            <div className="mx-4 mb-2 rounded-[16px] bg-[#fff0d7] text-[#784115] px-4 py-2.5 text-[13px] font-medium flex items-center justify-between gap-2">
              <span className="truncate">{publishBanner}</span>
            </div>
          )}

          {state.liveSession?.active && (
            <button
              type="button"
              onClick={() => onPushView({ level: 'class_live', classId: state.liveSession!.classId })}
              className="mx-4 mb-3 rounded-[20px] px-4 py-3 text-left text-white flex items-center justify-between gap-3 cursor-pointer"
              style={{
                background: '#44658a',
                boxShadow: '0 14px 26px -16px rgba(56, 40, 108, 0.5)',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AfterBellSoundBars color="#ffdfc7" active size="sm" />
                <span className="text-[14px] font-semibold truncate">
                  {state.liveSession.className} · 授课中
                </span>
              </div>
              <span className="h-7 px-3 rounded-full bg-white text-[#372e29] text-[12px] font-semibold inline-flex items-center shrink-0">
                回到课堂
              </span>
            </button>
          )}

          <SunLinks
            items={[
              ['我的课程', () => onPushView({ level: 'courses' })],
              [
                '我的资料',
                () => {
                  setAddMatOpen(false);
                  onPushView({ level: 'materials' });
                },
              ],
              ['课堂复盘', () => onPushView({ level: 'class_recaps' })],
              ['作业批阅', () => onPushView({ level: 'global_review_list' })],
            ]}
          />
          <section className="sun-today">
            <div>
              <h2>批阅进度</h2>
              <button onClick={() => onPushView({ level: 'global_review_list' })}>
                {pendingGlobalCount} 份待复核
                <SunNext size={14} />
              </button>
            </div>
            {!allPackages.length && (
              <button className="sun-line" onClick={() => onPushView({ level: 'materials' })}>
                <i>
                  <SunPen />
                </i>
                <div>
                  <strong>从资料出题</strong>
                </div>
                <SunNext size={16} />
              </button>
            )}
            {allPackages.slice(0, 3).map((p, i) => {
              const subs = p.classSubmissions || [];
              const count = subs.filter((s) => s.reviewStatus === 'needs_teacher').length;
              const className = state.classes.find((c) => c.id === p.classId)?.name || p.className || '';
              return (
                <SunLine
                  key={p.id}
                  title={p.title}
                  sub={[className, subs.length + ' 人提交'].filter(Boolean).join(' · ')}
                  info={count ? count + ' 份待复核' : subs.length ? '已批阅' : '待提交'}
                  note={!!count}
                  icon={i === 0 ? <SunPen /> : i === 1 ? <SunNote /> : <SunBook />}
                  onClick={() =>
                    onPushView({ level: 'class_review_detail', classId: p.classId, packageId: p.id })
                  }
                />
              );
            })}
          </section>
        </div>
      </div>
    </main>
  );

  // ==================== L2: 我的课程 ====================
  const coursesScreen = view.level === 'courses' && (
    <div className="muse-subpage tf-page tf-agenda">
      <MuseSubpageHeader
        framed={framed}
        title="我的课程"
        onBack={() => onPopView()}
        rightSlot={
          <button className="tf-link" onClick={() => onPushView({ level: 'global_review_list' })}>
            全部批阅
          </button>
        }
      />
      <main className="tf-scroll">
        <header className="tf-planner">
          <span>{state.opsConfig.semester}</span>
          <h1>{state.opsConfig.courseTitle}</h1>
          <div>
            {state.classes.length} 个班级
            <em />共 {totalStudents} 人
          </div>
        </header>
        <h2 className="tf-heading">授课安排</h2>
        <div className="tf-agenda-rows">
          {[...state.classes]
            .sort((a, b) => a.nextLesson.localeCompare(b.nextLesson))
            .map((cls) => {
              const count = state.students.filter((s) => s.classId === cls.id).length;
              const pendingReview = allPackages
                .filter((p) => p.classId === cls.id)
                .reduce(
                  (sum, p) =>
                    sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
                  0
                );
              const [slot, ...names] = cls.nextLesson.split('·');
              const [day, time] = names.length ? slot.trim().split(/\s+/) : ['', ''];
              const isLive = !!state.liveSession?.active && state.liveSession.classId === cls.id;
              return (
                <button
                  key={cls.id}
                  onClick={(e) => {
                    softPress(e.currentTarget, 0.35);
                    openClassHub(cls.id);
                  }}
                >
                  <time>
                    <b>{time}</b>
                    {day}
                  </time>
                  <i />
                  <div>
                    <strong>
                      {cls.name}
                      <SoftChevronIcon size={16} />
                    </strong>
                    <p>{names.length ? names.join(' · ') : cls.nextLesson}</p>
                    <span>
                      {cls.room} · {count} 人
                    </span>
                    {isLive ? (
                      <small>
                        <AfterBellSoundBars color="#b65724" active size="sm" />
                        授课中
                      </small>
                    ) : pendingReview > 0 ? (
                      <small>{pendingReview} 份待过目</small>
                    ) : null}
                  </div>
                </button>
              );
            })}
        </div>
      </main>
    </div>
  );

  // ==================== 全局作业与批阅（带各班标签） ====================
  const globalReviewListScreen = view.level === 'global_review_list' && (
    <TeacherClassReviewListView
      framed={framed}
      cls={null}
      allClasses={state.classes}
      allStudents={state.students}
      students={state.students}
      packages={allPackages}
      onBack={() => onPopView()}
      onOpenPackageReview={(packageId, classId) =>
        onPushView({ level: 'class_review_detail', classId, packageId })
      }
      onGoCreateTask={() => onPushView({ level: 'materials' })}
    />
  );

  // ==================== 课堂复盘档案库（列表 + 详情独立入栈） ====================
  const classRecapsScreen = (view.level === 'class_recaps' || view.level === 'class_recap_detail') && (
    <TeacherLessonRecapArchiveView
      framed={framed}
      cls={activeClass}
      allClasses={state.classes}
      recaps={lessonRecaps}
      selectedRecapId={view.level === 'class_recap_detail' ? view.recapId : null}
      onSelectRecapId={(nextId) => {
        if (nextId) {
          onPushView({
            level: 'class_recap_detail',
            recapId: nextId,
            classId: view.classId,
          });
        } else {
          onPopView();
        }
      }}
      onBack={() => onPopView()}
      onGenerateAIRecap={(recapId) => liveActions.generateAIRecap(recapId)}
      onCreatePostLessonTask={(recap) => {
        const targetMat =
          state.resources.find((r) => r.lessonTitle === recap.lessonTitle) || state.resources[0];
        if (targetMat) {
          openQuizPopup([targetMat], recap.classId, {
            origin: 'lesson_post',
            lessonTitle: recap.lessonTitle,
            defaultNote: `针对《${recap.lessonTitle}》课堂薄弱点课后巩固`,
          });
        }
      }}
    />
  );

  // ==================== L3+: 班级主页 & 独立功能页 ====================
  const classHubScreen = view.level === 'class_hub' && activeClass && (
    <TeacherClassHubView
      framed={framed}
      cls={activeClass}
      students={activeClassStudents}
      packages={activeClassPackages}
      recapCount={lessonRecaps.filter((r) => r.classId === activeClass.id).length}
      materialCount={activeClassResources.length}
      liveSession={state.liveSession}
      onBack={() => onPopView()}
      onStartOrResumeClass={() => enterClass(activeClass.id)}
      onNavigate={(page) => navigateClassSubpage(activeClass.id, page)}
    />
  );

  const activeLiveForClass =
    state.liveSession?.active && activeClass && state.liveSession.classId === activeClass.id
      ? state.liveSession
      : null;

  const liveLessonResources = useMemo(() => {
    if (!activeLiveForClass || !activeClass) return [];
    const exact = activeClassResources.filter(
      (r) => r.lessonTitle && r.lessonTitle === activeLiveForClass.lessonTitle
    );
    if (exact.length > 0) return exact;
    const chNum = activeLiveForClass.lessonTitle.match(/第\s*(\d+)\s*[讲章]/)?.[1];
    return chNum
      ? activeClassResources.filter((r) => r.chapter.includes(chNum) || r.lessonTitle?.includes(chNum))
      : activeClassResources.slice(0, 2);
  }, [activeLiveForClass, activeClass, activeClassResources]);

  const classLiveScreen = view.level === 'class_live' && activeClass && activeLiveForClass && (
    <TeacherLiveClassView
      framed={framed}
      cls={activeClass}
      students={activeClassStudents}
      liveSession={activeLiveForClass}
      lessonRecaps={lessonRecaps}
      lessonResources={liveLessonResources}
      liveActions={liveActions}
      onBack={() => onPopView()}
      onOpenRecapArchive={() => onPushView({ level: 'class_recaps', classId: activeClass.id })}
      onOpenUploadLessonMaterial={() =>
        openUploadMaterialSheet({
          presetLesson: activeLiveForClass.lessonTitle,
          presetClassIds: [activeClass.id],
        })
      }
      onQuizFromLessonMaterial={(mat) =>
        openQuizPopup([mat], activeClass.id, {
          origin: 'lesson_post',
          lessonTitle: activeLiveForClass.lessonTitle,
          defaultNote: `本堂《${activeLiveForClass.lessonTitle}》随堂与课后巩固`,
        })
      }
      onFinishToPostLessonQuiz={() => {
        const targetMat = liveLessonResources[0] || activeClassResources[0] || state.resources[0];
        if (desktop && !fromProfile && targetMat) {
          onReplaceView({ level:'quiz_setup', ids:[targetMat.id], classId:activeClass.id, origin:'lesson_post',
            lesson:activeLiveForClass.lessonTitle, note:`本堂《${activeLiveForClass.lessonTitle}》课后巩固训练` });
          return;
        }
        onPopView();
        if (targetMat) {
          openQuizPopup([targetMat], activeClass.id, {
            origin: 'lesson_post',
            lessonTitle: activeLiveForClass.lessonTitle,
            defaultNote: `本堂《${activeLiveForClass.lessonTitle}》课后巩固训练`,
          });
        }
      }}
    />
  );

  const classAnalyticsScreen = view.level === 'class_analytics' && activeClass && (
    <TeacherClassAnalyticsView
      framed={framed}
      state={state}
      cls={activeClass}
      students={activeClassStudents}
      packages={activeClassPackages}
      onBack={() => onPopView()}
      onGoQuizForKp={(kpId) => {
        const matched = state.resources.filter((r) => r.kpId === kpId);
        const targets = matched.length > 0 ? matched : state.resources.slice(0, 1);
        const kp = state.knowledgePoints.find((k) => k.id === kpId);
        if (targets.length > 0) {
          openQuizPopup(targets, activeClass.id, {
            origin: 'lesson_post',
            defaultNote: kp ? `强化薄弱点：${kp.shortLabel}` : '',
          });
        }
      }}
      onAskAssistant={onAskAssistant}
    />
  );

  const classMaterialsScreen = view.level === 'class_materials' && activeClass && (
    <TeacherClassMaterialsView
      framed={framed}
      cls={activeClass}
      resources={activeClassResources}
      onBack={() => onPopView()}
      onOpenAddMaterial={(presetLesson, presetChapter) =>
        openUploadMaterialSheet({
          presetLesson,
          presetChapter,
          presetClassIds: [activeClass.id],
        })
      }
      onOpenQuizForMaterials={(mats) =>
        openQuizPopup(mats, activeClass.id, {
          origin: 'material_self',
        })
      }
      onOpenInfoMaterial={(mat) => setInfoSheetMatId(mat.id)}
      onAskAssistant={onAskAssistant}
    />
  );

  const classReviewListScreen = view.level === 'class_review_list' && activeClass && (
    <TeacherClassReviewListView
      framed={framed}
      cls={activeClass}
      allClasses={state.classes}
      allStudents={state.students}
      students={activeClassStudents}
      packages={activeClassPackages}
      onBack={() => onPopView()}
      onOpenPackageReview={(packageId) =>
        onPushView({ level: 'class_review_detail', classId: activeClass.id, packageId })
      }
      onGoCreateTask={() => onPushView({ level: 'class_materials', classId: activeClass.id })}
    />
  );

  const reviewDetailPkg =
    view.level === 'class_review_detail' ? allPackages.find((p) => p.id === view.packageId) || null : null;

  const classReviewDetailScreen = view.level === 'class_review_detail' && activeClass && reviewDetailPkg && (
    <TeacherPackageReviewDetailView
      framed={framed}
      cls={activeClass}
      pkg={reviewDetailPkg}
      students={activeClassStudents}
      onBack={() => onPopView()}
      onOpenQuestionsPreview={() =>
        onPushView({
          level: 'task_preview',
          classId: activeClass.id,
          packageId: reviewDetailPkg.id,
        })
      }
      onReviewSubmission={onReviewTaskSubmission}
      onBatchConfirmAI={onBatchConfirmAIReview}
      onTriggerNudge={onTriggerNudge}
    />
  );

  // 班级成员 · 多维平时分台账 + Excel/PDF 导出 + 课堂/课后表现档案
  const classMembersOrPerfScreen = (view.level === 'class_members' || view.level === 'class_performance') &&
    activeClass && (
      <TeacherClassMembersAndGradesView
        framed={framed}
        cls={activeClass}
        allClasses={fromProfile ? state.classes : undefined}
        onSwitchClass={
          fromProfile
            ? (nextClassId) => onReplaceView({ level: view.level, classId: nextClassId })
            : undefined
        }
        courseTitle={state.opsConfig.courseTitle}
        semester={state.opsConfig.semester}
        teacherName={state.opsConfig.teacherName}
        students={activeClassStudents}
        packages={activeClassPackages}
        initialFocus={view.level === 'class_performance' ? 'performance' : 'grades'}
        onBack={() => onPopView()}
        onTriggerNudge={onTriggerNudge}
        onOpenTargetedQuiz={(st) => {
          const targetMat = state.resources.find((r) => st.wrongKpIds.includes(r.kpId)) || state.resources[0];
          if (targetMat) {
            openQuizPopup([targetMat], activeClass.id, {
              origin: 'lesson_post',
              defaultNote: `针对 ${st.name} 等同学的薄弱点定向巩固`,
            });
          }
        }}
        onAskAssistant={onAskAssistant}
      />
    );

  // ==================== Step 2: 题目与答案过目页 ====================
  const quizDraftReviewScreen = view.level === 'quiz_draft_review' && draftPkg && (
    <div className="muse-subpage tf-page tf-draft">
      <MuseSubpageHeader
        framed={framed}
        title="题目与答案过目"

        onBack={() => onPopView()}
        rightSlot={
          <button
            type="button"
            disabled={generating}
            onClick={handleRegenerateDraft}
            className="h-8.5 px-3 rounded-full bg-[#f6f2eb] text-[12.5px] font-medium text-[#372e29] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={13} className={generating ? 'animate-spin' : ''} />
            <span>{generating ? '生成中' : '换一版'}</span>
          </button>
        }
      />

      <FolioSteps step={2} />
      <div className="tf-scroll" inert={generating} aria-busy={generating}>
        <section className="tf-lead">
          <small>
            {draftPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'} · {draftPkg.category} ·{' '}
            {draftPkg.questions.length} 题
          </small>
          <label>
            <input
              aria-label="任务名称"
              type="text"
              value={draftPkg.title}
              onChange={(e) => setDraftPkg({ ...draftPkg, title: e.target.value })}
            />
            <FileEdit size={15} />
          </label>
          <p>
            {draftPkg.deadline} 截止 · {draftPkg.durationLabel || '不限时'}
          </p>
          {!!draftPkg.sourceMaterialNames?.length && <p>选自 {draftPkg.sourceMaterialNames.join('、')}</p>}
        </section>
        <div className="tf-questions">
          {draftPkg.questions.map((q, idx) => {
            const isEditing = editingQuestionId === q.id;
            return (
              <article key={q.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#aa4e22]">
                    <b className="tf-qno">{String(idx + 1).padStart(2, '0')}</b> {KIND_LABEL[q.kind]}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingQuestionId(isEditing ? null : q.id)}
                      className="text-[12.5px] font-medium text-[#aa4e22] cursor-pointer"
                    >
                      {isEditing ? '完成修改' : '编辑'}
                    </button>
                    {draftPkg.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteDraftQuestion(q.id)}
                        className="text-[12.5px] text-[#8a8176] hover:text-[#b4482c] cursor-pointer"
                      >
                        移除
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <textarea
                    rows={3}
                    value={q.prompt}
                    onChange={(e) => updateDraftQuestion(q.id, (old) => ({ ...old, prompt: e.target.value }))}
                    className="w-full rounded-[14px] bg-[#f5f4f8] px-3.5 py-2.5 text-[14.5px] text-[#372e29] leading-[1.6] outline-none focus:bg-white focus:ring-1 focus:ring-[#d99847]"
                  />
                ) : (
                  <p className="text-[15.5px] font-medium text-[#372e29] leading-[1.62]">{q.prompt}</p>
                )}

                {q.kind === 'choice' && q.options && (
                  <div className="space-y-1.5 pt-0.5">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = optIdx === (q.correctIndex ?? 0);
                      return (
                        <div key={optIdx} className="flex items-start gap-2.5 py-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftQuestion(q.id, (old) => ({ ...old, correctIndex: optIdx }))
                            }
                            title="轻点设为正确答案"
                            className={`w-6.5 h-6.5 rounded-full text-[12.5px] font-semibold grid place-items-center shrink-0 mt-0.5 cursor-pointer transition-colors ${
                              isCorrect
                                ? 'bg-[#ffce60] text-[#452c11]'
                                : 'border border-[#cfcbe0] text-[#554a41]'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </button>
                          {isEditing ? (
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                updateDraftQuestion(q.id, (old) => {
                                  const nextOpts = [...(old.options || [])];
                                  nextOpts[optIdx] = e.target.value;
                                  return { ...old, options: nextOpts };
                                })
                              }
                              className="flex-1 h-8 px-2.5 rounded-[10px] bg-[#f5f4f8] text-[14px] text-[#372e29] outline-none"
                            />
                          ) : (
                            <span
                              className={`text-[14.5px] leading-[1.55] flex-1 ${
                                isCorrect ? 'font-semibold text-[#372e29]' : 'text-[#554a41]'
                              }`}
                            >
                              {opt}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    <div className="tf-sol">
                      标准答案：{String.fromCharCode(65 + (q.correctIndex ?? 0))}
                      {q.explanation ? ` · ${q.explanation}` : ''}
                    </div>
                  </div>
                )}

                {q.kind !== 'choice' && (
                  <div className="tf-sol space-y-1">
                    <div className="text-[12px] font-semibold text-[#aa4e22]">标准答案与评分要点</div>
                    {isEditing ? (
                      <textarea
                        rows={2}
                        value={q.referenceAnswer || ''}
                        onChange={(e) =>
                          updateDraftQuestion(q.id, (old) => ({
                            ...old,
                            referenceAnswer: e.target.value,
                          }))
                        }
                        className="w-full rounded-[10px] bg-white px-2.5 py-1.5 text-[13.5px] text-[#372e29] outline-none"
                      />
                    ) : (
                      <p className="text-[13.5px] text-[#372e29] leading-[1.58]">
                        {q.referenceAnswer || q.explanation || '按作答思路与结论给分。'}
                      </p>
                    )}
                  </div>
                )}

                {draftPkg.enableExtension && q.extensions && q.extensions.length > 0 && (
                  <div className="pt-2 border-t border-[#f6f2eb] space-y-1">
                    <div className="text-[12px] font-medium text-[#aa4e22]">
                      选做拓展（{q.extensions.length} 问）
                    </div>
                    {q.extensions.map((ext, eIdx) => (
                      <p key={eIdx} className="text-[12.5px] text-[#776d64] leading-[1.55]">
                        {eIdx + 1}. {ext}
                      </p>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#efe9de] bg-[#fcfcfb] shrink-0">
        <button
          type="button"
          disabled={generating}
          onClick={() => onPushView({ level: 'quiz_select_classes' })}
          className="muse-pill-dark w-full h-12 text-[15px] font-medium inline-flex items-center justify-center gap-2"
        >
          <span>选择发放班级</span>
          <SoftChevronIcon size={16} />
        </button>
      </div>
    </div>
  );

  // ==================== Step 3: 选择发放班级页 ====================
  const quizSelectClassesScreen =
    view.level === 'quiz_select_classes' &&
    draftPkg &&
    (() => {
      const allSelected = selectedPublishClassIds.length === state.classes.length;
      const selectedStudentTotal = state.classes
        .filter((c) => selectedPublishClassIds.includes(c.id))
        .reduce((sum, c) => sum + state.students.filter((s) => s.classId === c.id).length, 0);

      const toggleClassPick = (cid: string) => {
        setSelectedPublishClassIds((prev) =>
          prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
        );
      };

      return (
        <div className="muse-subpage tf-page tf-send">
          <MuseSubpageHeader
            framed={framed}
            title="选择发放班级"

            onBack={() => onPopView()}
          />

          <FolioSteps step={3} />
          <div className="tf-scroll">
            <section className="tf-mail">
              <small>
                {draftPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'} · {draftPkg.category} ·{' '}
                {draftPkg.questions.length} 题
              </small>
              <h2>{draftPkg.title}</h2>
              <p>{draftPkg.deadline} 截止</p>
            </section>
            <div className="flex items-center justify-between py-4">
              <span className="font-semibold">
                接收班级 · {selectedPublishClassIds.length}/{state.classes.length}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPublishClassIds(allSelected ? [] : state.classes.map((c) => c.id))}
                className="text-[13px] font-semibold text-[#aa4e22] cursor-pointer"
              >
                {allSelected ? '取消全选' : '全选'}
              </button>
            </div>

            <div className="divide-y divide-[#efe9de]">
              {state.classes.map((cls) => {
                const picked = selectedPublishClassIds.includes(cls.id);
                const count = state.students.filter((s) => s.classId === cls.id).length;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => toggleClassPick(cls.id)}
                    aria-pressed={picked}
                    className={`w-full px-5 py-4.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                      picked ? 'bg-[#fff7e9]' : 'hover:bg-[#f6f2eb]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="text-[16.5px] font-semibold text-[#372e29]">{cls.name}</div>
                      <div className="text-[13px] text-[#776d64] tabular-nums">
                        {count} 名学生 · {cls.room}
                      </div>
                    </div>
                    <span
                      className={`h-7.5 px-3.5 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                        picked ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#776d64]'
                      }`}
                    >
                      {picked && <SoftCheckIcon size={13} />}
                      <span>{picked ? '已选择' : '选择'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-[#efe9de] bg-[#fcfcfb] shrink-0">
            <button
              type="button"
              disabled={selectedPublishClassIds.length === 0}
              onClick={handleConfirmSendToClasses}
              className="muse-pill-dark w-full h-12 text-[15px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <SoftSendIcon size={16} />
              <span className="tabular-nums">
                {selectedPublishClassIds.length > 0
                  ? `确认发放 · ${selectedPublishClassIds.length} 班 ${selectedStudentTotal} 人`
                  : '请选择班级'}
              </span>
            </button>
          </div>
        </div>
      );
    })();

  // ==================== 已发任务原题预览页 ====================
  const previewPkg =
    view.level === 'task_preview' ? allPackages.find((p) => p.id === view.packageId) || null : null;

  const taskPreviewScreen = view.level === 'task_preview' && previewPkg && activeClass && (
    <div className="muse-subpage tf-page tf-keys">
      <MuseSubpageHeader
        framed={framed}
        title={`${previewPkg.category}原题与答案`}
        subtitle={previewPkg.className || activeClass.name}
        onBack={() => onPopView()}
      />

      <div className="tf-scroll">
        <section className="tf-lead">
          <small>
            {previewPkg.className || activeClass.name} ·{' '}
            {previewPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'} ·{' '}
            {previewPkg.questions.length} 题
          </small>
          <h2>{previewPkg.title}</h2>
          <p>
            {previewPkg.deadline} 截止 · {previewPkg.durationLabel || '不限时'}
          </p>
        </section>
        <div className="tf-questions">
          {previewPkg.questions.map((q, idx) => (
            <article key={q.id} className="space-y-3">
              <small>
                <b className="tf-qno">{String(idx + 1).padStart(2, '0')}</b> {KIND_LABEL[q.kind]}
              </small>
              <p className="text-[16px] font-medium text-[#372e29] leading-[1.65]">{q.prompt}</p>
              <QuestionDiagram prompt={q.prompt} />

              {q.kind === 'choice' && q.options && (
                <div className="mt-3 space-y-1">
                  {q.options.map((opt, optIdx) => {
                    const isAns = optIdx === q.correctIndex;
                    return (
                      <div key={optIdx} className="muse-choice-row cursor-default" data-selected={isAns}>
                        <span className="muse-choice-letter">{String.fromCharCode(65 + optIdx)}</span>
                        <span className="muse-choice-text">{opt}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {(q.kind === 'choice' ? q.correctIndex !== undefined : !!q.referenceAnswer) && (
                <div className="mt-3 text-[14px] text-[#554a41] leading-[1.6]">
                  标准答案：
                  {q.kind === 'choice' ? String.fromCharCode(65 + q.correctIndex!) : q.referenceAnswer}
                </div>
              )}

              {previewPkg.enableExtension && q.extensions && q.extensions.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-[#f0eeec] space-y-2">
                  <div className="text-[12.5px] font-medium text-[#aa4e22]">拓展问答（选做）</div>
                  {q.extensions.map((ext, eIdx) => (
                    <p key={eIdx} className="text-[13.5px] text-[#554a41] leading-[1.6]">
                      {eIdx + 1}. {ext}
                    </p>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );

  // ==================== L2: 我的资料（阿里云盘 + 夸克网盘 8 大真实教学分类 + 腾讯文档极简文件流） ====================
  const materialsScreen =
    view.level === 'materials' &&
    (() => {
      const categoryTiles: {
        key: '全部' | TeacherMaterialGroup;
        label: string;
        icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
      }[] = [
        { key: '全部', label: '全部资料', icon: LibraryBig },
        { key: '课堂课件', label: '课堂课件', icon: Presentation },
        { key: '平时补充', label: '平时补充', icon: SunNote },
        { key: '习题试卷', label: '习题试卷', icon: ClipboardList },
        { key: '实验指导', label: '实验指导', icon: FlaskConical },
        { key: '拓展阅读', label: '拓展阅读', icon: BookOpen },
        { key: '参考答案', label: '参考答案', icon: FileCheck2 },
        { key: '私人草稿', label: '私人草稿', icon: FileLock2 },
      ];

      const q = matSearch.trim().toLowerCase();
      const filteredMats = state.resources.filter((r) => {
        const grp = r.materialGroup || '课堂课件';
        if (matCategoryFilter !== '全部' && grp !== matCategoryFilter) return false;
        if (q && !`${r.name} ${grp} ${r.lessonTitle || ''} ${r.chapter}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });

      const toggleBatchPick = (id: string) => {
        setMatBatchIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      };

      const batchSelectedMats = state.resources.filter((r) => matBatchIds.includes(r.id));

      return (
        <div className="muse-subpage tf-page tf-library relative">
          <MuseSubpageHeader
            framed={framed}
            title="我的资料"
            onBack={() => {
              setMatBatchMode(false);
              setMatBatchIds([]);
              onPopView();
            }}
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMatBatchMode((v) => !v);
                    setMatBatchIds([]);
                  }}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                    matBatchMode ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#372e29]'
                  }`}
                >
                  {matBatchMode ? '完成' : '多选'}
                </button>
                <button
                  type="button"
                  onClick={() => openUploadMaterialSheet()}
                  className="h-8 px-3 rounded-full bg-[#ffce60] text-[#452c11] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13.5} />
                  <span>上传</span>
                </button>
              </div>
            }
          />

          {publishBanner && (
            <div className="mx-5 mb-2 rounded-[12px] bg-[#493629] text-white px-3.5 py-2 text-[12.5px] flex items-center justify-between gap-2">
              <span className="truncate">{publishBanner}</span>
              <button
                type="button"
                onClick={() => {
                  setPublishBanner(null);
                  onPushView({ level: 'global_review_list' });
                }}
                className="text-[#ffdf96] font-medium shrink-0 cursor-pointer"
              >
                查看批阅
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
            {/* 搜索栏 */}
            <div className="px-5 pt-2 pb-3">
              <div className="h-9.5 px-3.5 rounded-full bg-[#f6f2eb] flex items-center gap-2">
                <Search size={14} className="text-[#776d64] shrink-0" />
                <input
                  value={matSearch}
                  onChange={(e) => setMatSearch(e.target.value)}
                  placeholder="搜索资料、章节或课程"
                  className="flex-1 min-w-0 bg-transparent text-[13px] text-[#372e29] placeholder:text-[#8a8176] outline-none"
                />
                {matSearch && (
                  <button
                    type="button"
                    onClick={() => setMatSearch('')}
                    className="text-[#776d64] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <nav className="tf-shelves" aria-label="资料分类">
              {categoryTiles.map(({ key, label, icon: Icon }) => {
                const count =
                  key === '全部'
                    ? state.resources.length
                    : state.resources.filter((r) => (r.materialGroup || '课堂课件') === key).length;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={matCategoryFilter === key}
                    onClick={() => setMatCategoryFilter(key)}
                  >
                    <span>
                      <Icon size={18} strokeWidth={1.8} />
                      <small>{count}</small>
                    </span>
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* 腾讯文档风格极简平铺文件列表 */}
            <section className="px-5 pt-2">
              <div className="py-2 flex items-center justify-between text-[12.5px] text-[#776d64]">
                <span>
                  {matCategoryFilter === '全部' ? '全部文件' : matCategoryFilter}（{filteredMats.length}）
                </span>
                {matBatchMode && (
                  <button
                    type="button"
                    onClick={() =>
                      setMatBatchIds(
                        filteredMats.length > 0 && filteredMats.every((r) => matBatchIds.includes(r.id))
                          ? []
                          : filteredMats.map((r) => r.id)
                      )
                    }
                    className="text-[#aa4e22] font-medium cursor-pointer"
                  >
                    {filteredMats.length > 0 && filteredMats.every((r) => matBatchIds.includes(r.id))
                      ? '取消全选'
                      : '全选'}
                  </button>
                )}
              </div>

              {filteredMats.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <div className="text-[13.5px] text-[#776d64]">
                    {q ? '没有搜到相关资料' : '这里还没有资料'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      openUploadMaterialSheet();
                    }}
                    className="h-9 px-5 rounded-full bg-[#ffce60] text-[#452c11] text-[13px] font-medium cursor-pointer"
                  >
                    上传到{matCategoryFilter === '全部' ? '资料库' : matCategoryFilter}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#efe9de]">
                  {filteredMats.map((r) => {
                    const picked = matBatchIds.includes(r.id);
                    const sharedCnt = (r.grants || []).filter((g) => g.kind === 'class').length;
                    return (
                      <div className="tf-doc" key={r.id}>
                        <button
                          type="button"
                          onClick={() => (matBatchMode ? toggleBatchPick(r.id) : setInfoSheetMatId(r.id))}
                          aria-pressed={matBatchMode ? picked : undefined}
                        >
                          {matBatchMode && <i data-checked={picked}>{picked && <Check size={14} />}</i>}
                          <MuseFileTypeIcon
                            fileType={r.fileType}
                            attachmentName={r.attachmentName}
                            size={39}
                          />
                          <span>
                            <b>{r.name}</b>
                            <small>
                              {r.materialGroup || '课堂课件'} · {getDisplayExt(r.fileType, r.attachmentName)}{' '}
                              · {compactSize(r.sizeLabel)}
                              <br />
                              {sharedCnt ? '已共享 ' + sharedCnt + ' 班' : '仅自己可见'}
                            </small>
                          </span>
                        </button>
                        {!matBatchMode && (
                          <>
                            <button
                              className="tf-cut"
                              type="button"
                              onClick={() => openQuizPopup([r], '', { origin: 'material_self' })}
                            >
                              出题
                            </button>
                            <button
                              className="tf-more"
                              type="button"
                              aria-label="更多操作"
                              onClick={() => setInfoSheetMatId(r.id)}
                            >
                              <MoreHorizontal size={19} />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* 腾讯文档式底部批量操作栏 */}
          {matBatchMode && (
            <div className="absolute inset-x-4 bottom-4 z-30">
              <div className="rounded-full bg-[#493629] text-white pl-5 pr-2 py-2 flex items-center justify-between gap-2 shadow-xl">
                <span className="text-[13px] tabular-nums">已选 {batchSelectedMats.length} 项</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={batchSelectedMats.length === 0}
                    onClick={() => {
                      onAskAssistant(
                        `结合《${batchSelectedMats.map((m) => m.name).join('、')}》整理教学重点`
                      );
                      setMatBatchMode(false);
                      setMatBatchIds([]);
                    }}
                    className="h-9 px-3.5 rounded-full bg-white/15 text-white text-[12.5px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    问小铃
                  </button>
                  <button
                    type="button"
                    disabled={batchSelectedMats.length === 0}
                    onClick={() => {
                      openQuizPopup(batchSelectedMats, '', { origin: 'material_self' });
                      setMatBatchMode(false);
                      setMatBatchIds([]);
                    }}
                    className="h-9 px-4 rounded-full bg-white text-[#372e29] text-[12.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Layers size={13.5} />
                    <span>合并出题</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    })();

  // ==================== SHARED BOTTOM SHEETS ====================
  const totalQ = parseCount(choiceCount) + parseCount(blankCount) + parseCount(shortCount);
  const remainingResources = state.resources.filter(
    (r) => !quizSheetMaterials.some((selected) => selected.id === r.id)
  );

  const sharedSheets = (
    <>
      {/* 1. AI 出题参数配置抽屉 */}
      {quizSheetMaterials.length > 0 && (
        <div className="muse-sheet-backdrop z-50" onClick={closeQuizPopup}>
          <div className="muse-sheet-panel tf-drawer tf-config" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <h2>从资料出题</h2>
              <button
                type="button"
                aria-label="关闭"
                onClick={closeQuizPopup}
                className="p-1.5 text-[#776d64] hover:text-[#372e29] cursor-pointer"
              >
                <SoftCloseIcon size={18} />
              </button>
            </div>

            <FolioSteps step={1} />
            <div className="flex-1 overflow-y-auto pt-3.5 space-y-3.5 no-scrollbar tf-config-scroll">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {quizSheetMaterials.map((mat) => (
                    <span
                      key={mat.id}
                      className="inline-flex items-center gap-1 pl-2.5 pr-2 py-1.5 rounded-full bg-[#fff0d6] text-[12px] text-[#aa4e22] shrink-0"
                    >
                      <span className="truncate max-w-[120px]">{mat.name}</span>
                      {quizSheetMaterials.length > 1 && (
                        <button
                          type="button"
                          aria-label={`移除 ${mat.name}`}
                          onClick={() => removeQuizMaterial(mat.id)}
                          className="w-4 h-4 rounded-full hover:bg-[#fff0d6] grid place-items-center cursor-pointer"
                        >
                          <SoftCloseIcon size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                  {remainingResources.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAppendPickerOpen((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f6f2eb] text-[12px] text-[#554a41] hover:bg-[#efe9de] cursor-pointer shrink-0"
                    >
                      <SoftPlusIcon size={12} />
                      <span>合并资料</span>
                    </button>
                  )}
                </div>

                {appendPickerOpen && remainingResources.length > 0 && (
                  <div className="rounded-[16px] bg-[#f6f2eb] divide-y divide-[#efe9de] max-h-[140px] overflow-y-auto no-scrollbar">
                    {remainingResources.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => appendQuizMaterial(mat)}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-[#fff0d6] transition-colors cursor-pointer"
                      >
                        <MuseFileTypeIcon fileType={mat.fileType} size={22} />
                        <span className="text-[13.5px] text-[#372e29] truncate flex-1">{mat.name}</span>
                        <span className="text-[12px] text-[#aa4e22] shrink-0">加入</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[14px] text-[#554a41]">来源</span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: 'material_self', label: '资料专题' },
                      { key: 'lesson_post', label: '课后巩固' },
                    ] as { key: TaskOrigin; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setQuizOrigin(item.key);
                        setTaskTitle(buildDefaultTitle(quizSheetMaterials, taskCategory, item.key));
                      }}
                      className={`h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                        quizOrigin === item.key
                          ? 'bg-[#fff0d6] text-[#aa4e22] ring-1 ring-[#d99847]'
                          : 'bg-[#f6f2eb] text-[#776d64]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[14px] text-[#554a41]">类型</span>
                <div className="flex items-center gap-1.5">
                  {(['作业', '测试', '考试'] as TaskCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setTaskCategory(cat);
                        setTaskTitle(buildDefaultTitle(quizSheetMaterials, cat, quizOrigin));
                        setTaskDuration(defaultDurationForCategory(cat));
                      }}
                      className={`h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                        taskCategory === cat ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#776d64]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tf-quiz-fields">
                <label>
                  标题
                  <input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder={taskCategory + '名称'}
                  />
                </label>
                <label>
                  截止
                  <input
                    value={taskDeadline}
                    onChange={(e) => setTaskDeadline(e.target.value)}
                    placeholder="截止时间"
                  />
                </label>
                <label>
                  时长
                  <input
                    value={taskDuration}
                    onChange={(e) => setTaskDuration(e.target.value)}
                    placeholder="作答时长"
                  />
                </label>
              </div>
              <div className="border-t border-[#efe9de] divide-y divide-[#efe9de]">
                {[
                  { label: '选择题', val: choiceCount, set: setChoiceCount },
                  { label: '填空题', val: blankCount, set: setBlankCount },
                  { label: '简答题', val: shortCount, set: setShortCount },
                ].map((row) => (
                  <div key={row.label} className="py-2.5 flex items-center justify-between">
                    <span className="text-[14.5px] text-[#372e29]">{row.label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`减少${row.label}`}
                        onClick={() => adjustCount(row.set, row.val, -1)}
                        className="w-8 h-8 rounded-full bg-[#f6f2eb] text-[#554a41] text-[16px] grid place-items-center cursor-pointer"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        inputMode="numeric"
                        aria-label={`${row.label}数量`}
                        value={row.val}
                        onChange={(e) => row.set(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
                        className="muse-num-input tabular-nums"
                      />
                      <button
                        type="button"
                        aria-label={`增加${row.label}`}
                        onClick={() => adjustCount(row.set, row.val, 1)}
                        className="w-8 h-8 rounded-full bg-[#f6f2eb] text-[#554a41] text-[16px] grid place-items-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <input
                type="text"
                value={lessonNote}
                onChange={(e) => setLessonNote(e.target.value)}
                placeholder="补充命题侧重点（选填）"
                className="w-full h-10 px-3.5 rounded-[14px] bg-[#f6f2eb] text-[13.5px] outline-none focus:bg-white focus:ring-1 focus:ring-[#d99847]"
              />

              <div className="tf-generate space-y-1.5">
                {generationFailed && <p role="alert">生成失败，已保留出题设置，请重试。</p>}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={generating || totalQ === 0}
                    onClick={handleGenerateDraftPreview}
                    className="muse-pill-dark flex-1 h-11.5 text-[14.5px] font-medium inline-flex items-center justify-center gap-2"
                  >
                    {generating ? (
                      <>
                        <RefreshCw size={16} className="animate-spin" />
                        <span>生成题目与答案…</span>
                      </>
                    ) : (
                      <>
                        <SoftQuizPenIcon size={16} />
                        <span className="tabular-nums">生成 {totalQ} 题</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      softPress(e.currentTarget, 0.7);
                      setEnableExtension((v) => !v);
                    }}
                    className={`h-11.5 px-4 rounded-full text-[14px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                      enableExtension
                        ? 'bg-[#fff0d6] text-[#aa4e22] ring-1 ring-[#d99847]'
                        : 'bg-[#f6f2eb] text-[#554a41]'
                    }`}
                  >
                    {enableExtension && <SoftCheckIcon size={14} />}
                    <span>拓展</span>
                  </button>
                </div>
                {enableExtension && (
                  <div className="text-[12px] text-[#aa4e22] text-right pr-1">提交后每题附 3 个选做问答</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. 资料信息与班级共享管理抽屉 */}
      {infoSheetMat && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setInfoSheetMatId(null)}>
          <div
            className="muse-sheet-panel tf-drawer tf-sharing space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center gap-3 pb-3.5 border-b border-[#efe9de]">
              <MuseFileTypeIcon fileType={infoSheetMat.fileType} size={34} />
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold text-[#372e29] truncate">{infoSheetMat.name}</div>
                <div className="text-[12.5px] text-[#776d64] mt-0.5 tabular-nums">
                  {infoSheetMat.lessonTitle || infoSheetMat.chapter} · {getDisplayExt(infoSheetMat.fileType)}{' '}
                  · {compactSize(infoSheetMat.sizeLabel)}
                </div>
              </div>
            </div>

            {onGrantClassResource && (
              <div className="space-y-2 pb-3 border-b border-[#efe9de]">
                <div className="text-[13px] font-semibold text-[#372e29]">班级共享</div>
                <div className="tf-choose">
                  {state.classes.map((cls) => {
                    const enabled = sharedWith(infoSheetMat, 'class', cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => onGrantClassResource(infoSheetMat.id, cls.id, !enabled)}
                        className={`h-8 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          enabled ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#776d64]'
                        }`}
                      >
                        {enabled && <SoftCheckIcon size={12} />}
                        <span>{cls.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="divide-y divide-[#efe9de] text-[14px]">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#776d64]">加入小铃知识库</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!infoSheetMat.mountedToAI}
                  aria-label="加入小铃知识库"
                  onClick={() => onToggleMountAI(infoSheetMat.id, !infoSheetMat.mountedToAI)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                    infoSheetMat.mountedToAI ? 'bg-[#ffc04b] justify-end' : 'bg-[#ddd6c8] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. 上传每节课课程资料抽屉（真实文件上传 + 绑定课次 + 选择共享班级） */}
      {addMatOpen && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setAddMatOpen(false)}>
          <form
            onSubmit={handleCreateMaterial}
            onClick={(e) => e.stopPropagation()}
            className="muse-sheet-panel tf-drawer tf-upload space-y-3.5"
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[17px] font-semibold text-[#372e29]">上传资料</div>
                <div className="text-[12px] text-[#776d64] mt-0.5">
                  {newMatGroup === '私人草稿' ? '未选班级时仅自己可见' : '按所选班级同步'}
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setAddMatOpen(false)}
                className="p-1 text-[#776d64] cursor-pointer"
              >
                <SoftCloseIcon size={18} />
              </button>
            </div>

            {/* 真实本地文件选择器 */}
            <input
              ref={uploadInputRef}
              type="file"
              accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.mp4,.md"
              onChange={handleLocalFilePicked}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="w-full rounded-[16px] border border-dashed border-[#d99847] bg-[#fff7e9] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[#fff0d6] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SoftFolderPlusIcon size={20} className="text-[#aa4e22] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#372e29] truncate">
                    {pickedLocalFile ? pickedLocalFile.name : '课件或文档'}
                  </div>
                  <div className="text-[11.5px] text-[#776d64]">
                    {pickedLocalFile
                      ? `${formatBytesLabel(pickedLocalFile.size)} · 点击可重新选择`
                      : '支持 PDF / PPTX / DOCX / XLSX / MP4'}
                  </div>
                </div>
              </div>
              <span className="text-[12px] font-semibold text-[#aa4e22] shrink-0">选择文件</span>
            </button>

            <input
              type="text"
              required
              value={newMatName}
              onChange={(e) => setNewMatName(e.target.value)}
              placeholder="资料名称"
              className="w-full h-10.5 px-3.5 rounded-[14px] bg-[#f6f2eb] text-[14px] outline-none focus:bg-white focus:ring-1 focus:ring-[#d99847]"
            />

            {/* 资料分类（支持课堂课件 + 平时补充 + 习题试卷 + 实验指导 + 拓展阅读 + 参考答案 + 私人草稿） */}
            <div className="space-y-1.5">
              <div className="text-[12.5px] font-medium text-[#554a41]">资料分类</div>
              <div className="tf-arrange">
                {TEACHER_MATERIAL_GROUPS.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    aria-pressed={newMatGroup === grp}
                    onClick={() => {
                      if (grp === '私人草稿' && newMatGroup !== grp) setNewMatClassIds([]);
                      setNewMatGroup(grp);
                    }}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                      newMatGroup === grp ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#554a41]'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            </div>

            {/* 归属课次（仅课堂课件时可选填关联课次） */}
            {newMatGroup === '课堂课件' && (
              <div className="space-y-1.5">
                <div className="text-[12.5px] font-medium text-[#554a41]">关联课次</div>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {PRESET_LESSONS.map((p) => (
                    <button
                      key={p.lessonTitle}
                      type="button"
                      onClick={() => {
                        setNewMatLessonTitle(p.lessonTitle);
                        setNewMatChapter(p.chapter);
                      }}
                      className={`h-7.5 px-3 rounded-full text-[11.5px] font-medium shrink-0 cursor-pointer transition-colors ${
                        newMatLessonTitle === p.lessonTitle
                          ? 'bg-[#fff0d6] text-[#aa4e22] ring-1 ring-[#d99847]'
                          : 'bg-[#f6f2eb] text-[#776d64]'
                      }`}
                    >
                      {p.lessonTitle}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 文件格式（无穿模按钮选择） */}
            <div className="tf-formats" aria-label="文件格式">
              {(
                [
                  { type: 'PPT', label: 'PPTX' },
                  { type: 'PDF', label: 'PDF' },
                  { type: 'DOC', label: 'DOCX' },
                  { type: '实践案例', label: 'XLSX' },
                  { type: '演示视频', label: 'MP4' },
                ] as { type: ResourceFileType; label: string }[]
              ).map((fmt) => (
                <button
                  key={fmt.type}
                  type="button"
                  onClick={() => setNewMatType(fmt.type)}
                  className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer ${
                    newMatType === fmt.type ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#554a41]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            {/* 同步下发班级 */}
            <div className="space-y-1.5">
              <div className="text-[12.5px] font-medium text-[#554a41]">下发班级</div>
              <div className="tf-choose">
                {state.classes.map((cls) => {
                  const picked = newMatClassIds.includes(cls.id);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        setNewMatClassIds((prev) =>
                          prev.includes(cls.id) ? prev.filter((x) => x !== cls.id) : [...prev, cls.id]
                        )
                      }
                      className={`h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        picked ? 'bg-[#ffce60] text-[#452c11]' : 'bg-[#f6f2eb] text-[#776d64]'
                      }`}
                    >
                      {picked && <SoftCheckIcon size={12} />}
                      <span>{cls.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {saveError && <p role="alert">文件保存失败，请检查本机存储后重试。</p>}
            <button disabled={saving} type="submit" className="muse-pill-dark w-full h-11.5 text-[14.5px] font-medium">
              {newMatClassIds.length ? '上传并下发 ' + newMatClassIds.length + ' 个班' : '仅保存到我的资料'}
            </button>
          </form>
        </div>
      )}
    </>
  );

  return (
    <>
      {homeScreen}
      {coursesScreen}
      {globalReviewListScreen}
      {classRecapsScreen}
      {classHubScreen}
      {classLiveScreen}
      {view.level === 'class_live' && !activeLiveForClass && (
        <div className="muse-subpage tf-page">
          <MuseSubpageHeader framed={framed} title="课堂已结束" onBack={() => onPopView()} />
          <button
            className="muse-pill-dark mx-6 mt-6 py-3"
            onClick={() => onReplaceView({ level: 'class_recaps', classId: view.classId })}
          >
            查看课堂复盘
          </button>
        </div>
      )}
      {classAnalyticsScreen}
      {classMaterialsScreen}
      {classReviewListScreen}
      {classReviewDetailScreen}
      {classMembersOrPerfScreen}
      {quizDraftReviewScreen}
      {quizSelectClassesScreen}
      {taskPreviewScreen}
      {materialsScreen}
      {view.level === 'quiz_setup' && !quizSheetMaterials.length && (
        <MuseSubpageHeader framed={framed} title="未找到所选资料" onBack={() => onPopView()} />
      )}
      {sharedSheets}
      {publishBanner && view.level !== 'home' && view.level !== 'materials' && (
        <div role="status" className="absolute inset-x-5 bottom-24 z-50 pointer-events-none text-center">
          <span className="inline-block rounded-2xl bg-black/80 px-4 py-3 text-sm text-white">
            {publishBanner}
          </span>
        </div>
      )}
    </>
  );
};

function FolioSteps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol className="tf-steps" aria-label="出题进度">
      {['设置', '审题', '发放'].map((name, i) => (
        <li key={name} aria-current={step === i + 1 ? 'step' : undefined} data-done={step > i + 1}>
          <i>{step > i + 1 ? <Check size={14} /> : i + 1}</i>
          {name}
        </li>
      ))}
    </ol>
  );
}
