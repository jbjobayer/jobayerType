import { SessionLanguage } from '../types/typing';
import {
  buildExamResultEntry,
  ExamSpaceMode,
} from './examResultsStorage';
import { normalizeSpaces } from './typingMetrics';

export interface WordTypingResultEntry {
  id: string;
  createdAtMs: number;
  documentTitle: string;
  language: SessionLanguage;
  typedText: string;
  referenceText?: string;
  elapsedSeconds: number;
  targetDurationSeconds: number;
  typedWordCount: number;
  lineCount: number;
  paragraphCount: number;
  charsWithoutSpaces: number;
  charsWithSpaces: number;
  wpmByWords: number;
  wpmWithoutSpaces: number;
  wpmWithSpaces: number;
  cpm: number;
  extraSpaceErrorCount: number;
  hasComparison: boolean;
  correctWordCount?: number;
  wrongWordCount?: number;
  correctCharsWithoutSpaces?: number;
  correctCharsWithSpaces?: number;
  netWpmWithoutSpaces?: number;
  netWpmWithSpaces?: number;
  accuracyPct?: number;
  errorPct?: number;
}

const WORD_RESULTS_STORAGE_PREFIX = 'besttype_word_results_v1_';
const MAX_STORED_WORD_RESULTS = 60;

export function getWordResultsStorageKey(userId?: string): string {
  return `${WORD_RESULTS_STORAGE_PREFIX}${userId || 'guest'}`;
}

export function loadWordResults(userId?: string): WordTypingResultEntry[] {
  try {
    const raw = localStorage.getItem(getWordResultsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WordTypingResultEntry =>
        Boolean(item) && typeof item.id === 'string' && typeof item.createdAtMs === 'number'
    );
  } catch {
    return [];
  }
}

