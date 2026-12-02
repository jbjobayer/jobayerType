import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  ChevronDown,
  Clock,
  Edit3,
  FileText,
  Globe,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Target,
  Timer,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { BANGLA_LESSONS_30, ENGLISH_LESSONS_30 } from '../data/lessons';
import { ARABIC_PASSAGES, BANGLA_PASSAGES, ENGLISH_PASSAGES } from '../data/passages';
import {
  DifficultyLevel,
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
import { recordSessionKeyErrors } from '../utils/keyHeatmapStorage';
import { playKeySound } from '../utils/soundEffects';
import {
  evaluateTyping,
  formatClock,
  formatTrimmedNumber,
  getExamWordCountForDuration,
  getTodayDateKey,
  normalizeSpaces,
  splitGraphemes,
  toBanglaDigits,
} from '../utils/typingMetrics';
import { SessionErrorAnalysis } from './SessionErrorAnalysis';
import { TargetSpeedBar } from './TargetSpeedBar';

interface TypingArenaProps {
  activeLesson: LessonItem | null;
  onSelectLesson: (lesson: LessonItem) => void;
  onClearLesson: () => void;
  lessonTargetWpm: number;
  onUpdateLessonTargetWpm: (wpm: number) => void;
  preferredInputMode?: InputMode;
  onChangeInputMode?: (mode: InputMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isSignedIn: boolean;
  learnerDisplayName?: string;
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

const DIFFICULTY_OPTIONS: Array<{ id: DifficultyLevel; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

type FontSizeOption = 'sm' | 'md' | 'lg';
const ARENA_PREFS_KEY = 'bornogoti_arena_prefs_v4';

function loadArenaPrefs(): {
  fontSize: FontSizeOption;
  strictMode: boolean;
  lockBackspace: boolean;
  zenMode: boolean;
  blindExamMode: boolean;
} {
  try {
    const raw = localStorage.getItem(ARENA_PREFS_KEY);
    if (!raw) {
      return {
        fontSize: 'md',
        strictMode: false,
        lockBackspace: false,
        zenMode: false,
        blindExamMode: false,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      fontSize:
        parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md',
      strictMode: Boolean(parsed.strictMode),
      lockBackspace: Boolean(parsed.lockBackspace),
      zenMode: Boolean(parsed.zenMode),
      blindExamMode: Boolean(parsed.blindExamMode),
    };
  } catch {
    return {
      fontSize: 'md',
      strictMode: false,
      lockBackspace: false,
      zenMode: false,
      blindExamMode: false,
    };
  }
}

export const TypingArena: React.FC<TypingArenaProps> = ({
  activeLesson,
  onSelectLesson,
  onClearLesson,
  lessonTargetWpm,
  onUpdateLessonTargetWpm,
  soundEnabled,
  onToggleSound,
  isSignedIn,
  onPromptSignIn,
  onGoToProgress,
  sessions,
  dailyGoalMinutes,
  onSessionComplete,
}) => {
  const initialPrefs = useMemo(() => loadArenaPrefs(), []);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en');
  const [difficultyMode, setDifficultyMode] = useState<DifficultyLevel>('easy');
  const [duration, setDuration] = useState<DurationOption>(60);
  const [passageOffset, setPassageOffset] = useState<number>(0);

  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('নিজের লেখা দিয়ে টাইপিং অনুশীলন');
  const [customDraft, setCustomDraft] = useState('');
  const [customActiveText, setCustomActiveText] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);

  const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);

  const [fontSize, setFontSize] = useState<FontSizeOption>(initialPrefs.fontSize);
  const [strictMode, setStrictMode] = useState<boolean>(initialPrefs.strictMode);
  const [lockBackspace, setLockBackspace] = useState<boolean>(initialPrefs.lockBackspace);
  const [zenMode, setZenMode] = useState<boolean>(initialPrefs.zenMode);
  const [blindExamMode, setBlindExamMode] = useState<boolean>(initialPrefs.blindExamMode);
  const [strictHint, setStrictHint] = useState<string | null>(null);

  const [typedText, setTypedText] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>('idle');
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [finalEval, setFinalEval] = useState<TypingEvaluation | null>(null);
  const [lastElapsed, setLastElapsed] = useState<number>(60);
  const [finalTypedSnapshot, setFinalTypedSnapshot] = useState<string>('');

  const isComposingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);
  const finishingRef = useRef(false);
  const advancedMenuRef = useRef<HTMLDivElement | null>(null);

  const quickStats = useMemo(() => {
    const todayKey = getTodayDateKey();
    const todaySecs = sessions
      .filter((s) => s.dateKey === todayKey)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
    const todayMin = Number((todaySecs / 60).toFixed(1));
    return { todayMin };
  }, [sessions]);

  const activeSessionLanguage: SessionLanguage = useMemo(() => {
    if (activeLesson) return activeLesson.language;
    if (isCustomMode) {
      if (/[\u0980-\u09FF]/.test(customActiveText)) return 'bn';
      if (/[\u0600-\u06FF]/.test(customActiveText)) return 'ar';
      return 'en';
    }
    return languageMode;
  }, [activeLesson, isCustomMode, customActiveText, languageMode]);

  useEffect(() => {
    try {
      localStorage.setItem(
        ARENA_PREFS_KEY,
        JSON.stringify({
          fontSize,
          strictMode,
          lockBackspace,
          zenMode,
          blindExamMode,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [fontSize, strictMode, lockBackspace, zenMode, blindExamMode]);

  useEffect(() => {
    if (!strictHint) return;
    const id = window.setTimeout(() => setStrictHint(null), 1800);
    return () => window.clearTimeout(id);
  }, [strictHint]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (advancedMenuRef.current && !advancedMenuRef.current.contains(e.target as Node)) {
        setShowAdvancedMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      setShowAdvancedMenu(false);
      setShowCustomModal(false);
      setIsCustomMode(false);
    }
  }, [isSignedIn]);

  const activeFontSize: FontSizeOption = isSignedIn ? fontSize : 'md';
  const activeStrictMode = isSignedIn && strictMode;
  const activeLockBackspace = isSignedIn && lockBackspace;
  const activeZenMode = isSignedIn && zenMode;
  const effectiveBlindExam = isSignedIn && !activeLesson && blindExamMode;

  const availablePassages = useMemo(() => {
    const allForLang =
      activeSessionLanguage === 'bn'
        ? BANGLA_PASSAGES
        : activeSessionLanguage === 'ar'
          ? ARABIC_PASSAGES
          : ENGLISH_PASSAGES;
    const filtered = allForLang.filter((p) => p.difficulty === difficultyMode);
    return filtered.length > 0 ? filtered : allForLang;
  }, [activeSessionLanguage, difficultyMode]);

  const currentPassage: PassageItem = useMemo(() => {
    return availablePassages[passageOffset % availablePassages.length];
  }, [availablePassages, passageOffset]);

  const targetText = useMemo(() => {
    if (activeLesson) return activeLesson.text;
    if (isCustomMode && customActiveText.trim()) return normalizeSpaces(customActiveText);

    const timedWordCount = getExamWordCountForDuration(duration);
    const startIdx = passageOffset % availablePassages.length;
    const collected: string[] = [];
    let offset = 0;

    while (collected.length < timedWordCount && offset < availablePassages.length * 10) {
      const p = availablePassages[(startIdx + offset) % availablePassages.length];
      collected.push(...normalizeSpaces(p.text).split(' ').filter(Boolean));
      offset += 1;
    }

    return collected.slice(0, timedWordCount).join(' ');
  }, [activeLesson, isCustomMode, customActiveText, duration, passageOffset, availablePassages]);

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
      setStrictHint(null);
      setFinalTypedSnapshot('');
      setTypedText('');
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

      const finalTyped = explicitTyped ?? typedText;
      const elapsed = Math.max(1, duration - timeLeft);
      const evaluation = evaluateTyping(targetText, finalTyped, elapsed, {
        alignWords: effectiveBlindExam,
      });

      if (isSignedIn && evaluation.totalTypedChars >= 5) {
        recordSessionKeyErrors(targetText, finalTyped);
      }

      setFinalTypedSnapshot(finalTyped);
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
      duration,
      timeLeft,
      targetText,
      effectiveBlindExam,
      soundEnabled,
      onSessionComplete,
      activeSessionLanguage,
      activeLesson,
      isCustomMode,
      currentPassage.id,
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
    if (effectiveBlindExam) return;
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
  }, [typedText, effectiveBlindExam]);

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

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (status === 'finished' || status === 'paused') return;
    const rawVal = e.target.value;

    if (activeLockBackspace && rawVal.length < typedText.length) {
      setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
      return;
    }

    if (status === 'idle' && rawVal.length > 0) {
      setStatus('running');
    }

    if (
      activeStrictMode &&
      !effectiveBlindExam &&
      !isComposingRef.current &&
      rawVal.length > typedText.length &&
      /[\s\n]$/.test(rawVal)
    ) {
      const candidateTokens = rawVal.trimStart().split(/\s+/).filter(Boolean);
      const justTypedWord = candidateTokens[completedCount] ?? '';
      const expectedWord = targetWords[completedCount];
      if (expectedWord && justTypedWord !== expectedWord) {
        setStrictHint(`সঠিক শব্দ "${expectedWord}" লিখে তারপর স্পেস চাপুন`);
        if (soundEnabled) playKeySound('error');
        return;
      }
    }

    setTypedText(rawVal);
    if (soundEnabled && rawVal.length > typedText.length) {
      playKeySound('click');
    }

    if (!isComposingRef.current && !effectiveBlindExam) {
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

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      resetSession(duration);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && liveEvaluation.charsWithSpaces >= 5) {
      e.preventDefault();
      finishTest();
    }
  };

  const handleLanguageChange = (mode: LanguageMode) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setLanguageMode(mode);
    setPassageOffset(0);
    resetSession(duration);
  };

  const handleDifficultyChange = (level: DifficultyLevel) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setDifficultyMode(level);
    setPassageOffset(0);
    resetSession(duration);
  };

  const handleDurationChange = (secs: DurationOption) => {
    setDuration(secs);
    resetSession(secs);
  };

  const handleStartPrimaryAction = () => {
    if (status === 'running') {
      setStatus('paused');
      return;
    }
    if (status === 'paused') {
      setStatus('running');
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (status === 'finished') {
      resetSession(duration);
      setStatus('running');
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setStatus('running');
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleNextPassage = () => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setPassageOffset((prev) => (prev + 1) % availablePassages.length);
    resetSession(duration);
  };

  const handleSelectPassage = (index: number) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setPassageOffset(index);
    resetSession(duration);
  };

  const handleApplyCustomText = () => {
    const cleaned = normalizeSpaces(customDraft);
    if (cleaned.length < 10) return;
    if (activeLesson) onClearLesson();
    setCustomActiveText(cleaned);
    setCustomTitle('নিজের লেখা দিয়ে টাইপিং অনুশীলন');
    setIsCustomMode(true);
    setShowCustomModal(false);
    resetSession(duration);
  };

  const handleStartWeakKeyDrill = (drillText: string) => {
    const cleaned = normalizeSpaces(drillText);
    if (!cleaned) return;
    if (activeLesson) onClearLesson();
    setCustomActiveText(cleaned);
    setCustomTitle('দুর্বল অক্ষর ফোকাস মিনি-ড্রিল');
    setIsCustomMode(true);
    setShowCustomModal(false);
    resetSession(duration);
  };

  const displayedEval = status === 'finished' && finalEval ? finalEval : liveEvaluation;
  const hideLiveStats = effectiveBlindExam && status !== 'finished';

  const effectiveTargetWpm = activeLesson
    ? lessonTargetWpm > 0
      ? lessonTargetWpm
      : activeLesson.targetWpm
    : 0;

  const fontTextClass =
    activeFontSize === 'sm'
      ? 'text-lg leading-relaxed'
      : activeFontSize === 'lg'
        ? 'text-2xl sm:text-[25px] leading-relaxed'
        : 'text-xl sm:text-[22px] leading-relaxed';

  const isZenActive = activeZenMode && status !== 'finished';

  const durationSummaryLabel =
    DURATION_OPTIONS.find((d) => d.seconds === duration)?.label ?? '১ মিনিট';

  const languageSummaryLabel =
    activeSessionLanguage === 'bn'
      ? 'বাংলা'
      : activeSessionLanguage === 'ar'
        ? 'আরবি'
        : 'English';

  const difficultySummaryLabel =
    DIFFICULTY_OPTIONS.find((d) => d.id === difficultyMode)?.label ?? 'Easy';

  const isRtl = activeSessionLanguage === 'ar';

  return (
    <section className="space-y-6">
      {/* Lesson Target Speed Bar when practicing a guided lesson */}
      {activeLesson && !isZenActive && (
        <TargetSpeedBar
          lessonTargetWpm={lessonTargetWpm}
          onUpdateLessonTargetWpm={onUpdateLessonTargetWpm}
          activeLessonDefaultWpm={activeLesson.targetWpm}
          activeLessonOrder={activeLesson.order}
          activeLessonAccuracy={activeLesson.targetAccuracy}
        />
      )}

      {/* Compact Centered Hero Section */}
      {!isZenActive && (
        <div className="text-center pt-1 pb-1 space-y-2.5 max-w-2xl mx-auto">
          {isSignedIn && (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-xs font-medium text-amber-800 dark:text-amber-300">
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
              <span>
                Daily Challenge: Improve Your Typing Skills
                {quickStats.todayMin > 0
                  ? ` · আজ ${toBanglaDigits(quickStats.todayMin)}/${toBanglaDigits(dailyGoalMinutes)} মি.`
                  : ''}
              </span>
            </div>
          )}

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Master the <span className="text-blue-600 dark:text-blue-400">Art</span> of Typing
          </h1>

          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 leading-relaxed">
            Test your speed and precision with a clean and focused typing experience.
          </p>

          {(activeLesson || isCustomMode) && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>
                {activeLesson
                  ? `${activeLesson.language === 'bn' ? 'বাংলা কোর্স' : 'English Course'} · লেসন ${String(activeLesson.order).padStart(2, '0')}: ${activeLesson.title}`
                  : customTitle}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  if (activeLesson) onClearLesson();
                  setIsCustomMode(false);
                  resetSession(duration);
                }}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                স্বাভাবিক টেস্টে ফিরুন
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact Settings Bar (Single horizontal row on Desktop, expandable on Mobile) */}
      <div className="space-y-3">
        {/* Desktop Toolbar */}
        <div className="hidden md:flex items-center justify-center gap-3">
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-[0_2px_12px_rgba(15,23,42,0.04)] divide-x divide-slate-200 dark:divide-slate-800">
            {/* 1. Language Selector: English (default), বাংলা, আরবি */}
            <div className="relative flex items-center px-3.5 h-11">
              <Globe className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="ভাষা নির্বাচন"
                value={activeLesson ? activeLesson.language : languageMode}
                onChange={(e) => handleLanguageChange(e.target.value as LanguageMode)}
                className="appearance-none bg-transparent pr-6 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="en" className="bg-white dark:bg-slate-900">
                  English
                </option>
                <option value="bn" className="bg-white dark:bg-slate-900">
                  বাংলা
                </option>
                <option value="ar" className="bg-white dark:bg-slate-900">
                  আরবি (العربية)
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 2. Typing Mode (3 levels): Easy, Medium, Hard */}
            <div className="relative flex items-center px-3.5 h-11">
              <Target className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="টাইপিং মোড"
                value={difficultyMode}
                onChange={(e) => handleDifficultyChange(e.target.value as DifficultyLevel)}
                className="appearance-none bg-transparent pr-6 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-white dark:bg-slate-900">
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 3. Duration Selector */}
            <div className={`relative flex items-center px-3.5 h-11 ${!isSignedIn ? 'rounded-r-xl' : ''}`}>
              <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="সময় নির্ধারণ"
                value={duration}
                onChange={(e) => handleDurationChange(Number(e.target.value) as DurationOption)}
                className="appearance-none bg-transparent pr-6 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option
                    key={opt.seconds}
                    value={opt.seconds}
                    className="bg-white dark:bg-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 4. Advanced Settings Popover Trigger (Logged-in users only) */}
            {isSignedIn && (
              <div className="relative" ref={advancedMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowAdvancedMenu((v) => !v)}
                  aria-expanded={showAdvancedMenu}
                  aria-haspopup="dialog"
                  className={`h-11 px-4 inline-flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 rounded-r-xl ${
                    showAdvancedMenu || strictMode || lockBackspace || zenMode || blindExamMode || isCustomMode
                      ? 'text-blue-600 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>সেটিংস</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      showAdvancedMenu ? 'rotate-180' : ''
                    }`}
                  />
                </button>

              {showAdvancedMenu && (
                <div
                  role="dialog"
                  aria-label="অ্যাডভান্সড সেটিংস"
                  className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-4 z-40 space-y-4 text-left"
                >
                  {/* Font Size */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      লেখার সাইজ (Customization)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      {(
                        [
                          { id: 'sm', label: 'ছোট' },
                          { id: 'md', label: 'মাঝারি' },
                          { id: 'lg', label: 'বড়' },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => setFontSize(sz.id)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            fontSize === sz.id
                              ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Behavior Toggles */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      অনুশীলন নিয়ন্ত্রণ
                    </p>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        হিন্টস ছাড়া পরীক্ষা মোড
                      </span>
                      <input
                        type="checkbox"
                        checked={blindExamMode}
                        onChange={(e) => {
                          setBlindExamMode(e.target.checked);
                          resetSession(duration);
                        }}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        নিখুঁত মোড (সঠিক করে এগোন)
                      </span>
                      <input
                        type="checkbox"
                        checked={strictMode}
                        onChange={(e) => setStrictMode(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        ব্যাকস্পেস লক (Exam)
                      </span>
                      <input
                        type="checkbox"
                        checked={lockBackspace}
                        onChange={(e) => setLockBackspace(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        ফোকাস (Zen) মোড
                      </span>
                      <input
                        type="checkbox"
                        checked={zenMode}
                        onChange={(e) => setZenMode(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>
                  </div>

                  {/* Sound & Custom Text */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>টাইপিং সাউন্ড চালু রাখুন</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={soundEnabled}
                        onChange={onToggleSound}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>

                    {!activeLesson && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAdvancedMenu(false);
                          setShowCustomModal(true);
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>নিজের লেখা দিয়ে অনুশীলন</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              </div>
            )}
          </div>

          {/* 5. Prominent Blue Primary Action Button */}
          <button
            type="button"
            onClick={handleStartPrimaryAction}
            className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
          >
            {status === 'running' ? (
              <>
                <Pause className="w-4 h-4 fill-white/20" />
                <span>বিরতি</span>
              </>
            ) : status === 'paused' ? (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>চালিয়ে যান</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>শুরু করুন</span>
              </>
            )}
          </button>
        </div>

        {/* Mobile Expandable Settings Bar */}
        <div className="md:hidden space-y-2.5">
          <div className="flex items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 shadow-xs">
            <button
              type="button"
              onClick={() => setMobileSettingsOpen((v) => !v)}
              aria-expanded={mobileSettingsOpen}
              className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">
                  {languageSummaryLabel} · {difficultySummaryLabel} · {durationSummaryLabel}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  mobileSettingsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleStartPrimaryAction}
              className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
            >
              {status === 'running' ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>বিরতি</span>
                </>
              ) : status === 'paused' ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>চালিয়ে যান</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>শুরু করুন</span>
                </>
              )}
            </button>
          </div>

          {mobileSettingsOpen && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3.5 shadow-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    ভাষা
                  </span>
                  <select
                    value={activeLesson ? activeLesson.language : languageMode}
                    onChange={(e) => handleLanguageChange(e.target.value as LanguageMode)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="en">English</option>
                    <option value="bn">বাংলা</option>
                    <option value="ar">আরবি (العربية)</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    টাইপিং মোড
                  </span>
                  <select
                    value={difficultyMode}
                    onChange={(e) => handleDifficultyChange(e.target.value as DifficultyLevel)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    সময়
                  </span>
                  <select
                    value={duration}
                    onChange={(e) => handleDurationChange(Number(e.target.value) as DurationOption)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.seconds} value={opt.seconds}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {isSignedIn ? (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">সাইজ:</span>
                    {(
                      [
                        { id: 'sm', label: 'ছোট' },
                        { id: 'md', label: 'মাঝারি' },
                        { id: 'lg', label: 'বড়' },
                      ] as const
                    ).map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => setFontSize(sz.id)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                          fontSize === sz.id
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBlindExamMode((v) => !v);
                        resetSession(duration);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        blindExamMode
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      হিন্টস ছাড়া পরীক্ষা
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrictMode((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        strictMode
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      নিখুঁত মোড
                    </button>
                    <button
                      type="button"
                      onClick={() => setLockBackspace((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        lockBackspace
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      ব্যাকস্পেস লক
                    </button>
                    <button
                      type="button"
                      onClick={onToggleSound}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        soundEnabled
                          ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {soundEnabled ? 'সাউন্ড চালু' : 'সাউন্ড বন্ধ'}
                    </button>
                    {!activeLesson && (
                      <button
                        type="button"
                        onClick={() => setShowCustomModal((v) => !v)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        নিজের লেখা
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    সেটিংস, কাস্টম লেখা ও প্রগ্রেস সুবিধা পেতে লগইন করুন
                  </span>
                  <button
                    type="button"
                    onClick={onPromptSignIn}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white shrink-0"
                  >
                    লগইন
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Custom Passage Drawer (Logged-in only) */}
      {isSignedIn && showCustomModal && (
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              নিজের অনুশীলনের লেখা পেস্ট করুন (ইংরেজি, বাংলা বা আরবি)
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomModal(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              বন্ধ করুন
            </button>
          </div>
          <textarea
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            rows={3}
            placeholder="এখানে কমপক্ষে ১০ অক্ষরের যেকোনো অনুচ্ছেদ লিখুন বা পেস্ট করুন..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleApplyCustomText}
              disabled={normalizeSpaces(customDraft).length < 10}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              এই লেখা দিয়ে শুরু করুন
            </button>
          </div>
        </div>
      )}

      {/* 4 Compact Performance Statistic Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* 1. Speed (WPM) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-500 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 fill-amber-500" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Speed</p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                {hideLiveStats ? '—' : displayedEval.netWpm}
              </span>
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">WPM</span>
            </div>
          </div>
        </div>

        {/* 2. Accuracy (%) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Accuracy</p>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
              {hideLiveStats ? '—' : `${formatTrimmedNumber(displayedEval.accuracy, 1)}%`}
            </p>
          </div>
        </div>

        {/* 3. Time */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p
              className={`text-2xl font-bold font-mono-tabular mt-0.5 ${
                timeLeft <= 10 && status === 'running'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatClock(timeLeft)}
            </p>
          </div>
        </div>

        {/* 4. Mistakes */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-500 flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mistakes</p>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
              {hideLiveStats ? '—' : displayedEval.errorCount}
            </p>
          </div>
        </div>
      </div>

      {/* Main Typing Workspace OR Final Result Summary */}
      {status === 'finished' && finalEval ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-[0_2px_16px_rgba(15,23,42,0.04)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  activeLesson &&
                  (finalEval.netWpm < effectiveTargetWpm ||
                    finalEval.accuracy < activeLesson.targetAccuracy)
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                    : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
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
                      : activeSessionLanguage === 'ar'
                        ? 'আরবি টাইপিং পরীক্ষার ফলাফল'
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
                      মোড: {difficultySummaryLabel} · সময়: {toBanglaDigits(lastElapsed)} সেকেন্ড · CPM:{' '}
                      {finalEval.cpm}
                      {isSignedIn
                        ? activeSessionLanguage !== 'ar'
                          ? ' · ক্লাউড প্রগ্রেসে সংরক্ষিত'
                          : ' · ব্রাউজারে সংরক্ষিত'
                        : ' · লগইন না করায় সংরক্ষিত হয়নি'}
                    </>
                  )}
                </p>
              </div>
            </div>

            {!isSignedIn && (
              <button
                type="button"
                onClick={onPromptSignIn}
                className="self-start sm:self-auto px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                লগইন করে সব সুবিধা নিন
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
                অর্জন করতে হবে। আরও একবার অনুশীলন করে টার্গেট পূরণ করুন!
              </div>
            )}

          {activeLesson ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">নিট গতি (Net WPM)</p>
                <p className="text-3xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400 mt-1">
                  {finalEval.netWpm}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  স্পেসসহ: {formatTrimmedNumber(finalEval.wpmWithSpaces, 1)} · ছাড়া:{' '}
                  {formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট ভুল (কয়টা ভুল)</p>
                <p
                  className={`text-3xl font-bold font-mono-tabular mt-1 ${
                    finalEval.wrongWordsCount === 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {toBanglaDigits(finalEval.wrongWordsCount)} শব্দ
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  ভুল অক্ষর: {toBanglaDigits(finalEval.errorCount)} টি
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">ভুলের হার (%)</p>
                <p
                  className={`text-3xl font-bold font-mono-tabular mt-1 ${
                    finalEval.errorRate <= 2
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : finalEval.errorRate <= 6
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {finalEval.errorRate.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  সঠিকতা: {finalEval.accuracy.toFixed(1)}%
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">সম্পন্ন ও সঠিক শব্দ</p>
                <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                  {toBanglaDigits(finalEval.wordsCompleted)}
                  <span className="text-base font-medium text-slate-500 dark:text-slate-400">
                    /{toBanglaDigits(targetWords.length)}
                  </span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  সঠিক শব্দ: {toBanglaDigits(finalEval.correctWordsCount)} টি
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60">
                <p className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                  গতি · Character With Space
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400 mt-1">
                  {formatTrimmedNumber(finalEval.wpmWithSpaces, 1)}{' '}
                  <span className="text-sm font-semibold">WPM</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-mono-tabular">
                  {toBanglaDigits(finalEval.charsWithSpaces)} ÷ ৫ ={' '}
                  {formatTrimmedNumber(finalEval.wordsBy5WithSpaces, 1)} ওয়ার্ড ÷{' '}
                  {formatTrimmedNumber(lastElapsed / 60, 1)} মি.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  গতি · Character Without Space
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
                  {formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)}{' '}
                  <span className="text-sm font-semibold">WPM</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  {toBanglaDigits(finalEval.charsWithoutSpaces)} ÷ ৫ ={' '}
                  {formatTrimmedNumber(finalEval.wordsBy5WithoutSpaces, 1)} ওয়ার্ড ÷{' '}
                  {formatTrimmedNumber(lastElapsed / 60, 1)} মি.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট ভুল (কয়টা ভুল)</p>
                <p
                  className={`text-3xl font-bold font-mono-tabular mt-1 ${
                    finalEval.wrongWordsCount === 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {toBanglaDigits(finalEval.wrongWordsCount)} শব্দ
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  ভুল অক্ষর: {toBanglaDigits(finalEval.errorCount)} টি · নিট: {finalEval.netWpm} WPM
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">ভুলের হার (%)</p>
                <p
                  className={`text-3xl font-bold font-mono-tabular mt-1 ${
                    finalEval.errorRate <= 2
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : finalEval.errorRate <= 6
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {finalEval.errorRate.toFixed(1)}%
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  সঠিকতা: {finalEval.accuracy.toFixed(1)}% · শব্দ:{' '}
                  {toBanglaDigits(finalEval.actualWordCount)}/{toBanglaDigits(targetWords.length)}
                </p>
              </div>
            </div>
          )}

          {isSignedIn ? (
            <>
              {/* Word Count Statistics & 5-Char Breakdown */}
              <div className="border-t border-b border-slate-200 dark:border-slate-800 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Word Count Statistics ও গতি হিসাব (৫ ক্যারেক্টার = ১ ওয়ার্ড)
                  </h3>
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    অতিক্রান্ত সময়: {formatTrimmedNumber(lastElapsed / 60, 2)} মিনিট (
                    {toBanglaDigits(lastElapsed)} সে.) · {finalEval.cpm} CPM
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                    <span className="text-slate-600 dark:text-slate-300">
                      Characters (with spaces) · স্পেসসহ ক্যারেক্টার
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {toBanglaDigits(finalEval.charsWithSpaces)} টি →{' '}
                      {formatTrimmedNumber(finalEval.wordsBy5WithSpaces, 1)} ওয়ার্ড (
                      <span className="text-blue-600 dark:text-blue-400">
                        {formatTrimmedNumber(finalEval.wpmWithSpaces, 1)} WPM
                      </span>
                      )
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80">
                    <span className="text-slate-600 dark:text-slate-300">
                      Characters (no spaces) · স্পেস ছাড়া ক্যারেক্টার
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {toBanglaDigits(finalEval.charsWithoutSpaces)} টি →{' '}
                      {formatTrimmedNumber(finalEval.wordsBy5WithoutSpaces, 1)} ওয়ার্ড (
                      <span className="text-blue-600 dark:text-blue-400">
                        {formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)} WPM
                      </span>
                      )
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80 md:border-b-0">
                    <span className="text-slate-600 dark:text-slate-300">
                      Words · প্রকৃত টাইপ করা শব্দ
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {toBanglaDigits(finalEval.actualWordCount)} টি (সঠিক:{' '}
                      {toBanglaDigits(finalEval.correctWordsCount)}, ভুল:{' '}
                      {toBanglaDigits(finalEval.wrongWordsCount)})
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-600 dark:text-slate-300">Lines · লাইন সংখ্যা</span>
                    <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {toBanglaDigits(finalEval.lineCount)} লাইন · নিট গতি: {finalEval.netWpm} WPM
                    </span>
                  </div>
                </div>
              </div>

              <SessionErrorAnalysis
                targetText={targetText}
                finalTypedText={finalTypedSnapshot}
                language={activeSessionLanguage}
                alignWords={effectiveBlindExam}
                onStartWeakKeyDrill={handleStartWeakKeyDrill}
              />
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Lock className="w-4 h-4" />
                </span>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    সকল সুযোগ-সুবিধা লগইন করার পর পাবেন
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    বিস্তারিত ভুল বিশ্লেষণ, দুর্বল অক্ষর ড্রিল, ৩০+৩০ লেসন কোর্স, লিডারবোর্ড, কাস্টম লেখা, অ্যাডভান্সড সেটিংস এবং প্রগ্রেস ইতিহাস দেখতে লগইন করুন।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onPromptSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                লগইন করুন
              </button>
            </div>
          )}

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
                        activeLesson && canAdvance
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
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
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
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

              {isSignedIn && !activeLesson && !isCustomMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>পরবর্তী অনুচ্ছেদ</span>
                </button>
              )}
            </div>

            {isSignedIn && (
              <button
                type="button"
                onClick={onGoToProgress}
                className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                প্রতিদিনের প্রগ্রেস ও ইতিহাস দেখুন →
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Large, Clean Typing Passage Workspace Card */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-[0_2px_16px_rgba(15,23,42,0.04)]">
          {/* Thin Passage Progress Line (hidden in blind exam mode) */}
          {!effectiveBlindExam && (
            <div className="h-[3px] bg-slate-100 dark:bg-slate-800 w-full">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-150"
                style={{ width: `${passageProgressPct}%` }}
              />
            </div>
          )}

          {/* Passage Card Header */}
          <div className="px-5 sm:px-7 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Typing Passage
              </h2>
              {isSignedIn && !activeLesson && !isCustomMode && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <select
                    aria-label="অনুশীলনের বিষয় বেছে নিন"
                    value={passageOffset % availablePassages.length}
                    onChange={(e) => handleSelectPassage(Number(e.target.value))}
                    className="bg-transparent text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white focus:outline-none cursor-pointer max-w-[200px] sm:max-w-xs truncate"
                  >
                    {availablePassages.map((p, idx) => (
                      <option key={p.id} value={idx} className="bg-white dark:bg-slate-900">
                        {p.category} · {p.title}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              {(status === 'running' || status === 'paused') &&
                liveEvaluation.charsWithSpaces >= 5 && (
                  <button
                    type="button"
                    onClick={() => finishTest()}
                    className="px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-md transition-colors whitespace-nowrap"
                  >
                    ফলাফল দেখুন
                  </button>
                )}

              <span className="text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
                {activeSessionLanguage === 'bn'
                  ? `বাংলা · ${difficultySummaryLabel}`
                  : activeSessionLanguage === 'ar'
                    ? `আরবি · ${difficultySummaryLabel}`
                    : `English · ${difficultySummaryLabel}`}
              </span>

              {isSignedIn && !activeLesson && !isCustomMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  title="অনুচ্ছেদ পরিবর্তন করুন"
                  aria-label="অনুচ্ছেদ পরিবর্তন করুন"
                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {strictHint && (
            <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300">
              {strictHint}
            </div>
          )}

          {/* Passage Display Area */}
          <div
            ref={promptBoxRef}
            dir={isRtl ? 'rtl' : 'ltr'}
            onClick={() => textareaRef.current?.focus()}
            className={`px-6 py-6 sm:px-8 sm:py-7 ${
              effectiveBlindExam ? 'max-h-72' : 'max-h-60'
            } overflow-y-auto cursor-text select-none`}
          >
            {effectiveBlindExam ? (
              <p
                className={`typing-passage ${fontTextClass} text-slate-800 dark:text-slate-200 leading-relaxed`}
              >
                {targetWords.join(' ')}
              </p>
            ) : (
              <p
                className={`typing-passage ${fontTextClass} text-slate-800 dark:text-slate-200 flex flex-wrap gap-x-2.5 gap-y-1.5`}
              >
                {targetWords.map((word, wIdx) => {
                  if (wIdx < completedCount) {
                    const typedWord = typedTokens[wIdx] ?? '';
                    const isCorrect = typedWord === word;
                    return (
                      <span
                        key={wIdx}
                        className={
                          isCorrect
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400 underline decoration-red-400/80 decoration-2 underline-offset-4'
                        }
                      >
                        {word}
                      </span>
                    );
                  }

                  if (wIdx === completedCount) {
                    const expG = splitGraphemes(word);
                    const actG = splitGraphemes(activeToken);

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
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400 underline'
                                }
                              >
                                {g}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={gIdx}
                              className="text-slate-900 dark:text-slate-100 font-medium"
                            >
                              {g}
                            </span>
                          );
                        })}
                      </span>
                    );
                  }

                  return (
                    <span key={wIdx} className="text-slate-700 dark:text-slate-300">
                      {word}
                    </span>
                  );
                })}
              </p>
            )}
          </div>

          {/* Typing Input Area */}
          <div className="relative px-6 pb-6 sm:px-8 sm:pb-7">
            {status === 'paused' && (
              <div className="absolute inset-x-6 sm:inset-x-8 top-0 bottom-6 sm:bottom-7 z-10 rounded-xl bg-white/95 dark:bg-slate-950/95 backdrop-blur-[2px] border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  পরীক্ষা সাময়িকভাবে বিরতিতে আছে
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('running');
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>আবার শুরু করুন</span>
                </button>
              </div>
            )}

            <div className="rounded-xl border-2 border-slate-200 dark:border-slate-700 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-600/10 bg-white dark:bg-slate-950/60 transition-all p-4">
              <textarea
                ref={textareaRef}
                dir={isRtl ? 'rtl' : 'ltr'}
                value={typedText}
                onChange={handleTextareaChange}
                onKeyDown={handleTextareaKeyDown}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  setTypedText(e.currentTarget.value);
                }}
                disabled={status === 'paused'}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                rows={4}
                placeholder={
                  activeSessionLanguage === 'bn'
                    ? 'এখানে টাইপ করুন...'
                    : activeSessionLanguage === 'ar'
                      ? 'اكتب هنا...'
                      : 'Type here...'
                }
                className={`w-full resize-none bg-transparent ${fontTextClass} text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none typing-passage`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Minimal Test Controls Below Typing Workspace */}
      {status !== 'finished' && (
        <div className="flex justify-center pt-1">
          <div className="inline-flex flex-wrap items-center justify-center gap-3 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_2px_10px_rgba(15,23,42,0.03)] text-xs">
            <button
              type="button"
              onClick={() => resetSession(duration)}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart Test</span>
            </button>

            <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:inline-block" aria-hidden="true" />

            <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
              <kbd className="font-mono-tabular px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                Esc
              </kbd>{' '}
              রিসেট
            </span>

            <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:inline-block" aria-hidden="true" />

            <span className="text-slate-500 dark:text-slate-400">
              Tip: টাইপ করার সময় সঠিক বানান বজায় রাখুন
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
