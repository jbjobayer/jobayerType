import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { KeyboardGuide } from './components/KeyboardGuide';
import { LessonsView } from './components/LessonsView';
import { ProgressDashboard } from './components/ProgressDashboard';
import { TypingArena } from './components/TypingArena';
import {
  deleteCloudTypingSession,
  ensureUserProfile,
  loadLocalProfile,
  loadLocalSessions,
  saveCloudTypingSession,
  saveLocalProfile,
  saveLocalSessions,
  subscribeUserSessions,
  syncLocalSessionsToCloud,
  updateUserPreferences,
} from './services/progressService';
import {
  InputMode,
  LessonItem,
  NavTab,
  PracticeMode,
  SessionLanguage,
  TypingEvaluation,
  TypingSessionRecord,
} from './types/typing';
import { getTodayDateKey } from './utils/typingMetrics';

const THEME_STORAGE_KEY = 'bornogoti_theme_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('practice');
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [sessions, setSessions] = useState<TypingSessionRecord[]>(() => loadLocalSessions());
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(
    () => loadLocalProfile().dailyGoalMinutes
  );
  const [preferredInputMode, setPreferredInputMode] = useState<InputMode>(
    () => loadLocalProfile().preferredInputMode
  );

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  // Auto-dismiss quiet notice
  useEffect(() => {
    if (!statusNotice) return;
    const id = window.setTimeout(() => setStatusNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [statusNotice]);

  // Listen to Firebase Auth state and wire Firestore profile + session subscription
  useEffect(() => {
    let unsubSessions: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (unsubSessions) {
        unsubSessions();
        unsubSessions = null;
      }

      if (currentUser) {
        setSessionsLoading(true);
        try {
          const profile = await ensureUserProfile(currentUser);
          setDailyGoalMinutes(profile.dailyGoalMinutes);
          setPreferredInputMode(profile.preferredInputMode);

          await syncLocalSessionsToCloud(currentUser.uid);

          unsubSessions = subscribeUserSessions(currentUser.uid, (cloudSessions) => {
            setSessions(cloudSessions);
            setSessionsLoading(false);
          });
        } catch (err) {
          console.error(err);
          setSessionsLoading(false);
          setStatusNotice('প্রগ্রেস লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
        }
      } else {
        setSessions(loadLocalSessions());
        const localProf = loadLocalProfile();
        setDailyGoalMinutes(localProf.dailyGoalMinutes);
        setPreferredInputMode(localProf.preferredInputMode);
        setSessionsLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubSessions) unsubSessions();
    };
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setStatusNotice('সফলভাবে লগ-ইন হয়েছে। আপনার প্রগ্রেস ক্লাউডে সিঙ্ক হচ্ছে।');
    } catch (err) {
      console.error('Sign in failed:', err);
      setStatusNotice('লগ-ইন সম্পন্ন হয়নি। পপ-আপ ব্লকার বন্ধ আছে কিনা দেখুন।');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setStatusNotice('লগ-আউট সম্পন্ন হয়েছে।');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleChangeInputMode = async (mode: InputMode) => {
    setPreferredInputMode(mode);
    saveLocalProfile({ preferredInputMode: mode });
    if (user) {
      try {
        await updateUserPreferences(user.uid, { preferredInputMode: mode });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateDailyGoal = async (minutes: number) => {
    setDailyGoalMinutes(minutes);
    saveLocalProfile({ dailyGoalMinutes: minutes });
    if (user) {
      try {
        await updateUserPreferences(user.uid, { dailyGoalMinutes: minutes });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSessionComplete = useCallback(
    async (payload: {
      language: SessionLanguage;
      mode: PracticeMode;
      lessonId: string;
      durationSeconds: number;
      evaluation: TypingEvaluation;
    }) => {
      const dateKey = getTodayDateKey();
      const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const record: TypingSessionRecord = {
        id: sessionId,
        userId: user?.uid ?? 'guest',
        language: payload.language,
        mode: payload.mode,
        lessonId: payload.lessonId,
        durationSeconds: payload.durationSeconds,
        wpm: payload.evaluation.netWpm,
        grossWpm: payload.evaluation.grossWpm,
        cpm: payload.evaluation.cpm,
        accuracy: payload.evaluation.accuracy,
        errorRate: payload.evaluation.errorRate,
        totalChars: payload.evaluation.totalTypedChars,
        correctChars: payload.evaluation.correctChars,
        errorCount: payload.evaluation.errorCount,
        wordsCompleted: payload.evaluation.wordsCompleted,
        dateKey,
        createdAtMs: Date.now(),
        synced: Boolean(user),
      };

      // Always keep local copy updated
      const nextLocal = [record, ...loadLocalSessions()];
      saveLocalSessions(nextLocal);

      if (user) {
        try {
          await saveCloudTypingSession(
            user.uid,
            {
              language: record.language,
              mode: record.mode,
              lessonId: record.lessonId,
              durationSeconds: record.durationSeconds,
              wpm: record.wpm,
              grossWpm: record.grossWpm,
              cpm: record.cpm,
              accuracy: record.accuracy,
              errorRate: record.errorRate,
              totalChars: record.totalChars,
              correctChars: record.correctChars,
              errorCount: record.errorCount,
              wordsCompleted: record.wordsCompleted,
              dateKey: record.dateKey,
            },
            sessionId
          );
        } catch (err) {
          console.error(err);
          setStatusNotice('সেশন ক্লাউডে সেভ করতে সমস্যা হয়েছে, তবে ব্রাউজারে সংরক্ষিত আছে।');
        }
      } else {
        setSessions(nextLocal);
      }
    },
    [user]
  );

  const handleDeleteSession = async (sessionId: string) => {
    const filteredLocal = loadLocalSessions().filter((s) => s.id !== sessionId);
    saveLocalSessions(filteredLocal);
    if (user) {
      try {
        await deleteCloudTypingSession(user.uid, sessionId);
      } catch (err) {
        console.error(err);
      }
    } else {
      setSessions(filteredLocal);
    }
  };

  const handleStartLesson = (lesson: LessonItem) => {
    setActiveLesson(lesson);
    setActiveTab('practice');
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Header
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          user={user}
          authLoading={authLoading}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />

        {statusNotice && (
          <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-3">
            <div className="px-4 py-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-900 dark:text-blue-200 flex items-center justify-between gap-2">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="text-blue-700 dark:text-blue-300 font-semibold"
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {activeTab === 'practice' && (
            <TypingArena
              activeLesson={activeLesson}
              onClearLesson={() => setActiveLesson(null)}
              preferredInputMode={preferredInputMode}
              onChangeInputMode={handleChangeInputMode}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              isSignedIn={Boolean(user)}
              onPromptSignIn={handleSignIn}
              onGoToProgress={() => setActiveTab('progress')}
              onSessionComplete={handleSessionComplete}
            />
          )}

          {activeTab === 'lessons' && (
            <LessonsView sessions={sessions} onStartLesson={handleStartLesson} />
          )}

          {activeTab === 'progress' && (
            <ProgressDashboard
              sessions={sessions}
              loading={sessionsLoading}
              dailyGoalMinutes={dailyGoalMinutes}
              onUpdateDailyGoal={handleUpdateDailyGoal}
              onDeleteSession={handleDeleteSession}
              onStartPractice={() => setActiveTab('practice')}
              isSignedIn={Boolean(user)}
              onPromptSignIn={handleSignIn}
            />
          )}

          {activeTab === 'keyboard' && <KeyboardGuide />}
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>বর্ণগতি · বাংলা ও ইংরেজি টাইপিং অনুশীলন স্টুডিও</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab('practice')}
                className="hover:text-slate-900 dark:hover:text-slate-200"
              >
                টাইপিং টেস্ট
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('lessons')}
                className="hover:text-slate-900 dark:hover:text-slate-200"
              >
                পাঠ অনুশীলন
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('progress')}
                className="hover:text-slate-900 dark:hover:text-slate-200"
              >
                আমার প্রগ্রেস
              </button>
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