export function saveWordResult(
  userId: string | undefined,
  entry: WordTypingResultEntry
): WordTypingResultEntry[] {
  const existing = loadWordResults(userId);
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_STORED_WORD_RESULTS
  );
  try {
    localStorage.setItem(getWordResultsStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteWordResult(
  userId: string | undefined,
  id: string
): WordTypingResultEntry[] {
  const existing = loadWordResults(userId);
  const next = existing.filter((item) => item.id !== id);
  try {
    localStorage.setItem(getWordResultsStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearAllWordResults(userId?: string): WordTypingResultEntry[] {
  try {
    localStorage.removeItem(getWordResultsStorageKey(userId));
  } catch {
    // Ignore storage quota errors
  }
  return [];
}

export function detectWordLanguage(text: string): SessionLanguage {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  return 'en';
}

export function cleanWordEditorText(rawText: string): string {
  return rawText.replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n').normalize('NFC');
}

export function getWordActiveWpm(
  entry: Pick<
    WordTypingResultEntry,
    | 'hasComparison'
    | 'wpmWithoutSpaces'
    | 'wpmWithSpaces'
    | 'netWpmWithoutSpaces'
    | 'netWpmWithSpaces'
  >,
  spaceMode: ExamSpaceMode
): number {
  if (entry.hasComparison) {
    if (spaceMode === 'with') {
      return entry.netWpmWithSpaces ?? entry.wpmWithSpaces;
    }
    return entry.netWpmWithoutSpaces ?? entry.wpmWithoutSpaces;
  }
  return spaceMode === 'with' ? entry.wpmWithSpaces : entry.wpmWithoutSpaces;
}

export function getWordPassStatus(
  entry: Pick<
    WordTypingResultEntry,
    | 'hasComparison'
    | 'wpmWithoutSpaces'
    | 'wpmWithSpaces'
    | 'netWpmWithoutSpaces'
    | 'netWpmWithSpaces'
    | 'errorPct'
  >,
  spaceMode: ExamSpaceMode = 'without'
): boolean {
  const activeWpm = getWordActiveWpm(entry, spaceMode);
  if (entry.hasComparison && typeof entry.errorPct === 'number') {
    return activeWpm >= 20 && entry.errorPct <= 5;
  }
  return activeWpm >= 20;
}

export function buildWordResultEntry(params: {
  documentTitle: string;
  typedText: string;
  elapsedSeconds: number;
  targetDurationSeconds: number;
  referenceText?: string;
}): WordTypingResultEntry {
  const cleaned = cleanWordEditorText(params.typedText);
  const trimmed = cleaned.trim();
  const language = detectWordLanguage(trimmed);
  const typedTokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const typedWordCount = typedTokens.length;

  const rawLines = cleaned.split('\n');
  const lineCount = trimmed ? Math.max(1, rawLines.filter((l) => l.trim().length > 0).length) : 0;
  const paragraphCount = trimmed
    ? Math.max(1, cleaned.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length)
    : 0;

  const charsWithSpaces = Array.from(cleaned.replace(/\n+/g, '')).length;
  const charsWithoutSpaces = Array.from(cleaned.replace(/\s+/g, '')).length;
  const extraSpaceErrorCount = (cleaned.match(/ {2,}/g) || []).length;

  const safeElapsedSeconds = Math.max(1, Math.round(params.elapsedSeconds));
  const safeMinutes = safeElapsedSeconds / 60;

  const wpmByWords = Number((typedWordCount / safeMinutes).toFixed(2));
  const wpmWithoutSpaces =
    charsWithoutSpaces > 0
      ? Number(((charsWithoutSpaces / 5) / safeMinutes).toFixed(2))
      : 0;
  const wpmWithSpaces =
    charsWithSpaces > 0
      ? Number(((charsWithSpaces / 5) / safeMinutes).toFixed(2))
      : 0;
  const cpm = Math.round(charsWithSpaces / safeMinutes);

  const base: WordTypingResultEntry = {
    id: `word-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAtMs: Date.now(),
    documentTitle: params.documentTitle.trim() || 'Document1',
    language,
    typedText: trimmed,
    elapsedSeconds: safeElapsedSeconds,
    targetDurationSeconds: params.targetDurationSeconds,
    typedWordCount,
    lineCount,
    paragraphCount,
    charsWithoutSpaces,
    charsWithSpaces,
    wpmByWords,
    wpmWithoutSpaces,
    wpmWithSpaces,
    cpm,
    extraSpaceErrorCount,
    hasComparison: false,
  };

  if (params.referenceText && normalizeSpaces(params.referenceText).length > 0) {
    return applyReferenceComparisonToWordResult(base, params.referenceText);
  }

  return base;
}

export function applyReferenceComparisonToWordResult(
  entry: WordTypingResultEntry,
  rawReferenceText: string
): WordTypingResultEntry {
  const refNormalized = normalizeSpaces(rawReferenceText);
  if (!refNormalized) {
    return {
      ...entry,
      referenceText: undefined,
      hasComparison: false,
      correctWordCount: undefined,
      wrongWordCount: undefined,
      correctCharsWithoutSpaces: undefined,
      correctCharsWithSpaces: undefined,
      netWpmWithoutSpaces: undefined,
      netWpmWithSpaces: undefined,
      accuracyPct: undefined,
      errorPct: undefined,
    };
  }

  const compared = buildExamResultEntry({
    language: entry.language,
    passageId: entry.id,
    passageTitle: entry.documentTitle,
    targetText: refNormalized,
    typedText: entry.typedText,
    elapsedSeconds: entry.elapsedSeconds,
    targetDurationSeconds: entry.targetDurationSeconds,
    spaceMode: 'without',
  });

  return {
    ...entry,
    referenceText: refNormalized,
    hasComparison: true,
    correctWordCount: compared.correctWordCount,
    wrongWordCount: compared.wrongWordCount,
    correctCharsWithoutSpaces: compared.correctCharsWithoutSpaces,
    correctCharsWithSpaces: compared.correctCharsWithSpaces,
    netWpmWithoutSpaces: compared.wpmWithoutSpaces,
    netWpmWithSpaces: compared.wpmWithSpaces,
    accuracyPct: compared.accuracyPct,
    errorPct: compared.errorPct,
  };
}
