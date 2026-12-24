import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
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
  TrendingUp,
  Volume2,
  VolumeX,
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
import { downloadExamCertificatePng } from '../utils/examCertificate';
import {
  buildExamResultEntry,
  clearAllExamResults,
  deleteExamResult,
  ExamResultEntry,
  ExamSpaceMode,
  getExamPassStatus,
  loadExamResults,
  normalizeExamParagraphs,
  saveExamResult,
} from '../utils/examResultsStorage';
import { BccRulesModal } from './BccRulesModal';
import { ExamContentModal } from './ExamContentModal';
import { ExamResultsView } from './ExamResultsView';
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
  userId?: string;
  isExamView?: boolean;
  learnerDisplayName?: string;
  onPromptSignIn: () => void;
  onGoToProgress: () => void;
  sessions: TypingSessionRecord[];
  dailyGoalMinutes: number;
  onTypingActiveChange?: (active: boolean) => void;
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
  { seconds: 180, label: '৩ মিনিট' },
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
const SEEN_PASSAGES_KEY = 'besttype_seen_passages_v1';

function getPassagesForPool(
  language: SessionLanguage,
  difficulty: DifficultyLevel,
  prioritizeExam = false
): PassageItem[] {
  const allForLang =
    language === 'bn'
      ? BANGLA_PASSAGES
      : language === 'ar'
        ? ARABIC_PASSAGES
        : ENGLISH_PASSAGES;
  if (prioritizeExam) {
    const examItems = allForLang.filter((p) => p.isExamSet);
    const generalItems = allForLang.filter((p) => !p.isExamSet);
    return [...examItems, ...generalItems];
  }
  const filtered = allForLang.filter((p) => p.difficulty === difficulty);
  return filtered.length > 0 ? filtered : allForLang;
}

function loadSeenPassageIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_PASSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeenPassageIds(ids: string[]) {
  try {
    localStorage.setItem(SEEN_PASSAGES_KEY, JSON.stringify(ids.slice(-120)));
  } catch {
    // Ignore storage errors
  }
}

