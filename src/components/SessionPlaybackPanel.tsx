import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Target,
} from 'lucide-react';
import { BANGLA_PASSAGES, ENGLISH_PASSAGES } from '../data/passages';
import { SessionLanguage } from '../types/typing';
import {
  alignWordSequences,
  formatClock,
  normalizeSpaces,
  splitGraphemes,
  toBanglaDigits,
} from '../utils/typingMetrics';

export interface PlaybackFrame {
  tMs: number;
  text: string;
}

interface SessionPlaybackPanelProps {
  targetText: string;
  finalTypedText: string;
  totalDurationMs: number;
  frames: PlaybackFrame[];
  language: SessionLanguage;
  alignWords?: boolean;
  onStartWeakKeyDrill?: (drillText: string) => void;
}

interface CharErrorStat {
  expected: string;
  typed: string;
  count: number;
  firstTimeMs: number | null;
}

interface WordErrorDiff {
  wordIndex: number;
  expected: string;
  typed: string;
  firstTimeMs: number | null;
  expectedParts: Array<{ char: string; status: 'ok' | 'wrong' | 'missing' }>;
  typedParts: Array<{ char: string; status: 'ok' | 'wrong' | 'extra' }>;
}

export const SessionPlaybackPanel: React.FC<SessionPlaybackPanelProps> = ({
  targetText,
  finalTypedText,
  totalDurationMs,
  frames,
  language,
  alignWords = false,
  onStartWeakKeyDrill,
}) => {
  const safeTotalMs = Math.max(1000, totalDurationMs);
  const [playheadMs, setPlayheadMs] = useState<number>(safeTotalMs);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2 | 4>(2);

  useEffect(() => {
    setPlayheadMs(safeTotalMs);
    setIsPlaying(false);
  }, [safeTotalMs, frames]);

  useEffect(() => {
    if (!isPlaying) return;
    let lastTick = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = now - lastTick;
      lastTick = now;
      setPlayheadMs((prev) => {
        const next = prev + dt * speedMultiplier;
        if (next >= safeTotalMs) {
          setIsPlaying(false);
          return safeTotalMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speedMultiplier, safeTotalMs]);

  // Text visible at current playhead
  const currentPlaybackText = useMemo(() => {
    if (frames.length === 0) return finalTypedText;
    if (playheadMs >= safeTotalMs) return frames[frames.length - 1].text;

    let lo = 0;
    let hi = frames.length - 1;
    let bestIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].tMs <= playheadMs) {
        bestIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return bestIdx >= 0 ? frames[bestIdx].text : '';
  }, [frames, finalTypedText, playheadMs, safeTotalMs]);

  const targetWords = useMemo(
    () => normalizeSpaces(targetText).split(' ').filter(Boolean),
    [targetText]
  );

  // Extract character-level error hotspots and inline word diffs
  const { charErrorStats, wordDiffs, errorTimestampsMs } = useMemo(() => {
    const endsWithSpace = /\s$/.test(finalTypedText);
    const typedTokens = finalTypedText.trimStart().split(/\s+/).filter(Boolean);
    const completedCount = endsWithSpace
      ? typedTokens.length
      : Math.max(0, typedTokens.length - 1);

    const charCounts = new Map<string, CharErrorStat>();
    const diffs: WordErrorDiff[] = [];
    const errorTimes: number[] = [];

    // Helper to estimate timestamp when a specific word index was reached
    const findWordTimeMs = (wordIdx: number): number | null => {
      for (const f of frames) {
        const tokens = f.text.trimStart().split(/\s+/).filter(Boolean);
        if (tokens.length > wordIdx) {
          return f.tMs;
        }
      }
      return null;
    };

    const wordsToInspect = Math.min(
      targetWords.length,
      endsWithSpace ? completedCount : typedTokens.length
    );

    const pairsToAnalyze: Array<{ wIdx: number; expected: string; typed: string; isSkip?: boolean; isExtra?: boolean }> =
      alignWords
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
      const wordTime = findWordTimeMs(wIdx);
      if (wordTime !== null) errorTimes.push(wordTime);

      if (isSkip) {
        const expG = splitGraphemes(expected);
        diffs.push({
          wordIndex: wIdx,
          expected,
          typed: '(বাদ পড়েছে)',
          firstTimeMs: wordTime,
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
          firstTimeMs: wordTime,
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
              charCounts.set(key, {
                expected: eChar,
                typed: tChar,
                count: 1,
                firstTimeMs: wordTime,
              });
            }
          }
        } else if (eChar !== undefined) {
          expectedParts.push({ char: eChar, status: 'missing' });
          const key = `${eChar}__MISSING`;
          const existing = charCounts.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            charCounts.set(key, {
              expected: eChar,
              typed: '(বাদ পড়েছে)',
              count: 1,
              firstTimeMs: wordTime,
            });
          }
        } else if (tChar !== undefined) {
          typedParts.push({ char: tChar, status: 'extra' });
          const key = `EXTRA__${tChar}`;
          const existing = charCounts.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            charCounts.set(key, {
              expected: '(অতিরিক্ত)',
              typed: tChar,
              count: 1,
              firstTimeMs: wordTime,
            });
          }
        }
      }

      diffs.push({
        wordIndex: wIdx,
        expected,
        typed,
        firstTimeMs: wordTime,
        expectedParts,
        typedParts,
      });
    }

    const sortedChars = Array.from(charCounts.values()).sort((a, b) => b.count - a.count);
    const uniqueErrorTimes = Array.from(new Set(errorTimes)).sort((a, b) => a - b);

    return {
      charErrorStats: sortedChars.slice(0, 8),
      wordDiffs: diffs,
      errorTimestampsMs: uniqueErrorTimes,
    };
  }, [finalTypedText, targetWords, frames, alignWords]);

  // Playback word decomposition
  const playbackState = useMemo(() => {
    const endsWithSpace = /\s$/.test(currentPlaybackText);
    const tokens = currentPlaybackText.trimStart().split(/\s+/).filter(Boolean);
    const completed = endsWithSpace ? tokens.length : Math.max(0, tokens.length - 1);
    const active = !endsWithSpace && tokens.length > 0 ? tokens[tokens.length - 1] : '';
    return { completed, tokens, active };
  }, [currentPlaybackText]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (playheadMs >= safeTotalMs - 50) {
      setPlayheadMs(0);
    }
    setIsPlaying(true);
  };

  const handleRestart = () => {
    setPlayheadMs(0);
    setIsPlaying(true);
  };

  const handleJumpNextError = () => {
    if (errorTimestampsMs.length === 0) return;
    const nextErr = errorTimestampsMs.find((t) => t > playheadMs + 150) ?? errorTimestampsMs[0];
    setIsPlaying(false);
    setPlayheadMs(Math.min(safeTotalMs, nextErr + 120));
  };

  const handleJumpToTime = (tMs: number | null) => {
    if (tMs === null) return;
    setIsPlaying(false);
    setPlayheadMs(Math.min(safeTotalMs, tMs + 120));
  };

  const weakKeyDrillText = useMemo(() => {
    if (wordDiffs.length === 0) return '';
    const mistypedExpected = Array.from(new Set(wordDiffs.map((d) => d.expected)));
    const weakChars = charErrorStats
      .map((c) => c.expected)
      .filter((ch) => ch && !ch.startsWith('('));

    const corpus = (language === 'bn' ? BANGLA_PASSAGES : ENGLISH_PASSAGES)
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
    <div className="space-y-6 pt-5 border-t border-slate-200 dark:border-slate-800">
      {/* 1. Brief Session Playback */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              সেশন প্লেব্যাক ও ভুলের মুহূর্ত (Session Playback)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              সেশনটি পুনরায় চালিয়ে দেখুন কোথায় গতি কমেছে বা অক্ষরে ভুল হয়েছে।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>বিরতি</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{playheadMs >= safeTotalMs - 50 ? 'প্লেব্যাক চালান' : 'চালিয়ে যান'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title="শুরু থেকে দেখুন"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>শুরু</span>
            </button>

            {errorTimestampsMs.length > 0 && (
              <button
                type="button"
                onClick={handleJumpNextError}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-colors whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>পরবর্তী ভুল ({toBanglaDigits(errorTimestampsMs.length)})</span>
              </button>
            )}

            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeedMultiplier(spd)}
                  className={`px-2 py-1 text-[11px] font-semibold font-mono-tabular rounded-md transition-colors ${
                    speedMultiplier === spd
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Playback Canvas */}
        <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="max-h-40 overflow-y-auto pr-1">
            <p className="typing-passage text-base sm:text-lg leading-relaxed flex flex-wrap gap-x-2 gap-y-1">
              {targetWords
                .slice(0, Math.max(24, playbackState.completed + 12))
                .map((word, wIdx) => {
                  if (wIdx < playbackState.completed) {
                    const typed = playbackState.tokens[wIdx] ?? '';
                    const isOk = typed === word;
                    return (
                      <span
                        key={wIdx}
                        className={
                          isOk
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400 bg-red-100/70 dark:bg-red-950/70 px-1 rounded underline decoration-red-500/80 decoration-2 underline-offset-4'
                        }
                        title={!isOk ? `আপনি লিখেছিলেন: ${typed}` : undefined}
                      >
                        {word}
                      </span>
                    );
                  }

                  if (wIdx === playbackState.completed) {
                    const expG = splitGraphemes(word);
                    const actG = splitGraphemes(playbackState.active);
                    return (
                      <span
                        key={wIdx}
                        className="px-1 -mx-0.5 rounded bg-blue-100/80 dark:bg-blue-950/70 ring-1 ring-blue-300 dark:ring-blue-800"
                      >
                        {expG.map((g, gIdx) => {
                          if (gIdx < actG.length) {
                            const ok = actG[gIdx] === g;
                            return (
                              <span
                                key={gIdx}
                                className={
                                  ok
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400 underline font-semibold'
                                }
                              >
                                {g}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={gIdx}
                              className={
                                gIdx === actG.length
                                  ? 'text-blue-900 dark:text-blue-200 underline decoration-blue-600 decoration-2 underline-offset-4'
                                  : 'text-slate-700 dark:text-slate-300'
                              }
                            >
                              {g}
                            </span>
                          );
                        })}
                      </span>
                    );
                  }

                  return (
                    <span key={wIdx} className="text-slate-400 dark:text-slate-500">
                      {word}
                    </span>
                  );
                })}
            </p>
          </div>

          {/* Scrubber timeline with error markers */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="relative flex items-center">
              <input
                type="range"
                aria-label="প্লেব্যাক টাইমলাইন"
                min={0}
                max={safeTotalMs}
                step={50}
                value={Math.min(safeTotalMs, Math.round(playheadMs))}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayheadMs(Number(e.target.value));
                }}
                className="w-full accent-blue-700 cursor-pointer h-1.5"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              <span>
                সময়: {formatClock(playheadMs / 1000)} / {formatClock(safeTotalMs / 1000)}
              </span>
              <span>
                {language === 'bn' ? 'বাংলা সেশন' : 'English Session'} · শব্দ:{' '}
                {playbackState.completed}/{targetWords.length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Key Error Highlights (Character Hotspots + Inline Diffs) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              প্রধান অক্ষর ও শব্দ ভুলের বিশ্লেষণ (Key Error Highlights)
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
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
            {/* Most Missed Keys / Characters */}
            {charErrorStats.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>সবচেয়ে বেশি ভুল হওয়া অক্ষর (অনুশীলনের জন্য ফোকাস করুন)</span>
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {charErrorStats.map((stat, idx) => (
                    <button
                      key={`${stat.expected}-${stat.typed}-${idx}`}
                      type="button"
                      onClick={() => handleJumpToTime(stat.firstTimeMs)}
                      className="text-left p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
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
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {stat.firstTimeMs !== null
                          ? `প্লেব্যাকে দেখুন (${formatClock(stat.firstTimeMs / 1000)})`
                          : 'অক্ষর সংশোধন'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Word-by-Word Inline Character Diffs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {wordDiffs.map((diff, idx) => (
                <button
                  key={`${diff.wordIndex}-${idx}`}
                  type="button"
                  onClick={() => handleJumpToTime(diff.firstTimeMs)}
                  className="text-left p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      সঠিক শব্দ (#{diff.wordIndex + 1})
                    </p>
                    <p className="font-semibold text-sm truncate mt-0.5">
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
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {diff.firstTimeMs !== null
                        ? formatClock(diff.firstTimeMs / 1000)
                        : 'আপনার লেখা'}
                    </p>
                    <p className="font-semibold text-sm truncate mt-0.5">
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
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
