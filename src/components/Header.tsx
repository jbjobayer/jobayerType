import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  LogIn,
  LogOut,
  Moon,
  MoreVertical,
  Sun,
} from 'lucide-react';
import { NavTab, SessionLanguage } from '../types/typing';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSelectLearnLanguage: (lang: SessionLanguage) => void;
  learnLanguage: SessionLanguage;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  user: User | null;
  authLoading: boolean;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
}

const AUTHENTICATED_NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'practice', label: 'টাইপিং টেস্ট' },
  { id: 'progress', label: 'আমার প্রগ্রেস' },
  { id: 'keyboard', label: 'কীবোর্ড গাইড' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onSelectLearnLanguage,
  learnLanguage,
  darkMode,
  onToggleDarkMode,
  user,
  authLoading,
  onOpenAuthModal,
  onSignOut,
}) => {
  const [dotsOpen, setDotsOpen] = useState(false);
  const [learnSubOpen, setLearnSubOpen] = useState(true);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDotsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleChooseLearn = (lang: SessionLanguage) => {
    onSelectLearnLanguage(lang);
    onSelectTab('lessons');
    setDotsOpen(false);
  };

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setDotsOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#eef2f6]/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/90 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('practice')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="24"
              height="24"
              rx="6"
              className="fill-blue-800 dark:fill-blue-600"
            />
            <path
              d="M8.5 19.5V8.5H14.2C16.2 8.5 17.5 9.6 17.5 11.4C17.5 12.6 16.8 13.5 15.6 13.9C17 14.3 17.9 15.4 17.9 16.9C17.9 18.6 16.5 19.5 14.3 19.5H8.5ZM10.8 13H13.8C14.7 13 15.3 12.5 15.3 11.7C15.3 10.9 14.7 10.4 13.8 10.4H10.8V13ZM10.8 17.6H14C15 17.6 15.6 17.1 15.6 16.2C15.6 15.3 15 14.8 14 14.8H10.8V17.6Z"
              fill="white"
            />
            <circle cx="20.5" cy="18.5" r="1.5" fill="#93C5FD" />
          </svg>
          <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            যোবায়েরগতি
          </span>
        </button>

        {/* Zone 2: Navigation Tabs (Neumorphic segmented bar) */}
        <nav
          aria-label="প্রধান মেনু"
          className="hidden md:flex items-center gap-1 p-1 rounded-xl neu-well text-sm font-medium"
        >
          {user ? (
            <>
              {AUTHENTICATED_NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'neu-tab-active font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleNavClick('lessons')}
                className={`px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  activeTab === 'lessons'
                    ? 'neu-tab-active font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                টাইপ শিখুন
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('practice')}
              className="px-4 py-1.5 rounded-lg neu-tab-active font-semibold whitespace-nowrap shrink-0"
            >
              টাইপিং টেস্ট
            </button>
          )}
        </nav>

        {/* Zone 3: Theme Toggle + Install + Primary Action + 3-Dot Menu */}
        <div className="flex items-center gap-2.5 shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            aria-label={darkMode ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
            title={darkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
            className="neu-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0"
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden sm:inline">লাইট</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-blue-800" />
                <span className="hidden sm:inline">ডার্ক</span>
              </>
            )}
          </button>

          <PWAInstallButton />
          {authLoading ? (
            <div className="h-9 w-28 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ) : user ? (
            <>
              <div className="flex items-center gap-2">
                <span className="hidden lg:inline-block text-sm font-medium text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                  {user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'শিক্ষার্থী'}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="লগ-আউট করুন"
                  className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>লগ-আউট</span>
                </button>
              </div>

              {/* 3-Dot Menu Button containing "টাইপ শিখুন -> বাংলা / ইংরেজি" */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDotsOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={dotsOpen}
                  aria-label="মেনু (টাইপ শিখুন ও নেভিগেশন)"
                  title="টাইপ শিখুন ও মেনু"
                  className={`p-2 rounded-xl transition-all ${
                    dotsOpen || activeTab === 'lessons'
                      ? 'neu-btn-primary'
                      : 'neu-btn'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {dotsOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden z-50"
                  >
                    <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setLearnSubOpen((v) => !v)}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-bold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <GraduationCap className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                          <span>টাইপ শিখুন (০ → অ্যাডভান্সড)</span>
                        </span>
                        <ChevronRight
                          className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                            learnSubOpen ? 'rotate-90' : ''
                          }`}
                        />
                      </button>

                      {learnSubOpen && (
                        <div className="mt-1 pl-3 pr-1 space-y-1">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleChooseLearn('bn')}
                            className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                              activeTab === 'lessons' && learnLanguage === 'bn'
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div>
                              <p className="font-semibold text-sm">বাংলা টাইপিং শিখুন</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                ৩০টি প্রফেশনাল লেসন · ০ থেকে অ্যাডভান্সড
                              </p>
                            </div>
                            <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleChooseLearn('en')}
                            className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                              activeTab === 'lessons' && learnLanguage === 'en'
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div>
                              <p className="font-semibold text-sm">ইংরেজি টাইপিং শিখুন</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                30 Professional Lessons · 0 to Advanced
                              </p>
                            </div>
                            <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="p-2 space-y-0.5">
                      {AUTHENTICATED_NAV_ITEMS.map((item) => {
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick(item.id)}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                              isActive
                                ? 'bg-slate-100 dark:bg-slate-800 text-blue-800 dark:text-blue-400 font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="neu-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-600"
            >
              <LogIn className="w-4 h-4" />
              <span>শিক্ষার্থী প্রবেশ</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
