import { SessionLanguage } from '../types/typing';
import {
  alignWordSequences,
  normalizeSpaces,
} from './typingMetrics';

export type ExamSpaceMode = 'without' | 'with';

export interface ExamResultEntry {
  id: string;
  createdAtMs: number;
  language: SessionLanguage;
  passageId: string;
  passageTitle: string;
  targetText: string;
  typedText: string;
  elapsedSeconds: number;
  targetDurationSeconds: number;
  typedWordCount: number;
  correctWordCount: number;
  wrongWordCount: number;
  extraSpaceErrorCount?: number;
  accuracyPct: number;
  errorPct: number;
  charsWithoutSpaces: number;
  charsWithSpaces: number;
  correctCharsWithoutSpaces: number;
  correctCharsWithSpaces: number;
  wpmWithoutSpaces: number;
  wpmWithSpaces: number;
  grossWpmWithoutSpaces?: number;
  grossWpmWithSpaces?: number;
  netWpm: number;
  passed: boolean;
}

export interface TypedWordAnnotation {
  word: string;
  isCorrect: boolean;
}

export interface ExamIssueHint {
  anchorWord: string;
  kind: 'skip' | 'sub' | 'extra';
  message: string;
}

export interface ExamWordAnalysis {
  typedWordAnnotations: TypedWordAnnotation[];
  issueHints: ExamIssueHint[];
}

const EXAM_RESULTS_STORAGE_PREFIX = 'besttype_exam_results_v1_';
const MAX_STORED_EXAM_RESULTS = 60;

export function getExamResultsStorageKey(userId?: string): string {
  return `${EXAM_RESULTS_STORAGE_PREFIX}${userId || 'guest'}`;
}

export function loadExamResults(userId?: string): ExamResultEntry[] {
  try {
    const raw = localStorage.getItem(getExamResultsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExamResultEntry =>
        Boolean(item) && typeof item.id === 'string' && typeof item.createdAtMs === 'number'
    );
  } catch {
    return [];
  }
}

