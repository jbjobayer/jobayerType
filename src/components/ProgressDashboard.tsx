import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Calendar,
  CheckCircle2,
  Crown,
  Flame,
  Gauge,
  Languages,
  Lock,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { DurationOption, TypingSessionRecord } from '../types/typing';
import { getTodayDateKey, toBanglaDigits } from '../utils/typingMetrics';

interface ProgressDashboardProps {
  sessions: TypingSessionRecord[];
  loading: boolean;
  dailyGoalMinutes: number;
  onUpdateDailyGoal: (minutes: number) => void;
  onDeleteSession: (sessionId: string) => void;
  onStartPractice: () => void;
  isSignedIn: boolean;
  onPromptSignIn: () => void;
}

const GOAL_CHOICES = [5, 10, 15, 20, 30];

export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  sessions,
  loading,
  dailyGoalMinutes,
  onUpdateDailyGoal,
  onDeleteSession,
  onStartPractice,
  isSignedIn,
  onPromptSignIn,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | 'bn' | 'en'>('all');
  const [durFilter, setDurFilter] = useState<'all' | DurationOption>('all');
  const [chartMetric, setChartMetric] = useState<'wpm' | 'errorRate'>('wpm');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false;
      if (durFilter !== 'all' && s.durationSeconds !== durFilter) return false;
      return true;
    });
  }, [sessions, langFilter, durFilter]);

  const summary = useMemo(() => {
    const totalCount = filteredSessions.length;
    const bestWpm = totalCount > 0 ? Math.max(...filteredSessions.map((s) => s.wpm)) : 0;
    const avgWpm =
      totalCount > 0
        ? Math.round(filteredSessions.reduce((sum, s) => sum + s.wpm, 0) / totalCount)
        : 0;
    const avgErrorRate =
      totalCount > 0
        ? Number(
            (
              filteredSessions.reduce((sum, s) => sum + s.errorRate, 0) / totalCount
            ).toFixed(1)
          )
        : 0;

    // Today's practiced minutes across ALL sessions
    const todayKey = getTodayDateKey();
    const todaySeconds = sessions
      .filter((s) => s.dateKey === todayKey)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
    const todayMinutes = Number((todaySeconds / 60).toFixed(1));

    // Calculate consecutive day streak
    const uniqueDates = new Set(sessions.map((s) => s.dateKey).filter(Boolean));
    let streak = 0;
    const cursor = new Date();
    // If today has sessions, count from today; otherwise check if yesterday had sessions
    const todayHas = uniqueDates.has(getTodayDateKey(cursor));
    if (!todayHas) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (uniqueDates.has(getTodayDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    // Bangla vs English averages
    const bnSessions = sessions.filter((s) => s.language === 'bn');
    const enSessions = sessions.filter((s) => s.language === 'en');
    const bnAvgWpm = bnSessions.length
      ? Math.round(bnSessions.reduce((sum, s) => sum + s.wpm, 0) / bnSessions.length)
      : 0;
    const bnAvgErr = bnSessions.length
      ? Number(
          (bnSessions.reduce((sum, s) => sum + s.errorRate, 0) / bnSessions.length).toFixed(
            1
          )
        )
      : 0;
    const enAvgWpm = enSessions.length
      ? Math.round(enSessions.reduce((sum, s) => sum + s.wpm, 0) / enSessions.length)
      : 0;
    const enAvgErr = enSessions.length
      ? Number(
          (enSessions.reduce((sum, s) => sum + s.errorRate, 0) / enSessions.length).toFixed(
            1
          )
        )
      : 0;

    return {
      totalCount,
      bestWpm,
      avgWpm,
      avgErrorRate,
      todayMinutes,
      streak,
      bnCount: bnSessions.length,
      bnAvgWpm,
      bnAvgErr,
      enCount: enSessions.length,
      enAvgWpm,
      enAvgErr,
    };
  }, [filteredSessions, sessions]);

  // Last 14 sessions chronological for chart
  const chartData = useMemo(() => {
    return [...filteredSessions].slice(0, 14).reverse();
  }, [filteredSessions]);

  const goalProgressPct = Math.min(
    100,
    Math.round((summary.todayMinutes / Math.max(1, dailyGoalMinutes)) * 100)
  );

  // Achievements & WPM milestones computed across all recorded sessions
  const achievements = useMemo(() => {
    const allTimeBestWpm = sessions.length > 0 ? Math.max(...sessions.map((s) => s.wpm)) : 0;
    const bnBestWpm = sessions
      .filter((s) => s.language === 'bn')
      .reduce((max, s) => Math.max(max, s.wpm), 0);
    const enBestWpm = sessions
      .filter((s) => s.language === 'en')
      .reduce((max, s) => Math.max(max, s.wpm), 0);

    const bestAccurateWpmSession = sessions
      .filter((s) => s.wpm >= 20)
      .reduce((maxAcc, s) => Math.max(maxAcc, s.accuracy), 0);

    const findFirstAchievedAt = (predicate: (s: TypingSessionRecord) => boolean): number | null => {
      const matches = sessions.filter(predicate);
      if (matches.length === 0) return null;
      return Math.min(...matches.map((m) => m.createdAtMs));
    };

    const wpmMilestones = [
      {
        id: 'first-steps',
        title: 'First Steps',
        bnTitle: 'প্রথম পদক্ষেপ',
        thresholdWpm: 15,
        description: '১৫+ WPM গতিতে টাইপিং শুরু করুন',
        icon: Gauge,
        tone: 'blue' as const,
      },
      {
        id: 'steady-typist',
        title: 'Steady Typist',
        bnTitle: 'ছন্দময় টাইপিস্ট',
        thresholdWpm: 30,
        description: '৩০+ WPM গতি অর্জন করে ছন্দ তৈরি করুন',
        icon: TrendingUp,
        tone: 'emerald' as const,
      },
      {
        id: 'rapid-fingers',
        title: 'Rapid Fingers',
        bnTitle: 'দ্রুতগতির আঙুল',
        thresholdWpm: 40,
        description: '৪০+ WPM গতি স্পর্শ করে দক্ষ হয়ে উঠুন',
        icon: Flame,
        tone: 'amber' as const,
      },
      {
        id: 'speedster',
        title: 'Speedster',
        bnTitle: 'স্পিডস্টার',
        thresholdWpm: 50,
        description: '৫০+ WPM গতি অর্জন করে স্পিডস্টার হোন',
        icon: Zap,
        tone: 'blue' as const,
      },
      {
        id: 'turbo-master',
        title: 'Turbo Master',
        bnTitle: 'টার্বো মাস্টার',
        thresholdWpm: 65,
        description: '৬৫+ WPM পেশাদার টাইপিং গতি অর্জন করুন',
        icon: Trophy,
        tone: 'amber' as const,
      },
      {
        id: 'lightning-hands',
        title: 'Lightning Hands',
        bnTitle: 'বিদ্যুৎ গতি',
        thresholdWpm: 80,
        description: '৮০+ WPM মাস্টার পর্যায়ের গতি অর্জন করুন',
        icon: Crown,
        tone: 'emerald' as const,
      },
    ].map((m) => {
      const unlocked = allTimeBestWpm >= m.thresholdWpm;
      const pct = Math.min(100, Math.round((allTimeBestWpm / m.thresholdWpm) * 100));
      const achievedAtMs = unlocked
        ? findFirstAchievedAt((s) => s.wpm >= m.thresholdWpm)
        : null;

      return {
        ...m,
        unlocked,
        progressPct: pct,
        requirementLabel: `${m.thresholdWpm} WPM`,
        progressLabel: unlocked
          ? `সেরা ${allTimeBestWpm} WPM`
          : `${allTimeBestWpm} / ${m.thresholdWpm} WPM`,
        achievedAtMs,
      };
    });

    const accuracyUnlocked = bestAccurateWpmSession >= 98;
    const accuracyBadge = {
      id: 'eagle-eye',
      title: 'Eagle Eye',
      bnTitle: 'নিখুঁত দৃষ্টি',
      description: '২০+ WPM গতিতে ৯৮% বা তার বেশি সঠিকতা',
      icon: CheckCircle2,
      tone: 'emerald' as const,
      unlocked: accuracyUnlocked,
      progressPct: Math.min(100, Math.round((bestAccurateWpmSession / 98) * 100)),
      requirementLabel: '98% সঠিকতা',
      progressLabel: accuracyUnlocked
        ? `সেরা ${bestAccurateWpmSession.toFixed(1)}%`
        : `${bestAccurateWpmSession.toFixed(0)}% / 98%`,
      achievedAtMs: accuracyUnlocked
        ? findFirstAchievedAt((s) => s.wpm >= 20 && s.accuracy >= 98)
        : null,
    };

    const bilingualUnlocked = bnBestWpm >= 25 && enBestWpm >= 25;
    const bilingualProgress = Math.min(
      100,
      Math.round(((Math.min(25, bnBestWpm) + Math.min(25, enBestWpm)) / 50) * 100)
    );
    const bilingualBadge = {
      id: 'bilingual-pro',
      title: 'Bilingual Pro',
      bnTitle: 'দ্বিভাষিক দক্ষতা',
      description: 'বাংলা ও ইংরেজি উভয়েই ২৫+ WPM অর্জন করুন',
      icon: Languages,
      tone: 'blue' as const,
      unlocked: bilingualUnlocked,
      progressPct: bilingualProgress,
      requirementLabel: 'বাংলা + EN ২৫ WPM',
      progressLabel: `বাংলা ${bnBestWpm} · EN ${enBestWpm} WPM`,
      achievedAtMs: null as number | null,
    };

    const items = [...wpmMilestones, accuracyBadge, bilingualBadge];
    const unlockedCount = items.filter((i) => i.unlocked).length;
    return { items, unlockedCount, allTimeBestWpm };
  }, [sessions]);

  // SVG Chart geometry
  const svgW = 680;
  const svgH = 210;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const chartPoints = useMemo(() => {
    if (chartData.length === 0) return [];
    const values = chartData.map((d) => (chartMetric === 'wpm' ? d.wpm : d.errorRate));
    const maxVal =
      chartMetric === 'wpm'
        ? Math.max(40, Math.ceil(Math.max(...values) / 10) * 10)
        : Math.max(10, Math.ceil(Math.max(...values) / 5) * 5);

    return chartData.map((d, i) => {
      const val = chartMetric === 'wpm' ? d.wpm : d.errorRate;
      const x =
        chartData.length === 1
          ? padL + innerW / 2
          : padL + (i / (chartData.length - 1)) * innerW;
      const y = padT + innerH - (val / maxVal) * innerH;
      return { x, y, val, maxVal, record: d };
    });
  }, [chartData, chartMetric, innerW, innerH]);

  const linePath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    return chartPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }, [chartPoints]);

  const areaPath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    const first = chartPoints[0];
    const last = chartPoints[chartPoints.length - 1];
    return `${linePath} L ${last.x} ${padT + innerH} L ${first.x} ${padT + innerH} Z`;
  }, [linePath, chartPoints, innerH]);

  const formatSessionTime = (ms: number) => {
    try {
      return new Intl.DateTimeFormat('bn-BD', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleDateString();
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            প্রতিদিনের অনুশীলন ও প্রগ্রেস ড্যাশবোর্ড
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            সময়ের সাথে আপনার টাইপিং গতি (WPM) ও ভুলের হার কীভাবে পরিবর্তিত হচ্ছে তা পর্যবেক্ষণ করুন।
          </p>
        </div>

        {!isSignedIn && (
          <button
            type="button"
            onClick={onPromptSignIn}
            className="self-start sm:self-auto px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            গুগল দিয়ে ক্লাউড ব্যাকআপ চালু করুন
          </button>
        )}
      </div>

      {/* 4 Key Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>টানা অনুশীলন (Streak)</span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-2">
            {summary.streak} দিন
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            মোট সেশন: <span className="font-mono-tabular">{sessions.length}</span> টি
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>সর্বোচ্চ গতি (Best WPM)</span>
            <Award className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-blue-800 dark:text-blue-400 mt-2">
            {summary.bestWpm} WPM
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
            গড় গতি: {summary.avgWpm} WPM
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>গড় ভুলের হার</span>
            <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-2">
            {summary.avgErrorRate.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
            গড় সঠিকতা: {(100 - summary.avgErrorRate).toFixed(1)}%
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>আজকের অনুশীলন লক্ষ্য</span>
            <Target className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-2">
            {summary.todayMinutes} / {dailyGoalMinutes} মি.
          </p>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${goalProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Daily Goal Setting + Language Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              দৈনিক অনুশীলনের লক্ষ্য নির্ধারণ
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              প্রতিদিন কত মিনিট অনুশীলন করতে চান তা বেছে নিন।
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GOAL_CHOICES.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => onUpdateDailyGoal(min)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  dailyGoalMinutes === min
                    ? 'bg-blue-800 border-blue-800 text-white dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {toBanglaDigits(min)} মিনিট
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">বাংলা টাইপিং গড়</p>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {summary.bnAvgWpm} WPM
              </span>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                ভুল: {summary.bnAvgErr.toFixed(1)}% · {summary.bnCount} বার
              </span>
            </div>
          </div>

          <div className="space-y-1.5 sm:border-l sm:border-slate-200 dark:sm:border-slate-800 sm:pl-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">English Typing Average</p>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {summary.enAvgWpm} WPM
              </span>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                Error: {summary.enAvgErr.toFixed(1)}% · {summary.enCount} runs
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Achievements & WPM Milestones Section */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              অর্জন ও মাইলফলক (Achievements)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              নির্দিষ্ট টাইপিং গতি (WPM) ও নির্ভুলতার মাইলফলক স্পর্শ করলে স্বয়ংক্রিয়ভাবে ব্যাজ আনলক হবে।
            </p>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
            অর্জিত ব্যাজ:{' '}
            <strong className="text-blue-800 dark:text-blue-400">
              {toBanglaDigits(achievements.unlockedCount)} / {toBanglaDigits(achievements.items.length)}
            </strong>{' '}
            · সর্বোচ্চ গতি: <strong className="text-slate-900 dark:text-slate-100">{achievements.allTimeBestWpm} WPM</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {achievements.items.map((badge) => {
            const Icon = badge.icon;
            const toneStyles =
              badge.tone === 'amber'
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                : badge.tone === 'emerald'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-400 border-blue-200 dark:border-blue-800';

            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  badge.unlocked
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shadow-xs'
                    : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/80 opacity-85'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        badge.unlocked
                          ? toneStyles
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {badge.unlocked ? (
                        <Icon className="w-5 h-5" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </div>

                    <span
                      className={`text-[11px] font-semibold font-mono-tabular whitespace-nowrap ${
                        badge.unlocked
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {badge.unlocked ? 'অর্জিত' : badge.requirementLabel}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {badge.title}
                    </h3>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {badge.bnTitle} · {badge.requirementLabel}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {badge.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        badge.unlocked
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-blue-700/70 dark:bg-blue-500/70'
                      }`}
                      style={{ width: `${badge.progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    <span>{badge.progressLabel}</span>
                    <span>
                      {badge.achievedAtMs
                        ? formatSessionTime(badge.achievedAtMs).split(',')[0]
                        : `${badge.progressPct}%`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Bar & Trend Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              গতি ও ভুলের হারের প্রবণতা (সাম্প্রতিক ১৪ সেশন)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric switch */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMetric('wpm')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  chartMetric === 'wpm'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                গতি (WPM)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('errorRate')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  chartMetric === 'errorRate'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ভুলের হার (%)
              </button>
            </div>

            {/* Language filter */}
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'en', label: 'English' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLangFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    langFilter === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Duration filter */}
            <select
              aria-label="সময় ফিল্টার"
              value={durFilter}
              onChange={(e) =>
                setDurFilter(
                  e.target.value === 'all' ? 'all' : (Number(e.target.value) as DurationOption)
                )
              }
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <option value="all">সব সময়</option>
              <option value={60}>১ মিনিট</option>
              <option value={120}>২ মিনিট</option>
              <option value={300}>৫ মিনিট</option>
              <option value={600}>১০ মিনিট</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="h-52 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : chartPoints.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">
              এখনো কোনো টাইপিং সেশন সংরক্ষিত হয়নি। প্রথম ১ মিনিটের টেস্ট দিয়ে আপনার গ্রাফ শুরু করুন।
            </p>
            <button
              type="button"
              onClick={onStartPractice}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors"
            >
              প্রথম টেস্ট শুরু করুন
            </button>
          </div>
        ) : (
          <div className="relative overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full min-w-[480px] h-52 select-none"
              role="img"
              aria-label="টাইপিং প্রগ্রেস গ্রাফ"
            >
              <defs>
                <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={chartMetric === 'wpm' ? '#1D4ED8' : '#DC2626'}
                    stopOpacity="0.22"
                  />
                  <stop
                    offset="100%"
                    stopColor={chartMetric === 'wpm' ? '#1D4ED8' : '#DC2626'}
                    stopOpacity="0.01"
                  />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
                const y = padT + innerH * (1 - t);
                const maxVal = chartPoints[0]?.maxVal ?? 40;
                const labelVal = Math.round(maxVal * t);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono-tabular"
                    >
                      {labelVal}
                      {chartMetric === 'errorRate' ? '%' : ''}
                    </text>
                  </g>
                );
              })}

              {/* Area + Line */}
              <path d={areaPath} fill="url(#chartGrad)" />
              <path
                d={linePath}
                fill="none"
                stroke={chartMetric === 'wpm' ? '#1D4ED8' : '#DC2626'}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data Points */}
              {chartPoints.map((pt, idx) => {
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={pt.record.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6 : 4}
                      className={
                        chartMetric === 'wpm'
                          ? 'fill-blue-700 stroke-white dark:stroke-slate-900'
                          : 'fill-red-600 stroke-white dark:stroke-slate-900'
                      }
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono-tabular"
                    >
                      #{idx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredIdx !== null && chartPoints[hoveredIdx] && (
              <div className="mt-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {chartPoints[hoveredIdx].record.language === 'bn' ? 'বাংলা' : 'English'} ·{' '}
                  {formatSessionTime(chartPoints[hoveredIdx].record.createdAtMs)}
                </span>
                <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                  গতি: <strong>{chartPoints[hoveredIdx].record.wpm} WPM</strong> · ভুল:{' '}
                  <strong>{chartPoints[hoveredIdx].record.errorRate.toFixed(1)}%</strong> · সঠিকতা:{' '}
                  <strong>{chartPoints[hoveredIdx].record.accuracy.toFixed(1)}%</strong>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Detailed Session History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            অনুশীলনের ইতিহাস ({filteredSessions.length} টি রেকর্ড)
          </h2>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            নির্বাচিত ফিল্টারে কোনো সেশন পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">তারিখ ও সময়</th>
                  <th className="py-2.5 px-4 font-semibold">ভাষা ও ধরন</th>
                  <th className="py-2.5 px-4 font-semibold text-right">সময়কাল</th>
                  <th className="py-2.5 px-4 font-semibold text-right">গতি (WPM)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">ভুলের হার</th>
                  <th className="py-2.5 px-4 font-semibold text-right">সঠিকতা</th>
                  <th className="py-2.5 px-4 font-semibold text-right">মুছুন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSessions.slice(0, 50).map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatSessionTime(s.createdAtMs)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {s.language === 'bn' ? 'বাংলা' : 'English'} ·{' '}
                      {s.mode === 'lesson'
                        ? 'পাঠ অনুশীলন'
                        : s.mode === 'custom'
                          ? 'নিজের লেখা'
                          : 'গতি পরীক্ষা'}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono-tabular text-right text-slate-600 dark:text-slate-300">
                      {s.durationSeconds}s
                    </td>
                    <td className="py-2.5 px-4 text-sm font-bold font-mono-tabular text-right text-blue-800 dark:text-blue-400">
                      {s.wpm}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-semibold font-mono-tabular text-right ${
                        s.errorRate <= 2
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : s.errorRate <= 6
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {s.errorRate.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono-tabular text-right text-slate-700 dark:text-slate-300">
                      {s.accuracy.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteSession(s.id)}
                        aria-label="রেকর্ড মুছুন"
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
