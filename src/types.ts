export type RealmKey = 'foundation' | 'practice' | 'synthesis';

export type TeacherNavKey =
  | 'workbench'
  | 'classes'
  | 'analytics'
  | 'ai_assistant'
  | 'resources'
  | 'plaza'
  | 'grading'
  | 'messages';

export type QuestionCategory = '概念辨析' | '计算求解' | '实验现象' | '考试真题';

export interface ClassGroup {
  id: string;
  name: string;
  major: string;
  studentCount: number;
  weekProgress: number;
  nextLesson: string;
  room: string;
  avgScore: number;
  homeworkRate: number;
}

export interface KnowledgePoint {
  id: string;
  code: string;
  title: string;
  shortLabel: string;
  englishSubtitle: string;
  realm: RealmKey;
  chapter: string;
  summary: string;
  keyTakeaway: string;
  commonPitfall: string;
}

export interface MicroQuest {
  id: string;
  code: string;
  kpId: string;
  realm: RealmKey;
  title: string;
  durationMin: number;
  xpReward: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  completed?: boolean;
  selectedIndex?: number;
  isTeacherPublished?: boolean;
  targetClassId?: string;
  sourceMaterialName?: string;
  publishedAt?: string;
}

export interface Assignment {
  id: string;
  code: string;
  title: string;
  kpId: string;
  deadline: string;
  maxScore: number;
  description: string;
  rubric: string[];
}

export interface RubricDimension {
  label: string;
  score: number;
  maxScore: number;
  note: string;
}

export type SubmissionFlag = 'normal' | 'superficial' | 'ai_copy_risk';
export type SubmissionStatus = 'pending_review' | 'approved' | 'needs_revision';

export interface Submission {
  id: string;
  assignmentId: string;
  classId: string;
  studentId: string;
  studentName: string;
  studentNo: string;
  content: string;
  submittedAt: string;
  aiScore: number;
  aiSummary: string;
  aiStrengths: string[];
  aiGaps: string[];
  aiFlag: SubmissionFlag;
  aiFlagReason?: string;
  status: SubmissionStatus;
  teacherComment?: string;
  verificationQuestion: string;
  verificationPassed: boolean;
  dimensions: RubricDimension[];
}

export interface QuestionItem {
  id: string;
  code: string;
  classId: string;
  kpId: string;
  questionType: QuestionCategory;
  clusterTitle: string;
  authorName: string;
  isAnonymous: boolean;
  content: string;
  upvotes: number;
  upvotedByMe?: boolean;
  status: 'open' | 'ai_answered' | 'teacher_answered';
  aiDraftReply: string;
  officialReply?: string;
  studentConfirmed: 'pending' | 'understood' | 'still_confused';
  createdAt: string;
}

export interface PrivateNote {
  id: string;
  date: string;
  text: string;
}

export interface EvidenceRecord {
  id: string;
  date: string;
  sourceType: '作业' | '微测' | '预警' | '催办' | '课堂';
  title: string;
  excerpt: string;
  kpId?: string;
  bonusDelta?: number;
}

export interface StudentGradeBreakdown {
  /** 课堂表现基础分 (0-100，由出勤率、互动抢答、快答参与综合) */
  classroomScore: number;
  /** 课堂累计互动加分（如 +2, +5） */
  classroomBonus: number;
  /** 出勤次数 / 总课次，例如 "11/12" */
  attendanceLabel: string;
  /** 课堂状态简明标签，例如 "积极抢答" / "全勤稳健" / "偶有缺勤" */
  classroomStatus: string;
  /** 课后作业均分 (0-100) */
  homeworkScore: number;
  /** 随堂与章节测试均分 (0-100) */
  testScore: number;
  /** 阶段考试成绩 (0-100) */
  examScore: number;
  /** 加权综合平时总评 (课堂20% + 作业35% + 测试20% + 考试25% + 课堂加分折算) */
  finalRegularScore: number;
}

