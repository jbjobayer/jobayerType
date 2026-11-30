import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Edit3,
  Flame,
  Gauge,
  Keyboard,
  Moon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BANGLA_LESSONS_30, ENGLISH_LESSONS_30 } from '../data/lessons';
import { BANGLA_PASSAGES, ENGLISH_PASSAGES } from '../data/passages';
import {
  DurationOption,
  InputMode,
  LanguageMode,
  LessonItem,
  PassageItem,
  PracticeMode,
  SessionLanguage,
  TypingEvaluation,
  TypingSessionRecord,
} from '../types/typing';
import { transliteratePhoneticWord } from '../utils/banglaPhonetic';
import { playKeySound } from '../utils/soundEffects';
import {
  evaluateTyping,
  formatClock,
  getTodayDateKey,
  normalizeSpaces,
  splitGraphemes,
  toBanglaDigits,
} from '../utils/typingMetrics';
import { PlaybackFrame, SessionPlaybackPanel } from './SessionPlaybackPanel';
import { TargetSpeedBar } from './TargetSpeedBar';
import { VisualKeyboard } from './VisualKeyboard';

interface TypingArenaProps {
  activeLesson: LessonItem | null;
  onSelectLesson: (lesson: LessonItem) => void;
  onClearLesson: () => void;
  lessonTargetWpm: number;
  onUpdateLessonTargetWpm: (wpm: number) => void;
  preferredInputMode: InputMode;
  onChangeInputMode: (mode: InputMode) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
  onGoToProgress: () => void;
  sessions: TypingSessionRecord[];
  dailyGoalMinutes: number;
  onSessionComplete: (payload: {
    language: SessionLanguage;
    mode: PracticeMode;
    lessonId: string;
    durationSeconds: number;
    evaluation: TypingEvaluation;
  }) => Promise<void>;
}

const DURATION_OPTIONS: Array<{ seconds: DurationOption; label: string }> = [
  { seconds: 60, label: '১ মিনিট' },
  { seconds: 120, label: '২ মিনিট' },
  { seconds: 300, label: '৫ মিনিট' },
  { seconds: 600, label: '১০ মিনিট' },
];

