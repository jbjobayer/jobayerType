import React, { useMemo, useState } from 'react';
import { Award, Crown, FileCheck2, Keyboard, Medal, Trophy, Users } from 'lucide-react';
import { LeaderboardEntry, SessionLanguage } from '../types/typing';
import { formatTrimmedNumber, toBanglaDigits } from '../utils/typingMetrics';

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  currentUserId?: string;
  onStartExam: () => void;
  onStartPractice: () => void;
}

type LangFilter = 'all' | SessionLanguage;

function getLanguageLabel(lang: SessionLanguage): string {
  if (lang === 'bn') return 'বাংলা';
  if (lang === 'ar') return 'আরবি';
  return 'English';
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  entries,
  loading,
  currentUserId,
  onStartExam,
  onStartPractice,
}) => {
  const [langFilter, setLangFilter] = useState<LangFilter>('all');

  const filteredEntries = useMemo(() => {
    const base =
      langFilter === 'all'
        ? entries
        : entries.filter((item) => item.bestLanguage === langFilter);
    return [...base].sort((a, b) => {
      if (b.bestWpm !== a.bestWpm) return b.bestWpm - a.bestWpm;
      return b.bestAccuracy - a.bestAccuracy;
    });
  }, [entries, langFilter]);

  const currentUserRankInfo = useMemo(() => {
    if (!currentUserId) return null;
    const idx = filteredEntries.findIndex((item) => item.uid === currentUserId);
    if (idx === -1) return null;
    return {
      rank: idx + 1,
      entry: filteredEntries[idx],
    };
  }, [filteredEntries, currentUserId]);

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Trophy className="w-4 h-4" />
            <span>সব ব্যবহারকারীর র‍্যাঙ্কিং · সর্বোচ্চ WPM অনুযায়ী</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            BestType লিডারবোর্ড
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            একাধিক ব্যবহারকারীর মধ্যে প্রতিজনের সর্বোচ্চ WPM স্কোর অনুযায়ী র‍্যাঙ্কিং সাজানো হয়েছে।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartExam}
            className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>পরিক্ষা দিন</span>
          </button>
          <button
            type="button"
            onClick={onStartPractice}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Keyboard className="w-4 h-4" />
            <span>টাইপিং টেস্ট</span>
          </button>
        </div>
      </div>

      {/* Current User Highlight Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {currentUserRankInfo ? (
          <>
            <div className="flex items-center gap-3.5">
              <span className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono-tabular font-bold text-base shrink-0">
                #{toBanglaDigits(currentUserRankInfo.rank)}
              </span>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  আপনার বর্তমান অবস্থান ({langFilter === 'all' ? 'সব ভাষা' : getLanguageLabel(langFilter)})
                </p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {currentUserRankInfo.entry.displayName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 sm:gap-7">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">সর্বোচ্চ গতি</p>
                <p className="text-xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
                  {currentUserRankInfo.entry.bestWpm}{' '}
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">WPM</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">সঠিকতা</p>
                <p className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                  {formatTrimmedNumber(currentUserRankInfo.entry.bestAccuracy, 1)}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">মোট সেশন</p>
                <p className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                  {toBanglaDigits(currentUserRankInfo.entry.totalSessions)}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  এখনো আপনার কোনো স্কোর লিডারবোর্ডে যুক্ত হয়নি
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  কমপক্ষে একটি টাইপিং পরীক্ষা বা অনুশীলন শেষ করলেই আপনার সর্বোচ্চ WPM র‍্যাঙ্কিংয়ে দেখাবে।
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar & Participant Count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'সব ভাষা' },
              { id: 'en', label: 'English' },
              { id: 'bn', label: 'বাংলা' },
              { id: 'ar', label: 'আরবি' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLangFilter(item.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                langFilter === item.id
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
          <Users className="w-4 h-4" />
          <span>মোট অংশগ্রহণকারী: {toBanglaDigits(filteredEntries.length)} জন</span>
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-[0_2px_14px_rgba(15,23,42,0.03)] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Trophy className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              এই ক্যাটাগরিতে এখনো কোনো রেকর্ড নেই
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              প্রথম হিসেবে পরীক্ষা দিন অথবা অনুশীলন শেষ করুন — আপনার সর্বোচ্চ WPM সাথে সাথে এখানে যুক্ত হবে।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 pl-5 pr-3 w-20">র‍্যাঙ্ক</th>
                  <th className="py-3.5 px-3">ব্যবহারকারী</th>
                  <th className="py-3.5 px-3">সেরা ভাষা</th>
                  <th className="py-3.5 px-3 text-right">সঠিকতা</th>
                  <th className="py-3.5 px-3 text-right">মোট টেস্ট</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">সর্বোচ্চ WPM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredEntries.map((entry, idx) => {
                  const rank = idx + 1;
                  const isSelf = currentUserId === entry.uid;

                  return (
                    <tr
                      key={entry.uid}
                      className={
                        isSelf
                          ? 'bg-blue-50/60 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors'
                      }
                    >
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-mono-tabular font-bold">
                          {rank === 1 ? (
                            <span className="inline-flex items-center gap-1 text-amber-500">
                              <Crown className="w-4 h-4 fill-amber-400/30" />
                              <span>#১</span>
                            </span>
                          ) : rank === 2 ? (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-300">
                              <Medal className="w-4 h-4" />
                              <span>#২</span>
                            </span>
                          ) : rank === 3 ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-500">
                              <Medal className="w-4 h-4" />
                              <span>#৩</span>
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              #{toBanglaDigits(rank)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center shrink-0">
                            {entry.displayName.trim().charAt(0).toUpperCase() || 'U'}
                          </span>
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-[260px]">
                              {entry.displayName}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                                (আপনি)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300">
                        {getLanguageLabel(entry.bestLanguage)}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatTrimmedNumber(entry.bestAccuracy, 1)}%
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {toBanglaDigits(entry.totalSessions)}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <span className="font-mono-tabular text-base font-bold text-blue-600 dark:text-blue-400">
                          {entry.bestWpm}
                        </span>{' '}
                        <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                          WPM
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
