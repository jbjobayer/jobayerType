import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SmartDailyStat,
  SmartKeyStat,
  SmartLearnHistoryItem,
  SmartLearnLanguage,
  SmartLearnProfileData,
  SmartLearnStage,
} from '../types/typing';
import {
  BANGLA_STARTER_JUKTO,
  BANGLA_STARTER_KARS,
} from '../data/smartLearnCurriculum';
import {
  classifyBanglaUnit,
  createDefaultSmartLearnProfile,
  getDefaultTargetWpm,
} from '../utils/smartLearnEngine';
import { ensureUserProfile, isCloudSyncEligible } from './progressService';

const LOCAL_PROFILE_PREFIX = 'besttype_smartlearn_profile_v1';
const LOCAL_HISTORY_PREFIX = 'besttype_smartlearn_history_v1';

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeStage(raw: unknown): SmartLearnStage {
  const n = Math.round(Number(raw));
  if (n >= 1 && n <= 5) return n as SmartLearnStage;
  return 1;
}

function sanitizeDateKey(dateKey: string): string {
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)) {
    return dateKey;
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeKeyStatsMap(raw: unknown): Record<string, SmartKeyStat> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, SmartKeyStat> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || count >= 120 || !val || typeof val !== 'object') continue;
    const item = val as Record<string, unknown>;
    const hits = clamp(Math.round(Number(item.hits ?? 0)), 0, 1000000);
    const misses = clamp(Math.round(Number(item.misses ?? 0)), 0, 1000000);
    const totalMs = clamp(Math.round(Number(item.totalMs ?? 0)), 0, 100000000);
    const attempts = hits + misses;
    const legacyAvgMs = attempts > 0 ? Math.round(totalMs / attempts) : 0;

    const stat: SmartKeyStat = {
      hits,
      misses,
      totalMs,
      lastPracticedMs: clamp(
        Math.round(Number(item.lastPracticedMs ?? Date.now())),
        0,
        9999999999999
      ),
    };

    if (typeof item.emaMs === 'number' && Number.isFinite(item.emaMs) && item.emaMs > 0) {
      stat.emaMs = clamp(Math.round(item.emaMs), 45, 2200);
    } else if (legacyAvgMs > 0) {
      stat.emaMs = clamp(legacyAvgMs, 45, 2200);
    }

    if (typeof item.emaErrorRate === 'number' && Number.isFinite(item.emaErrorRate)) {
      stat.emaErrorRate = clamp(Number(item.emaErrorRate.toFixed(4)), 0, 1);
    } else if (attempts > 0) {
      stat.emaErrorRate = clamp(Number((misses / attempts).toFixed(4)), 0, 1);
    }

    if (typeof item.rawMisses === 'number' && Number.isFinite(item.rawMisses)) {
      stat.rawMisses = clamp(Math.round(item.rawMisses), 0, 1000000);
    }
    if (
      typeof item.consistentMasteryRounds === 'number' &&
      Number.isFinite(item.consistentMasteryRounds)
    ) {
      stat.consistentMasteryRounds = clamp(Math.round(item.consistentMasteryRounds), 0, 100);
    } else if (attempts >= 12 && hits / Math.max(1, attempts) >= 0.92) {
      // Safe backward migration: preserve legacy strong readiness without auto-overriding low-attempt keys
      stat.consistentMasteryRounds = 2;
    }
    if (
      typeof item.recentSampleCount === 'number' &&
      Number.isFinite(item.recentSampleCount)
    ) {
      stat.recentSampleCount = clamp(Math.round(item.recentSampleCount), 0, 1000000);
    }

    result[key.slice(0, 24)] = stat;
    count += 1;
  }
  return result;
}

function sanitizeConfusionMatrix(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(
      ([k, v]) =>
        k.includes('->') &&
        k.length <= 32 &&
        typeof v === 'number' &&
        Number.isFinite(v) &&
        v > 0
    )
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 80);

  const result: Record<string, number> = {};
  for (const [k, v] of entries) {
    result[k] = clamp(Math.round(Number(v)), 1, 1000000);
  }
  return result;
}

