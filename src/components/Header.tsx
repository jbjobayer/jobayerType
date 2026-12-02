import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  ChevronDown,
  History,
  Keyboard,
  LogIn,
  LogOut,
  Moon,
  Sun,
  Trophy,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NavTab, TypingSessionRecord } from '../types/typing';
import { toBanglaDigits } from '../utils/typingMetrics';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSelectLearnLanguage: (lang: 'bn' | 'en') => void;
  learnLanguage: 'bn' | 'en';
  darkMode: boolean;
  onToggleDarkMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  sessions: TypingSessionRecord[];
  user: User | null;
  authLoading: boolean;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onSelectLearnLanguage,
  learnLanguage,
  darkMode,
  onToggleDarkMode,
  soundEnabled,
  onToggleSound,
  sessions,
  user,
  authLoading,
  onOpenAuthModal,
  onSignOut,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
        setLeaderboardOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setLeaderboardOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const personalBestData = useMemo(() => {
    const topRuns = [...sessions].sort((a, b) => b.wpm - a.wpm).slice(0, 5);
    const bestEn = sessions
      .filter((s) => s.language === 'en')
      .reduce((max, s) => Math.max(max, s.wpm), 0);
    const bestBn = sessions
      .filter((s) => s.language === 'bn')
      .reduce((max, s) => Math.max(max, s.wpm), 0);
    const bestAr = sessions
      .filter((s) => s.language === 'ar')
      .reduce((max, s) => Math.max(max, s.wpm), 0);
    return { topRuns, bestEn, bestBn, bestAr };
  }, [sessions]);

  const displayName =
    user?.displayName || user?.email?.split('@')[0] || user?.phoneNumber || 'শিক্ষার্থী';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'U';

  const handleChooseLearn = (lang: 'bn' | 'en') => {
    if (!user) {
      setProfileOpen(false);
      onOpenAuthModal();
      return;
    }
    onSelectLearnLanguage(lang);
    onSelectTab('lessons');
    setProfileOpen(false);
  };

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setProfileOpen(false);
    setLeaderboardOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800">
      <div
        ref={containerRef}
        className="max-w-[1160px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4"
      >
        {/* Left: BestType Logo & Brand Name */}
        <button
          type="button"
          onClick={() => handleNavClick('practice')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg py-1"
        >
          <span className="w-9 h-9 rounded-xl bg-amber-300 dark:bg-amber-400 flex items-center justify-center shadow-xs shrink-0">
            <Keyboard className="w-5 h-5 text-slate-900" strokeWidth={2.1} />
          </span>
          <span className="text-xl font-bold tracking-tight whitespace-nowrap shrink-0">
            <span className="text-slate-900 dark:text-white">Best</span>
            <span className="text-blue-600 dark:text-blue-400">Type</span>
          </span>
        </button>

        {/* Right: Theme Toggle, Sound Toggle, Leaderboard, History, User Profile */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <PWAInstallButton />

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            aria-label={darkMode ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
            title={darkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {darkMode ? (
              <Sun className="w-[18px] h-[18px] text-amber-500" />
            ) : (
              <Moon className="w-[18px] h-[18px]" />
            )}
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'টাইপিং শব্দ বন্ধ করুন' : 'টাইপিং শব্দ চালু করুন'}
            title={soundEnabled ? 'শব্দ চালু আছে' : 'শব্দ বন্ধ আছে'}
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              soundEnabled
                ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-[18px] h-[18px]" />
            ) : (
              <VolumeX className="w-[18px] h-[18px]" />
            )}
          </button>

          {/* Leaderboard (Personal Best & Milestones Popover) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLeaderboardOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-expanded={leaderboardOpen}
              aria-haspopup="dialog"
              className={`h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                leaderboardOpen
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Trophy className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Leaderboard</span>
            </button>

            {leaderboardOpen && (
              <div
                role="dialog"
                aria-label="সেরা টাইপিং স্কোর"
                className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-4 z-50 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      ব্যক্তিগত সেরা গতি
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {toBanglaDigits(sessions.length)} সেশন
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 px-2.5 py-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">English</p>
                    <p className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                      {personalBestData.bestEn} WPM
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 px-2.5 py-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">বাংলা</p>
                    <p className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                      {personalBestData.bestBn} WPM
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 px-2.5 py-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">আরবি</p>
                    <p className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                      {personalBestData.bestAr} WPM
                    </p>
                  </div>
                </div>

                {personalBestData.topRuns.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                    এখনো কোনো রেকর্ড সংরক্ষিত নেই। একটি টেস্ট সম্পন্ন করলে আপনার সেরা গতি এখানে দেখাবে।
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      শীর্ষ ৫টি স্কোর
                    </p>
                    {personalBestData.topRuns.map((run, idx) => (
                      <div
                        key={run.id}
                        className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-slate-50/70 dark:bg-slate-800/40"
                      >
                        <span className="text-slate-700 dark:text-slate-200 font-medium">
                          #{toBanglaDigits(idx + 1)} ·{' '}
                          {run.language === 'bn'
                            ? 'বাংলা'
                            : run.language === 'ar'
                              ? 'আরবি'
                              : 'English'}
                        </span>
                        <span className="font-mono-tabular font-semibold text-blue-600 dark:text-blue-400">
                          {run.wpm} WPM ({run.accuracy.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleNavClick('progress')}
                  className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  অর্জন ও বিস্তারিত ইতিহাস দেখুন →
                </button>
              </div>
            )}
          </div>

          {/* History (Navigates to Progress & History Dashboard) */}
          <button
            type="button"
            onClick={() => handleNavClick('progress')}
            className={`h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeTab === 'progress'
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">History</span>
          </button>

          {/* User Profile & Courses Menu */}
          <div className="relative pl-1">
            {authLoading ? (
              <div className="h-9 w-12 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setLeaderboardOpen(false);
                  }}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label="প্রোফাইল ও মেনু"
                  className="h-9 pl-1 pr-2 rounded-full inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {user ? (
                    <span className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-xs">
                      {avatarInitial}
                    </span>
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                      <UserIcon className="w-4 h-4" />
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
                      profileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden z-50"
                  >
                    {user ? (
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {user.email || user.phoneNumber || 'ক্লাউড সিঙ্ক সক্রিয়'}
                        </p>
                      </div>
                    ) : (
                      <div className="p-3 border-b border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            onOpenAuthModal();
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>শিক্ষার্থী প্রবেশ / রেজিস্ট্রেশন</span>
                        </button>
                      </div>
                    )}

                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('practice')}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                          activeTab === 'practice'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        টাইপিং টেস্ট
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('progress')}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                          activeTab === 'progress'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        আমার প্রগ্রেস ও ইতিহাস
                      </button>

                      {user && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('keyboard')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                            activeTab === 'keyboard'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          কীবোর্ড গাইড
                        </button>
                      )}
                    </div>

                    <div className="p-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                      <p className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                        টাইপ শিখুন (৩০+৩০ লেসন)
                      </p>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleChooseLearn('bn')}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                          activeTab === 'lessons' && learnLanguage === 'bn'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>বাংলা টাইপিং কোর্স (৩০ লেসন)</span>
                        <BookOpen className="w-3.5 h-3.5 opacity-70" />
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleChooseLearn('en')}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                          activeTab === 'lessons' && learnLanguage === 'en'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>English Course (30 Lessons)</span>
                        <BookOpen className="w-3.5 h-3.5 opacity-70" />
                      </button>
                    </div>

                    {user && (
                      <div className="p-1.5 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileOpen(false);
                            onSignOut();
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-2 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>লগ-আউট</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
