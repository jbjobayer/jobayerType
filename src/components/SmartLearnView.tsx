import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Flame,
  Keyboard,
  Lock,
  RotateCcw,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  BANGLA_JUKTO_UNITS,
  BANGLA_KAR_PHOLA_UNITS,
  BANGLA_LETTER_ORDER,
  ENGLISH_LETTER_ORDER,
  getStageMetas,
} from '../data/smartLearnCurriculum';
import {
  saveCloudSmartLearnHistoryEntry,
  saveCloudSmartLearnProfile,
  saveLocalSmartLearnHistory,
  saveLocalSmartLearnProfile,
} from '../services/smartLearnService';
import { isCloudSyncEligible } from '../services/progressService';
import {
  SmartLearnHistoryItem,
  SmartLearnLanguage,
  SmartLearnProfileData,
  SmartLearnStage,
} from '../types/typing';
import {
  AdaptiveRoundPrompt,
  applyRoundResults,
  computeDashboardTelemetry,
  createDefaultSmartLearnProfile,
  generateAdaptiveRound,
  getDefaultTargetWpm,
  RoundApplyOutcome,
} from '../utils/smartLearnEngine';
import {
  createKeystrokeTracker,
  getNextExpectedTargetChar,
} from '../utils/smartLearnKeystrokeTracker';
import { playKeySound } from '../utils/soundEffects';
import {
  formatClock,
  getTodayDateKey,
  splitGraphemes,
  toBanglaDigits,
} from '../utils/typingMetrics';
import { SmartLearnDashboard } from './SmartLearnDashboard';
import { SmartLearnKeyboard } from './SmartLearnKeyboard';

interface SmartLearnViewProps {
  user: User;
  profiles: { en: SmartLearnProfileData; bn: SmartLearnProfileData };
  history: SmartLearnHistoryItem[];
  onUpdateProfile: (profile: SmartLearnProfileData) => void;
  onAddHistoryItem: (item: SmartLearnHistoryItem) => void;
  soundEnabled: boolean;
}

type SmartLearnSubTab = 'practice' | 'dashboard';
type BanglaTelemetryFilter = 'letter' | 'kars' | 'jukto';

