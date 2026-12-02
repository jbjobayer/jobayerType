import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Flame,
  Globe,
  Keyboard,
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
import { applyBijoyKeystroke } from '../utils/banglaBijoy';
import { transliteratePhoneticWord } from '../utils/banglaPhonetic';
import { downloadExamCertificatePng } from '../utils/examCertificate';
import { loadKeyErrorCounts, recordSessionKeyErrors } from '../utils/keyHeatmapStorage';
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
import { VisualKeyboard } from './VisualKeyboard';

interface TypingArenaProps {
  activeLesson: LessonItem | null;
  onSelectLesson: (lesson: LessonItem) => void;
  onClearLesson: () => void;
  lessonTargetWpm: number;
  onUpdateLessonTargetWpm: (wpm: number) => void;
  preferredInputMode: InputMode;
  onChangeInputMode: (mode: InputMode) => void;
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

const WORD_GOAL_OPTIONS = [25, 50, 100] as const;
type WordGoalOption = (typeof WORD_GOAL_OPTIONS)[number];
type FontSizeOption = 'sm' | 'md' | 'lg';
type TypingModeChoice = 'standard' | 'job-exam' | 'practice' | 'blind-exam' | 'custom';
type KeyboardLayoutChoice = 'system' | 'phonetic' | 'bijoy' | 'unibijoy';

const ARENA_PREFS_KEY = 'bornogoti_arena_prefs_v3';

function loadArenaPrefs(): {
  fontSize: FontSizeOption;
  strictMode: boolean;
  lockBackspace: boolean;
  zenMode: boolean;
  blindExamMode: boolean;
  bijoyVariant: 'bijoy' | 'unibijoy';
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
        bijoyVariant: 'bijoy',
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
      bijoyVariant: parsed.bijoyVariant === 'unibijoy' ? 'unibijoy' : 'bijoy',
    };
  } catch {
    return {
      fontSize: 'md',
      strictMode: false,
      lockBackspace: false,
      zenMode: false,
      blindExamMode: false,
      bijoyVariant: 'bijoy',
    };
  }
}