export interface StudentProfile {
  id: string;
  classId: string;
  name: string;
  studentNo: string;
  major: string;
  streakDays: number;
  points: number;
  predictedGrade: number;
  taskCompletionRate: number;
  qaCount: number;
  riskLevel: 'safe' | 'watch' | 'high_risk';
  wrongKpIds: string[];
  submittedCount: number;
  mastery: Record<string, number>;
  tags: string[];
  privateNotes: PrivateNote[];
  recentActivity: string;
  aiDiagnosis: string;
  nudgeCount: number;
  evidenceLogs: EvidenceRecord[];
  gradeBreakdown?: StudentGradeBreakdown;
}

export interface PerkItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  costPoints: number;
  stockLeft: number;
  limitPerTerm: number;
  redeemedByMe: number;
}

export type TutorPersona = 'gentle' | 'concise' | 'mentor';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedKpId?: string;
}

export interface AIConfig {
  mode: 'builtin' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  persona: TutorPersona;
}

export interface OpsConfig {
  courseTitle: string;
  courseEnglish: string;
  semester: string;
  teacherName: string;
  inviteCode: string;
  weights: {
    microQuest: number;
    assignment: number;
    mastery: number;
    qaCommunity: number;
  };
  automation: {
    autoNudge24h: boolean;
    autoBreakdownTask: boolean;
    autoBuddyPing: boolean;
    autoTeacherEscalate: boolean;
    antiCopyVerify: boolean;
  };
  assistants: {
    id: string;
    name: string;
    roleTitle: string;
    canReviewDrafts: boolean;
    canViewPrivateNotes: boolean;
    active: boolean;
  }[];
}

export interface NudgeLog {
  id: string;
  timestamp: string;
  studentName: string;
  stage: 'gentle_ai' | 'buddy_ping' | 'teacher_alert';
  message: string;
}

export interface PeerMessage {
  id: string;
  sender: 'me' | 'peer';
  text: string;
  time: string;
}

export interface FriendContact {
  id: string;
  name: string;
  subtitle: string;
  role: 'teacher' | 'classmate';
  online: boolean;
  unread: number;
  messages: PeerMessage[];
}

export interface FriendRequest {
  id: string;
  name: string;
  major: string;
  note: string;
  status: 'pending' | 'accepted' | 'ignored';
}

export type ResourceFileType = 'PDF' | 'PPT' | '实践案例' | '演示视频' | 'DOC' | 'MD' | '其他';

export const MATERIAL_CATEGORIES = ['课件资料', '教学文档', '实验材料', '试题题库', '教学方案', '其他资料'] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const TEACHER_MATERIAL_GROUPS = [
  '课堂课件',
  '平时补充',
  '习题试卷',
  '实验指导',
  '拓展阅读',
  '参考答案',
  '私人草稿',
] as const;
export type TeacherMaterialGroup = (typeof TEACHER_MATERIAL_GROUPS)[number];

export interface MaterialGrant {
  kind: 'class' | 'teacher';
  target: string;
  issuer: string;
}

export interface ResourceFile {
  ownerId?: string;
  createdWithAI?: boolean;
  removedFromLibrary?: boolean;
  modifiedAt?: number;
  sizeBytes?: number;
  savedToLibrary?: boolean;
  category?: MaterialCategory;
  /** 教师资料库细分类别（课堂课件 / 平时补充 / 习题试卷 / 实验指导 / 拓展阅读 / 参考答案 / 私人草稿） */
  materialGroup?: TeacherMaterialGroup;
  folder?: string;
  tags?: string[];
  grants?: MaterialGrant[];
  attachmentName?: string;
  textContent?: string;
  id: string;
  name: string;
  fileType: ResourceFileType;
  sizeLabel: string;
  kpId: string;
  chapter: string;
  /** 归属的具体课次标题，例如 "第 6 讲 · 一阶暂态三要素法" */
  lessonTitle?: string;
  source: '本校' | '公开';
  uploaderName: string;
  uploadedAt: string;
  summary: string;
  publishedToPlaza: boolean;
  mountedToAI: boolean;
  likes: number;
  likedByMe?: boolean;
  bookmarked?: boolean;
}

