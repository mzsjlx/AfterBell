export type ViewMode = 'teacher' | 'student_preview';

export type RealmKey = 'foundation' | 'practice' | 'synthesis';

export interface KnowledgePoint {
  id: string;
  code: string;
  title: string;
  englishSubtitle: string;
  realm: RealmKey;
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

export type SubmissionFlag = 'normal' | 'superficial' | 'ai_copy_risk';
export type SubmissionStatus = 'pending_review' | 'approved' | 'needs_revision';

export interface Submission {
  id: string;
  assignmentId: string;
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
}

export interface QuestionItem {
  id: string;
  code: string;
  kpId: string;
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

export interface StudentProfile {
  id: string;
  name: string;
  studentNo: string;
  major: string;
  streakDays: number;
  points: number;
  predictedGrade: number;
  taskCompletionRate: number;
  qaCount: number;
  riskLevel: 'safe' | 'watch' | 'high_risk';
  /** Knowledge point IDs where this student has recorded mistakes */
  wrongKpIds: string[];
  /** Number of submitted assignments */
  submittedCount: number;
  mastery: Record<string, number>;
  tags: string[];
  privateNotes: PrivateNote[];
  recentActivity: string;
  aiDiagnosis: string;
  nudgeCount: number;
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

export type UITheme = 'dark' | 'light' | 'cloud';
export type TeacherRoleScope = 'course_lead' | 'instructor';
export type ResourceCategory = 'ppt' | 'pdf' | 'case' | 'video';

/** File stored in Teacher's Course Database */
export interface ResourceFile {
  id: string;
  name: string;
  fileType: 'PDF' | 'PPT' | 'DOC' | 'MD' | 'MP4' | '其他';
  category: ResourceCategory;
  majorScope: string;
  sizeLabel: string;
  kpId: string;
  uploaderName: string;
  uploadedAt: string;
  summary: string;
  /** True only when teacher opts to publish it to the public Plaza */
  publishedToPlaza: boolean;
  mountedToAI: boolean;
  likes: number;
  likedByMe?: boolean;
}

/** Community Post inside Plaza (from other teachers/peers or teacher notes) */
export interface PlazaPost {
  id: string;
  authorName: string;
  authorRole: string;
  title: string;
  content: string;
  kpId?: string;
  attachmentName?: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
}

/** Direct Message Thread in Teacher's Message Center */
export interface TeacherInboxThread {
  id: string;
  studentId: string;
  studentName: string;
  major: string;
  unread: number;
  messages: {
    id: string;
    sender: 'student' | 'teacher';
    text: string;
    time: string;
  }[];
}

export interface AppState {
  currentStudentId: string;
  teacherRole: TeacherRoleScope;
  activeMajor: string;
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
  plazaPosts: PlazaPost[];
  teacherInbox: TeacherInboxThread[];
}
