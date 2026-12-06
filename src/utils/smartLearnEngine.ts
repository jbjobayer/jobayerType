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
import { getTodayDateKey, splitGraphemes } from './typingMetrics';

export interface DerivedUnitMetrics {
  unit: string;
  hits: number;
  misses: number;
  attempts: number;
  accuracy: number;
  errorRate: number;
  avgMs: number;
  unitWpm: number;
  confidence: number;
  status: SmartLearnUnitStatus;
  banglaCategory?: BanglaUnitCategory;
}

export interface AdaptiveRoundPrompt {
  text: string;
  words: string[];
  focusUnits: string[];
  stage: SmartLearnStage;
  roundReasonBn: string;
}

export interface RoundEvaluationInput {
  targetText: string;
  typedText: string;
  durationSeconds: number;
  avgKeystrokeMs: number;
  focusUnits: string[];
  stage: SmartLearnStage;
}

export interface RoundApplyOutcome {
  updatedProfile: SmartLearnProfileData;
  wpm: number;
  cpm: number;
  accuracy: number;
  charsTyped: number;
  correctChars: number;
  errorCount: number;
  newlyUnlocked: string[];
  stageAdvancedTo: SmartLearnStage | null;
  weakUnitsFound: string[];
  roundUnitBreakdown: Array<{
    unit: string;
    hits: number;
    misses: number;
    category?: BanglaUnitCategory;
  }>;
}

const BANGLA_JUKTO_SET = new Set(BANGLA_JUKTO_UNITS);
const BANGLA_KAR_SET = new Set(BANGLA_KAR_PHOLA_UNITS);

// Regex matching Bangla conjuncts (consonant + virama + consonant...), pholas (্র, ্য, র্),
// vowel signs/modifiers, and independent Bangla letters.
const BN_UNIT_REGEX =
  /[\u0995-\u09B9\u09DC-\u09DF]\u09CD[\u0995-\u09B9\u09DC-\u09DF](?:\u09CD[\u0995-\u09B9\u09DC-\u09DF])*|\u09CD[\u09B0\u09AF]|\u09B0\u09CD|[\u0985-\u09B9\u09DC-\u09DF\u09BE-\u09CC\u09D7\u0981\u0982\u0983\u09CE]/g;

export function classifyBanglaUnit(unit: string): BanglaUnitCategory {
  if (BANGLA_JUKTO_SET.has(unit)) return 'jukto';
  if (BANGLA_KAR_SET.has(unit)) return 'kars';
  // Check any consonant + virama + consonant sequence (excluding standalone phola markers)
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
  };
}

export function getUnitMetrics(
  unit: string,
  stat: SmartKeyStat | undefined,
  unlockedSet: Set<string>,
  language: SmartLearnLanguage
): DerivedUnitMetrics {
  const hits = stat?.hits ?? 0;
  const misses = stat?.misses ?? 0;
  const attempts = hits + misses;
  const accuracy = attempts > 0 ? Number(((hits / attempts) * 100).toFixed(1)) : 100;
  const errorRate = attempts > 0 ? Number(((misses / attempts) * 100).toFixed(1)) : 0;
  const avgMs = attempts > 0 ? Math.round((stat?.totalMs ?? 0) / attempts) : 0;
  const unitWpm = avgMs > 0 ? Math.min(220, Math.round(12000 / Math.max(80, avgMs))) : 0;

  const targetWpm = language === 'bn' ? 18 : 28;
  const volumeFactor = Math.min(1, attempts / 12);
  const accFactor = Math.max(0, Math.min(1, (accuracy - 60) / 38));
  const speedFactor = unitWpm > 0 ? Math.min(1, unitWpm / targetWpm) : 0.4;

  const confidence =
    attempts === 0
      ? 0
      : Math.round((accFactor * 0.55 + speedFactor * 0.25 + volumeFactor * 0.2) * 100);

  let status: SmartLearnUnitStatus;
  if (!unlockedSet.has(unit)) {
    status = 'locked';
  } else if (attempts < 4) {
    status = 'learning';
  } else if (accuracy < 88 || (attempts >= 6 && confidence < 58)) {
    status = 'weak';
  } else if (accuracy >= 92 && confidence >= 70) {
    status = 'strong';
  } else {
    status = 'learning';
  }

  return {
    unit,
    hits,
    misses,
    attempts,
    accuracy,
    errorRate,
    avgMs,
    unitWpm,
    confidence,
    status,
    banglaCategory: language === 'bn' ? classifyBanglaUnit(unit) : undefined,
  };
}

