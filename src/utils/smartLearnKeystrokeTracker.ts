import { SmartLearnLanguage } from '../types/typing';
import { splitGraphemes } from './typingMetrics';
import { extractSmartUnits } from './smartLearnEngine';

export interface PerKeyRoundTelemetry {
  unitLatencies: Record<string, number[]>;
  rawUnitMisses: Record<string, number>;
  rawUnitHits: Record<string, number>;
  confusionPairs: Record<string, number>;
  correctedErrors: number;
  rawErrorCount: number;
}

interface SlotState {
  wordIdx: number;
  gIdx: number;
  expectedG: string;
  startPerfMs: number;
  lastCommitPerfMs: number;
  prefixTimedUnits: Set<string>;
  hadRawError: boolean;
  lastWrongCommitted: string;
  completedCleanly: boolean;
}

// Common Avro phonetic 2-step digraph precursors where pressing the 1st consonant
// temporarily yields a base letter before the 2nd key transforms it into the target.
const BANGLA_DIGRAPH_PRECURSORS: Record<string, string[]> = {
  'খ': ['ক'],
  'ঘ': ['গ'],
  'ছ': ['চ'],
  'ঝ': ['জ'],
  'ঠ': ['ট'],
  'ঢ': ['ড'],
  'থ': ['ত'],
  'ধ': ['দ'],
  'ফ': ['প'],
  'ভ': ['ব'],
  'শ': ['স'],
  'ষ': ['স'],
  'ঙ': ['ন'],
  'ঞ': ['ন'],
  'ণ': ['ন'],
  'ড়': ['র'],
  'ঢ়': ['র', 'ড়'],
  'ং': ['ন'],
  'ঃ': ['হ'],
  'য়': ['য'],
  'ঋ': ['র'],
  'আ': ['অ'],
  'ঈ': ['ই'],
  'ঊ': ['উ'],
  'ঐ': ['অ', 'ও'],
  'ঔ': ['অ', 'ও'],
};

function isProgressivePrefix(actualG: string, expectedG: string, language: SmartLearnLanguage): boolean {
  if (!actualG || !expectedG) return false;
  if (actualG === expectedG) return true;
  if (language === 'en') {
    return false;
  }

  const nfcActual = actualG.normalize('NFC');
  const nfcExpected = expectedG.normalize('NFC');
  if (nfcExpected.startsWith(nfcActual)) return true;

  const nfdActual = actualG.normalize('NFD');
  const nfdExpected = expectedG.normalize('NFD');
  if (nfdExpected.startsWith(nfdActual)) return true;

  // Check if actualG is an Avro-style single-key precursor of the expected base consonant
  const expFirst = Array.from(nfcExpected)[0] ?? '';
  const actFirst = Array.from(nfcActual)[0] ?? '';
  if (
    nfcActual.length === 1 &&
    expFirst &&
    BANGLA_DIGRAPH_PRECURSORS[expFirst]?.includes(actFirst)
  ) {
    return true;
  }

  return false;
}

function clampLatencyMs(deltaMs: number): number | null {
  if (!Number.isFinite(deltaMs)) return null;
  if (deltaMs < 35 || deltaMs > 2200) return null;
  return Math.round(deltaMs);
}

