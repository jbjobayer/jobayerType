import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User,
} from 'firebase/auth';
import { auth } from './firebase';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { KeyboardGuide } from './components/KeyboardGuide';
import { LeaderboardView } from './components/LeaderboardView';
import { LessonsView } from './components/LessonsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProgressDashboard } from './components/ProgressDashboard';
import { SmartLearnView } from './components/SmartLearnView';
import { SpaceTypingGame } from './components/SpaceTypingGame';
import { TypingArena } from './components/TypingArena';
import { WordModeView } from './components/WordModeView';
import {
  deleteCloudTypingSession,
  ensureUserProfile,
  isCloudSyncEligible,
  loadLocalProfile,
  loadLocalSessions,
  saveCloudTypingSession,
  saveLocalProfile,
  saveLocalSessions,
  subscribeGlobalLeaderboard,
  subscribeUserSessions,
  syncLocalSessionsToCloud,
  syncUserLeaderboardEntry,
  updateUserPreferences,
} from './services/progressService';
import {
  loadLocalGameHistory,
  subscribeUserGameHistory,
} from './services/gameService';
import {
  loadLocalSmartLearnHistory,
  loadLocalSmartLearnProfile,
  subscribeSmartLearnHistory,
  subscribeSmartLearnProfiles,
} from './services/smartLearnService';
import { GameScoreRecord } from './types/game';
import {
  InputMode,
  LeaderboardEntry,
  LessonItem,
  NavTab,
  PracticeMode,
  SessionLanguage,
  SmartLearnHistoryItem,
  SmartLearnProfileData,
  TypingEvaluation,
  TypingSessionRecord,
} from './types/typing';
import { createDefaultSmartLearnProfile } from './utils/smartLearnEngine';
import { getTodayDateKey } from './utils/typingMetrics';

const THEME_STORAGE_KEY = 'bornogoti_theme_v1';
const SOUND_STORAGE_KEY = 'bornogoti_sound_v1';

function isGameRouteLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname === '/game' ||
    window.location.hash === '#/game'
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    isGameRouteLocation() ? 'game' : 'practice'
  );
  const [learnLanguage, setLearnLanguage] = useState<'bn' | 'en'>('bn');
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const [sessions, setSessions] = useState<TypingSessionRecord[]>(() => loadLocalSessions());
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(
    () => loadLocalProfile().dailyGoalMinutes
  );
  const [preferredInputMode, setPreferredInputMode] = useState<InputMode>(
    () => loadLocalProfile().preferredInputMode
  );
  const [lessonTargetWpm, setLessonTargetWpm] = useState<number>(
    () => loadLocalProfile().lessonTargetWpm
  );
  const [smartLearnProfiles, setSmartLearnProfiles] = useState<{
    en: SmartLearnProfileData;
    bn: SmartLearnProfileData;
  }>(() => ({
    en: createDefaultSmartLearnProfile('guest', 'en'),
    bn: createDefaultSmartLearnProfile('guest', 'bn'),
  }));
  const [smartLearnHistory, setSmartLearnHistory] = useState<SmartLearnHistoryItem[]>([]);
  const [gameHistory, setGameHistory] = useState<GameScoreRecord[]>(() =>
    loadLocalGameHistory('guest')
  );

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isHomeTyping, setIsHomeTyping] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, soundEnabled ? 'true' : 'false');
    } catch {
      // Ignore
    }
  }, [soundEnabled]);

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

  useEffect(() => {
    if (!statusNotice) return;
    const id = window.setTimeout(() => setStatusNotice(null), 5000);
    return () => window.clearTimeout(id);
  }, [statusNotice]);

  const attachCloudSync = useCallback(
    async (currentUser: User, setUnsub: (unsub: () => void) => void) => {
      if (!isCloudSyncEligible(currentUser)) {
        setSessions(loadLocalSessions());
        setSessionsLoading(false);
        return;
      }

      setSessionsLoading(true);
      try {
        const profile = await ensureUserProfile(currentUser);
        setDailyGoalMinutes(profile.dailyGoalMinutes);
        setPreferredInputMode(profile.preferredInputMode);
        setLessonTargetWpm(profile.lessonTargetWpm);

        await syncLocalSessionsToCloud(currentUser.uid);

        const unsub = subscribeUserSessions(currentUser.uid, (cloudSessions) => {
          setSessions(cloudSessions);
          setSessionsLoading(false);
          if (cloudSessions.length > 0) {
            syncUserLeaderboardEntry(currentUser, cloudSessions, profile.displayName).catch(
              (err) => console.error(err)
            );
          }
        });
        setUnsub(unsub);
      } catch (err) {
        console.error(err);
        setSessionsLoading(false);
        setStatusNotice('প্রগ্রেস লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    },
    []
  );

  useEffect(() => {
    const syncFromLocation = () => {
      if (isGameRouteLocation()) {
        if (auth.currentUser) {
          setActiveTab('game');
        } else if (!authLoading) {
          setActiveTab('practice');
          setAuthModalOpen(true);
        }
      } else {
        setActiveTab((prev) => (prev === 'game' ? 'practice' : prev));
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, [authLoading]);

  useEffect(() => {
    let unsubSessions: (() => void) | null = null;
    let unsubLeaderboard: (() => void) | null = null;
    let unsubSmartProfiles: (() => void) | null = null;
    let unsubSmartHistory: (() => void) | null = null;
    let unsubGameHistory: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (unsubSessions) {
        unsubSessions();
        unsubSessions = null;
      }
      if (unsubLeaderboard) {
        unsubLeaderboard();
        unsubLeaderboard = null;
      }
      if (unsubSmartProfiles) {
        unsubSmartProfiles();
        unsubSmartProfiles = null;
      }
      if (unsubSmartHistory) {
        unsubSmartHistory();
        unsubSmartHistory = null;
      }
      if (unsubGameHistory) {
        unsubGameHistory();
        unsubGameHistory = null;
      }

      if (currentUser) {
        setSmartLearnProfiles({
          en: loadLocalSmartLearnProfile(currentUser.uid, 'en'),
          bn: loadLocalSmartLearnProfile(currentUser.uid, 'bn'),
        });
        setSmartLearnHistory(loadLocalSmartLearnHistory(currentUser.uid));
        setGameHistory(loadLocalGameHistory(currentUser.uid));

        unsubSmartProfiles = subscribeSmartLearnProfiles(currentUser.uid, (profs) => {
          setSmartLearnProfiles(profs);
        });
        unsubSmartHistory = subscribeSmartLearnHistory(currentUser.uid, (items) => {
          setSmartLearnHistory(items);
        });
        unsubGameHistory = subscribeUserGameHistory(currentUser.uid, (items) => {
          setGameHistory(items);
        });

        setLeaderboardLoading(true);
        unsubLeaderboard = subscribeGlobalLeaderboard(
          (entries) => {
            setLeaderboardEntries(entries);
            setLeaderboardLoading(false);
          },
          () => {
            setLeaderboardLoading(false);
          }
        );

        await attachCloudSync(currentUser, (fn) => {
          unsubSessions = fn;
        });
      } else {
        setActiveTab('practice');
        if (typeof window !== 'undefined' && isGameRouteLocation()) {
          window.history.replaceState(null, '', '/');
        }
        setActiveLesson(null);
        setLeaderboardEntries([]);
        setLeaderboardLoading(false);
        setSmartLearnProfiles({
          en: createDefaultSmartLearnProfile('guest', 'en'),
          bn: createDefaultSmartLearnProfile('guest', 'bn'),
        });
        setSmartLearnHistory([]);
        setGameHistory(loadLocalGameHistory('guest'));
        setSessions(loadLocalSessions());
        const localProf = loadLocalProfile();
        setDailyGoalMinutes(localProf.dailyGoalMinutes);
        setPreferredInputMode(localProf.preferredInputMode);
        setLessonTargetWpm(localProf.lessonTargetWpm);
        setSessionsLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubSessions) unsubSessions();
      if (unsubLeaderboard) unsubLeaderboard();
      if (unsubSmartProfiles) unsubSmartProfiles();
      if (unsubSmartHistory) unsubSmartHistory();
      if (unsubGameHistory) unsubGameHistory();
    };
  }, [attachCloudSync]);

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      setUser({ ...refreshed } as User);
      if (isCloudSyncEligible(refreshed)) {
        setStatusNotice('ইমেইল ভেরিফিকেশন সফল হয়েছে! আপনার প্রগ্রেস ক্লাউডে সিঙ্ক হচ্ছে।');
        await attachCloudSync(refreshed, () => {});
      } else {
        setStatusNotice('ইমেইল এখনো ভেরিফাই হয়নি। অনুগ্রহ করে ইনবক্স বা স্প্যাম ফোল্ডার দেখুন।');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setStatusNotice('ভেরিফিকেশন লিংক পুনরায় আপনার ইমেইলে পাঠানো হয়েছে।');
    } catch {
      setStatusNotice('কিছুক্ষণ পর আবার ভেরিফিকেশন ইমেইল পাঠানোর চেষ্টা করুন।');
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
    if (user && isCloudSyncEligible(user)) {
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
    if (user && isCloudSyncEligible(user)) {
      try {
        await updateUserPreferences(user.uid, { dailyGoalMinutes: minutes });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateLessonTargetWpm = async (wpm: number) => {
    const normalized = wpm === 0 ? 0 : Math.min(150, Math.max(5, Math.round(wpm)));
    setLessonTargetWpm(normalized);
    saveLocalProfile({ lessonTargetWpm: normalized });
    if (user && isCloudSyncEligible(user)) {
      try {
        await updateUserPreferences(user.uid, { lessonTargetWpm: normalized });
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
      if (!user) return;
      const dateKey = getTodayDateKey();
      const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const cloudReady = isCloudSyncEligible(user);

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
        synced: cloudReady,
      };

      const nextLocal = [record, ...loadLocalSessions()];
      saveLocalSessions(nextLocal);

      if (user && cloudReady) {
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
          await syncUserLeaderboardEntry(user, [record, ...sessions]);
        } catch (err) {
          console.error(err);
          setStatusNotice('সেশন ক্লাউডে সেভ করতে সমস্যা হয়েছে, তবে ব্রাউজারে সংরক্ষিত আছে।');
        }
      } else {
        setSessions(nextLocal);
      }
    },
    [user, sessions]
  );

  const handleDeleteSession = async (sessionId: string) => {
    const filteredLocal = loadLocalSessions().filter((s) => s.id !== sessionId);
    saveLocalSessions(filteredLocal);
    if (user && isCloudSyncEligible(user)) {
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

  const handleSelectTab = (tab: NavTab) => {
    if (tab !== 'practice' && !user) {
      setAuthModalOpen(true);
      return;
    }
    if (tab === 'exam' || tab === 'practice') {
      setActiveLesson(null);
    }
    setActiveTab(tab);
    if (tab !== 'practice') {
      setIsHomeTyping(false);
    }
    if (typeof window !== 'undefined') {
      if (tab === 'game') {
        if (window.location.hash !== '#/game') {
          window.location.hash = '#/game';
        }
      } else if (window.location.hash === '#/game' || window.location.pathname === '/game') {
        window.history.replaceState(null, '', '/');
      }
    }
  };

  const needsEmailVerification = Boolean(user && !isCloudSyncEligible(user));
  const isHomePage = !user || activeTab === 'practice';
  const hideHomeChrome = isHomePage && isHomeTyping;

  return (
    <ErrorBoundary>
      <div
        className={`min-h-screen flex flex-col ${
          isHomePage
            ? 'bg-[#0f1b33] text-[#e8eefc] home-anek-font selection:bg-[#8fd3ff]/30 selection:text-white'
            : 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
        }`}
      >
        {!hideHomeChrome && (
          <Header
            isHomePage={isHomePage}
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            learnLanguage={learnLanguage}
            onSelectLearnLanguage={(lang) => setLearnLanguage(lang)}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            user={user}
            authLoading={authLoading}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onSignOut={handleSignOut}
          />
        )}

        {needsEmailVerification && (
          <div className={`${isHomePage ? 'max-w-[1180px]' : 'max-w-[1160px]'} mx-auto w-full px-4 sm:px-6 pt-3`}>
            <div
              className={`px-4 py-2.5 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 ${
                isHomePage
                  ? 'bg-amber-400/10 border border-amber-300/25 text-amber-100'
                  : 'bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <span>
                ক্লাউড সিঙ্ক চালু করতে আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করুন।
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="font-semibold underline"
                >
                  পুনরায় লিংক পাঠান
                </button>
                <button
                  type="button"
                  onClick={handleRefreshVerification}
                  className={`px-2.5 py-1 rounded font-semibold ${
                    isHomePage
                      ? 'bg-amber-300/20 hover:bg-amber-300/30 text-amber-100'
                      : 'bg-amber-200/70 dark:bg-amber-900'
                  }`}
                >
                  যাচাই সম্পন্ন? রিফ্রেশ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {statusNotice && (
          <div className={`${isHomePage ? 'max-w-[1180px]' : 'max-w-[1160px]'} mx-auto w-full px-4 sm:px-6 pt-3`}>
            <div
              className={`px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 ${
                isHomePage
                  ? 'bg-[#8fd3ff]/12 border border-[#8fd3ff]/30 text-[#e8eefc]'
                  : 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200'
              }`}
            >
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className={isHomePage ? 'text-[#8fd3ff] font-semibold' : 'text-blue-700 dark:text-blue-300 font-semibold'}
              >
                ঠিক আছে
              </button>
            </div>
          </div>
        )}

        <main
          className={`flex-1 w-full mx-auto ${
            user && activeTab === 'word'
              ? 'max-w-none p-0'
              : user && activeTab === 'exam'
                ? 'max-w-none px-3 sm:px-6 lg:px-8 py-4 sm:py-5'
                : isHomePage
                  ? 'max-w-[1180px] px-4 sm:px-6 lg:px-8 py-7 sm:py-10'
                  : 'max-w-[1160px] px-4 sm:px-6 py-5 sm:py-7'
          }`}
        >
          {(!user || activeTab === 'practice' || activeTab === 'exam') && (
            <TypingArena
              activeLesson={user && activeTab === 'practice' ? activeLesson : null}
              onSelectLesson={handleStartLesson}
              onClearLesson={() => setActiveLesson(null)}
              lessonTargetWpm={lessonTargetWpm}
              onUpdateLessonTargetWpm={handleUpdateLessonTargetWpm}
              preferredInputMode={preferredInputMode}
              onChangeInputMode={handleChangeInputMode}
              soundEnabled={user ? soundEnabled : false}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              isSignedIn={Boolean(user)}
              userId={user?.uid}
              isExamView={Boolean(user && activeTab === 'exam')}
              learnerDisplayName={
                user?.displayName || user?.email?.split('@')[0] || user?.phoneNumber || 'শিক্ষার্থী'
              }
              onPromptSignIn={() => setAuthModalOpen(true)}
              onGoToProgress={() => setActiveTab('progress')}
              sessions={user ? sessions : []}
              dailyGoalMinutes={dailyGoalMinutes}
              onSessionComplete={handleSessionComplete}
              onTypingActiveChange={setIsHomeTyping}
            />
          )}

          {user && activeTab === 'word' && (
            <WordModeView
              userId={user.uid}
              learnerDisplayName={
                user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'শিক্ষার্থী'
              }
              soundEnabled={soundEnabled}
            />
          )}

          {user && activeTab === 'lessons' && (
            <LessonsView
              sessions={sessions}
              selectedLanguage={learnLanguage}
              onChangeLanguage={setLearnLanguage}
              onStartLesson={handleStartLesson}
              lessonTargetWpm={lessonTargetWpm}
              onUpdateLessonTargetWpm={handleUpdateLessonTargetWpm}
            />
          )}

          {user && activeTab === 'leaderboard' && (
            <LeaderboardView
              entries={leaderboardEntries}
              loading={leaderboardLoading}
              currentUserId={user.uid}
              onStartExam={() => handleSelectTab('exam')}
              onStartPractice={() => handleSelectTab('practice')}
            />
          )}

          {user && activeTab === 'progress' && (
            <ProgressDashboard
              sessions={sessions}
              loading={sessionsLoading}
              dailyGoalMinutes={dailyGoalMinutes}
              onUpdateDailyGoal={handleUpdateDailyGoal}
              onDeleteSession={handleDeleteSession}
              onStartPractice={() => handleSelectTab('practice')}
              isSignedIn={Boolean(user)}
              onPromptSignIn={() => setAuthModalOpen(true)}
            />
          )}

          {user && activeTab === 'smart-learn' && (
            <SmartLearnView
              user={user}
              profiles={smartLearnProfiles}
              history={smartLearnHistory}
              onUpdateProfile={(updated) =>
                setSmartLearnProfiles((prev) => ({
                  ...prev,
                  [updated.language]: updated,
                }))
              }
              onAddHistoryItem={(item) =>
                setSmartLearnHistory((prev) => [item, ...prev].slice(0, 120))
              }
              soundEnabled={soundEnabled}
            />
          )}

          {user && activeTab === 'game' && (
            <SpaceTypingGame
              user={user}
              gameHistory={gameHistory}
              onRecordCompletedRun={(record) =>
                setGameHistory((prev) => [record, ...prev].slice(0, 100))
              }
              initialSoundEnabled={soundEnabled}
              onExitToBestType={() => handleSelectTab('practice')}
              onPromptSignIn={() => setAuthModalOpen(true)}
            />
          )}

          {user && activeTab === 'keyboard' && <KeyboardGuide />}
        </main>

        {!hideHomeChrome && (
        <footer
          className={
            isHomePage
              ? 'bg-[#0f1b33]'
              : 'border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40'
          }
        >
          <div
            className={`${isHomePage ? 'max-w-[1180px]' : 'max-w-[1160px]'} mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
              isHomePage ? 'text-[#e8eefc]/55' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span>BestType · ইংরেজি, বাংলা ও আরবি টাইপিং অনুশীলন স্টুডিও</span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('practice')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    ফ্রি টাইপিং
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('exam')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    পরিক্ষা দিন
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('word')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    MS Word
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('smart-learn')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    Smart Learn
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('game')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    Game
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lessons')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    টাইপ শিখুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('leaderboard')}
                    className={isHomePage ? 'hover:text-[#8fd3ff] transition-colors' : 'hover:text-slate-900 dark:hover:text-slate-200'}
                  >
                    লিডারবোর্ড
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className={
                    isHomePage
                      ? 'font-semibold text-[#8fd3ff] hover:underline'
                      : 'font-semibold text-blue-600 dark:text-blue-400 hover:underline'
                  }
                >
                  সব সুবিধা পেতে লগইন করুন
                </button>
              )}
            </div>
          </div>
        </footer>
        )}

        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(msg) => setStatusNotice(msg)}
        />
        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