export const SmartLearnView: React.FC<SmartLearnViewProps> = ({
  user,
  profiles,
  history,
  onUpdateProfile,
  onAddHistoryItem,
  soundEnabled,
}) => {
  const [language, setLanguage] = useState<SmartLearnLanguage>('en');
  const [subTab, setSubTab] = useState<SmartLearnSubTab>('practice');
  const [bnUnitFilter, setBnUnitFilter] = useState<BanglaTelemetryFilter>('letter');
  const [confirmReset, setConfirmReset] = useState(false);

  const activeProfile = profiles[language];
  const stageMetas = useMemo(() => getStageMetas(language), [language]);
  const telemetry = useMemo(
    () => computeDashboardTelemetry(activeProfile),
    [activeProfile]
  );

  // Round typing state
  const [focusOverride, setFocusOverride] = useState<string[] | undefined>(undefined);
  const [roundPrompt, setRoundPrompt] = useState<AdaptiveRoundPrompt>(() =>
    generateAdaptiveRound(profiles.en)
  );
  const [typedText, setTypedText] = useState('');
  const [roundStatus, setRoundStatus] = useState<'idle' | 'running' | 'finished'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const [isRecentlyTyping, setIsRecentlyTyping] = useState(false);
  const [roundOutcome, setRoundOutcome] = useState<RoundApplyOutcome | null>(null);

  const hiddenInputRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);
  const typingPulseRef = useRef<number | null>(null);
  const roundStartMsRef = useRef<number | null>(null);
  const lastKeystrokeMsRef = useRef<number | null>(null);
  const latencySamplesRef = useRef<number[]>([]);
  const submittingRoundRef = useRef(false);
  const lastInitialRoundsRef = useRef(activeProfile.totalRounds);
  const keystrokeTrackerRef = useRef(
    createKeystrokeTracker(roundPrompt.words, language)
  );

  useEffect(() => {
    if (
      roundStatus === 'idle' &&
      typedText.length === 0 &&
      !focusOverride &&
      activeProfile.totalRounds !== lastInitialRoundsRef.current
    ) {
      lastInitialRoundsRef.current = activeProfile.totalRounds;
      const refreshed = generateAdaptiveRound(activeProfile);
      keystrokeTrackerRef.current = createKeystrokeTracker(
        refreshed.words,
        activeProfile.language
      );
      setRoundPrompt(refreshed);
    } else {
      lastInitialRoundsRef.current = activeProfile.totalRounds;
    }
  }, [activeProfile, focusOverride, roundStatus, typedText.length]);

  const clearHiddenInput = useCallback(() => {
    isComposingRef.current = false;
    if (hiddenInputRef.current) {
      hiddenInputRef.current.value = '';
    }
  }, []);

  const focusTypingCanvas = useCallback(() => {
    if (roundStatus === 'finished' || subTab !== 'practice') return;
    requestAnimationFrame(() => {
      hiddenInputRef.current?.focus({ preventScroll: true });
    });
  }, [roundStatus, subTab]);

  const startFreshRound = useCallback(
    (
      profileToUse: SmartLearnProfileData,
      options?: {
        stageOverride?: SmartLearnStage;
        focusUnitsOverride?: string[];
        previousText?: string;
      }
    ) => {
      const nextPrompt = generateAdaptiveRound(profileToUse, {
        stageOverride: options?.stageOverride,
        focusOverride: options?.focusUnitsOverride,
        previousText: options?.previousText,
      });
      keystrokeTrackerRef.current = createKeystrokeTracker(
        nextPrompt.words,
        profileToUse.language
      );
      submittingRoundRef.current = false;
      setRoundPrompt(nextPrompt);
      setTypedText('');
      setRoundStatus('idle');
      setElapsedSeconds(0);
      setRoundOutcome(null);
      roundStartMsRef.current = null;
      lastKeystrokeMsRef.current = null;
      latencySamplesRef.current = [];
      clearHiddenInput();
      requestAnimationFrame(() => {
        hiddenInputRef.current?.focus({ preventScroll: true });
      });
    },
    [clearHiddenInput]
  );

  // Switch between English Smart Learn and Bangla Smart Learn seamlessly
  const handleSwitchLanguage = (nextLang: SmartLearnLanguage) => {
    if (nextLang === language) return;
    setLanguage(nextLang);
    setFocusOverride(undefined);
    setConfirmReset(false);
    startFreshRound(profiles[nextLang]);
  };

  // Timer tick during active typing round
  useEffect(() => {
    if (roundStatus !== 'running') return;
    const id = window.setInterval(() => {
      if (roundStartMsRef.current) {
        const secs = Math.max(1, Math.floor((Date.now() - roundStartMsRef.current) / 1000));
        setElapsedSeconds(secs);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [roundStatus]);

  useEffect(() => {
    return () => {
      if (typingPulseRef.current) window.clearTimeout(typingPulseRef.current);
    };
  }, []);

  const pulseCaret = useCallback(() => {
    setIsRecentlyTyping(true);
    if (typingPulseRef.current) window.clearTimeout(typingPulseRef.current);
    typingPulseRef.current = window.setTimeout(() => {
      setIsRecentlyTyping(false);
    }, 520);
  }, []);

  const targetWords = roundPrompt.words;
  const normalizedTyped = typedText.normalize('NFC');
  const endsWithWhitespace = /\s$/.test(normalizedTyped);
  const typedTokens = normalizedTyped.trimStart().split(/\s+/).filter(Boolean);
  const completedCount = endsWithWhitespace
    ? typedTokens.length
    : Math.max(0, typedTokens.length - 1);
  const activeToken = endsWithWhitespace
    ? ''
    : (typedTokens[completedCount] ?? '');

  // Live metrics calculation during round
  const liveMetrics = useMemo(() => {
    if (!normalizedTyped) {
      return { wpm: 0, cpm: 0, accuracy: 100, progressPct: 0 };
    }
    let totalG = 0;
    let correctG = 0;
    let errors = 0;

    for (let i = 0; i < completedCount && i < targetWords.length; i++) {
      const expG = splitGraphemes(targetWords[i]);
      const typG = splitGraphemes(typedTokens[i] ?? '');
      totalG += Math.max(1, typG.length) + 1;
      if ((typedTokens[i] ?? '') === targetWords[i]) {
        correctG += expG.length + 1;
      } else {
        const minLen = Math.min(expG.length, typG.length);
        let match = 0;
        for (let j = 0; j < minLen; j++) {
          if (expG[j] === typG[j]) match += 1;
        }
        correctG += match + 1;
        errors += Math.max(1, Math.max(expG.length, typG.length) - match);
      }
    }

    if (!endsWithWhitespace && completedCount < targetWords.length && activeToken) {
      const expG = splitGraphemes(targetWords[completedCount]);
      const typG = splitGraphemes(activeToken);
      totalG += typG.length;
      for (let j = 0; j < typG.length; j++) {
        if (j < expG.length && typG[j] === expG[j]) correctG += 1;
        else errors += 1;
      }
    }

    const denom = Math.max(totalG, correctG + errors);
    const accuracy = denom > 0 ? Math.max(0, Number((((denom - errors) / denom) * 100).toFixed(1))) : 100;
    const charsWithSpaces = Array.from(normalizedTyped.replace(/[\r\n]+/g, '')).length;
    const elapsedMin = Math.max(elapsedSeconds, 1) / 60;
    const grossWpm = charsWithSpaces > 0 ? (charsWithSpaces / 5) / elapsedMin : 0;
    const wpm = Math.max(0, Math.round(grossWpm * (accuracy / 100)));
    const cpm = Math.round(charsWithSpaces / elapsedMin);

    const totalTargetChars = Math.max(1, Array.from(roundPrompt.text).length);
    const progressPct = Math.min(
      100,
      Math.round((charsWithSpaces / totalTargetChars) * 100)
    );

    return { wpm, cpm, accuracy, progressPct };
  }, [
    normalizedTyped,
    completedCount,
    targetWords,
    typedTokens,
    endsWithWhitespace,
    activeToken,
    elapsedSeconds,
    roundPrompt.text,
  ]);

  const finishRound = useCallback(
    (finalText: string) => {
      if (roundStatus === 'finished' || submittingRoundRef.current) return;
      submittingRoundRef.current = true;

      const now = Date.now();
      const durationSec = roundStartMsRef.current
        ? Math.max(1, Math.round((now - roundStartMsRef.current) / 1000))
        : Math.max(1, elapsedSeconds);

      const samples = latencySamplesRef.current;
      const avgKeystrokeMs =
        samples.length > 0
          ? Math.round(samples.reduce((s, v) => s + v, 0) / samples.length)
          : Math.round((durationSec * 1000) / Math.max(1, Array.from(finalText).length));

      const perKeyTelemetry = keystrokeTrackerRef.current.getSummary();

      const outcome = applyRoundResults(activeProfile, {
        targetText: roundPrompt.text,
        typedText: finalText,
        durationSeconds: durationSec,
        avgKeystrokeMs,
        focusUnits: roundPrompt.focusUnits,
        stage: roundPrompt.stage,
        perKeyTelemetry,
      });

      setRoundStatus('finished');
      setElapsedSeconds(durationSec);
      setRoundOutcome(outcome);
      if (soundEnabled) playKeySound('complete');

      // Persist locally first so page reload never loses state
      saveLocalSmartLearnProfile(outcome.updatedProfile);
      onUpdateProfile(outcome.updatedProfile);

      const historyItem: SmartLearnHistoryItem = {
        id: `sl_${now}_${Math.random().toString(36).slice(2, 7)}`,
        userId: user.uid,
        language,
        stage: roundPrompt.stage,
        wpm: outcome.wpm,
        cpm: outcome.cpm,
        accuracy: outcome.accuracy,
        durationSeconds: durationSec,
        charsTyped: outcome.charsTyped,
        focusKeys: roundPrompt.focusUnits.slice(0, 10),
        weakKeysFound: outcome.weakUnitsFound.slice(0, 10),
        dateKey: getTodayDateKey(),
        createdAtMs: now,
        synced: isCloudSyncEligible(user),
      };

      onAddHistoryItem(historyItem);
      saveLocalSmartLearnHistory(user.uid, [historyItem, ...history]);

      if (isCloudSyncEligible(user)) {
        saveCloudSmartLearnProfile(user, outcome.updatedProfile).catch((err) =>
          console.error(err)
        );
        saveCloudSmartLearnHistoryEntry(user, historyItem).catch((err) =>
          console.error(err)
        );
      }
    },
    [
      roundStatus,
      elapsedSeconds,
      activeProfile,
      roundPrompt,
      soundEnabled,
      onUpdateProfile,
      user,
      language,
      onAddHistoryItem,
      history,
    ]
  );

  const commitTypedValue = useCallback(
    (nextVal: string, addedChars: boolean) => {
      if (roundStatus === 'finished' || submittingRoundRef.current) return;

      const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
      keystrokeTrackerRef.current.recordCommit(nextVal, perfNow);

      const now = Date.now();
      if (roundStatus === 'idle' && nextVal.length > 0) {
        setRoundStatus('running');
        roundStartMsRef.current = now;
        lastKeystrokeMsRef.current = now;
      } else if (addedChars) {
        if (lastKeystrokeMsRef.current) {
          const delta = now - lastKeystrokeMsRef.current;
          if (delta >= 40 && delta <= 2500) {
            latencySamplesRef.current.push(delta);
          }
        }
        lastKeystrokeMsRef.current = now;
      }

      pulseCaret();
      setTypedText(nextVal);
      if (soundEnabled && addedChars) {
        playKeySound('click');
      }

      const normalizedNext = nextVal.normalize('NFC');
      const endsWithSpace = /\s$/.test(normalizedNext);
      const tokens = normalizedNext.trimStart().split(/\s+/).filter(Boolean);
      const lastTarget = targetWords[targetWords.length - 1] ?? '';
      if (
        tokens.length >= targetWords.length &&
        (endsWithSpace || tokens[targetWords.length - 1] === lastTarget)
      ) {
        finishRound(normalizedNext);
      }
    },
    [roundStatus, pulseCaret, soundEnabled, targetWords, finishRound]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (roundStatus === 'finished') return;
    const rawVal = e.currentTarget.value;
    if (isComposingRef.current) {
      if (roundStatus === 'idle' && rawVal.length > 0) {
        setRoundStatus('running');
        roundStartMsRef.current = Date.now();
        lastKeystrokeMsRef.current = Date.now();
      }
      pulseCaret();
      setTypedText(rawVal);
      return;
    }
    commitTypedValue(rawVal, rawVal.length > typedText.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const nativeEvent = e.nativeEvent as KeyboardEvent;
    if (nativeEvent.isComposing || e.key === 'Process' || e.keyCode === 229) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      startFreshRound(activeProfile, {
        focusUnitsOverride: focusOverride,
        previousText: roundPrompt.text,
      });
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      return;
    }
    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
    ) {
      e.preventDefault();
    }
  };

  // Allow quick Enter shortcut on finished summary to launch next adaptive round immediately
  useEffect(() => {
    if (subTab !== 'practice' || roundStatus !== 'finished') return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        setFocusOverride(undefined);
        startFreshRound(activeProfile, { previousText: roundPrompt.text });
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [subTab, roundStatus, activeProfile, roundPrompt.text, startFreshRound]);

  const handleSelectStage = (stage: SmartLearnStage) => {
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      currentStage: stage,
      updatedAtMs: Date.now(),
    };
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
    setFocusOverride(undefined);
    startFreshRound(updated, { stageOverride: stage });
  };

  const handleToggleAutoDifficulty = () => {
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      autoDifficulty: !activeProfile.autoDifficulty,
      updatedAtMs: Date.now(),
    };
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleDrillUnit = (units: string[]) => {
    setFocusOverride(units);
    setSubTab('practice');
    // Pick appropriate stage if drilling Bangla kars or jukto
    let targetStage: SmartLearnStage | undefined;
    if (language === 'bn' && units.length > 0) {
      const sample = units[0];
      if (BANGLA_JUKTO_UNITS.includes(sample)) targetStage = 3;
      else if (BANGLA_KAR_PHOLA_UNITS.includes(sample)) targetStage = 2;
    }
    startFreshRound(activeProfile, {
      stageOverride: targetStage,
      focusUnitsOverride: units,
    });
  };

  const handleUpdateTargetWpm = (nextTargetWpm: number) => {
    const clamped = Math.max(15, Math.min(85, Math.round(nextTargetWpm)));
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      targetWpm: clamped,
      updatedAtMs: Date.now(),
    };
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleToggleKeyboardHint = () => {
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      showKeyboardHint: !(activeProfile.showKeyboardHint ?? true),
      updatedAtMs: Date.now(),
    };
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleToggleHeatmap = () => {
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      showHeatmap: !(activeProfile.showHeatmap ?? true),
      updatedAtMs: Date.now(),
    };
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleResetLanguageTrack = () => {
    const fresh = createDefaultSmartLearnProfile(user.uid, language);
    saveLocalSmartLearnProfile(fresh);
    onUpdateProfile(fresh);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, fresh).catch((err) => console.error(err));
    }
    setConfirmReset(false);
    setFocusOverride(undefined);
    startFreshRound(fresh);
  };

  // Key grid items to display in telemetry strip
  const displayedTelemetryUnits = useMemo(() => {
    if (language === 'en') {
      const byUnit = new Map(telemetry.allUnits.map((u) => [u.unit, u]));
      return ENGLISH_LETTER_ORDER.map((ch) => byUnit.get(ch)!).filter(Boolean);
    }
    const sourceOrder =
      bnUnitFilter === 'letter'
        ? BANGLA_LETTER_ORDER
        : bnUnitFilter === 'kars'
          ? BANGLA_KAR_PHOLA_UNITS
          : BANGLA_JUKTO_UNITS;
    const byUnit = new Map(telemetry.allUnits.map((u) => [u.unit, u]));
    return sourceOrder.map((ch) => byUnit.get(ch)!).filter(Boolean);
  }, [language, bnUnitFilter, telemetry.allUnits]);

  const unitMetricsByKey = useMemo(
    () => new Map(telemetry.allUnits.map((u) => [u.unit, u])),
    [telemetry.allUnits]
  );

  const nextTargetChar = useMemo(() => {
    if (roundStatus === 'finished') return '';
    return getNextExpectedTargetChar(targetWords, typedText, language);
  }, [roundStatus, targetWords, typedText, language]);

  const activeTargetWpm = activeProfile.targetWpm ?? getDefaultTargetWpm(language);
  const showKeyboard = activeProfile.showKeyboardHint ?? true;
  const showHeatmap = activeProfile.showHeatmap ?? true;

  const currentStageMeta =
    stageMetas.find((s) => s.stage === roundPrompt.stage) ?? stageMetas[0];

  return (
    <div className="space-y-6">
      {/* Smart Learn Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Smart Learn
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70">
              অ্যাডাপ্টিভ সিস্টেম
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            আপনার দুর্বল অক্ষর বিশ্লেষণ করে স্বয়ংক্রিয়ভাবে নতুন অনুশীলন তৈরি হয়
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Independent Language Track Switcher: English Smart Learn vs বাংলা Smart Learn */}
          <div
            role="group"
            aria-label="Smart Learn ভাষা নির্বাচন"
            className="neu-well p-1 rounded-xl inline-flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => handleSwitchLanguage('en')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                language === 'en'
                  ? 'neu-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              English Smart Learn
            </button>
            <button
              type="button"
              onClick={() => handleSwitchLanguage('bn')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                language === 'bn'
                  ? 'neu-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              বাংলা Smart Learn
            </button>
          </div>

          {/* Sub-view Toggle: Practice vs Progress Dashboard */}
          <div className="neu-well p-1 rounded-xl inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab('practice')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                subTab === 'practice'
                  ? 'neu-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>অনুশীলন</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('dashboard')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                subTab === 'dashboard'
                  ? 'neu-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>ড্যাশবোর্ড</span>
            </button>
          </div>
        </div>
      </div>

      {subTab === 'dashboard' ? (
        <SmartLearnDashboard
          profile={activeProfile}
          history={history}
          onDrillFocusUnits={handleDrillUnit}
          onStartPractice={() => {
            setSubTab('practice');
            focusTypingCanvas();
          }}
        />
      ) : (
        <div className="space-y-5">
          {/* Curriculum Stage Stepper & Auto-Difficulty Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {stageMetas.map((s) => {
                const isActive = activeProfile.currentStage === s.stage;
                return (
                  <button
                    key={s.stage}
                    type="button"
                    onClick={() => handleSelectStage(s.stage)}
                    title={s.subtitleBn}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
                    }`}
                  >
                    {s.titleBn}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">লক্ষ্য গতি:</span>
                <button
                  type="button"
                  onClick={() => handleUpdateTargetWpm(activeTargetWpm - 5)}
                  className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="লক্ষ্য গতি কমান"
                >
                  -
                </button>
                <span className="font-mono-tabular font-bold text-blue-600 dark:text-blue-400">
                  {activeTargetWpm} WPM
                </span>
                <button
                  type="button"
                  onClick={() => handleUpdateTargetWpm(activeTargetWpm + 5)}
                  className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="লক্ষ্য গতি বাড়ান"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleKeyboardHint}
                aria-pressed={showKeyboard}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                  showKeyboard
                    ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>কীবোর্ড গাইড</span>
              </button>

              <button
                type="button"
                onClick={handleToggleAutoDifficulty}
                aria-pressed={activeProfile.autoDifficulty}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                  activeProfile.autoDifficulty
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>
                  অটো-কঠিনতা: {activeProfile.autoDifficulty ? 'চালু' : 'বন্ধ'}
                </span>
              </button>

              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-2.5 h-8">
                  <button
                    type="button"
                    onClick={handleResetLanguageTrack}
                    className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline"
                  >
                    রিসেট নিশ্চিত
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    বাতিল
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  রিসেট
                </button>
              )}
            </div>
          </div>

          {/* Per-Key Mastery Strip (Click any key/unit to drill it) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>অক্ষর দক্ষতা মিটার</span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  (যেকোনো অক্ষরে ক্লিক করলে সেটির অনুশীলন শুরু হবে)
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'bn' && (
                  <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg mr-1">
                    {(
                      [
                        { id: 'letter', label: 'বর্ণ' },
                        { id: 'kars', label: 'কার/ফলা' },
                        { id: 'jukto', label: 'যুক্তবর্ণ' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setBnUnitFilter(f.id)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                          bnUnitFilter === f.id
                            ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> সবল
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-blue-500" /> অনুশীলনরত
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-500" /> দুর্বল
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {displayedTelemetryUnits.map((item) => {
                const isPrimaryTarget = roundPrompt.primaryFocusKey === item.unit;
                const isFocusedUnit = roundPrompt.focusUnits.includes(item.unit);
                const isLocked =
                  language === 'en' || bnUnitFilter === 'letter'
                    ? item.status === 'locked'
                    : false;

                const statusStyles = isLocked
                  ? 'bg-slate-100/70 dark:bg-slate-950 border-slate-200/60 dark:border-slate-800/70 text-slate-400 dark:text-slate-600 opacity-60'
                  : item.status === 'weak'
                    ? 'bg-red-50 dark:bg-red-950/45 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                    : item.status === 'strong'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300';

                const fillBarColor =
                  item.status === 'weak'
                    ? 'bg-red-500'
                    : item.status === 'strong'
                      ? 'bg-emerald-500'
                      : 'bg-blue-500';

                return (
                  <button
                    key={item.unit}
                    type="button"
                    onClick={() => handleDrillUnit([item.unit])}
                    title={
                      isLocked
                        ? `${item.unit} — ক্লিক করে সরাসরি অনুশীলন করুন`
                        : `${item.unit} · সঠিকতা ${item.accuracy}% · গতি ${item.unitWpm} WPM · আত্মবিশ্বাস ${item.confidence}%`
                    }
                    className={`relative min-w-[36px] h-10 px-2 pb-1 rounded-lg border text-sm font-bold inline-flex items-center justify-center gap-1 transition-all overflow-hidden ${statusStyles} ${
                      isPrimaryTarget
                        ? 'ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-slate-900'
                        : isFocusedUnit
                          ? 'ring-1 ring-blue-400/70'
                          : ''
                    }`}
                  >
                    <span>{language === 'en' ? item.unit.toUpperCase() : item.unit}</span>
                    {isLocked && <Lock className="w-2.5 h-2.5 opacity-60" />}
                    {!isLocked && item.attempts > 0 && (
                      <span className="absolute bottom-0 inset-x-0 h-[3px] bg-slate-200/70 dark:bg-slate-800">
                        <span
                          className={`block h-full ${fillBarColor}`}
                          style={{ width: `${Math.min(100, Math.max(8, item.confidence))}%` }}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minimal Monkeytype-Style Direct Typing Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_6px_30px_rgba(15,23,42,0.04)] overflow-hidden relative">
            {/* Top 2px live progress bar */}
            <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-150"
                style={{
                  width: `${roundStatus === 'finished' ? 100 : liveMetrics.progressPct}%`,
                }}
              />
            </div>

            {/* Clean Top Metric Strip */}
            <div className="px-5 sm:px-7 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                    গতি (WPM)
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
                    {roundStatus === 'finished' && roundOutcome
                      ? roundOutcome.wpm
                      : liveMetrics.wpm}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                    সঠিকতা
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                    {roundStatus === 'finished' && roundOutcome
                      ? roundOutcome.accuracy
                      : liveMetrics.accuracy}
                    %
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                    অগ্রগতি
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-slate-800 dark:text-slate-200">
                    {roundStatus === 'finished' ? 100 : liveMetrics.progressPct}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                    সময়
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-slate-600 dark:text-slate-300">
                    {formatClock(elapsedSeconds)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-lg">
                  <span className="text-slate-400">টার্গেট:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">
                    {roundPrompt.focusUnits.join('  ')}
                  </span>
                </div>

                {focusOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusOverride(undefined);
                      startFreshRound(activeProfile, { previousText: roundPrompt.text });
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 transition-colors"
                  >
                    অটো ফোকাসে ফিরুন
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    startFreshRound(activeProfile, {
                      stageOverride: roundPrompt.stage,
                      focusUnitsOverride: focusOverride,
                      previousText: roundPrompt.text,
                    })
                  }
                  title="নতুন রাউন্ড (Esc)"
                  className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>নতুন লেখা</span>
                </button>
              </div>
            </div>

            {roundStatus === 'finished' && roundOutcome ? (
              /* Round Evaluation View */
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        রাউন্ড সম্পন্ন হয়েছে!
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {currentStageMeta.titleBn} · {formatClock(elapsedSeconds)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {roundOutcome.weakUnitsFound.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDrillUnit(roundOutcome.weakUnitsFound.slice(0, 4))
                        }
                        className="h-10 px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span>
                          ভুল হওয়া ({roundOutcome.weakUnitsFound.slice(0, 3).join(', ')}) চর্চা করুন
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setFocusOverride(undefined);
                        startFreshRound(activeProfile, { previousText: roundPrompt.text });
                      }}
                      className="neu-btn-primary h-10 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <span>পরবর্তী রাউন্ড</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Adaptive Highlights: Newly Unlocked / Stage Up */}
                {(roundOutcome.newlyUnlocked.length > 0 || roundOutcome.stageAdvancedTo) && (
                  <div className="p-4 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center gap-4 text-sm">
                    {roundOutcome.newlyUnlocked.length > 0 && (
                      <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-semibold">
                        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>
                          নতুন অক্ষর আনলক হয়েছে:{' '}
                          <strong className="text-base px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-700">
                            {roundOutcome.newlyUnlocked.join(', ')}
                          </strong>
                        </span>
                      </div>
                    )}
                    {roundOutcome.stageAdvancedTo && (
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                        <TrendingUp className="w-4 h-4" />
                        <span>
                          উন্নীত! নতুন ধাপ:{' '}
                          {
                            stageMetas.find((s) => s.stage === roundOutcome.stageAdvancedTo)
                              ?.titleBn
                          }
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* 4 Result Boxes */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/70">
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-300">
                      গতি (WPM)
                    </span>
                    <p className="mt-1 text-3xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
                      {roundOutcome.wpm}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      CPM
                    </span>
                    <p className="mt-1 text-3xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                      {roundOutcome.cpm}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      সঠিকতা
                    </span>
                    <p className="mt-1 text-3xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                      {roundOutcome.accuracy}%
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ভুল সংখ্যা
                    </span>
                    <p className="mt-1 text-3xl font-bold font-mono-tabular text-slate-800 dark:text-slate-200">
                      {toBanglaDigits(roundOutcome.errorCount)}
                    </p>
                  </div>
                </div>

                {/* Per-Unit Breakdown & Confusion Matrix Summary for This Round */}
                {roundOutcome.roundUnitBreakdown.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold">
                        এই রাউন্ডে প্রতি-অক্ষরের গতি ও নির্ভুলতা:
                      </span>
                      {roundOutcome.correctedErrors > 0 && (
                        <span>
                          Backspace দিয়ে সংশোধিত ভুল:{' '}
                          <strong className="text-amber-600 dark:text-amber-400 font-mono-tabular">
                            {toBanglaDigits(roundOutcome.correctedErrors)}
                          </strong>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {roundOutcome.roundUnitBreakdown.slice(0, 16).map((u) => (
                        <span
                          key={u.unit}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-mono-tabular inline-flex items-center gap-1.5 ${
                            u.misses > 0
                              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                              : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <span className="font-bold text-sm">{u.unit}</span>
                          {u.unitWpm ? (
                            <span className="opacity-75">{u.unitWpm} WPM ·</span>
                          ) : null}
                          {u.misses > 0 ? (
                            <span>{toBanglaDigits(u.misses)} ভুল</span>
                          ) : (
                            <span>{toBanglaDigits(u.hits)} সঠিক</span>
                          )}
                        </span>
                      ))}
                    </div>

                    {roundOutcome.confusionPairsFound.length > 0 && (
                      <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">এই রাউন্ডের বিভ্রান্তি:</span>
                        {roundOutcome.confusionPairsFound.map((p) => (
                          <span
                            key={`${p.expected}->${p.actual}`}
                            className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 font-mono-tabular"
                          >
                            {p.expected} → {p.actual} ({toBanglaDigits(p.count)})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <span>পরবর্তী অ্যাডাপ্টিভ রাউন্ড শুরু করতে Enter চাপুন</span>
                  <button
                    type="button"
                    onClick={() => setSubTab('dashboard')}
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <span>সম্পূর্ণ ড্যাশবোর্ড দেখুন</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              /* Direct Monkeytype-Style Passage Canvas (NO visible input box) */
              <div className="relative">
                <textarea
                  key={`smartlearn-input-${language}`}
                  id="smartlearn-direct-input"
                  ref={hiddenInputRef}
                  aria-label="Smart Learn সরাসরি টাইপিং ইনপুট"
                  lang={language}
                  defaultValue=""
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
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
                      finalComposed.length > typedText.length
                    );
                  }}
                  spellCheck={false}
                  autoComplete="off"
                  className="absolute top-6 left-6 w-px h-6 opacity-0 pointer-events-none p-0 m-0 border-0 outline-none resize-none overflow-hidden"
                />

                <div
                  onClick={focusTypingCanvas}
                  className="px-6 py-10 sm:px-10 sm:py-12 cursor-text select-none"
                >
                  <label htmlFor="smartlearn-direct-input" className="block cursor-text">
                    <p
                      className={`typing-passage text-2xl sm:text-[28px] leading-[1.95] flex flex-wrap gap-x-3.5 gap-y-3 justify-center ${
                        language === 'bn' ? 'font-normal' : 'tracking-wide'
                      }`}
                    >
                      {targetWords.map((word, wIdx) => {
                        const expG = splitGraphemes(word);

                        if (wIdx < completedCount) {
                          const typedWord = typedTokens[wIdx] ?? '';
                          const typG = splitGraphemes(typedWord);
                          const hasErr = typedWord !== word;
                          const extraG = typG.slice(expG.length);

                          return (
                            <span
                              key={wIdx}
                              className={
                                hasErr
                                  ? 'underline decoration-red-400/75 decoration-1 underline-offset-[6px]'
                                  : undefined
                              }
                            >
                              {expG.map((g, gIdx) => {
                                if (gIdx < typG.length) {
                                  const ok = typG[gIdx] === g;
                                  return (
                                    <span
                                      key={gIdx}
                                      className={
                                        ok
                                          ? 'text-slate-900 dark:text-slate-100'
                                          : 'text-red-600 dark:text-red-400 bg-red-100/75 dark:bg-red-950/60 rounded-[2px]'
                                      }
                                    >
                                      {g}
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    key={gIdx}
                                    className="text-red-500/75 dark:text-red-400/75 underline decoration-red-400/80 decoration-2 underline-offset-4"
                                  >
                                    {g}
                                  </span>
                                );
                              })}
                              {extraG.map((eg, eIdx) => (
                                <span
                                  key={`ex-${eIdx}`}
                                  className="text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-900/50 rounded-[2px]"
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
                          const cursorAtEnd = actG.length >= expG.length;
                          const caretClass = `pointer-events-none absolute start-0 top-[0.14em] bottom-[0.14em] w-[2.5px] rounded-full bg-blue-600 dark:bg-blue-400 ${
                            !isFocused
                              ? 'opacity-40'
                              : isRecentlyTyping
                                ? 'typing-caret-solid'
                                : 'typing-caret'
                          }`;

                          return (
                            <span key={wIdx} className="relative">
                              {expG.map((g, gIdx) => {
                                const isCaretHere = gIdx === actG.length;
                                const isTyped = gIdx < actG.length;
                                const ok = isTyped && actG[gIdx] === g;

                                return (
                                  <span key={gIdx} className="relative inline">
                                    {isCaretHere && (
                                      <span aria-hidden="true" className={caretClass} />
                                    )}
                                    <span
                                      className={
                                        !isTyped
                                          ? 'text-slate-400 dark:text-slate-500'
                                          : ok
                                            ? 'text-slate-900 dark:text-slate-100'
                                            : 'text-red-600 dark:text-red-400 bg-red-100/75 dark:bg-red-950/60 rounded-[2px]'
                                      }
                                    >
                                      {g}
                                    </span>
                                  </span>
                                );
                              })}
                              {extraActG.map((eg, eIdx) => (
                                <span
                                  key={`act-ex-${eIdx}`}
                                  className="text-red-700 dark:text-red-300 bg-red-100/80 dark:bg-red-900/50 rounded-[2px]"
                                >
                                  {eg}
                                </span>
                              ))}
                              {cursorAtEnd && (
                                <span className="relative inline-block w-0 h-[1.1em] align-middle">
                                  <span
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute start-0 top-0 bottom-0 w-[2.5px] rounded-full bg-blue-600 dark:bg-blue-400 ${
                                      !isFocused
                                        ? 'opacity-40'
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
                          <span key={wIdx} className="text-slate-400 dark:text-slate-500">
                            {word}
                          </span>
                        );
                      })}
                    </p>
                  </label>
                </div>

                {/* Quiet Footer Guidance inside Typing Workspace */}
                <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {roundPrompt.roundReasonBn} · {toBanglaDigits(roundPrompt.composition.weakPct)}% দুর্বল/ধীর · {toBanglaDigits(roundPrompt.composition.revisionPct)}% রিভিশন
                  </span>
                  <div className="flex items-center gap-3">
                    {!isFocused && (
                      <button
                        type="button"
                        onClick={focusTypingCanvas}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        টাইপ করতে এখানে ক্লিক করুন
                      </button>
                    )}
                    {language === 'bn' && (
                      <span>কম্পিউটারের ইউনিকোড বাংলা কীবোর্ড দিয়ে সরাসরি টাইপ করুন</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        startFreshRound(activeProfile, {
                          stageOverride: roundPrompt.stage,
                          focusUnitsOverride: focusOverride,
                        })
                      }
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>রিস্টার্ট (Esc)</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {roundStatus !== 'finished' && showKeyboard && (
            <SmartLearnKeyboard
              language={language}
              nextTargetChar={nextTargetChar}
              unitMetricsByKey={unitMetricsByKey}
              showHeatmap={showHeatmap}
              onToggleHeatmap={handleToggleHeatmap}
              onDrillUnit={(u) => handleDrillUnit([u])}
            />
          )}
        </div>
      )}
    </div>
  );
};