function sanitizeDailyStatsMap(raw: unknown): Record<string, SmartDailyStat> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, SmartDailyStat> = {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([k]) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(k))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 90);

  for (const [dateKey, val] of entries) {
    if (!val || typeof val !== 'object') continue;
    const item = val as Record<string, unknown>;
    result[dateKey] = {
      seconds: clamp(Math.round(Number(item.seconds ?? 0)), 0, 864000),
      rounds: clamp(Math.round(Number(item.rounds ?? 0)), 0, 10000),
      wpmSum: clamp(Number(item.wpmSum ?? 0), 0, 500000),
      accuracySum: clamp(Number(item.accuracySum ?? 0), 0, 1000000),
    };
  }
  return result;
}

function sanitizeUnlockedUnits(
  raw: unknown,
  language: SmartLearnLanguage
): string[] {
  const fallback = createDefaultSmartLearnProfile('local', language).unlockedUnits;
  if (!Array.isArray(raw)) return fallback;
  const cleaned = Array.from(
    new Set(
      raw
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .map((u) => u.slice(0, 24))
    )
  ).slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function normalizeSmartLearnProfile(
  raw: Partial<SmartLearnProfileData> | Record<string, unknown>,
  userId: string,
  language: SmartLearnLanguage
): SmartLearnProfileData {
  const safeUid = sanitizeId(userId);
  const fallbackTargetWpm = getDefaultTargetWpm(language);
  const rawTargetWpm = Number(raw.targetWpm);
  const targetWpm =
    Number.isFinite(rawTargetWpm) && rawTargetWpm >= 10
      ? clamp(Math.round(rawTargetWpm), 10, 120)
      : fallbackTargetWpm;

  const stage = sanitizeStage(raw.currentStage);
  const keyStats = sanitizeKeyStatsMap(raw.keyStats);
  let unlockedUnits = sanitizeUnlockedUnits(raw.unlockedUnits, language);

  // Safe backward migration for existing Bangla Stage 2/3+ profiles
  if (language === 'bn' && stage >= 2) {
    const unlockedSet = new Set(unlockedUnits);
    const hasKar = unlockedUnits.some((u) => classifyBanglaUnit(u) === 'kars');
    if (!hasKar) {
      for (const k of BANGLA_STARTER_KARS) {
        if (!unlockedSet.has(k) && unlockedUnits.length < 115) {
          unlockedSet.add(k);
          unlockedUnits = [...unlockedUnits, k];
        }
      }
    }
    if (stage >= 3) {
      const hasJukto = unlockedUnits.some((u) => classifyBanglaUnit(u) === 'jukto');
      if (!hasJukto) {
        for (const j of BANGLA_STARTER_JUKTO) {
          if (!unlockedSet.has(j) && unlockedUnits.length < 115) {
            unlockedSet.add(j);
            unlockedUnits = [...unlockedUnits, j];
          }
        }
      }
    }
  }

  return {
    userId: safeUid,
    language,
    currentStage: stage,
    autoDifficulty: raw.autoDifficulty === undefined ? true : Boolean(raw.autoDifficulty),
    totalPracticeSeconds: clamp(Math.round(Number(raw.totalPracticeSeconds ?? 0)), 0, 10000000),
    totalRounds: clamp(Math.round(Number(raw.totalRounds ?? 0)), 0, 500000),
    bestWpm: clamp(Math.round(Number(raw.bestWpm ?? 0)), 0, 400),
    avgWpm: clamp(Number(Number(raw.avgWpm ?? 0).toFixed(1)), 0, 400),
    avgCpm: clamp(Math.round(Number(raw.avgCpm ?? 0)), 0, 2500),
    avgAccuracy: clamp(Number(Number(raw.avgAccuracy ?? 100).toFixed(1)), 0, 100),
    unlockedUnits,
    keyStats,
    dailyStats: sanitizeDailyStatsMap(raw.dailyStats),
    updatedAtMs: Number(raw.updatedAtMs ?? Date.now()),
    targetWpm,
    showKeyboardHint:
      raw.showKeyboardHint === undefined ? true : Boolean(raw.showKeyboardHint),
    showHeatmap: raw.showHeatmap === undefined ? true : Boolean(raw.showHeatmap),
    confusionMatrix: sanitizeConfusionMatrix(raw.confusionMatrix),
  };
}

export function loadLocalSmartLearnProfile(
  userId: string,
  language: SmartLearnLanguage
): SmartLearnProfileData {
  const safeUid = sanitizeId(userId);
  try {
    const raw = localStorage.getItem(`${LOCAL_PROFILE_PREFIX}_${safeUid}_${language}`);
    if (!raw) return createDefaultSmartLearnProfile(safeUid, language);
    const parsed = JSON.parse(raw);
    return normalizeSmartLearnProfile(parsed, safeUid, language);
  } catch {
    return createDefaultSmartLearnProfile(safeUid, language);
  }
}

export function saveLocalSmartLearnProfile(profile: SmartLearnProfileData): void {
  const safeUid = sanitizeId(profile.userId);
  try {
    localStorage.setItem(
      `${LOCAL_PROFILE_PREFIX}_${safeUid}_${profile.language}`,
      JSON.stringify(profile)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalSmartLearnHistory(
  userId: string,
  language?: SmartLearnLanguage
): SmartLearnHistoryItem[] {
  const safeUid = sanitizeId(userId);
  try {
    const raw = localStorage.getItem(`${LOCAL_HISTORY_PREFIX}_${safeUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items = parsed
      .filter((item): item is SmartLearnHistoryItem => Boolean(item && typeof item.id === 'string'))
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    return language ? items.filter((i) => i.language === language) : items;
  } catch {
    return [];
  }
}

export function saveLocalSmartLearnHistory(
  userId: string,
  items: SmartLearnHistoryItem[]
): void {
  const safeUid = sanitizeId(userId);
  try {
    localStorage.setItem(
      `${LOCAL_HISTORY_PREFIX}_${safeUid}`,
      JSON.stringify(items.slice(0, 120))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveCloudSmartLearnProfile(
  user: User,
  profile: SmartLearnProfileData
): Promise<void> {
  if (!isCloudSyncEligible(user)) return;
  const safeUid = sanitizeId(user.uid);
  const langId: SmartLearnLanguage = profile.language === 'bn' ? 'bn' : 'en';
  const path = `users/${safeUid}/smartLearn/${langId}`;
  const docRef = doc(db, 'users', safeUid, 'smartLearn', langId);

  const normalized = normalizeSmartLearnProfile(profile, safeUid, langId);
  const mutableFields = {
    currentStage: normalized.currentStage,
    autoDifficulty: normalized.autoDifficulty,
    totalPracticeSeconds: normalized.totalPracticeSeconds,
    totalRounds: normalized.totalRounds,
    bestWpm: normalized.bestWpm,
    avgWpm: normalized.avgWpm,
    avgCpm: normalized.avgCpm,
    avgAccuracy: normalized.avgAccuracy,
    unlockedUnits: normalized.unlockedUnits,
    keyStats: normalized.keyStats,
    dailyStats: normalized.dailyStats,
    targetWpm: normalized.targetWpm ?? getDefaultTargetWpm(langId),
    showKeyboardHint: normalized.showKeyboardHint ?? true,
    showHeatmap: normalized.showHeatmap ?? true,
    confusionMatrix: normalized.confusionMatrix ?? {},
    updatedAt: serverTimestamp(),
  };

  try {
    await ensureUserProfile(user);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        userId: safeUid,
        language: langId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudSmartLearnHistoryEntry(
  user: User,
  entry: Omit<SmartLearnHistoryItem, 'userId' | 'synced'>
): Promise<void> {
  if (!isCloudSyncEligible(user)) return;
  const safeUid = sanitizeId(user.uid);
  const entryId = sanitizeId(entry.id);
  const path = `users/${safeUid}/smartLearnHistory/${entryId}`;
  const docRef = doc(db, 'users', safeUid, 'smartLearnHistory', entryId);

  const focusKeys = entry.focusKeys
    .filter((k): k is string => typeof k === 'string' && k.length > 0)
    .map((k) => k.slice(0, 24))
    .slice(0, 10);
  const weakKeysFound = entry.weakKeysFound
    .filter((k): k is string => typeof k === 'string' && k.length > 0)
    .map((k) => k.slice(0, 24))
    .slice(0, 10);

  const payload = {
    userId: safeUid,
    language: entry.language === 'bn' ? 'bn' : 'en',
    stage: sanitizeStage(entry.stage),
    wpm: clamp(Math.round(entry.wpm), 0, 400),
    cpm: clamp(Math.round(entry.cpm), 0, 2500),
    accuracy: clamp(Number(entry.accuracy.toFixed(1)), 0, 100),
    durationSeconds: clamp(Math.round(entry.durationSeconds), 1, 3600),
    charsTyped: clamp(Math.round(entry.charsTyped), 1, 50000),
    focusKeys,
    weakKeysFound,
    dateKey: sanitizeDateKey(entry.dateKey),
    createdAt: serverTimestamp(),
  };

  try {
    await ensureUserProfile(user);
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeSmartLearnProfiles(
  userId: string,
  onData: (profiles: { en: SmartLearnProfileData; bn: SmartLearnProfileData }) => void
): () => void {
  const safeUid = sanitizeId(userId);
  const path = `users/${safeUid}/smartLearn`;
  const q = query(
    collection(db, 'users', safeUid, 'smartLearn'),
    where('userId', '==', safeUid),
    limit(5)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const localEn = loadLocalSmartLearnProfile(safeUid, 'en');
      const localBn = loadLocalSmartLearnProfile(safeUid, 'bn');
      let en = localEn;
      let bn = localBn;

      for (const d of snapshot.docs) {
        const data = d.data();
        const lang: SmartLearnLanguage = d.id === 'bn' || data.language === 'bn' ? 'bn' : 'en';
        const ts = data.updatedAt as Timestamp | null;
        const updatedAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        const cloudProf = normalizeSmartLearnProfile(
          { ...data, updatedAtMs },
          safeUid,
          lang
        );

        const localComparable = lang === 'bn' ? localBn : localEn;
        const chosen =
          cloudProf.totalRounds > localComparable.totalRounds ||
          (cloudProf.totalRounds === localComparable.totalRounds &&
            cloudProf.updatedAtMs >= localComparable.updatedAtMs)
            ? cloudProf
            : localComparable;

        if (lang === 'bn') bn = chosen;
        else en = chosen;
        saveLocalSmartLearnProfile(chosen);
      }

      onData({ en, bn });
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSmartLearnHistory(
  userId: string,
  onData: (items: SmartLearnHistoryItem[]) => void
): () => void {
  const safeUid = sanitizeId(userId);
  const path = `users/${safeUid}/smartLearnHistory`;
  const q = query(
    collection(db, 'users', safeUid, 'smartLearnHistory'),
    where('userId', '==', safeUid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const cloudItems: SmartLearnHistoryItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | null;
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        return {
          id: d.id,
          userId: String(data.userId ?? safeUid),
          language: data.language === 'bn' ? 'bn' : 'en',
          stage: sanitizeStage(data.stage),
          wpm: Number(data.wpm ?? 0),
          cpm: Number(data.cpm ?? 0),
          accuracy: Number(data.accuracy ?? 100),
          durationSeconds: Number(data.durationSeconds ?? 1),
          charsTyped: Number(data.charsTyped ?? 1),
          focusKeys: Array.isArray(data.focusKeys) ? data.focusKeys.map(String) : [],
          weakKeysFound: Array.isArray(data.weakKeysFound) ? data.weakKeysFound.map(String) : [],
          dateKey: String(data.dateKey ?? ''),
          createdAtMs,
          synced: true,
        };
      });

      const localItems = loadLocalSmartLearnHistory(safeUid);
      const mergedMap = new Map<string, SmartLearnHistoryItem>();
      for (const item of localItems) mergedMap.set(item.id, item);
      for (const item of cloudItems) mergedMap.set(item.id, item);

      const merged = Array.from(mergedMap.values())
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 120);
      saveLocalSmartLearnHistory(safeUid, merged);
      onData(merged);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