export function createKeystrokeTracker(
  targetWords: string[],
  language: SmartLearnLanguage
) {
  let prevTypedNfc = '';
  let lastEventPerfMs = 0;
  let lastCommittedEndPerfMs = 0;
  const slotStates = new Map<string, SlotState>();

  const unitLatencies: Record<string, number[]> = {};
  const rawUnitMisses: Record<string, number> = {};
  const rawUnitHits: Record<string, number> = {};
  const confusionPairs: Record<string, number> = {};
  let correctedErrors = 0;
  let rawErrorCount = 0;

  const pushLatency = (unit: string, ms: number | null) => {
    if (!unit || ms === null) return;
    if (!unitLatencies[unit]) unitLatencies[unit] = [];
    if (unitLatencies[unit].length < 250) {
      unitLatencies[unit].push(ms);
    }
  };

  const bumpMiss = (expectedUnit: string, actualToken: string) => {
    if (!expectedUnit) return;
    rawUnitMisses[expectedUnit] = (rawUnitMisses[expectedUnit] ?? 0) + 1;
    rawErrorCount += 1;

    const cleanActual = actualToken.trim().slice(0, 8);
    if (cleanActual && cleanActual !== expectedUnit) {
      const pairKey = `${expectedUnit}->${cleanActual}`;
      confusionPairs[pairKey] = (confusionPairs[pairKey] ?? 0) + 1;
    }
  };

  const finalizeAbandonedSlotsBefore = (
    currentWordIdx: number,
    currentGIdx: number,
    nowPerfMs: number
  ) => {
    for (const [, state] of slotStates.entries()) {
      if (state.completedCleanly || state.hadRawError) continue;
      const isPriorSlot =
        state.wordIdx < currentWordIdx ||
        (state.wordIdx === currentWordIdx && state.gIdx < currentGIdx);
      if (isPriorSlot && nowPerfMs - state.lastCommitPerfMs >= 0) {
        // Abandoned an incomplete prefix before finishing the cluster
        state.hadRawError = true;
        const units = extractSmartUnits(state.expectedG, language);
        const primary = units[units.length - 1] ?? state.expectedG;
        bumpMiss(primary, '');
      }
    }
  };

  const recordCommit = (nextTextRaw: string, nowPerfMs: number) => {
    const nextNfc = nextTextRaw.normalize('NFC');
    if (nextNfc === prevTypedNfc) return;

    if (lastEventPerfMs === 0) {
      lastEventPerfMs = nowPerfMs;
      lastCommittedEndPerfMs = nowPerfMs;
    }

    const isDeletion = nextNfc.length < prevTypedNfc.length;
    if (isDeletion) {
      // Check if an existing error slot just got erased to track correctedErrors
      const prevTokens = prevTypedNfc.trimStart().split(/\s+/).filter(Boolean);
      const nextTokens = nextNfc.trimStart().split(/\s+/).filter(Boolean);
      const wIdx = Math.max(0, nextTokens.length - 1);
      const prevG = splitGraphemes(prevTokens[wIdx] ?? '');
      const nextG = splitGraphemes(nextTokens[wIdx] ?? '');
      if (nextG.length < prevG.length) {
        const key = `${wIdx}:${nextG.length}`;
        const slot = slotStates.get(key);
        if (slot && slot.hadRawError) {
          correctedErrors += 1;
          slot.lastWrongCommitted = '';
        }
      }
      prevTypedNfc = nextNfc;
      lastEventPerfMs = nowPerfMs;
      return;
    }

    const endsWithWhitespace = /\s$/.test(nextNfc);
    const tokens = nextNfc.trimStart().split(/\s+/).filter(Boolean);

    if (endsWithWhitespace) {
      // Just finished typing a word with space
      const finishedWIdx = Math.max(0, tokens.length - 1);
      finalizeAbandonedSlotsBefore(finishedWIdx + 1, 0, nowPerfMs);
      prevTypedNfc = nextNfc;
      lastEventPerfMs = nowPerfMs;
      lastCommittedEndPerfMs = nowPerfMs;
      return;
    }

    const activeWIdx = Math.max(0, tokens.length - 1);
    const targetWord = targetWords[activeWIdx];
    if (!targetWord) {
      prevTypedNfc = nextNfc;
      lastEventPerfMs = nowPerfMs;
      return;
    }

    const activeToken = tokens[activeWIdx] ?? '';
    const expGraphemes = splitGraphemes(targetWord);
    const typGraphemes = splitGraphemes(activeToken);
    if (typGraphemes.length === 0) {
      prevTypedNfc = nextNfc;
      lastEventPerfMs = nowPerfMs;
      return;
    }

    const activeGIdx = typGraphemes.length - 1;
    finalizeAbandonedSlotsBefore(activeWIdx, activeGIdx, nowPerfMs);

    if (activeGIdx >= expGraphemes.length) {
      // Extra characters typed beyond word length
      const lastExpUnit = extractSmartUnits(
        expGraphemes[expGraphemes.length - 1] ?? '',
        language
      )[0];
      const extraChar = typGraphemes[activeGIdx] ?? '';
      if (lastExpUnit) {
        bumpMiss(lastExpUnit, extraChar);
      }
      prevTypedNfc = nextNfc;
      lastEventPerfMs = nowPerfMs;
      return;
    }

    const expG = expGraphemes[activeGIdx];
    const actG = typGraphemes[activeGIdx];
    const slotKey = `${activeWIdx}:${activeGIdx}`;

    let state = slotStates.get(slotKey);
    if (!state) {
      state = {
        wordIdx: activeWIdx,
        gIdx: activeGIdx,
        expectedG: expG,
        startPerfMs: lastCommittedEndPerfMs || nowPerfMs,
        lastCommitPerfMs: lastCommittedEndPerfMs || nowPerfMs,
        prefixTimedUnits: new Set<string>(),
        hadRawError: false,
        lastWrongCommitted: '',
        completedCleanly: false,
      };
      slotStates.set(slotKey, state);
    }

    const stepDeltaMs = clampLatencyMs(nowPerfMs - state.lastCommitPerfMs);
    const overallSlotDeltaMs = clampLatencyMs(nowPerfMs - lastCommittedEndPerfMs);
    state.lastCommitPerfMs = nowPerfMs;

    const expUnits = extractSmartUnits(expG, language);

    if (actG === expG) {
      // Exact grapheme completion!
      if (!state.completedCleanly) {
        state.completedCleanly = true;
        const remainingUnits = expUnits.filter((u) => !state!.prefixTimedUnits.has(u));
        const unitsToTime = remainingUnits.length > 0 ? remainingUnits : expUnits;
        const sampleMs =
          state.prefixTimedUnits.size > 0 ? stepDeltaMs : overallSlotDeltaMs ?? stepDeltaMs;

        if (unitsToTime.length === 1) {
          pushLatency(unitsToTime[0], sampleMs);
        } else if (unitsToTime.length > 1 && sampleMs !== null) {
          const splitMs = Math.max(40, Math.round(sampleMs / unitsToTime.length));
          for (const u of unitsToTime) {
            pushLatency(u, splitMs);
          }
        }

        for (const u of expUnits) {
          rawUnitHits[u] = (rawUnitHits[u] ?? 0) + 1;
        }
      }
      lastCommittedEndPerfMs = nowPerfMs;
    } else if (isProgressivePrefix(actG, expG, language)) {
      // Incomplete valid Bengali cluster / progressive vowel-sign step -> do NOT penalize!
      const partialUnits = extractSmartUnits(actG, language);
      for (const pu of partialUnits) {
        if (!state.prefixTimedUnits.has(pu) && expUnits.includes(pu)) {
          state.prefixTimedUnits.add(pu);
          pushLatency(pu, stepDeltaMs ?? overallSlotDeltaMs);
        }
      }
    } else {
      // Definite mismatch! Record raw miss & confusion pair (even if Backspaced later)
      if (state.lastWrongCommitted !== actG) {
        state.lastWrongCommitted = actG;
        state.hadRawError = true;
        const actUnits = extractSmartUnits(actG, language);
        const primaryExp =
          expUnits.find((eu, idx) => actUnits[idx] !== eu) ?? expUnits[0] ?? expG;
        const primaryAct =
          actUnits.find((au, idx) => expUnits[idx] !== au) ?? actUnits[0] ?? actG;
        bumpMiss(primaryExp, primaryAct);
      }
      lastCommittedEndPerfMs = nowPerfMs;
    }

    prevTypedNfc = nextNfc;
    lastEventPerfMs = nowPerfMs;
  };

  const getSummary = (): PerKeyRoundTelemetry => ({
    unitLatencies,
    rawUnitMisses,
    rawUnitHits,
    confusionPairs,
    correctedErrors,
    rawErrorCount,
  });

  return {
    recordCommit,
    getSummary,
  };
}

