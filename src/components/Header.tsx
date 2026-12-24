import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  ChevronDown,
  FileCheck2,
  FileText,
  Gamepad2,
  GraduationCap,
  History,
  Keyboard,
  LogIn,
  LogOut,
  Moon,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NavTab } from '../types/typing';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  isHomePage?: boolean;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSelectLearnLanguage: (lang: 'bn' | 'en') => void;
  learnLanguage: 'bn' | 'en';
  darkMode: boolean;
  onToggleDarkMode: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  user: User | null;
  authLoading: boolean;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isHomePage = false,
  activeTab,
  onSelectTab,
  onSelectLearnLanguage,
  learnLanguage,
  darkMode,
  onToggleDarkMode,
  soundEnabled,
  onToggleSound,
  user,
  authLoading,
  onOpenAuthModal,
  onSignOut,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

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
  };

  const primaryTabs: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'exam',
      label: 'পরিক্ষা দিন',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'word',
      label: 'MS Word',
      icon: <FileText className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'smart-learn',
      label: 'Smart Learn',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'game',
      label: 'Game',
      icon: <Gamepad2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'lessons',
      label: 'টাইপ শিখুন',
      icon: <GraduationCap className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'leaderboard',
      label: 'লিডারবোর্ড',
      icon: <Trophy className="w-4 h-4 shrink-0" />,
    },
  ];

  if (isHomePage) {
    return (
      <header className="sticky top-0 z-30 bg-[#0f1b33]/95 backdrop-blur-sm border-b border-white/[0.08] home-anek-font">
        <div ref={containerRef} className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-6">
            {/* Left: Single-line BestType wordmark */}
            <button
              type="button"
              onClick={() => handleNavClick('practice')}
              className="text-2xl font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded"
            >
              <span className="text-[#e8eefc]">Best</span>
              <span className="text-[#8fd3ff]">Type</span>
            </button>

            {/* Right: Clean Menu + "আরও" dropdown */}
            <nav aria-label="প্রধান মেনু" className="flex items-center gap-4 sm:gap-6 shrink-0">
              {authLoading ? (
                <div className="h-8 w-20 rounded bg-white/10 animate-pulse" />
              ) : !user ? (
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="text-sm sm:text-base font-medium text-[#e8eefc] hover:text-[#8fd3ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded px-1 py-0.5"
                >
                  লগইন
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick('exam')}
                    className="hidden md:inline-block text-[15px] font-medium text-[#e8eefc]/85 hover:text-[#8fd3ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded"
                  >
                    পরিক্ষা দিন
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('word')}
                    className="hidden md:inline-block text-[15px] font-medium text-[#e8eefc]/85 hover:text-[#8fd3ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded"
                  >
                    MS Word
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('lessons')}
                    className="hidden md:inline-block text-[15px] font-medium text-[#e8eefc]/85 hover:text-[#8fd3ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded"
                  >
                    টাইপ শিখুন
                  </button>

                  {/* "আরও" Dropdown containing all remaining menu items & account actions */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setProfileOpen((v) => !v)}
                      aria-expanded={profileOpen}
                      aria-haspopup="menu"
                      className="inline-flex items-center gap-1 text-[15px] font-medium text-[#8fd3ff] hover:text-[#b8e4ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8fd3ff] rounded py-1"
                    >
                      <span>আরও</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                          profileOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {profileOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2.5 w-64 rounded-xl bg-[#142342] border border-white/12 shadow-2xl overflow-hidden z-50 text-[#e8eefc]"
                      >
                        <div className="px-4 py-3 border-b border-white/10">
                          <p className="text-sm font-semibold text-[#e8eefc] truncate">
                            {displayName}
                          </p>
                          <p className="text-xs text-[#e8eefc]/55 truncate mt-0.5">
                            {user.email || user.phoneNumber || 'ক্লাউড সিঙ্ক সক্রিয়'}
                          </p>
                        </div>

                        <div className="p-1.5 space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('exam')}
                            className="md:hidden w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc] hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            পরিক্ষা দিন
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('word')}
                            className="md:hidden w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc] hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            MS Word (শীট দেখে টাইপ)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('lessons')}
                            className="md:hidden w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc] hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            টাইপ শিখুন
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('smart-learn')}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc]/90 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            Smart Learn
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('game')}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc]/90 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            Game (Space Shooter)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('leaderboard')}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc]/90 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            লিডারবোর্ড
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('progress')}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc]/90 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            আমার প্রগ্রেস ও ইতিহাস
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick('keyboard')}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-[#e8eefc]/90 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            কীবোর্ড গাইড
                          </button>
                        </div>

                        <div className="p-1.5 border-t border-white/10 space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleChooseLearn('bn')}
                            className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#e8eefc]/75 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            বাংলা টাইপিং কোর্স (৩০ লেসন)
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleChooseLearn('en')}
                            className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#e8eefc]/75 hover:bg-white/10 hover:text-[#8fd3ff] transition-colors"
                          >
                            English Course (30 Lessons)
                          </button>
                        </div>

                        <div className="p-1.5 border-t border-white/10 flex items-center justify-between gap-2 px-3 py-2">
                          <button
                            type="button"
                            onClick={onToggleSound}
                            className="text-xs font-medium text-[#e8eefc]/80 hover:text-[#8fd3ff] transition-colors"
                          >
                            শব্দ: {soundEnabled ? 'চালু' : 'বন্ধ'}
                          </button>
                          <span className="text-white/15" aria-hidden="true">|</span>
                          <button
                            type="button"
                            onClick={onToggleDarkMode}
                            className="text-xs font-medium text-[#e8eefc]/80 hover:text-[#8fd3ff] transition-colors"
                          >
                            অন্য ট্যাব: {darkMode ? 'ডার্ক' : 'লাইট'}
                          </button>
                        </div>

                        <div className="px-3 pb-1.5 empty:hidden">
                          <PWAInstallButton />
                        </div>

                        <div className="p-1.5 border-t border-white/10">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileOpen(false);
                              onSignOut();
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-rose-300 hover:bg-rose-500/15 transition-colors"
                          >
                            লগ-আউট
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </nav>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800">
      <div
        ref={containerRef}
        className={`mx-auto ${
          user && (activeTab === 'exam' || activeTab === 'word')
            ? 'max-w-none px-3 sm:px-6 lg:px-8'
            : 'max-w-[1160px] px-4 sm:px-6'
        }`}
      >
        <div className="h-16 flex items-center justify-between gap-3">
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

          {/* Center (Signed-in only): পরিক্ষা দিন | টাইপ শিখুন | লিডারবোর্ড */}
          {user && (
            <nav
              aria-label="প্রধান মেনু"
              className="hidden md:flex items-center gap-1 lg:gap-1.5"
            >
              {primaryTabs.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`h-9 px-2.5 lg:px-3.5 rounded-lg inline-flex items-center gap-1.5 text-[13px] lg:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Guest shows ONLY Dark Mode + Login; Signed-in shows utilities + Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user && <PWAInstallButton />}

            {/* Dark / Light Theme Toggle (Always visible) */}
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

            {authLoading ? (
              <div className="h-9 w-20 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ) : !user ? (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>লগইন</span>
              </button>
            ) : (
              <>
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

                {/* History (Navigates to Progress & History Dashboard) */}
                <button
                  type="button"
                  onClick={() => handleNavClick('progress')}
                  title="ইতিহাস ও প্রগ্রেস"
                  aria-label="ইতিহাস ও প্রগ্রেস"
                  className={`h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    activeTab === 'progress'
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <History className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline">ইতিহাস</span>
                </button>

                {/* User Profile & Courses Menu */}
                <div className="relative pl-1">
                  <button
                    type="button"
                    onClick={() => setProfileOpen((v) => !v)}
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    aria-label="প্রোফাইল ও মেনু"
                    className="h-9 pl-1 pr-2 rounded-full inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <span className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-xs">
                      {avatarInitial}
                    </span>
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
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {user.email || user.phoneNumber || 'ক্লাউড সিঙ্ক সক্রিয়'}
                        </p>
                      </div>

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
                          ফ্রি টাইপিং টেস্ট
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('exam')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                            activeTab === 'exam'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          পরিক্ষা দিন
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('word')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
                            activeTab === 'word'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>MS Word (শীট দেখে টাইপ)</span>
                          <FileText className="w-3.5 h-3.5 text-[#185abd] dark:text-blue-400" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('smart-learn')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
                            activeTab === 'smart-learn'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>Smart Learn</span>
                          <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('game')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
                            activeTab === 'game'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>Game (Space Shooter)</span>
                          <Gamepad2 className="w-3.5 h-3.5 text-sky-500" />
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('leaderboard')}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                            activeTab === 'leaderboard'
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          লিডারবোর্ড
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
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Mobile Signed-in Nav Bar: পরিক্ষা দিন | টাইপ শিখুন | লিডারবোর্ড */}
        {user && (
          <nav
            aria-label="মোবাইল প্রধান মেনু"
            className="md:hidden pb-2.5 pt-1 flex items-center justify-center gap-1.5 overflow-x-auto"
          >
            {primaryTabs.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100/80 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};
