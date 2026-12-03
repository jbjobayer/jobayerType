import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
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
  InputMode,
  LeaderboardEntry,
  SessionLanguage,
  TypingSessionRecord,
  UserProfile,
} from '../types/typing';

const LOCAL_SESSIONS_KEY = 'bornogoti_sessions_v1';
const LOCAL_PROFILE_KEY = 'bornogoti_profile_v1';

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeDisplayName(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return 'শিক্ষার্থী';
  return trimmed.slice(0, 100);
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

export function loadLocalSessions(): TypingSessionRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch {
    return [];
  }
}

export function saveLocalSessions(sessions: TypingSessionRecord[]): void {
  try {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 250)));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeInputMode(raw: unknown): InputMode {
  if (raw === 'phonetic') return 'phonetic';
  if (raw === 'bijoy') return 'bijoy';
  return 'system';
}

function normalizeSessionLanguage(raw: unknown): SessionLanguage {
  if (raw === 'bn') return 'bn';
  if (raw === 'ar') return 'ar';
  return 'en';
}

function normalizeLessonTargetWpm(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return 20;
  const num = Number(raw);
  if (!Number.isFinite(num)) return 20;
  const rounded = Math.round(num);
  if (rounded === 0) return 0;
  return clamp(rounded, 5, 150);
}

export function loadLocalProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) {
      return {
        uid: 'guest',
        displayName: 'অতিথি শিক্ষার্থী',
        dailyGoalMinutes: 10,
        preferredInputMode: 'system',
        lessonTargetWpm: 20,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      uid: 'guest',
      displayName: sanitizeDisplayName(parsed.displayName),
      dailyGoalMinutes: clamp(Number(parsed.dailyGoalMinutes) || 10, 1, 180),
      preferredInputMode: normalizeInputMode(parsed.preferredInputMode),
      lessonTargetWpm: normalizeLessonTargetWpm(parsed.lessonTargetWpm),
    };
  } catch {
    return {
      uid: 'guest',
      displayName: 'অতিথি শিক্ষার্থী',
      dailyGoalMinutes: 10,
      preferredInputMode: 'system',
      lessonTargetWpm: 20,
    };
  }
}

export function saveLocalProfile(profile: Partial<UserProfile>): void {
  const current = loadLocalProfile();
  const merged: UserProfile = {
    ...current,
    ...profile,
    dailyGoalMinutes: clamp(Number(profile.dailyGoalMinutes ?? current.dailyGoalMinutes), 1, 180),
    preferredInputMode: normalizeInputMode(
      profile.preferredInputMode ?? current.preferredInputMode
    ),
    lessonTargetWpm:
      profile.lessonTargetWpm !== undefined
        ? normalizeLessonTargetWpm(profile.lessonTargetWpm)
        : current.lessonTargetWpm,
  };
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage error
  }
}

