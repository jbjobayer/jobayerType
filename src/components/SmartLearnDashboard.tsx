import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Clock,
  Flame,
  Gauge,
  History,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { getStageMetas } from '../data/smartLearnCurriculum';
import {
  SmartLearnHistoryItem,
  SmartLearnProfileData,
} from '../types/typing';
import {
  computeDashboardTelemetry,
  DerivedUnitMetrics,
} from '../utils/smartLearnEngine';
import { formatClock, getTodayDateKey, toBanglaDigits } from '../utils/typingMetrics';

interface SmartLearnDashboardProps {
  profile: SmartLearnProfileData;
  history: SmartLearnHistoryItem[];
  onDrillFocusUnits: (units: string[]) => void;
  onStartPractice: () => void;
}

function formatPracticeDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) return `${toBanglaDigits(safe)} সেকেন্ড`;
  const mins = Math.floor(safe / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) {
    return `${toBanglaDigits(hrs)} ঘণ্টা ${toBanglaDigits(remMins)} মিনিট`;
  }
  return `${toBanglaDigits(mins)} মিনিট`;
}

export const SmartLearnDashboard: React.FC<SmartLearnDashboardProps> = ({
  profile,
  history,
  onDrillFocusUnits,
  onStartPractice,
}) => {
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [speedFilter, setSpeedFilter] = useState<'all' | 'fast' | 'slow' | 'weak'>('all');
  const isBangla = profile.language === 'bn';
  const stageMetas = useMemo(() => getStageMetas(profile.language), [profile.language]);

  const telemetry = useMemo(() => computeDashboardTelemetry(profile), [profile]);

  const langHistory = useMemo(
    () =>
      history
        .filter((h) => h.language === profile.language)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [history, profile.language]
  );

  const bestCpm = useMemo(() => {
    const maxHistCpm = langHistory.reduce((mx, h) => Math.max(mx, h.cpm ?? 0), 0);
    return Math.max(profile.avgCpm, maxHistCpm);
  }, [langHistory, profile.avgCpm]);

  const speedChartUnits = useMemo(() => {
    const unlockedPracticed = telemetry.allUnits.filter(
      (u) => u.status !== 'locked' && u.attempts > 0
    );
    if (speedFilter === 'fast') {
      return unlockedPracticed
        .filter((u) => u.unitWpm >= telemetry.targetWpm)
        .sort((a, b) => b.unitWpm - a.unitWpm);
    }
    if (speedFilter === 'slow') {
      return unlockedPracticed
        .filter((u) => u.isSlow)
        .sort((a, b) => a.unitWpm - b.unitWpm);
    }
    if (speedFilter === 'weak') {
      return unlockedPracticed
        .filter((u) => u.status === 'weak')
        .sort((a, b) => a.accuracy - b.accuracy || a.unitWpm - b.unitWpm);
    }
    return [...unlockedPracticed].sort((a, b) => b.unitWpm - a.unitWpm);
  }, [telemetry.allUnits, telemetry.targetWpm, speedFilter]);

  const speedScaleMax = useMemo(() => {
    const maxUnit = speedChartUnits.reduce((mx, u) => Math.max(mx, u.unitWpm), 0);
    return Math.max(telemetry.targetWpm + 15, maxUnit + 5, 45);
  }, [speedChartUnits, telemetry.targetWpm]);

  // Build 14-day timeline for Daily Progress chart
  const dailyTimeline = useMemo(() => {
    const days: Array<{
      dateKey: string;
      label: string;
      seconds: number;
      rounds: number;
      avgWpm: number;
      avgAcc: number;
    }> = [];

    const now = new Date();
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const dateKey = getTodayDateKey(d);
      const stat = profile.dailyStats[dateKey];
      const rounds = stat?.rounds ?? 0;
      const seconds = stat?.seconds ?? 0;
      days.push({
        dateKey,
        label: dateKey.slice(5), // MM-DD
        seconds,
        rounds,
        avgWpm: rounds > 0 ? Math.round((stat.wpmSum ?? 0) / rounds) : 0,
        avgAcc: rounds > 0 ? Number(((stat.accuracySum ?? 0) / rounds).toFixed(1)) : 0,
      });
    }
    return days;
  }, [profile.dailyStats]);

  const maxDailySeconds = useMemo(
    () => Math.max(60, ...dailyTimeline.map((d) => d.seconds)),
    [dailyTimeline]
  );

  const activeDaysCount = useMemo(
    () => Object.values(profile.dailyStats).filter((d) => d.rounds > 0).length,
    [profile.dailyStats]
  );

  const renderKeyTile = (item: DerivedUnitMetrics, tone: 'weak' | 'strong') => (
    <button
      key={item.unit}
      type="button"
      onClick={() => onDrillFocusUnits([item.unit])}
      title={`"${item.unit}" অনুশীলন করুন · সঠিকতা ${item.accuracy}% · ${item.unitWpm} WPM`}
      className={`group px-3 py-2 rounded-lg border text-left transition-all flex items-center gap-2.5 ${
        tone === 'weak'
          ? 'bg-red-50/70 dark:bg-red-950/35 border-red-200 dark:border-red-900/70 hover:border-red-400 dark:hover:border-red-600'
          : 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/70 hover:border-emerald-400 dark:hover:border-emerald-600'
      }`}
    >
      <span
        className={`w-8 h-8 rounded-md flex items-center justify-center text-base font-bold shrink-0 ${
          tone === 'weak'
            ? 'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300'
            : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
        }`}
      >
        {item.unit}
      </span>
      <div className="min-w-0">
        <div className="text-xs font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
          {item.accuracy}%{' '}
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
            · {item.unitWpm > 0 ? `${item.unitWpm} WPM` : 'নতুন'}
          </span>
        </div>
        <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
          সঠিক {toBanglaDigits(item.hits)} / ভুল {toBanglaDigits(item.misses)}
        </div>
      </div>
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Top 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              মোট অনুশীলন সময়
            </span>
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {formatPracticeDuration(profile.totalPracticeSeconds)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {toBanglaDigits(profile.totalRounds)} রাউন্ড সম্পন্ন · {toBanglaDigits(activeDaysCount)} দিন সক্রিয়
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              গতি (WPM / CPM)
            </span>
            <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
              {profile.avgWpm} WPM
            </span>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              / {profile.avgCpm} CPM
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            সর্বোচ্চ: {profile.bestWpm} WPM · {bestCpm} CPM
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              গড় নির্ভুলতা (Accuracy)
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
            {profile.avgAccuracy}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            আনলকড ইউনিট: {toBanglaDigits(profile.unlockedUnits.length)} টি
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              বর্তমান ধাপ ও দক্ষতা
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white truncate">
            {stageMetas.find((s) => s.stage === profile.currentStage)?.titleBn}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            সবল {toBanglaDigits(telemetry.strongUnits.length)} · দুর্বল{' '}
            {toBanglaDigits(telemetry.weakUnits.length)}
          </p>
        </div>
      </div>

      {/* Bangla-Only Separate Letter vs Conjunct (যুক্তবর্ণ) Error Analysis */}
      {isBangla && telemetry.banglaErrorBreakdown && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>বাংলা অক্ষর ও যুক্তবর্ণের আলাদা ভুল বিশ্লেষণ</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                মৌলিক বর্ণ, কার-ফলা এবং যুক্তবর্ণে আপনার সঠিকতা ও ভুলের আলাদা হিসাব
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Basic Letters */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  মৌলিক বর্ণ (অক্ষর)
                </span>
                <span className="text-sm font-bold font-mono-tabular text-blue-600 dark:text-blue-400">
                  {telemetry.banglaErrorBreakdown.letterAccuracy}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${telemetry.banglaErrorBreakdown.letterAccuracy}%` }}
                />
              </div>
              <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                সঠিক: {toBanglaDigits(telemetry.banglaErrorBreakdown.letterHits)} · ভুল:{' '}
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  {toBanglaDigits(telemetry.banglaErrorBreakdown.letterMisses)}
                </span>
              </p>
            </div>

            {/* Kars & Pholas */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  কার ও ফলা (া ি ্র ্য র্)
                </span>
                <span className="text-sm font-bold font-mono-tabular text-indigo-600 dark:text-indigo-400">
                  {telemetry.banglaErrorBreakdown.karsAccuracy}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full"
                  style={{ width: `${telemetry.banglaErrorBreakdown.karsAccuracy}%` }}
                />
              </div>
              <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                সঠিক: {toBanglaDigits(telemetry.banglaErrorBreakdown.karsHits)} · ভুল:{' '}
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  {toBanglaDigits(telemetry.banglaErrorBreakdown.karsMisses)}
                </span>
              </p>
            </div>

            {/* Conjuncts (Juktoborno) */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  যুক্তবর্ণ (ক্ষ, ত্র, জ্ঞ, ন্ত...)
                </span>
                <span className="text-sm font-bold font-mono-tabular text-amber-600 dark:text-amber-400">
                  {telemetry.banglaErrorBreakdown.juktoAccuracy}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{ width: `${telemetry.banglaErrorBreakdown.juktoAccuracy}%` }}
                />
              </div>
              <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                সঠিক: {toBanglaDigits(telemetry.banglaErrorBreakdown.juktoHits)} · ভুল:{' '}
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  {toBanglaDigits(telemetry.banglaErrorBreakdown.juktoMisses)}
                </span>
              </p>
            </div>
          </div>

          {(telemetry.banglaErrorBreakdown.topWeakLetters.length > 0 ||
            telemetry.banglaErrorBreakdown.topWeakJukto.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    বেশি ভুল হওয়া অক্ষর / কার
                  </span>
                  {telemetry.banglaErrorBreakdown.topWeakLetters.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onDrillFocusUnits(
                          telemetry.banglaErrorBreakdown!.topWeakLetters
                            .slice(0, 4)
                            .map((u) => u.unit)
                        )
                      }
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      এগুলো অনুশীলন করুন
                    </button>
                  )}
                </div>
                {telemetry.banglaErrorBreakdown.topWeakLetters.length === 0 ? (
                  <p className="text-xs text-slate-400">এখনো কোনো উল্লেখযোগ্য অক্ষর-ভুল নেই</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {telemetry.banglaErrorBreakdown.topWeakLetters.map((item) => (
                      <button
                        key={item.unit}
                        type="button"
                        onClick={() => onDrillFocusUnits([item.unit])}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 text-xs flex items-center gap-1.5 hover:border-red-400"
                      >
                        <span className="font-bold text-red-700 dark:text-red-300 text-sm">
                          {item.unit}
                        </span>
                        <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          {toBanglaDigits(item.misses)} ভুল
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    বেশি ভুল হওয়া যুক্তবর্ণ
                  </span>
                  {telemetry.banglaErrorBreakdown.topWeakJukto.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onDrillFocusUnits(
                          telemetry.banglaErrorBreakdown!.topWeakJukto
                            .slice(0, 4)
                            .map((u) => u.unit)
                        )
                      }
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      যুক্তবর্ণ অনুশীলন করুন
                    </button>
                  )}
                </div>
                {telemetry.banglaErrorBreakdown.topWeakJukto.length === 0 ? (
                  <p className="text-xs text-slate-400">এখনো কোনো যুক্তবর্ণ ভুল চিহ্নিত হয়নি</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {telemetry.banglaErrorBreakdown.topWeakJukto.map((item) => (
                      <button
                        key={item.unit}
                        type="button"
                        onClick={() => onDrillFocusUnits([item.unit])}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 text-xs flex items-center gap-1.5 hover:border-amber-400"
                      >
                        <span className="font-bold text-amber-800 dark:text-amber-300 text-sm">
                          {item.unit}
                        </span>
                        <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          {toBanglaDigits(item.misses)} ভুল
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Weak Keys vs Strong Keys */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-red-500" />
                <span>দুর্বল অক্ষর (Weak Keys)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ক্লিক করলেই সরাসরি ওই অক্ষরের ওপর অ্যাডাপ্টিভ অনুশীলন শুরু হবে
              </p>
            </div>
            {telemetry.weakUnits.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onDrillFocusUnits(telemetry.weakUnits.slice(0, 4).map((w) => w.unit))
                }
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>সব দুর্বল অক্ষর অনুশীলন</span>
              </button>
            )}
          </div>

          {telemetry.weakUnits.length === 0 ? (
            <div className="py-6 text-center rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                এখনো কোনো দুর্বল অক্ষর শনাক্ত হয়নি
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                অন্তত ১টি রাউন্ড সম্পন্ন করলে স্মার্ট ইঞ্জিন ভুলের অক্ষরগুলো চিহ্নিত করবে
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {telemetry.weakUnits.slice(0, 12).map((item) => renderKeyTile(item, 'weak'))}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>সবল ও আয়ত্তকৃত অক্ষর (Strong Keys)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ৯২%+ নির্ভুলতা ও উচ্চ আত্মবিশ্বাস অর্জন করা অক্ষরসমূহ
              </p>
            </div>
          </div>

          {telemetry.strongUnits.length === 0 ? (
            <div className="py-6 text-center rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                অক্ষরগুলো ধীরে ধীরে সবল হচ্ছে
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                নিয়মিত অনুশীলন করলে প্রতিটি অক্ষর এখানে সবল তালিকায় যুক্ত হবে
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {telemetry.strongUnits.slice(0, 14).map((item) => renderKeyTile(item, 'strong'))}
            </div>
          )}
        </section>
      </div>

      {/* Key Speed Graph & Key Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Per-Key Speed Graph (3/5 width on desktop) */}
        <section className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>প্রতি-অক্ষরের গতি গ্রাফ (Key Speed Analytics)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                লক্ষ্য গতি {telemetry.targetWpm} WPM-এর বিপরীতে প্রতিটি অক্ষরের প্রকৃত গতি · ক্লিক করে অনুশীলন করুন
              </p>
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'fast', label: `দ্রুত (${toBanglaDigits(telemetry.fastUnits.length)})` },
                  { id: 'slow', label: `ধীর (${toBanglaDigits(telemetry.slowUnits.length)})` },
                  { id: 'weak', label: `দুর্বল (${toBanglaDigits(telemetry.weakUnits.length)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSpeedFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    speedFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {speedChartUnits.length === 0 ? (
            <div className="py-8 text-center rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              এই ক্যাটাগরিতে এখনো কোনো অক্ষরের গতির তথ্য জমা হয়নি
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {speedChartUnits.slice(0, 18).map((item) => {
                const barPct = Math.max(
                  4,
                  Math.min(100, Math.round((item.unitWpm / speedScaleMax) * 100))
                );
                const targetMarkerPct = Math.min(
                  98,
                  Math.round((telemetry.targetWpm / speedScaleMax) * 100)
                );
                const barTone =
                  item.status === 'weak'
                    ? 'bg-red-500'
                    : item.isSlow
                      ? 'bg-amber-500'
                      : item.unitWpm >= telemetry.targetWpm
                        ? 'bg-emerald-500'
                        : 'bg-blue-500';

                return (
                  <button
                    key={item.unit}
                    type="button"
                    onClick={() => onDrillFocusUnits([item.unit])}
                    className="w-full text-left group flex items-center gap-3 py-1 px-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <span className="w-9 h-7 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm flex items-center justify-center shrink-0 text-slate-800 dark:text-slate-100 group-hover:border-blue-400">
                      {profile.language === 'en' ? item.unit.toUpperCase() : item.unit}
                    </span>
                    <div className="flex-1 relative h-5 bg-slate-100 dark:bg-slate-800/80 rounded-md overflow-hidden">
                      <div
                        className={`h-full rounded-md transition-all ${barTone}`}
                        style={{ width: `${barPct}%` }}
                      />
                      <span
                        title={`টার্গেট: ${telemetry.targetWpm} WPM`}
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-900/55 dark:bg-white/60"
                        style={{ left: `${targetMarkerPct}%` }}
                      />
                    </div>
                    <span className="w-28 text-right text-xs font-mono-tabular text-slate-700 dark:text-slate-300 shrink-0">
                      <strong className="text-slate-900 dark:text-white">{item.unitWpm}</strong> WPM · {item.accuracy}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Key Confusion Matrix (2/5 width on desktop) */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-amber-500" />
                <span>কী বিভ্রান্তি ম্যাট্রিক্স</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                যে অক্ষরের বদলে ভুল অক্ষর টাইপ হয়েছে
              </p>
            </div>
            {telemetry.topConfusionPairs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onDrillFocusUnits(
                    Array.from(
                      new Set(telemetry.topConfusionPairs.slice(0, 4).map((c) => c.expected))
                    )
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 shrink-0 transition-colors"
              >
                এগুলো চর্চা করুন
              </button>
            )}
          </div>

          {telemetry.topConfusionPairs.length === 0 ? (
            <div className="py-8 text-center rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                এখনো কোনো কী-বিভ্রান্তি রেকর্ড হয়নি
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                টাইপ করার সময় ভুল অক্ষর চাপলে এখানে Expected বনাম Actual তালিকা দেখাবে
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-semibold">প্রত্যাশিত</th>
                    <th className="py-2 pr-2 font-semibold">টাইপকৃত</th>
                    <th className="py-2 pr-2 font-semibold text-right">ভুল</th>
                    <th className="py-2 font-semibold text-right">অনুশীলন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {telemetry.topConfusionPairs.slice(0, 8).map((pair) => (
                    <tr
                      key={`${pair.expected}->${pair.actual}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2 pr-2 font-bold text-sm text-slate-900 dark:text-white">
                        {pair.expected}
                      </td>
                      <td className="py-2 pr-2 font-bold text-sm text-red-600 dark:text-red-400">
                        {pair.actual}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                        {toBanglaDigits(pair.count)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDrillFocusUnits([pair.expected])}
                          className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                        >
                          ড্রিল
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Daily Progress (14-Day Bar Chart) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>দৈনিক অনুশীলনের অগ্রগতি (গত ১৪ দিন)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              প্রতিদিনের অনুশীলন সময়, রাউন্ড সংখ্যা ও গড় গতি
            </p>
          </div>
          {hoveredDayIdx !== null && dailyTimeline[hoveredDayIdx] && (
            <div className="text-xs font-mono-tabular px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              {dailyTimeline[hoveredDayIdx].dateKey}:{' '}
              {formatPracticeDuration(dailyTimeline[hoveredDayIdx].seconds)} ·{' '}
              {toBanglaDigits(dailyTimeline[hoveredDayIdx].rounds)} রাউন্ড ·{' '}
              {dailyTimeline[hoveredDayIdx].avgWpm} WPM
            </div>
          )}
        </div>

        <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-4 border-b border-slate-200 dark:border-slate-800 pb-2">
          {dailyTimeline.map((day, idx) => {
            const pct =
              day.seconds > 0
                ? Math.max(10, Math.round((day.seconds / maxDailySeconds) * 100))
                : 4;
            const hasActivity = day.rounds > 0;
            return (
              <div
                key={day.dateKey}
                onMouseEnter={() => setHoveredDayIdx(idx)}
                onMouseLeave={() => setHoveredDayIdx(null)}
                className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
              >
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      hasActivity
                        ? 'bg-blue-600 dark:bg-blue-500 group-hover:bg-blue-700 dark:group-hover:bg-blue-400'
                        : 'bg-slate-100 dark:bg-slate-800/80'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-tabular text-slate-400 dark:text-slate-500">
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Learning History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>শেখার ইতিহাস (Learning History)</span>
          </h3>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            মোট {toBanglaDigits(langHistory.length)} টি রেকর্ড
          </span>
        </div>

        {langHistory.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <Activity className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              এই ভাষায় এখনো কোনো স্মার্ট লার্ন রাউন্ড সংরক্ষিত হয়নি
            </p>
            <button
              type="button"
              onClick={onStartPractice}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              প্রথম রাউন্ড শুরু করুন
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-semibold">ধাপ</th>
                  <th className="py-2.5 pr-4 font-semibold">গতি</th>
                  <th className="py-2.5 pr-4 font-semibold">সঠিকতা</th>
                  <th className="py-2.5 pr-4 font-semibold">টার্গেট অক্ষর</th>
                  <th className="py-2.5 pr-4 font-semibold">দুর্বল শনাক্ত</th>
                  <th className="py-2.5 pr-4 font-semibold">সময়</th>
                  <th className="py-2.5 font-semibold text-right">তারিখ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {langHistory.slice(0, 25).map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-4 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      ধাপ {toBanglaDigits(item.stage)}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular whitespace-nowrap">
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {item.wpm} WPM
                      </span>
                      <span className="text-xs text-slate-400 ml-1.5">
                        ({item.cpm} CPM)
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular font-semibold whitespace-nowrap">
                      <span
                        className={
                          item.accuracy >= 92
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.accuracy >= 82
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {item.accuracy}%
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                      {item.focusKeys.length > 0 ? item.focusKeys.join(' ') : '—'}
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      {item.weakKeysFound.length > 0 ? (
                        <span className="text-red-600 dark:text-red-400 font-medium">
                          {item.weakKeysFound.join(' ')}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">সব সঠিক</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatClock(item.durationSeconds)}
                    </td>
                    <td className="py-3 text-right font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.dateKey}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