export type PlazaDiscussionTopic = '教学痛点' | '教法共创' | '命题与评价' | 'AI 助教实践';

export interface PlazaReply {
  id: string;
  authorName: string;
  authorRole: string;
  text: string;
  time: string;
}

export interface PlazaPost {
  id: string;
  authorName: string;
  authorRole: string;
  title: string;
  content: string;
  kpId?: string;
  chapter?: string;
  topic?: PlazaDiscussionTopic;
  category?: '实践案例' | '演示视频' | '教学心得';
  attachmentName?: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
  bookmarked?: boolean;
  pinned?: boolean;
  aiConsensus?: string;
  replies?: PlazaReply[];
}

export interface TeacherInboxThread {
  classGroupId?: string;
  id: string;
  studentId: string;
  studentName: string;
  major: string;
  peerRole: 'student' | 'teacher';
  unread: number;
  unreplied: boolean;
  messages: {
    id: string;
    sender: 'student' | 'teacher';
    resourceId?: string;
    assignmentId?: string;
    text: string;
    time: string;
  }[];
}

export interface SystemNotice {
  id: string;
  channel: 'notice' | 'homework';
  title: string;
  summary: string;
  time: string;
  unread: boolean;
  targetNav?: TeacherNavKey;
}

export interface AgentRunStep {
  id: string;
  time: string;
  label: string;
  status: 'done' | 'running' | 'waiting';
}

export interface AgentToolDraft {
  id: string;
  toolName: 'draft_nudge' | 'draft_cluster_reply' | 'draft_review_digest' | 'draft_daily_brief';
  title: string;
  classId: string;
  summary: string;
  evidence: string;
  content: string;
  status: 'pending' | 'approved' | 'discarded';
  createdAt: string;
}

export interface DailyAgentRun {
  dateLabel: string;
  runTime: string;
  status: 'completed' | 'running' | 'paused';
  steps: AgentRunStep[];
  toolDrafts: AgentToolDraft[];
}

export interface LabExperiment {
  id: string;
  title: string;
  kpId: string;
  kind: '仿真实验' | '实践案例' | '实验视频' | '项目预习';
  summary: string;
  duration: string;
  externalUrl?: string;
  externalLabel?: string;
}

export interface LabSlot {
  id: string;
  dayLabel: string;
  dateNum: string;
  timeRange: string;
  labRoom: string;
  seatsLeft: number;
  booked: boolean;
}

export interface OpsBugReport {
  id: string;
  reporter: string;
  platform: '教师 Web' | '学生 App';
  title: string;
  severity: '重点关注' | '待解答' | '已解决';
  createdAt: string;
}

export type TaskCategory = '作业' | '测试' | '考试';
export type TaskOrigin = 'lesson_post' | 'material_self';
export type TaskQuestionKind = 'choice' | 'blank' | 'short';
export type TaskReviewStatus = 'ai_passed' | 'needs_teacher' | 'teacher_confirmed' | 'needs_revision';

export interface TaskQuestion {
  kpId?: string;
  id: string;
  kind: TaskQuestionKind;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  referenceAnswer?: string;
  explanation?: string;
  extensions?: string[];
}

export interface TaskClassSubmission {
  id: string;
  studentId: string;
  studentName: string;
  studentNo: string;
  submittedAt: string;
  /** 该学生在每道题的具体作答（选择题存选项下标 number，填空/简答存 string），供老师抽查与逐题批阅 */
  answers?: Record<string, string | number>;
  shortAnswerText?: string;
  attachmentImages?: string[];
  /** Legacy images belonged to the whole paper. New submissions retain the question IDs. */
  questionImages?: Record<string, string[]>;
  previous?: TaskClassSubmission;
  aiScore: number;
  aiNote: string;
  aiConfidence: 'high' | 'uncertain';
  uncertainReason?: string;
  reviewStatus: TaskReviewStatus;
  teacherScore?: number;
  teacherComment?: string;
}

