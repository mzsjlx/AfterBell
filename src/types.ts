export type RealmKey = 'foundation' | 'practice' | 'synthesis';

export type TeacherRoleMode = 'course_lead' | 'instructor';

export type TeacherNavKey =
  | 'workbench'
  | 'classes'
  | 'analytics'
  | 'ai_assistant'
  | 'resources'
  | 'plaza'
  | 'grading'
  | 'messages';

export type StudentTabKey = 'home' | 'research' | 'qa' | 'profile';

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
  sourceType: '作业' | '微测' | '预警' | '催办';
  title: string;
  excerpt: string;
  kpId?: string;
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

export interface AppState {
  teacherMobile?: {
    attendance?: { id: string; classId: string; startedAt: string; closed: boolean; present: string[] }[];
    grades?: Record<string, number>;
    exams?: { id: string; classId: string; title: string; startsAt: string }[];
    noticeBadge?: boolean;
    termStart?: string;
    feedback?: { id: string; text: string; date: string }[];
  };
  currentStudentId: string;
  classes: ClassGroup[];
  knowledgePoints: KnowledgePoint[];
  microQuests: MicroQuest[];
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