export function isCloudSyncEligible(user: User | null): boolean {
  if (!user) return false;
  if (user.emailVerified) return true;
  return user.providerData.some((p) => p.providerId === 'phone');
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userId = sanitizeId(user.uid);
  const path = `users/${userId}`;
  const docRef = doc(db, 'users', userId);
  const localPref = loadLocalProfile();

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: userId,
        displayName: sanitizeDisplayName(data.displayName),
        dailyGoalMinutes: clamp(Number(data.dailyGoalMinutes) || 10, 1, 180),
        preferredInputMode: normalizeInputMode(data.preferredInputMode),
        lessonTargetWpm: normalizeLessonTargetWpm(data.lessonTargetWpm),
      };
    }

    const initialProfile = {
      uid: userId,
      displayName: sanitizeDisplayName(
        user.displayName || user.email?.split('@')[0] || user.phoneNumber
      ),
      dailyGoalMinutes: clamp(localPref.dailyGoalMinutes, 1, 180),
      preferredInputMode: localPref.preferredInputMode,
      lessonTargetWpm: normalizeLessonTargetWpm(localPref.lessonTargetWpm),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, initialProfile);
    return {
      uid: userId,
      displayName: initialProfile.displayName,
      dailyGoalMinutes: initialProfile.dailyGoalMinutes,
      preferredInputMode: initialProfile.preferredInputMode,
      lessonTargetWpm: initialProfile.lessonTargetWpm,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  userId: string,
  updates: {
    dailyGoalMinutes?: number;
    preferredInputMode?: InputMode;
    displayName?: string;
    lessonTargetWpm?: number;
  }
): Promise<void> {
  const safeUid = sanitizeId(userId);
  const path = `users/${safeUid}`;
  const docRef = doc(db, 'users', safeUid);

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.dailyGoalMinutes !== undefined) {
    payload.dailyGoalMinutes = clamp(Math.round(updates.dailyGoalMinutes), 1, 180);
  }
  if (updates.preferredInputMode !== undefined) {
    payload.preferredInputMode = normalizeInputMode(updates.preferredInputMode);
  }
  if (updates.displayName !== undefined) {
    payload.displayName = sanitizeDisplayName(updates.displayName);
  }
  if (updates.lessonTargetWpm !== undefined) {
    payload.lessonTargetWpm = normalizeLessonTargetWpm(updates.lessonTargetWpm);
  }

  try {
    await updateDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudTypingSession(
  userId: string,
  session: Omit<TypingSessionRecord, 'id' | 'userId' | 'createdAtMs' | 'synced'>,
  customSessionId?: string
): Promise<string> {
  const safeUid = sanitizeId(userId);
  const sessionId = sanitizeId(
    customSessionId ?? `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const path = `users/${safeUid}/sessions/${sessionId}`;
  const docRef = doc(db, 'users', safeUid, 'sessions', sessionId);

  const payload = {
    userId: safeUid,
    language: normalizeSessionLanguage(session.language),
    mode:
      session.mode === 'lesson' || session.mode === 'custom' ? session.mode : 'test',
    lessonId: (session.lessonId ?? '').slice(0, 80),
    durationSeconds: clamp(Math.round(session.durationSeconds), 1, 3600),
    wpm: clamp(Math.round(session.wpm), 0, 400),
    grossWpm: clamp(Math.round(session.grossWpm), 0, 400),
    cpm: clamp(Math.round(session.cpm), 0, 2500),
    accuracy: clamp(Number(session.accuracy.toFixed(1)), 0, 100),
    errorRate: clamp(Number(session.errorRate.toFixed(1)), 0, 100),
    totalChars: clamp(Math.round(session.totalChars), 0, 100000),
    correctChars: clamp(Math.round(session.correctChars), 0, 100000),
    errorCount: clamp(Math.round(session.errorCount), 0, 100000),
    wordsCompleted: clamp(Math.round(session.wordsCompleted), 0, 20000),
    dateKey: sanitizeDateKey(session.dateKey),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudTypingSession(userId: string, sessionId: string): Promise<void> {
  const safeUid = sanitizeId(userId);
  const safeSessId = sanitizeId(sessionId);
  const path = `users/${safeUid}/sessions/${safeSessId}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'sessions', safeSessId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserSessions(
  userId: string,
  onData: (sessions: TypingSessionRecord[]) => void
): () => void {
  const safeUid = sanitizeId(userId);
  const path = `users/${safeUid}/sessions`;
  const q = query(
    collection(db, 'users', safeUid, 'sessions'),
    where('userId', '==', safeUid),
    limit(250)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TypingSessionRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | null;
        const createdAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        return {
          id: d.id,
          userId: String(data.userId ?? safeUid),
          language: normalizeSessionLanguage(data.language),
          mode:
            data.mode === 'lesson' || data.mode === 'custom' ? data.mode : 'test',
          lessonId: String(data.lessonId ?? ''),
          durationSeconds: Number(data.durationSeconds ?? 60),
          wpm: Number(data.wpm ?? 0),
          grossWpm: Number(data.grossWpm ?? 0),
          cpm: Number(data.cpm ?? 0),
          accuracy: Number(data.accuracy ?? 100),
          errorRate: Number(data.errorRate ?? 0),
          totalChars: Number(data.totalChars ?? 0),
          correctChars: Number(data.correctChars ?? 0),
          errorCount: Number(data.errorCount ?? 0),
          wordsCompleted: Number(data.wordsCompleted ?? 0),
          dateKey: String(data.dateKey ?? ''),
          createdAtMs,
          synced: true,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function syncLocalSessionsToCloud(userId: string): Promise<void> {
  const local = loadLocalSessions();
  const unsynced = local.filter((s) => !s.synced);
  if (unsynced.length === 0) return;

  for (const item of unsynced) {
    await saveCloudTypingSession(
      userId,
      {
        language: item.language,
        mode: item.mode,
        lessonId: item.lessonId,
        durationSeconds: item.durationSeconds,
        wpm: item.wpm,
        grossWpm: item.grossWpm,
        cpm: item.cpm,
        accuracy: item.accuracy,
        errorRate: item.errorRate,
        totalChars: item.totalChars,
        correctChars: item.correctChars,
        errorCount: item.errorCount,
        wordsCompleted: item.wordsCompleted,
        dateKey: item.dateKey,
      },
      item.id
    );
  }

  const marked = local.map((s) => ({ ...s, synced: true }));
  saveLocalSessions(marked);
}

let leaderboardSyncQueue: Promise<void> = Promise.resolve();

export async function syncUserLeaderboardEntry(
  user: User,
  sessions: TypingSessionRecord[],
  profileDisplayName?: string
): Promise<void> {
  if (!isCloudSyncEligible(user) || sessions.length === 0) return;

  const task = leaderboardSyncQueue.then(async () => {
    const safeUid = sanitizeId(user.uid);
    const path = `leaderboard/${safeUid}`;
    const docRef = doc(db, 'leaderboard', safeUid);

    const bestRun = sessions.reduce<TypingSessionRecord>((best, current) => {
      const currWpm = Number(current.wpm ?? 0);
      const bestWpm = Number(best.wpm ?? 0);
      if (currWpm > bestWpm) return current;
      if (currWpm === bestWpm && Number(current.accuracy ?? 0) > Number(best.accuracy ?? 0)) {
        return current;
      }
      return best;
    }, sessions[0]);

    const bestWpm = clamp(Math.round(Number(bestRun.wpm ?? 0)), 0, 400);
    const bestAccuracy = clamp(Number((bestRun.accuracy ?? 100).toFixed(1)), 0, 100);
    const bestLanguage = normalizeSessionLanguage(bestRun.language);
    const totalSessions = clamp(Math.round(sessions.length), 0, 100000);
    const displayName = sanitizeDisplayName(
      profileDisplayName || user.displayName || user.email?.split('@')[0] || user.phoneNumber
    );

    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const prev = snap.data();
        const prevBestWpm = Number(prev.bestWpm ?? 0);
        const prevBestAcc = Number(prev.bestAccuracy ?? 0);
        const prevTotal = Number(prev.totalSessions ?? 0);
        const prevName = String(prev.displayName ?? '');
        const prevLang = normalizeSessionLanguage(prev.bestLanguage);

        const finalBestWpm = Math.max(prevBestWpm, bestWpm);
        const usePrevMetrics = prevBestWpm > bestWpm;
        const finalBestAcc = usePrevMetrics ? prevBestAcc : bestAccuracy;
        const finalBestLang = usePrevMetrics ? prevLang : bestLanguage;
        const finalTotal = Math.max(prevTotal, totalSessions);

        if (
          finalBestWpm === prevBestWpm &&
          finalBestAcc === prevBestAcc &&
          finalBestLang === prevLang &&
          finalTotal === prevTotal &&
          displayName === prevName
        ) {
          return;
        }

        await updateDoc(docRef, {
          displayName,
          bestWpm: clamp(Math.round(finalBestWpm), 0, 400),
          bestAccuracy: clamp(Number(finalBestAcc.toFixed(1)), 0, 100),
          bestLanguage: finalBestLang,
          totalSessions: clamp(Math.round(finalTotal), 0, 100000),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      await setDoc(docRef, {
        uid: safeUid,
        displayName,
        bestWpm,
        bestAccuracy,
        bestLanguage,
        totalSessions,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  });

  leaderboardSyncQueue = task.catch(() => {});
  return task;
}

export function subscribeGlobalLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'leaderboard';
  const q = query(
    collection(db, 'leaderboard'),
    where('bestWpm', '>=', 0),
    orderBy('bestWpm', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: LeaderboardEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts = data.updatedAt as Timestamp | null;
        const updatedAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        return {
          uid: String(data.uid ?? d.id),
          displayName: sanitizeDisplayName(data.displayName),
          bestWpm: Number(data.bestWpm ?? 0),
          bestAccuracy: Number(data.bestAccuracy ?? 100),
          bestLanguage: normalizeSessionLanguage(data.bestLanguage),
          totalSessions: Number(data.totalSessions ?? 0),
          updatedAtMs,
        };
      });
      entries.sort((a, b) => {
        if (b.bestWpm !== a.bestWpm) return b.bestWpm - a.bestWpm;
        return b.bestAccuracy - a.bestAccuracy;
      });
      onData(entries);
    },
    (error) => {
      if (onError) {
        onError(error);
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