function pickUnseenPassageIndex(
  passages: PassageItem[],
  excludeIndex?: number,
  preferExamOnly = false
): number {
  if (passages.length <= 1) return 0;
  const allItems = passages.map((p, idx) => ({ id: p.id, idx, isExam: Boolean(p.isExamSet) }));
  const seen = loadSeenPassageIds();

  let candidates = allItems.filter((item) => item.idx !== excludeIndex && !seen.includes(item.id));
  if (preferExamOnly) {
    const unseenExam = candidates.filter((item) => item.isExam);
    if (unseenExam.length > 0) {
      candidates = unseenExam;
    }
  }

  let nextSeen = seen;
  if (candidates.length === 0) {
    const poolIds = new Set(allItems.map((p) => p.id));
    nextSeen = seen.filter((id) => !poolIds.has(id));
    candidates = allItems.filter((item) => item.idx !== excludeIndex);
    if (candidates.length === 0) {
      candidates = allItems;
    }
  }

  const picked =
    candidates[Math.floor(Math.random() * candidates.length)] ??
    { id: passages[0].id, idx: 0 };

  saveSeenPassageIds([...nextSeen, picked.id]);
  return picked.idx;
}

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
  userId,
  isExamView = false,
  learnerDisplayName = 'শিক্ষার্থী',
  onPromptSignIn,
  onGoToProgress,
  sessions,
  dailyGoalMinutes,
  onTypingActiveChange,
  onSessionComplete,
}) => {
  const initialPrefs = useMemo(() => loadArenaPrefs(), []);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en');
  const [difficultyMode, setDifficultyMode] = useState<DifficultyLevel>('easy');
  const [duration, setDuration] = useState<DurationOption>(() => (isExamView ? 180 : 60));
  const [passageOffset, setPassageOffset] = useState<number>(() =>
    pickUnseenPassageIndex(getPassagesForPool('en', 'easy', isExamView), undefined, isExamView)
  );
  const [runSeed, setRunSeed] = useState<number>(() => Math.floor(Math.random() * 1000) + 1);

  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('নিজের লেখা দিয়ে টাইপিং অনুশীলন');
  const [customDraft, setCustomDraft] = useState('');
  const [customActiveText, setCustomActiveText] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showExamContentModal, setShowExamContentModal] = useState(false);
  const [showBccRulesModal, setShowBccRulesModal] = useState(false);

  const [examResults, setExamResults] = useState<ExamResultEntry[]>(() =>
    loadExamResults(userId)
  );
  const [examViewMode, setExamViewMode] = useState<'typing' | 'results'>('typing');
  const [selectedExamResult, setSelectedExamResult] = useState<ExamResultEntry | null>(null);
  const [examSpaceMode, setExamSpaceMode] = useState<ExamSpaceMode>(() => {
    try {
      return localStorage.getItem('besttype_exam_space_mode') === 'with' ? 'with' : 'without';
    } catch {
      return 'without';
    }
  });

  const handleChangeExamSpaceMode = (mode: ExamSpaceMode) => {
    setExamSpaceMode(mode);
    try {
      localStorage.setItem('besttype_exam_space_mode', mode);
    } catch {
      // Ignore storage errors
    }
  };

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
  const [timeLeft, setTimeLeft] = useState<number>(() => (isExamView ? 180 : 60));
  const [finalEval, setFinalEval] = useState<TypingEvaluation | null>(null);
  const [lastElapsed, setLastElapsed] = useState<number>(() => (isExamView ? 180 : 60));

  const isComposingRef = useRef(false);
  const hiddenInputRef = useRef<HTMLTextAreaElement | null>(null);
  const cursorRef = useRef<HTMLSpanElement | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);
  const finishingRef = useRef(false);
  const examFinishTimerRef = useRef<number | null>(null);
  const typingPulseTimerRef = useRef<number | null>(null);
  const advancedMenuRef = useRef<HTMLDivElement | null>(null);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isRecentlyTyping, setIsRecentlyTyping] = useState(false);
  const [showExamCompleteSplash, setShowExamCompleteSplash] = useState(false);
  const [examEmojiBurst, setExamEmojiBurst] = useState<{
    key: number;
    passed: boolean;
  } | null>(null);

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
  const effectiveBlindExam = isSignedIn && !activeLesson && (isExamView || blindExamMode);

  const availablePassages = useMemo(
    () => getPassagesForPool(activeSessionLanguage, difficultyMode, isExamView),
    [activeSessionLanguage, difficultyMode, isExamView]
  );

  const allPassagesForLanguage = useMemo(() => {
    const all =
      activeSessionLanguage === 'bn'
        ? BANGLA_PASSAGES
        : activeSessionLanguage === 'ar'
          ? ARABIC_PASSAGES
          : ENGLISH_PASSAGES;
    const examItems = all.filter((p) => p.isExamSet);
    const generalItems = all.filter((p) => !p.isExamSet);
    return [...examItems, ...generalItems];
  }, [activeSessionLanguage]);

  const currentPassage: PassageItem = useMemo(() => {
    return availablePassages[passageOffset % availablePassages.length];
  }, [availablePassages, passageOffset]);

  const targetText = useMemo(() => {
    if (activeLesson) return activeLesson.text;
    if (isCustomMode && customActiveText.trim()) {
      return isExamView
        ? normalizeExamParagraphs(customActiveText)
        : normalizeSpaces(customActiveText);
    }

    const normalizedSingle = isExamView
      ? normalizeExamParagraphs(currentPassage.text)
      : normalizeSpaces(currentPassage.text);
    const singleWords = normalizeSpaces(currentPassage.text).split(' ').filter(Boolean);
    if (isExamView && duration <= 180 && singleWords.length >= 50) {
      return normalizedSingle;
    }

    const timedWordCount = getExamWordCountForDuration(duration);
    const totalPool = availablePassages.length;
    const startIdx = passageOffset % totalPool;
    const remaining = availablePassages
      .map((_, idx) => idx)
      .filter((idx) => idx !== startIdx);

    // Deterministic permutation of follow-up passages per runSeed so longer tests also stay fresh
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = (runSeed * (i + 3) + i * 7) % (i + 1);
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }

    const sequence = [startIdx, ...remaining];
    const collected: string[] = [];
    let offset = 0;

    while (collected.length < timedWordCount && offset < sequence.length * 10) {
      const p = availablePassages[sequence[offset % sequence.length]];
      collected.push(...normalizeSpaces(p.text).split(' ').filter(Boolean));
      offset += 1;
    }

    return collected.slice(0, timedWordCount).join(' ');
  }, [
    activeLesson,
    isCustomMode,
    customActiveText,
    currentPassage,
    isExamView,
    duration,
    passageOffset,
    runSeed,
    availablePassages,
  ]);

  const targetWords = useMemo(
    () => normalizeSpaces(targetText).normalize('NFC').split(' ').filter(Boolean),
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
    () =>
      evaluateTyping(targetText, typedText, elapsedSeconds, {
        alignWords: effectiveBlindExam,
      }),
    [targetText, typedText, elapsedSeconds, effectiveBlindExam]
  );

  useEffect(() => {
    if (status === 'idle') {
      setTimeLeft(duration);
    }
  }, [duration, status]);

  const focusTypingInput = useCallback(() => {
    if (status === 'finished' || status === 'paused') return;
    const el = hiddenInputRef.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
    if (!effectiveBlindExam && !isComposingRef.current) {
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // Ignore selection error on unsupported input states
      }
    }
  }, [status, effectiveBlindExam]);

  useEffect(() => {
    if (status === 'idle' && !showCustomModal) {
      const el = hiddenInputRef.current;
      if (el && document.activeElement !== el && !isComposingRef.current) {
        const id = window.requestAnimationFrame(() => {
          hiddenInputRef.current?.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(id);
      }
    }
  }, [status, showCustomModal, effectiveBlindExam]);

  useEffect(() => {
    return () => {
      if (typingPulseTimerRef.current) {
        window.clearTimeout(typingPulseTimerRef.current);
      }
      if (examFinishTimerRef.current) {
        window.clearTimeout(examFinishTimerRef.current);
      }
    };
  }, []);

  const resetSession = useCallback(
    (newTime?: number, advancePassage = false) => {
      finishingRef.current = false;
      isComposingRef.current = false;
      if (examFinishTimerRef.current) {
        window.clearTimeout(examFinishTimerRef.current);
        examFinishTimerRef.current = null;
      }
      setShowExamCompleteSplash(false);
      setExamEmojiBurst(null);
      if (hiddenInputRef.current) {
        hiddenInputRef.current.value = '';
      }
      setStrictHint(null);
      setTypedText('');
      setStatus('idle');
      setTimeLeft(newTime ?? duration);
      setFinalEval(null);
      setLastElapsed(duration);
      if (advancePassage && !activeLesson && !isCustomMode) {
        setPassageOffset((prev) => pickUnseenPassageIndex(availablePassages, prev, isExamView));
        setRunSeed((s) => s + 1);
      }
      requestAnimationFrame(() => {
        const el = hiddenInputRef.current;
        if (el) {
          el.value = '';
          el.focus({ preventScroll: true });
        }
      });
    },
    [duration, activeLesson, isCustomMode, availablePassages, isExamView]
  );

  useEffect(() => {
    if (activeLesson) {
      setIsCustomMode(false);
      resetSession(duration);
    }
  }, [activeLesson, duration, resetSession]);

  useEffect(() => {
    setExamResults(loadExamResults(userId));
  }, [userId]);

  const prevExamViewRef = useRef(isExamView);
  useEffect(() => {
    if (prevExamViewRef.current !== isExamView) {
      prevExamViewRef.current = isExamView;
      const nextDur: DurationOption = isExamView ? 180 : 60;
      setDuration(nextDur);
      setIsCustomMode(false);
      setShowExamContentModal(false);
      setExamViewMode('typing');
      setSelectedExamResult(null);
      resetSession(nextDur, true);
    }
  }, [isExamView, resetSession]);

  const finishTest = useCallback(
    async (explicitTyped?: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;

      const finalTyped =
        explicitTyped ??
        (effectiveBlindExam && hiddenInputRef.current
          ? hiddenInputRef.current.value
          : typedText);
      const elapsed = Math.max(1, duration - timeLeft);
      const evaluation = evaluateTyping(targetText, finalTyped, elapsed, {
        alignWords: effectiveBlindExam,
      });

      if (isSignedIn && evaluation.totalTypedChars >= 5) {
        recordSessionKeyErrors(targetText, finalTyped);
      }

      setLastElapsed(elapsed);
      setFinalEval(evaluation);
      setStatus('finished');

      if (soundEnabled) {
        playKeySound('complete');
      }

      if (isExamView && evaluation.totalTypedChars >= 5) {
        const entry = buildExamResultEntry({
          language: activeSessionLanguage,
          passageId: isCustomMode ? 'custom-text' : currentPassage.id,
          passageTitle: isCustomMode ? customTitle : currentPassage.title,
          targetText,
          typedText: finalTyped,
          elapsedSeconds: elapsed,
          targetDurationSeconds: duration,
          spaceMode: examSpaceMode,
        });
        const updated = saveExamResult(userId, entry);
        setExamResults(updated);
        setSelectedExamResult(entry);
        setExamViewMode('results');
        setExamEmojiBurst({
          key: Date.now(),
          passed: getExamPassStatus(entry, examSpaceMode),
        });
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
      isSignedIn,
      soundEnabled,
      isExamView,
      activeSessionLanguage,
      isCustomMode,
      currentPassage.id,
      currentPassage.title,
      customTitle,
      examSpaceMode,
      userId,
      onSessionComplete,
      activeLesson,
    ]
  );

  useEffect(() => {
    if (!examEmojiBurst) return;
    const id = window.setTimeout(() => setExamEmojiBurst(null), 3500);
    return () => window.clearTimeout(id);
  }, [examEmojiBurst]);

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
    if (status !== 'running' || timeLeft !== 0) return;

    if (isExamView && examViewMode === 'typing') {
      if (showExamCompleteSplash || finishingRef.current) return;
      const finalSnapshot = hiddenInputRef.current?.value ?? typedText;
      if (soundEnabled) {
        playKeySound('complete');
      }
      setShowExamCompleteSplash(true);
      examFinishTimerRef.current = window.setTimeout(() => {
        examFinishTimerRef.current = null;
        setShowExamCompleteSplash(false);
        finishTest(finalSnapshot);
      }, 1250);
      return;
    }

    finishTest();
  }, [
    status,
    timeLeft,
    isExamView,
    examViewMode,
    showExamCompleteSplash,
    typedText,
    soundEnabled,
    finishTest,
  ]);

  useEffect(() => {
    const active = !isExamView && status === 'running';
    onTypingActiveChange?.(active);
  }, [isExamView, status, onTypingActiveChange]);

  useEffect(() => {
    return () => {
      onTypingActiveChange?.(false);
    };
  }, [onTypingActiveChange]);

  useEffect(() => {
    if (effectiveBlindExam) return;
    const boxEl = promptBoxRef.current;
    if (!boxEl) return;
    if (!typedText) {
      boxEl.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const targetEl = cursorRef.current || activeWordRef.current;
    if (targetEl && boxEl.scrollHeight > boxEl.clientHeight + 2) {
      const boxRect = boxEl.getBoundingClientRect();
      const elRect = targetEl.getBoundingClientRect();
      const relativeTop = elRect.top - boxRect.top + boxEl.scrollTop;
      const lineHeight = elRect.height || boxEl.clientHeight / 3;
      const targetScroll = !isExamView
        ? Math.max(0, relativeTop - lineHeight)
        : Math.max(0, relativeTop - boxEl.clientHeight * 0.35);
      if (
        (!isExamView && Math.abs(boxEl.scrollTop - targetScroll) > lineHeight * 0.45) ||
        elRect.bottom > boxRect.bottom - 12 ||
        elRect.top < boxRect.top + 8
      ) {
        boxEl.scrollTo({
          top: targetScroll,
          behavior: 'smooth',
        });
      }
    }
  }, [typedText, effectiveBlindExam, isExamView]);

  const { completedCount, typedTokens, activeToken } = useMemo(() => {
    const displayTyped = typedText.normalize('NFC');
    const endsWithSpace = /\s$/.test(displayTyped);
    const tokens = displayTyped.trimStart().split(/\s+/).filter(Boolean);
    const completed = endsWithSpace ? tokens.length : Math.max(0, tokens.length - 1);
    const active = !endsWithSpace && tokens.length > 0 ? tokens[tokens.length - 1] : '';
    return { completedCount: completed, typedTokens: tokens, activeToken: active };
  }, [typedText]);

  const passageProgressPct = useMemo(() => {
    if (targetWords.length === 0) return 0;
    return Math.min(100, Math.round((completedCount / targetWords.length) * 100));
  }, [completedCount, targetWords.length]);

  const pulseTypingCaret = useCallback(() => {
    setIsRecentlyTyping(true);
    if (typingPulseTimerRef.current) {
      window.clearTimeout(typingPulseTimerRef.current);
    }
    typingPulseTimerRef.current = window.setTimeout(() => {
      setIsRecentlyTyping(false);
    }, 550);
  }, []);

  const commitTypedValue = useCallback(
    (nextVal: string, addedChars: boolean, inputEl?: HTMLTextAreaElement | null) => {
      if (status === 'finished' || status === 'paused' || showExamCompleteSplash) return;

      if (activeLockBackspace && nextVal.length < typedText.length) {
        setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
        if (inputEl && inputEl.value !== typedText) {
          inputEl.value = typedText;
        }
        return;
      }

      if (!effectiveBlindExam && !typedText && /^\s+$/.test(nextVal)) {
        if (inputEl) inputEl.value = '';
        return;
      }

      if (!effectiveBlindExam && addedChars && /\s$/.test(typedText) && /\s{2,}$/.test(nextVal)) {
        if (inputEl && inputEl.value !== typedText) {
          inputEl.value = typedText;
        }
        return;
      }

      if (status === 'idle' && nextVal.length > 0) {
        setStatus('running');
      }

      if (
        activeStrictMode &&
        !effectiveBlindExam &&
        addedChars &&
        /[\s\n]$/.test(nextVal)
      ) {
        const candidateTokens = nextVal.normalize('NFC').trimStart().split(/\s+/).filter(Boolean);
        const justTypedWord = candidateTokens[completedCount] ?? '';
        const expectedWord = targetWords[completedCount];
        if (expectedWord && justTypedWord !== expectedWord) {
          setStrictHint(`সঠিক শব্দ "${expectedWord}" লিখে তারপর স্পেস চাপুন`);
          if (soundEnabled) playKeySound('error');
          if (inputEl && inputEl.value !== typedText) {
            inputEl.value = typedText;
          }
          return;
        }
      }

      pulseTypingCaret();
      setTypedText(nextVal);
      if (soundEnabled && addedChars) {
        playKeySound('click');
      }

      if (!effectiveBlindExam) {
        const normalizedForEnd = nextVal.normalize('NFC');
        const endsWithSpace = /\s$/.test(normalizedForEnd);
        const tokens = normalizedForEnd.trimStart().split(/\s+/).filter(Boolean);
        const lastTarget = targetWords[targetWords.length - 1] ?? '';
        if (
          tokens.length >= targetWords.length &&
          (endsWithSpace || tokens[targetWords.length - 1] === lastTarget)
        ) {
          finishTest(normalizedForEnd);
        }
      }
    },
    [
      status,
      showExamCompleteSplash,
      activeLockBackspace,
      typedText,
      activeStrictMode,
      effectiveBlindExam,
      completedCount,
      targetWords,
      soundEnabled,
      pulseTypingCaret,
      finishTest,
    ]
  );

  const handleBeforeInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const nativeEvent = e.nativeEvent as InputEvent;
    if (
      activeLockBackspace &&
      !isComposingRef.current &&
      nativeEvent.inputType &&
      nativeEvent.inputType.startsWith('delete')
    ) {
      e.preventDefault();
      setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
    }
  };

  const handleHiddenInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (status === 'finished' || status === 'paused' || showExamCompleteSplash) return;
    const el = e.currentTarget;
    const rawVal = el.value;

    if (isComposingRef.current) {
      if (activeLockBackspace && rawVal.length < typedText.length) {
        setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
        return;
      }
      if (status === 'idle' && rawVal.length > 0) {
        setStatus('running');
      }
      pulseTypingCaret();
      setTypedText(rawVal);
      return;
    }

    commitTypedValue(rawVal, rawVal.length > typedText.length, el);
  };

  const handleHiddenKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showExamCompleteSplash) {
      e.preventDefault();
      return;
    }
    const nativeKeyEvent = e.nativeEvent as KeyboardEvent;
    if (nativeKeyEvent.isComposing || e.key === 'Process' || e.keyCode === 229) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      resetSession(duration, true);
      return;
    }
    if (!isExamView && e.key === 'Tab') {
      e.preventDefault();
      resetSession(duration, true);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && liveEvaluation.charsWithSpaces >= 5) {
      e.preventDefault();
      finishTest();
      return;
    }
    if (activeLockBackspace && (e.key === 'Backspace' || e.key === 'Delete')) {
      e.preventDefault();
      setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
      return;
    }
    if (!effectiveBlindExam && e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      return;
    }
    if (
      !effectiveBlindExam &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
    ) {
      e.preventDefault();
    }
  };

  const handleLanguageChange = (mode: LanguageMode) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setLanguageMode(mode);
    setPassageOffset(
      pickUnseenPassageIndex(getPassagesForPool(mode, difficultyMode, isExamView), undefined, isExamView)
    );
    setRunSeed((s) => s + 1);
    resetSession(duration);
  };

  const handleDifficultyChange = (level: DifficultyLevel) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setDifficultyMode(level);
    setPassageOffset(
      pickUnseenPassageIndex(getPassagesForPool(languageMode, level, isExamView), undefined, isExamView)
    );
    setRunSeed((s) => s + 1);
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
      requestAnimationFrame(() => hiddenInputRef.current?.focus({ preventScroll: true }));
      return;
    }
    if (status === 'finished') {
      resetSession(duration, true);
      setStatus('running');
      requestAnimationFrame(() => hiddenInputRef.current?.focus({ preventScroll: true }));
      return;
    }
    setStatus('running');
    requestAnimationFrame(() => hiddenInputRef.current?.focus({ preventScroll: true }));
  };

  const handleNextPassage = () => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setPassageOffset((prev) => pickUnseenPassageIndex(availablePassages, prev, isExamView));
    setRunSeed((s) => s + 1);
    resetSession(duration);
  };

  const handleSelectPassage = (index: number) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setPassageOffset(index);
    resetSession(duration);
  };

  const handleSelectExamPassage = (passage: PassageItem) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setLanguageMode(passage.language);
    setDifficultyMode(passage.difficulty);
    const pool = getPassagesForPool(passage.language, passage.difficulty, true);
    const foundIndex = pool.findIndex((p) => p.id === passage.id);
    setPassageOffset(foundIndex >= 0 ? foundIndex : 0);
    resetSession(duration);
  };

  const handleApplyCustomText = (overrideText?: string) => {
    const rawSource = typeof overrideText === 'string' ? overrideText : customDraft;
    const cleaned = isExamView
      ? normalizeExamParagraphs(rawSource)
      : normalizeSpaces(rawSource);
    if (normalizeSpaces(cleaned).length < 10) return;
    if (activeLesson) onClearLesson();
    setCustomActiveText(cleaned);
    setCustomTitle(
      isExamView ? 'নিজের পরীক্ষার প্রশ্ন (Custom Content)' : 'নিজের লেখা দিয়ে টাইপিং অনুশীলন'
    );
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
      ? 'text-xl sm:text-[22px] leading-[1.85]'
      : activeFontSize === 'lg'
        ? 'text-[26px] sm:text-[30px] leading-[1.95]'
        : 'text-2xl sm:text-[26px] leading-[1.9]';

  // Adaptive compact typography for longer tests (2/5/10 min) so the entire passage displays at once without scrolling
  const isLongDuration = !activeLesson && !isCustomMode && duration >= 300;
  const adaptivePassageTextClass =
    !activeLesson && !isCustomMode
      ? duration >= 600 || targetWords.length > 220
        ? 'text-[13px] sm:text-[14px] leading-[1.52]'
        : duration >= 300 || targetWords.length > 100
          ? 'text-[14px] sm:text-[15px] leading-[1.58]'
          : duration >= 120 || targetWords.length > 55
            ? 'text-[17px] sm:text-[19px] leading-[1.76]'
            : fontTextClass
      : fontTextClass;

  const adaptivePadClass =
    !activeLesson && !isCustomMode && duration >= 300
      ? 'px-5 py-3.5 sm:px-7 sm:py-4'
      : effectiveBlindExam
        ? 'px-6 py-5 sm:px-8 sm:py-6'
        : 'px-6 py-7 sm:px-10 sm:py-9';

  const adaptiveWordGapClass =
    !activeLesson && !isCustomMode && duration >= 600
      ? 'gap-x-1.5 gap-y-1'
      : !activeLesson && !isCustomMode && duration >= 300
        ? 'gap-x-1.5 gap-y-1'
        : 'gap-x-3 gap-y-2.5';

  const isZenActive = activeZenMode && status !== 'finished';
  const isHomeTypingActive = !isExamView && status === 'running';
  const hideHomeChrome = isZenActive || isHomeTypingActive;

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

  const handleDownloadExamCard = useCallback(() => {
    if (!finalEval) return;
    const bnSessions = sessions.filter((s) => s.language === 'bn');
    const enSessions = sessions.filter((s) => s.language === 'en');
    const bestBn = bnSessions.reduce(
      (best, cur) => (cur.wpm > best.wpm ? cur : best),
      { wpm: 0, accuracy: 0 }
    );
    const bestEn = enSessions.reduce(
      (best, cur) => (cur.wpm > best.wpm ? cur : best),
      { wpm: 0, accuracy: 0 }
    );
    const bnWpm = activeSessionLanguage === 'bn' ? finalEval.netWpm : bestBn.wpm;
    const bnAcc = activeSessionLanguage === 'bn' ? finalEval.accuracy : bestBn.accuracy;
    const enWpm = activeSessionLanguage === 'en' ? finalEval.netWpm : bestEn.wpm;
    const enAcc = activeSessionLanguage === 'en' ? finalEval.accuracy : bestEn.accuracy;
    const passed =
      activeSessionLanguage === 'bn'
        ? bnWpm >= 20 && bnAcc >= 85
        : enWpm >= 30 && enAcc >= 85;

    downloadExamCertificatePng({
      candidateName: learnerDisplayName,
      bnWpm,
      bnAccuracy: bnAcc,
      enWpm,
      enAccuracy: enAcc,
      passed,
      dateLabel: new Date().toLocaleDateString('bn-BD'),
    });
  }, [finalEval, sessions, activeSessionLanguage, learnerDisplayName]);

  const examPassageTextClass =
    activeFontSize === 'sm'
      ? 'text-[16px] sm:text-[17px] leading-[1.8]'
      : activeFontSize === 'lg'
        ? 'text-[21px] sm:text-[23px] leading-[1.9]'
        : 'text-[18px] sm:text-[20px] leading-[1.85]';

  const homeFontTextClass =
    activeFontSize === 'sm'
      ? 'text-[22px] sm:text-[28px] lg:text-[34px] leading-[1.68]'
      : activeFontSize === 'lg'
        ? 'text-[28px] sm:text-[36px] lg:text-[46px] leading-[1.64]'
        : 'text-[24px] sm:text-[32px] lg:text-[42px] leading-[1.68]';

  const homePassageTextClass = homeFontTextClass;

  return (
    <section
      className={
        isExamView
          ? 'space-y-4'
          : `home-anek-font max-w-[1180px] mx-auto flex flex-col ${
              isHomeTypingActive ? 'justify-center min-h-[72vh] gap-8' : 'gap-7 sm:gap-9 pt-4 sm:pt-10 pb-10'
            }`
      }
    >
      {/* Lesson Target Speed Bar when practicing a guided lesson */}
      {activeLesson && !hideHomeChrome && (
        <TargetSpeedBar
          lessonTargetWpm={lessonTargetWpm}
          onUpdateLessonTargetWpm={onUpdateLessonTargetWpm}
          activeLessonDefaultWpm={activeLesson.targetWpm}
          activeLessonOrder={activeLesson.order}
          activeLessonAccuracy={activeLesson.targetAccuracy}
        />
      )}

      {/* Centered Home Heading (46px desktop, hidden while typing) */}
      {!hideHomeChrome && !isExamView && (
        <div className="text-center max-w-4xl mx-auto space-y-2.5">
          <h1 className="text-[28px] sm:text-[38px] lg:text-[46px] font-bold tracking-tight text-[#e8eefc] leading-[1.2] text-balance">
            সরকারি চাকরির টাইপিং পরীক্ষার প্রস্তুতি
          </h1>

          {(activeLesson || isCustomMode) && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-sm text-[#aab8d6]">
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
                className="font-semibold text-[#8fd3ff] hover:underline"
              >
                স্বাভাবিক টেস্টে ফিরুন
              </button>
            </div>
          )}
        </div>
      )}

      {/* One Inline Row: সময়, গতি, নির্ভুলতা, ভুল (no cards, no icons) */}
      {!isExamView && status !== 'finished' && (
        <div
          aria-label="লাইভ টাইপিং পরিসংখ্যান"
          className="flex flex-wrap items-baseline justify-center gap-x-7 sm:gap-x-10 gap-y-2 text-[17px] sm:text-[21px] tabular-nums"
        >
          <span className="whitespace-nowrap">
            <span className="text-[#8fd3ff]">সময়</span>{' '}
            <strong
              className={`font-bold ${
                timeLeft <= 10 && status === 'running' ? 'text-[#ff6b6b]' : 'text-[#e8eefc]'
              }`}
            >
              {toBanglaDigits(formatClock(timeLeft))}
            </strong>
          </span>

          <span className="whitespace-nowrap">
            <span className="text-[#8fd3ff]">গতি</span>{' '}
            <strong className="font-bold text-[#e8eefc]">
              {hideLiveStats ? '—' : `${toBanglaDigits(displayedEval.netWpm)} WPM`}
            </strong>
          </span>

          <span className="whitespace-nowrap">
            <span className="text-[#8fd3ff]">নির্ভুলতা</span>{' '}
            <strong className="font-bold text-[#e8eefc]">
              {hideLiveStats ? '—' : `${toBanglaDigits(formatTrimmedNumber(displayedEval.accuracy, 1))}%`}
            </strong>
          </span>

          <span className="whitespace-nowrap">
            <span className="text-[#8fd3ff]">ভুল</span>{' '}
            <strong
              className={`font-bold ${
                !hideLiveStats && displayedEval.errorCount > 0 ? 'text-[#ff6b6b]' : 'text-[#e8eefc]'
              }`}
            >
              {hideLiveStats ? '—' : toBanglaDigits(displayedEval.errorCount)}
            </strong>
          </span>
        </div>
      )}

      {/* Custom Passage Drawer (Logged-in only) */}
      {isSignedIn && showCustomModal && (
        <div
          className={
            isExamView
              ? 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs'
              : 'bg-[#142342] border border-white/12 rounded-xl p-4 sm:p-5 space-y-3 max-w-3xl mx-auto w-full'
          }
        >
          <div className="flex items-center justify-between">
            <h2
              className={`text-sm font-semibold ${
                isExamView ? 'text-slate-900 dark:text-slate-100' : 'text-[#e8eefc]'
              }`}
            >
              নিজের অনুশীলনের লেখা পেস্ট করুন (ইংরেজি, বাংলা বা আরবি)
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomModal(false)}
              className={`text-xs font-medium ${
                isExamView
                  ? 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  : 'text-[#e8eefc]/60 hover:text-[#8fd3ff]'
              }`}
            >
              বন্ধ করুন
            </button>
          </div>
          <textarea
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            rows={3}
            placeholder="এখানে কমপক্ষে ১০ অক্ষরের যেকোনো অনুচ্ছেদ লিখুন বা পেস্ট করুন..."
            className={
              isExamView
                ? 'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600'
                : 'w-full rounded-lg border border-white/15 bg-[#0f1b33] p-3 text-sm text-[#e8eefc] placeholder:text-[#e8eefc]/35 focus:outline-none focus:border-[#8fd3ff]'
            }
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleApplyCustomText()}
              disabled={normalizeSpaces(customDraft).length < 10}
              className={
                isExamView
                  ? 'px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors'
                  : 'px-4 py-2 text-xs font-semibold text-[#0f1b33] bg-[#8fd3ff] hover:bg-[#a8deff] disabled:opacity-45 rounded-lg transition-colors'
              }
            >
              এই লেখা দিয়ে শুরু করুন
            </button>
          </div>
        </div>
      )}

      {/* Main Typing Workspace OR Exam Results View OR Final Result Showcase */}
      {isExamView && examViewMode === 'results' ? (
        <ExamResultsView
          results={examResults}
          selectedResult={selectedExamResult}
          spaceMode={examSpaceMode}
          onChangeSpaceMode={handleChangeExamSpaceMode}
          onSelectResult={setSelectedExamResult}
          onDeleteResult={(id) => {
            const next = deleteExamResult(userId, id);
            setExamResults(next);
            if (selectedExamResult?.id === id) {
              setSelectedExamResult(null);
            }
          }}
          onDeleteAllResults={() => {
            clearAllExamResults(userId);
            setExamResults([]);
            setSelectedExamResult(null);
          }}
          onBackToExam={() => {
            setSelectedExamResult(null);
            setExamEmojiBurst(null);
            setExamViewMode('typing');
            resetSession(duration, status === 'finished' || typedText.trim().length > 0);
          }}
          onDownloadResultCard={(entry) => {
            const bnList = examResults.filter((r) => r.language === 'bn');
            const enList = examResults.filter((r) => r.language === 'en');
            const bestBn = bnList.reduce(
              (best, cur) => {
                const curWpm =
                  examSpaceMode === 'with' ? cur.wpmWithSpaces : cur.wpmWithoutSpaces;
                return curWpm > best.wpm
                  ? { wpm: Math.round(curWpm), accuracy: cur.accuracyPct }
                  : best;
              },
              { wpm: 0, accuracy: 0 }
            );
            const bestEn = enList.reduce(
              (best, cur) => {
                const curWpm =
                  examSpaceMode === 'with' ? cur.wpmWithSpaces : cur.wpmWithoutSpaces;
                return curWpm > best.wpm
                  ? { wpm: Math.round(curWpm), accuracy: cur.accuracyPct }
                  : best;
              },
              { wpm: 0, accuracy: 0 }
            );
            const entryActiveWpm = Math.round(
              examSpaceMode === 'with' ? entry.wpmWithSpaces : entry.wpmWithoutSpaces
            );
            downloadExamCertificatePng({
              candidateName: learnerDisplayName,
              bnWpm: entry.language === 'bn' ? entryActiveWpm : bestBn.wpm,
              bnAccuracy: entry.language === 'bn' ? entry.accuracyPct : bestBn.accuracy,
              enWpm: entry.language === 'en' ? entryActiveWpm : bestEn.wpm,
              enAccuracy: entry.language === 'en' ? entry.accuracyPct : bestEn.accuracy,
              passed: getExamPassStatus(entry, examSpaceMode),
              dateLabel: new Date(entry.createdAtMs).toLocaleDateString('bn-BD'),
              strokeBreakdown: {
                languageLabel:
                  entry.language === 'bn' ? 'বাংলা' : entry.language === 'ar' ? 'আরবি' : 'English',
                elapsedLabel: `${Math.floor(entry.elapsedSeconds / 60)} Min ${entry.elapsedSeconds % 60} Sec`,
                charsWithoutSpaces: entry.charsWithoutSpaces,
                correctCharsWithoutSpaces: entry.correctCharsWithoutSpaces,
                wpmWithoutSpaces: entry.wpmWithoutSpaces,
                charsWithSpaces: entry.charsWithSpaces,
                correctCharsWithSpaces: entry.correctCharsWithSpaces,
                wpmWithSpaces: entry.wpmWithSpaces,
              },
            });
          }}
        />
      ) : status === 'finished' && finalEval ? (
        (() => {
          const priorLangSessions = isSignedIn
            ? sessions.filter(
                (s) =>
                  s.language === activeSessionLanguage &&
                  Date.now() - s.createdAtMs > 4000
              )
            : [];
          const prevBestWpm =
            priorLangSessions.length > 0
              ? Math.max(...priorLangSessions.map((s) => s.wpm))
              : null;
          const isNewPersonalBest =
            prevBestWpm !== null && finalEval.netWpm > prevBestWpm;

          const lessonTargetMissed =
            Boolean(activeLesson) &&
            (finalEval.netWpm < effectiveTargetWpm ||
              finalEval.accuracy < (activeLesson?.targetAccuracy ?? 0));

          const accuracyTierColor =
            finalEval.accuracy >= 95
              ? 'bg-emerald-600 dark:bg-emerald-500'
              : finalEval.accuracy >= 85
                ? 'bg-blue-600 dark:bg-blue-500'
                : 'bg-amber-500';

          const accuracyTextColor =
            finalEval.accuracy >= 95
              ? 'text-emerald-600 dark:text-emerald-400'
              : finalEval.accuracy >= 85
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-amber-600 dark:text-amber-400';

          const performanceSummary =
            finalEval.netWpm >= 50 && finalEval.accuracy >= 96
              ? 'চমৎকার ও পেশাদার মানের গতি'
              : finalEval.netWpm >= 35 && finalEval.accuracy >= 92
                ? 'দক্ষ ও ভারসাম্যপূর্ণ পারফরম্যান্স'
                : finalEval.netWpm >= 20 && finalEval.accuracy >= 85
                  ? 'ভালো অগ্রগতি, গতি আরও বাড়ান'
                  : 'সঠিকতায় মনোযোগ দিয়ে নিয়মিত অনুশীলন করুন';

          return (
            <div className="space-y-6 max-w-4xl mx-auto w-full">
              {/* Top Result Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
                <div className="space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#e8eefc]">
                    {activeLesson
                      ? !lessonTargetMissed
                        ? `অভিনন্দন! লেসন ${String(activeLesson.order).padStart(2, '0')} উত্তীর্ণ`
                        : `লেসন ${String(activeLesson.order).padStart(2, '0')} সম্পন্ন`
                      : activeSessionLanguage === 'bn'
                        ? 'বাংলা টাইপিং ফলাফল'
                        : activeSessionLanguage === 'ar'
                          ? 'আরবি টাইপিং ফলাফল'
                          : 'টাইপিং ফলাফল'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#e8eefc]/60 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {activeLesson ? (
                      <>
                        <span>টার্গেট: {effectiveTargetWpm} WPM</span>
                        <span aria-hidden="true">·</span>
                        <span>সঠিকতা: {activeLesson.targetAccuracy}%</span>
                        <span aria-hidden="true">·</span>
                        <span>সময়: {formatClock(lastElapsed)}</span>
                      </>
                    ) : (
                      <>
                        <span>{languageSummaryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>মোড: {difficultySummaryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>সময়: {formatClock(lastElapsed)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{isSignedIn ? 'ক্লাউডে সংরক্ষিত' : 'অতিথি সেশন (সংরক্ষিত নয়)'}</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center">
                  {!activeLesson && (
                    <span className="text-xs sm:text-sm font-medium text-[#8fd3ff]">
                      {performanceSummary}
                    </span>
                  )}
                  {!isSignedIn && (
                    <button
                      type="button"
                      onClick={onPromptSignIn}
                      className="px-4 py-2 text-xs font-semibold text-[#0f1b33] bg-[#8fd3ff] hover:bg-[#a8deff] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      লগইন করুন
                    </button>
                  )}
                </div>
              </div>

              {lessonTargetMissed && activeLesson && (
                <div className="p-4 rounded-xl bg-amber-400/10 border border-amber-300/25 text-sm text-amber-100">
                  পরবর্তী লেসনে যেতে এই লেসনে কমপক্ষে{' '}
                  <strong className="tabular-nums">{effectiveTargetWpm} WPM</strong> গতি এবং{' '}
                  <strong className="tabular-nums">{activeLesson.targetAccuracy}%</strong> সঠিকতা
                  অর্জন করতে হবে। আরও একবার অনুশীলন করে টার্গেট পূরণ করুন!
                </div>
              )}

              {/* Primary 3 Result Metrics: WPM, নির্ভুলতা, ভুল */}
              <div className="grid grid-cols-3 gap-5 sm:gap-10 py-6 border-b border-white/10">
                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#8fd3ff]">গতি (WPM)</p>
                  <p className="text-4xl sm:text-5xl font-bold tabular-nums text-[#e8eefc] mt-1.5 leading-none">
                    {toBanglaDigits(finalEval.netWpm)}
                  </p>
                  <p className="text-xs text-[#aab8d6] mt-2 tabular-nums">
                    {isNewPersonalBest
                      ? `নতুন রেকর্ড (+${toBanglaDigits(finalEval.netWpm - (prevBestWpm ?? 0))})`
                      : prevBestWpm !== null
                        ? `সর্বোচ্চ: ${toBanglaDigits(prevBestWpm)} WPM`
                        : `গ্রস: ${toBanglaDigits(finalEval.grossWpm)} WPM`}
                  </p>
                </div>

                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#8fd3ff]">নির্ভুলতা</p>
                  <p className="text-4xl sm:text-5xl font-bold tabular-nums text-white mt-1.5 leading-none">
                    {toBanglaDigits(formatTrimmedNumber(finalEval.accuracy, 1))}%
                  </p>
                  <p className="text-xs text-[#aab8d6] mt-2 tabular-nums">
                    ভুলের হার: {toBanglaDigits(finalEval.errorRate.toFixed(1))}%
                  </p>
                </div>

                <div>
                  <p className="text-xs sm:text-sm font-medium text-[#8fd3ff]">ভুল</p>
                  <p
                    className={`text-4xl sm:text-5xl font-bold tabular-nums mt-1.5 leading-none ${
                      finalEval.errorCount > 0 ? 'text-[#ff6b6b]' : 'text-[#e8eefc]'
                    }`}
                  >
                    {toBanglaDigits(finalEval.errorCount)}
                  </p>
                  <p className="text-xs text-[#aab8d6] mt-2 tabular-nums">
                    ভুল শব্দ: {toBanglaDigits(finalEval.wrongWordsCount)} টি
                  </p>
                </div>
              </div>

              {/* Quiet Sub-Metrics including Without Space / With Space */}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs sm:text-sm text-[#aab8d6] tabular-nums">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Without Space: <strong className="text-[#e8eefc]">{formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)} WPM</strong>
                  </span>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <span>
                    With Space: <strong className="text-[#e8eefc]">{formatTrimmedNumber(finalEval.wpmWithSpaces, 1)} WPM</strong>
                  </span>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <span>
                    সঠিক শব্দ: <strong className="text-white">{toBanglaDigits(finalEval.correctWordsCount)} টি</strong>
                  </span>
                </div>
                <span>
                  সময়: <strong className="text-white">{toBanglaDigits(formatClock(lastElapsed))}</strong>
                </span>
              </div>

              {!isSignedIn && (
                <div className="rounded-xl border border-white/12 bg-[#142342] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#e8eefc]">
                      সকল সুযোগ-সুবিধা লগইন করার পর পাবেন
                    </p>
                    <p className="text-xs text-[#e8eefc]/60 leading-relaxed">
                      ৩০+৩০ লেসন কোর্স, লিডারবোর্ড, কাস্টম লেখা, অ্যাডভান্সড সেটিংস এবং প্রগ্রেস ইতিহাস দেখতে লগইন করুন।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onPromptSignIn}
                    className="px-4 py-2 text-xs font-semibold text-[#0f1b33] bg-[#8fd3ff] hover:bg-[#a8deff] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    লগইন করুন
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-3">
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
                          onClick={() => resetSession(duration, true)}
                          className="px-7 py-3 text-sm sm:text-base font-semibold rounded-xl bg-[#8fd3ff] hover:bg-[#a8deff] text-[#0f1b33] transition-colors"
                        >
                          {activeLesson && !canAdvance
                            ? 'টার্গেট পূরণে আবার অনুশীলন করুন'
                            : 'আবার শুরু করুন'}
                        </button>

                        {activeLesson && nextLessonItem && canAdvance && (
                          <button
                            type="button"
                            onClick={() => onSelectLesson(nextLessonItem)}
                            className="px-5 py-3 text-sm font-semibold rounded-xl border border-[#8fd3ff]/50 text-[#8fd3ff] hover:bg-[#8fd3ff]/10 transition-colors"
                          >
                            পরবর্তী লেসন ({String(nextLessonItem.order).padStart(2, '0')}/৩০)
                          </button>
                        )}
                      </>
                    );
                  })()}

                  {isSignedIn && !activeLesson && !isCustomMode && (
                    <button
                      type="button"
                      onClick={handleNextPassage}
                      className="px-4 py-3 text-sm font-medium text-[#e8eefc]/80 hover:text-[#8fd3ff] transition-colors"
                    >
                      পরবর্তী অনুচ্ছেদ
                    </button>
                  )}
                </div>

                {isSignedIn && (
                  <button
                    type="button"
                    onClick={onGoToProgress}
                    className="text-sm font-semibold text-[#8fd3ff] hover:underline"
                  >
                    প্রগ্রেস ও ইতিহাস দেখুন →
                  </button>
                )}
              </div>
            </div>
          );
        })()
      ) : isExamView ? (
        /* TypingBD-Style Clean, Full-Wide Exam Workspace */
        <div className="w-full max-w-none space-y-4">
          {/* Compact Top Exam Settings Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'en', label: 'English' },
                    { id: 'bn', label: 'বাংলা' },
                    { id: 'ar', label: 'আরবি' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLanguageChange(item.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      languageMode === item.id
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <select
                  aria-label="পরীক্ষার সময় নির্ধারণ"
                  value={duration}
                  onChange={(e) => handleDurationChange(Number(e.target.value) as DurationOption)}
                  className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.seconds} value={opt.seconds} className="bg-white dark:bg-slate-900">
                      {opt.label} ({formatClock(opt.seconds)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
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
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      fontSize === sz.id
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setLockBackspace((v) => !v)}
                aria-pressed={lockBackspace}
                className={`h-9 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  lockBackspace
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                ব্যাকস্পেস লক
              </button>

              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'সাউন্ড বন্ধ করুন' : 'সাউন্ড চালু করুন'}
                title={soundEnabled ? 'সাউন্ড চালু' : 'সাউন্ড বন্ধ'}
                className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center transition-colors ${
                  soundEnabled
                    ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <div
                role="group"
                aria-label="রেজাল্ট হিসাবের মাধ্যম"
                className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => handleChangeExamSpaceMode('without')}
                  aria-pressed={examSpaceMode === 'without'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    examSpaceMode === 'without'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Without Space
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeExamSpaceMode('with')}
                  aria-pressed={examSpaceMode === 'with'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    examSpaceMode === 'with'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  With Space
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowBccRulesModal(true)}
                className="h-9 px-3 rounded-lg border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                <span>BCC নিয়ম</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedExamResult(null);
                  setExamViewMode('results');
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Results ({examResults.length})</span>
              </button>
            </div>
          </div>

          {/* Exam Header Row: Upgraded Countdown Timer Card & Right Content Button */}
          {(() => {
            const remainingRatio = duration > 0 ? Math.max(0, Math.min(1, timeLeft / duration)) : 0;
            const remainingPct = Math.round(remainingRatio * 100);
            const elapsedSec = status === 'idle' ? 0 : Math.max(0, duration - timeLeft);
            const isFinalTen = status === 'running' && timeLeft > 0 && timeLeft <= 10;
            const isCaution = status === 'running' && timeLeft > 10 && timeLeft <= 30;
            const ringRadius = 18;
            const ringCirc = 2 * Math.PI * ringRadius;
            const ringOffset = ringCirc * (1 - remainingRatio);

            return (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
                  <div className="flex flex-wrap items-center gap-3.5">
                    {/* Circular Radial Countdown Ring */}
                    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                        <circle
                          cx="22"
                          cy="22"
                          r={ringRadius}
                          fill="none"
                          strokeWidth="3.5"
                          className="stroke-slate-200 dark:stroke-slate-800"
                        />
                        <circle
                          cx="22"
                          cy="22"
                          r={ringRadius}
                          fill="none"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={ringOffset}
                          className={`transition-all duration-700 ease-linear ${
                            isFinalTen
                              ? 'stroke-red-600 dark:stroke-red-500'
                              : isCaution
                                ? 'stroke-amber-500 dark:stroke-amber-400'
                                : status === 'paused'
                                  ? 'stroke-amber-500'
                                  : 'stroke-blue-600 dark:stroke-blue-500'
                          }`}
                        />
                      </svg>
                      <Timer
                        className={`w-4 h-4 absolute ${
                          isFinalTen
                            ? 'text-red-600 dark:text-red-400 animate-pulse'
                            : isCaution
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                        }`}
                      />
                    </div>

                    {/* Digital Countdown Readout & Status */}
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          সময় বাকি:
                        </span>
                        <span
                          className={`font-mono-tabular text-xl sm:text-2xl font-extrabold tracking-tight ${
                            isFinalTen
                              ? 'text-red-600 dark:text-red-400'
                              : isCaution
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatClock(timeLeft)}
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          মিনিট
                        </span>

                        {isFinalTen ? (
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold animate-pulse">
                            শেষ {toBanglaDigits(timeLeft)} সেকেন্ড!
                          </span>
                        ) : status === 'running' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            চলছে
                          </span>
                        ) : status === 'paused' ? (
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            বিরতি চলছে
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            লিখলেই সময় শুরু হবে
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        <span>অতিবাহিত: {formatClock(elapsedSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>মোট: {formatClock(duration)}</span>
                        <span aria-hidden="true">·</span>
                        <span>বাকি: {toBanglaDigits(remainingPct)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(status === 'running' || status === 'paused') && !showExamCompleteSplash && (
                      <button
                        type="button"
                        onClick={handleStartPrimaryAction}
                        className={`px-3 py-2 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          status === 'paused'
                            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                            : 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80'
                        }`}
                      >
                        {status === 'paused' ? (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>চালু করুন</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>বিরতি</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowExamContentModal(true)}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Content</span>
                    </button>
                  </div>
                </div>

                {/* Smooth Countdown Progress Track */}
                <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-linear ${
                      isFinalTen
                        ? 'bg-red-600'
                        : isCaution
                          ? 'bg-amber-500'
                          : status === 'paused'
                            ? 'bg-amber-400'
                            : 'bg-blue-600'
                    }`}
                    style={{ width: `${remainingPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {strictHint && (
            <div className="px-4 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300">
              {strictHint}
            </div>
          )}

          {status === 'finished' && !showExamCompleteSplash && (
            <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                নির্ধারিত সময় সমাপ্ত হয়েছে। ফলাফল সংরক্ষণের জন্য অন্তত কয়েকটি শব্দ টাইপ করা প্রয়োজন।
              </span>
              <button
                type="button"
                onClick={() => resetSession(duration, true)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                আবার শুরু করুন
              </button>
            </div>
          )}

          {/* Top Passage Box: Pure Static Paper Text (Zero highlights, zero error indicators) */}
          <div
            ref={promptBoxRef}
            dir={isRtl ? 'rtl' : 'ltr'}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-5 sm:px-8 sm:py-7 min-h-[220px] sm:min-h-[270px] lg:min-h-[300px] shadow-xs select-none"
          >
            <div
              className={`${
                activeSessionLanguage === 'en'
                  ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                  : activeSessionLanguage === 'bn'
                    ? 'exam-bangla-font'
                    : 'typing-passage'
              } ${examPassageTextClass} text-slate-900 dark:text-slate-100 space-y-3.5`}
            >
              {targetText.split(/\n{2,}/).map((para, pIdx) => (
                <p key={pIdx} className="whitespace-pre-wrap">
                  {para}
                </p>
              ))}
            </div>
          </div>

          {/* Bottom Typing Box: Spacious Uncontrolled Textarea ("Start writing here....") */}
          <div>
            <textarea
              key="exam-typing-box"
              id="exam-typing-input"
              aria-label="পরীক্ষার লেখা এখানে টাইপ করুন"
              ref={hiddenInputRef}
              lang={activeSessionLanguage}
              dir={isRtl ? 'rtl' : 'ltr'}
              rows={7}
              defaultValue=""
              readOnly={status === 'paused' || status === 'finished' || showExamCompleteSplash}
              onBeforeInput={handleBeforeInput}
              onChange={handleHiddenInputChange}
              onKeyDown={handleHiddenKeyDown}
              onPaste={(e) => {
                e.preventDefault();
                setStrictHint('পরীক্ষায় কপি-পেস্ট অনুমোদিত নয় — নিজে টাইপ করুন');
              }}
              onFocus={() => setIsInputFocused(true)}
              onBlur={() => setIsInputFocused(false)}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionUpdate={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const finalComposed = e.currentTarget.value;
                commitTypedValue(
                  finalComposed,
                  finalComposed.length > typedText.length,
                  e.currentTarget
                );
              }}
              placeholder={
                isRtl
                  ? 'ابدأ الكتابة هنا....'
                  : activeSessionLanguage === 'bn'
                    ? 'এখানে লেখা শুরু করুন....'
                    : 'Start writing here....'
              }
              spellCheck={false}
              autoComplete="off"
              className={`w-full min-h-[180px] sm:min-h-[210px] lg:min-h-[240px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-5 py-4 sm:px-8 sm:py-5 ${examPassageTextClass} text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 resize-y ${
                activeSessionLanguage === 'en'
                  ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                  : activeSessionLanguage === 'bn'
                    ? 'exam-bangla-font'
                    : 'typing-passage'
              }`}
            />
          </div>

          {/* Bottom Action Bar: Left Green "Go to Finish" Button & Right Quiet Title + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={showExamCompleteSplash}
                onClick={() => {
                  const currentVal = hiddenInputRef.current?.value ?? typedText;
                  if (currentVal.replace(/\s+/g, '').length < 5) {
                    setStrictHint('ফলাফল দেখতে অন্তত কয়েকটি শব্দ টাইপ করুন');
                    hiddenInputRef.current?.focus({ preventScroll: true });
                    return;
                  }
                  finishTest(currentVal);
                }}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap"
              >
                <span>Go to Finish</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <span className="truncate max-w-[220px] sm:max-w-sm">
                {isCustomMode ? customTitle : currentPassage.title}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => resetSession(duration, false)}
                className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>রিসেট</span>
              </button>
            </div>
          </div>

          {/* Big Center-Screen "সমাপ্ত!" Overlay when Countdown Reaches Zero */}
          {showExamCompleteSplash && (
            <div
              role="status"
              aria-live="assertive"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
            >
              <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-500 dark:border-emerald-400 shadow-[0_25px_80px_rgba(16,185,129,0.38)] px-10 py-8 sm:px-16 sm:py-12 text-center space-y-3 animate-countdown-pop">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8 sm:w-9 sm:h-9" />
                </div>
                <div className="text-5xl sm:text-7xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight exam-bangla-font leading-tight">
                  সমাপ্ত!
                </div>
                <p className="text-sm sm:text-base font-semibold text-slate-600 dark:text-slate-300 exam-bangla-font">
                  নির্ধারিত সময় শেষ হয়েছে — ফলাফল তৈরি হচ্ছে...
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Open, Box-Free Home Typing Passage (left-aligned, 42px desktop, 3 lines auto-scroll) */
        <div className="w-full max-w-[1180px] mx-auto space-y-8 sm:space-y-10">
          {strictHint && (
            <div className="max-w-xl mx-auto text-center text-xs sm:text-sm font-medium text-amber-200">
              {strictHint}
            </div>
          )}

          {/* Open Passage Area */}
          <div className="relative py-1 sm:py-2">
            {status === 'paused' && (
              <div className="absolute inset-0 z-20 bg-[#0f1b33]/92 backdrop-blur-[2px] flex flex-col items-center justify-center gap-4 p-6">
                <p className="text-base font-medium text-[#e8eefc]">
                  অনুশীলন সাময়িকভাবে বিরতিতে আছে
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('running');
                    requestAnimationFrame(() => hiddenInputRef.current?.focus({ preventScroll: true }));
                  }}
                  className="px-7 py-2.5 rounded-md bg-[#8fd3ff] hover:bg-[#a8deff] text-[#0f1b33] text-base font-semibold transition-colors"
                >
                  চালিয়ে যান
                </button>
              </div>
            )}

            {effectiveBlindExam ? (
              <div className="space-y-6">
                <div ref={promptBoxRef} dir={isRtl ? 'rtl' : 'ltr'} className="select-none">
                  <p
                    className={`home-anek-font ${homePassageTextClass} text-[#aab8d6] text-left`}
                  >
                    {targetWords.join(' ')}
                  </p>
                </div>

                <div className="max-w-4xl mx-auto space-y-2.5">
                  <textarea
                    key="exam-input"
                    id="exam-typing-input"
                    ref={hiddenInputRef}
                    lang={activeSessionLanguage}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    rows={4}
                    defaultValue=""
                    onBeforeInput={handleBeforeInput}
                    onChange={handleHiddenInputChange}
                    onKeyDown={handleHiddenKeyDown}
                    onFocus={() => setIsInputFocused(true)}
                    onBlur={() => setIsInputFocused(false)}
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionUpdate={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isComposingRef.current = false;
                      const finalComposed = e.currentTarget.value;
                      commitTypedValue(
                        finalComposed,
                        finalComposed.length > typedText.length,
                        e.currentTarget
                      );
                    }}
                    disabled={status === 'paused'}
                    placeholder={
                      isRtl
                        ? 'اكتب النص المعروض أعلاه هنا...'
                        : activeSessionLanguage === 'bn'
                          ? 'উপরের লেখা দেখে এখানে টাইপ করুন...'
                          : 'Type the passage shown above here...'
                    }
                    spellCheck={false}
                    autoComplete="off"
                    className="home-anek-font w-full rounded-xl border border-white/15 bg-[#142342]/60 px-5 py-4 text-xl sm:text-2xl leading-relaxed text-white placeholder:text-[#aab8d6]/50 focus:outline-none focus:border-[#8fd3ff] resize-none"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Visually hidden uncontrolled Unicode + IME-compatible input capture (text-base prevents mobile auto-zoom) */}
                <textarea
                  key="direct-input"
                  id="direct-typing-input"
                  ref={hiddenInputRef}
                  aria-label="সরাসরি প্যাসেজের ওপর টাইপ করুন"
                  lang={activeSessionLanguage}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  defaultValue=""
                  onBeforeInput={handleBeforeInput}
                  onChange={handleHiddenInputChange}
                  onKeyDown={handleHiddenKeyDown}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => setIsInputFocused(false)}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionUpdate={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={(e) => {
                    isComposingRef.current = false;
                    const finalComposed = e.currentTarget.value;
                    commitTypedValue(
                      finalComposed,
                      finalComposed.length > typedText.length,
                      e.currentTarget
                    );
                  }}
                  disabled={status === 'paused'}
                  spellCheck={false}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  className="absolute top-2 left-2 w-px h-6 text-base opacity-0 pointer-events-none p-0 m-0 border-0 outline-none resize-none overflow-hidden"
                />

                <div
                  ref={promptBoxRef}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  onClick={focusTypingInput}
                  className={`cursor-text select-none overflow-hidden ${homePassageTextClass} max-h-[calc(3*1.68em)]`}
                >
                  <label htmlFor="direct-typing-input" className="block cursor-text">
                    <p
                      className={`${
                        isRtl ? 'typing-passage text-right' : 'home-anek-font text-left'
                      } tracking-[0.005em]`}
                    >
                      {targetWords.map((word, wIdx) => {
                        const expG = splitGraphemes(word);
                        const isLastWord = wIdx === targetWords.length - 1;

                        if (wIdx < completedCount) {
                          const typedWord = typedTokens[wIdx] ?? '';
                          const typG = splitGraphemes(typedWord);
                          const hasWordError = typedWord !== word;
                          const extraG = typG.slice(expG.length);

                          return (
                            <span
                              key={wIdx}
                              className={`inline-block align-baseline ${isLastWord ? '' : 'me-[0.28em]'} ${
                                hasWordError
                                  ? 'underline decoration-[#ff6b6b]/85 decoration-2 underline-offset-[6px]'
                                  : ''
                              }`}
                            >
                              {expG.map((g, gIdx) => {
                                if (gIdx < typG.length) {
                                  const ok = typG[gIdx] === g;
                                  return (
                                    <span
                                      key={gIdx}
                                      className={ok ? 'text-white' : 'text-[#ff6b6b]'}
                                    >
                                      {g}
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    key={gIdx}
                                    className="text-[#ff6b6b] underline decoration-[#ff6b6b]/85 decoration-2 underline-offset-4"
                                  >
                                    {g}
                                  </span>
                                );
                              })}
                              {extraG.map((eg, eIdx) => (
                                <span
                                  key={`ex-${eIdx}`}
                                  className="text-[#ff6b6b] underline decoration-[#ff6b6b]/85"
                                >
                                  {eg}
                                </span>
                              ))}
                            </span>
                          );
                        }

                        if (wIdx === completedCount) {
                          const actG = splitGraphemes(activeToken);
                          const extraActG = actG.slice(expG.length);
                          const cursorAtEndOfWord = actG.length >= expG.length;
                          const showIdleWordUnderline =
                            status === 'idle' &&
                            actG.length === 0 &&
                            activeSessionLanguage === 'bn';
                          const caretClass = `pointer-events-none absolute start-0 top-[0.14em] bottom-[0.14em] w-[3px] rounded-full bg-[#8fd3ff] ${
                            !isInputFocused
                              ? 'opacity-0'
                              : isRecentlyTyping
                                ? 'typing-caret-solid'
                                : 'typing-caret'
                          }`;

                          return (
                            <span
                              key={wIdx}
                              ref={activeWordRef}
                              className={`relative inline-block align-baseline ${
                                isLastWord ? '' : 'me-[0.28em]'
                              } ${
                                showIdleWordUnderline
                                  ? 'underline decoration-[#aab8d6] decoration-[2.5px] underline-offset-[6px]'
                                  : ''
                              }`}
                            >
                              {expG.map((g, gIdx) => {
                                const isCaretHere = gIdx === actG.length;
                                const isTyped = gIdx < actG.length;
                                const ok = isTyped && actG[gIdx] === g;
                                const showIdleGraphemeUnderline =
                                  status === 'idle' &&
                                  !showIdleWordUnderline &&
                                  isCaretHere &&
                                  !isInputFocused;

                                return (
                                  <span key={gIdx} className="relative inline">
                                    {isCaretHere && (
                                      <span ref={cursorRef} aria-hidden="true" className={caretClass} />
                                    )}
                                    <span
                                      className={`${
                                        !isTyped
                                          ? 'text-[#aab8d6]'
                                          : ok
                                            ? 'text-white'
                                            : 'text-[#ff6b6b]'
                                      } ${
                                        showIdleGraphemeUnderline
                                          ? 'underline decoration-[#aab8d6] decoration-[2.5px] underline-offset-[6px]'
                                          : ''
                                      }`}
                                    >
                                      {g}
                                    </span>
                                  </span>
                                );
                              })}
                              {extraActG.map((eg, eIdx) => (
                                <span
                                  key={`act-ex-${eIdx}`}
                                  className="text-[#ff6b6b] underline decoration-[#ff6b6b]/85"
                                >
                                  {eg}
                                </span>
                              ))}
                              {cursorAtEndOfWord && (
                                <span className="relative inline-block w-0 h-[1.05em] align-middle">
                                  <span
                                    ref={cursorRef}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute start-0 top-0 bottom-0 w-[3px] rounded-full bg-[#8fd3ff] ${
                                      !isInputFocused
                                        ? 'opacity-45'
                                        : isRecentlyTyping
                                          ? 'typing-caret-solid'
                                          : 'typing-caret'
                                    }`}
                                  />
                                </span>
                              )}
                            </span>
                          );
                        }

                        return (
                          <span
                            key={wIdx}
                            className={`inline-block align-baseline ${isLastWord ? '' : 'me-[0.28em]'} text-[#aab8d6]`}
                          >
                            {word}
                          </span>
                        );
                      })}
                    </p>
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Primary "শুরু করুন" Button + Quiet Options Row Below It (hidden while typing) */}
          {!isHomeTypingActive ? (
            <div className="flex flex-col items-center gap-5 pt-1">
              <button
                type="button"
                onClick={handleStartPrimaryAction}
                className="min-h-[48px] px-8 py-2.5 rounded-md bg-[#8fd3ff] hover:bg-[#a8deff] text-[#0f1b33] text-base sm:text-[17px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1b33]"
              >
                {status === 'paused' ? 'চালিয়ে যান' : 'শুরু করুন'}
              </button>

              {!isZenActive && (
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#aab8d6]">
                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="ভাষা নির্বাচন"
                      value={activeLesson ? activeLesson.language : languageMode}
                      onChange={(e) => handleLanguageChange(e.target.value as LanguageMode)}
                      className="appearance-none bg-transparent hover:text-[#8fd3ff] pr-4 py-1 font-medium text-[#e8eefc]/90 border-b border-white/15 hover:border-[#8fd3ff]/60 focus:outline-none focus:border-[#8fd3ff] cursor-pointer transition-colors"
                    >
                      <option value="en" className="bg-[#0f1b33] text-[#e8eefc]">
                        English
                      </option>
                      <option value="bn" className="bg-[#0f1b33] text-[#e8eefc]">
                        বাংলা
                      </option>
                      <option value="ar" className="bg-[#0f1b33] text-[#e8eefc]">
                        আরবি (العربية)
                      </option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#8fd3ff]/70 pointer-events-none absolute right-0" />
                  </div>

                  <span className="text-white/20 select-none" aria-hidden="true">·</span>

                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="টাইপিং মোড"
                      value={difficultyMode}
                      onChange={(e) => handleDifficultyChange(e.target.value as DifficultyLevel)}
                      className="appearance-none bg-transparent hover:text-[#8fd3ff] pr-4 py-1 font-medium text-[#e8eefc]/90 border-b border-white/15 hover:border-[#8fd3ff]/60 focus:outline-none focus:border-[#8fd3ff] cursor-pointer transition-colors"
                    >
                      {DIFFICULTY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-[#0f1b33] text-[#e8eefc]">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#8fd3ff]/70 pointer-events-none absolute right-0" />
                  </div>

                  <span className="text-white/20 select-none" aria-hidden="true">·</span>

                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="সময় নির্ধারণ"
                      value={duration}
                      onChange={(e) => handleDurationChange(Number(e.target.value) as DurationOption)}
                      className="appearance-none bg-transparent hover:text-[#8fd3ff] pr-4 py-1 font-medium text-[#e8eefc]/90 border-b border-white/15 hover:border-[#8fd3ff]/60 focus:outline-none focus:border-[#8fd3ff] cursor-pointer transition-colors"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.seconds} value={opt.seconds} className="bg-[#0f1b33] text-[#e8eefc]">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#8fd3ff]/70 pointer-events-none absolute right-0" />
                  </div>

                  {isSignedIn && !activeLesson && !isCustomMode && status !== 'finished' && (
                    <>
                      <span className="text-white/20 select-none" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={handleNextPassage}
                        title="অনুচ্ছেদ পরিবর্তন করুন"
                        className="py-1 font-medium text-[#aab8d6] hover:text-[#8fd3ff] transition-colors whitespace-nowrap"
                      >
                        নতুন লেখা
                      </button>
                    </>
                  )}

                  {isSignedIn && (
                    <>
                      <span className="text-white/20 select-none" aria-hidden="true">·</span>
                      <div className="relative" ref={advancedMenuRef}>
                        <button
                          type="button"
                          onClick={() => setShowAdvancedMenu((v) => !v)}
                          aria-expanded={showAdvancedMenu}
                          aria-haspopup="dialog"
                          className={`py-1 inline-flex items-center gap-1 font-medium transition-colors whitespace-nowrap ${
                            showAdvancedMenu || strictMode || lockBackspace || zenMode || blindExamMode || isCustomMode
                              ? 'text-[#8fd3ff]'
                              : 'text-[#aab8d6] hover:text-[#8fd3ff]'
                          }`}
                        >
                          <span>সেটিংস</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              showAdvancedMenu ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {showAdvancedMenu && (
                          <div
                            role="dialog"
                            aria-label="অ্যাডভান্সড সেটিংস"
                            className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto bottom-full mb-2.5 w-80 bg-[#142342] border border-white/12 rounded-xl shadow-2xl p-4 z-40 space-y-4 text-left text-[#e8eefc]"
                          >
                            {/* Font Size */}
                            <div className="space-y-2">
                              <p className="text-xs font-semibold text-[#aab8d6]">
                                লেখার সাইজ (Customization)
                              </p>
                              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0f1b33] rounded-lg">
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
                                        ? 'bg-[#8fd3ff] text-[#0f1b33]'
                                        : 'text-[#e8eefc]/75 hover:text-white'
                                    }`}
                                  >
                                    {sz.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Passage Selector */}
                            {!activeLesson && !isCustomMode && (
                              <div className="space-y-1.5 pt-2 border-t border-white/10">
                                <label
                                  htmlFor="home-passage-select"
                                  className="text-xs font-semibold text-[#aab8d6] block"
                                >
                                  অনুশীলনের বিষয় বেছে নিন
                                </label>
                                <select
                                  id="home-passage-select"
                                  value={passageOffset % availablePassages.length}
                                  onChange={(e) => handleSelectPassage(Number(e.target.value))}
                                  className="w-full rounded-lg bg-[#0f1b33] border border-white/15 px-2.5 py-2 text-xs text-[#e8eefc] focus:outline-none focus:border-[#8fd3ff]"
                                >
                                  {availablePassages.map((p, idx) => (
                                    <option key={p.id} value={idx} className="bg-[#0f1b33] text-[#e8eefc]">
                                      {p.category} · {p.title}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {/* Behavior Toggles */}
                            <div className="space-y-2 pt-2 border-t border-white/10">
                              <p className="text-xs font-semibold text-[#aab8d6]">
                                অনুশীলন নিয়ন্ত্রণ
                              </p>

                              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                                <span className="text-xs font-medium text-[#e8eefc]/90">
                                  হিন্টস ছাড়া পরীক্ষা মোড
                                </span>
                                <input
                                  type="checkbox"
                                  checked={blindExamMode}
                                  onChange={(e) => {
                                    setBlindExamMode(e.target.checked);
                                    resetSession(duration);
                                  }}
                                  className="w-4 h-4 accent-[#8fd3ff] rounded"
                                />
                              </label>

                              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                                <span className="text-xs font-medium text-[#e8eefc]/90">
                                  নিখুঁত মোড (সঠিক করে এগোন)
                                </span>
                                <input
                                  type="checkbox"
                                  checked={strictMode}
                                  onChange={(e) => setStrictMode(e.target.checked)}
                                  className="w-4 h-4 accent-[#8fd3ff] rounded"
                                />
                              </label>

                              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                                <span className="text-xs font-medium text-[#e8eefc]/90">
                                  ব্যাকস্পেস লক (Exam)
                                </span>
                                <input
                                  type="checkbox"
                                  checked={lockBackspace}
                                  onChange={(e) => setLockBackspace(e.target.checked)}
                                  className="w-4 h-4 accent-[#8fd3ff] rounded"
                                />
                              </label>

                              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                                <span className="text-xs font-medium text-[#e8eefc]/90">
                                  ফোকাস (Zen) মোড
                                </span>
                                <input
                                  type="checkbox"
                                  checked={zenMode}
                                  onChange={(e) => setZenMode(e.target.checked)}
                                  className="w-4 h-4 accent-[#8fd3ff] rounded"
                                />
                              </label>
                            </div>

                            {/* Sound & Custom Text */}
                            <div className="space-y-2 pt-2 border-t border-white/10">
                              <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                                <span className="text-xs font-medium text-[#e8eefc]/90">
                                  টাইপিং সাউন্ড চালু রাখুন
                                </span>
                                <input
                                  type="checkbox"
                                  checked={soundEnabled}
                                  onChange={onToggleSound}
                                  className="w-4 h-4 accent-[#8fd3ff] rounded"
                                />
                              </label>

                              {!activeLesson && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowAdvancedMenu(false);
                                    setShowCustomModal(true);
                                  }}
                                  className="w-full py-2 px-3 rounded-lg bg-[#0f1b33] hover:bg-white/10 border border-white/15 text-xs font-semibold text-[#8fd3ff] transition-colors"
                                >
                                  নিজের লেখা দিয়ে অনুশীলন
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#aab8d6]/70">
              <button
                type="button"
                onClick={() => resetSession(duration, true)}
                className="hover:text-[#8fd3ff] transition-colors"
              >
                Tab রিসেট
              </button>
              <span className="text-white/20" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setStatus('paused')}
                className="hover:text-[#8fd3ff] transition-colors"
              >
                বিরতি
              </button>
              {liveEvaluation.charsWithSpaces >= 5 && (
                <>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => finishTest()}
                    className="text-[#8fd3ff] hover:underline font-medium"
                  >
                    ফলাফল দেখুন
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Content Selector Modal for Exam Mode */}
      {isExamView && (
        <ExamContentModal
          isOpen={showExamContentModal}
          onClose={() => setShowExamContentModal(false)}
          language={activeSessionLanguage}
          onChangeLanguage={handleLanguageChange}
          passages={allPassagesForLanguage}
          selectedPassageId={currentPassage.id}
          isCustomMode={isCustomMode}
          onSelectPassage={handleSelectExamPassage}
          onPickRandomPassage={handleNextPassage}
          onApplyCustomText={(txt) => handleApplyCustomText(txt)}
        />
      )}
      {/* Pass / Fail Falling Emoji Celebration Overlay in Exam Mode (4 emojis) */}
      {isExamView && examEmojiBurst && (
        <div
          key={examEmojiBurst.key}
          aria-hidden="true"
          className="fixed inset-0 z-[70] pointer-events-none overflow-hidden select-none"
        >
          {(examEmojiBurst.passed
            ? [
                { emoji: '❤️', posClass: 'left-[14%] [animation-delay:0ms] [animation-duration:2600ms]' },
                { emoji: '🥳', posClass: 'left-[37%] [animation-delay:200ms] [animation-duration:2950ms]' },
                { emoji: '💖', posClass: 'left-[62%] [animation-delay:110ms] [animation-duration:2750ms]' },
                { emoji: '🎉', posClass: 'left-[82%] [animation-delay:310ms] [animation-duration:3050ms]' },
              ]
            : [
                { emoji: '😢', posClass: 'left-[14%] [animation-delay:0ms] [animation-duration:2700ms]' },
                { emoji: '😭', posClass: 'left-[37%] [animation-delay:220ms] [animation-duration:3000ms]' },
                { emoji: '💔', posClass: 'left-[62%] [animation-delay:120ms] [animation-duration:2800ms]' },
                { emoji: '😔', posClass: 'left-[82%] [animation-delay:320ms] [animation-duration:3100ms]' },
              ]
          ).map((item, idx) => (
            <span
              key={idx}
              className={`absolute -top-14 text-5xl sm:text-6xl drop-shadow-md animate-exam-emoji-fall ${item.posClass}`}
            >
              {item.emoji}
            </span>
          ))}
        </div>
      )}
      <BccRulesModal open={showBccRulesModal} onClose={() => setShowBccRulesModal(false)} />
    </section>
  );
};
