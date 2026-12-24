import { MistypedWord, TypingEvaluation } from '../types/typing';

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function formatTrimmedNumber(value: number, decimals = 1): string {
  const fixed = Number(value.toFixed(decimals));
  return Number.isInteger(fixed) ? String(fixed) : fixed.toFixed(decimals);
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const BN_GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('bn', { granularity: 'grapheme' })
    : null;

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const normalized = text.normalize('NFC');
  if (BN_GRAPHEME_SEGMENTER) {
    return Array.from(BN_GRAPHEME_SEGMENTER.segment(normalized), (s) => s.segment);
  }
  return Array.from(normalized);
}

export function normalizeSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function getExamWordCountForDuration(seconds: number): number {
  if (seconds <= 60) return 40;
  if (seconds <= 120) return 75;
  if (seconds <= 180) return 150;
  if (seconds <= 300) return 210;
  return 340;
}

export interface AlignedWordOp {
  targetIndex: number;
  expected: string;
  typed: string;
  kind: 'match' | 'sub' | 'skip' | 'extra';
}

export function alignWordSequences(
  targetWords: string[],
  typedTokens: string[]
): AlignedWordOp[] {
  const n = targetWords.length;
  const m = typedTokens.length;
  if (m === 0) return [];
  if (n === 0) {
    return typedTokens.map((t, idx) => ({
      targetIndex: idx,
      expected: '(অতিরিক্ত)',
      typed: t,
      kind: 'extra',
    }));
  }

  const cols = m + 1;
  const dp = new Float32Array((n + 1) * cols);
  // op: 1 = match/sub (diag), 2 = skip target (up), 3 = extra typed (left)
  const op = new Uint8Array((n + 1) * cols);

  for (let i = 1; i <= n; i++) {
    dp[i * cols] = i;
    op[i * cols] = 2;
  }
  for (let j = 1; j <= m; j++) {
    dp[j] = j;
    op[j] = 3;
  }

  for (let i = 1; i <= n; i++) {
    const exp = targetWords[i - 1];
    for (let j = 1; j <= m; j++) {
      const typ = typedTokens[j - 1];
      const diagCost = dp[(i - 1) * cols + (j - 1)] + (exp === typ ? 0 : 1.05);
      const skipCost = dp[(i - 1) * cols + j] + 1.0;
      const extraCost = dp[i * cols + (j - 1)] + 1.0;

      if (diagCost <= skipCost && diagCost <= extraCost) {
        dp[i * cols + j] = diagCost;
        op[i * cols + j] = 1;
      } else if (skipCost <= extraCost) {
        dp[i * cols + j] = skipCost;
        op[i * cols + j] = 2;
      } else {
        dp[i * cols + j] = extraCost;
        op[i * cols + j] = 3;
      }
    }
  }

  // Semi-global end: pick best prefix K of targetWords aligned to all M typedTokens
  let bestI = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= n; i++) {
    const score = dp[i * cols + m];
    if (score <= bestScore) {
      bestScore = score;
      bestI = i;
    }
  }

  const ops: AlignedWordOp[] = [];
  let i = bestI;
  let j = m;
  while (i > 0 || j > 0) {
    const code = op[i * cols + j];
    if (i > 0 && j > 0 && code === 1) {
      const expected = targetWords[i - 1];
      const typed = typedTokens[j - 1];
      ops.push({
        targetIndex: i - 1,
        expected,
        typed,
        kind: expected === typed ? 'match' : 'sub',
      });
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || code === 2)) {
      ops.push({
        targetIndex: i - 1,
        expected: targetWords[i - 1],
        typed: '(বাদ পড়েছে)',
        kind: 'skip',
      });
      i -= 1;
    } else {
      ops.push({
        targetIndex: Math.max(0, i - 1),
        expected: '(অতিরিক্ত)',
        typed: typedTokens[j - 1],
        kind: 'extra',
      });
      j -= 1;
    }
  }

  ops.reverse();
  return ops;
}