export const TypingArena: React.FC<TypingArenaProps> = ({
  activeLesson,
  onSelectLesson,
  onClearLesson,
  lessonTargetWpm,
  onUpdateLessonTargetWpm,
  preferredInputMode,
  onChangeInputMode,
  darkMode,
  onToggleDarkMode,
  isSignedIn,
  onPromptSignIn,
  onGoToProgress,
  sessions,
  dailyGoalMinutes,
  onSessionComplete,
}) => {
  const [languageMode, setLanguageMode] = useState<LanguageMode>('bn');
  const [combinedStage, setCombinedStage] = useState<SessionLanguage>('bn');
  const [duration, setDuration] = useState<DurationOption>(60);
  const [passageIdxBn, setPassageIdxBn] = useState(0);
  const [passageIdxEn, setPassageIdxEn] = useState(0);

  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [customActiveText, setCustomActiveText] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);

  const [typedText, setTypedText] = useState('');
  const [phoneticBuffer, setPhoneticBuffer] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>('idle');
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [showKeyboard, setShowKeyboard] = useState<boolean>(false);
  const [finalEval, setFinalEval] = useState<TypingEvaluation | null>(null);
  const [lastElapsed, setLastElapsed] = useState<number>(60);
  const [playbackFrames, setPlaybackFrames] = useState<PlaybackFrame[]>([]);
  const [playbackTotalMs, setPlaybackTotalMs] = useState<number>(1000);
  const [finalTypedSnapshot, setFinalTypedSnapshot] = useState<string>('');

  const isComposingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);
  const finishingRef = useRef(false);

  const sessionStartMsRef = useRef<number | null>(null);
  const pausedAtMsRef = useRef<number | null>(null);
  const totalPausedMsRef = useRef<number>(0);
  const deltaFramesRef = useRef<Array<{ tMs: number; p: number; add: string }>>([]);
  const lastFrameTextRef = useRef<string>('');

  const recordTextFrame = useCallback((nextText: string) => {
    const now = performance.now();
    if (sessionStartMsRef.current === null) {
      sessionStartMsRef.current = now;
    }
    const tMs = Math.max(
      0,
      Math.round(now - sessionStartMsRef.current - totalPausedMsRef.current)
    );
    const prev = lastFrameTextRef.current;
    if (prev === nextText) return;
    let p = 0;
    const minLen = Math.min(prev.length, nextText.length);
    while (p < minLen && prev.charCodeAt(p) === nextText.charCodeAt(p)) {
      p += 1;
    }
    deltaFramesRef.current.push({ tMs, p, add: nextText.slice(p) });
    lastFrameTextRef.current = nextText;
  }, []);

  // Quick daily overview for attractive hero summary strip
  const quickStats = useMemo(() => {
    const todayKey = getTodayDateKey();
    const todaySecs = sessions
      .filter((s) => s.dateKey === todayKey)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
    const todayMin = Number((todaySecs / 60).toFixed(1));
    const bestWpm = sessions.length > 0 ? Math.max(...sessions.map((s) => s.wpm)) : 0;

    const uniqueDates = new Set(sessions.map((s) => s.dateKey).filter(Boolean));
    let streak = 0;
    const cursor = new Date();
    if (!uniqueDates.has(getTodayDateKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (uniqueDates.has(getTodayDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return { todayMin, bestWpm, streak };
  }, [sessions]);

  const activeSessionLanguage: SessionLanguage = useMemo(() => {
    if (activeLesson) return activeLesson.language;
    if (isCustomMode) {
      return /[\u0980-\u09FF]/.test(customActiveText) ? 'bn' : 'en';
    }
    if (languageMode === 'bn-en') return combinedStage;
    return languageMode;
  }, [activeLesson, isCustomMode, customActiveText, languageMode, combinedStage]);

  const currentPassage: PassageItem = useMemo(() => {
    if (activeSessionLanguage === 'bn') {
      return BANGLA_PASSAGES[passageIdxBn % BANGLA_PASSAGES.length];
    }
    return ENGLISH_PASSAGES[passageIdxEn % ENGLISH_PASSAGES.length];
  }, [activeSessionLanguage, passageIdxBn, passageIdxEn]);

  const targetText = useMemo(() => {
    if (activeLesson) return activeLesson.text;
    if (isCustomMode && customActiveText.trim()) return normalizeSpaces(customActiveText);
    return currentPassage.text;
  }, [activeLesson, isCustomMode, customActiveText, currentPassage]);

  const targetWords = useMemo(
    () => normalizeSpaces(targetText).split(' ').filter(Boolean),
    [targetText]
  );

  const nextLessonItem: LessonItem | null = useMemo(() => {
    if (!activeLesson) return null;
    const list = activeLesson.language === 'bn' ? BANGLA_LESSONS_30 : ENGLISH_LESSONS_30;
    return list.find((l) => l.order === activeLesson.order + 1) ?? null;
  }, [activeLesson]);

  const elapsedSeconds = useMemo(() => {
    if (status === 'idle') return 0;
    if (status === 'finished') return Math.max(1, lastElapsed);
    return Math.max(1, duration - timeLeft);
  }, [status, lastElapsed, duration, timeLeft]);

  const liveEvaluation = useMemo(
    () => evaluateTyping(targetText, typedText, elapsedSeconds),
    [targetText, typedText, elapsedSeconds]
  );

  useEffect(() => {
    if (status === 'idle') {
      setTimeLeft(duration);
    }
  }, [duration, status]);

  const resetSession = useCallback(
    (newTime?: number) => {
      finishingRef.current = false;
      sessionStartMsRef.current = null;
      pausedAtMsRef.current = null;
      totalPausedMsRef.current = 0;
      deltaFramesRef.current = [];
      lastFrameTextRef.current = '';
      setPlaybackFrames([]);
      setPlaybackTotalMs(1000);
      setFinalTypedSnapshot('');
      setTypedText('');
      setPhoneticBuffer('');
      setStatus('idle');
      setTimeLeft(newTime ?? duration);
      setFinalEval(null);
      setLastElapsed(duration);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    },
    [duration]
  );

  useEffect(() => {
    if (activeLesson) {
      setIsCustomMode(false);
      resetSession(duration);
    }
  }, [activeLesson, duration, resetSession]);

  const finishTest = useCallback(
    async (explicitTyped?: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;

      let finalTyped = explicitTyped ?? typedText;
      if (
        activeSessionLanguage === 'bn' &&
        preferredInputMode === 'phonetic' &&
        phoneticBuffer.trim()
      ) {
        finalTyped = `${finalTyped}${transliteratePhoneticWord(phoneticBuffer)}`;
        setTypedText(finalTyped);
        setPhoneticBuffer('');
      }

      recordTextFrame(finalTyped);
      let cur = '';
      const rebuiltFrames: PlaybackFrame[] = [];
      for (const d of deltaFramesRef.current) {
        cur = cur.slice(0, d.p) + d.add;
        rebuiltFrames.push({ tMs: d.tMs, text: cur });
      }

      const elapsed = Math.max(1, duration - timeLeft);
      const lastFrameMs =
        rebuiltFrames.length > 0 ? rebuiltFrames[rebuiltFrames.length - 1].tMs : elapsed * 1000;
      const evaluation = evaluateTyping(targetText, finalTyped, elapsed);

      setFinalTypedSnapshot(finalTyped);
      setPlaybackFrames(rebuiltFrames);
      setPlaybackTotalMs(Math.max(1000, elapsed * 1000, lastFrameMs));
      setLastElapsed(elapsed);
      setFinalEval(evaluation);
      setStatus('finished');

      if (soundEnabled) {
        playKeySound('complete');
      }

      if (evaluation.totalTypedChars >= 5) {
        await onSessionComplete({
          language: activeSessionLanguage,
          mode: activeLesson ? 'lesson' : isCustomMode ? 'custom' : 'test',
          lessonId: activeLesson
            ? activeLesson.id
            : isCustomMode
              ? 'custom-text'
              : currentPassage.id,
          durationSeconds: elapsed,
          evaluation,
        });
      }
    },
    [
      typedText,
      activeSessionLanguage,
      preferredInputMode,
      phoneticBuffer,
      duration,
      timeLeft,
      targetText,
      soundEnabled,
      onSessionComplete,
      activeLesson,
      isCustomMode,
      currentPassage.id,
      recordTextFrame,
    ]
  );

  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    if (status === 'running' && timeLeft === 0) {
      finishTest();
    }
  }, [status, timeLeft, finishTest]);

  useEffect(() => {
    if (activeWordRef.current && promptBoxRef.current) {
      const wordEl = activeWordRef.current;
      const boxEl = promptBoxRef.current;
      const wordTop = wordEl.offsetTop;
      const boxScroll = boxEl.scrollTop;
      const boxHeight = boxEl.clientHeight;
      if (wordTop < boxScroll + 24 || wordTop > boxScroll + boxHeight - 64) {
        boxEl.scrollTo({ top: Math.max(0, wordTop - 48), behavior: 'smooth' });
      }
    }
  }, [typedText]);

  const { completedCount, typedTokens, activeToken } = useMemo(() => {
    const endsWithSpace = /\s$/.test(typedText);
    const tokens = typedText.trimStart().split(/\s+/).filter(Boolean);
    const completed = endsWithSpace ? tokens.length : Math.max(0, tokens.length - 1);
    const active = !endsWithSpace && tokens.length > 0 ? tokens[tokens.length - 1] : '';
    return { completedCount: completed, typedTokens: tokens, activeToken: active };
  }, [typedText]);

  const passageProgressPct = useMemo(() => {
    if (targetWords.length === 0) return 0;
    return Math.min(100, Math.round((completedCount / targetWords.length) * 100));
  }, [completedCount, targetWords.length]);

  const nextHighlightChar = useMemo(() => {
    const targetWord = targetWords[completedCount];
    if (!targetWord) return '';
    const expG = splitGraphemes(targetWord);
    const actG = splitGraphemes(activeToken);
    if (actG.length >= expG.length) return ' ';
    return expG[actG.length] ?? '';
  }, [targetWords, completedCount, activeToken]);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (status === 'finished' || status === 'paused') return;
    const rawVal = e.target.value;

    if (status === 'idle' && rawVal.length > 0) {
      sessionStartMsRef.current = performance.now();
      totalPausedMsRef.current = 0;
      pausedAtMsRef.current = null;
      setStatus('running');
    }

    if (
      activeSessionLanguage === 'bn' &&
      preferredInputMode === 'phonetic' &&
      !isComposingRef.current
    ) {
      const prevFull = `${typedText}${phoneticBuffer}`;
      if (rawVal.length >= prevFull.length && rawVal.startsWith(typedText)) {
        const tail = rawVal.slice(typedText.length);
        if (/[\s\n]$/.test(tail)) {
          const wordToConvert = tail.slice(0, -1);
          const sep = tail.slice(-1);
          const converted = transliteratePhoneticWord(wordToConvert);
          const nextTyped = `${typedText}${converted}${sep}`;
          setTypedText(nextTyped);
          recordTextFrame(nextTyped);
          setPhoneticBuffer('');
          if (soundEnabled) playKeySound('click');

          const nextTokens = nextTyped.trimStart().split(/\s+/).filter(Boolean);
          if (nextTokens.length >= targetWords.length && /\s$/.test(nextTyped)) {
            finishTest(nextTyped);
          }
          return;
        }
        setPhoneticBuffer(tail);
        if (soundEnabled) playKeySound('click');
        return;
      }

      if (rawVal.length < typedText.length) {
        setTypedText(rawVal);
        recordTextFrame(rawVal);
        setPhoneticBuffer('');
        return;
      }
      if (rawVal.startsWith(typedText)) {
        setPhoneticBuffer(rawVal.slice(typedText.length));
        return;
      }
    }

    setTypedText(rawVal);
    recordTextFrame(rawVal);
    if (soundEnabled && rawVal.length > typedText.length) {
      playKeySound('click');
    }

    if (!isComposingRef.current) {
      const endsWithSpace = /\s$/.test(rawVal);
      const tokens = rawVal.trimStart().split(/\s+/).filter(Boolean);
      const lastTarget = targetWords[targetWords.length - 1] ?? '';
      if (
        tokens.length >= targetWords.length &&
        (endsWithSpace || tokens[targetWords.length - 1] === lastTarget)
      ) {
        finishTest(rawVal);
      }
    }
  };

  const handleLanguageChange = (mode: LanguageMode) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setLanguageMode(mode);
    setCombinedStage('bn');
    resetSession(duration);
  };

  const handleNextPassage = () => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    if (activeSessionLanguage === 'bn') {
      setPassageIdxBn((i) => (i + 1) % BANGLA_PASSAGES.length);
    } else {
      setPassageIdxEn((i) => (i + 1) % ENGLISH_PASSAGES.length);
    }
    resetSession(duration);
  };

  const handleStartCombinedEnglish = () => {
    setCombinedStage('en');
    resetSession(duration);
  };

  const handleApplyCustomText = () => {
    const cleaned = normalizeSpaces(customDraft);
    if (cleaned.length < 10) return;
    if (activeLesson) onClearLesson();
    setCustomActiveText(cleaned);
    setIsCustomMode(true);
    setShowCustomModal(false);
    resetSession(duration);
  };

  const errorBadgeInfo = useMemo(() => {
    const rate = status === 'finished' && finalEval ? finalEval.errorRate : liveEvaluation.errorRate;
    if (rate <= 2) {
      return { label: 'নিখুঁত', cls: 'text-emerald-700 dark:text-emerald-400' };
    }
    if (rate <= 6) {
      return { label: 'স্বাভাবিক', cls: 'text-amber-700 dark:text-amber-400' };
    }
    return { label: 'সতর্কতা', cls: 'text-red-700 dark:text-red-400' };
  }, [status, finalEval, liveEvaluation.errorRate]);

  const displayedEval = status === 'finished' && finalEval ? finalEval : liveEvaluation;

  const effectiveTargetWpm = activeLesson
    ? lessonTargetWpm > 0
      ? lessonTargetWpm
      : activeLesson.targetWpm
    : 0;

  return (
    <section className="space-y-5">
      {/* Top Target Speed Bar when practicing a lesson */}
      {activeLesson && (
        <TargetSpeedBar
          lessonTargetWpm={lessonTargetWpm}
          onUpdateLessonTargetWpm={onUpdateLessonTargetWpm}
          activeLessonDefaultWpm={activeLesson.targetWpm}
          activeLessonOrder={activeLesson.order}
          activeLessonAccuracy={activeLesson.targetAccuracy}
        />
      )}

      {/* Attractive Compact Hero & Daily Momentum Strip */}
      <div className="bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-200">
            {activeLesson
              ? `${activeLesson.language === 'bn' ? 'বাংলা কোর্স' : 'English Course'} · লেসন ${String(activeLesson.order).padStart(2, '0')}/৩০`
              : 'প্রতিদিনের বাংলা ও ইংরেজি টাইপিং অনুশীলন'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            {activeLesson
              ? activeLesson.title
              : isCustomMode
                ? 'নিজের লেখা দিয়ে টাইপিং অনুশীলন'
                : 'নির্ভুলতা দিয়ে শুরু করুন, প্রতিদিন গতি বাড়ান'}
          </h1>
          <p className="text-sm text-blue-100/85">
            {activeLesson
              ? `${activeLesson.level} · লক্ষ্য: ${effectiveTargetWpm} WPM এবং ${activeLesson.targetAccuracy}% সঠিকতা`
              : languageMode === 'bn-en'
                ? 'লগইন ছাড়াই টেস্ট দিন। বাংলা শেষ হলে ইংরেজি শুরু হবে।'
                : '১, ২, ৫ বা ১০ মিনিট নির্বাচন করে এখনই টাইপ শুরু করুন।'}
          </p>
        </div>

        {/* Daily Momentum Readout (when signed in) or Login CTA (when guest) */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isSignedIn ? (
            <>
              <button
                type="button"
                onClick={onGoToProgress}
                className="bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl px-4 py-2.5 text-left transition-colors"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-blue-200">
                  <Flame className="w-3.5 h-3.5 text-amber-300" />
                  <span>ধারাবাহিকতা</span>
                </div>
                <p className="text-lg font-bold font-mono-tabular mt-0.5">
                  {quickStats.streak} দিন
                </p>
              </button>

              <button
                type="button"
                onClick={onGoToProgress}
                className="bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl px-4 py-2.5 text-left transition-colors"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-blue-200">
                  <Target className="w-3.5 h-3.5 text-emerald-300" />
                  <span>আজকের চর্চা</span>
                </div>
                <p className="text-lg font-bold font-mono-tabular mt-0.5">
                  {quickStats.todayMin}/{dailyGoalMinutes} মি.
                </p>
              </button>

              <button
                type="button"
                onClick={onGoToProgress}
                className="bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl px-4 py-2.5 text-left transition-colors"
              >
                <div className="flex items-center gap-1.5 text-[11px] text-blue-200">
                  <Award className="w-3.5 h-3.5 text-sky-300" />
                  <span>সেরা গতি</span>
                </div>
                <p className="text-lg font-bold font-mono-tabular mt-0.5">
                  {quickStats.bestWpm} WPM
                </p>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onPromptSignIn}
              className="bg-white text-blue-950 hover:bg-blue-50 rounded-xl px-4 py-3 text-left transition-colors"
            >
              <p className="text-xs font-bold">লগইন করে আনলক করুন</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                আমার প্রগ্রেস ও বাংলা-ইংরেজি ৩০+৩০ লেসন →
              </p>
            </button>
          )}

          {activeLesson && (
            <button
              type="button"
              onClick={() => {
                onClearLesson();
                resetSession(duration);
              }}
              className="px-3.5 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-blue-50 rounded-xl transition-colors whitespace-nowrap"
            >
              ফ্রি টেস্টে ফিরুন
            </button>
          )}
        </div>
      </div>

      {/* Workspace Control Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!activeLesson && (
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'en', label: 'English' },
                  { id: 'bn-en', label: 'বাংলা → English' },
                ] as Array<{ id: LanguageMode; label: string }>
              ).map((item) => {
                const active = !isCustomMode && languageMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLanguageChange(item.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Duration selector: 1, 2, 5, 10 minutes */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {DURATION_OPTIONS.map((opt) => {
              const active = duration === opt.seconds;
              return (
                <button
                  key={opt.seconds}
                  type="button"
                  onClick={() => {
                    setDuration(opt.seconds);
                    resetSession(opt.seconds);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {!activeLesson && (
            <button
              type="button"
              onClick={() => setShowCustomModal((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                isCustomMode
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>নিজের লেখা</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSessionLanguage === 'bn' && (
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  onChangeInputMode('system');
                  setPhoneticBuffer('');
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preferredInputMode === 'system'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                সিস্টেম কীবোর্ড
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeInputMode('phonetic');
                  setPhoneticBuffer('');
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preferredInputMode === 'phonetic'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ফোনেটিক (অভ্র)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            aria-pressed={showKeyboard}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showKeyboard
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">কীবোর্ড</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'শব্দ বন্ধ করুন' : 'শব্দ চালু করুন'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? 'হালকা থিম' : 'ডার্ক থিম'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Custom Text Drawer */}
      {showCustomModal && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              নিজের অনুশীলনের লেখা পেস্ট করুন (বাংলা বা ইংরেজি)
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomModal(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              বন্ধ করুন
            </button>
          </div>
          <textarea
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            rows={3}
            placeholder="এখানে কমপক্ষে ১০ অক্ষরের যেকোনো বাংলা বা ইংরেজি অনুচ্ছেদ লিখুন বা পেস্ট করুন..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleApplyCustomText}
              disabled={normalizeSpaces(customDraft).length < 10}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors"
            >
              এই লেখা দিয়ে শুরু করুন
            </button>
          </div>
        </div>
      )}

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">অবশিষ্ট সময়</p>
            <p
              className={`text-2xl font-bold font-mono-tabular mt-0.5 ${
                timeLeft <= 10 && status === 'running'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatClock(timeLeft)}
            </p>
          </div>
          <Clock className="w-5 h-5 text-slate-400 dark:text-slate-500" />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">টাইপিং গতি (WPM)</p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400">
                {displayedEval.netWpm}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {activeLesson
                  ? `টার্গেট: ${effectiveTargetWpm}`
                  : `${displayedEval.cpm} CPM`}
              </span>
            </div>
          </div>
          <Gauge className="w-5 h-5 text-blue-700/70 dark:text-blue-400/70" />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">ভুলের হার (%)</p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className={`text-2xl font-bold font-mono-tabular ${errorBadgeInfo.cls}`}>
                {displayedEval.errorRate.toFixed(1)}%
              </span>
              <span className={`text-xs font-semibold ${errorBadgeInfo.cls}`}>
                {errorBadgeInfo.label}
              </span>
            </div>
          </div>
          <AlertCircle className={`w-5 h-5 opacity-75 ${errorBadgeInfo.cls}`} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">সঠিকতা (%)</p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                {displayedEval.accuracy.toFixed(1)}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {displayedEval.wordsCompleted}/{targetWords.length} শব্দ
              </span>
            </div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600/75 dark:text-emerald-400/75" />
        </div>
      </div>

      {/* Main Typing Workspace OR Result Summary */}
      {status === 'finished' && finalEval ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  activeLesson &&
                  (finalEval.netWpm < effectiveTargetWpm ||
                    finalEval.accuracy < activeLesson.targetAccuracy)
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                    : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-400'
                }`}
              >
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {activeLesson
                    ? finalEval.netWpm >= effectiveTargetWpm &&
                      finalEval.accuracy >= activeLesson.targetAccuracy
                      ? `অভিনন্দন! লেসন ${String(activeLesson.order).padStart(2, '0')} উত্তীর্ণ হয়েছে`
                      : `লেসন ${String(activeLesson.order).padStart(2, '0')} — টার্গেট এখনো পূর্ণ হয়নি`
                    : activeSessionLanguage === 'bn'
                      ? 'বাংলা টাইপিং পরীক্ষার ফলাফল'
                      : 'English Typing Test Result'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeLesson ? (
                    <>
                      আপনার নির্ধারিত টার্গেট: {effectiveTargetWpm} WPM ও {activeLesson.targetAccuracy}% সঠিকতা · আপনার ফলাফল:{' '}
                      <strong>{finalEval.netWpm} WPM</strong> ({finalEval.accuracy.toFixed(1)}%)
                    </>
                  ) : (
                    <>
                      সময়: {toBanglaDigits(lastElapsed)} সেকেন্ড ·{' '}
                      {isSignedIn
                        ? 'ক্লাউড প্রগ্রেসে সংরক্ষিত'
                        : 'ব্রাউজারে সংরক্ষিত · স্থায়ীভাবে সেভ করতে প্রবেশ করুন'}
                    </>
                  )}
                </p>
              </div>
            </div>

            {!isSignedIn && (
              <button
                type="button"
                onClick={onPromptSignIn}
                className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                লগইন করে প্রগ্রেস সেভ করুন
              </button>
            )}
          </div>

          {activeLesson &&
            (finalEval.netWpm < effectiveTargetWpm ||
              finalEval.accuracy < activeLesson.targetAccuracy) && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
                পরবর্তী লেসনে যেতে এই লেসনে কমপক্ষে{' '}
                <strong className="font-mono-tabular">{effectiveTargetWpm} WPM</strong> গতি এবং{' '}
                <strong className="font-mono-tabular">{activeLesson.targetAccuracy}%</strong> সঠিকতা
                অর্জন করতে হবে। আরও একবার অনুশীলন করে টার্গেট পূরণ করুন (অথবা উপরে থেকে টার্গেট গতি পরিবর্তন করতে পারেন)!
              </div>
            )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">নিট গতি (Net WPM)</p>
              <p className="text-3xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400 mt-1">
                {finalEval.netWpm}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                গ্রস গতি: {finalEval.grossWpm} WPM
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">ভুলের হার</p>
              <p
                className={`text-3xl font-bold font-mono-tabular mt-1 ${
                  finalEval.errorRate <= 2
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : finalEval.errorRate <= 6
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                }`}
              >
                {finalEval.errorRate.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                ভুল অক্ষর: {finalEval.errorCount} টি
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">সঠিকতা (Accuracy)</p>
              <p className="text-3xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                {finalEval.accuracy.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                সঠিক অক্ষর: {finalEval.correctChars} টি
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">সম্পন্ন শব্দ</p>
              <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                {finalEval.wordsCompleted}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                সঠিক: {finalEval.correctWordsCount} · ভুল: {finalEval.wrongWordsCount}
              </p>
            </div>
          </div>

          <SessionPlaybackPanel
            targetText={targetText}
            finalTypedText={finalTypedSnapshot}
            totalDurationMs={playbackTotalMs}
            frames={playbackFrames}
            language={activeSessionLanguage}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {(() => {
                const passedCurrentRun = activeLesson
                  ? finalEval.netWpm >= effectiveTargetWpm &&
                    finalEval.accuracy >= activeLesson.targetAccuracy
                  : false;
                const passedPreviously = activeLesson
                  ? sessions.some(
                      (s) =>
                        s.mode === 'lesson' &&
                        s.lessonId === activeLesson.id &&
                        s.wpm >= effectiveTargetWpm &&
                        s.accuracy >= activeLesson.targetAccuracy
                    )
                  : false;
                const canAdvance = passedCurrentRun || passedPreviously;

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => resetSession(duration)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                        activeLesson && !canAdvance
                          ? 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
                          : activeLesson && canAdvance
                            ? 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                            : 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {activeLesson && !canAdvance
                          ? 'টার্গেট পূরণে আবার অনুশীলন করুন'
                          : 'আবার অনুশীলন করুন'}
                      </span>
                    </button>

                    {activeLesson && nextLessonItem && canAdvance && (
                      <button
                        type="button"
                        onClick={() => onSelectLesson(nextLessonItem)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                      >
                        <span>
                          পরবর্তী লেসন ({String(nextLessonItem.order).padStart(2, '0')}/৩০)
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </>
                );
              })()}

              {!activeLesson && !isCustomMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>পরবর্তী অনুচ্ছেদ</span>
                </button>
              )}

              {languageMode === 'bn-en' && combinedStage === 'bn' && !activeLesson && (
                <button
                  type="button"
                  onClick={handleStartCombinedEnglish}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                >
                  <span>ইংরেজি ধাপ শুরু করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {isSignedIn ? (
              <button
                type="button"
                onClick={onGoToProgress}
                className="text-sm font-semibold text-blue-800 dark:text-blue-400 hover:underline"
              >
                প্রতিদিনের প্রগ্রেস দেখুন →
              </button>
            ) : (
              <button
                type="button"
                onClick={onPromptSignIn}
                className="text-sm font-semibold text-blue-800 dark:text-blue-400 hover:underline"
              >
                লগইন করে প্রগ্রেস ও টাইপ শিখুন দেখুন →
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          {/* Thin passage completion indicator */}
          <div className="h-1 bg-slate-100 dark:bg-slate-800 w-full">
            <div
              className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-150"
              style={{ width: `${passageProgressPct}%` }}
            />
          </div>

          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {activeSessionLanguage === 'bn' ? 'বাংলা টাইপিং' : 'English Typing'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {activeLesson
                  ? `${activeLesson.level} · লেসন ${String(activeLesson.order).padStart(2, '0')}`
                  : isCustomMode
                    ? 'কাস্টম অনুচ্ছেদ'
                    : `${currentPassage.category} · ${currentPassage.title}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {status === 'running' || status === 'paused' ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setStatus((prev) => {
                        if (prev === 'running') {
                          pausedAtMsRef.current = performance.now();
                          return 'paused';
                        }
                        if (pausedAtMsRef.current !== null) {
                          totalPausedMsRef.current += performance.now() - pausedAtMsRef.current;
                          pausedAtMsRef.current = null;
                        }
                        return 'running';
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    {status === 'paused' ? (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>চালিয়ে যান</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>বিরতি</span>
                      </>
                    )}
                  </button>
                  {liveEvaluation.totalTypedChars >= 5 && (
                    <button
                      type="button"
                      onClick={() => finishTest()}
                      className="px-2.5 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors"
                    >
                      ফলাফল দেখুন
                    </button>
                  )}
                </>
              ) : null}

              <button
                type="button"
                onClick={() => resetSession(duration)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>রিসেট</span>
              </button>

              {!activeLesson && !isCustomMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>নতুন অনুচ্ছেদ</span>
                </button>
              )}
            </div>
          </div>

          {/* Target Prompt Box */}
          <div
            ref={promptBoxRef}
            onClick={() => textareaRef.current?.focus()}
            className="p-5 sm:p-7 max-h-60 overflow-y-auto border-b border-slate-200 dark:border-slate-800 cursor-text select-none"
          >
            <p className="typing-passage text-xl sm:text-[22px] text-slate-800 dark:text-slate-200 flex flex-wrap gap-x-2.5 gap-y-1">
              {targetWords.map((word, wIdx) => {
                if (wIdx < completedCount) {
                  const typedWord = typedTokens[wIdx] ?? '';
                  const isCorrect = typedWord === word;
                  return (
                    <span
                      key={wIdx}
                      className={
                        isCorrect
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400 underline decoration-red-400/80 decoration-2 underline-offset-4'
                      }
                    >
                      {word}
                    </span>
                  );
                }

                if (wIdx === completedCount) {
                  const expG = splitGraphemes(word);
                  const liveActive =
                    activeSessionLanguage === 'bn' &&
                    preferredInputMode === 'phonetic' &&
                    phoneticBuffer
                      ? transliteratePhoneticWord(phoneticBuffer)
                      : activeToken;
                  const actG = splitGraphemes(liveActive);

                  return (
                    <span
                      key={wIdx}
                      ref={activeWordRef}
                      className="px-1.5 -mx-1 rounded-md bg-blue-50 dark:bg-blue-950/60 ring-1 ring-blue-200 dark:ring-blue-800"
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
                                  : 'text-red-600 dark:text-red-400 underline'
                              }
                            >
                              {g}
                            </span>
                          );
                        }
                        return (
                          <span key={gIdx} className="text-slate-900 dark:text-slate-100 font-medium">
                            {g}
                          </span>
                        );
                      })}
                    </span>
                  );
                }

                return (
                  <span key={wIdx} className="text-slate-500 dark:text-slate-400">
                    {word}
                  </span>
                );
              })}
            </p>
          </div>

          {activeSessionLanguage === 'bn' && preferredInputMode === 'phonetic' && (
            <div className="px-5 py-2 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-blue-900 dark:text-blue-200">
                ফোনেটিক মোড চালু আছে: ইংরেজিতে টাইপ করে স্পেস চাপলে বাংলা শব্দ বসবে (যেমন:{' '}
                <code className="font-mono-tabular font-semibold">bangla</code> →{' '}
                <span className="font-semibold">বাংলা</span>)
              </span>
              {phoneticBuffer && (
                <span className="font-semibold text-blue-800 dark:text-blue-300">
                  প্রিভিউ: {phoneticBuffer} → {transliteratePhoneticWord(phoneticBuffer)}
                </span>
              )}
            </div>
          )}

          <div className="relative p-5 sm:p-6 bg-white dark:bg-slate-950/40">
            {status === 'paused' && (
              <div className="absolute inset-0 z-10 bg-white/90 dark:bg-slate-950/90 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3">
                <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                  পরীক্ষা সাময়িকভাবে বিরতিতে আছে
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (pausedAtMsRef.current !== null) {
                      totalPausedMsRef.current += performance.now() - pausedAtMsRef.current;
                      pausedAtMsRef.current = null;
                    }
                    setStatus('running');
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>আবার শুরু করুন</span>
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={`${typedText}${phoneticBuffer}`}
              onChange={handleTextareaChange}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                setTypedText(e.currentTarget.value);
                recordTextFrame(e.currentTarget.value);
              }}
              disabled={status === 'paused'}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              rows={5}
              placeholder={
                activeSessionLanguage === 'bn'
                  ? preferredInputMode === 'phonetic'
                    ? 'এখানে ইংরেজি অক্ষরে ফোনেটিক বাংলা টাইপ শুরু করুন (যেমন: amra ei)...'
                    : 'এখানে টাইপ শুরু করুন...'
                  : 'Start typing here...'
              }
              className="w-full resize-none bg-transparent text-xl sm:text-[21px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none typing-passage"
            />
          </div>
        </div>
      )}

      {showKeyboard && (
        <VisualKeyboard
          language={activeSessionLanguage}
          highlightChar={nextHighlightChar}
        />
      )}
    </section>
  );
};
