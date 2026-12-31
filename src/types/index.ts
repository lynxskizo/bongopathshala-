export type Language = 'bn' | 'en';
export type ThemeId = 'bw' | 'ocean' | 'orange' | 'green-red';
export type ColorMode = 'light' | 'dark';
export type UserRole = 'student' | 'teacher' | 'moderator' | 'admin' | 'super_admin';

export type NavSection =
  | 'home'
  | 'notices'
  | 'videos'
  | 'tools'
  | 'learning'
  | 'ai-tutor'
  | 'courses'
  | 'question-bank'
  | 'exams'
  | 'planner'
  | 'syllabus'
  | 'special-days'
  | 'routine'
  | 'test-papers'
  | 'notes'
  | 'flashcards'
  | 'library'
  | 'community'
  | 'achievements'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'teacher'
  | 'admin'
  | 'analytics';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  educationLevel?: string;
  classId?: string;
  groupName?: string;
  educationBoard?: string;
  targetExam?: string;
  targetYear?: string;
  dailyGoalMinutes?: number;
  bio?: string;
  institution?: string;
  preferredLanguage: Language;
  themeId?: ThemeId;
  colorMode?: ColorMode;
  onboardingComplete: boolean;
  suspended?: boolean;
  selectedSubjects?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AcademicLevel {
  id: string;
  nameBn: string;
  nameEn: string;
  classes: { id: string; nameBn: string; nameEn: string; hasGroups?: boolean }[];
}

export interface LessonItem {
  id: string;
  educationLevel: string;
  classId: string;
  groupName?: string;
  subjectId: string;
  subjectLabelBn: string;
  subjectLabelEn: string;
  chapterBn: string;
  chapterEn: string;
  titleBn: string;
  titleEn: string;
  contentBn: string;
  contentEn: string;
  summaryBn: string;
  summaryEn: string;
  durationMinutes: number;
  sourceRef: string;
  verificationStatus: 'sample' | 'pending_review' | 'verified';
  published: boolean;
  authorId: string;
  formulas?: string[];
}