export const TypingArena: React.FC<TypingArenaProps> = ({
  activeLesson,
  onSelectLesson,
  onClearLesson,
  lessonTargetWpm,
  onUpdateLessonTargetWpm,
  preferredInputMode,
  onChangeInputMode,
  soundEnabled,
  onToggleSound,
  isSignedIn,
  learnerDisplayName,
  onPromptSignIn,
  onGoToProgress,
  sessions,
  dailyGoalMinutes,
  onSessionComplete,
}) => {
  const initialPrefs = useMemo(() => loadArenaPrefs(), []);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('bn');
  const [combinedStage, setCombinedStage] = useState<SessionLanguage>('bn');
  const [isExamMode, setIsExamMode] = useState<boolean>(false);
  const [examStage, setExamStage] = useState<SessionLanguage>('bn');
  const [examBnResult, setExamBnResult] = useState<TypingEvaluation | null>(null);
  const [goalMode, setGoalMode] = useState<'time' | 'words'>('time');
  const [duration, setDuration] = useState<DurationOption>(60);
  const [wordGoal, setWordGoal] = useState<WordGoalOption>(50);
  const [stopwatchSeconds, setStopwatchSeconds] = useState<number>(0);
  const [passageIdxBn, setPassageIdxBn] = useState(0);
  const [passageIdxEn, setPassageIdxEn] = useState(0);

  const [typingModeKind, setTypingModeKind] = useState<'standard' | 'practice'>('standard');
  const [bijoyVariant, setBijoyVariant] = useState<'bijoy' | 'unibijoy'>(
    initialPrefs.bijoyVariant
  );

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
  const [phoneticBuffer, setPhoneticBuffer] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>('idle');
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [showKeyboard, setShowKeyboard] = useState<boolean>(false);
  const [showLiveHeatmap, setShowLiveHeatmap] = useState<boolean>(false);
  const [keyErrorCounts, setKeyErrorCounts] = useState<Record<string, number>>(() =>
    loadKeyErrorCounts()
  );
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
    if (isExamMode) return examStage;
    if (isCustomMode) {
      return /[\u0980-\u09FF]/.test(customActiveText) ? 'bn' : 'en';
    }
    if (languageMode === 'bn-en') return combinedStage;
    return languageMode;
  }, [activeLesson, isExamMode, examStage, isCustomMode, customActiveText, languageMode, combinedStage]);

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
          bijoyVariant,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [fontSize, strictMode, lockBackspace, zenMode, blindExamMode, bijoyVariant]);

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

  const effectiveGoalMode: 'time' | 'words' =
    activeLesson || isCustomMode || isExamMode ? 'time' : goalMode;

  const effectiveBlindExam = !activeLesson && (blindExamMode || isExamMode);

  const availablePassages = useMemo(
    () => (activeSessionLanguage === 'bn' ? BANGLA_PASSAGES : ENGLISH_PASSAGES),
    [activeSessionLanguage]
  );

  const currentPassageIdx = activeSessionLanguage === 'bn' ? passageIdxBn : passageIdxEn;

  const currentPassage: PassageItem = useMemo(() => {
    return availablePassages[currentPassageIdx % availablePassages.length];
  }, [availablePassages, currentPassageIdx]);

  const targetText = useMemo(() => {
    if (activeLesson) return activeLesson.text;
    if (isCustomMode && customActiveText.trim()) return normalizeSpaces(customActiveText);

    const buildWordPoolText = (pool: PassageItem[], startIdx: number, count: number): string => {
      const collected: string[] = [];
      let offset = 0;
      const safePool = pool.length > 0 ? pool : availablePassages;
      while (collected.length < count && offset < safePool.length * 8) {
        const p = safePool[(startIdx + offset) % safePool.length];
        collected.push(...normalizeSpaces(p.text).split(' ').filter(Boolean));
        offset += 1;
      }
      return collected.slice(0, count).join(' ');
    };

    if (effectiveGoalMode === 'words') {
      const prosePool =
        currentPassage.id === 'en-coding-1'
          ? availablePassages
          : availablePassages.filter((p) => p.id !== 'en-coding-1');
      const startIndex = Math.max(0, prosePool.findIndex((p) => p.id === currentPassage.id));
      return buildWordPoolText(prosePool, startIndex, wordGoal);
    }

    const timedWordCount = getExamWordCountForDuration(duration);

    if (isExamMode) {
      if (examStage === 'bn') {
        const orderedBn = [
          ...BANGLA_PASSAGES.filter(
            (p) =>
              p.id === 'bn-news-formal-1' ||
              p.id === 'bn-exam-admin-1' ||
              p.id === 'bn-office-numbers-1'
          ),
          ...BANGLA_PASSAGES.filter(
            (p) =>
              p.id !== 'bn-news-formal-1' &&
              p.id !== 'bn-exam-admin-1' &&
              p.id !== 'bn-office-numbers-1'
          ),
        ];
        return buildWordPoolText(orderedBn, 0, timedWordCount);
      }
      const proseEn = ENGLISH_PASSAGES.filter((p) => p.id !== 'en-coding-1');
      const orderedEn = [
        ...proseEn.filter(
          (p) =>
            p.id === 'en-career-1' ||
            p.id === 'en-exam-office-1' ||
            p.id === 'en-exam-global-1'
        ),
        ...proseEn.filter(
          (p) =>
            p.id !== 'en-career-1' &&
            p.id !== 'en-exam-office-1' &&
            p.id !== 'en-exam-global-1'
        ),
      ];
      return buildWordPoolText(orderedEn, 0, timedWordCount);
    }

    if (currentPassage.id === 'en-coding-1') {
      return currentPassage.text;
    }

    const prosePool = availablePassages.filter((p) => p.id !== 'en-coding-1');
    const startIndex = Math.max(0, prosePool.findIndex((p) => p.id === currentPassage.id));
    return buildWordPoolText(prosePool, startIndex, timedWordCount);
  }, [
    activeLesson,
    isExamMode,
    examStage,
    isCustomMode,
    customActiveText,
    effectiveGoalMode,
    wordGoal,
    duration,
    availablePassages,
    currentPassage,
  ]);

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
    if (effectiveGoalMode === 'words') return Math.max(1, stopwatchSeconds);
    return Math.max(1, duration - timeLeft);
  }, [status, lastElapsed, effectiveGoalMode, stopwatchSeconds, duration, timeLeft]);

  const liveEvaluation = useMemo(
    () => evaluateTyping(targetText, typedText, elapsedSeconds),
    [targetText, typedText, elapsedSeconds]
  );

  useEffect(() => {
    if (status === 'idle') {
      setTimeLeft(duration);
      setStopwatchSeconds(0);
    }
  }, [duration, status]);

  const resetSession = useCallback(
    (newTime?: number) => {
      finishingRef.current = false;
      setStrictHint(null);
      setFinalTypedSnapshot('');
      setTypedText('');
      setPhoneticBuffer('');
      setStatus('idle');
      setTimeLeft(newTime ?? duration);
      setStopwatchSeconds(0);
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
      setIsExamMode(false);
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

      const elapsed =
        effectiveGoalMode === 'words'
          ? Math.max(1, stopwatchSeconds)
          : Math.max(1, duration - timeLeft);
      const evaluation = evaluateTyping(targetText, finalTyped, elapsed, {
        alignWords: effectiveBlindExam,
      });

      if (evaluation.totalTypedChars >= 5) {
        recordSessionKeyErrors(targetText, finalTyped);
        setKeyErrorCounts(loadKeyErrorCounts());
      }

      if (isExamMode && examStage === 'bn') {
        setExamBnResult(evaluation);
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
            : isExamMode
              ? `job-exam-${examStage}`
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
      effectiveGoalMode,
      stopwatchSeconds,
      duration,
      timeLeft,
      targetText,
      soundEnabled,
      onSessionComplete,
      activeLesson,
      isExamMode,
      examStage,
      effectiveBlindExam,
      isCustomMode,
      currentPassage.id,
    ]
  );

  useEffect(() => {
    if (status !== 'running') return;
    if (effectiveGoalMode === 'words') {
      const id = window.setInterval(() => {
        setStopwatchSeconds((prev) => prev + 1);
      }, 1000);
      return () => window.clearInterval(id);
    }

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
  }, [status, effectiveGoalMode]);

  useEffect(() => {
    if (status === 'running' && effectiveGoalMode === 'time' && timeLeft === 0) {
      finishTest();
    }
  }, [status, effectiveGoalMode, timeLeft, finishTest]);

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

    const currentFull = `${typedText}${phoneticBuffer}`;
    if (lockBackspace && rawVal.length < currentFull.length) {
      setStrictHint('ব্যাকস্পেস লক (Exam) চালু আছে — ভুল সংশোধন করা যাবে না');
      return;
    }

    if (status === 'idle' && rawVal.length > 0) {
      setStatus('running');
    }

    if (
      activeSessionLanguage === 'bn' &&
      preferredInputMode === 'phonetic' &&
      !isComposingRef.current
    ) {
      if (rawVal.length >= currentFull.length && rawVal.startsWith(typedText)) {
        const tail = rawVal.slice(typedText.length);
        if (/[\s\n]$/.test(tail)) {
          const wordToConvert = tail.slice(0, -1);
          const sep = tail.slice(-1);
          const converted = transliteratePhoneticWord(wordToConvert);
          const expectedWord = targetWords[completedCount];

          if (strictMode && !effectiveBlindExam && expectedWord && converted !== expectedWord) {
            setStrictHint(`সঠিক শব্দ "${expectedWord}" লিখে তারপর স্পেস চাপুন`);
            if (soundEnabled) playKeySound('error');
            return;
          }

          const nextTyped = `${typedText}${converted}${sep}`;
          setTypedText(nextTyped);
          setPhoneticBuffer('');
          if (soundEnabled) playKeySound('click');

          const nextTokens = nextTyped.trimStart().split(/\s+/).filter(Boolean);
          if (!effectiveBlindExam && nextTokens.length >= targetWords.length && /\s$/.test(nextTyped)) {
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
        setPhoneticBuffer('');
        return;
      }
      if (rawVal.startsWith(typedText)) {
        setPhoneticBuffer(rawVal.slice(typedText.length));
        return;
      }
    }

    if (
      activeSessionLanguage === 'bn' &&
      preferredInputMode === 'bijoy' &&
      !isComposingRef.current
    ) {
      if (rawVal.length > typedText.length && rawVal.startsWith(typedText)) {
        const delta = rawVal.slice(typedText.length);
        let acc = typedText;
        for (const ch of delta) {
          if (ch === ' ' || ch === '\n') {
            if (strictMode && !effectiveBlindExam) {
              const tokensNow = acc.trimStart().split(/\s+/).filter(Boolean);
              const wordCountNow = /\s$/.test(acc) ? tokensNow.length : Math.max(0, tokensNow.length - 1);
              const typedWord = !/\s$/.test(acc) && tokensNow.length > 0 ? tokensNow[tokensNow.length - 1] : '';
              const expectedWord = targetWords[wordCountNow];
              if (expectedWord && typedWord !== expectedWord) {
                setStrictHint(`সঠিক শব্দ "${expectedWord}" লিখে তারপর স্পেস চাপুন`);
                if (soundEnabled) playKeySound('error');
                return;
              }
            }
            acc += ch;
          } else {
            acc = applyBijoyKeystroke(acc, ch);
          }
        }

        setTypedText(acc);
        setPhoneticBuffer('');
        if (soundEnabled) playKeySound('click');

        const endsWithSpace = /\s$/.test(acc);
        const tokens = acc.trimStart().split(/\s+/).filter(Boolean);
        const lastTarget = targetWords[targetWords.length - 1] ?? '';
        if (
          !effectiveBlindExam &&
          tokens.length >= targetWords.length &&
          (endsWithSpace || tokens[targetWords.length - 1] === lastTarget)
        ) {
          finishTest(acc);
        }
        return;
      }
    }

    if (
      strictMode &&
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
    setIsExamMode(false);
    setExamBnResult(null);
    setLanguageMode(mode);
    setCombinedStage('bn');
    resetSession(duration);
  };

  const handleStartJobExam = () => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setIsExamMode(true);
    setBlindExamMode(true);
    setExamStage('bn');
    setExamBnResult(null);
    setGoalMode('time');
    resetSession(duration);
  };

  const currentTypingModeValue: TypingModeChoice = useMemo(() => {
    if (isCustomMode) return 'custom';
    if (isExamMode) return 'job-exam';
    if (blindExamMode) return 'blind-exam';
    if (typingModeKind === 'practice') return 'practice';
    return 'standard';
  }, [isCustomMode, isExamMode, blindExamMode, typingModeKind]);

  const handleTypingModeChange = (nextMode: TypingModeChoice) => {
    if (activeLesson) onClearLesson();
    if (nextMode === 'custom') {
      setShowCustomModal(true);
      return;
    }
    setShowCustomModal(false);
    setIsCustomMode(false);

    if (nextMode === 'job-exam') {
      handleStartJobExam();
      return;
    }

    setIsExamMode(false);
    setExamBnResult(null);

    if (nextMode === 'blind-exam') {
      setGoalMode('time');
      setBlindExamMode(true);
      setTypingModeKind('standard');
      resetSession(duration);
      return;
    }

    setBlindExamMode(false);
    setTypingModeKind(nextMode === 'practice' ? 'practice' : 'standard');
    resetSession(duration);
  };

  const currentDurationChoiceValue =
    effectiveGoalMode === 'words' ? `words:${wordGoal}` : `time:${duration}`;

  const handleDurationChoiceChange = (value: string) => {
    if (value.startsWith('words:')) {
      const count = Number(value.replace('words:', '')) as WordGoalOption;
      if (activeLesson) onClearLesson();
      setIsCustomMode(false);
      setIsExamMode(false);
      setBlindExamMode(false);
      setGoalMode('words');
      setWordGoal(count);
      resetSession(duration);
      return;
    }

    const secs = Number(value.replace('time:', '')) as DurationOption;
    setGoalMode('time');
    setDuration(secs);
    resetSession(secs);
  };

  const currentKeyboardLayoutValue: KeyboardLayoutChoice = useMemo(() => {
    if (preferredInputMode === 'phonetic') return 'phonetic';
    if (preferredInputMode === 'bijoy') return bijoyVariant;
    return 'system';
  }, [preferredInputMode, bijoyVariant]);

  const handleKeyboardLayoutChange = (choice: KeyboardLayoutChoice) => {
    setPhoneticBuffer('');
    if (choice === 'unibijoy') {
      setBijoyVariant('unibijoy');
      onChangeInputMode('bijoy');
      return;
    }
    if (choice === 'bijoy') {
      setBijoyVariant('bijoy');
      onChangeInputMode('bijoy');
      return;
    }
    onChangeInputMode(choice);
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

  const handleStartExamEnglishStage = () => {
    setExamStage('en');
    resetSession(duration);
  };

  const handleNextPassage = () => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setIsExamMode(false);
    if (activeSessionLanguage === 'bn') {
      setPassageIdxBn((i) => (i + 1) % BANGLA_PASSAGES.length);
    } else {
      setPassageIdxEn((i) => (i + 1) % ENGLISH_PASSAGES.length);
    }
    resetSession(duration);
  };

  const handleSelectPassage = (index: number) => {
    if (activeLesson) onClearLesson();
    setIsCustomMode(false);
    setIsExamMode(false);
    if (activeSessionLanguage === 'bn') {
      setPassageIdxBn(index);
    } else {
      setPassageIdxEn(index);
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
    setIsExamMode(false);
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
    setIsExamMode(false);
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
    fontSize === 'sm'
      ? 'text-lg leading-relaxed'
      : fontSize === 'lg'
        ? 'text-2xl sm:text-[25px] leading-relaxed'
        : 'text-xl sm:text-[22px] leading-relaxed';

  const isZenActive = zenMode && status !== 'finished';

  const durationSummaryLabel =
    effectiveGoalMode === 'words'
      ? `${toBanglaDigits(wordGoal)} শব্দ`
      : DURATION_OPTIONS.find((d) => d.seconds === duration)?.label ?? '১ মিনিট';

  const languageSummaryLabel =
    languageMode === 'bn' ? 'বাংলা' : languageMode === 'en' ? 'English' : 'বাংলা → EN';

  const layoutSummaryLabel =
    currentKeyboardLayoutValue === 'phonetic'
      ? 'Phonetic'
      : currentKeyboardLayoutValue === 'bijoy'
        ? 'Bijoy'
        : currentKeyboardLayoutValue === 'unibijoy'
          ? 'UniBijoy'
          : 'System';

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
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-xs font-medium text-amber-800 dark:text-amber-300">
            <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
            <span>
              Daily Challenge: Improve Your Typing Skills
              {quickStats.todayMin > 0
                ? ` · আজ ${toBanglaDigits(quickStats.todayMin)}/${toBanglaDigits(dailyGoalMinutes)} মি.`
                : ''}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Master the <span className="text-blue-600 dark:text-blue-400">Art</span> of Typing
          </h1>

          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 leading-relaxed">
            Test your speed and precision with a clean and focused typing experience.
          </p>

          {(activeLesson || isExamMode || isCustomMode) && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>
                {activeLesson
                  ? `${activeLesson.language === 'bn' ? 'বাংলা কোর্স' : 'English Course'} · লেসন ${String(activeLesson.order).padStart(2, '0')}: ${activeLesson.title}`
                  : isExamMode
                    ? `চাকরির পরীক্ষা · ধাপ ${examStage === 'bn' ? '১/২ (বাংলা ২০+ WPM)' : '২/২ (ইংরেজি ৩০+ WPM)'}`
                    : customTitle}
              </span>
              {activeLesson && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearLesson();
                      resetSession(duration);
                    }}
                    className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    ফ্রি টেস্টে ফিরুন
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Compact Settings Bar (Single horizontal row on Desktop, expandable on Mobile) */}
      <div className="space-y-3">
        {/* Desktop Toolbar */}
        <div className="hidden lg:flex items-center justify-center gap-3">
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-[0_2px_12px_rgba(15,23,42,0.04)] divide-x divide-slate-200 dark:divide-slate-800">
            {/* 1. Language Selector */}
            <div className="relative flex items-center px-3 h-11">
              <Globe className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="ভাষা নির্বাচন"
                value={activeLesson ? activeLesson.language : languageMode}
                onChange={(e) => handleLanguageChange(e.target.value as LanguageMode)}
                className="appearance-none bg-transparent pr-5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="bn" className="bg-white dark:bg-slate-900">
                  বাংলা
                </option>
                <option value="en" className="bg-white dark:bg-slate-900">
                  English
                </option>
                <option value="bn-en" className="bg-white dark:bg-slate-900">
                  বাংলা → English
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 2. Typing Mode Selector */}
            <div className="relative flex items-center px-3 h-11">
              <Target className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="টাইপিং মোড"
                value={currentTypingModeValue}
                onChange={(e) => handleTypingModeChange(e.target.value as TypingModeChoice)}
                className="appearance-none bg-transparent pr-5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="standard" className="bg-white dark:bg-slate-900">
                  সাধারণ অনুশীলন
                </option>
                <option value="job-exam" className="bg-white dark:bg-slate-900">
                  চাকরি পরীক্ষা
                </option>
                <option value="practice" className="bg-white dark:bg-slate-900">
                  প্র্যাকটিস (ইতিহাসসহ)
                </option>
                <option value="blind-exam" className="bg-white dark:bg-slate-900">
                  পরীক্ষা দিন (হিন্টস ছাড়া)
                </option>
                <option value="custom" className="bg-white dark:bg-slate-900">
                  নিজের লেখা
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 3. Duration Selector */}
            <div className="relative flex items-center px-3 h-11">
              <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="সময় বা শব্দ নির্ধারণ"
                value={currentDurationChoiceValue}
                onChange={(e) => handleDurationChoiceChange(e.target.value)}
                className="appearance-none bg-transparent pr-5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option
                    key={opt.seconds}
                    value={`time:${opt.seconds}`}
                    className="bg-white dark:bg-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
                {!activeLesson && !isCustomMode && !isExamMode && (
                  <optgroup label="শব্দ সংখ্যা" className="bg-white dark:bg-slate-900">
                    {WORD_GOAL_OPTIONS.map((cnt) => (
                      <option key={cnt} value={`words:${cnt}`}>
                        {toBanglaDigits(cnt)} শব্দ
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 4. Keyboard Layout Selector */}
            <div className="relative flex items-center px-3 h-11">
              <Keyboard className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mr-2" />
              <select
                aria-label="কীবোর্ড লেআউট"
                value={currentKeyboardLayoutValue}
                onChange={(e) =>
                  handleKeyboardLayoutChange(e.target.value as KeyboardLayoutChoice)
                }
                className="appearance-none bg-transparent pr-5 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="system" className="bg-white dark:bg-slate-900">
                  System
                </option>
                <option value="phonetic" className="bg-white dark:bg-slate-900">
                  Phonetic
                </option>
                <option value="bijoy" className="bg-white dark:bg-slate-900">
                  Bijoy
                </option>
                <option value="unibijoy" className="bg-white dark:bg-slate-900">
                  UniBijoy
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
            </div>

            {/* 5. Advanced Settings Popover Trigger */}
            <div className="relative" ref={advancedMenuRef}>
              <button
                type="button"
                onClick={() => setShowAdvancedMenu((v) => !v)}
                aria-expanded={showAdvancedMenu}
                aria-haspopup="dialog"
                className={`h-11 px-3.5 inline-flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 rounded-r-xl ${
                  showAdvancedMenu || strictMode || lockBackspace || zenMode || showKeyboard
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
                  {/* Customization: Font size */}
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
                      অনুশীলন ও পরীক্ষা নিয়ন্ত্রণ
                    </p>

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

                  {/* Keyboard Visibility & Sound Settings */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      কীবোর্ড ও সাউন্ড সেটিংস
                    </p>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                        <Keyboard className="w-3.5 h-3.5 text-slate-400" />
                        <span>অন-স্ক্রিন কীবোর্ড দেখান</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={showKeyboard}
                        onChange={(e) => setShowKeyboard(e.target.checked)}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                    </label>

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
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 6. Prominent Blue Primary Action Button */}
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

        {/* Mobile & Tablet Expandable Settings Bar */}
        <div className="lg:hidden space-y-2.5">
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
                  {languageSummaryLabel} · {durationSummaryLabel} · {layoutSummaryLabel}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    ভাষা
                  </span>
                  <select
                    value={activeLesson ? activeLesson.language : languageMode}
                    onChange={(e) => handleLanguageChange(e.target.value as LanguageMode)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="bn">বাংলা</option>
                    <option value="en">English</option>
                    <option value="bn-en">বাংলা → English</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    টাইপিং মোড
                  </span>
                  <select
                    value={currentTypingModeValue}
                    onChange={(e) => handleTypingModeChange(e.target.value as TypingModeChoice)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="standard">সাধারণ অনুশীলন</option>
                    <option value="job-exam">চাকরি পরীক্ষা</option>
                    <option value="practice">প্র্যাকটিস (ইতিহাসসহ)</option>
                    <option value="blind-exam">পরীক্ষা দিন (হিন্টস ছাড়া)</option>
                    <option value="custom">নিজের লেখা</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    সময় / শব্দ
                  </span>
                  <select
                    value={currentDurationChoiceValue}
                    onChange={(e) => handleDurationChoiceChange(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.seconds} value={`time:${opt.seconds}`}>
                        {opt.label}
                      </option>
                    ))}
                    {!activeLesson && !isCustomMode && !isExamMode && (
                      <optgroup label="শব্দ সংখ্যা">
                        {WORD_GOAL_OPTIONS.map((cnt) => (
                          <option key={cnt} value={`words:${cnt}`}>
                            {toBanglaDigits(cnt)} শব্দ
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    কীবোর্ড লেআউট
                  </span>
                  <select
                    value={currentKeyboardLayoutValue}
                    onChange={(e) =>
                      handleKeyboardLayoutChange(e.target.value as KeyboardLayoutChoice)
                    }
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="system">System</option>
                    <option value="phonetic">Phonetic</option>
                    <option value="bijoy">Bijoy</option>
                    <option value="unibijoy">UniBijoy</option>
                  </select>
                </label>
              </div>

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
                    onClick={() => setShowKeyboard((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      showKeyboard
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    কীবোর্ড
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
                    onClick={() => setZenMode((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      zenMode
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Zen মোড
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
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Custom Passage Drawer */}
      {showCustomModal && (
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              নিজের অনুশীলনের লেখা পেস্ট করুন (বাংলা বা ইংরেজি)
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
            placeholder="এখানে কমপক্ষে ১০ অক্ষরের যেকোনো বাংলা বা ইংরেজি অনুচ্ছেদ লিখুন বা পেস্ট করুন..."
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
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {effectiveGoalMode === 'words' ? 'Elapsed' : 'Time'}
            </p>
            <p
              className={`text-2xl font-bold font-mono-tabular mt-0.5 ${
                effectiveGoalMode === 'time' && timeLeft <= 10 && status === 'running'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {effectiveGoalMode === 'words'
                ? formatClock(stopwatchSeconds)
                : formatClock(timeLeft)}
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
                      সময়: {toBanglaDigits(lastElapsed)} সেকেন্ড · CPM: {finalEval.cpm} ·{' '}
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
                className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap"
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

          {isExamMode && examStage === 'bn' && (
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-blue-950 dark:text-blue-100">
                  চাকরির পরীক্ষা — ধাপ ১/২ (বাংলা) সম্পন্ন
                </p>
                <p className="text-xs text-blue-800 dark:text-blue-300 mt-0.5">
                  বাংলা পরীক্ষার স্কোর সংরক্ষিত হয়েছে। এখন ইংরেজি পরীক্ষা শেষ করলে সম্মিলিত সনদ ও রেজাল্ট কার্ড পাবেন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartExamEnglishStage}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>পরবর্তী ধাপ: ইংরেজি পরীক্ষা শুরু করুন</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {isExamMode && examStage === 'en' && examBnResult && (() => {
            const bnPassed = examBnResult.netWpm >= 20 && examBnResult.accuracy >= 85;
            const enPassed = finalEval.netWpm >= 30 && finalEval.accuracy >= 85;
            const overallPassed = bnPassed && enPassed;
            return (
              <div
                className={`p-5 rounded-xl border space-y-4 ${
                  overallPassed
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                    : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      চাকরির পরীক্ষা সম্মিলিত ফলাফল
                    </p>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {overallPassed
                        ? 'অভিনন্দন! আপনি চাকরির টাইপিং পরীক্ষায় উত্তীর্ণ হয়েছেন'
                        : 'মানদণ্ড পূরণে আরও অনুশীলন প্রয়োজন'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadExamCertificatePng({
                        candidateName: learnerDisplayName || 'শিক্ষার্থী',
                        bnWpm: examBnResult.netWpm,
                        bnAccuracy: examBnResult.accuracy,
                        enWpm: finalEval.netWpm,
                        enAccuracy: finalEval.accuracy,
                        passed: overallPassed,
                        dateLabel: new Date().toLocaleDateString('bn-BD'),
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>সার্টিফিকেট / রেজাল্ট কার্ড ডাউনলোড (PNG)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        বাংলা ধাপ (মানদণ্ড: ২০ WPM)
                      </p>
                      <p className="text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                        {examBnResult.netWpm} WPM · {examBnResult.accuracy.toFixed(1)}%
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        bnPassed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {bnPassed ? 'উত্তীর্ণ' : 'অসম্পূর্ণ'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        ইংরেজি ধাপ (মানদণ্ড: ৩০ WPM)
                      </p>
                      <p className="text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                        {finalEval.netWpm} WPM · {finalEval.accuracy.toFixed(1)}%
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        enPassed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {enPassed ? 'উত্তীর্ণ' : 'অসম্পূর্ণ'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <SessionErrorAnalysis
            targetText={targetText}
            finalTypedText={finalTypedSnapshot}
            language={activeSessionLanguage}
            alignWords={effectiveBlindExam}
            onStartWeakKeyDrill={handleStartWeakKeyDrill}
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
                      onClick={() =>
                        isExamMode && examStage === 'en'
                          ? handleStartJobExam()
                          : resetSession(duration)
                      }
                      className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                        activeLesson && canAdvance
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {isExamMode && examStage === 'en'
                          ? 'পুনরায় চাকরির পরীক্ষা দিন'
                          : activeLesson && !canAdvance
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

              {!activeLesson && !isCustomMode && !isExamMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>পরবর্তী অনুচ্ছেদ</span>
                </button>
              )}

              {languageMode === 'bn-en' && combinedStage === 'bn' && !activeLesson && !isExamMode && (
                <button
                  type="button"
                  onClick={handleStartCombinedEnglish}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                >
                  <span>ইংরেজি ধাপ শুরু করুন</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onGoToProgress}
              className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              প্রতিদিনের প্রগ্রেস ও ইতিহাস দেখুন →
            </button>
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
              {!activeLesson && !isCustomMode && !isExamMode && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <select
                    aria-label="অনুশীলনের বিষয় বেছে নিন"
                    value={currentPassageIdx % availablePassages.length}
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
                {activeSessionLanguage === 'bn' ? 'বাংলা লেখা' : 'English Text'}
              </span>

              {!activeLesson && !isCustomMode && !isExamMode && (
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

          {/* Subtle Layout Helper Bar for Phonetic & Bijoy */}
          {activeSessionLanguage === 'bn' && preferredInputMode === 'phonetic' && (
            <div className="mx-6 sm:mx-8 mb-3 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                ফোনেটিক (অভ্র): ইংরেজিতে লিখে স্পেস চাপুন (যেমন:{' '}
                <code className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  bangla
                </code>{' '}
                → বাংলা)
              </span>
              {phoneticBuffer && (
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  প্রিভিউ: {phoneticBuffer} → {transliteratePhoneticWord(phoneticBuffer)}
                </span>
              )}
            </div>
          )}

          {activeSessionLanguage === 'bn' && preferredInputMode === 'bijoy' && (
            <div className="mx-6 sm:mx-8 mb-3 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>
                {bijoyVariant === 'unibijoy' ? 'UniBijoy' : 'Bijoy'} লেআউট সক্রিয়:{' '}
                <code className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  jf
                </code>{' '}
                → কা,{' '}
                <code className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  g
                </code>{' '}
                → যুক্তবর্ণ,{' '}
                <code className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  gf
                </code>{' '}
                → আ,{' '}
                <code className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  G
                </code>{' '}
                → ।
              </span>
            </div>
          )}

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
                value={`${typedText}${phoneticBuffer}`}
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

      {/* Optional On-Screen Visual Keyboard */}
      {showKeyboard && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowLiveHeatmap((v) => !v)}
              aria-pressed={showLiveHeatmap}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                showLiveHeatmap
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{showLiveHeatmap ? 'এরর হিটম্যাপ চালু' : 'এরর হিটম্যাপ দেখুন'}</span>
            </button>
          </div>
          <VisualKeyboard
            language={activeSessionLanguage}
            banglaLayout={preferredInputMode === 'bijoy' ? 'bijoy' : 'phonetic'}
            highlightChar={effectiveBlindExam ? undefined : nextHighlightChar}
            errorCounts={keyErrorCounts}
            showHeatmap={showLiveHeatmap}
          />
        </div>
      )}
    </section>
  );
};
