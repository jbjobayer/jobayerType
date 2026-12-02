export type LanguageMode = 'en' | 'bn' | 'ar';
export type SessionLanguage = 'en' | 'bn' | 'ar';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type DurationOption = 60 | 120 | 300 | 600;
export type InputMode = 'system' | 'phonetic' | 'bijoy';
export type PracticeMode = 'test' | 'lesson' | 'custom';
export type NavTab = 'practice' | 'exam' | 'lessons' | 'leaderboard' | 'progress' | 'keyboard';

export interface PassageItem {
  id: string;
  language: SessionLanguage;
  difficulty: DifficultyLevel;
  title: string;
  category: string;
  text: string;
}

export interface LessonItem {
  id: string;
  language: SessionLanguage;
  tier: number;
  level: string;
  order: number;
  title: string;
  description: string;
  focusKeys: string[];
  targetWpm: number;
  targetAccuracy: number;
  text: string;
}

export interface MistypedWord {
  index: number;
  expected: string;
  typed: string;
}

export interface TypingEvaluation {
  totalTypedChars: number;
  correctChars: number;
  errorCount: number;
  grossWpm: number;
  netWpm: number;
  cpm: number;
  accuracy: number;
  errorRate: number;
  wordsCompleted: number;
  correctWordsCount: number;
  wrongWordsCount: number;
  mistypedWords: MistypedWord[];
  charsWithSpaces: number;
  charsWithoutSpaces: number;
  wordsBy5WithSpaces: number;
  wordsBy5WithoutSpaces: number;
  wpmWithSpaces: number;
  wpmWithoutSpaces: number;
  actualWordCount: number;
  lineCount: number;
}

export interface TypingSessionRecord {
  id: string;
  userId: string;
  language: SessionLanguage;
  mode: PracticeMode;
  lessonId: string;
  durationSeconds: number;
  wpm: number;
  grossWpm: number;
  cpm: number;
  accuracy: number;
  errorRate: number;
  totalChars: number;
  correctChars: number;
  errorCount: number;
  wordsCompleted: number;
  dateKey: string;
  createdAtMs: number;
  synced?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  dailyGoalMinutes: number;
  preferredInputMode: InputMode;
  lessonTargetWpm: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  bestWpm: number;
  bestAccuracy: number;
  bestLanguage: SessionLanguage;
  totalSessions: number;
  updatedAtMs: number;
}