export interface NoteItem {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  subject: string;
  chapter?: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  dueDate: string;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  durationMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardItem {
  id: string;
  ownerId: string;
  subject: string;
  front: string;
  back: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamAttemptItem {
  id: string;
  ownerId: string;
  examId: string;
  examTitle: string;
  subject?: string;
  totalQuestions: number;
  attemptedCount?: number;
  correctCount?: number;
  percentage?: number;
  timeTakenSeconds?: number;
  status: 'in_progress' | 'submitted';
  createdAt: string;
  updatedAt: string;
}

export interface CommunityPostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  title: string;
  body: string;
  subject: string;
  classLabel?: string;
  status: 'published' | 'hidden' | 'removed';
  createdAt: string;
  updatedAt: string;
}

export interface CommunityCommentItem {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  body: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  titleBn: string;
  titleEn: string;
  bodyBn?: string;
  bodyEn?: string;
  category: 'reminder' | 'exam' | 'teacher' | 'community' | 'system';
  read: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'post' | 'comment' | 'lesson' | 'question' | 'ai_answer';
  targetId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

export interface TeacherVerificationItem {
  id: string;
  applicantId: string;
  fullName: string;
  institution: string;
  subjects: string;
  credentialsNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface LibraryResourceItem {
  id: string;
  titleBn: string;
  titleEn: string;
  description: string;
  category: 'study_guide' | 'official_link' | 'reference' | 'teacher_note';
  subject: string;
  classLabel: string;
  sourceUrl?: string;
  verificationStatus: 'sample' | 'official_link' | 'verified';
  authorId?: string;
  createdAt: string;
}

export type TutorPluginId =
  | 'syllabus'
  | 'math_steps'
  | 'exam_focus'
  | 'visual_guide'
  | 'memory_hacks'
  | 'quick_drill'
  | 'bd_books'
  | 'formula_verify'
  | 'wikipedia_edu'
  | 'youtube_edu';

export type SkillAppId = 'notes' | 'syllabus' | 'flashcards' | 'routine' | 'exams' | 'notices';

export interface ReferenceImageItem {
  url: string;
  thumbUrl: string;
  title: string;
  sourceUrl: string;
  sourceName: string;
}

export interface AIProjectItem {
  id: string;
  ownerId: string;
  name: string;
  subject: string;
  instructions?: string;
  referenceNote?: string;
  color?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InlineQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic?: string;
}

export interface InlineQuizData {
  title: string;
  subject: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  questions: InlineQuizQuestion[];
  answers: Record<number, number>;
  submitted: boolean;
  submittedAt?: string;
}

export type StudioToolId =
  | 'audio_overview'
  | 'slide_deck'
  | 'video_overview'
  | 'mind_map'
  | 'report'
  | 'flashcards'
  | 'quiz'
  | 'infographic'
  | 'sites'
  | 'comics'
  | 'cheat_sheet'
  | 'viva_coach';

export type StudioArtifactType =
  | 'audio_overview'
  | 'slide_deck'
  | 'video_overview'
  | 'mind_map'
  | 'report'
  | 'infographic'
  | 'site'
  | 'comic'
  | 'cheat_sheet'
  | 'viva_coach';

export interface StudioAudioLine {
  speaker: 'Host A' | 'Host B';
  text: string;
  emotion?: string;
}

export interface StudioSlideItem {
  title: string;
  bullets: string[];
  visualHint: string;
  speakerNote: string;
}

export interface StudioVideoScene {
  sceneTitle: string;
  narration: string;
  visualCaption: string;
  accentColor?: string;
  durationSec?: number;
}

export interface StudioMindMapNode {
  label: string;
  summary?: string;
  children?: StudioMindMapNode[];
}

export interface StudioReportSection {
  heading: string;
  content: string;
  keyFormulaOrFact?: string;
}

export interface StudioInfographicStat {
  label: string;
  value: string;
  note: string;
}

export interface StudioComicPanel {
  panelNumber: number;
  scene: string;
  speaker: string;
  dialogue: string;
  lessonPoint: string;
  mood?: 'curious' | 'aha' | 'happy' | 'focused';
}

export interface StudioCheatSheetItem {
  title: string;
  formula: string;
  meaning: string;
  tip?: string;
}

export interface StudioVivaQuestion {
  question: string;
  difficulty: 'easy' | 'medium' | 'hard';
  hint?: string;
  idealAnswer: string;
}

export interface StudioArtifactPayload {
  type: StudioArtifactType;
  title: string;
  subtitle?: string;
  audioDialogue?: StudioAudioLine[];
  slides?: StudioSlideItem[];
  videoScenes?: StudioVideoScene[];
  mindMapRoot?: StudioMindMapNode;
  reportSections?: StudioReportSection[];
  reportConclusion?: string;
  infographicStats?: StudioInfographicStat[];
  infographicSteps?: string[];
  infographicTakeaway?: string;
  siteHtml?: string;
  comicPanels?: StudioComicPanel[];
  cheatSheetFormulas?: StudioCheatSheetItem[];
  cheatSheetTraps?: string[];
  cheatSheetMnemonics?: string[];
  vivaQuestions?: StudioVivaQuestion[];
}

export interface AISessionMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: { id: string; chapter: string; classLabel: string; sourceName: string; status: string }[];
  webSources?: { url: string; title?: string }[];
  referenceImages?: ReferenceImageItem[];
  inlineQuiz?: InlineQuizData;
  executedActions?: { type: string; summary: string }[];
  feedback?: 'up' | 'down';
}

export interface AISessionItem {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  language: Language;
  projectId?: string;
  messageCount: number;
  messages: AISessionMessage[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LessonProgressItem {
  id: string;
  ownerId: string;
  lessonId: string;
  subjectId: string;
  completed: boolean;
  studyMinutes: number;
  updatedAt: string;
}

export interface BookmarkItem {
  id: string;
  ownerId: string;
  itemType: 'lesson' | 'question' | 'resource' | 'post';
  itemId: string;
  title: string;
  createdAt: string;
}
