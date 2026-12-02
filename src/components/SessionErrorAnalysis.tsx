import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Target } from 'lucide-react';
import { ARABIC_PASSAGES, BANGLA_PASSAGES, ENGLISH_PASSAGES } from '../data/passages';
import { SessionLanguage } from '../types/typing';
import {
  alignWordSequences,
  normalizeSpaces,
  splitGraphemes,
  toBanglaDigits,
} from '../utils/typingMetrics';

interface SessionErrorAnalysisProps {
  targetText: string;
  finalTypedText: string;
  language: SessionLanguage;
  alignWords?: boolean;
  onStartWeakKeyDrill?: (drillText: string) => void;
}

interface CharErrorStat {
  expected: string;
  typed: string;
  count: number;
}

interface WordErrorDiff {
  wordIndex: number;
  expected: string;
  typed: string;
  expectedParts: Array<{ char: string; status: 'ok' | 'wrong' | 'missing' }>;
  typedParts: Array<{ char: string; status: 'ok' | 'wrong' | 'extra' }>;
}

export const SessionErrorAnalysis: React.FC<SessionErrorAnalysisProps> = ({
  targetText,
  finalTypedText,
  language,
  alignWords = false,
  onStartWeakKeyDrill,
}) => {
  const targetWords = useMemo(
    () => normalizeSpaces(targetText).split(' ').filter(Boolean),
    [targetText]
  );

  const { charErrorStats, wordDiffs } = useMemo(() => {
    const endsWithSpace = /\s$/.test(finalTypedText);
    const typedTokens = finalTypedText.trimStart().split(/\s+/).filter(Boolean);
    const completedCount = endsWithSpace
      ? typedTokens.length
      : Math.max(0, typedTokens.length - 1);

    const charCounts = new Map<string, CharErrorStat>();
    const diffs: WordErrorDiff[] = [];

    const wordsToInspect = Math.min(
      targetWords.length,
      endsWithSpace ? completedCount : typedTokens.length
    );

    const pairsToAnalyze: Array<{
      wIdx: number;
      expected: string;
      typed: string;
      isSkip?: boolean;
      isExtra?: boolean;
    }> = alignWords
      ? alignWordSequences(
          targetWords,
          typedTokens.slice(0, Math.min(typedTokens.length, targetWords.length + 60))
        )
          .filter((op) => op.kind !== 'match')
          .map((op) => ({
            wIdx: op.targetIndex,
            expected: op.expected,
            typed: op.typed,
            isSkip: op.kind === 'skip',
            isExtra: op.kind === 'extra',
          }))
      : Array.from({ length: wordsToInspect }, (_, wIdx) => ({
          wIdx,
          expected: targetWords[wIdx],
          typed: typedTokens[wIdx] ?? '',
        })).filter((p) => p.typed && p.expected !== p.typed);

    for (const pair of pairsToAnalyze) {
      const { wIdx, expected, typed, isSkip, isExtra } = pair;

      if (isSkip) {
        const expG = splitGraphemes(expected);
        diffs.push({
          wordIndex: wIdx,
          expected,
          typed: '(বাদ পড়েছে)',
          expectedParts: expG.map((c) => ({ char: c, status: 'missing' as const })),
          typedParts: [{ char: '(বাদ পড়েছে)', status: 'extra' as const }],
        });
        continue;
      }

      if (isExtra) {
        const typG = splitGraphemes(typed);
        diffs.push({
          wordIndex: wIdx,
          expected: '(অতিরিক্ত)',
          typed,
          expectedParts: [{ char: '(অতিরিক্ত)', status: 'missing' as const }],
          typedParts: typG.map((c) => ({ char: c, status: 'extra' as const })),
        });
        continue;
      }

      const expG = splitGraphemes(expected);
      const typG = splitGraphemes(typed);
      const maxLen = Math.max(expG.length, typG.length);

      const expectedParts: WordErrorDiff['expectedParts'] = [];
      const typedParts: WordErrorDiff['typedParts'] = [];

      for (let j = 0; j < maxLen; j++) {
        const eChar = expG[j];
        const tChar = typG[j];

        if (eChar !== undefined && tChar !== undefined) {
          if (eChar === tChar) {
            expectedParts.push({ char: eChar, status: 'ok' });
            typedParts.push({ char: tChar, status: 'ok' });
          } else {
            expectedParts.push({ char: eChar, status: 'wrong' });
            typedParts.push({ char: tChar, status: 'wrong' });
            const key = `${eChar}__${tChar}`;
            const existing = charCounts.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              charCounts.set(key, { expected: eChar, typed: tChar, count: 1 });
            }
          }
        } else if (eChar !== undefined) {
          expectedParts.push({ char: eChar, status: 'missing' });
          const key = `${eChar}__MISSING`;
          const existing = charCounts.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            charCounts.set(key, { expected: eChar, typed: '(বাদ পড়েছে)', count: 1 });
          }
        } else if (tChar !== undefined) {
          typedParts.push({ char: tChar, status: 'extra' });
          const key = `EXTRA__${tChar}`;
          const existing = charCounts.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            charCounts.set(key, { expected: '(অতিরিক্ত)', typed: tChar, count: 1 });
          }
        }
      }

      diffs.push({
        wordIndex: wIdx,
        expected,
        typed,
        expectedParts,
        typedParts,
      });
    }

    const sortedChars = Array.from(charCounts.values()).sort((a, b) => b.count - a.count);

    return {
      charErrorStats: sortedChars.slice(0, 8),
      wordDiffs: diffs,
    };
  }, [finalTypedText, targetWords, alignWords]);

  const weakKeyDrillText = useMemo(() => {
    if (wordDiffs.length === 0) return '';
    const mistypedExpected = Array.from(new Set(wordDiffs.map((d) => d.expected)));
    const weakChars = charErrorStats
      .map((c) => c.expected)
      .filter((ch) => ch && !ch.startsWith('('));

    const corpus = (
      language === 'bn'
        ? BANGLA_PASSAGES
        : language === 'ar'
          ? ARABIC_PASSAGES
          : ENGLISH_PASSAGES
    )
      .flatMap((p) => normalizeSpaces(p.text).split(' '))
      .filter(Boolean);

    const extraMatchingWords = Array.from(
      new Set(
        corpus.filter((w) => weakChars.some((ch) => w.includes(ch)) && !mistypedExpected.includes(w))
      )
    ).slice(0, 14);

    const combined = [...mistypedExpected, ...extraMatchingWords];
    const drill: string[] = [];
    while (drill.length < 24 && combined.length > 0) {
      for (const word of combined) {
        drill.push(word);
        if (drill.length >= 24) break;
      }
    }
    return drill.join(' ');
  }, [wordDiffs, charErrorStats, language]);

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ভুল শব্দ ও অক্ষরের বিশ্লেষণ
          </h3>
          {wordDiffs.length > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              · {toBanglaDigits(wordDiffs.length)} টি শব্দে ভুল
            </span>
          )}
        </div>

        {onStartWeakKeyDrill && weakKeyDrillText && (
          <button
            type="button"
            onClick={() => onStartWeakKeyDrill(weakKeyDrillText)}
            className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-blue-800 dark:text-blue-300 rounded-xl whitespace-nowrap shrink-0"
          >
            <Target className="w-3.5 h-3.5" />
            <span>ভুল অক্ষর নিয়ে মিনি-ড্রিল শুরু করুন</span>
          </button>
        )}
      </div>

      {wordDiffs.length === 0 ? (
        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>দারুণ! এই সেশনে কোনো অক্ষর বা শব্দ ভুল হয়নি।</span>
        </div>
      ) : (
        <div className="space-y-4">
          {charErrorStats.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>সবচেয়ে বেশি ভুল হওয়া অক্ষর</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {charErrorStats.map((stat, idx) => (
                  <div
                    key={`${stat.expected}-${stat.typed}-${idx}`}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {stat.expected}
                        </span>{' '}
                        <span className="text-slate-400">→</span>{' '}
                        <span className="text-red-600 dark:text-red-400">{stat.typed}</span>
                      </span>
                      <span className="text-[11px] font-semibold font-mono-tabular text-amber-700 dark:text-amber-400">
                        {toBanglaDigits(stat.count)}×
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
            {wordDiffs.map((diff, idx) => (
              <div
                key={`${diff.wordIndex}-${idx}`}
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    সঠিক শব্দ (#{toBanglaDigits(diff.wordIndex + 1)})
                  </p>
                  <p
                    dir={language === 'ar' ? 'rtl' : 'ltr'}
                    className="font-semibold text-sm truncate mt-0.5"
                  >
                    {diff.expectedParts.map((part, pIdx) => (
                      <span
                        key={pIdx}
                        className={
                          part.status === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/70 px-0.5 rounded'
                        }
                      >
                        {part.char}
                      </span>
                    ))}
                  </p>
                </div>

                <div className="text-right min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">আপনার লেখা</p>
                  <p
                    dir={language === 'ar' ? 'rtl' : 'ltr'}
                    className="font-semibold text-sm truncate mt-0.5"
                  >
                    {diff.typedParts.map((part, pIdx) => (
                      <span
                        key={pIdx}
                        className={
                          part.status === 'ok'
                            ? 'text-slate-600 dark:text-slate-300'
                            : 'text-red-700 dark:text-red-400 bg-red-100/80 dark:bg-red-950/70 px-0.5 rounded underline'
                        }
                      >
                        {part.char}
                      </span>
                    ))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