export interface TaskPackage {
  recapId?: string;
  id: string;
  title: string;
  category: TaskCategory;
  /** 区分：课后随堂巩固 ('lesson_post') vs 老师上传资料自主出题 ('material_self') */
  taskOrigin?: TaskOrigin;
  lessonTitle?: string;
  courseName?: string;
  classId: string;
  className?: string;
  deadline: string;
  durationLabel?: string;
  notice?: string;
  sourceMaterialName?: string;
  sourceMaterialNames?: string[];
  sourceMaterialIds?: string[];
  publishedAt?: string;
  questionSource?: 'model' | 'examples' | 'manual';
  createdAt: string;
  enableExtension: boolean;
  questions: TaskQuestion[];
  studentAnswers?: Record<string, string | number>;
  studentAttachments?: Record<string, string[]>;
  submitted?: boolean;
  submittedAt?: string;
  extensionAnswers?: Record<string, string>;
  classSubmissions?: TaskClassSubmission[];
}

export interface LivePollOption {
  id: string;
  label: string;
}

export interface LiveQuickAnswer {
  simulated?: boolean;
  studentId: string;
  studentName: string;
  text: string;
  time: string;
  bonusAwarded?: number;
}

export interface LivePoll {
  id: string;
  question: string;
  /** 'free_text' = 自由填写开放式快问快答（默认）；'choice' = 兼容历史选项型 */
  kind?: 'free_text' | 'choice';
  options: LivePollOption[];
  active: boolean;
  sentAt: string;
  votes: Record<string, string>;
  responses?: LiveQuickAnswer[];
}

export interface LiveClassroomDoubt {
  id: string;
  studentId: string;
  studentName: string;
  text: string;
  time: string;
  upvoterIds: string[];
  resolved: boolean;
}

export type RollCallEvalTag = '推导严谨' | '思路清晰' | '直觉敏锐' | '积极互动' | '需课后引导';

export interface LiveRollCallRecord {
  id: string;
  studentId: string;
  studentName: string;
  time: string;
  mode?: 'random' | 'direct' | 'rush';
  /** 抢答审批状态：pending 等待老师同意 -> approved 老师已同意发言 */
  approvalStatus?: 'pending' | 'approved';
  acknowledged?: boolean;
  tag?: RollCallEvalTag | '流畅' | '需引导';
  bonusPoints?: number;
}

export type LessonSessionType = '新授课' | '习题课' | '实验课' | '复习课';

export interface LessonRecapRecord {
  id: string;
  classId: string;
  className: string;
  courseName: string;
  lessonTitle: string;
  lessonType?: LessonSessionType;
  dateLabel: string;
  durationLabel: string;
  room: string;
  presentCount: number;
  totalCount: number;
  paceGoodPct: number;
  paceCount?: number;
  paceGoodCount?: number;
  presentIds?: string[];
  /** All rounds in order. pollSummary remains the last round for older clients. */
  polls?: LivePoll[];
  materialCount?: number;
  interactionRecords: {
    recordId?: string;
    time?: string;
    studentId: string;
    studentName: string;
    modeLabel: string;
    tag?: string;
    bonusPoints: number;
  }[];
  pollSummary?: {
    question: string;
    answeredCount: number;
    topOptionLabel: string;
    studentResponses: { studentId: string; studentName: string; answerLabel: string }[];
  };
  doubtsSummary: {
    id: string;
    studentName: string;
    text: string;
    upvotes: number;
    resolved: boolean;
  }[];
  aiRecap?: {
    generatedAt: string;
    highlights: string;
    painPoints: string;
    nextAdvice: string;
  };
  studentTakeawaySaved?: boolean;
}

