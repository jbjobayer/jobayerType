import { MistypedWord, TypingEvaluation } from '../types/typing';

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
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

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('bn', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function normalizeSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function evaluateTyping(
  targetText: string,
  typedText: string,
  elapsedSeconds: number
): TypingEvaluation {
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
      mistypedWords: []
    };
  }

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
  const grossWpm = totalTypedChars > 0 ? Math.round((totalTypedChars / 5) / safeElapsedMin) : 0;
  const netWpm = totalTypedChars > 0 ? Math.max(0, Math.round((correctChars / 5) / safeElapsedMin)) : 0;
  const cpm = totalTypedChars > 0 ? Math.round(correctChars / safeElapsedMin) : 0;

  const denom = Math.max(totalTypedChars, correctChars + errorCount);
  const errorRate = denom > 0 ? Math.min(100, Number(((errorCount / denom) * 100).toFixed(1))) : 0;
  const accuracy = denom > 0 ? Math.max(0, Number((100 - errorRate).toFixed(1))) : 100;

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
    mistypedWords
  };
}
