import { SessionLanguage } from '../types/typing';
import {
  alignWordSequences,
  normalizeSpaces,
} from './typingMetrics';

export type ExamSpaceMode = 'without' | 'with';

export type BccErrorCategory =
  | 'word_split'
  | 'missing_space_punct'
  | 'double_space'
  | 'space_before_punct'
  | 'hyphen_split'
  | 'skip'
  | 'duplicate_extra'
  | 'para_split'
  | 'para_merge'
  | 'sub';

export type BccErrorBreakdown = Partial<Record<BccErrorCategory, number>>;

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
  skipWordCount?: number;
  paragraphErrorCount?: number;
  wrongCharsWithSpace?: number;
  allowedErrorChars?: number;
  wordErrorPct?: number;
  bccErrorBreakdown?: BccErrorBreakdown;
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
  reason?: BccErrorCategory;
}

export interface ExamIssueHint {
  anchorWord: string;
  kind: BccErrorCategory;
  message: string;
}

export interface ExamInlineSegment {
  kind: 'word' | 'space' | 'multispace' | 'newline';
  text: string;
  isError?: boolean;
  errorKind?: BccErrorCategory;
  spaceCount?: number;
}

export interface ExamWordAnalysis {
  typedWordAnnotations: TypedWordAnnotation[];
  issueHints: ExamIssueHint[];
  breakdown: BccErrorBreakdown;
  inlineSegments: ExamInlineSegment[];
}

const EXAM_RESULTS_STORAGE_PREFIX = 'besttype_exam_results_v1_';
const MAX_STORED_EXAM_RESULTS = 60;

const PUNCT_ONLY_RE = /^[,.;:!?।॥)\]\}]+$/;
const PUNCT_END_RE = /[,.;:!?।॥)\]}]$/;
const HYPHEN_RE = /[-–—]/;

export function getBccCategoryLabel(cat: BccErrorCategory): string {
  switch (cat) {
    case 'word_split':
      return 'শব্দ ভাঙা';
    case 'missing_space_punct':
      return 'কমায় স্পেস বাদ';
    case 'double_space':
      return 'ডাবল স্পেস';
    case 'space_before_punct':
      return 'চিহ্নের আগে স্পেস';
    case 'hyphen_split':
      return 'হাইফেন ভাঙা';
    case 'skip':
      return 'শব্দ Skip';
    case 'duplicate_extra':
      return 'অতিরিক্ত/দ্বিগুণ শব্দ';
    case 'para_split':
      return 'এক প্যারা ভাঙা';
    case 'para_merge':
      return 'প্যারা মেলানো';
    case 'sub':
    default:
      return 'বানান/শব্দ ভুল';
  }
}

/**
 * Normalizes horizontal spaces while keeping genuine paragraph breaks (\n\n).
 */
export function normalizeExamParagraphs(text: string): string {
  const unified = text.replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n').normalize('NFC');
  const paragraphs = unified
    .split(/\n+/)
    .map((p) => p.replace(/[ \t]+/g, ' ').trim())
    .filter((p) => p.length > 0);
  return paragraphs.join('\n\n');
}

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

export function clearAllExamResults(userId?: string): ExamResultEntry[] {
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
  return activeWpm >= 20 && entry.errorPct < 5;
}

interface InternalBccEvaluation {
  typedWordCount: number;
  correctWordCount: number;
  wrongWordCount: number;
  skipWordCount: number;
  extraSpaceErrorCount: number;
  paragraphErrorCount: number;
  wrongCharsWithSpace: number;
  correctCharsWithoutSpaces: number;
  typedWordAnnotations: TypedWordAnnotation[];
  issueHints: ExamIssueHint[];
  breakdown: BccErrorBreakdown;
  inlineSegments: ExamInlineSegment[];
}

function addBreakdown(map: BccErrorBreakdown, cat: BccErrorCategory, by = 1) {
  map[cat] = (map[cat] ?? 0) + by;
}