export interface LiveClassSession {
  active: boolean;
  classId: string;
  className: string;
  courseName: string;
  lessonTitle: string;
  room: string;
  startedAtMs: number;
  checkinCode: string;
  checkinOpen: boolean;
  presentIds: string[];
  /** studentIds requesting late check-in after checkinOpen closed */
  lateRequestIds?: string[];
  /** studentIds actively rushing to answer (抢答队列) */
  raisedHandIds?: string[];
  /** studentIds approved by teacher to speak */
  approvedRushIds?: string[];
  activePoll: LivePoll | null;
  pollHistory?: LivePoll[];
  endedAtMs?: number;
  paceVotes: Record<string, 'good' | 'slow'>;
  doubts: LiveClassroomDoubt[];
  currentRollCall: LiveRollCallRecord | null;
  rollHistory: LiveRollCallRecord[];
  aiRecapDraft?: LessonRecapRecord['aiRecap'];
  /** 学生端保存本堂核心要点到个人笔记 */
  studentNoteSaved?: boolean;
}

export interface LiveClassActions {
  startClass: (classId: string) => void;
  endClass: () => LessonRecapRecord | null;
  saveRecapSnapshot: () => LessonRecapRecord | null;
  generateAIRecap: (recapId?: string) => void;
  refreshCheckinCode: () => void;
  toggleCheckinOpen: () => void;
  toggleStudentPresent: (studentId: string) => void;
  studentCheckin: (code: string) => { ok: boolean; reason?: string };
  studentRequestLateCheckin: () => void;
  studentToggleRaiseHand: () => void;
  approveStudentRush: (studentId: string) => void;
  pushPoll: (question: string, options?: string[]) => boolean;
  closePoll: () => void;
  studentVotePoll: (optionId: string) => void;
  studentSubmitQuickAnswer?: (text: string) => boolean;
  awardQuickAnswerBonus?: (studentId: string, delta?: number) => void;
  studentVotePace: (pace: 'good' | 'slow') => void;
  studentSubmitDoubt: (text: string) => boolean;
  studentUpvoteDoubt: (doubtId: string) => void;
  resolveDoubt: (doubtId: string) => void;
  setArchivedDoubt?: (recapId: string, doubtId: string, resolved: boolean) => boolean;
  rollCallStudent: (studentId: string, mode?: 'random' | 'direct' | 'rush') => void;
  evaluateRollCall: (recordId: string, payload: { tag?: RollCallEvalTag; bonusPoints?: number }) => void;
  tagRollCall: (recordId: string, tag: '流畅' | '需引导') => void;
  studentAckRollCall: () => void;
  toggleStudentLessonNoteSaved: () => void;
  toggleRecapTakeawaySaved?: (recapId: string) => void;
}

export interface AppState {
  roomMessages?: Record<string, {id:string;senderId:string;name:string;text:string;time:string}[]>;
  lastSeen?: Record<string, string>;
  teacherMobile?: {
    attendance?: { id: string; classId: string; startedAt: string; closed: boolean; present: string[] }[];
    grades?: Record<string, number>;
    exams?: { id: string; classId: string; title: string; startsAt: string }[];
    noticeBadge?: boolean;
    termStart?: string;
    feedback?: { id: string; text: string; date: string }[];
  };
  liveSession?: LiveClassSession | null;
  lessonRecaps?: LessonRecapRecord[];
  currentStudentId: string;
  classes: ClassGroup[];
  knowledgePoints: KnowledgePoint[];
  microQuests: MicroQuest[];
  taskPackages: TaskPackage[];
  assignments: Assignment[];
  submissions: Submission[];
  questions: QuestionItem[];
  students: StudentProfile[];
  perks: PerkItem[];
  chatHistory: ChatMessage[];
  aiConfig: AIConfig;
  opsConfig: OpsConfig;
  nudgeLogs: NudgeLog[];
  friends: FriendContact[];
  friendRequests: FriendRequest[];
  resources: ResourceFile[];
  materialFolders?: string[];
  plazaPosts: PlazaPost[];
  teacherInbox: TeacherInboxThread[];
  systemNotices: SystemNotice[];
  dailyRun: DailyAgentRun;
  labExperiments: LabExperiment[];
  labSlots: LabSlot[];
  bugReports: OpsBugReport[];
}
