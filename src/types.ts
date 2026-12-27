export type QuestionType = 'syntax' | 'ordering' | 'mcq';

export const DEFAULT_TRACKS = [
  'Networking',
  'Ubuntu Server',
  'Red Hat / RHEL',
  'Windows Server',
] as const;

export interface ImageAttachment {
  id: string;
  src: string; // Data URL (compressed) or external URL
  sourceType: 'upload' | 'url';
  caption?: string;
}

export interface SyntaxConfig {
  primaryAnswer: string;
  acceptedAliases: string[];
  requiredKeywords: string[];
  caseSensitive: boolean;
}

export interface OrderingConfig {
  steps: string[];
}

export interface McqConfig {
  options: string[];
  correctIndex: number;
}

export interface Question {
  id: string;
  title: string;
  scenario: string;
  track: string;
  tags: string[];
  type: QuestionType;
  questionImage?: ImageAttachment;
  hint?: string;
  explanation?: string;
  explanationImage?: ImageAttachment;
  syntaxConfig?: SyntaxConfig;
  orderingConfig?: OrderingConfig;
  mcqConfig?: McqConfig;
  createdAt: number;
  updatedAt: number;
}

export interface TrackStat {
  answered: number;
  correct: number;
}

export interface HistoryEntry {
  id: string;
  questionId: string;
  questionTitle: string;
  track: string;
  type: QuestionType;
  correct: boolean;
  timestamp: number;
  userAnswerSummary: string;
}

export interface UserProgress {
  streakDays: number;
  lastPracticeDate: string | null; // YYYY-MM-DD local date
  bestSessionStreak: number;
  totalAnswered: number;
  totalCorrect: number;
  trackStats: Record<string, TrackStat>;
  wrongQueueIds: string[];
  history: HistoryEntry[];
}

export interface AppBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  app: 'InfraDrill';
  tracks: string[];
  questions: Question[];
}

export interface StorageUsageInfo {
  usedBytes: number;
  estimatedLimitBytes: number;
  percentUsed: number;
}

export type NoteEntryType = 'directory' | 'file';

export interface NoteEntry {
  id: string;
  name: string;
  type: NoteEntryType;
  parentId: string | null; // null represents root directory "/"
  content?: string;
  createdAt: number;
  updatedAt: number;
}