export function saveExamResult(
  userId: string | undefined,
  entry: ExamResultEntry
): ExamResultEntry[] {
  const existing = loadExamResults(userId);
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_STORED_EXAM_RESULTS
  );
  try {
    localStorage.setItem(getExamResultsStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteExamResult(userId: string | undefined, id: string): ExamResultEntry[] {
  const existing = loadExamResults(userId);
  const next = existing.filter((item) => item.id !== id);
  try {
    localStorage.setItem(getExamResultsStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearAllExamResults(userId: string | undefined): ExamResultEntry[] {
  try {
    localStorage.removeItem(getExamResultsStorageKey(userId));
  } catch {
    // Ignore storage quota errors
  }
  return [];
}

export function formatExamElapsed(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins} Min ${secs} Sec`;
}

export function getExamPassStatus(
  entry: Pick<ExamResultEntry, 'wpmWithoutSpaces' | 'wpmWithSpaces' | 'errorPct'>,
  spaceMode: ExamSpaceMode = 'without'
): boolean {
  const activeWpm = spaceMode === 'with' ? entry.wpmWithSpaces : entry.wpmWithoutSpaces;
  return activeWpm >= 20 && entry.errorPct <= 5;
}

export function buildExamResultEntry(params: {
  language: SessionLanguage;
  passageId: string;
  passageTitle: string;
  targetText: string;
  typedText: string;
  elapsedSeconds: number;
  targetDurationSeconds: number;
  spaceMode?: ExamSpaceMode;
}): ExamResultEntry {
  const targetNormalized = normalizeSpaces(params.targetText).normalize('NFC');
  const typedNormalized = params.typedText.normalize('NFC');
  const targetWords = targetNormalized.split(' ').filter(Boolean);
  const typedTokens = typedNormalized.trim().split(/\s+/).filter(Boolean);

  const tokensToAlign = typedTokens.slice(0, Math.min(typedTokens.length, targetWords.length + 80));
  const ops = alignWordSequences(targetWords, tokensToAlign);

  let correctWordCount = 0;
  let wrongWordCount = 0;
  let correctCharsWithoutSpaces = 0;

  for (const op of ops) {
    if (op.kind === 'match') {
      correctWordCount += 1;
      // Count character strokes consistently with typed character counting (Unicode codepoints)
      correctCharsWithoutSpaces += Array.from(op.expected).length;
    } else if (op.kind === 'sub' || op.kind === 'extra') {
      wrongWordCount += 1;
    }
  }

  // If user typed overflow words beyond aligned slice
  if (typedTokens.length > tokensToAlign.length) {
    wrongWordCount += typedTokens.length - tokensToAlign.length;
  }

  // Multiple consecutive spaces (2 or more spaces in a row) count as 1 mistake each
  const extraSpaceErrorCount = (typedNormalized.match(/ {2,}/g) || []).length;
  wrongWordCount += extraSpaceErrorCount;

  const typedWordCount = typedTokens.length;
  const errorPct =
    typedWordCount > 0
      ? Number(((wrongWordCount / typedWordCount) * 100).toFixed(2))
      : 0;
  const accuracyPct =
    typedWordCount > 0
      ? Number(Math.max(0, 100 - errorPct).toFixed(2))
      : 0;

  const charsWithSpaces = Array.from(typedNormalized.replace(/[\r\n]+/g, '')).length;
  const charsWithoutSpaces = Array.from(typedNormalized.replace(/\s+/g, '')).length;

  // Include inter-word spaces belonging to matched words when computing With-Space net score
  const matchedSpaces = Math.max(0, correctWordCount - 1);
  const correctCharsWithSpaces = correctCharsWithoutSpaces + matchedSpaces;

  const safeElapsedSeconds = Math.max(1, Math.round(params.elapsedSeconds));
  const safeElapsedMin = safeElapsedSeconds / 60;

  // 5 characters (strokes) = 1 word; then divide by elapsed time in minutes
  const wpmWithoutSpaces =
    correctCharsWithoutSpaces > 0
      ? Number(((correctCharsWithoutSpaces / 5) / safeElapsedMin).toFixed(2))
      : 0;
  const wpmWithSpaces =
    correctCharsWithSpaces > 0
      ? Number(((correctCharsWithSpaces / 5) / safeElapsedMin).toFixed(2))
      : 0;

  const grossWpmWithoutSpaces =
    charsWithoutSpaces > 0
      ? Number(((charsWithoutSpaces / 5) / safeElapsedMin).toFixed(2))
      : 0;
  const grossWpmWithSpaces =
    charsWithSpaces > 0
      ? Number(((charsWithSpaces / 5) / safeElapsedMin).toFixed(2))
      : 0;

  // Govt typing exam benchmark: minimum 20 WPM (for chosen space mode) & error rate <= 5% (error > 5% is FAIL)
  const activeSpaceMode = params.spaceMode ?? 'without';
  const netWpm = Math.round(
    activeSpaceMode === 'with' ? wpmWithSpaces : wpmWithoutSpaces
  );
  const passed = getExamPassStatus(
    { wpmWithoutSpaces, wpmWithSpaces, errorPct },
    activeSpaceMode
  );

  return {
    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAtMs: Date.now(),
    language: params.language,
    passageId: params.passageId,
    passageTitle: params.passageTitle,
    targetText: targetNormalized,
    typedText: typedNormalized.trim(),
    elapsedSeconds: safeElapsedSeconds,
    targetDurationSeconds: params.targetDurationSeconds,
    typedWordCount,
    correctWordCount,
    wrongWordCount,
    extraSpaceErrorCount,
    accuracyPct,
    errorPct,
    charsWithoutSpaces,
    charsWithSpaces,
    correctCharsWithoutSpaces,
    correctCharsWithSpaces,
    wpmWithoutSpaces,
    wpmWithSpaces,
    grossWpmWithoutSpaces,
    grossWpmWithSpaces,
    netWpm,
    passed,
  };
}

export function buildExamWordAnalysis(
  rawTargetText: string,
  rawTypedText: string
): ExamWordAnalysis {
  const targetWords = normalizeSpaces(rawTargetText).normalize('NFC').split(' ').filter(Boolean);
  const normalizedTypedRaw = rawTypedText.normalize('NFC');
  const typedTokens = normalizedTypedRaw.trim().split(/\s+/).filter(Boolean);

  if (typedTokens.length === 0) {
    return { typedWordAnnotations: [], issueHints: [] };
  }

  const ops = alignWordSequences(
    targetWords,
    typedTokens.slice(0, Math.min(typedTokens.length, targetWords.length + 80))
  );

  const typedWordAnnotations: TypedWordAnnotation[] = [];
  const issueHints: ExamIssueHint[] = [];
  let pendingSkipped: string[] = [];

  for (const op of ops) {
    if (op.kind === 'skip') {
      pendingSkipped.push(op.expected);
      continue;
    }

    if (op.kind === 'match') {
      if (pendingSkipped.length > 0) {
        issueHints.push({
          anchorWord: op.typed,
          kind: 'skip',
          message: `${op.typed} → এর আগে এই ${pendingSkipped.length > 1 ? 'শব্দগুলো' : 'শব্দটি'} স্কিপ করেছেন: ${pendingSkipped.join(' ')}`,
        });
        pendingSkipped = [];
      }
      typedWordAnnotations.push({ word: op.typed, isCorrect: true });
    } else if (op.kind === 'sub') {
      if (pendingSkipped.length > 0) {
        issueHints.push({
          anchorWord: op.typed,
          kind: 'skip',
          message: `${op.typed} → এর আগে এই ${pendingSkipped.length > 1 ? 'শব্দগুলো' : 'শব্দটি'} স্কিপ করেছেন: ${pendingSkipped.join(' ')}`,
        });
        pendingSkipped = [];
      }
      typedWordAnnotations.push({ word: op.typed, isCorrect: false });
      issueHints.push({
        anchorWord: op.typed,
        kind: 'sub',
        message: `"${op.typed}" ভুল লিখেছেন — মূল প্যাসেজে ছিল: "${op.expected}"`,
      });
    } else if (op.kind === 'extra') {
      typedWordAnnotations.push({ word: op.typed, isCorrect: false });
      issueHints.push({
        anchorWord: op.typed,
        kind: 'extra',
        message: `"${op.typed}" অতিরিক্ত বা যুক্ত হয়ে গেছে`,
      });
    }
  }

  // Flag every consecutive multi-space gap (2+ spaces) as an explicit mistake hint
  const multiSpaceRegex = / {2,}/g;
  let match: RegExpExecArray | null;
  while ((match = multiSpaceRegex.exec(normalizedTypedRaw)) !== null) {
    const before = normalizedTypedRaw.slice(0, match.index).trim();
    const prevWord = before.split(/\s+/).filter(Boolean).pop() ?? '';
    const spaceCount = match[0].length;
    issueHints.push({
      anchorWord: prevWord || 'শুরুতে',
      kind: 'extra',
      message: prevWord
        ? `"${prevWord}" এর পর একের অধিক (${spaceCount}টি) স্পেস দিয়েছেন — ১টি ভুল হিসেবে গণনা হয়েছে`
        : `লেখার শুরুতে একের অধিক (${spaceCount}টি) স্পেস দিয়েছেন — ১টি ভুল হিসেবে গণনা হয়েছে`,
    });
  }

  return { typedWordAnnotations, issueHints };
}
