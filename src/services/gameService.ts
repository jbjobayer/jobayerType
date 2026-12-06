import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { GameDifficulty, GameLanguage, GameMode, GameScoreRecord } from '../types/game';
import { ensureUserProfile, isCloudSyncEligible } from './progressService';

const LOCAL_GAME_HISTORY_PREFIX = 'besttype_game_history_v1';

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function normalizeGameLanguage(raw: unknown): GameLanguage {
  return raw === 'bn' ? 'bn' : 'en';
}

function normalizeGameMode(raw: unknown): GameMode {
  if (raw === 'time-attack') return 'time-attack';
  if (raw === 'survival') return 'survival';
  return 'classic';
}

function normalizeGameDifficulty(raw: unknown): GameDifficulty {
  if (raw === 'easy') return 'easy';
  if (raw === 'hard') return 'hard';
  return 'normal';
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

export function loadLocalGameHistory(userId: string): GameScoreRecord[] {
  const safeUid = sanitizeId(userId || 'guest');
  try {
    const raw = localStorage.getItem(`${LOCAL_GAME_HISTORY_PREFIX}_${safeUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is GameScoreRecord => Boolean(item && typeof item.id === 'string'))
      .map((item) => ({
        ...item,
        language: normalizeGameLanguage(item.language),
      }))
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch {
    return [];
  }
}

export function saveLocalGameHistory(userId: string, records: GameScoreRecord[]): void {
  const safeUid = sanitizeId(userId || 'guest');
  try {
    localStorage.setItem(
      `${LOCAL_GAME_HISTORY_PREFIX}_${safeUid}`,
      JSON.stringify(records.slice(0, 100))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function computeBestGameScore(
  records: GameScoreRecord[],
  mode?: GameMode,
  language?: GameLanguage
): number {
  const filtered = records.filter((r) => {
    if (mode && r.mode !== mode) return false;
    if (language && normalizeGameLanguage(r.language) !== language) return false;
    return true;
  });
  if (filtered.length === 0) return 0;
  return Math.max(...filtered.map((r) => Number(r.score ?? 0)));
}

export async function saveCloudGameScore(
  user: User,
  record: Omit<GameScoreRecord, 'userId' | 'synced'>
): Promise<void> {
  if (!isCloudSyncEligible(user)) return;
  const safeUid = sanitizeId(user.uid);
  const gameId = sanitizeId(record.id);
  const path = `users/${safeUid}/gameHistory/${gameId}`;
  const docRef = doc(db, 'users', safeUid, 'gameHistory', gameId);

  const payload = {
    userId: safeUid,
    language: normalizeGameLanguage(record.language),
    mode: normalizeGameMode(record.mode),
    difficulty: normalizeGameDifficulty(record.difficulty),
    score: clamp(Math.round(record.score), 0, 10000000),
    wordsTyped: clamp(Math.round(record.wordsTyped), 0, 100000),
    enemiesDestroyed: clamp(Math.round(record.enemiesDestroyed), 0, 100000),
    accuracy: clamp(Number(record.accuracy.toFixed(1)), 0, 100),
    wpm: clamp(Math.round(record.wpm), 0, 400),
    durationSeconds: clamp(Math.round(record.durationSeconds), 1, 7200),
    highestLevel: clamp(Math.round(record.highestLevel), 1, 500),
    dateKey: sanitizeDateKey(record.dateKey),
    createdAt: serverTimestamp(),
  };

  try {
    await ensureUserProfile(user);
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserGameHistory(
  userId: string,
  onData: (records: GameScoreRecord[]) => void
): () => void {
  const safeUid = sanitizeId(userId);
  const path = `users/${safeUid}/gameHistory`;
  const q = query(
    collection(db, 'users', safeUid, 'gameHistory'),
    where('userId', '==', safeUid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const cloudItems: GameScoreRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | null;
        const createdAtMs =
          ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        return {
          id: d.id,
          userId: String(data.userId ?? safeUid),
          language: normalizeGameLanguage(data.language),
          mode: normalizeGameMode(data.mode),
          difficulty: normalizeGameDifficulty(data.difficulty),
          score: Number(data.score ?? 0),
          wordsTyped: Number(data.wordsTyped ?? 0),
          enemiesDestroyed: Number(data.enemiesDestroyed ?? 0),
          accuracy: Number(data.accuracy ?? 100),
          wpm: Number(data.wpm ?? 0),
          durationSeconds: Number(data.durationSeconds ?? 1),
          highestLevel: Number(data.highestLevel ?? 1),
          dateKey: String(data.dateKey ?? ''),
          createdAtMs,
          synced: true,
        };
      });

      const localItems = loadLocalGameHistory(safeUid);
      const mergedMap = new Map<string, GameScoreRecord>();
      for (const item of localItems) mergedMap.set(item.id, item);
      for (const item of cloudItems) mergedMap.set(item.id, item);

      const merged = Array.from(mergedMap.values())
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 100);
      saveLocalGameHistory(safeUid, merged);
      onData(merged);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