function buildParagraphWordIndices(rawParagraphText: string): {
  paragraphs: string[];
  words: string[];
  /** Word indices where a new paragraph starts (excluding 0). */
  paraStartWordIndices: number[];
} {
  const paragraphs = rawParagraphText
    .split(/\n+/)
    .map((p) => p.replace(/[ \t]+/g, ' ').trim())
    .filter((p) => p.length > 0);
  const words: string[] = [];
  const paraStartWordIndices: number[] = [];

  for (let p = 0; p < paragraphs.length; p++) {
    const tokens = paragraphs[p].split(/\s+/).filter(Boolean);
    if (p > 0 && tokens.length > 0) {
      paraStartWordIndices.push(words.length);
    }
    words.push(...tokens);
  }

  return { paragraphs, words, paraStartWordIndices };
}

function evaluateBccRules(rawTargetText: string, rawTypedText: string): InternalBccEvaluation {
  const targetParaNormalized = normalizeExamParagraphs(rawTargetText);
  const typedRaw = rawTypedText.replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n').normalize('NFC');
  const typedTrimmed = typedRaw.trim();

  const targetStruct = buildParagraphWordIndices(targetParaNormalized);
  const typedStruct = buildParagraphWordIndices(typedTrimmed);

  const targetWords = targetStruct.words;
  const typedTokens = typedStruct.words;

  const breakdown: BccErrorBreakdown = {};
  const issueHints: ExamIssueHint[] = [];
  const typedWordAnnotations: TypedWordAnnotation[] = [];

  if (typedTokens.length === 0) {
    return {
      typedWordCount: 0,
      correctWordCount: 0,
      wrongWordCount: 0,
      skipWordCount: 0,
      extraSpaceErrorCount: 0,
      paragraphErrorCount: 0,
      wrongCharsWithSpace: 0,
      correctCharsWithoutSpaces: 0,
      typedWordAnnotations: [],
      issueHints: [],
      breakdown: {},
      inlineSegments: [],
    };
  }

  const tokensToAlign = typedTokens.slice(
    0,
    Math.min(typedTokens.length, targetWords.length + 80)
  );
  const ops = alignWordSequences(targetWords, tokensToAlign);

  // Track which typed token indices belong to an error (and which target word index they align to)
  const tokenErrorMap = new Map<number, BccErrorCategory>();
  const typedTokenTargetIdx: number[] = new Array(typedTokens.length).fill(-1);

  let correctWordCount = 0;
  let wrongWordCount = 0;
  let skipWordCount = 0;
  let wrongCharsWithSpace = 0;
  let correctCharsWithoutSpaces = 0;

  let typedCursor = 0;
  let pendingSkipped: string[] = [];
  let maxTargetReached = 0;

  const flushSkipped = (anchorWord: string) => {
    if (pendingSkipped.length === 0) return;
    const count = pendingSkipped.length;
    skipWordCount += count;
    wrongWordCount += count;
    // Each skipped word deducts all its characters + 1 space
    for (const sk of pendingSkipped) {
      wrongCharsWithSpace += Array.from(sk).length + 1;
    }
    addBreakdown(breakdown, 'skip', count);
    issueHints.push({
      anchorWord,
      kind: 'skip',
      message: `${anchorWord} → এর আগে ${
        count > 1 ? `এই ${count}টি শব্দ` : 'এই শব্দটি'
      } Skip বা বাদ পড়েছে: "${pendingSkipped.join(' ')}"`,
    });
    pendingSkipped = [];
  };

  let idx = 0;
  while (idx < ops.length) {
    const op = ops[idx];

    if (op.targetIndex >= 0 && op.targetIndex > maxTargetReached) {
      maxTargetReached = op.targetIndex;
    }

    // Rule #2: Missing space after comma/punctuation ("27, December" -> "27,December")
    if (
      op.kind === 'sub' &&
      idx + 1 < ops.length &&
      ops[idx + 1].kind === 'skip' &&
      PUNCT_END_RE.test(op.expected) &&
      op.typed === op.expected + ops[idx + 1].expected
    ) {
      flushSkipped(op.typed);
      const nextSkip = ops[idx + 1];
      if (nextSkip.targetIndex > maxTargetReached) maxTargetReached = nextSkip.targetIndex;

      wrongWordCount += 1;
      wrongCharsWithSpace +=
        Math.max(
          Array.from(op.typed).length,
          Array.from(op.expected + ops[idx + 1].expected).length
        ) + (typedCursor + 1 < typedTokens.length ? 1 : 0);
      addBreakdown(breakdown, 'missing_space_punct', 1);
      typedWordAnnotations.push({ word: op.typed, isCorrect: false, reason: 'missing_space_punct' });
      tokenErrorMap.set(typedCursor, 'missing_space_punct');
      typedTokenTargetIdx[typedCursor] = op.targetIndex;
      typedCursor += 1;

      issueHints.push({
        anchorWord: op.typed,
        kind: 'missing_space_punct',
        message: `"${op.expected}" এর পরে স্পেস না দিয়ে "${nextSkip.expected}" লিখেছেন: "${op.typed}"`,
      });
      idx += 2;
      continue;
    }

    if (
      op.kind === 'skip' &&
      idx + 1 < ops.length &&
      ops[idx + 1].kind === 'sub' &&
      PUNCT_END_RE.test(op.expected) &&
      ops[idx + 1].typed === op.expected + ops[idx + 1].expected
    ) {
      const nextSub = ops[idx + 1];
      flushSkipped(nextSub.typed);
      if (nextSub.targetIndex > maxTargetReached) maxTargetReached = nextSub.targetIndex;

      wrongWordCount += 1;
      wrongCharsWithSpace +=
        Math.max(
          Array.from(nextSub.typed).length,
          Array.from(op.expected + nextSub.expected).length
        ) + (typedCursor + 1 < typedTokens.length ? 1 : 0);
      addBreakdown(breakdown, 'missing_space_punct', 1);
      typedWordAnnotations.push({
        word: nextSub.typed,
        isCorrect: false,
        reason: 'missing_space_punct',
      });
      tokenErrorMap.set(typedCursor, 'missing_space_punct');
      typedTokenTargetIdx[typedCursor] = nextSub.targetIndex;
      typedCursor += 1;

      issueHints.push({
        anchorWord: nextSub.typed,
        kind: 'missing_space_punct',
        message: `"${op.expected}" এর পরে স্পেস না দিয়ে "${nextSub.expected}" লিখেছেন: "${nextSub.typed}"`,
      });
      idx += 2;
      continue;
    }

    // Compound Rule #1 (word_split), #4 (space_before_punct), #5 (hyphen_split)
    // Case A: 'extra' (1..3 tokens) followed by 'sub' whose combined text equals sub.expected
    if (op.kind === 'extra') {
      let scanEnd = idx;
      const parts: string[] = [];
      let combined = '';
      while (scanEnd < ops.length && ops[scanEnd].kind === 'extra' && parts.length < 3) {
        parts.push(ops[scanEnd].typed);
        combined += ops[scanEnd].typed;
        scanEnd += 1;
      }
      if (scanEnd < ops.length && ops[scanEnd].kind === 'sub') {
        const subOp = ops[scanEnd];
        const prefixMatches =
          parts.length >= 2 && combined.toLowerCase() === subOp.expected.toLowerCase();
        const fullCombined = combined + subOp.typed;
        const fullParts = [...parts, subOp.typed];
        const fullMatches =
          fullParts.length >= 2 &&
          fullCombined.toLowerCase() === subOp.expected.toLowerCase();

        if (prefixMatches || fullMatches) {
          const splitParts = prefixMatches ? parts : fullParts;
          flushSkipped(splitParts.join(' '));
          if (subOp.targetIndex > maxTargetReached) maxTargetReached = subOp.targetIndex;

          const lastPart = splitParts[splitParts.length - 1];
          const isSpaceBeforePunct =
            splitParts.length === 2 &&
            PUNCT_ONLY_RE.test(lastPart) &&
            subOp.expected === splitParts[0] + lastPart;
          const isHyphenSplit = !isSpaceBeforePunct && HYPHEN_RE.test(subOp.expected);

          const category: BccErrorCategory = isSpaceBeforePunct
            ? 'space_before_punct'
            : isHyphenSplit
              ? 'hyphen_split'
              : 'word_split';

          const joinedTyped = splitParts.join(' ');
          wrongWordCount += 1;
          wrongCharsWithSpace +=
            Array.from(joinedTyped).length +
            (typedCursor + splitParts.length < typedTokens.length ? 1 : 0);
          addBreakdown(breakdown, category, 1);

          for (let k = 0; k < splitParts.length; k++) {
            typedWordAnnotations.push({ word: splitParts[k], isCorrect: false, reason: category });
            tokenErrorMap.set(typedCursor, category);
            typedTokenTargetIdx[typedCursor] = subOp.targetIndex;
            typedCursor += 1;
          }

          if (category === 'space_before_punct') {
            issueHints.push({
              anchorWord: joinedTyped,
              kind: 'space_before_punct',
              message: `শব্দের সাথে "${lastPart}" না দিয়ে স্পেস দিয়ে লিখেছেন: "${subOp.expected}" → "${joinedTyped}"`,
            });
          } else if (category === 'hyphen_split') {
            issueHints.push({
              anchorWord: joinedTyped,
              kind: 'hyphen_split',
              message: `হাইফেন যুক্ত শব্দ ভেঙে লিখেছেন: "${subOp.expected}" → "${joinedTyped}"`,
            });
          } else {
            issueHints.push({
              anchorWord: joinedTyped,
              kind: 'word_split',
              message: `একটি শব্দকে ভেঙে ${splitParts.length}টি শব্দে রূপান্তর করেছেন: "${subOp.expected}" → "${joinedTyped}"`,
            });
          }

          if (prefixMatches) {
            const nextTok = typedCursor + 1 < typedTokens.length ? typedTokens[typedCursor + 1] : '';
            const isDup = nextTok === subOp.typed || typedTokens[typedCursor - 1] === subOp.typed;
            wrongWordCount += 1;
            wrongCharsWithSpace +=
              Array.from(subOp.typed).length + (typedCursor + 1 < typedTokens.length ? 1 : 0);
            addBreakdown(breakdown, 'duplicate_extra', 1);
            typedWordAnnotations.push({
              word: subOp.typed,
              isCorrect: false,
              reason: 'duplicate_extra',
            });
            tokenErrorMap.set(typedCursor, 'duplicate_extra');
            typedTokenTargetIdx[typedCursor] = subOp.targetIndex;
            typedCursor += 1;
            issueHints.push({
              anchorWord: subOp.typed,
              kind: 'duplicate_extra',
              message: isDup
                ? `"${subOp.typed}" শব্দটি দুইবার ব্যবহার করেছেন (অতিরিক্ত শব্দ)`
                : `"${subOp.typed}" অতিরিক্ত শব্দ হিসেবে লিখেছেন`,
            });
          }

          idx = scanEnd + 1;
          continue;
        }
      }
    }

    // Case B: 'sub' followed by consecutive 'extra' tokens whose combined text equals op.expected
    if (op.kind === 'sub' && idx + 1 < ops.length && ops[idx + 1].kind === 'extra') {
      let extraEnd = idx + 1;
      let combined = op.typed;
      const parts: string[] = [op.typed];
      while (extraEnd < ops.length && ops[extraEnd].kind === 'extra' && parts.length < 4) {
        combined += ops[extraEnd].typed;
        parts.push(ops[extraEnd].typed);
        extraEnd += 1;
        if (combined.toLowerCase() === op.expected.toLowerCase()) break;
        if (combined.length > op.expected.length + 2) break;
      }

      if (combined.toLowerCase() === op.expected.toLowerCase() && parts.length >= 2) {
        flushSkipped(parts.join(' '));
        const lastPart = parts[parts.length - 1];
        const isSpaceBeforePunct =
          parts.length === 2 && PUNCT_ONLY_RE.test(lastPart) && op.expected === parts[0] + lastPart;
        const isHyphenSplit = !isSpaceBeforePunct && HYPHEN_RE.test(op.expected);

        const category: BccErrorCategory = isSpaceBeforePunct
          ? 'space_before_punct'
          : isHyphenSplit
            ? 'hyphen_split'
            : 'word_split';

        const joinedTyped = parts.join(' ');
        wrongWordCount += 1;
        wrongCharsWithSpace +=
          Array.from(joinedTyped).length +
          (typedCursor + parts.length < typedTokens.length ? 1 : 0);
        addBreakdown(breakdown, category, 1);

        for (let k = 0; k < parts.length; k++) {
          typedWordAnnotations.push({ word: parts[k], isCorrect: false, reason: category });
          tokenErrorMap.set(typedCursor, category);
          typedTokenTargetIdx[typedCursor] = op.targetIndex;
          typedCursor += 1;
        }

        if (category === 'space_before_punct') {
          issueHints.push({
            anchorWord: joinedTyped,
            kind: 'space_before_punct',
            message: `শব্দের সাথে "${lastPart}" না দিয়ে স্পেস দিয়ে লিখেছেন: "${op.expected}" → "${joinedTyped}"`,
          });
        } else if (category === 'hyphen_split') {
          issueHints.push({
            anchorWord: joinedTyped,
            kind: 'hyphen_split',
            message: `হাইফেন যুক্ত শব্দ ভেঙে লিখেছেন: "${op.expected}" → "${joinedTyped}"`,
          });
        } else {
          issueHints.push({
            anchorWord: joinedTyped,
            kind: 'word_split',
            message: `একটি শব্দকে ভেঙে ${parts.length}টি শব্দে রূপান্তর করেছেন: "${op.expected}" → "${joinedTyped}"`,
          });
        }

        idx = extraEnd;
        continue;
      }
    }

    if (op.kind === 'skip') {
      pendingSkipped.push(op.expected);
      idx += 1;
      continue;
    }

    if (op.kind === 'match') {
      flushSkipped(op.typed);
      correctWordCount += 1;
      correctCharsWithoutSpaces += Array.from(op.expected).length;
      typedWordAnnotations.push({ word: op.typed, isCorrect: true });
      typedTokenTargetIdx[typedCursor] = op.targetIndex;
      typedCursor += 1;
      idx += 1;
      continue;
    }

    if (op.kind === 'sub') {
      flushSkipped(op.typed);
      wrongWordCount += 1;
      // 1 wrong character in a word deducts ALL characters of that entire word (with space)
      wrongCharsWithSpace +=
        Math.max(Array.from(op.expected).length, Array.from(op.typed).length) +
        (typedCursor + 1 < typedTokens.length ? 1 : 0);
      addBreakdown(breakdown, 'sub', 1);
      typedWordAnnotations.push({ word: op.typed, isCorrect: false, reason: 'sub' });
      tokenErrorMap.set(typedCursor, 'sub');
      typedTokenTargetIdx[typedCursor] = op.targetIndex;
      typedCursor += 1;
      issueHints.push({
        anchorWord: op.typed,
        kind: 'sub',
        message: `"${op.typed}" ভুল লিখেছেন — মূল প্যাসেজে ছিল: "${op.expected}" (স্পেসসহ পুরো শব্দের ${
          Math.max(Array.from(op.expected).length, Array.from(op.typed).length) +
          (typedCursor < typedTokens.length ? 1 : 0)
        }টি অক্ষর কাটা)`,
      });
      idx += 1;
      continue;
    }

    // op.kind === 'extra' (Rule #7: duplicate / extra word)
    const prevTyped = typedCursor > 0 ? typedTokens[typedCursor - 1] : '';
    const nextTyped = typedCursor + 1 < typedTokens.length ? typedTokens[typedCursor + 1] : '';
    const isDuplicate =
      (prevTyped.length > 0 && prevTyped === op.typed) ||
      (nextTyped.length > 0 && nextTyped === op.typed);
    flushSkipped(op.typed);
    wrongWordCount += 1;
    wrongCharsWithSpace +=
      Array.from(op.typed).length + (typedCursor + 1 < typedTokens.length ? 1 : 0);
    addBreakdown(breakdown, 'duplicate_extra', 1);
    typedWordAnnotations.push({ word: op.typed, isCorrect: false, reason: 'duplicate_extra' });
    tokenErrorMap.set(typedCursor, 'duplicate_extra');
    typedTokenTargetIdx[typedCursor] = op.targetIndex;
    typedCursor += 1;
    issueHints.push({
      anchorWord: op.typed,
      kind: 'duplicate_extra',
      message: isDuplicate
        ? `"${op.typed}" শব্দটি দুইবার ব্যবহার করেছেন (অতিরিক্ত শব্দ)`
        : `"${op.typed}" অতিরিক্ত শব্দ হিসেবে লিখেছেন`,
    });
    idx += 1;
  }

  // Handle overflow typed words beyond alignment window
  if (typedTokens.length > tokensToAlign.length) {
    for (let i = tokensToAlign.length; i < typedTokens.length; i++) {
      wrongWordCount += 1;
      wrongCharsWithSpace +=
        Array.from(typedTokens[i]).length + (i + 1 < typedTokens.length ? 1 : 0);
      addBreakdown(breakdown, 'duplicate_extra', 1);
      typedWordAnnotations.push({
        word: typedTokens[i],
        isCorrect: false,
        reason: 'duplicate_extra',
      });
      tokenErrorMap.set(i, 'duplicate_extra');
      issueHints.push({
        anchorWord: typedTokens[i],
        kind: 'duplicate_extra',
        message: `"${typedTokens[i]}" অতিরিক্ত শব্দ হিসেবে লিখেছেন`,
      });
    }
  }

  // Rule #3: Double/multiple consecutive spaces (inside typed content)
  let extraSpaceErrorCount = 0;
  const multiSpaceRegex = / {2,}/g;
  let msMatch: RegExpExecArray | null;
  while ((msMatch = multiSpaceRegex.exec(typedTrimmed)) !== null) {
    extraSpaceErrorCount += 1;
    wrongWordCount += 1;
    // Count every extra space character beyond 1
    wrongCharsWithSpace += Math.max(1, msMatch[0].length - 1);
    addBreakdown(breakdown, 'double_space', 1);
    const before = typedTrimmed.slice(0, msMatch.index).trim();
    const after = typedTrimmed.slice(msMatch.index + msMatch[0].length).trim();
    const prevWord = before.split(/\s+/).filter(Boolean).pop() ?? '';
    const nextWord = after.split(/\s+/).filter(Boolean)[0] ?? '';
    const spaceCount = msMatch[0].length;
    issueHints.push({
      anchorWord: nextWord || prevWord || 'স্পেস',
      kind: 'double_space',
      message: nextWord
        ? `"${nextWord}" লেখার সামনে ${spaceCount === 2 ? 'ডাবল' : `${spaceCount}টি`} স্পেস দিয়েছেন — ১টি ভুল হিসেবে গণনা হয়েছে`
        : `"${prevWord}" এর পর ${spaceCount === 2 ? 'ডাবল' : `${spaceCount}টি`} স্পেস দিয়েছেন — ১টি ভুল হিসেবে গণনা হয়েছে`,
    });
  }

  // Rules #8 & #9: Paragraph split / merge checks
  let paragraphErrorCount = 0;
  const splitParaStartIndices = new Set<number>();
  const mergedParaStartIndices = new Set<number>();

  // Identify expected paragraph breaks that lie inside what the user actually reached
  const expectedBreaksInRange = targetStruct.paraStartWordIndices.filter(
    (startIdx) => startIdx <= maxTargetReached
  );

  // Build quick lookup: typed token index -> paragraph index in typedStruct
  const typedTokenParaIndex: number[] = [];
  for (let p = 0; p < typedStruct.paragraphs.length; p++) {
    const count = typedStruct.paragraphs[p].split(/\s+/).filter(Boolean).length;
    for (let c = 0; c < count; c++) {
      typedTokenParaIndex.push(p);
    }
  }

  // Rule #9: Expected paragraph break missing (merged into one paragraph)
  for (const expBreakWordIdx of expectedBreaksInRange) {
    const afterTokIdx = typedTokenTargetIdx.findIndex((ti) => ti >= expBreakWordIdx);
    if (afterTokIdx > 0) {
      const prevPara = typedTokenParaIndex[afterTokIdx - 1];
      const currPara = typedTokenParaIndex[afterTokIdx];
      if (prevPara === currPara) {
        paragraphErrorCount += 1;
        wrongWordCount += 1;
        wrongCharsWithSpace += 1;
        addBreakdown(breakdown, 'para_merge', 1);
        mergedParaStartIndices.add(afterTokIdx);
        const boundaryWord = typedTokens[afterTokIdx] ?? targetWords[expBreakWordIdx] ?? '';
        issueHints.push({
          anchorWord: boundaryWord,
          kind: 'para_merge',
          message: `দুটি প্যারায় লেখা অনুচ্ছেদকে এক প্যারায় মিলিয়ে লিখেছেন ("${boundaryWord}" থেকে নতুন প্যারা হওয়ার কথা ছিল)`,
        });
      }
    }
  }

  // Rule #8: Extra paragraph break where target had none (single paragraph split into multiple)
  const expectedBreakSet = new Set(expectedBreaksInRange);
  for (let t = 1; t < typedTokenParaIndex.length; t++) {
    if (typedTokenParaIndex[t] !== typedTokenParaIndex[t - 1]) {
      const mappedTarget = typedTokenTargetIdx[t];
      const prevMappedTarget = typedTokenTargetIdx[t - 1];
      const matchesExpectedBreak =
        expectedBreakSet.has(mappedTarget) ||
        (mappedTarget > prevMappedTarget &&
          expectedBreaksInRange.some((b) => b > prevMappedTarget && b <= mappedTarget));
      if (!matchesExpectedBreak) {
        paragraphErrorCount += 1;
        wrongWordCount += 1;
        wrongCharsWithSpace += 1;
        addBreakdown(breakdown, 'para_split', 1);
        splitParaStartIndices.add(t);
        const firstWord = typedTokens[t] ?? '';
        issueHints.push({
          anchorWord: firstWord,
          kind: 'para_split',
          message: `এক প্যারার অনুচ্ছেদকে নতুন প্যারায় ভেঙে লিখেছেন ("${firstWord}" থেকে অপ্রয়োজনীয় প্যারা ব্রেক)`,
        });
      }
    }
  }

  // Build exact inline segments preserving newlines & double-space markers
  const inlineSegments: ExamInlineSegment[] = [];
  const rawParts = typedTrimmed.split(/([ \t]+|\n+)/);
  let wordCounter = 0;
  let inErrorParagraphMode: 'para_split' | 'para_merge' | null = null;

  for (const part of rawParts) {
    if (!part) continue;
    if (/^\n+$/.test(part)) {
      if (inErrorParagraphMode === 'para_merge') {
        inErrorParagraphMode = null;
      }
      inlineSegments.push({ kind: 'newline', text: part });
      continue;
    }
    if (/^[ \t]+$/.test(part)) {
      if (/ {2,}/.test(part)) {
        inlineSegments.push({
          kind: 'multispace',
          text: part,
          spaceCount: part.length,
          isError: true,
          errorKind: 'double_space',
        });
      } else {
        inlineSegments.push({ kind: 'space', text: part });
      }
      continue;
    }

    if (splitParaStartIndices.has(wordCounter)) {
      inErrorParagraphMode = 'para_split';
    } else if (mergedParaStartIndices.has(wordCounter)) {
      inErrorParagraphMode = 'para_merge';
    }

    const tokenErr = tokenErrorMap.get(wordCounter);
    const effectiveErr = tokenErr ?? inErrorParagraphMode ?? undefined;
    if (effectiveErr && !tokenErr && inErrorParagraphMode) {
      // Visually mark paragraph-split/merge segment in red without mutating per-word token error
      if (typedWordAnnotations[wordCounter]) {
        typedWordAnnotations[wordCounter] = {
          ...typedWordAnnotations[wordCounter],
          isCorrect: false,
          reason: inErrorParagraphMode,
        };
      }
    }

    inlineSegments.push({
      kind: 'word',
      text: part,
      isError: Boolean(effectiveErr),
      errorKind: effectiveErr,
    });
    wordCounter += 1;
  }

  return {
    typedWordCount: typedTokens.length,
    correctWordCount,
    wrongWordCount,
    skipWordCount,
    extraSpaceErrorCount,
    paragraphErrorCount,
    wrongCharsWithSpace,
    correctCharsWithoutSpaces,
    typedWordAnnotations,
    issueHints,
    breakdown,
    inlineSegments,
  };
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
  const targetParaNormalized = normalizeExamParagraphs(params.targetText);
  const typedNormalized = params.typedText.replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n').normalize('NFC');

  const evaluated = evaluateBccRules(targetParaNormalized, typedNormalized);

  const typedWordCount = evaluated.typedWordCount;
  const charsWithSpaces = Array.from(typedNormalized.replace(/[\r\n]+/g, '')).length;
  const charsWithoutSpaces = Array.from(typedNormalized.replace(/\s+/g, '')).length;

  // Strict Character-with-Space 5% rule:
  // Total error characters (every wrong/skipped/extra/split word counts its FULL length + space)
  // divided by total typed characters (with space).
  const wrongCharsWithSpace = evaluated.wrongCharsWithSpace;
  const allowedErrorChars = Number((charsWithSpaces * 0.05).toFixed(2));
  const errorPct =
    charsWithSpaces > 0
      ? Number(Math.min(100, (wrongCharsWithSpace / charsWithSpaces) * 100).toFixed(2))
      : 0;
  const accuracyPct =
    charsWithSpaces > 0
      ? Number(Math.max(0, 100 - errorPct).toFixed(2))
      : 0;
  const wordErrorPct =
    typedWordCount > 0
      ? Number(Math.min(100, (evaluated.wrongWordCount / typedWordCount) * 100).toFixed(2))
      : 0;

  // Include inter-word spaces belonging to matched words when computing With-Space net score
  const matchedSpaces = Math.max(0, evaluated.correctWordCount - 1);
  const correctCharsWithSpaces = evaluated.correctCharsWithoutSpaces + matchedSpaces;

  const safeElapsedSeconds = Math.max(1, Math.round(params.elapsedSeconds));
  const safeElapsedMin = safeElapsedSeconds / 60;

  // 5 characters (strokes) = 1 word; then divide by elapsed time in minutes
  const wpmWithoutSpaces =
    evaluated.correctCharsWithoutSpaces > 0
      ? Number(((evaluated.correctCharsWithoutSpaces / 5) / safeElapsedMin).toFixed(2))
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

  // Govt typing exam benchmark: minimum 20 WPM (for chosen space mode) & Character-with-Space error rate < 5% (error >= 5% is FAIL)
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
    targetText: targetParaNormalized,
    typedText: typedNormalized.trim(),
    elapsedSeconds: safeElapsedSeconds,
    targetDurationSeconds: params.targetDurationSeconds,
    typedWordCount,
    correctWordCount: evaluated.correctWordCount,
    wrongWordCount: evaluated.wrongWordCount,
    extraSpaceErrorCount: evaluated.extraSpaceErrorCount,
    skipWordCount: evaluated.skipWordCount,
    paragraphErrorCount: evaluated.paragraphErrorCount,
    wrongCharsWithSpace,
    allowedErrorChars,
    wordErrorPct,
    bccErrorBreakdown: evaluated.breakdown,
    accuracyPct,
    errorPct,
    charsWithoutSpaces,
    charsWithSpaces,
    correctCharsWithoutSpaces: evaluated.correctCharsWithoutSpaces,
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
  const evaluated = evaluateBccRules(rawTargetText, rawTypedText);
  return {
    typedWordAnnotations: evaluated.typedWordAnnotations,
    issueHints: evaluated.issueHints,
    breakdown: evaluated.breakdown,
    inlineSegments: evaluated.inlineSegments,
  };
}