export function computeDashboardTelemetry(profile: SmartLearnProfileData): {
  allUnits: DerivedUnitMetrics[];
  weakUnits: DerivedUnitMetrics[];
  strongUnits: DerivedUnitMetrics[];
  learningUnits: DerivedUnitMetrics[];
  lockedUnits: DerivedUnitMetrics[];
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

  // Also ensure every practiced key appears even if not in baseline list
  const orderedUnits = Array.from(
    new Set([...trackUnits, ...Object.keys(profile.keyStats)])
  );

  const allUnits = orderedUnits.map((unit) =>
    getUnitMetrics(unit, profile.keyStats[unit], unlockedSet, profile.language)
  );

  const weakUnits = allUnits
    .filter((u) => u.status === 'weak')
    .sort((a, b) => a.accuracy - b.accuracy || a.confidence - b.confidence);

  const strongUnits = allUnits
    .filter((u) => u.status === 'strong')
    .sort((a, b) => b.confidence - a.confidence || b.unitWpm - a.unitWpm);

  const learningUnits = allUnits
    .filter((u) => u.status === 'learning')
    .sort((a, b) => a.confidence - b.confidence);

  const lockedUnits = allUnits.filter((u) => u.status === 'locked');

  if (profile.language !== 'bn') {
    return { allUnits, weakUnits, strongUnits, learningUnits, lockedUnits };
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
    strongUnits,
    learningUnits,
    lockedUnits,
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

function pickWeightedWordPool(
  corpus: string[],
  focusUnits: string[],
  language: SmartLearnLanguage,
  count: number,
  excludeText?: string
): string[] {
  const focusSet = new Set(focusUnits);
  const scored = corpus.map((word) => {
    const units = extractSmartUnits(word, language);
    let score = 0;
    for (const u of units) {
      if (focusSet.has(u)) score += 3;
    }
    if (excludeText && excludeText.includes(word)) {
      score -= 1.5;
    }
    return { word, score };
  });

  const focused = shuffleArray(scored.filter((s) => s.score > 0))
    .sort((a, b) => b.score - a.score)
    .map((s) => s.word);
  const others = shuffleArray(scored.filter((s) => s.score <= 0).map((s) => s.word));

  const targetFocusCount = Math.ceil(count * 0.7);
  const picked: string[] = [];

  for (let i = 0; i < targetFocusCount && focused.length > 0; i++) {
    picked.push(focused[i % focused.length]);
  }
  const restPool = [...others, ...focused];
  let idx = 0;
  while (picked.length < count && restPool.length > 0) {
    picked.push(restPool[idx % restPool.length]);
    idx += 1;
  }

  return shuffleArray(picked).slice(0, count);
}

function buildEnglishStage1Words(
  unlockedLetters: string[],
  focusUnits: string[],
  count: number
): string[] {
  const allowed = new Set(unlockedLetters);
  const realUnlocked = ENGLISH_COMMON_WORDS.filter((w) =>
    w.split('').every((ch) => allowed.has(ch))
  );

  const vowels = unlockedLetters.filter((ch) => 'aeiouy'.includes(ch));
  const consonants = unlockedLetters.filter((ch) => !'aeiouy'.includes(ch));
  const safeVowels = vowels.length > 0 ? vowels : ['e', 'i'];
  const safeConsonants = consonants.length > 0 ? consonants : ['n', 't', 'r', 'l'];

  const synthetic: string[] = [];
  const focusPool = focusUnits.length > 0 ? focusUnits : unlockedLetters.slice(-2);

  for (let i = 0; i < 28; i++) {
    const len = 3 + (i % 3); // 3 to 5 chars
    const focusChar = focusPool[i % focusPool.length];
    let word = '';
    for (let k = 0; k < len; k++) {
      if (k === i % len && allowed.has(focusChar)) {
        word += focusChar;
      } else if (k % 2 === 1) {
        word += safeVowels[(i + k * 3) % safeVowels.length];
      } else {
        word += safeConsonants[(i * 2 + k) % safeConsonants.length];
      }
    }
    synthetic.push(word);
  }

  const combined = Array.from(new Set([...realUnlocked, ...synthetic]));
  return pickWeightedWordPool(combined, focusUnits, 'en', count);
}

function buildBanglaStage1Words(
  unlockedLetters: string[],
  focusUnits: string[],
  count: number
): string[] {
  const allowed = new Set(unlockedLetters);
  const realUnlocked = BANGLA_SIMPLE_WORDS.filter((w) => {
    const units = extractSmartUnits(w, 'bn');
    return units.length >= 2 && units.every((u) => allowed.has(u));
  });

  const focusPool = focusUnits.length > 0 ? focusUnits : unlockedLetters.slice(-2);
  const synthetic: string[] = [];
  for (let i = 0; i < 24; i++) {
    const len = 2 + (i % 2); // 2 or 3 letters
    let word = '';
    for (let k = 0; k < len; k++) {
      if (k === i % len && allowed.has(focusPool[i % focusPool.length])) {
        word += focusPool[i % focusPool.length];
      } else {
        word += unlockedLetters[(i * 3 + k * 5) % unlockedLetters.length];
      }
    }
    synthetic.push(word);
  }

  const combined = Array.from(new Set([...realUnlocked, ...synthetic]));
  return pickWeightedWordPool(combined, focusUnits, 'bn', count);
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

  // Determine focus units
  let focusUnits: string[] = [];
  if (options?.focusOverride && options.focusOverride.length > 0) {
    focusUnits = options.focusOverride.slice(0, 4);
  } else if (stage === 2 && lang === 'bn') {
    const weakKars = telemetry.allUnits
      .filter((u) => u.banglaCategory === 'kars' && u.misses > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .map((u) => u.unit);
    const unpracticedKars = BANGLA_KAR_PHOLA_UNITS.filter(
      (k) => !(profile.keyStats[k]?.hits || profile.keyStats[k]?.misses)
    );
    focusUnits = [...weakKars, ...unpracticedKars, ...BANGLA_KAR_PHOLA_UNITS].slice(0, 3);
  } else if (stage === 3 && lang === 'bn') {
    const weakJukto = telemetry.allUnits
      .filter((u) => u.banglaCategory === 'jukto' && u.misses > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .map((u) => u.unit);
    const unpracticedJukto = BANGLA_JUKTO_UNITS.filter(
      (j) => !(profile.keyStats[j]?.hits || profile.keyStats[j]?.misses)
    );
    focusUnits = [...weakJukto, ...unpracticedJukto, ...BANGLA_JUKTO_UNITS].slice(0, 3);
  } else {
    const weakList = telemetry.weakUnits.map((u) => u.unit);
    const learningList = telemetry.learningUnits.map((u) => u.unit);
    const newestUnlocked =
      profile.unlockedUnits.length > 0
        ? [profile.unlockedUnits[profile.unlockedUnits.length - 1]]
        : [];
    focusUnits = Array.from(
      new Set([...weakList, ...learningList, ...newestUnlocked])
    ).slice(0, 4);
    if (focusUnits.length === 0) {
      focusUnits = profile.unlockedUnits.slice(-3);
    }
  }

  let words: string[] = [];

  if (lang === 'en') {
    if (stage === 1) {
      words = buildEnglishStage1Words(profile.unlockedUnits, focusUnits, 16);
    } else if (stage === 2) {
      const targetCombos = shuffleArray(ENGLISH_COMBOS).slice(0, 12);
      const comboWords = ENGLISH_COMMON_WORDS.filter((w) =>
        targetCombos.some((c) => w.includes(c))
      );
      const comboTokens = [...targetCombos.slice(0, 6), ...comboWords];
      words = pickWeightedWordPool(
        comboTokens,
        focusUnits,
        'en',
        16,
        options?.previousText
      );
    } else if (stage === 3) {
      words = pickWeightedWordPool(
        ENGLISH_COMMON_WORDS,
        focusUnits,
        'en',
        16,
        options?.previousText
      );
    } else if (stage === 4) {
      words = pickWeightedWordPool(
        ENGLISH_DIFFICULT_WORDS,
        focusUnits,
        'en',
        11,
        options?.previousText
      );
    } else {
      const picked = shuffleArray(
        ENGLISH_SENTENCES.filter((s) => s !== options?.previousText)
      ).slice(0, 2);
      const joined = picked.join(' ');
      words = joined.split(/\s+/).filter(Boolean);
    }
  } else {
    if (stage === 1) {
      words = buildBanglaStage1Words(profile.unlockedUnits, focusUnits, 15);
    } else if (stage === 2) {
      words = pickWeightedWordPool(
        BANGLA_KAR_PHOLA_WORDS,
        focusUnits,
        'bn',
        15,
        options?.previousText
      );
    } else if (stage === 3) {
      words = pickWeightedWordPool(
        BANGLA_JUKTO_WORDS,
        focusUnits,
        'bn',
        14,
        options?.previousText
      );
    } else if (stage === 4) {
      words = pickWeightedWordPool(
        BANGLA_DIFFICULT_WORDS,
        focusUnits,
        'bn',
        10,
        options?.previousText
      );
    } else {
      const picked = shuffleArray(
        BANGLA_SENTENCES.filter((s) => s !== options?.previousText)
      ).slice(0, 2);
      const joined = picked.join(' ');
      words = joined.split(/\s+/).filter(Boolean);
    }
  }

  const text = words.join(' ').normalize('NFC');

  const hasWeak = telemetry.weakUnits.some((w) => focusUnits.includes(w.unit));
  const roundReasonBn = options?.focusOverride?.length
    ? `টার্গেট অক্ষর (${focusUnits.join(', ')}) নিবিড় অনুশীলন`
    : hasWeak
      ? `দুর্বল অক্ষর (${focusUnits.slice(0, 3).join(', ')}) উন্নতির জন্য অ্যাডাপ্টিভ রাউন্ড`
      : stage === 1
        ? `নতুন আনলক হওয়া অক্ষর (${focusUnits.slice(0, 3).join(', ')}) দিয়ে অনুশীলন`
        : `ধাপ ${stage} অনুযায়ী গতি ও নির্ভুলতা অনুশীলন`;

  return {
    text,
    words,
    focusUnits,
    stage,
    roundReasonBn,
  };
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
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

export function applyRoundResults(
  profile: SmartLearnProfileData,
  input: RoundEvaluationInput
): RoundApplyOutcome {
  const targetWords = input.targetText.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const typedWords = input.typedText.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  const lang = profile.language;

  let totalTypedGraphemes = 0;
  let correctGraphemes = 0;
  let errorCount = 0;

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
      errorCount += Math.max(1, Math.max(expG.length, typG.length) - matched);

      // Map unit-level hits vs misses inside this mistyped word
      const typUnits = extractSmartUnits(typWord, lang);
      const minU = Math.min(units.length, typUnits.length);
      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const expU = units[uIdx];
        const hit =
          (uIdx < minU && typUnits[uIdx] === expU) ||
          (typUnits.includes(expU) && units.filter((x) => x === expU).length <= typUnits.filter((x) => x === expU).length);
        bumpUnit(expU, hit);
      }
    }
  }

  const safeDuration = clamp(Math.round(input.durationSeconds), 1, 3600);
  const elapsedMin = Math.max(safeDuration, 1) / 60;
  const charsWithSpaces = Array.from(input.typedText.normalize('NFC').replace(/[\r\n]+/g, '')).length;
  const denom = Math.max(totalTypedGraphemes, correctGraphemes + errorCount);
  const accuracy =
    denom > 0 ? clamp(Number((((denom - errorCount) / denom) * 100).toFixed(1)), 0, 100) : 100;
  const grossWpm = charsWithSpaces > 0 ? (charsWithSpaces / 5) / elapsedMin : 0;
  const wpm = clamp(Math.round(grossWpm * (accuracy / 100)), 0, 400);
  const cpm = clamp(Math.round(charsWithSpaces / elapsedMin), 0, 2500);
  const clampedUnitMs = clamp(Math.round(input.avgKeystrokeMs || 220), 60, 2000);

  const nowMs = Date.now();
  const nextKeyStats: Record<string, SmartKeyStat> = { ...profile.keyStats };

  const roundUnitBreakdown: RoundApplyOutcome['roundUnitBreakdown'] = [];
  const weakUnitsFound: string[] = [];

  for (const [unit, counts] of unitRoundCounts.entries()) {
    const prev = nextKeyStats[unit] ?? {
      hits: 0,
      misses: 0,
      totalMs: 0,
      lastPracticedMs: nowMs,
    };
    const attemptsInRound = counts.hits + counts.misses;
    nextKeyStats[unit] = {
      hits: prev.hits + counts.hits,
      misses: prev.misses + counts.misses,
      totalMs: prev.totalMs + attemptsInRound * clampedUnitMs,
      lastPracticedMs: nowMs,
    };

    if (counts.misses > 0) {
      weakUnitsFound.push(unit);
    }

    roundUnitBreakdown.push({
      unit,
      hits: counts.hits,
      misses: counts.misses,
      category: lang === 'bn' ? classifyBanglaUnit(unit) : undefined,
    });
  }

  // Also ensure Bangla stage 2/3 unlocked list includes practiced kars / jukto up to limit
  const nextUnlocked = [...profile.unlockedUnits];
  const unlockedSet = new Set(nextUnlocked);
  for (const u of unitRoundCounts.keys()) {
    if (!unlockedSet.has(u) && nextUnlocked.length < 115) {
      if (lang === 'bn' && (classifyBanglaUnit(u) === 'kars' || classifyBanglaUnit(u) === 'jukto')) {
        unlockedSet.add(u);
        nextUnlocked.push(u);
      }
    }
  }

  // Unlock next progressive letter(s) when current unlocked pool is performing cleanly
  const newlyUnlocked: string[] = [];
  const letterOrder = lang === 'bn' ? BANGLA_LETTER_ORDER : ENGLISH_LETTER_ORDER;
  const nextLockedLetter = letterOrder.find((l) => !unlockedSet.has(l));

  if (nextLockedLetter && accuracy >= 84 && nextUnlocked.length < 115) {
    const unlockedLetterMetrics = letterOrder
      .filter((l) => unlockedSet.has(l))
      .map((l) => getUnitMetrics(l, nextKeyStats[l], unlockedSet, lang));

    const recentLettersReady = unlockedLetterMetrics
      .slice(-3)
      .every((m) => m.attempts >= 3 && m.accuracy >= 80);

    if (recentLettersReady || accuracy >= 92) {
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

  // Auto-advance curriculum stage when autoDifficulty is enabled and threshold met
  let nextStage: SmartLearnStage = profile.currentStage;
  let stageAdvancedTo: SmartLearnStage | null = null;

  if (profile.autoDifficulty && accuracy >= 88 && profile.currentStage < 5) {
    const unlockedLetterCount = letterOrder.filter((l) => unlockedSet.has(l)).length;
    if (profile.currentStage === 1 && unlockedLetterCount >= 10 && nextRounds >= 3) {
      nextStage = 2;
      stageAdvancedTo = 2;
    } else if (profile.currentStage === 2 && input.stage === 2 && nextRounds >= 5) {
      nextStage = 3;
      stageAdvancedTo = 3;
    } else if (profile.currentStage === 3 && input.stage === 3 && nextRounds >= 7) {
      nextStage = 4;
      stageAdvancedTo = 4;
    } else if (profile.currentStage === 4 && input.stage === 4 && accuracy >= 90 && nextRounds >= 9) {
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
  };

  return {
    updatedProfile,
    wpm,
    cpm,
    accuracy,
    charsTyped: Math.max(1, charsWithSpaces),
    correctChars: correctGraphemes,
    errorCount,
    newlyUnlocked,
    stageAdvancedTo,
    weakUnitsFound: Array.from(new Set(weakUnitsFound)).slice(0, 10),
    roundUnitBreakdown: roundUnitBreakdown.sort(
      (a, b) => b.misses - a.misses || b.hits - a.hits
    ),
  };
}
