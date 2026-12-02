import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  EyeOff,
  FileCheck2,
  Flame,
  Gauge,
  Keyboard,
  Moon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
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

const ARENA_PREFS_KEY = 'bornogoti_arena_prefs_v2';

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
        blindExamMode: true,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      fontSize:
        parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md',
      strictMode: Boolean(parsed.strictMode),
      lockBackspace: Boolean(parsed.lockBackspace),
      zenMode: Boolean(parsed.zenMode),
      blindExamMode: parsed.blindExamMode !== false,
    };
  } catch {
    return {
      fontSize: 'md',
      strictMode: false,
      lockBackspace: false,
      zenMode: false,
      blindExamMode: true,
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
  darkMode,
  onToggleDarkMode,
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

  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customTitle, setCustomTitle] = useState('নিজের লেখা দিয়ে টাইপিং অনুশীলন');
  const [customDraft, setCustomDraft] = useState('');
  const [customActiveText, setCustomActiveText] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showSettingsBar, setShowSettingsBar] = useState(false);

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
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [showKeyboard, setShowKeyboard] = useState<boolean>(false);
  const [showLiveHeatmap, setShowLiveHeatmap] = useState<boolean>(false);
  const [keyErrorCounts, setKeyErrorCounts] = useState<Record<string, number>>(() =>
    loadKeyErrorCounts()
  );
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
        JSON.stringify({ fontSize, strictMode, lockBackspace, zenMode, blindExamMode })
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
          ...BANGLA_PASSAGES.filter((p) => p.id === 'bn-news-formal-1' || p.id === 'bn-exam-admin-1' || p.id === 'bn-office-numbers-1'),
          ...BANGLA_PASSAGES.filter((p) => p.id !== 'bn-news-formal-1' && p.id !== 'bn-exam-admin-1' && p.id !== 'bn-office-numbers-1'),
        ];
        return buildWordPoolText(orderedBn, 0, timedWordCount);
      }
      const proseEn = ENGLISH_PASSAGES.filter((p) => p.id !== 'en-coding-1');
      const orderedEn = [
        ...proseEn.filter((p) => p.id === 'en-career-1' || p.id === 'en-exam-office-1' || p.id === 'en-exam-global-1'),
        ...proseEn.filter((p) => p.id !== 'en-career-1' && p.id !== 'en-exam-office-1' && p.id !== 'en-exam-global-1'),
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
      sessionStartMsRef.current = null;
      pausedAtMsRef.current = null;
      totalPausedMsRef.current = 0;
      deltaFramesRef.current = [];
      lastFrameTextRef.current = '';
      setStrictHint(null);
      setPlaybackFrames([]);
      setPlaybackTotalMs(1000);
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

      recordTextFrame(finalTyped);
      let cur = '';
      const rebuiltFrames: PlaybackFrame[] = [];
      for (const d of deltaFramesRef.current) {
        cur = cur.slice(0, d.p) + d.add;
        rebuiltFrames.push({ tMs: d.tMs, text: cur });
      }

      const elapsed =
        effectiveGoalMode === 'words'
          ? Math.max(1, stopwatchSeconds)
          : Math.max(1, duration - timeLeft);
      const lastFrameMs =
        rebuiltFrames.length > 0 ? rebuiltFrames[rebuiltFrames.length - 1].tMs : elapsed * 1000;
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
      recordTextFrame,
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
          recordTextFrame(nextTyped);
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
        recordTextFrame(rawVal);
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
        recordTextFrame(acc);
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

    // Strict mode check when committing a space on standard/system keyboard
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
    recordTextFrame(rawVal);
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

  const handleExamButtonClick = () => {
    if (activeLesson) onClearLesson();
    if (!blindExamMode || effectiveGoalMode !== 'time' || isExamMode || isCustomMode) {
      setIsCustomMode(false);
      setIsExamMode(false);
      setExamBnResult(null);
      setGoalMode('time');
      setBlindExamMode(true);
      resetSession(duration);
      return;
    }

    if (status === 'idle') {
      sessionStartMsRef.current = performance.now();
      totalPausedMsRef.current = 0;
      pausedAtMsRef.current = null;
      setStatus('running');
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } else if (status === 'paused') {
      if (pausedAtMsRef.current !== null) {
        totalPausedMsRef.current += performance.now() - pausedAtMsRef.current;
        pausedAtMsRef.current = null;
      }
      setStatus('running');
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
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

  const fontTextClass =
    fontSize === 'sm'
      ? 'text-lg leading-relaxed'
      : fontSize === 'lg'
        ? 'text-2xl sm:text-[26px] leading-relaxed'
        : 'text-xl sm:text-[22px] leading-relaxed';

  const isZenActive = zenMode && status !== 'finished';

  return (
    <section className="space-y-5">
      {/* Top Target Speed Bar when practicing a lesson */}
      {activeLesson && !isZenActive && (
        <TargetSpeedBar
          lessonTargetWpm={lessonTargetWpm}
          onUpdateLessonTargetWpm={onUpdateLessonTargetWpm}
          activeLessonDefaultWpm={activeLesson.targetWpm}
          activeLessonOrder={activeLesson.order}
          activeLessonAccuracy={activeLesson.targetAccuracy}
        />
      )}

      {/* Attractive Compact Hero & Daily Momentum Strip (hidden in Zen Focus mode) */}
      {!isZenActive && (
        <div className="bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium text-blue-200">
              {activeLesson
                ? `${activeLesson.language === 'bn' ? 'বাংলা কোর্স' : 'English Course'} · লেসন ${String(activeLesson.order).padStart(2, '0')}/৩০`
                : isExamMode
                  ? `চাকরির পরীক্ষা সিমুলেশন · ধাপ ${examStage === 'bn' ? '১/২ (বাংলা)' : '২/২ (ইংরেজি)'}`
                  : 'প্রতিদিনের বাংলা ও ইংরেজি টাইপিং অনুশীলন'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {activeLesson
                ? activeLesson.title
                : isExamMode
                  ? 'সরকারি ও বেসরকারি চাকরির টাইপিং পরীক্ষা'
                  : isCustomMode
                    ? customTitle
                    : 'নির্ভুলতা দিয়ে শুরু করুন, প্রতিদিন গতি বাড়ান'}
            </h1>
          <p className="text-sm text-blue-100/85">
            {activeLesson
              ? `${activeLesson.level} · লক্ষ্য: ${effectiveTargetWpm} WPM এবং ${activeLesson.targetAccuracy}% সঠিকতা`
              : isExamMode
                ? 'মানদণ্ড: বাংলায় ন্যূনতম ২০ WPM এবং ইংরেজিতে ৩০ WPM (৮৫%+ সঠিকতা) পেলে উত্তীর্ণ ও সনদ ডাউনলোড।'
                : effectiveBlindExam
                  ? `পরীক্ষা দিন মোড (${toBanglaDigits(Math.round(duration / 60))} মিনিটে ${toBanglaDigits(targetWords.length)} শব্দ): প্রতি ৫ ক্যারেক্টারে ১ ওয়ার্ড ধরে স্পেসসহ ও স্পেস ছাড়া দুইভাবেই গতি এবং ভুলের হার সময় শেষে দেখাবে।`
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
      )}

      {/* Workspace Control Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!activeLesson && (
            <div className="flex flex-wrap items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-0.5">
              {(
                [
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'en', label: 'English' },
                  { id: 'bn-en', label: 'বাংলা → English' },
                ] as Array<{ id: LanguageMode; label: string }>
              ).map((item) => {
                const active = !isCustomMode && !isExamMode && languageMode === item.id;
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
              <button
                type="button"
                onClick={handleStartJobExam}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isExamMode
                    ? 'bg-emerald-700 text-white shadow-sm dark:bg-emerald-600'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>চাকরির পরীক্ষা</span>
              </button>
            </div>
          )}

          {/* Time Mode (1,2,5,10m) or Word Count Mode (25,50,100 words) */}
          {!activeLesson && !isCustomMode && !isExamMode && (
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setGoalMode('time');
                  resetSession(duration);
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  goalMode === 'time'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                সময়
              </button>
              <button
                type="button"
                onClick={() => {
                  setGoalMode('words');
                  resetSession(duration);
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  goalMode === 'words'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                শব্দ
              </button>
            </div>
          )}

          {effectiveGoalMode === 'time' ? (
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
          ) : (
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {WORD_GOAL_OPTIONS.map((count) => {
                const active = wordGoal === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setWordGoal(count);
                      resetSession(duration);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {toBanglaDigits(count)} শব্দ
                  </button>
                );
              })}
            </div>
          )}

          {!activeLesson && !isExamMode && (
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setIsCustomMode(false);
                  setGoalMode('time');
                  setBlindExamMode(true);
                  resetSession(duration);
                }}
                title="পরীক্ষা মোড: ৫ ক্যারেক্টারে ১ ওয়ার্ড হিসাব ও কোনো ইঙ্গিত ছাড়া টাইপিং পরীক্ষা"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  blindExamMode
                    ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>পরীক্ষা দিন</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBlindExamMode(false);
                  resetSession(duration);
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  !blindExamMode
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                প্র্যাকটিস (ইঙ্গিতসহ)
              </button>
            </div>
          )}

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
                সিস্টেম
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
              <button
                type="button"
                onClick={() => {
                  onChangeInputMode('bijoy');
                  setPhoneticBuffer('');
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preferredInputMode === 'bijoy'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                বিজয় (UniBijoy)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowSettingsBar((v) => !v)}
            aria-expanded={showSettingsBar}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showSettingsBar || strictMode || lockBackspace || zenMode
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>কাস্টমাইজ</span>
          </button>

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

      {/* Practice Customization Strip */}
      {showSettingsBar && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              লেখার সাইজ:
            </span>
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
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
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStrictMode((v) => !v)}
              aria-pressed={strictMode}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                strictMode
                  ? 'bg-blue-800 text-white border-blue-800 dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              নিখুঁত মোড (সঠিক করে এগোন)
            </button>

            <button
              type="button"
              onClick={() => setLockBackspace((v) => !v)}
              aria-pressed={lockBackspace}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                lockBackspace
                  ? 'bg-amber-700 text-white border-amber-700 dark:bg-amber-600 dark:border-amber-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              ব্যাকস্পেস লক (Exam)
            </button>

            <button
              type="button"
              onClick={() => setZenMode((v) => !v)}
              aria-pressed={zenMode}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                zenMode
                  ? 'bg-emerald-700 text-white border-emerald-700 dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              ফোকাস (Zen) মোড
            </button>
          </div>
        </div>
      )}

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
      {effectiveBlindExam && status !== 'finished' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {effectiveGoalMode === 'words' ? 'অতিক্রান্ত সময়' : 'অবশিষ্ট সময়'}
              </p>
              <p
                className={`text-2xl font-bold font-mono-tabular mt-0.5 ${
                  effectiveGoalMode === 'time' && timeLeft <= 10 && status === 'running'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {effectiveGoalMode === 'words'
                  ? formatClock(stopwatchSeconds)
                  : formatClock(timeLeft)}
              </p>
            </div>
            <Clock className="w-5 h-5 text-slate-400 dark:text-slate-500" />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">নির্ধারিত শব্দ</p>
              <p className="text-2xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400 mt-0.5">
                {toBanglaDigits(targetWords.length)} টি
              </p>
            </div>
            <Target className="w-5 h-5 text-blue-700/70 dark:text-blue-400/70" />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">গতি গণনা পদ্ধতি</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                ৫ ক্যারেক্টারে ১ ওয়ার্ড
              </p>
            </div>
            <EyeOff className="w-5 h-5 text-slate-400 dark:text-slate-500" />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">স্পেসসহ ও স্পেস ছাড়া</p>
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                সময় শেষে দেখাবে
              </p>
            </div>
            <Award className="w-5 h-5 text-emerald-600/75 dark:text-emerald-400/75" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {effectiveGoalMode === 'words' ? 'অতিক্রান্ত সময়' : 'অবশিষ্ট সময়'}
              </p>
              <p
                className={`text-2xl font-bold font-mono-tabular mt-0.5 ${
                  effectiveGoalMode === 'time' && timeLeft <= 10 && status === 'running'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {effectiveGoalMode === 'words'
                  ? formatClock(stopwatchSeconds)
                  : formatClock(timeLeft)}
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
      )}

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

          {activeLesson ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">নিট গতি (Net WPM)</p>
                <p className="text-3xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400 mt-1">
                  {finalEval.netWpm}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  স্পেসসহ: {formatTrimmedNumber(finalEval.wpmWithSpaces, 1)} · ছাড়া:{' '}
                  {formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট ভুল (কয়টা ভুল)</p>
                <p
                  className={`text-3xl font-bold font-mono-tabular mt-1 ${
                    finalEval.wrongWordsCount === 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {toBanglaDigits(finalEval.wrongWordsCount)} শব্দ
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                  ভুল অক্ষর: {toBanglaDigits(finalEval.errorCount)} টি
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-xs text-slate-500 dark:text-slate-400">ভুলের হার (%)</p>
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
                  সঠিকতা: {finalEval.accuracy.toFixed(1)}%
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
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
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60">
                <p className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                  গতি · Character With Space
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400 mt-1">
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
                      : 'text-red-700 dark:text-red-400'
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
                        : 'text-red-700 dark:text-red-400'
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

          {/* MS Word Word Count & 5-Char WPM Breakdown */}
          <div className="border-t border-b border-slate-200 dark:border-slate-800 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Word Count Statistics ও গতি হিসাব (৫ ক্যারেক্টার = ১ ওয়ার্ড)
              </h3>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                অতিক্রান্ত সময়: {formatTrimmedNumber(lastElapsed / 60, 2)} মিনিট (
                {toBanglaDigits(lastElapsed)} সে.)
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
                  <span className="text-blue-700 dark:text-blue-400">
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
                  <span className="text-blue-700 dark:text-blue-400">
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
                  {toBanglaDigits(finalEval.lineCount)} লাইন · সঠিকতা সমন্বিত নিট গতি:{' '}
                  {finalEval.netWpm} WPM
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
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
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
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                        স্পেসসহ: {formatTrimmedNumber(examBnResult.wpmWithSpaces, 1)} · স্পেস ছাড়া:{' '}
                        {formatTrimmedNumber(examBnResult.wpmWithoutSpaces, 1)} WPM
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
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                        স্পেসসহ: {formatTrimmedNumber(finalEval.wpmWithSpaces, 1)} · স্পেস ছাড়া:{' '}
                        {formatTrimmedNumber(finalEval.wpmWithoutSpaces, 1)} WPM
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

          <SessionPlaybackPanel
            targetText={targetText}
            finalTypedText={finalTypedSnapshot}
            totalDurationMs={playbackTotalMs}
            frames={playbackFrames}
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
                        activeLesson && !canAdvance
                          ? 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
                          : activeLesson && canAdvance
                            ? 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                            : 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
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

              {!activeLesson && !isCustomMode && !isExamMode && (
                <button
                  type="button"
                  onClick={handleNextPassage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>পরবর্তী অনুচ্ছেদ</span>
                </button>
              )}

              {languageMode === 'bn-en' && combinedStage === 'bn' && !activeLesson && !isExamMode && (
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
          {/* Thin passage completion indicator (hidden in blind exam mode so position stays unindicated) */}
          {!effectiveBlindExam && (
            <div className="h-1 bg-slate-100 dark:bg-slate-800 w-full">
              <div
                className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-150"
                style={{ width: `${passageProgressPct}%` }}
              />
            </div>
          )}

          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {activeSessionLanguage === 'bn' ? 'বাংলা টাইপিং' : 'English Typing'}
              </span>
              <span aria-hidden="true">·</span>
              {!activeLesson && !isCustomMode && !isExamMode ? (
                <select
                  aria-label="অনুশীলনের বিষয় বেছে নিন"
                  value={currentPassageIdx % availablePassages.length}
                  onChange={(e) => handleSelectPassage(Number(e.target.value))}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {availablePassages.map((p, idx) => (
                    <option key={p.id} value={idx}>
                      {p.category} · {p.title}
                    </option>
                  ))}
                </select>
              ) : (
                <span>
                  {activeLesson
                    ? `${activeLesson.level} · লেসন ${String(activeLesson.order).padStart(2, '0')}`
                    : isExamMode
                      ? `চাকরির পরীক্ষা · ${examStage === 'bn' ? 'বাংলা ধাপ (২০+ WPM)' : 'ইংরেজি ধাপ (৩০+ WPM)'}`
                      : customTitle}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                মোট {toBanglaDigits(targetWords.length)} শব্দ
              </span>
              {(strictMode && !effectiveBlindExam) || lockBackspace ? (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  · {strictMode && !effectiveBlindExam ? 'নিখুঁত মোড' : ''}
                  {strictMode && !effectiveBlindExam && lockBackspace ? ' + ' : ''}
                  {lockBackspace ? 'ব্যাকস্পেস লক' : ''}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {!activeLesson &&
                (!blindExamMode || effectiveGoalMode !== 'time' || isCustomMode || status === 'idle') && (
                  <button
                    type="button"
                    onClick={handleExamButtonClick}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>
                      {blindExamMode && effectiveGoalMode === 'time' && !isCustomMode && status === 'idle'
                        ? 'পরীক্ষা দিন (শুরু)'
                        : 'পরীক্ষা দিন'}
                    </span>
                  </button>
                )}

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
                  {liveEvaluation.charsWithSpaces >= 5 && (
                    <button
                      type="button"
                      onClick={() => finishTest()}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
                    >
                      {effectiveBlindExam ? 'লেখা শেষ · ফলাফল দেখুন' : 'ফলাফল দেখুন'}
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

              {!activeLesson && !isCustomMode && !isExamMode && (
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

          {strictHint && (
            <div className="px-5 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300">
              {strictHint}
            </div>
          )}

          {/* Target Prompt Box */}
          <div
            ref={promptBoxRef}
            onClick={() => textareaRef.current?.focus()}
            className={`p-5 sm:p-7 ${effectiveBlindExam ? 'max-h-72' : 'max-h-60'} overflow-y-auto border-b border-slate-200 dark:border-slate-800 cursor-text select-none`}
          >
            {effectiveBlindExam ? (
              <p className={`typing-passage ${fontTextClass} text-slate-800 dark:text-slate-200 leading-relaxed`}>
                {targetWords.join(' ')}
              </p>
            ) : (
              <p className={`typing-passage ${fontTextClass} text-slate-800 dark:text-slate-200 flex flex-wrap gap-x-2.5 gap-y-1`}>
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
            )}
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

          {activeSessionLanguage === 'bn' && preferredInputMode === 'bijoy' && (
            <div className="px-5 py-2 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-emerald-100 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <span>
                বিজয় (UniBijoy) মোড চালু আছে: ইংরেজি কী-তে সরাসরি বাংলা উঠবে (যেমন:{' '}
                <code className="font-mono-tabular font-semibold">jf</code> → কা,{' '}
                <code className="font-mono-tabular font-semibold">g</code> দিয়ে যুক্তবর্ণ বা{' '}
                <code className="font-mono-tabular font-semibold">gf</code> → আ,{' '}
                <code className="font-mono-tabular font-semibold">G</code> → ।)
              </span>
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
                    : preferredInputMode === 'bijoy'
                      ? 'বিজয় (UniBijoy) লেআউটে সরাসরি টাইপ শুরু করুন (যেমন: gfmrbf)...'
                      : 'এখানে টাইপ শুরু করুন...'
                  : 'Start typing here...'
              }
              className={`w-full resize-none bg-transparent ${fontTextClass} text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none typing-passage`}
            />
          </div>
        </div>
      )}

      {showKeyboard && (
        <div className="space-y-2">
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
