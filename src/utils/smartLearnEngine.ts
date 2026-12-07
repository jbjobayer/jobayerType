import {
  BANGLA_DIFFICULT_WORDS,
  BANGLA_INITIAL_UNLOCKED,
  BANGLA_JUKTO_UNITS,
  BANGLA_JUKTO_WORDS,
  BANGLA_KAR_PHOLA_UNITS,
  BANGLA_KAR_PHOLA_WORDS,
  BANGLA_LETTER_ORDER,
  BANGLA_SENTENCES,
  BANGLA_SIMPLE_WORDS,
  ENGLISH_COMBOS,
  ENGLISH_COMMON_WORDS,
  ENGLISH_DIFFICULT_WORDS,
  ENGLISH_INITIAL_UNLOCKED,
  ENGLISH_LETTER_ORDER,
  ENGLISH_SENTENCES,
} from '../data/smartLearnCurriculum';
import {
  BanglaUnitCategory,
  SmartDailyStat,
  SmartKeyStat,
  SmartLearnLanguage,
  SmartLearnProfileData,
  SmartLearnStage,
  SmartLearnUnitStatus,
} from '../types/typing';
import type { PerKeyRoundTelemetry } from './smartLearnKeystrokeTracker';
import { getTodayDateKey, splitGraphemes } from './typingMetrics';

export const DEFAULT_TARGET_WPM_EN = 35;
export const DEFAULT_TARGET_WPM_BN = 22;

export function getDefaultTargetWpm(language: SmartLearnLanguage): number {
  return language === 'bn' ? DEFAULT_TARGET_WPM_BN : DEFAULT_TARGET_WPM_EN;
}

export interface DerivedUnitMetrics {
  unit: string;
  hits: number;
  misses: number;
  rawMisses: number;
  attempts: number;
  accuracy: number;
  recentAccuracy: number;
  errorRate: number;
  avgMs: number;
  unitWpm: number;
  speedRatio: number;
  confidence: number;
  consistentMasteryRounds: number;
  isSlow: boolean;
  status: SmartLearnUnitStatus;
  banglaCategory?: BanglaUnitCategory;
}

export interface ConfusionPairItem {
  expected: string;
  actual: string;
  count: number;
}

export interface AdaptiveRoundPrompt {
  text: string;
  words: string[];
  focusUnits: string[];
  primaryFocusKey: string;
  stage: SmartLearnStage;
  roundReasonBn: string;
  composition: {
    weakPct: number;
    revisionPct: number;
    newPct: number;
  };
  targetedConfusionPairs: string[];
}

export interface RoundEvaluationInput {
  targetText: string;
  typedText: string;
  durationSeconds: number;
  avgKeystrokeMs: number;
  focusUnits: string[];
  stage: SmartLearnStage;
  perKeyTelemetry?: PerKeyRoundTelemetry;
}

export interface RoundApplyOutcome {
  updatedProfile: SmartLearnProfileData;
  wpm: number;
  cpm: number;
  accuracy: number;
  charsTyped: number;
  correctChars: number;
  errorCount: number;
  correctedErrors: number;
  newlyUnlocked: string[];
  stageAdvancedTo: SmartLearnStage | null;
  weakUnitsFound: string[];
  confusionPairsFound: ConfusionPairItem[];
  roundUnitBreakdown: Array<{
    unit: string;
    hits: number;
    misses: number;
    unitWpm?: number;
    category?: BanglaUnitCategory;
  }>;
}

const BANGLA_JUKTO_SET = new Set(BANGLA_JUKTO_UNITS);
const BANGLA_KAR_SET = new Set(BANGLA_KAR_PHOLA_UNITS);

// Regex matching Bangla conjuncts (consonant + virama + consonant...), pholas (্র, ্য, র্),
// vowel signs/modifiers, and independent Bangla letters.
const BN_UNIT_REGEX =
  /[\u0995-\u09B9\u09DC-\u09DF]\u09CD[\u0995-\u09B9\u09DC-\u09DF](?:\u09CD[\u0995-\u09B9\u09DC-\u09DF])*|\u09CD[\u09B0\u09AF]|\u09B0\u09CD|[\u0985-\u09B9\u09DC-\u09DF\u09BE-\u09CC\u09D7\u0981\u0982\u0983\u09CE]/g;

// Natural English onset/nucleus/coda phonotactic clusters for pronounceable early-stage generation
const EN_ONSETS = [
  't', 'n', 'r', 'l', 's', 'd', 'c', 'm', 'p', 'g', 'h', 'b', 'f', 'w', 'k', 'v', 'j', 'y', 'z',
  'tr', 'st', 'pr', 'pl', 'cl', 'cr', 'br', 'fr', 'gr', 'dr', 'sp', 'sl', 'sn', 'sm', 'th', 'ch', 'sh', 'wh',
];
const EN_NUCLEI = [
  'e', 'i', 'a', 'o', 'u',
  'ee', 'ea', 'ai', 'ie', 'oo', 'oa', 'ou',
];
const EN_CODAS = [
  'n', 't', 'r', 'l', 's', 'd', 'm', 'p', 'k', 'g', 'b', 'f', 'x', 'z',
  'nt', 'nd', 'st', 'lt', 'rt', 'rn', 'rm', 'rk', 'ct', 'pt', 'ng', 'nk', 'sh', 'ch', 'th', 'll', 'ss',
];

export function classifyBanglaUnit(unit: string): BanglaUnitCategory {
  if (BANGLA_JUKTO_SET.has(unit)) return 'jukto';
  if (BANGLA_KAR_SET.has(unit)) return 'kars';
  if (/^[\u0995-\u09B9\u09DC-\u09DF](\u09CD[\u0995-\u09B9\u09DC-\u09DF])+$/.test(unit)) {
    return 'jukto';
  }
  if (/[\u09BE-\u09CC\u09D7\u0981\u0982\u0983]|\u09CD\u09B0|\u09CD\u09AF|\u09B0\u09CD/.test(unit)) {
    return 'kars';
  }
  return 'letter';
}

export function extractSmartUnits(text: string, language: SmartLearnLanguage): string[] {
  const normalized = text.normalize('NFC');
  if (language === 'en') {
    const matches = normalized.toLowerCase().match(/[a-z]/g);
    return matches ?? [];
  }
  const matches = normalized.match(BN_UNIT_REGEX);
  return matches ?? [];
}

export function getAllTrackUnits(language: SmartLearnLanguage): string[] {
  if (language === 'en') {
    return [...ENGLISH_LETTER_ORDER];
  }
  return [...BANGLA_LETTER_ORDER, ...BANGLA_KAR_PHOLA_UNITS, ...BANGLA_JUKTO_UNITS];
}