export interface ExamCharErrorSummary {
  wrongChars: number;
  totalChars: number;
  errorPct: number;
}

function codepointEditDistance(aStr: string, bStr: string): number {
  const a = Array.from(aStr);
  const b = Array.from(bStr);
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

export function getExamCharErrorSummary(
  rawTargetText: string,
  rawTypedText: string
): ExamCharErrorSummary {
  const targetWords = normalizeSpaces(rawTargetText).normalize('NFC').split(' ').filter(Boolean);
  const typedTrimmed = rawTypedText.replace(/\u00A0/g, ' ').normalize('NFC').trim();
  const typedTokens = typedTrimmed.split(/\s+/).filter(Boolean);

  if (typedTokens.length === 0) {
    return { wrongChars: 0, totalChars: 0, errorPct: 0 };
  }

  const tokensToAlign = typedTokens.slice(0, Math.min(typedTokens.length, targetWords.length + 80));
  const ops = alignWordSequences(targetWords, tokensToAlign);

  let wrongChars = 0;
  let totalChars = 0;

  for (const op of ops) {
    if (op.kind === 'match') {
      totalChars += Array.from(op.typed).length;
    } else if (op.kind === 'sub') {
      totalChars += Math.max(Array.from(op.expected).length, Array.from(op.typed).length);
      wrongChars += codepointEditDistance(op.expected, op.typed);
    } else if (op.kind === 'extra') {
      const len = Array.from(op.typed).length;
      totalChars += len;
      wrongChars += len;
    }
  }

  if (typedTokens.length > tokensToAlign.length) {
    for (let i = tokensToAlign.length; i < typedTokens.length; i++) {
      const len = Array.from(typedTokens[i]).length;
      totalChars += len;
      wrongChars += len;
    }
  }

  const extraSpaceErrors = (typedTrimmed.match(/ {2,}/g) || []).length;
  wrongChars += extraSpaceErrors;
  totalChars += extraSpaceErrors;

  const errorPct =
    totalChars > 0 ? Number(Math.min(100, (wrongChars / totalChars) * 100).toFixed(2)) : 0;

  return { wrongChars, totalChars, errorPct };
}
