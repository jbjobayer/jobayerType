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
  Maximize2,
  Minimize2,
  RotateCcw,
  Settings,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  BANGLA_JUKTO_UNITS,
  BANGLA_KAR_PHOLA_UNITS,
  BANGLA_LETTER_ORDER,
  BANGLA_STARTER_JUKTO,
  BANGLA_STARTER_KARS,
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
  classifyBanglaUnit,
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

interface RoundMetricSnapshot {
  wpm: number;
  wpmDelta: number | null;
  accuracy: number;
  accDelta: number | null;
  score: number;
  scoreDelta: number | null;
  newlyUnlocked: string[];
  stageAdvancedTo: SmartLearnStage | null;
}

function computeProfileScore(profile: SmartLearnProfileData): number {
  const hitPoints = Object.values(profile.keyStats).reduce(
    (sum, s) => sum + (s?.hits ?? 0) * 4,
    0
  );
  return hitPoints + profile.totalRounds * 45;
}

function formatDelta(val: number | null, suffix = ''): string | null {
  if (val === null || val === 0) return null;
  const arrow = val > 0 ? '↑+' : '↓';
  return `${arrow}${Number.isInteger(val) ? val : val.toFixed(1)}${suffix}`;
}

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
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [focusMode, setFocusMode] = useState(false);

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
  const [lastMetricSnapshot, setLastMetricSnapshot] =
    useState<RoundMetricSnapshot | null>(null);
  const [inlineToast, setInlineToast] = useState<{
    message: string;
    highlight?: string;
    isMilestone?: boolean;
  } | null>(null);

  const hiddenInputRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);
  const typingPulseRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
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
    setLastMetricSnapshot(null);
    setInlineToast(null);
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
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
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
    const accuracy =
      denom > 0 ? Math.max(0, Number((((denom - errors) / denom) * 100).toFixed(1))) : 100;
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
      const prevScore = computeProfileScore(activeProfile);
      const prevLastWpm = lastMetricSnapshot?.wpm ?? (activeProfile.avgWpm || null);
      const prevLastAcc = lastMetricSnapshot?.accuracy ?? (activeProfile.totalRounds > 0 ? activeProfile.avgAccuracy : null);

      const outcome = applyRoundResults(activeProfile, {
        targetText: roundPrompt.text,
        typedText: finalText,
        durationSeconds: durationSec,
        avgKeystrokeMs,
        focusUnits: roundPrompt.focusUnits,
        stage: roundPrompt.stage,
        perKeyTelemetry,
      });

      const nextScore = computeProfileScore(outcome.updatedProfile);
      const nextSnapshot: RoundMetricSnapshot = {
        wpm: outcome.wpm,
        wpmDelta: prevLastWpm !== null ? Number((outcome.wpm - prevLastWpm).toFixed(1)) : null,
        accuracy: outcome.accuracy,
        accDelta:
          prevLastAcc !== null ? Number((outcome.accuracy - prevLastAcc).toFixed(1)) : null,
        score: nextScore,
        scoreDelta: nextScore - prevScore,
        newlyUnlocked: outcome.newlyUnlocked,
        stageAdvancedTo: outcome.stageAdvancedTo,
      };
      setLastMetricSnapshot(nextSnapshot);

      if (soundEnabled) playKeySound('complete');

      // Prevent useEffect from double-generating when activeProfile updates
      lastInitialRoundsRef.current = outcome.updatedProfile.totalRounds;

      // Persist locally & cloud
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

      if (autoAdvance) {
        // Keybr-style automatic seamless transition to the next adaptive lesson!
        const nextPrompt = generateAdaptiveRound(outcome.updatedProfile, {
          focusOverride: focusOverride,
          previousText: roundPrompt.text,
        });

        clearHiddenInput();
        setTypedText('');
        setRoundStatus('idle');
        setElapsedSeconds(0);
        setRoundOutcome(null);
        roundStartMsRef.current = null;
        lastKeystrokeMsRef.current = null;
        latencySamplesRef.current = [];
        keystrokeTrackerRef.current = createKeystrokeTracker(
          nextPrompt.words,
          outcome.updatedProfile.language
        );
        setRoundPrompt(nextPrompt);
        submittingRoundRef.current = false;

        // Show non-blocking inline milestone / completion notice
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        if (outcome.stageAdvancedTo) {
          const stMeta = stageMetas.find((s) => s.stage === outcome.stageAdvancedTo);
          setInlineToast({
            message: `ধাপ সম্পন্ন! নতুন ধাপে উন্নীত হয়েছেন: ${stMeta?.titleBn ?? ''}`,
            isMilestone: true,
          });
        } else if (outcome.newlyUnlocked.length > 0) {
          setInlineToast({
            message: `নতুন অক্ষর আনলক হয়েছে:`,
            highlight: outcome.newlyUnlocked
              .map((u) => (language === 'en' ? u.toUpperCase() : u))
              .join(', '),
            isMilestone: true,
          });
        } else {
          setInlineToast({
            message: `রাউন্ড সম্পন্ন: ${outcome.wpm} WPM · ${outcome.accuracy}% সঠিকতা — পরবর্তী ধাপ লোড হয়েছে`,
            isMilestone: false,
          });
        }
        toastTimerRef.current = window.setTimeout(() => {
          setInlineToast(null);
        }, 4200);

        requestAnimationFrame(() => {
          hiddenInputRef.current?.focus({ preventScroll: true });
        });
      } else {
        setRoundStatus('finished');
        setElapsedSeconds(durationSec);
        setRoundOutcome(outcome);
      }
    },
    [
      roundStatus,
      elapsedSeconds,
      activeProfile,
      lastMetricSnapshot,
      roundPrompt,
      soundEnabled,
      onUpdateProfile,
      user,
      language,
      onAddHistoryItem,
      history,
      autoAdvance,
      focusOverride,
      clearHiddenInput,
      stageMetas,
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
    if (roundStatus === 'finished' || submittingRoundRef.current) return;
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

  // Allow quick Enter shortcut if Auto-Advance was turned off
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
    let nextUnlocked = [...activeProfile.unlockedUnits];
    const unlockedSet = new Set(nextUnlocked);
    if (language === 'bn' && stage >= 2) {
      const hasKar = nextUnlocked.some((u) => classifyBanglaUnit(u) === 'kars');
      if (!hasKar) {
        for (const k of BANGLA_STARTER_KARS) {
          if (!unlockedSet.has(k) && nextUnlocked.length < 115) {
            unlockedSet.add(k);
            nextUnlocked.push(k);
          }
        }
      }
      if (stage >= 3) {
        const hasJukto = nextUnlocked.some((u) => classifyBanglaUnit(u) === 'jukto');
        if (!hasJukto) {
          for (const j of BANGLA_STARTER_JUKTO) {
            if (!unlockedSet.has(j) && nextUnlocked.length < 115) {
              unlockedSet.add(j);
              nextUnlocked.push(j);
            }
          }
        }
      }
    }

    const updated: SmartLearnProfileData = {
      ...activeProfile,
      currentStage: stage,
      unlockedUnits: nextUnlocked,
      updatedAtMs: Date.now(),
    };
    lastInitialRoundsRef.current = updated.totalRounds;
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
    lastInitialRoundsRef.current = updated.totalRounds;
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleDrillUnit = (units: string[]) => {
    const unlockedSet = new Set(
      language === 'en'
        ? activeProfile.unlockedUnits.map((u) => u.toLowerCase())
        : activeProfile.unlockedUnits
    );
    const validUnits = units.filter((u) =>
      unlockedSet.has(language === 'en' ? u.toLowerCase() : u)
    );
    if (validUnits.length === 0) return;

    setFocusOverride(validUnits);
    setSubTab('practice');
    let targetStage: SmartLearnStage | undefined;
    if (language === 'bn' && validUnits.length > 0) {
      const sample = validUnits[0];
      if (BANGLA_JUKTO_UNITS.includes(sample)) targetStage = 3;
      else if (BANGLA_KAR_PHOLA_UNITS.includes(sample)) targetStage = 2;
    }
    startFreshRound(activeProfile, {
      stageOverride: targetStage,
      focusUnitsOverride: validUnits,
    });
  };

  const handleUpdateTargetWpm = (nextTargetWpm: number) => {
    const clamped = Math.max(15, Math.min(85, Math.round(nextTargetWpm)));
    const updated: SmartLearnProfileData = {
      ...activeProfile,
      targetWpm: clamped,
      updatedAtMs: Date.now(),
    };
    lastInitialRoundsRef.current = updated.totalRounds;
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
    lastInitialRoundsRef.current = updated.totalRounds;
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
    lastInitialRoundsRef.current = updated.totalRounds;
    saveLocalSmartLearnProfile(updated);
    onUpdateProfile(updated);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, updated).catch((err) => console.error(err));
    }
  };

  const handleResetLanguageTrack = () => {
    const fresh = createDefaultSmartLearnProfile(user.uid, language);
    lastInitialRoundsRef.current = fresh.totalRounds;
    saveLocalSmartLearnProfile(fresh);
    onUpdateProfile(fresh);
    if (isCloudSyncEligible(user)) {
      saveCloudSmartLearnProfile(user, fresh).catch((err) => console.error(err));
    }
    setConfirmReset(false);
    setFocusOverride(undefined);
    setLastMetricSnapshot(null);
    setInlineToast(null);
    startFreshRound(fresh);
  };

  // Key grid items for Keybr "All keys" row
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

  // Keybr Telemetry Row calculations
  const primaryUnitMetric = unitMetricsByKey.get(roundPrompt.primaryFocusKey);
  const profileScore = computeProfileScore(activeProfile);
  const displayedWpm =
    roundStatus === 'running'
      ? liveMetrics.wpm
      : lastMetricSnapshot?.wpm ?? activeProfile.avgWpm;
  const displayedAccuracy =
    roundStatus === 'running'
      ? liveMetrics.accuracy
      : lastMetricSnapshot?.accuracy ??
        (activeProfile.totalRounds > 0 ? activeProfile.avgAccuracy : 100);
  const displayedScore = lastMetricSnapshot?.score ?? profileScore;

  const wpmDeltaText =
    roundStatus === 'idle' ? formatDelta(lastMetricSnapshot?.wpmDelta ?? null, ' wpm') : null;
  const accDeltaText =
    roundStatus === 'idle' ? formatDelta(lastMetricSnapshot?.accDelta ?? null, '%') : null;
  const scoreDeltaText =
    roundStatus === 'idle' ? formatDelta(lastMetricSnapshot?.scoreDelta ?? null) : null;

  const todayKey = getTodayDateKey();
  const todaySeconds = activeProfile.dailyStats[todayKey]?.seconds ?? 0;
  const dailyGoalMinutes = 20;
  const dailyGoalPct = Math.min(
    100,
    Math.round((todaySeconds / (dailyGoalMinutes * 60)) * 100)
  );

  const learningRateLabel = !primaryUnitMetric || primaryUnitMetric.attempts < 4
    ? 'অনিশ্চিত (Uncertain)'
    : primaryUnitMetric.status === 'strong'
      ? 'দক্ষ (Confident)'
      : primaryUnitMetric.status === 'weak'
        ? 'উন্নতি প্রয়োজন'
        : 'অগ্রসর হচ্ছে';

  return (
    <div className="space-y-5">
      {/* Top Language & Mode Header (hidden in Focus Mode for ultra-clean distraction-free typing) */}
      {!focusMode && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Smart Learn
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Keybr-স্টাইল অ্যাডাপ্টিভ টাইপিং · শেষ হলেই স্বয়ংক্রিয়ভাবে পরবর্তী ধাপ আসবে
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Independent Language Switcher: English vs Bangla */}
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

            {/* Practice vs Dashboard Sub-Tab */}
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
      )}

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
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Non-blocking Round Auto-Advance Notification Banner */}
          {inlineToast && (
            <div
              className={`px-4 py-2 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 transition-all ${
                inlineToast.isMilestone
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200/80 dark:border-blue-800/70 text-blue-800 dark:text-blue-200'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {inlineToast.message}{' '}
                  {inlineToast.highlight && (
                    <strong className="font-bold underline">{inlineToast.highlight}</strong>
                  )}
                </span>
              </span>
              <span className="text-[11px] opacity-75 whitespace-nowrap">
                সরাসরি টাইপ চালিয়ে যান
              </span>
            </div>
          )}

          {/* KEYBR-STYLE COMPACT TELEMETRY HEADER */}
          <div className="bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-2.5 text-xs">
            {/* Row 1: Metrics + Top-Right Action Icons (exactly like Keybr screenshot) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-[84px_1fr] items-baseline gap-x-3">
                <span className="text-right font-semibold text-slate-500 dark:text-slate-400">
                  Metrics:
                </span>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono-tabular text-slate-700 dark:text-slate-200">
                  <span>
                    Speed:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {displayedWpm} wpm
                    </strong>
                    {wpmDeltaText && (
                      <span
                        className={`ml-1 text-[11px] ${
                          (lastMetricSnapshot?.wpmDelta ?? 0) >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-500'
                        }`}
                      >
                        ({wpmDeltaText})
                      </span>
                    )}
                  </span>

                  <span>
                    Accuracy:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {displayedAccuracy}%
                    </strong>
                    {accDeltaText && (
                      <span
                        className={`ml-1 text-[11px] ${
                          (lastMetricSnapshot?.accDelta ?? 0) >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-500'
                        }`}
                      >
                        ({accDeltaText})
                      </span>
                    )}
                  </span>

                  <span>
                    Score:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {displayedScore.toLocaleString()}
                    </strong>
                    {scoreDeltaText && (
                      <span className="ml-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                        ({scoreDeltaText})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* Compact Keybr-style Utility Icon Cluster */}
              <div className="flex items-center gap-1 ml-auto">
                <button
                  type="button"
                  onClick={() =>
                    startFreshRound(activeProfile, {
                      stageOverride: roundPrompt.stage,
                      focusUnitsOverride: focusOverride,
                      previousText: roundPrompt.text,
                    })
                  }
                  title="নতুন অনুশীলন (Esc)"
                  aria-label="নতুন অনুশীলন"
                  className="w-7 h-7 rounded-md inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setFocusMode((f) => !f)}
                  title={focusMode ? 'স্বাভাবিক ভিউ' : 'ফোকাস মোড'}
                  aria-label="ফোকাস মোড"
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                    focusMode
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {focusMode ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowSettingsDrawer((s) => !s)}
                  title="সেটিংস ও ধাপ নির্বাচন"
                  aria-label="সেটিংস ও ধাপ"
                  aria-expanded={showSettingsDrawer}
                  className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                    showSettingsDrawer
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Row 2: All keys (Keybr compact squares: green unlocked, gray slashed locked) */}
            <div className="grid grid-cols-[84px_1fr] items-start gap-x-3">
              <span className="text-right font-semibold text-slate-500 dark:text-slate-400 pt-1">
                All keys:
              </span>
              <div className="space-y-1.5">
                {language === 'bn' && (
                  <div className="inline-flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-md mb-0.5">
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
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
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

                <div className="flex flex-wrap gap-1">
                  {displayedTelemetryUnits.map((item) => {
                    const isPrimaryTarget = roundPrompt.primaryFocusKey === item.unit;
                    const isLocked = item.status === 'locked';

                    let tileClass =
                      'bg-emerald-600/90 border-emerald-700 text-white';
                    if (isLocked) {
                      tileClass =
                        'bg-slate-200/70 dark:bg-slate-800/70 border-slate-300/80 dark:border-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed';
                    } else if (item.status === 'weak') {
                      tileClass =
                        'bg-red-500 border-red-600 text-white hover:scale-105';
                    } else if (item.status === 'learning') {
                      tileClass =
                        item.attempts > 0
                          ? 'bg-emerald-600/80 border-emerald-700 text-white hover:scale-105'
                          : 'bg-sky-600/85 border-sky-700 text-white hover:scale-105';
                    } else {
                      tileClass =
                        'bg-emerald-600/90 border-emerald-700 text-white hover:scale-105';
                    }

                    return (
                      <button
                        key={item.unit}
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          if (!isLocked) handleDrillUnit([item.unit]);
                        }}
                        title={
                          isLocked
                            ? `${item.unit} — এখনো আনলক হয়নি (টার্গেট গতি ও নির্ভুলতা অর্জনে আনলক হবে)`
                            : `${item.unit} · সঠিকতা ${item.accuracy}% · গতি ${item.unitWpm} WPM (ড্রিল করতে ক্লিক করুন)`
                        }
                        className={`relative min-w-[23px] h-[24px] px-1 rounded-[3px] border text-[11px] font-bold font-mono-tabular inline-flex items-center justify-center transition-transform overflow-hidden ${tileClass} ${
                          isPrimaryTarget
                            ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900'
                            : ''
                        }`}
                      >
                        <span className="relative z-10">
                          {language === 'en' ? item.unit.toUpperCase() : item.unit}
                        </span>
                        {/* Diagonal slash on locked keys just like Keybr */}
                        {isLocked && (
                          <svg
                            viewBox="0 0 20 20"
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full text-slate-400/80 dark:text-slate-500/80 pointer-events-none"
                          >
                            <line
                              x1="2"
                              y1="18"
                              x2="18"
                              y2="2"
                              stroke="currentColor"
                              strokeWidth="1.4"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Row 3: Current key */}
            <div className="grid grid-cols-[84px_1fr] items-center gap-x-3">
              <span className="text-right font-semibold text-slate-500 dark:text-slate-400">
                Current key:
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-300">
                <span className="min-w-[23px] h-[23px] px-1.5 rounded-[3px] bg-emerald-600 text-white font-bold font-mono-tabular inline-flex items-center justify-center text-xs">
                  {language === 'en'
                    ? roundPrompt.primaryFocusKey.toUpperCase()
                    : roundPrompt.primaryFocusKey}
                </span>
                <span className="font-mono-tabular">
                  Last speed:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {primaryUnitMetric?.unitWpm ?? 0} wpm
                  </strong>{' '}
                  ({primaryUnitMetric?.recentAccuracy ?? 100}%)
                </span>
                <span className="font-mono-tabular">
                  Confidence:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {primaryUnitMetric?.confidence ?? 0}%
                  </strong>
                </span>
                <span>
                  Learning rate:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {learningRateLabel}
                  </strong>
                </span>
                {focusOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusOverride(undefined);
                      startFreshRound(activeProfile, { previousText: roundPrompt.text });
                    }}
                    className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                  >
                    অটো ফোকাসে ফিরুন
                  </button>
                )}
              </div>
            </div>

            {/* Row 4: Stage & Target Goal */}
            <div className="grid grid-cols-[84px_1fr] items-center gap-x-3">
              <span className="text-right font-semibold text-slate-500 dark:text-slate-400">
                Stage:
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {currentStageMeta.titleBn}
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span>
                  লক্ষ্য গতি: <strong className="font-mono-tabular">{activeTargetWpm} WPM</strong>
                </span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {roundPrompt.roundReasonBn}
                </span>
              </div>
            </div>

            {/* Row 5: Daily goal */}
            <div className="grid grid-cols-[84px_1fr] items-center gap-x-3">
              <span className="text-right font-semibold text-slate-500 dark:text-slate-400">
                Daily goal:
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {dailyGoalPct}% / {dailyGoalMinutes} minutes
                </span>
                <div className="flex-1 max-w-md h-2 rounded-xs bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.max(dailyGoalPct > 0 ? 4 : 0, dailyGoalPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Optional Expandable Stage & Preferences Strip (toggled by Gear icon) */}
            {showSettingsDrawer && (
              <div className="pt-3 mt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {stageMetas.map((s) => {
                    const isActive = activeProfile.currentStage === s.stage;
                    return (
                      <button
                        key={s.stage}
                        type="button"
                        onClick={() => handleSelectStage(s.stage)}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-blue-400'
                        }`}
                      >
                        {s.titleBn}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="h-7 px-2 rounded-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">Target WPM:</span>
                    <button
                      type="button"
                      onClick={() => handleUpdateTargetWpm(activeTargetWpm - 5)}
                      className="w-4 h-4 rounded bg-slate-100 dark:bg-slate-800 font-bold"
                    >
                      -
                    </button>
                    <span className="font-mono-tabular font-bold text-blue-600 dark:text-blue-400">
                      {activeTargetWpm}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateTargetWpm(activeTargetWpm + 5)}
                      className="w-4 h-4 rounded bg-slate-100 dark:bg-slate-800 font-bold"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoAdvance((v) => !v)}
                    aria-pressed={autoAdvance}
                    className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold transition-colors ${
                      autoAdvance
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    অটো পরবর্তী ধাপ: {autoAdvance ? 'চালু' : 'বন্ধ'}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAutoDifficulty}
                    aria-pressed={activeProfile.autoDifficulty}
                    className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      activeProfile.autoDifficulty
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sliders className="w-3 h-3" />
                    <span>অটো-কঠিনতা: {activeProfile.autoDifficulty ? 'চালু' : 'বন্ধ'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleKeyboardHint}
                    aria-pressed={showKeyboard}
                    className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      showKeyboard
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Keyboard className="w-3 h-3" />
                    <span>কীবোর্ড: {showKeyboard ? 'দৃশ্যমান' : 'লুকানো'}</span>
                  </button>

                  {confirmReset ? (
                    <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md px-2 h-7">
                      <button
                        type="button"
                        onClick={handleResetLanguageTrack}
                        className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
                      >
                        নিশ্চিত রিসেট
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="text-[11px] text-slate-500"
                      >
                        বাতিল
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="h-7 px-2 rounded-md text-[11px] text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                    >
                      রিসেট
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* KEYBR-STYLE MINIMAL DIRECT TYPING AREA */}
          {roundStatus === 'finished' && roundOutcome ? (
            /* Manual Round Summary (shown only when user explicitly turns Auto-Advance OFF) */
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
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
                      className="h-10 px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>
                        ভুল ({roundOutcome.weakUnitsFound.slice(0, 3).join(', ')}) চর্চা করুন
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

              {(roundOutcome.newlyUnlocked.length > 0 || roundOutcome.stageAdvancedTo) && (
                <div className="p-4 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center gap-4 text-sm">
                  {roundOutcome.newlyUnlocked.length > 0 && (
                    <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-semibold">
                      <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>
                        নতুন অক্ষর আনলক হয়েছে: <strong>{roundOutcome.newlyUnlocked.join(', ')}</strong>
                      </span>
                    </div>
                  )}
                  {roundOutcome.stageAdvancedTo && (
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <TrendingUp className="w-4 h-4" />
                      <span>
                        উন্নীত! {stageMetas.find((s) => s.stage === roundOutcome.stageAdvancedTo)?.titleBn}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/70">
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-300">গতি (WPM)</span>
                  <p className="mt-1 text-3xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
                    {roundOutcome.wpm}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">CPM</span>
                  <p className="mt-1 text-3xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                    {roundOutcome.cpm}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">সঠিকতা</span>
                  <p className="mt-1 text-3xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                    {roundOutcome.accuracy}%
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">ভুল সংখ্যা</span>
                  <p className="mt-1 text-3xl font-bold font-mono-tabular text-slate-800 dark:text-slate-200">
                    {toBanglaDigits(roundOutcome.errorCount)}
                  </p>
                </div>
              </div>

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
            <div className="relative py-4 sm:py-6">
              {/* Hidden Direct Input */}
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
                className="absolute top-4 left-4 w-px h-6 opacity-0 pointer-events-none p-0 m-0 border-0 outline-none resize-none overflow-hidden"
              />

              {/* Keybr-style Clean Borderless Typing Canvas with · Space Dots & Underline Cursor */}
              <div
                onClick={focusTypingCanvas}
                className="cursor-text select-none px-2 sm:px-4"
              >
                <label htmlFor="smartlearn-direct-input" className="block cursor-text">
                  <p
                    className={`typing-passage text-[26px] sm:text-[31px] leading-[1.7] flex flex-wrap items-baseline gap-y-2 ${
                      language === 'bn' ? 'font-normal' : 'font-mono tracking-[0.01em]'
                    }`}
                  >
                    {targetWords.map((word, wIdx) => {
                      const expG = splitGraphemes(word);
                      const hasNextSpace = wIdx < targetWords.length - 1;

                      if (wIdx < completedCount) {
                        const typedWord = typedTokens[wIdx] ?? '';
                        const typG = splitGraphemes(typedWord);
                        const hasErr = typedWord !== word;
                        const extraG = typG.slice(expG.length);

                        return (
                          <span key={wIdx} className="inline-flex items-baseline">
                            <span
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
                            {hasNextSpace && (
                              <span
                                aria-hidden="true"
                                className="text-slate-400 dark:text-slate-500 px-[3px] select-none"
                              >
                                ·
                              </span>
                            )}
                          </span>
                        );
                      }

                      if (wIdx === completedCount) {
                        const actG = splitGraphemes(activeToken);
                        const extraActG = actG.slice(expG.length);
                        const cursorAtSpace = actG.length >= expG.length;
                        const underlineCursorClass = isFocused
                          ? isRecentlyTyping
                            ? 'border-blue-600 dark:border-sky-400'
                            : 'border-blue-600 dark:border-sky-400 animate-pulse'
                          : 'border-slate-400/60';

                        return (
                          <span key={wIdx} className="inline-flex items-baseline">
                            <span>
                              {expG.map((g, gIdx) => {
                                const isCaretHere = gIdx === actG.length;
                                const isTyped = gIdx < actG.length;
                                const ok = isTyped && actG[gIdx] === g;

                                return (
                                  <span
                                    key={gIdx}
                                    className={`inline-block border-b-[2.5px] pb-[1px] ${
                                      isCaretHere ? underlineCursorClass : 'border-transparent'
                                    } ${
                                      !isTyped
                                        ? isCaretHere
                                          ? 'text-slate-900 dark:text-white'
                                          : 'text-slate-400 dark:text-slate-500'
                                        : ok
                                          ? 'text-slate-900 dark:text-slate-100'
                                          : 'text-red-600 dark:text-red-400 bg-red-100/75 dark:bg-red-950/60 rounded-[2px]'
                                    }`}
                                  >
                                    {g}
                                  </span>
                                );
                              })}
                              {extraActG.map((eg, eIdx) => (
                                <span
                                  key={`act-ex-${eIdx}`}
                                  className="inline-block border-b-[2.5px] border-transparent pb-[1px] text-red-700 dark:text-red-300 bg-red-100/80 dark:bg-red-900/50 rounded-[2px]"
                                >
                                  {eg}
                                </span>
                              ))}
                            </span>
                            {hasNextSpace && (
                              <span
                                aria-hidden="true"
                                className={`inline-block border-b-[2.5px] px-[3px] pb-[1px] select-none ${
                                  cursorAtSpace
                                    ? `${underlineCursorClass} text-blue-600 dark:text-sky-400 font-bold`
                                    : 'border-transparent text-slate-300 dark:text-slate-600'
                                }`}
                              >
                                ·
                              </span>
                            )}
                          </span>
                        );
                      }

                      return (
                        <span key={wIdx} className="inline-flex items-baseline">
                          <span className="text-slate-400 dark:text-slate-500">{word}</span>
                          {hasNextSpace && (
                            <span
                              aria-hidden="true"
                              className="text-slate-300 dark:text-slate-600 px-[3px] select-none"
                            >
                              ·
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </p>
                </label>
              </div>

              {/* Subtle status / click-to-focus prompt only when unfocused */}
              {!isFocused && (
                <div className="mt-4 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={focusTypingCanvas}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors"
                  >
                    টাইপ শুরু করতে এখানে ক্লিক করুন
                  </button>
                </div>
              )}
            </div>
          )}

          {/* KEYBR-STYLE VISUAL KEYBOARD */}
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

          {/* Quiet bottom helper line */}
          {roundStatus !== 'finished' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 pt-1">
              <span>
                অগ্রগতি: {liveMetrics.progressPct}% · সময়: {formatClock(elapsedSeconds)} · শেষ হলেই স্বয়ংক্রিয়ভাবে পরবর্তী ধাপ আসবে
              </span>
              <button
                type="button"
                onClick={() =>
                  startFreshRound(activeProfile, {
                    stageOverride: roundPrompt.stage,
                    focusUnitsOverride: focusOverride,
                    previousText: roundPrompt.text,
                  })
                }
                className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>নতুন লেখা (Esc)</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