/**
 * Returns the exact next visible character/unit the learner needs to type right now,
 * accounting for partial Bengali grapheme prefixes (e.g. after typing 'ক' for 'কা', returns 'া').
 */
export function getNextExpectedTargetChar(
  targetWords: string[],
  typedText: string,
  language: SmartLearnLanguage
): string {
  const normalized = typedText.normalize('NFC');
  const endsWithSpace = /\s$/.test(normalized);
  const tokens = normalized.trimStart().split(/\s+/).filter(Boolean);
  const completedCount = endsWithSpace ? tokens.length : Math.max(0, tokens.length - 1);
  const activeWord = targetWords[completedCount];
  if (!activeWord) return '';

  if (endsWithSpace || tokens.length === 0) {
    const firstG = splitGraphemes(activeWord)[0] ?? '';
    return Array.from(firstG)[0] ?? '';
  }

  const activeToken = tokens[completedCount] ?? '';
  const expG = splitGraphemes(activeWord);
  const actG = splitGraphemes(activeToken);

  if (actG.length === 0) {
    const first = expG[0] ?? '';
    return Array.from(first)[0] ?? '';
  }

  const lastIdx = actG.length - 1;
  const currentExpG = expG[lastIdx];
  const currentActG = actG[lastIdx];

  if (currentExpG && currentActG !== currentExpG) {
    if (language === 'bn' && isProgressivePrefix(currentActG, currentExpG, 'bn')) {
      const expUnits = extractSmartUnits(currentExpG, 'bn');
      const actUnits = extractSmartUnits(currentActG, 'bn');
      const nextSub = expUnits.find((u, idx) => actUnits[idx] !== u);
      if (nextSub) return nextSub;
    }
    return Array.from(currentExpG)[0] ?? currentExpG;
  }

  // Current grapheme is finished -> point to next grapheme or Space
  if (actG.length < expG.length) {
    const nextG = expG[actG.length];
    return Array.from(nextG)[0] ?? nextG;
  }

  if (completedCount < targetWords.length - 1) {
    return ' ';
  }
  return '';
}