export function evaluateTyping(
  rawTargetText: string,
  rawTypedText: string,
  elapsedSeconds: number,
  options?: { alignWords?: boolean }
): TypingEvaluation {
  const targetText = rawTargetText.normalize('NFC');
  const typedText = rawTypedText.normalize('NFC');
  const targetWords = normalizeSpaces(targetText).split(' ').filter(Boolean);

  if (!typedText) {
    return {
      totalTypedChars: 0,
      correctChars: 0,
      errorCount: 0,
      grossWpm: 0,
      netWpm: 0,
      cpm: 0,
      accuracy: 100,
      errorRate: 0,
      wordsCompleted: 0,
      correctWordsCount: 0,
      wrongWordsCount: 0,
      mistypedWords: [],
      charsWithSpaces: 0,
      charsWithoutSpaces: 0,
      wordsBy5WithSpaces: 0,
      wordsBy5WithoutSpaces: 0,
      wpmWithSpaces: 0,
      wpmWithoutSpaces: 0,
      actualWordCount: 0,
      lineCount: 0,
    };
  }

  // MS Word Word Count equivalent metrics (Unicode characters with/without spaces)
  const charsWithSpaces = Array.from(typedText.replace(/[\r\n]+/g, '')).length;
  const charsWithoutSpaces = Array.from(typedText.replace(/\s+/g, '')).length;
  const actualWordCount = typedText.trim() ? typedText.trim().split(/\s+/).length : 0;
  const lineCount = typedText.split(/\r?\n/).length;

  // Split typed text preserving whether user has pressed space after current word
  const endsWithWhitespace = /\s$/.test(typedText);
  const rawTokens = typedText.trimStart().split(/\s+/).filter(Boolean);
  const completedCount = endsWithWhitespace
    ? rawTokens.length
    : Math.max(0, rawTokens.length - 1);

  let totalTypedChars = 0;
  let correctChars = 0;
  let errorCount = 0;
  let correctWordsCount = 0;
  let wrongWordsCount = 0;
  const mistypedWords: MistypedWord[] = [];

  if (options?.alignWords) {
    const tokensToAlign = rawTokens.slice(0, Math.min(rawTokens.length, targetWords.length + 60));
    const aligned = alignWordSequences(targetWords, tokensToAlign);
    let lastAlignedTargetIdx = 0;

    for (const item of aligned) {
      if (item.kind === 'match') {
        const expG = splitGraphemes(item.expected);
        totalTypedChars += expG.length + 1;
        correctChars += expG.length + 1;
        correctWordsCount += 1;
        lastAlignedTargetIdx = Math.max(lastAlignedTargetIdx, item.targetIndex + 1);
      } else if (item.kind === 'sub') {
        const expG = splitGraphemes(item.expected);
        const typG = splitGraphemes(item.typed);
        totalTypedChars += Math.max(1, typG.length) + 1;
        wrongWordsCount += 1;
        mistypedWords.push({
          index: item.targetIndex,
          expected: item.expected,
          typed: item.typed,
        });
        const minLen = Math.min(expG.length, typG.length);
        let matched = 0;
        for (let j = 0; j < minLen; j++) {
          if (expG[j] === typG[j]) matched += 1;
        }
        const wordErrors = Math.max(expG.length, typG.length) - matched;
        correctChars += matched + 1;
        errorCount += Math.max(1, wordErrors);
        lastAlignedTargetIdx = Math.max(lastAlignedTargetIdx, item.targetIndex + 1);
      } else if (item.kind === 'skip') {
        const expG = splitGraphemes(item.expected);
        wrongWordsCount += 1;
        errorCount += Math.max(1, expG.length);
        mistypedWords.push({
          index: item.targetIndex,
          expected: item.expected,
          typed: '(বাদ পড়েছে)',
        });
        lastAlignedTargetIdx = Math.max(lastAlignedTargetIdx, item.targetIndex + 1);
      } else {
        const typG = splitGraphemes(item.typed);
        wrongWordsCount += 1;
        totalTypedChars += typG.length + 1;
        errorCount += Math.max(1, typG.length);
        mistypedWords.push({
          index: item.targetIndex,
          expected: '(অতিরিক্ত)',
          typed: item.typed,
        });
      }
    }

    const safeElapsedMin = Math.max(elapsedSeconds, 1) / 60;
    const wordsBy5WithSpaces = Number((charsWithSpaces / 5).toFixed(2));
    const wordsBy5WithoutSpaces = Number((charsWithoutSpaces / 5).toFixed(2));
    const wpmWithSpaces =
      charsWithSpaces > 0 ? Number(((charsWithSpaces / 5) / safeElapsedMin).toFixed(1)) : 0;
    const wpmWithoutSpaces =
      charsWithoutSpaces > 0 ? Number(((charsWithoutSpaces / 5) / safeElapsedMin).toFixed(1)) : 0;

    const denom = Math.max(totalTypedChars, correctChars + errorCount);
    const errorRate = denom > 0 ? Math.min(100, Number(((errorCount / denom) * 100).toFixed(1))) : 0;
    const accuracy = denom > 0 ? Math.max(0, Number((100 - errorRate).toFixed(1))) : 100;
    const grossWpm = charsWithSpaces > 0 ? Math.round(wpmWithSpaces) : 0;
    const netWpm = charsWithSpaces > 0 ? Math.max(0, Math.round(wpmWithSpaces * (accuracy / 100))) : 0;
    const cpm = charsWithSpaces > 0 ? Math.round(charsWithSpaces / safeElapsedMin) : 0;

    return {
      totalTypedChars,
      correctChars,
      errorCount,
      grossWpm,
      netWpm,
      cpm,
      accuracy,
      errorRate,
      wordsCompleted: rawTokens.length,
      correctWordsCount,
      wrongWordsCount,
      mistypedWords,
      charsWithSpaces,
      charsWithoutSpaces,
      wordsBy5WithSpaces,
      wordsBy5WithoutSpaces,
      wpmWithSpaces,
      wpmWithoutSpaces,
      actualWordCount,
      lineCount,
    };
  }

  // Evaluate completed words
  for (let i = 0; i < completedCount && i < targetWords.length; i++) {
    const expected = targetWords[i];
    const typed = rawTokens[i] ?? '';
    const expG = splitGraphemes(expected);
    const typG = splitGraphemes(typed);

    const typedLen = Math.max(1, typG.length);
    totalTypedChars += typedLen + 1; // include word space

    if (expected === typed) {
      correctChars += expG.length + 1;
      correctWordsCount += 1;
    } else {
      wrongWordsCount += 1;
      mistypedWords.push({ index: i, expected, typed });
      const minLen = Math.min(expG.length, typG.length);
      let matched = 0;
      for (let j = 0; j < minLen; j++) {
        if (expG[j] === typG[j]) {
          matched += 1;
        }
      }
      const wordErrors = Math.max(expG.length, typG.length) - matched;
      correctChars += matched + 1; // space reached
      errorCount += wordErrors;
    }
  }

  // Evaluate currently active (uncommitted) word for live feedback
  if (!endsWithWhitespace && rawTokens.length > 0 && completedCount < targetWords.length) {
    const activeIndex = completedCount;
    const expected = targetWords[activeIndex];
    const typed = rawTokens[activeIndex] ?? '';
    const expG = splitGraphemes(expected);
    const typG = splitGraphemes(typed);

    totalTypedChars += typG.length;
    for (let j = 0; j < typG.length; j++) {
      if (j < expG.length && typG[j] === expG[j]) {
        correctChars += 1;
      } else {
        errorCount += 1;
      }
    }
  }

  // Extra overflow tokens beyond target length count as errors
  if (rawTokens.length > targetWords.length) {
    for (let i = targetWords.length; i < rawTokens.length; i++) {
      const extraLen = splitGraphemes(rawTokens[i]).length;
      totalTypedChars += extraLen;
      errorCount += extraLen;
    }
  }

  const safeElapsedMin = Math.max(elapsedSeconds, 1) / 60;
  const wordsBy5WithSpaces = Number((charsWithSpaces / 5).toFixed(2));
  const wordsBy5WithoutSpaces = Number((charsWithoutSpaces / 5).toFixed(2));
  const wpmWithSpaces =
    charsWithSpaces > 0 ? Number(((charsWithSpaces / 5) / safeElapsedMin).toFixed(1)) : 0;
  const wpmWithoutSpaces =
    charsWithoutSpaces > 0 ? Number(((charsWithoutSpaces / 5) / safeElapsedMin).toFixed(1)) : 0;

  const denom = Math.max(totalTypedChars, correctChars + errorCount);
  const errorRate = denom > 0 ? Math.min(100, Number(((errorCount / denom) * 100).toFixed(1))) : 0;
  const accuracy = denom > 0 ? Math.max(0, Number((100 - errorRate).toFixed(1))) : 100;
  const grossWpm = charsWithSpaces > 0 ? Math.round(wpmWithSpaces) : 0;
  const netWpm = charsWithSpaces > 0 ? Math.max(0, Math.round(wpmWithSpaces * (accuracy / 100))) : 0;
  const cpm = charsWithSpaces > 0 ? Math.round(charsWithSpaces / safeElapsedMin) : 0;

  return {
    totalTypedChars,
    correctChars,
    errorCount,
    grossWpm,
    netWpm,
    cpm,
    accuracy,
    errorRate,
    wordsCompleted: completedCount,
    correctWordsCount,
    wrongWordsCount,
    mistypedWords,
    charsWithSpaces,
    charsWithoutSpaces,
    wordsBy5WithSpaces,
    wordsBy5WithoutSpaces,
    wpmWithSpaces,
    wpmWithoutSpaces,
    actualWordCount,
    lineCount,
  };
}
