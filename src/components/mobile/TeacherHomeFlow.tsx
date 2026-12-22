import React, { useMemo, useRef, useState } from 'react';
import { formatDefaultDeadline, formatYMD } from '../../utils/dateFormat';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  FileCheck2,
  FileEdit,
  FlaskConical,
  FolderKanban,
  FolderOpen,
  History,
  Layers,
  MoreHorizontal,
  NotebookPen,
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
import { LOCAL_TEACHER, sharedWith, storeAttachment } from '../../services/materialLibrary';
import { STUDENT_ASSET_BASE } from '../student/StudentDuskAssets';
import { BunnyIcon } from '../assistant/Bunny';
import { softPress } from '../shared/SoftPress';
import { PhoneStatusBar } from '../shared/MobileLayout';
import {
  MuseCarouselItem,
  MuseFeatureCard,
  MuseHomeTopBar,
  MusePeekCarousel,
  MuseSubpageHeader,
} from './MobileHomeChrome';
import { getDisplayExt, MuseFileTypeIcon } from './MuseFileIcon';
import {
  SoftBackIcon,
  SoftBellIcon,
  SoftBookIcon,
  SoftCalendarIcon,
  SoftCheckIcon,
  SoftChevronIcon,
  SoftCloseIcon,
  SoftFolderIcon,
  SoftFolderPlusIcon,
  SoftGridIcon,
  SoftLayersIcon,
  SoftListIcon,
  SoftPlusIcon,
  SoftQuizPenIcon,
  SoftSendIcon,
  SoftSortArrowIcon,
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
import { AfterBellSoundBars, SPRING_SNAPPY } from './AfterBellMotionUI';
import { AfterBellChapterMaterials } from './AfterBellChapterMaterials';

export type TeacherHomeView =
  | { level: 'home' }
  | { level: 'courses' }
  | { level: 'materials' }
  | { level: 'global_review_list' }
  | { level: 'class_recaps'; classId?: string }
  | { level: 'class_recap_detail'; recapId: string; classId?: string }
  | { level: 'class_hub'; classId: string }
  | { level: 'class_live'; classId: string }
  | { level: 'class_analytics'; classId: string }
  | { level: 'class_materials'; classId: string }
  | { level: 'class_review_list'; classId: string }
  | { level: 'class_review_detail'; classId: string; packageId: string }
  | { level: 'class_performance'; classId: string }
  | { level: 'class_members'; classId: string }
  | { level: 'task_preview'; classId: string; packageId: string }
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
  onPublishTaskPackage: (pkg: TaskPackage | TaskPackage[]) => void;
  onReviewTaskSubmission: (
    packageId: string,
    submissionId: string,
    status: 'teacher_confirmed' | 'needs_revision',
    teacherScore?: number,
    teacherComment?: string
  ) => void;
  onBatchConfirmAIReview: (packageId: string) => void;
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

const PRESET_LESSONS: { lessonTitle: string; chapter: string }[] = [
  { lessonTitle: '第 6 讲 · 一阶暂态与正弦稳态', chapter: '第 6 章' },
  { lessonTitle: '第 5 讲 · 一阶暂态换路定则与三要素推导', chapter: '第 6 章' },
  { lessonTitle: '第 4 讲 · 含受控源线性单口网络等效', chapter: '第 4 章' },
  { lessonTitle: '第 3 讲 · 节点电压与超节点消元', chapter: '第 3 章' },
];

function compactSize(sizeLabel: string): string {
  return sizeLabel.replace(/\s+/g, '');
}

function defaultDurationForCategory(cat: TaskCategory): string {
  if (cat === '考试') return '90 分钟';
  if (cat === '测试') return '25 分钟';
  return '不限时';
}

function detectFileTypeFromName(fileName: string): ResourceFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'PPT';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'DOC';
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) return '实践案例';
  if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm')) return '演示视频';
  if (lower.endsWith('.md')) return 'MD';
  return 'PDF';
}

function formatBytesLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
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
  onReviewTaskSubmission,
  onBatchConfirmAIReview,
  onToggleMountAI,
  onUploadResource,
  onGrantClassResource,
  onTriggerNudge,
  liveActions,
}) => {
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

  // Step 2 & Step 3: 题目与答案过目草稿 + 多班级选择发放
  const [draftPkg, setDraftPkg] = useState<TaskPackage | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [selectedPublishClassIds, setSelectedPublishClassIds] = useState<string[]>([]);

  // 上传每节课课程资料抽屉（支持真实本地文件选择 + 绑定课次 + 选择下发班级）
  const [infoSheetMatId, setInfoSheetMatId] = useState<string | null>(null);
  const [addMatOpen, setAddMatOpen] = useState(false);
  const [pickedLocalFile, setPickedLocalFile] = useState<File | null>(null);
  const [newMatName, setNewMatName] = useState('');
  const [newMatType, setNewMatType] = useState<ResourceFileType>('PPT');
  const [newMatGroup, setNewMatGroup] = useState<TeacherMaterialGroup>('课堂课件');
  const [newMatChapter, setNewMatChapter] = useState('第 6 章');
  const [newMatLessonTitle, setNewMatLessonTitle] = useState('第 6 讲 · 一阶暂态与正弦稳态');
  const [newMatClassIds, setNewMatClassIds] = useState<string[]>(() =>
    state.classes.map((c) => c.id)
  );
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
      activeClass
        ? state.resources.filter((r) => sharedWith(r, 'class', activeClass.id))
        : state.resources,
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
    const lesson =
      opts?.presetLesson ||
      (state.liveSession?.active ? state.liveSession.lessonTitle : PRESET_LESSONS[0].lessonTitle);
    const chMatch = lesson.match(/第\s*(\d+)\s*[讲章]/);
    const ch = opts?.presetChapter || (chMatch ? `第 ${chMatch[1]} 章` : '第 6 章');
    setNewMatLessonTitle(lesson);
    setNewMatChapter(ch);
    setNewMatClassIds(
      opts?.presetClassIds && opts.presetClassIds.length > 0
        ? opts.presetClassIds
        : state.classes.map((c) => c.id)
    );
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

  const navigateClassSubpage = (classId: string, page: TeacherClassSubpage) => {
    setInfoSheetMatId(null);
    setAddMatOpen(false);
    if (page === 'hub') onPushView({ level: 'class_hub', classId });
    else if (page === 'live') onPushView({ level: 'class_live', classId });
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

  const closeQuizPopup = () => {
    setQuizSheetMaterials([]);
    setAppendPickerOpen(false);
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

  const adjustCount = (setter: React.Dispatch<React.SetStateAction<string>>, current: string, delta: number) => {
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
    });

    setDraftPkg(generated);
    setEditingQuestionId(null);
    setSelectedPublishClassIds(
      quizPreferredClassId ? [quizPreferredClassId] : [seedCls.id]
    );
    setGenerating(false);
    closeQuizPopup();
    onPushView({ level: 'quiz_draft_review' });
  };

  const handleRegenerateDraft = async () => {
    if (!draftPkg || generating) return;
    const seedCls =
      state.classes.find((c) => c.id === draftPkg.classId) || state.classes[0];
    const sourceNames =
      draftPkg.sourceMaterialNames || (draftPkg.sourceMaterialName ? [draftPkg.sourceMaterialName] : []);
    const mats = state.resources.filter((r) => sourceNames.includes(r.name));
    const useMats = mats.length > 0 ? mats : state.resources.slice(0, 1);
    if (!seedCls || useMats.length === 0) return;

    const cNum = draftPkg.questions.filter((q) => q.kind === 'choice').length;
    const bNum = draftPkg.questions.filter((q) => q.kind === 'blank').length;
    const sNum = draftPkg.questions.filter((q) => q.kind === 'short').length;

    setGenerating(true);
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
    setGenerating(false);
  };

  // Step 3: 确认发送 -> 弹出两步出题页（quiz_select_classes + quiz_draft_review），原路回到发起页！
  const handleConfirmSendToClasses = () => {
    if (!draftPkg || selectedPublishClassIds.length === 0) return;
    const chosenClasses = state.classes.filter((c) => selectedPublishClassIds.includes(c.id));
    if (chosenClasses.length === 0) return;

    const stamp = Date.now();
    const packagesToPublish: TaskPackage[] = chosenClasses.map((cls, idx) => ({
      ...draftPkg,
      id: `pkg-${stamp}-${idx}-${cls.id}`,
      classId: cls.id,
      className: cls.name,
      publishedAt: '刚刚',
      submitted: false,
      classSubmissions: [],
      questions: draftPkg.questions.map((q, qIdx) => ({
        ...q,
        id: `tq-${stamp}-${idx}-${qIdx}`,
      })),
    }));

    onPublishTaskPackage(packagesToPublish);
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

  // 首页 4 张轮播卡
  const carouselItems: MuseCarouselItem[] = useMemo(() => {
    const c1 = state.classes[0];
    const c2 = state.classes[1] || c1;
    const c3 = state.classes[2] || c1;
    const n1 = state.students.filter((s) => s.classId === c1?.id).length;
    const n2 = state.students.filter((s) => s.classId === c2?.id).length;
    const n3 = state.students.filter((s) => s.classId === c3?.id).length;

    return [
      {
        id: 'slide-1',
        tag: state.opsConfig.courseTitle,
        badge: c1?.room || '教三 402',
        title: c1?.name || '电气 2401 班',
        subtitle: c1?.nextLesson || '2026-12-22 08:00 · 第 6 章 正弦稳态',
        meta: `${n1} 人`,
        tone: 'lavender',
        bunnyPose: 'greet',
        onClick: () => c1 && openClassHub(c1.id),
      },
      {
        id: 'slide-2',
        tag: state.opsConfig.courseTitle,
        badge: c2?.room || '教三 308',
        title: c2?.name || '自动化 2402 班',
        subtitle: c2?.nextLesson || '2026-12-22 10:15 · 第 6 章 换路定则',
        meta: `${n2} 人`,
        tone: 'warm',
        bunnyPose: 'calm',
        onClick: () => c2 && openClassHub(c2.id),
      },
      {
        id: 'slide-3',
        tag: state.opsConfig.courseTitle,
        badge: c3?.room || '实验楼 B204',
        title: c3?.name || '测控 2401 班',
        subtitle: c3?.nextLesson || '2026-12-23 14:00 · 串联谐振实验',
        meta: `${n3} 人`,
        tone: 'sage',
        bunnyPose: 'curious',
        onClick: () => c3 && openClassHub(c3.id),
      },
      {
        id: 'slide-4',
        tag: '作业与批阅',
        badge: `${allPackages.length} 份`,
        title: '全班作业与批阅总览',
        subtitle: `课后巩固与资料专题 · 共 ${totalStudents} 名学生`,
        meta: `${state.classes.length} 个班级`,
        tone: 'sky',
        bunnyPose: 'smile',
        onClick: () => onPushView({ level: 'global_review_list' }),
      },
    ];
  }, [state.classes, state.students, state.opsConfig.courseTitle, allPackages.length, totalStudents]);

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newMatName.trim() || pickedLocalFile?.name.replace(/\.[^.]+$/, '') || '';
    if (!cleanName) return;

    const id = `res-mobile-${Date.now()}`;
    if (pickedLocalFile) {
      try {
        await storeAttachment(id, pickedLocalFile);
      } catch {
        // Ignore IndexedDB quota/private mode error
      }
    }

    const kp =
      state.knowledgePoints.find(
        (k) => newMatChapter.includes(k.chapter.replace(/\s+/g, '')) || k.chapter === newMatChapter
      ) ||
      state.knowledgePoints[3] ||
      state.knowledgePoints[0];

    const targetClasses = state.classes.filter((c) => newMatClassIds.includes(c.id));
    const created: ResourceFile = {
      id,
      ownerId: LOCAL_TEACHER,
      grants: targetClasses.map((c) => ({ kind: 'class' as const, target: c.id, issuer: LOCAL_TEACHER })),
      attachmentName: pickedLocalFile?.name,
      sizeBytes: pickedLocalFile?.size,
      modifiedAt: Date.now(),
      name: cleanName,
      fileType: newMatType,
      sizeLabel: pickedLocalFile
        ? formatBytesLabel(pickedLocalFile.size)
        : newMatType === 'PPT'
        ? '4.2MB'
        : '1.8MB',
      kpId: kp.id,
      chapter: newMatChapter.trim() || '第 6 章',
      lessonTitle: newMatGroup === '课堂课件' ? newMatLessonTitle.trim() || '第 6 讲 · 一阶暂态与正弦稳态' : newMatGroup,
      materialGroup: newMatGroup,
      source: '本校',
      uploaderName: state.opsConfig.teacherName,
      uploadedAt: formatYMD(),
      summary: `${newMatLessonTitle.trim() || newMatChapter}配套课程资料（由 ${state.opsConfig.teacherName} 老师上传）。`,
      publishedToPlaza: false,
      mountedToAI: true,
      likes: 0,
    };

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
    <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar relative">
      <div className="min-h-full flex flex-col pb-4 relative">
        <MuseHomeTopBar
          framed={framed}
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

        {publishBanner && (
          <div className="mx-4 mb-2 rounded-[16px] bg-[#23202a] text-white px-4 py-2.5 text-[13px] font-medium flex items-center justify-between gap-2">
            <span className="truncate">{publishBanner}</span>
          </div>
        )}

        <MusePeekCarousel items={carouselItems} index={slideIdx} onSelect={setSlideIdx} />

        {state.liveSession?.active && (
          <button
            type="button"
            onClick={() => onPushView({ level: 'class_live', classId: state.liveSession!.classId })}
            className="mx-4 mb-3 rounded-[20px] px-4 py-3 text-left text-white flex items-center justify-between gap-3 cursor-pointer"
            style={{
              background: 'linear-gradient(132deg, #27223a 0%, #483b79 58%, #8265b8 100%)',
              boxShadow: '0 14px 26px -16px rgba(56, 40, 108, 0.5)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AfterBellSoundBars color="#ffdfc7" active size="sm" />
              <span className="text-[14px] font-semibold truncate">
                {state.liveSession.className} · 授课中
              </span>
            </div>
            <span className="h-7 px-3 rounded-full bg-white text-[#231f2e] text-[12px] font-semibold inline-flex items-center shrink-0">
              回到课堂
            </span>
          </button>
        )}

        {(() => {
          const pendingGlobalCount = allPackages.reduce(
            (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
            0
          );
          return (
            <section className="muse-two-grid" style={{ gap: 10 }} aria-label="教师一级工作区">
              <MuseFeatureCard
                compact
                title="我的课程"
                subtitle={`${state.opsConfig.courseTitle} · ${state.classes.length} 个班`}
                pillText={`共 ${totalStudents} 人`}
                icon={<SoftBookIcon size={19} strokeWidth={1.9} />}
                glowColor="#dcd2f7"
                iconBg="#f1ecfc"
                iconColor="#6750b8"
                onClick={() => onPushView({ level: 'courses' })}
              />

              <MuseFeatureCard
                compact
                title="我的资料"
                subtitle="课件 · 补充 · 试卷"
                pillText={`${state.resources.length} 份`}
                icon={<SoftFolderIcon size={19} strokeWidth={1.9} />}
                glowColor="#f4dfc9"
                iconBg="#faf1e6"
                iconColor="#b36d31"
                onClick={() => {
                  setAddMatOpen(false);
                  onPushView({ level: 'materials' });
                }}
              />

              <MuseFeatureCard
                compact
                title="作业与批阅"
                subtitle="AI 初审 · 抽查核分"
                pillText={pendingGlobalCount > 0 ? `${pendingGlobalCount} 待过目` : `${allPackages.length} 份任务`}
                icon={<ClipboardCheck size={19} strokeWidth={1.85} />}
                glowColor="#d9ece5"
                iconBg="#edf7f3"
                iconColor="#317d63"
                highlightDot={pendingGlobalCount > 0}
                onClick={() => onPushView({ level: 'global_review_list' })}
              />

              <MuseFeatureCard
                compact
                title="课堂复盘"
                subtitle="考勤 · 快问 · 诊断"
                pillText={`${lessonRecaps.length} 讲档案`}
                icon={<History size={19} strokeWidth={1.85} />}
                glowColor="#dce6f8"
                iconBg="#eef3fc"
                iconColor="#4567b5"
                onClick={() => onPushView({ level: 'class_recaps' })}
              />
            </section>
          );
        })()}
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
        rightSlot={
          <button
            type="button"
            onClick={() => onPushView({ level: 'global_review_list' })}
            className="h-8.5 px-3 rounded-full bg-[#f3f1f8] text-[12.5px] font-medium text-[#322d40] cursor-pointer"
          >
            全部批阅
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="px-5 pt-3 pb-4 border-b border-[#eceae8] flex items-baseline justify-between">
          <h2 className="text-[22px] font-semibold tracking-tight text-[#1d1b20]">
            {state.opsConfig.courseTitle}
          </h2>
          <span className="text-[14px] text-[#8d8992] tabular-nums">
            {state.classes.length} 个班 · 共 {totalStudents} 人
          </span>
        </div>

        <div>
          {state.classes.map((cls) => {
            const count = state.students.filter((s) => s.classId === cls.id).length;
            const pendingReview = allPackages
              .filter((p) => p.classId === cls.id)
              .reduce(
                (sum, p) => sum + (p.classSubmissions || []).filter((s) => s.reviewStatus === 'needs_teacher').length,
                0
              );
            return (
              <button
                key={cls.id}
                type="button"
                onClick={(e) => {
                  softPress(e.currentTarget, 0.35);
                  openClassHub(cls.id);
                }}
                className="w-full px-5 py-5 border-b border-[#eceae8] flex items-center justify-between text-left hover:bg-[#f6f5f4] transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[17px] font-medium text-[#1d1b20]">{cls.name}</div>
                  <div className="text-[13px] text-[#8d8898] mt-0.5">
                    {cls.room} · {cls.nextLesson}
                  </div>
                  {pendingReview > 0 && (
                    <div className="text-[12.5px] text-[#6855b5] font-medium mt-1 tabular-nums">
                      {pendingReview} 份简答待过目
                    </div>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[15px] text-[#7a7680] shrink-0 tabular-nums">
                  <span>{count} 人</span>
                  <SoftChevronIcon size={17} className="text-[#b5b1ba]" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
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
  const classRecapsScreen =
    (view.level === 'class_recaps' || view.level === 'class_recap_detail') && (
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
      onStartOrResumeClass={() => {
        liveActions.startClass(activeClass.id);
        onPushView({ level: 'class_live', classId: activeClass.id });
      }}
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
    view.level === 'class_review_detail'
      ? allPackages.find((p) => p.id === view.packageId) || null
      : null;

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
  const classMembersOrPerfScreen =
    (view.level === 'class_members' || view.level === 'class_performance') && activeClass && (
      <TeacherClassMembersAndGradesView
        framed={framed}
        cls={activeClass}
        allClasses={fromProfile ? state.classes : undefined}
        onSwitchClass={
          fromProfile
            ? (nextClassId) =>
                onReplaceView({ level: view.level, classId: nextClassId })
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
          const targetMat =
            state.resources.find((r) => st.wrongKpIds.includes(r.kpId)) || state.resources[0];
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
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title="题目与答案过目"
        subtitle="第 1 步 / 共 2 步 · 请审阅题目与参考答案"
        onBack={() => onPopView()}
        rightSlot={
          <button
            type="button"
            disabled={generating}
            onClick={handleRegenerateDraft}
            className="h-8.5 px-3 rounded-full bg-[#f3f2f6] text-[12.5px] font-medium text-[#342f42] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw size={13} className={generating ? 'animate-spin' : ''} />
            <span>换一版</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="h-5.5 px-2.5 rounded-full bg-[#efeaf9] text-[#6855b5] text-[11.5px] font-semibold inline-flex items-center">
                {draftPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'}
              </span>
              <span className="text-[12.5px] font-medium text-[#6e697a]">{draftPkg.category}</span>
              <span className="text-[12.5px] text-[#8d8898] tabular-nums">
                · 共 {draftPkg.questions.length} 题
              </span>
            </div>
            <span className="text-[12.5px] text-[#8a8596]">
              {draftPkg.deadline} · {draftPkg.durationLabel || '不限时'}
            </span>
          </div>

          <input
            type="text"
            value={draftPkg.title}
            onChange={(e) => setDraftPkg({ ...draftPkg, title: e.target.value })}
            className="w-full text-[19px] font-semibold text-[#1d1b24] bg-transparent border-b border-transparent focus:border-[#cbbef0] outline-none pb-0.5"
          />

          {draftPkg.sourceMaterialNames && draftPkg.sourceMaterialNames.length > 0 && (
            <div className="text-[12.5px] text-[#8a8596] truncate">
              命题来源：{draftPkg.sourceMaterialNames.join('、')}
            </div>
          )}
        </section>

        <div className="divide-y divide-[#eceae8]">
          {draftPkg.questions.map((q, idx) => {
            const isEditing = editingQuestionId === q.id;
            return (
              <article key={q.id} className="px-5 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#6855b5]">
                    第 {idx + 1} 题 · {KIND_LABEL[q.kind]}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingQuestionId(isEditing ? null : q.id)}
                      className="text-[12.5px] font-medium text-[#6855b5] cursor-pointer"
                    >
                      {isEditing ? '完成修改' : '修改题目/答案'}
                    </button>
                    {draftPkg.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteDraftQuestion(q.id)}
                        className="text-[12.5px] text-[#a09aad] hover:text-[#b4482c] cursor-pointer"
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
                    onChange={(e) =>
                      updateDraftQuestion(q.id, (old) => ({ ...old, prompt: e.target.value }))
                    }
                    className="w-full rounded-[14px] bg-[#f5f4f8] px-3.5 py-2.5 text-[14.5px] text-[#1d1b24] leading-[1.6] outline-none focus:bg-white focus:ring-1 focus:ring-[#cbbef0]"
                  />
                ) : (
                  <p className="text-[15.5px] font-medium text-[#1d1b20] leading-[1.62]">
                    {idx + 1}. {q.prompt}
                  </p>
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
                                ? 'bg-[#6855b5] text-white'
                                : 'border border-[#cfcbe0] text-[#5e596c]'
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
                              className="flex-1 h-8 px-2.5 rounded-[10px] bg-[#f5f4f8] text-[14px] text-[#1d1b24] outline-none"
                            />
                          ) : (
                            <span
                              className={`text-[14.5px] leading-[1.55] flex-1 ${
                                isCorrect ? 'font-semibold text-[#1d1b24]' : 'text-[#4e4959]'
                              }`}
                            >
                              {opt}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    <div className="pt-1 text-[13px] font-medium text-[#2f6e59]">
                      标准答案：{String.fromCharCode(65 + (q.correctIndex ?? 0))}
                      {q.explanation ? ` · ${q.explanation}` : ''}
                    </div>
                  </div>
                )}

                {q.kind !== 'choice' && (
                  <div className="rounded-[14px] bg-[#f7f6fa] px-3.5 py-2.5 space-y-1">
                    <div className="text-[12px] font-semibold text-[#6855b5]">标准答案与评分要点</div>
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
                        className="w-full rounded-[10px] bg-white px-2.5 py-1.5 text-[13.5px] text-[#1d1b24] outline-none"
                      />
                    ) : (
                      <p className="text-[13.5px] text-[#3f3a4d] leading-[1.58]">
                        {q.referenceAnswer || q.explanation || '按推导步骤与最终物理量单位给分。'}
                      </p>
                    )}
                  </div>
                )}

                {draftPkg.enableExtension && q.extensions && q.extensions.length > 0 && (
                  <div className="pt-2 border-t border-[#f2f0f5] space-y-1">
                    <div className="text-[12px] font-medium text-[#6855b5]">
                      提交后附带选做拓展问答（{q.extensions.length} 问）
                    </div>
                    {q.extensions.map((ext, eIdx) => (
                      <p key={eIdx} className="text-[12.5px] text-[#6d687a] leading-[1.55]">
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

      <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] shrink-0">
        <button
          type="button"
          onClick={() => onPushView({ level: 'quiz_select_classes' })}
          className="muse-pill-dark w-full h-12 text-[15px] font-medium inline-flex items-center justify-center gap-2"
        >
          <span>题目无误，下一步选择发放班级</span>
          <SoftChevronIcon size={16} />
        </button>
      </div>
    </div>
  );

  // ==================== Step 3: 选择发放班级页 ====================
  const quizSelectClassesScreen = view.level === 'quiz_select_classes' && draftPkg && (() => {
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
      <div className="muse-subpage">
        <MuseSubpageHeader
          framed={framed}
          title="选择发放班级"
          subtitle="第 2 步 / 共 2 步 · 可选择一个或多个班级同步发送"
          onBack={() => onPopView()}
        />

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[12px]">
              <span className="h-5.5 px-2.5 rounded-full bg-[#efeaf9] text-[#6855b5] font-semibold inline-flex items-center">
                {draftPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'}
              </span>
              <span className="text-[#7c7689]">
                {draftPkg.category} · 共 {draftPkg.questions.length} 题 · {draftPkg.deadline} 截止
              </span>
            </div>
            <h2 className="text-[18px] font-semibold text-[#1d1b24]">{draftPkg.title}</h2>
          </section>

          <div className="px-5 py-3 border-b border-[#eceae8] flex items-center justify-between bg-[#f8f7fb]">
            <span className="text-[13.5px] font-medium text-[#4d485b]">
              选择要接收本次{draftPkg.category}的班级
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedPublishClassIds(allSelected ? [] : state.classes.map((c) => c.id))
              }
              className="text-[13px] font-semibold text-[#6855b5] cursor-pointer"
            >
              {allSelected ? '取消全选' : '全选全部班级'}
            </button>
          </div>

          <div className="divide-y divide-[#eceae8]">
            {state.classes.map((cls) => {
              const picked = selectedPublishClassIds.includes(cls.id);
              const count = state.students.filter((s) => s.classId === cls.id).length;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => toggleClassPick(cls.id)}
                  className={`w-full px-5 py-4.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                    picked ? 'bg-[#f5f2fc]' : 'hover:bg-[#f8f7fa]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-[16.5px] font-semibold text-[#1d1b24]">{cls.name}</div>
                    <div className="text-[13px] text-[#8a8596] tabular-nums">
                      {count} 名学生 · {cls.room}
                    </div>
                  </div>
                  <span
                    className={`h-7.5 px-3.5 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1 transition-all ${
                      picked
                        ? 'bg-[#6855b5] text-white'
                        : 'bg-[#f1eff5] text-[#6f6a7d]'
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

        <div className="px-5 py-3.5 border-t border-[#eceae8] bg-[#fcfcfb] shrink-0">
          <button
            type="button"
            disabled={selectedPublishClassIds.length === 0}
            onClick={handleConfirmSendToClasses}
            className="muse-pill-dark w-full h-12 text-[15px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <SoftSendIcon size={16} />
            <span className="tabular-nums">
              {selectedPublishClassIds.length > 0
                ? `确认发送至 ${selectedPublishClassIds.length} 个班级（共 ${selectedStudentTotal} 人）`
                : '请至少选择 1 个发放班级'}
            </span>
          </button>
        </div>
      </div>
    );
  })();

  // ==================== 已发任务原题预览页 ====================
  const previewPkg =
    view.level === 'task_preview'
      ? allPackages.find((p) => p.id === view.packageId) || null
      : null;

  const taskPreviewScreen = view.level === 'task_preview' && previewPkg && activeClass && (
    <div className="muse-subpage">
      <MuseSubpageHeader
        framed={framed}
        title={`${previewPkg.category}原题与答案`}
        subtitle={previewPkg.className || activeClass.name}
        onBack={() => onPopView()}
      />

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <section className="px-5 pt-2 pb-4 border-b border-[#eceae8] space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <div className="flex items-center gap-1.5">
              <span className="h-5.5 px-2.5 rounded-full bg-[#23202a] text-white font-semibold inline-flex items-center">
                {previewPkg.className || activeClass.name}
              </span>
              <span className="h-5.5 px-2 rounded-full bg-[#efeaf9] text-[#6855b5] font-medium inline-flex items-center">
                {previewPkg.taskOrigin === 'lesson_post' ? '课后巩固' : '资料专题'}
              </span>
            </div>
            <span className="text-[#8a8596]">
              {previewPkg.deadline} · {previewPkg.durationLabel || '不限时'}
            </span>
          </div>
          <h2 className="text-[18.5px] font-semibold text-[#1d1b24]">{previewPkg.title}</h2>
        </section>

        <div className="divide-y divide-[#eceae8]">
          {previewPkg.questions.map((q, idx) => (
            <article key={q.id} className="muse-feed-item">
              <div className="text-[12.5px] text-[#8d8992] mb-1.5">{KIND_LABEL[q.kind]}</div>
              <p className="text-[16px] font-medium text-[#1d1b20] leading-[1.65]">
                {idx + 1}. {q.prompt}
              </p>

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

              {q.kind !== 'choice' && q.referenceAnswer && (
                <div className="mt-3 text-[14px] text-[#5e586d] leading-[1.6]">
                  标准答案：{q.referenceAnswer}
                </div>
              )}

              {previewPkg.enableExtension && q.extensions && q.extensions.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-[#f0eeec] space-y-2">
                  <div className="text-[12.5px] font-medium text-[#6855b5]">拓展问答（选做）</div>
                  {q.extensions.map((ext, eIdx) => (
                    <p key={eIdx} className="text-[13.5px] text-[#5e5a66] leading-[1.6]">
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
  const materialsScreen = view.level === 'materials' && (() => {
    const categoryTiles: {
      key: '全部' | TeacherMaterialGroup;
      label: string;
      icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
      bg: string;
      color: string;
    }[] = [
      { key: '全部', label: '全部资料', icon: FolderKanban, bg: '#F2F0FA', color: '#5E4DC9' },
      { key: '课堂课件', label: '课堂课件', icon: FolderOpen, bg: '#EEF4FD', color: '#3E6EC2' },
      { key: '平时补充', label: '平时补充', icon: NotebookPen, bg: '#FDF3EB', color: '#C67434' },
      { key: '习题试卷', label: '习题试卷', icon: ClipboardCheck, bg: '#EEF8F4', color: '#338466' },
      { key: '实验指导', label: '实验指导', icon: FlaskConical, bg: '#F4F0FC', color: '#7850C2' },
      { key: '拓展阅读', label: '拓展阅读', icon: BookOpen, bg: '#FDF0F4', color: '#BE4D72' },
      { key: '参考答案', label: '参考答案', icon: FileCheck2, bg: '#EEF6F8', color: '#317E8E' },
      { key: '私人草稿', label: '私人草稿', icon: FileEdit, bg: '#F4F4F6', color: '#5B5968' },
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
      <div className="muse-subpage bg-white relative">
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
                  matBatchMode ? 'bg-[#6355D8] text-white' : 'bg-[#F5F4F8] text-[#282638]'
                }`}
              >
                {matBatchMode ? '完成' : '多选'}
              </button>
              <button
                type="button"
                onClick={() => openUploadMaterialSheet()}
                className="h-8 px-3 rounded-full bg-[#181722] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13.5} />
                <span>上传</span>
              </button>
            </div>
          }
        />

        {publishBanner && (
          <div className="mx-5 mb-2 rounded-[12px] bg-[#181722] text-white px-3.5 py-2 text-[12.5px] flex items-center justify-between gap-2">
            <span className="truncate">{publishBanner}</span>
            <button
              type="button"
              onClick={() => {
                setPublishBanner(null);
                onPushView({ level: 'global_review_list' });
              }}
              className="text-[#cfc5ff] font-medium shrink-0 cursor-pointer"
            >
              查看批阅
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
          {/* 搜索栏 */}
          <div className="px-5 pt-2 pb-3">
            <div className="h-9.5 px-3.5 rounded-full bg-[#F5F4F8] flex items-center gap-2">
              <Search size={14} className="text-[#9693A5] shrink-0" />
              <input
                value={matSearch}
                onChange={(e) => setMatSearch(e.target.value)}
                placeholder="搜索课件、补充笔记、试卷或草稿…"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[#161520] placeholder:text-[#9E9BAC] outline-none"
              />
              {matSearch && (
                <button type="button" onClick={() => setMatSearch('')} className="text-[#9693A5] cursor-pointer">
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* 阿里云盘 / 夸克网盘风格 4×2 轻柔图标分类网格 */}
          <section className="px-5 pb-4 border-b border-[#F1F0F6] grid grid-cols-4 gap-y-3.5 gap-x-2">
            {categoryTiles.map((tile) => {
              const Icon = tile.icon;
              const active = matCategoryFilter === tile.key;
              const cnt =
                tile.key === '全部'
                  ? state.resources.length
                  : state.resources.filter((r) => (r.materialGroup || '课堂课件') === tile.key).length;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => setMatCategoryFilter(tile.key)}
                  className="flex flex-col items-center gap-1.5 cursor-pointer group"
                >
                  <div
                    className={`w-11 h-11 rounded-[14px] flex items-center justify-center transition-all ${
                      active ? 'ring-2 ring-[#181722] scale-[1.03]' : 'group-active:scale-95'
                    }`}
                    style={{ background: tile.bg, color: tile.color }}
                  >
                    <Icon size={19} strokeWidth={1.8} />
                  </div>
                  <div className="text-center leading-tight">
                    <div
                      className={`text-[12px] whitespace-nowrap ${
                        active ? 'font-semibold text-[#161520]' : 'text-[#524F62]'
                      }`}
                    >
                      {tile.label}
                    </div>
                    <div className="text-[10.5px] text-[#A09DAE] tabular-nums mt-0.5">{cnt}</div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* 腾讯文档风格极简平铺文件列表 */}
          <section className="px-5 pt-2">
            <div className="py-2 flex items-center justify-between text-[12.5px] text-[#8E8B9E]">
              <span>
                {matCategoryFilter === '全部' ? '全部文件' : matCategoryFilter}（{filteredMats.length}）
              </span>
              {matBatchMode && (
                <button
                  type="button"
                  onClick={() =>
                    setMatBatchIds(
                      matBatchIds.length === filteredMats.length ? [] : filteredMats.map((r) => r.id)
                    )
                  }
                  className="text-[#6355D8] font-medium cursor-pointer"
                >
                  {matBatchIds.length === filteredMats.length ? '取消全选' : '全选'}
                </button>
              )}
            </div>

            {filteredMats.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <div className="text-[13.5px] text-[#9A97A8]">该分类下暂无资料</div>
                <button
                  type="button"
                  onClick={() => {
                    if (matCategoryFilter !== '全部') setNewMatGroup(matCategoryFilter);
                    openUploadMaterialSheet();
                  }}
                  className="h-9 px-5 rounded-full bg-[#181722] text-white text-[13px] font-medium cursor-pointer"
                >
                  上传到{matCategoryFilter === '全部' ? '资料库' : matCategoryFilter}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F2F7]">
                {filteredMats.map((r) => {
                  const picked = matBatchIds.includes(r.id);
                  const sharedCnt = (r.grants || []).filter((g) => g.kind === 'class').length;
                  return (
                    <div
                      key={r.id}
                      onClick={() => (matBatchMode ? toggleBatchPick(r.id) : setInfoSheetMatId(r.id))}
                      className="py-3.5 flex items-center gap-3 cursor-pointer active:bg-[#FAFAFC] transition-colors"
                    >
                      {matBatchMode && (
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            picked ? 'bg-[#6355D8] border-[#6355D8] text-white' : 'border-[#D4D1DF]'
                          }`}
                        >
                          {picked && <Check size={12} strokeWidth={2.5} />}
                        </span>
                      )}

                      <MuseFileTypeIcon fileType={r.fileType} attachmentName={r.attachmentName} size={40} />

                      <div className="flex-1 min-w-0">
                        <div className="text-[14.5px] font-medium text-[#161520] truncate">
                          {r.name}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#9491A3] truncate tabular-nums">
                          {r.materialGroup || '课堂课件'} · {getDisplayExt(r.fileType, r.attachmentName)} · {compactSize(r.sizeLabel)}
                          {sharedCnt > 0 ? ` · 已共享 ${sharedCnt} 班` : ' · 仅自己可见'}
                        </div>
                      </div>

                      {!matBatchMode && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openQuizPopup([r], '', { origin: 'material_self' });
                            }}
                            className="h-7 px-3 rounded-full bg-[#F5F4F8] text-[#5B4BC8] text-[12px] font-medium cursor-pointer"
                          >
                            出题
                          </button>
                          <button
                            type="button"
                            aria-label="更多操作"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInfoSheetMatId(r.id);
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
        </div>

        {/* 腾讯文档式底部批量操作栏 */}
        {matBatchMode && (
          <div className="absolute inset-x-4 bottom-4 z-30">
            <div className="rounded-full bg-[#181722] text-white pl-5 pr-2 py-2 flex items-center justify-between gap-2 shadow-xl">
              <span className="text-[13px] tabular-nums">已选 {batchSelectedMats.length} 项</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={batchSelectedMats.length === 0}
                  onClick={() => {
                    onAskAssistant(`结合《${batchSelectedMats.map((m) => m.name).join('、')}》整理教学重点`);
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
                  className="h-9 px-4 rounded-full bg-white text-[#181722] text-[12.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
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
          <div className="muse-sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#eceae8]">
              <div className="flex items-center gap-3 min-w-0">
                {quizSheetMaterials.length === 1 ? (
                  <MuseFileTypeIcon fileType={quizSheetMaterials[0].fileType} size={30} />
                ) : (
                  <span className="w-8 h-8 rounded-[10px] bg-[#efeaf9] text-[#6855b5] grid place-items-center shrink-0">
                    <SoftLayersIcon size={18} />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold text-[#1d1b20] truncate">
                    {quizSheetMaterials.length === 1
                      ? quizSheetMaterials[0].name
                      : `已合并 ${quizSheetMaterials.length} 份资料出题`}
                  </div>
                  <div className="text-[12.5px] text-[#8d8992] mt-0.5">
                    生成后先过目题目与答案，再选班级发送
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={closeQuizPopup}
                className="p-1.5 text-[#8d8992] hover:text-[#1d1b20] cursor-pointer"
              >
                <SoftCloseIcon size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pt-3.5 space-y-3.5 no-scrollbar">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {quizSheetMaterials.map((mat) => (
                    <span
                      key={mat.id}
                      className="inline-flex items-center gap-1 pl-2.5 pr-2 py-1.5 rounded-full bg-[#f4f1fa] text-[12px] text-[#4e3f87] shrink-0"
                    >
                      <span className="truncate max-w-[120px]">{mat.name}</span>
                      {quizSheetMaterials.length > 1 && (
                        <button
                          type="button"
                          aria-label={`移除 ${mat.name}`}
                          onClick={() => removeQuizMaterial(mat.id)}
                          className="w-4 h-4 rounded-full hover:bg-[#e5def6] grid place-items-center cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f3f2f5] text-[12px] text-[#5e5a66] hover:bg-[#eae8ef] cursor-pointer shrink-0"
                    >
                      <SoftPlusIcon size={12} />
                      <span>合并资料</span>
                    </button>
                  )}
                </div>

                {appendPickerOpen && remainingResources.length > 0 && (
                  <div className="rounded-[16px] bg-[#f7f6f9] divide-y divide-[#eceae8] max-h-[140px] overflow-y-auto no-scrollbar">
                    {remainingResources.map((mat) => (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => appendQuizMaterial(mat)}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-[#efeaf9] transition-colors cursor-pointer"
                      >
                        <MuseFileTypeIcon fileType={mat.fileType} size={22} />
                        <span className="text-[13.5px] text-[#1d1b20] truncate flex-1">{mat.name}</span>
                        <span className="text-[12px] text-[#6855b5] shrink-0">加入</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[14px] text-[#5e5a64]">归属栏目</span>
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
                          ? 'bg-[#efeaf9] text-[#6855b5] ring-1 ring-[#cfc3ee]'
                          : 'bg-[#f3f2f5] text-[#6d6973]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[14px] text-[#5e5a64]">类型</span>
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
                        taskCategory === cat
                          ? 'bg-[#232027] text-white'
                          : 'bg-[#f3f2f5] text-[#6d6973]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder={`${taskCategory}名称`}
                  className="w-full h-10 px-3.5 rounded-[14px] bg-[#f3f2f5] text-[14px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={taskDeadline}
                    onChange={(e) => setTaskDeadline(e.target.value)}
                    placeholder="截止时间"
                    className="h-9.5 px-3.5 rounded-[14px] bg-[#f3f2f5] text-[13.5px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
                  />
                  <input
                    type="text"
                    value={taskDuration}
                    onChange={(e) => setTaskDuration(e.target.value)}
                    placeholder="作答时长"
                    className="h-9.5 px-3.5 rounded-[14px] bg-[#f3f2f5] text-[13.5px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
                  />
                </div>
              </div>

              <div className="border-t border-[#eceae8] divide-y divide-[#f2f0f2]">
                {[
                  { label: '选择题', val: choiceCount, set: setChoiceCount },
                  { label: '填空题', val: blankCount, set: setBlankCount },
                  { label: '简答题', val: shortCount, set: setShortCount },
                ].map((row) => (
                  <div key={row.label} className="py-2.5 flex items-center justify-between">
                    <span className="text-[14.5px] text-[#1d1b20]">{row.label}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`减少${row.label}`}
                        onClick={() => adjustCount(row.set, row.val, -1)}
                        className="w-8 h-8 rounded-full bg-[#f3f2f5] text-[#45414c] text-[16px] grid place-items-center cursor-pointer"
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
                        className="w-8 h-8 rounded-full bg-[#f3f2f5] text-[#45414c] text-[16px] grid place-items-center cursor-pointer"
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
                className="w-full h-10 px-3.5 rounded-[14px] bg-[#f3f2f5] text-[13.5px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
              />

              <div className="pt-1 space-y-1.5">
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
                        <span className="tabular-nums">生成题目与答案过目（{totalQ} 题）</span>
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
                        ? 'bg-[#efeaf9] text-[#6855b5] ring-1 ring-[#cfc3ee]'
                        : 'bg-[#f3f2f5] text-[#5e5a66]'
                    }`}
                  >
                    {enableExtension && <SoftCheckIcon size={14} />}
                    <span>拓展</span>
                  </button>
                </div>
                {enableExtension && (
                  <div className="text-[12px] text-[#6855b5] text-right pr-1">
                    已开启拓展 · 学生提交后每题附 3 个选做拓展问答
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. 资料信息与班级共享管理抽屉 */}
      {infoSheetMat && (
        <div className="muse-sheet-backdrop z-50" onClick={() => setInfoSheetMatId(null)}>
          <div className="muse-sheet-panel space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="muse-sheet-handle" />
            <div className="flex items-center gap-3 pb-3.5 border-b border-[#eceae8]">
              <MuseFileTypeIcon fileType={infoSheetMat.fileType} size={34} />
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold text-[#1d1b20] truncate">{infoSheetMat.name}</div>
                <div className="text-[12.5px] text-[#8d8992] mt-0.5 tabular-nums">
                  {infoSheetMat.lessonTitle || infoSheetMat.chapter} · {getDisplayExt(infoSheetMat.fileType)} ·{' '}
                  {compactSize(infoSheetMat.sizeLabel)}
                </div>
              </div>
            </div>

            {onGrantClassResource && (
              <div className="space-y-2 pb-3 border-b border-[#eceae8]">
                <div className="text-[13px] font-semibold text-[#1d1b24]">
                  同步下发班级（勾选后学生端「课程资料」可见）
                </div>
                <div className="flex flex-wrap gap-2">
                  {state.classes.map((cls) => {
                    const enabled = sharedWith(infoSheetMat, 'class', cls.id);
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => onGrantClassResource(infoSheetMat.id, cls.id, !enabled)}
                        className={`h-8 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          enabled
                            ? 'bg-[#6855b5] text-white'
                            : 'bg-[#f3f2f6] text-[#6d687a]'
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

            <div className="divide-y divide-[#eceae8] text-[14px]">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#8d8992]">AI 知识库挂载</span>
                <button
                  type="button"
                  onClick={() => onToggleMountAI(infoSheetMat.id, !infoSheetMat.mountedToAI)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                    infoSheetMat.mountedToAI ? 'bg-[#6750b8] justify-end' : 'bg-[#dcd8e2] justify-start'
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
            className="muse-sheet-panel space-y-3.5"
          >
            <div className="muse-sheet-handle" />
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[17px] font-semibold text-[#1d1b20]">上传每节课课程资料</div>
                <div className="text-[12px] text-[#8a8596] mt-0.5">
                  上传后自动按课次同步至所选班级的学生端
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddMatOpen(false)}
                className="p-1 text-[#8d8992] cursor-pointer"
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
              className="w-full rounded-[16px] border border-dashed border-[#c9bfe8] bg-[#f7f5fc] px-4 py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[#f1ecfa] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SoftFolderPlusIcon size={20} className="text-[#6855b5] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[#231f2e] truncate">
                    {pickedLocalFile ? pickedLocalFile.name : '点击从本地选择课件或文档'}
                  </div>
                  <div className="text-[11.5px] text-[#7c7689]">
                    {pickedLocalFile
                      ? `${formatBytesLabel(pickedLocalFile.size)} · 点击可重新选择`
                      : '支持 PDF / PPTX / DOCX / XLSX / MP4'}
                  </div>
                </div>
              </div>
              <span className="text-[12px] font-semibold text-[#6855b5] shrink-0">选择文件</span>
            </button>

            <input
              type="text"
              required
              value={newMatName}
              onChange={(e) => setNewMatName(e.target.value)}
              placeholder="资料显示名称（选文件后自动填入）"
              className="w-full h-10.5 px-3.5 rounded-[14px] bg-[#f3f2f5] text-[14px] outline-none focus:bg-white focus:ring-1 focus:ring-[#c4b8e8]"
            />

            {/* 资料分类（支持课堂课件 + 平时补充 + 习题试卷 + 实验指导 + 拓展阅读 + 参考答案 + 私人草稿） */}
            <div className="space-y-1.5">
              <div className="text-[12.5px] font-medium text-[#5e5a66]">资料分类</div>
              <div className="flex flex-wrap gap-1.5">
                {TEACHER_MATERIAL_GROUPS.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setNewMatGroup(grp)}
                    className={`h-8 px-3 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                      newMatGroup === grp
                        ? 'bg-[#181722] text-white'
                        : 'bg-[#f4f3f7] text-[#5e5a6a]'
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
                <div className="text-[12.5px] font-medium text-[#5e5a66]">关联课次</div>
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
                          ? 'bg-[#efeaf9] text-[#6855b5] ring-1 ring-[#cfc3f0]'
                          : 'bg-[#f4f3f7] text-[#6a6578]'
                      }`}
                    >
                      {p.lessonTitle}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 文件格式（无穿模按钮选择） */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                    newMatType === fmt.type ? 'bg-[#6355D8] text-white' : 'bg-[#f4f3f7] text-[#5e5a6a]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            {/* 同步下发班级 */}
            <div className="space-y-1.5">
              <div className="text-[12.5px] font-medium text-[#5e5a66]">同步下发至班级</div>
              <div className="flex flex-wrap gap-1.5">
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
                        picked ? 'bg-[#6855b5] text-white' : 'bg-[#f3f2f6] text-[#6d687a]'
                      }`}
                    >
                      {picked && <SoftCheckIcon size={12} />}
                      <span>{cls.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button type="submit" className="muse-pill-dark w-full h-11.5 text-[14.5px] font-medium">
              确认上传并下发（{newMatClassIds.length} 个班级）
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
      {classAnalyticsScreen}
      {classMaterialsScreen}
      {classReviewListScreen}
      {classReviewDetailScreen}
      {classMembersOrPerfScreen}
      {quizDraftReviewScreen}
      {quizSelectClassesScreen}
      {taskPreviewScreen}
      {materialsScreen}
      {sharedSheets}
    </>
  );
};