export function getStagePoolUnits(
  language: SmartLearnLanguage,
  stage: SmartLearnStage
): string[] {
  if (language === 'en') {
    return [...ENGLISH_LETTER_ORDER];
  }
  if (stage === 1) return [...BANGLA_LETTER_ORDER];
  if (stage === 2) return [...BANGLA_KAR_PHOLA_UNITS];
  if (stage === 3) return [...BANGLA_JUKTO_UNITS];
  return [...BANGLA_LETTER_ORDER, ...BANGLA_KAR_PHOLA_UNITS, ...BANGLA_JUKTO_UNITS];
}

export function createDefaultSmartLearnProfile(
  userId: string,
  language: SmartLearnLanguage
): SmartLearnProfileData {
  return {
    userId,
    language,
    currentStage: 1,
    autoDifficulty: true,
    totalPracticeSeconds: 0,
    totalRounds: 0,
    bestWpm: 0,
    avgWpm: 0,
    avgCpm: 0,
    avgAccuracy: 100,
    unlockedUnits:
      language === 'bn' ? [...BANGLA_INITIAL_UNLOCKED] : [...ENGLISH_INITIAL_UNLOCKED],
    keyStats: {},
    dailyStats: {},
    updatedAtMs: Date.now(),
    targetWpm: getDefaultTargetWpm(language),
    showKeyboardHint: true,
    showHeatmap: true,
    confusionMatrix: {},
  };
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function getUnitMetrics(
  unit: string,
  stat: SmartKeyStat | undefined,
  unlockedSet: Set<string>,
  language: SmartLearnLanguage,
  customTargetWpm?: number
): DerivedUnitMetrics {
  const targetWpm = clamp(
    Number(customTargetWpm ?? getDefaultTargetWpm(language)),
    10,
    120
  );
  const hits = stat?.hits ?? 0;
  const misses = stat?.misses ?? 0;
  const rawMisses = stat?.rawMisses ?? misses;
  const attempts = hits + misses;
  const consistentMasteryRounds = stat?.consistentMasteryRounds ?? 0;

  const accuracy = attempts > 0 ? Number(((hits / attempts) * 100).toFixed(1)) : 100;
  const errorRate = attempts > 0 ? Number(((misses / attempts) * 100).toFixed(1)) : 0;

  const fallbackAvgMs = attempts > 0 ? Math.round((stat?.totalMs ?? 0) / attempts) : 0;
  const effectiveMs =
    stat?.emaMs && stat.emaMs > 0 ? Math.round(stat.emaMs) : fallbackAvgMs;
  const unitWpm =
    effectiveMs > 0 ? clamp(Math.round(12000 / Math.max(75, effectiveMs)), 0, 220) : 0;

  const emaErr =
    typeof stat?.emaErrorRate === 'number'
      ? clamp(stat.emaErrorRate, 0, 1)
      : attempts > 0
        ? misses / attempts
        : 0;
  const recentAccuracy =
    attempts > 0 ? Number(((1 - emaErr) * 100).toFixed(1)) : 100;

  const speedRatio = unitWpm > 0 ? clamp(unitWpm / targetWpm, 0, 1.35) : 0;
  const isSlow = attempts >= 4 && unitWpm > 0 && unitWpm < targetWpm * 0.85;

  const speedFactor = unitWpm > 0 ? clamp(unitWpm / targetWpm, 0, 1) : 0;
  const accFactor = clamp((Math.min(accuracy, recentAccuracy) - 65) / 33, 0, 1);
  const volumeFactor = clamp(attempts / 15, 0, 1);
  const consistencyFactor = clamp(consistentMasteryRounds / 2, 0, 1);

  const confidence =
    attempts === 0
      ? 0
      : Math.round(
          (speedFactor * 0.4 +
            accFactor * 0.35 +
            volumeFactor * 0.12 +
            consistencyFactor * 0.13) *
            100
        );

  let status: SmartLearnUnitStatus;
  if (!unlockedSet.has(unit)) {
    status = 'locked';
  } else if (attempts < 4) {
    status = 'learning';
  } else if (
    recentAccuracy < 86 ||
    accuracy < 86 ||
    (attempts >= 6 && unitWpm > 0 && unitWpm < targetWpm * 0.65)
  ) {
    status = 'weak';
  } else if (
    attempts >= 12 &&
    consistentMasteryRounds >= 2 &&
    recentAccuracy >= 91 &&
    accuracy >= 90 &&
    unitWpm >= targetWpm * 0.88
  ) {
    status = 'strong';
  } else {
    status = 'learning';
  }

  return {
    unit,
    hits,
    misses,
    rawMisses,
    attempts,
    accuracy,
    recentAccuracy,
    errorRate,
    avgMs: effectiveMs,
    unitWpm,
    speedRatio,
    confidence,
    consistentMasteryRounds,
    isSlow,
    status,
    banglaCategory: language === 'bn' ? classifyBanglaUnit(unit) : undefined,
  };
}

export function parseConfusionMatrix(
  matrix?: Record<string, number>
): ConfusionPairItem[] {
  if (!matrix) return [];
  const list: ConfusionPairItem[] = [];
  for (const [key, count] of Object.entries(matrix)) {
    if (!count || count <= 0) continue;
    const sepIdx = key.indexOf('->');
    if (sepIdx <= 0) continue;
    const expected = key.slice(0, sepIdx);
    const actual = key.slice(sepIdx + 2);
    if (!expected || !actual || expected === actual) continue;
    list.push({ expected, actual, count });
  }
  return list.sort((a, b) => b.count - a.count);
}

export function computeDashboardTelemetry(profile: SmartLearnProfileData): {
  allUnits: DerivedUnitMetrics[];
  weakUnits: DerivedUnitMetrics[];
  slowUnits: DerivedUnitMetrics[];
  fastUnits: DerivedUnitMetrics[];
  strongUnits: DerivedUnitMetrics[];
  learningUnits: DerivedUnitMetrics[];
  lockedUnits: DerivedUnitMetrics[];
  topConfusionPairs: ConfusionPairItem[];
  targetWpm: number;
  banglaErrorBreakdown?: {
    letterHits: number;
    letterMisses: number;
    letterAccuracy: number;
    karsHits: number;
    karsMisses: number;
    karsAccuracy: number;
    juktoHits: number;
    juktoMisses: number;
    juktoAccuracy: number;
    topWeakLetters: DerivedUnitMetrics[];
    topWeakJukto: DerivedUnitMetrics[];
  };
} {
  const trackUnits = getAllTrackUnits(profile.language);
  const unlockedSet = new Set(profile.unlockedUnits);
  const targetWpm = profile.targetWpm ?? getDefaultTargetWpm(profile.language);

  const orderedUnits = Array.from(
    new Set([...trackUnits, ...Object.keys(profile.keyStats)])
  );

  const allUnits = orderedUnits.map((unit) =>
    getUnitMetrics(
      unit,
      profile.keyStats[unit],
      unlockedSet,
      profile.language,
      targetWpm
    )
  );

  const weakUnits = allUnits
    .filter((u) => u.status === 'weak')
    .sort((a, b) => a.confidence - b.confidence || a.recentAccuracy - b.recentAccuracy);

  const slowUnits = allUnits
    .filter((u) => u.status !== 'locked' && u.isSlow)
    .sort((a, b) => a.unitWpm - b.unitWpm);

  const fastUnits = allUnits
    .filter((u) => u.status !== 'locked' && u.attempts >= 4 && u.unitWpm >= targetWpm)
    .sort((a, b) => b.unitWpm - a.unitWpm);

  const strongUnits = allUnits
    .filter((u) => u.status === 'strong')
    .sort((a, b) => b.confidence - a.confidence || b.unitWpm - a.unitWpm);

  const learningUnits = allUnits
    .filter((u) => u.status === 'learning')
    .sort((a, b) => a.confidence - b.confidence);

  const lockedUnits = allUnits.filter((u) => u.status === 'locked');
  const topConfusionPairs = parseConfusionMatrix(profile.confusionMatrix).slice(0, 12);

  if (profile.language !== 'bn') {
    return {
      allUnits,
      weakUnits,
      slowUnits,
      fastUnits,
      strongUnits,
      learningUnits,
      lockedUnits,
      topConfusionPairs,
      targetWpm,
    };
  }

  let letterHits = 0;
  let letterMisses = 0;
  let karsHits = 0;
  let karsMisses = 0;
  let juktoHits = 0;
  let juktoMisses = 0;

  for (const item of allUnits) {
    if (item.attempts === 0) continue;
    if (item.banglaCategory === 'jukto') {
      juktoHits += item.hits;
      juktoMisses += item.misses;
    } else if (item.banglaCategory === 'kars') {
      karsHits += item.hits;
      karsMisses += item.misses;
    } else {
      letterHits += item.hits;
      letterMisses += item.misses;
    }
  }

  const calcAcc = (h: number, m: number) =>
    h + m > 0 ? Number(((h / (h + m)) * 100).toFixed(1)) : 100;

  const topWeakLetters = allUnits
    .filter(
      (u) =>
        (u.banglaCategory === 'letter' || u.banglaCategory === 'kars') &&
        u.misses > 0
    )
    .sort((a, b) => b.misses - a.misses || a.accuracy - b.accuracy)
    .slice(0, 8);

  const topWeakJukto = allUnits
    .filter((u) => u.banglaCategory === 'jukto' && u.misses > 0)
    .sort((a, b) => b.misses - a.misses || a.accuracy - b.accuracy)
    .slice(0, 8);

  return {
    allUnits,
    weakUnits,
    slowUnits,
    fastUnits,
    strongUnits,
    learningUnits,
    lockedUnits,
    topConfusionPairs,
    targetWpm,
    banglaErrorBreakdown: {
      letterHits,
      letterMisses,
      letterAccuracy: calcAcc(letterHits, letterMisses),
      karsHits,
      karsMisses,
      karsAccuracy: calcAcc(karsHits, karsMisses),
      juktoHits,
      juktoMisses,
      juktoAccuracy: calcAcc(juktoHits, juktoMisses),
      topWeakLetters,
      topWeakJukto,
    },
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hasExcessiveTripleRepeat(word: string): boolean {
  const chars = Array.from(word);
  for (let i = 0; i < chars.length - 2; i++) {
    if (chars[i] === chars[i + 1] && chars[i] === chars[i + 2]) return true;
  }
  return false;
}

function generatePronounceableEnglishWords(
  unlockedLetters: string[],
  priorityUnits: string[],
  neededCount: number
): string[] {
  const allowed = new Set(unlockedLetters.map((c) => c.toLowerCase()));
  const validOnsets = EN_ONSETS.filter((c) =>
    c.split('').every((ch) => allowed.has(ch))
  );
  const validNuclei = EN_NUCLEI.filter((v) =>
    v.split('').every((ch) => allowed.has(ch))
  );
  const validCodas = EN_CODAS.filter((c) =>
    c.split('').every((ch) => allowed.has(ch))
  );

  const safeOnsets = validOnsets.length > 0 ? validOnsets : unlockedLetters.slice(0, 4);
  const safeNuclei = validNuclei.length > 0 ? validNuclei : ['e', 'i'];
  const safeCodas = validCodas.length > 0 ? validCodas : unlockedLetters.slice(0, 4);

  const generated = new Set<string>();
  const prioritySet = new Set(priorityUnits);
  let guard = 0;

  while (generated.size < neededCount * 2 && guard < 350) {
    guard += 1;
    const focusPick =
      priorityUnits.length > 0 ? priorityUnits[guard % priorityUnits.length] : '';

    // Pick onset/nucleus/coda favoring priority focus letter
    const onsetPool =
      focusPick && safeOnsets.some((o) => o.includes(focusPick))
        ? safeOnsets.filter((o) => o.includes(focusPick))
        : safeOnsets;
    const codaPool =
      focusPick && safeCodas.some((c) => c.includes(focusPick))
        ? safeCodas.filter((c) => c.includes(focusPick))
        : safeCodas;
    const nucleusPool =
      focusPick && safeNuclei.some((n) => n.includes(focusPick))
        ? safeNuclei.filter((n) => n.includes(focusPick))
        : safeNuclei;

    const useFocusedOnset = Math.random() < 0.55;
    const onset = (useFocusedOnset ? onsetPool : safeOnsets)[
      Math.floor(Math.random() * (useFocusedOnset ? onsetPool.length : safeOnsets.length))
    ];
    const nucleus =
      nucleusPool[Math.floor(Math.random() * nucleusPool.length)] ?? safeNuclei[0];
    const coda = codaPool[Math.floor(Math.random() * codaPool.length)] ?? safeCodas[0];

    let candidate = '';
    const patternRoll = guard % 4;
    if (patternRoll === 0) {
      candidate = `${onset}${nucleus}${coda}`;
    } else if (patternRoll === 1) {
      const nucleus2 = safeNuclei[Math.floor(Math.random() * safeNuclei.length)];
      candidate = `${onset}${nucleus}${coda.slice(0, 1)}${nucleus2}`;
    } else if (patternRoll === 2) {
      candidate = `${nucleus}${coda}`;
    } else {
      const midCoda = safeCodas[Math.floor(Math.random() * safeCodas.length)].slice(0, 1);
      candidate = `${onset}${nucleus}${midCoda}${nucleus.slice(0, 1)}${coda.slice(0, 1)}`;
    }

    if (
      candidate.length >= 3 &&
      candidate.length <= 6 &&
      !hasExcessiveTripleRepeat(candidate) &&
      !/(.)\1$/.test(candidate.slice(0, 2)) &&
      candidate.split('').every((ch) => allowed.has(ch))
    ) {
      if (
        prioritySet.size === 0 ||
        candidate.split('').some((ch) => prioritySet.has(ch)) ||
        guard > 150
      ) {
        generated.add(candidate);
      }
    }
  }

  return Array.from(generated);
}

function generateNaturalBanglaPatterns(
  unlockedLetters: string[],
  priorityUnits: string[],
  neededCount: number
): string[] {
  const consonants = unlockedLetters.filter(
    (ch) => !['অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'এ', 'ঐ', 'ও', 'ঔ'].includes(ch)
  );
  const safeCons = consonants.length >= 3 ? consonants : unlockedLetters;
  const generated = new Set<string>();
  let guard = 0;

  while (generated.size < neededCount * 2 && guard < 240) {
    guard += 1;
    const len = guard % 3 === 0 ? 3 : 2;
    const focus =
      priorityUnits.length > 0 ? priorityUnits[guard % priorityUnits.length] : '';
    const chars: string[] = [];

    for (let k = 0; k < len; k++) {
      let pick: string;
      if (k === guard % len && focus && unlockedLetters.includes(focus)) {
        pick = focus;
      } else {
        pick = safeCons[Math.floor(Math.random() * safeCons.length)];
      }
      // Avoid identical adjacent characters (no ককক or নন)
      if (chars.length > 0 && chars[chars.length - 1] === pick) {
        pick = safeCons[(safeCons.indexOf(pick) + 1) % safeCons.length];
      }
      chars.push(pick);
    }

    const word = chars.join('');
    if (word.length >= 2 && !hasExcessiveTripleRepeat(word)) {
      generated.add(word);
    }
  }

  return Array.from(generated);
}

function composeAdaptiveWordBucket(
  corpus: string[],
  weakFocusUnits: string[],
  revisionUnits: string[],
  frontierUnits: string[],
  language: SmartLearnLanguage,
  totalCount: number,
  weights: { weakPct: number; revisionPct: number; newPct: number },
  excludeText?: string
): string[] {
  const weakSet = new Set(weakFocusUnits);
  const revSet = new Set(revisionUnits);
  const newSet = new Set(frontierUnits);

  const uniqueCorpus = Array.from(new Set(corpus));
  const weakPool: string[] = [];
  const revPool: string[] = [];
  const newPool: string[] = [];
  const neutralPool: string[] = [];

  for (const word of shuffleArray(uniqueCorpus)) {
    const units = extractSmartUnits(word, language);
    const hasWeak = units.some((u) => weakSet.has(u));
    const hasNew = units.some((u) => newSet.has(u));
    const hasRev = units.some((u) => revSet.has(u));
    const repeated = Boolean(excludeText && excludeText.split(/\s+/).includes(word));

    if (hasWeak && !repeated) weakPool.push(word);
    else if (hasNew && !repeated) newPool.push(word);
    else if (hasRev && !repeated) revPool.push(word);
    else neutralPool.push(word);
  }

  const weakQuota = Math.max(1, Math.round((totalCount * weights.weakPct) / 100));
  const newQuota =
    frontierUnits.length > 0
      ? Math.max(1, Math.round((totalCount * weights.newPct) / 100))
      : 0;
  const revQuota = Math.max(0, totalCount - weakQuota - newQuota);

  const picked: string[] = [];
  const pullFrom = (
    primary: string[],
    fallback: string[],
    quota: number
  ) => {
    const combined = [...primary, ...fallback];
    for (let i = 0; i < quota && combined.length > 0 && picked.length < totalCount; i++) {
      // Avoid putting identical word back-to-back
      let candidate = combined[i % combined.length];
      if (picked[picked.length - 1] === candidate && combined.length > 1) {
        candidate = combined[(i + 1) % combined.length];
      }
      picked.push(candidate);
    }
  };

  pullFrom(weakPool, [...newPool, ...revPool, ...neutralPool], weakQuota);
  pullFrom(revPool, [...neutralPool, ...weakPool], revQuota);
  pullFrom(newPool, [...weakPool, ...neutralPool], newQuota);

  const fillPool = [...weakPool, ...revPool, ...newPool, ...neutralPool];
  let idx = 0;
  while (picked.length < totalCount && fillPool.length > 0) {
    picked.push(fillPool[idx % fillPool.length]);
    idx += 1;
  }

  return shuffleArray(picked).slice(0, totalCount);
}

export function generateAdaptiveRound(
  profile: SmartLearnProfileData,
  options?: {
    stageOverride?: SmartLearnStage;
    focusOverride?: string[];
    previousText?: string;
  }
): AdaptiveRoundPrompt {
  const stage = options?.stageOverride ?? profile.currentStage;
  const lang = profile.language;
  const telemetry = computeDashboardTelemetry(profile);
  const unlockedSet = new Set(profile.unlockedUnits);

  // 1. Identify Weak, Slow, Confused, Revision, and New/Frontier Keys
  const weakKeys = telemetry.weakUnits.map((u) => u.unit);
  const slowKeys = telemetry.slowUnits
    .map((u) => u.unit)
    .filter((u) => !weakKeys.includes(u));
  const confusedKeys = telemetry.topConfusionPairs
    .map((c) => c.expected)
    .filter((u) => unlockedSet.has(u));

  const priorityWeakAndSlow = Array.from(
    new Set([...weakKeys, ...confusedKeys, ...slowKeys])
  );

  const revisionKeys = [
    ...telemetry.strongUnits.map((u) => u.unit),
    ...telemetry.learningUnits.map((u) => u.unit),
  ].filter((u) => !priorityWeakAndSlow.includes(u));

  const newestUnlocked =
    profile.unlockedUnits.length > 0
      ? [profile.unlockedUnits[profile.unlockedUnits.length - 1]]
      : [];

  let focusUnits: string[] = [];
  let primaryFocusKey = newestUnlocked[0] ?? (lang === 'bn' ? 'ক' : 'e');

  if (options?.focusOverride && options.focusOverride.length > 0) {
    focusUnits = options.focusOverride.slice(0, 4);
    primaryFocusKey = focusUnits[0];
  } else if (stage === 2 && lang === 'bn') {
    const weakKars = telemetry.allUnits
      .filter((u) => u.banglaCategory === 'kars' && (u.misses > 0 || u.isSlow))
      .sort((a, b) => a.confidence - b.confidence)
      .map((u) => u.unit);
    const unpracticedKars = BANGLA_KAR_PHOLA_UNITS.filter(
      (k) => !(profile.keyStats[k]?.hits || profile.keyStats[k]?.misses)
    );
    focusUnits = Array.from(
      new Set([...weakKars, ...unpracticedKars, ...BANGLA_KAR_PHOLA_UNITS])
    ).slice(0, 4);
    primaryFocusKey = focusUnits[0] ?? 'া';
  } else if (stage === 3 && lang === 'bn') {
    const weakJukto = telemetry.allUnits
      .filter((u) => u.banglaCategory === 'jukto' && (u.misses > 0 || u.isSlow))
      .sort((a, b) => a.confidence - b.confidence)
      .map((u) => u.unit);
    const unpracticedJukto = BANGLA_JUKTO_UNITS.filter(
      (j) => !(profile.keyStats[j]?.hits || profile.keyStats[j]?.misses)
    );
    focusUnits = Array.from(
      new Set([...weakJukto, ...unpracticedJukto, ...BANGLA_JUKTO_UNITS])
    ).slice(0, 4);
    primaryFocusKey = focusUnits[0] ?? 'ক্ষ';
  } else {
    const lowestConfidenceUnlocked = telemetry.allUnits
      .filter((u) => unlockedSet.has(u.unit) && u.status !== 'strong')
      .sort((a, b) => a.confidence - b.confidence)
      .map((u) => u.unit);

    focusUnits = Array.from(
      new Set([...priorityWeakAndSlow, ...lowestConfidenceUnlocked, ...newestUnlocked])
    ).slice(0, 4);

    if (focusUnits.length === 0) {
      focusUnits = profile.unlockedUnits.slice(-3);
    }
    primaryFocusKey = focusUnits[0] ?? newestUnlocked[0] ?? (lang === 'bn' ? 'ক' : 'e');
  }

  // Dynamic percentage tuning (default ~65% weak/slow, 25% revision, 10% new)
  let weakPct = 65;
  let revisionPct = 25;
  let newPct = 10;

  if (options?.focusOverride && options.focusOverride.length > 0) {
    weakPct = 80;
    revisionPct = 20;
    newPct = 0;
  } else if (priorityWeakAndSlow.length >= 3) {
    weakPct = 70;
    revisionPct = 20;
    newPct = 10;
  } else if (priorityWeakAndSlow.length === 0) {
    weakPct = 55;
    revisionPct = 30;
    newPct = 15;
  }

  const weakBucket =
    options?.focusOverride && options.focusOverride.length > 0
      ? focusUnits
      : priorityWeakAndSlow.length > 0
        ? priorityWeakAndSlow.slice(0, 4)
        : focusUnits;

  let words: string[] = [];

  if (lang === 'en') {
    const allowedLetters = new Set(
      [...profile.unlockedUnits, ...(options?.focusOverride ?? [])].map((c) =>
        c.toLowerCase()
      )
    );
    const unlockedRealWords = ENGLISH_COMMON_WORDS.filter((w) =>
      w.split('').every((ch) => allowedLetters.has(ch))
    );

    if (stage === 1) {
      const pseudoNeeded = unlockedRealWords.length < 18 ? 22 : 10;
      const pseudoWords = generatePronounceableEnglishWords(
        Array.from(allowedLetters),
        weakBucket,
        pseudoNeeded
      );
      const pool = [...unlockedRealWords, ...pseudoWords];
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'en',
        16,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 2) {
      const unlockedCombos = ENGLISH_COMBOS.filter((c) =>
        c.split('').every((ch) => allowedLetters.has(ch))
      );
      const targetCombos = shuffleArray(
        unlockedCombos.length >= 6 ? unlockedCombos : ENGLISH_COMBOS
      ).slice(0, 12);
      const comboWords = unlockedRealWords.filter((w) =>
        targetCombos.some((c) => w.includes(c))
      );
      const pool =
        comboWords.length >= 12
          ? [...comboWords, ...targetCombos.slice(0, 4)]
          : [
              ...unlockedRealWords,
              ...generatePronounceableEnglishWords(
                Array.from(allowedLetters),
                weakBucket,
                16
              ),
            ];
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'en',
        16,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 3) {
      const pool =
        unlockedRealWords.length >= 16
          ? unlockedRealWords
          : [
              ...unlockedRealWords,
              ...generatePronounceableEnglishWords(
                Array.from(allowedLetters),
                weakBucket,
                16 - unlockedRealWords.length + 6
              ),
            ];
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'en',
        16,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 4) {
      const filteredDifficult = ENGLISH_DIFFICULT_WORDS.filter((w) =>
        w.split('').every((ch) => allowedLetters.has(ch))
      );
      const pool =
        filteredDifficult.length >= 11
          ? filteredDifficult
          : allowedLetters.size >= 18
            ? ENGLISH_DIFFICULT_WORDS
            : [...filteredDifficult, ...unlockedRealWords];
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'en',
        12,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else {
      // Stage 5: Pick sentences weighted toward weak/slow keys
      const scoredSentences = ENGLISH_SENTENCES.filter(
        (s) => s !== options?.previousText
      ).map((s) => {
        const units = extractSmartUnits(s, 'en');
        const weakHits = units.filter((u) => weakBucket.includes(u)).length;
        return { s, score: weakHits + Math.random() * 4 };
      });
      scoredSentences.sort((a, b) => b.score - a.score);
      const picked = scoredSentences.slice(0, 2).map((item) => item.s);
      words = picked.join(' ').split(/\s+/).filter(Boolean);
    }
  } else {
    // Bangla adaptive round respecting unlocked basic letters & stage category
    const allowedBn = new Set([...profile.unlockedUnits, ...(options?.focusOverride ?? [])]);
    const unlockedLetterUnits = profile.unlockedUnits.filter(
      (u) => classifyBanglaUnit(u) === 'letter'
    );

    const realSimple = BANGLA_SIMPLE_WORDS.filter((w) => {
      const units = extractSmartUnits(w, 'bn');
      return units.length >= 2 && units.every((u) => allowedBn.has(u));
    });

    if (stage === 1) {
      const naturalFallback =
        realSimple.length < 16
          ? generateNaturalBanglaPatterns(
              unlockedLetterUnits.length > 0
                ? unlockedLetterUnits
                : BANGLA_INITIAL_UNLOCKED,
              weakBucket,
              18
            )
          : [];
      words = composeAdaptiveWordBucket(
        [...realSimple, ...naturalFallback],
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'bn',
        15,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 2) {
      const filteredKars = BANGLA_KAR_PHOLA_WORDS.filter((w) => {
        const letters = extractSmartUnits(w, 'bn').filter(
          (u) => classifyBanglaUnit(u) === 'letter'
        );
        if (letters.length === 0) return true;
        const knownCount = letters.filter((l) => allowedBn.has(l)).length;
        return knownCount >= Math.ceil(letters.length * 0.5) || unlockedLetterUnits.length >= 14;
      });
      const pool = filteredKars.length >= 14 ? filteredKars : BANGLA_KAR_PHOLA_WORDS;
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'bn',
        15,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 3) {
      const filteredJukto = BANGLA_JUKTO_WORDS.filter((w) => {
        const units = extractSmartUnits(w, 'bn');
        return units.some((u) => weakBucket.includes(u) || allowedBn.has(u));
      });
      const pool = filteredJukto.length >= 14 ? filteredJukto : BANGLA_JUKTO_WORDS;
      words = composeAdaptiveWordBucket(
        pool,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'bn',
        14,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else if (stage === 4) {
      words = composeAdaptiveWordBucket(
        BANGLA_DIFFICULT_WORDS,
        weakBucket,
        revisionKeys,
        newestUnlocked,
        'bn',
        10,
        { weakPct, revisionPct, newPct },
        options?.previousText
      );
    } else {
      const scoredSentences = BANGLA_SENTENCES.filter(
        (s) => s !== options?.previousText
      ).map((s) => {
        const units = extractSmartUnits(s, 'bn');
        const weakHits = units.filter((u) => weakBucket.includes(u)).length;
        return { s, score: weakHits + Math.random() * 4 };
      });
      scoredSentences.sort((a, b) => b.score - a.score);
      const picked = scoredSentences.slice(0, 2).map((item) => item.s);
      words = picked.join(' ').split(/\s+/).filter(Boolean);
    }
  }

  const text = words.join(' ').normalize('NFC');
  const targetedConfusionPairs = telemetry.topConfusionPairs
    .filter((p) => focusUnits.includes(p.expected) || weakBucket.includes(p.expected))
    .slice(0, 3)
    .map((p) => `${p.expected}→${p.actual}`);

  const hasWeak = weakKeys.some((w) => focusUnits.includes(w));
  const hasSlow = slowKeys.some((s) => focusUnits.includes(s));

  const roundReasonBn = options?.focusOverride?.length
    ? `টার্গেট অক্ষর (${focusUnits.join(', ')}) নিবিড় অনুশীলন`
    : hasWeak
      ? `দুর্বল ও ভুলপ্রবণ অক্ষর (${focusUnits.slice(0, 3).join(', ')}) উন্নতির জন্য ${weakPct}% ফোকাসড রাউন্ড`
      : hasSlow
        ? `ধীরগতির অক্ষর (${focusUnits.slice(0, 3).join(', ')})-এর গতি বাড়ানোর অ্যাডাপ্টিভ রাউন্ড`
        : stage === 1
          ? `লক্ষ্য অক্ষর "${primaryFocusKey}" আয়ত্ত ও পরবর্তী অক্ষর আনলকের অনুশীলন`
          : `ধাপ ${stage} অনুযায়ী গতি ও নির্ভুলতা অনুশীলন`;

  return {
    text,
    words,
    focusUnits,
    primaryFocusKey,
    stage,
    roundReasonBn,
    composition: { weakPct, revisionPct, newPct },
    targetedConfusionPairs,
  };
}

function pruneKeyStats(
  stats: Record<string, SmartKeyStat>,
  unlockedUnits: string[]
): Record<string, SmartKeyStat> {
  const entries = Object.entries(stats);
  if (entries.length <= 120) return stats;

  const prioritySet = new Set(unlockedUnits);
  entries.sort((a, b) => {
    const aPrio = prioritySet.has(a[0]) ? 1 : 0;
    const bPrio = prioritySet.has(b[0]) ? 1 : 0;
    if (aPrio !== bPrio) return bPrio - aPrio;
    return (b[1].lastPracticedMs ?? 0) - (a[1].lastPracticedMs ?? 0);
  });

  return Object.fromEntries(entries.slice(0, 118));
}

function pruneDailyStats(stats: Record<string, SmartDailyStat>): Record<string, SmartDailyStat> {
  const entries = Object.entries(stats);
  if (entries.length <= 90) return stats;
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  return Object.fromEntries(entries.slice(0, 90));
}

function pruneConfusionMatrix(matrix: Record<string, number>): Record<string, number> {
  const entries = Object.entries(matrix).filter(([, v]) => v > 0);
  if (entries.length <= 80) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, 75));
}

export function applyRoundResults(
  profile: SmartLearnProfileData,
  input: RoundEvaluationInput
): RoundApplyOutcome {
  const targetWords = input.targetText.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const typedWords = input.typedText.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const lang = profile.language;
  const targetWpm = profile.targetWpm ?? getDefaultTargetWpm(lang);

  let totalTypedGraphemes = 0;
  let correctGraphemes = 0;
  let postErrorCount = 0;

  const unitRoundCounts = new Map<string, { hits: number; misses: number }>();

  const bumpUnit = (unit: string, isHit: boolean) => {
    if (!unit) return;
    const prev = unitRoundCounts.get(unit) ?? { hits: 0, misses: 0 };
    if (isHit) prev.hits += 1;
    else prev.misses += 1;
    unitRoundCounts.set(unit, prev);
  };

  for (let i = 0; i < targetWords.length; i++) {
    const expWord = targetWords[i];
    const typWord = typedWords[i] ?? '';
    const expG = splitGraphemes(expWord);
    const typG = splitGraphemes(typWord);
    const units = extractSmartUnits(expWord, lang);

    totalTypedGraphemes += Math.max(expG.length, typG.length) + (i < targetWords.length - 1 ? 1 : 0);

    if (typWord === expWord) {
      correctGraphemes += expG.length + (i < targetWords.length - 1 ? 1 : 0);
      for (const u of units) {
        bumpUnit(u, true);
      }
    } else {
      const minG = Math.min(expG.length, typG.length);
      let matched = 0;
      for (let j = 0; j < minG; j++) {
        if (expG[j] === typG[j]) matched += 1;
      }
      correctGraphemes += matched + (i < targetWords.length - 1 && typWord ? 1 : 0);
      postErrorCount += Math.max(1, Math.max(expG.length, typG.length) - matched);

      const typUnits = extractSmartUnits(typWord, lang);
      const minU = Math.min(units.length, typUnits.length);
      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const expU = units[uIdx];
        const hit =
          (uIdx < minU && typUnits[uIdx] === expU) ||
          (typUnits.includes(expU) &&
            units.filter((x) => x === expU).length <=
              typUnits.filter((x) => x === expU).length);
        bumpUnit(expU, hit);
      }
    }
  }

  const perKey = input.perKeyTelemetry;
  const correctedErrors = perKey?.correctedErrors ?? 0;
  // Combine uncorrected post errors + any raw errors that were corrected via Backspace
  const totalErrorEvents = Math.max(postErrorCount, perKey?.rawErrorCount ?? 0);

  const safeDuration = clamp(Math.round(input.durationSeconds), 1, 3600);
  const elapsedMin = Math.max(safeDuration, 1) / 60;
  const charsWithSpaces = Array.from(input.typedText.normalize('NFC').replace(/[\r\n]+/g, '')).length;
  const denom = Math.max(totalTypedGraphemes + correctedErrors, correctGraphemes + totalErrorEvents);
  const accuracy =
    denom > 0
      ? clamp(Number((((denom - totalErrorEvents) / denom) * 100).toFixed(1)), 0, 100)
      : 100;
  const grossWpm = charsWithSpaces > 0 ? (charsWithSpaces / 5) / elapsedMin : 0;
  const wpm = clamp(Math.round(grossWpm * (accuracy / 100)), 0, 400);
  const cpm = clamp(Math.round(charsWithSpaces / elapsedMin), 0, 2500);
  const fallbackUnitMs = clamp(Math.round(input.avgKeystrokeMs || 240), 60, 2000);

  const nowMs = Date.now();
  const nextKeyStats: Record<string, SmartKeyStat> = { ...profile.keyStats };

  // Merge all practiced units from post-eval and real-time raw telemetry
  const allTouchedUnits = new Set<string>([
    ...unitRoundCounts.keys(),
    ...Object.keys(perKey?.rawUnitMisses ?? {}),
    ...Object.keys(perKey?.unitLatencies ?? {}),
  ]);

  const roundUnitBreakdown: RoundApplyOutcome['roundUnitBreakdown'] = [];
  const weakUnitsFound: string[] = [];

  for (const unit of allTouchedUnits) {
    const postCounts = unitRoundCounts.get(unit) ?? { hits: 0, misses: 0 };
    const rawMissesInRound = perKey?.rawUnitMisses[unit] ?? 0;
    const roundHits = postCounts.hits;
    const roundMisses = Math.max(postCounts.misses, rawMissesInRound);
    const roundAttempts = roundHits + roundMisses;
    if (roundAttempts === 0) continue;

    const samples = perKey?.unitLatencies[unit] ?? [];
    const roundUnitAvgMs =
      samples.length > 0
        ? clamp(
            Math.round(samples.reduce((s, v) => s + v, 0) / samples.length),
            45,
            2000
          )
        : fallbackUnitMs;

    const prev = nextKeyStats[unit];
    const prevAttempts = (prev?.hits ?? 0) + (prev?.misses ?? 0);
    const prevLegacyAvg =
      prev && prevAttempts > 0 ? Math.round(prev.totalMs / prevAttempts) : roundUnitAvgMs;
    const prevEmaMs = prev?.emaMs && prev.emaMs > 0 ? prev.emaMs : prevLegacyAvg;

    // Sequential EMA over actual per-keystroke latency samples for this unit
    let updatedEmaMs = prevEmaMs;
    if (samples.length > 0) {
      for (const s of samples) {
        updatedEmaMs = updatedEmaMs * 0.75 + s * 0.25;
      }
    } else {
      updatedEmaMs = updatedEmaMs * 0.75 + roundUnitAvgMs * 0.25;
    }

    const roundErrRate = roundMisses / roundAttempts;
    const prevEmaErr =
      typeof prev?.emaErrorRate === 'number'
        ? prev.emaErrorRate
        : prev && prevAttempts > 0
          ? prev.misses / prevAttempts
          : roundErrRate;
    const updatedEmaErr = clamp(prevEmaErr * 0.78 + roundErrRate * 0.22, 0, 1);

    const roundUnitWpm = clamp(
      Math.round(12000 / Math.max(75, roundUnitAvgMs)),
      0,
      220
    );
    const prevConsistent = prev?.consistentMasteryRounds ?? 0;
    const roundAccRatio = roundHits / roundAttempts;
    let nextConsistent = prevConsistent;
    if (roundAccRatio >= 0.9 && roundUnitWpm >= targetWpm * 0.85) {
      nextConsistent = Math.min(20, prevConsistent + 1);
    } else if (roundAccRatio < 0.78) {
      nextConsistent = Math.max(0, prevConsistent - 1);
    }

    nextKeyStats[unit] = {
      hits: (prev?.hits ?? 0) + roundHits,
      misses: (prev?.misses ?? 0) + roundMisses,
      rawMisses: (prev?.rawMisses ?? prev?.misses ?? 0) + rawMissesInRound,
      totalMs: (prev?.totalMs ?? 0) + roundAttempts * roundUnitAvgMs,
      emaMs: Math.round(clamp(updatedEmaMs, 45, 2200)),
      emaErrorRate: Number(updatedEmaErr.toFixed(4)),
      consistentMasteryRounds: nextConsistent,
      recentSampleCount: (prev?.recentSampleCount ?? 0) + samples.length,
      lastPracticedMs: nowMs,
    };

    if (roundMisses > 0) {
      weakUnitsFound.push(unit);
    }

    roundUnitBreakdown.push({
      unit,
      hits: roundHits,
      misses: roundMisses,
      unitWpm: roundUnitWpm,
      category: lang === 'bn' ? classifyBanglaUnit(unit) : undefined,
    });
  }

  // Merge confusion matrix pairs
  const nextConfusion: Record<string, number> = { ...(profile.confusionMatrix ?? {}) };
  const confusionPairsFound: ConfusionPairItem[] = [];
  if (perKey?.confusionPairs) {
    for (const [pairKey, cnt] of Object.entries(perKey.confusionPairs)) {
      if (cnt <= 0) continue;
      nextConfusion[pairKey] = clamp((nextConfusion[pairKey] ?? 0) + cnt, 1, 1000000);
      const sep = pairKey.indexOf('->');
      if (sep > 0) {
        confusionPairsFound.push({
          expected: pairKey.slice(0, sep),
          actual: pairKey.slice(sep + 2),
          count: cnt,
        });
      }
    }
  }
  confusionPairsFound.sort((a, b) => b.count - a.count);

  // Preserve Bangla stage 2/3 practiced kars / jukto in unlockedUnits
  const nextUnlocked = [...profile.unlockedUnits];
  const unlockedSet = new Set(nextUnlocked);
  for (const u of allTouchedUnits) {
    if (!unlockedSet.has(u) && nextUnlocked.length < 115) {
      if (lang === 'bn' && (classifyBanglaUnit(u) === 'kars' || classifyBanglaUnit(u) === 'jukto')) {
        unlockedSet.add(u);
        nextUnlocked.push(u);
      }
    }
  }

  // Gradual Key Mastery Unlock: requires multi-round consistency AND target speed readiness
  const newlyUnlocked: string[] = [];
  const letterOrder = lang === 'bn' ? BANGLA_LETTER_ORDER : ENGLISH_LETTER_ORDER;
  const nextLockedLetter = letterOrder.find((l) => !unlockedSet.has(l));

  if (nextLockedLetter && accuracy >= 86 && nextUnlocked.length < 115) {
    const unlockedLetterMetrics = letterOrder
      .filter((l) => unlockedSet.has(l))
      .map((l) =>
        getUnitMetrics(l, nextKeyStats[l], unlockedSet, lang, targetWpm)
      );

    const recentLettersReady = unlockedLetterMetrics
      .slice(-3)
      .every(
        (m) =>
          m.attempts >= 8 &&
          m.recentAccuracy >= 88 &&
          m.consistentMasteryRounds >= 2
      );

    const practicedUnlocked = unlockedLetterMetrics.filter((m) => m.unitWpm > 0);
    const poolAvgUnitWpm =
      practicedUnlocked.length > 0
        ? practicedUnlocked.reduce((s, m) => s + m.unitWpm, 0) / practicedUnlocked.length
        : wpm;

    if (recentLettersReady && poolAvgUnitWpm >= targetWpm * 0.72) {
      unlockedSet.add(nextLockedLetter);
      nextUnlocked.push(nextLockedLetter);
      newlyUnlocked.push(nextLockedLetter);
    }
  }

  // Update aggregate running metrics
  const prevRounds = profile.totalRounds;
  const nextRounds = prevRounds + 1;
  const nextAvgWpm = Number(
    ((profile.avgWpm * prevRounds + wpm) / nextRounds).toFixed(1)
  );
  const nextAvgCpm = Math.round((profile.avgCpm * prevRounds + cpm) / nextRounds);
  const nextAvgAcc = Number(
    ((profile.avgAccuracy * prevRounds + accuracy) / nextRounds).toFixed(1)
  );

  const dateKey = getTodayDateKey();
  const prevDay = profile.dailyStats[dateKey] ?? {
    seconds: 0,
    rounds: 0,
    wpmSum: 0,
    accuracySum: 0,
  };
  const nextDailyStats: Record<string, SmartDailyStat> = pruneDailyStats({
    ...profile.dailyStats,
    [dateKey]: {
      seconds: prevDay.seconds + safeDuration,
      rounds: prevDay.rounds + 1,
      wpmSum: prevDay.wpmSum + wpm,
      accuracySum: prevDay.accuracySum + accuracy,
    },
  });

  // Auto-advance curriculum stage when autoDifficulty is enabled and multi-round mastery holds
  let nextStage: SmartLearnStage = profile.currentStage;
  let stageAdvancedTo: SmartLearnStage | null = null;

  if (profile.autoDifficulty && accuracy >= 88 && profile.currentStage < 5) {
    const unlockedLetterCount = letterOrder.filter((l) => unlockedSet.has(l)).length;
    if (profile.currentStage === 1 && unlockedLetterCount >= 12 && nextRounds >= 4) {
      nextStage = 2;
      stageAdvancedTo = 2;
    } else if (profile.currentStage === 2 && input.stage === 2 && nextRounds >= 7) {
      nextStage = 3;
      stageAdvancedTo = 3;
    } else if (profile.currentStage === 3 && input.stage === 3 && nextRounds >= 10) {
      nextStage = 4;
      stageAdvancedTo = 4;
    } else if (profile.currentStage === 4 && input.stage === 4 && accuracy >= 90 && nextRounds >= 13) {
      nextStage = 5;
      stageAdvancedTo = 5;
    }
  }

  const updatedProfile: SmartLearnProfileData = {
    userId: profile.userId,
    language: profile.language,
    currentStage: nextStage,
    autoDifficulty: profile.autoDifficulty,
    totalPracticeSeconds: clamp(profile.totalPracticeSeconds + safeDuration, 0, 10000000),
    totalRounds: clamp(nextRounds, 0, 500000),
    bestWpm: clamp(Math.max(profile.bestWpm, wpm), 0, 400),
    avgWpm: clamp(nextAvgWpm, 0, 400),
    avgCpm: clamp(nextAvgCpm, 0, 2500),
    avgAccuracy: clamp(nextAvgAcc, 0, 100),
    unlockedUnits: nextUnlocked.slice(0, 120),
    keyStats: pruneKeyStats(nextKeyStats, nextUnlocked),
    dailyStats: nextDailyStats,
    updatedAtMs: nowMs,
    targetWpm,
    showKeyboardHint: profile.showKeyboardHint ?? true,
    showHeatmap: profile.showHeatmap ?? true,
    confusionMatrix: pruneConfusionMatrix(nextConfusion),
  };

  return {
    updatedProfile,
    wpm,
    cpm,
    accuracy,
    charsTyped: Math.max(1, charsWithSpaces),
    correctChars: correctGraphemes,
    errorCount: totalErrorEvents,
    correctedErrors,
    newlyUnlocked,
    stageAdvancedTo,
    weakUnitsFound: Array.from(new Set(weakUnitsFound)).slice(0, 10),
    confusionPairsFound: confusionPairsFound.slice(0, 6),
    roundUnitBreakdown: roundUnitBreakdown.sort(
      (a, b) => b.misses - a.misses || b.hits - a.hits
    ),
  };
}
