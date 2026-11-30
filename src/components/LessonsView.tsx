import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, GraduationCap, Target } from 'lucide-react';
import { BANGLA_LESSONS_30, ENGLISH_LESSONS_30 } from '../data/lessons';
import { LessonItem, SessionLanguage, TypingSessionRecord } from '../types/typing';
import { toBanglaDigits } from '../utils/typingMetrics';

interface LessonsViewProps {
  sessions: TypingSessionRecord[];
  selectedLanguage: SessionLanguage;
  onChangeLanguage: (lang: SessionLanguage) => void;
  onStartLesson: (lesson: LessonItem) => void;
}

const BN_TIERS = [
  { tier: 0, label: 'সব স্তর (৩০)' },
  { tier: 1, label: '১. ভিত্তি (০১-০৬)' },
  { tier: 2, label: '২. শব্দ গঠন (০৭-১২)' },
  { tier: 3, label: '৩. যুক্তাক্ষর (১৩-১৮)' },
  { tier: 4, label: '৪. পেশাদার (১৯-২৪)' },
  { tier: 5, label: '৫. অ্যাডভান্সড (২৫-৩০)' },
];

const EN_TIERS = [
  { tier: 0, label: 'All Tiers (30)' },
  { tier: 1, label: '1. Foundation (01-06)' },
  { tier: 2, label: '2. Rhythm (07-12)' },
  { tier: 3, label: '3. Symbols (13-18)' },
  { tier: 4, label: '4. Fluency (19-24)' },
  { tier: 5, label: '5. Mastery (25-30)' },
];

export const LessonsView: React.FC<LessonsViewProps> = ({
  sessions,
  selectedLanguage,
  onChangeLanguage,
  onStartLesson,
}) => {
  const [tierFilter, setTierFilter] = useState<number>(0);

  const courseLessons = useMemo(
    () => (selectedLanguage === 'bn' ? BANGLA_LESSONS_30 : ENGLISH_LESSONS_30),
    [selectedLanguage]
  );

  const lessonStats = useMemo(() => {
    const map = new Map<
      string,
      { attempts: number; bestWpm: number; bestAccuracy: number }
    >();
    for (const s of sessions) {
      if (s.mode !== 'lesson' || !s.lessonId) continue;
      const prev = map.get(s.lessonId);
      if (!prev) {
        map.set(s.lessonId, {
          attempts: 1,
          bestWpm: s.wpm,
          bestAccuracy: s.accuracy,
        });
      } else {
        map.set(s.lessonId, {
          attempts: prev.attempts + 1,
          bestWpm: Math.max(prev.bestWpm, s.wpm),
          bestAccuracy: Math.max(prev.bestAccuracy, s.accuracy),
        });
      }
    }
    return map;
  }, [sessions]);

  const completedInCourse = useMemo(() => {
    return courseLessons.filter((l) => lessonStats.has(l.id)).length;
  }, [courseLessons, lessonStats]);

  const nextRecommended = useMemo(() => {
    return courseLessons.find((l) => !lessonStats.has(l.id)) ?? courseLessons[0];
  }, [courseLessons, lessonStats]);

  const visibleLessons = useMemo(() => {
    if (tierFilter === 0) return courseLessons;
    return courseLessons.filter((l) => l.tier === tierFilter);
  }, [courseLessons, tierFilter]);

  const completionPct = Math.round((completedInCourse / 30) * 100);
  const tiers = selectedLanguage === 'bn' ? BN_TIERS : EN_TIERS;

  return (
    <section className="space-y-6">
      {/* Header & Language Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-400">
            <GraduationCap className="w-4 h-4" />
            <span>
              {selectedLanguage === 'bn'
                ? 'প্রফেশনাল বাংলা টাইপিং কোর্স · ৩০টি লেসন'
                : 'Professional English Typing Course · 30 Lessons'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            {selectedLanguage === 'bn'
              ? 'শূন্য থেকে অ্যাডভান্সড বাংলা টাইপিং শিখুন'
              : 'Learn English Typing from Zero to Advanced'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            প্রতিটি ধাপে আঙুলের অবস্থান, নির্ভুলতা ও গতি বাড়িয়ে ৩০টি লেসনে সম্পূর্ণ দক্ষতা অর্জন করুন।
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              onChangeLanguage('bn');
              setTierFilter(0);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selectedLanguage === 'bn'
                ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            বাংলা (৩০ লেসন)
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeLanguage('en');
              setTierFilter(0);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selectedLanguage === 'en'
                ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            English (30 Lessons)
          </button>
        </div>
      </div>

      {/* Course Progress Banner + Quick Start Recommended Lesson */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex-1 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              কোর্স অগ্রগতি: {toBanglaDigits(completedInCourse)} / ৩০ টি লেসন সম্পন্ন
            </span>
            <span className="font-mono-tabular font-bold text-blue-800 dark:text-blue-400">
              {completionPct}%
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            পরবর্তী প্রস্তাবিত লেসন:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              লেসন {String(nextRecommended.order).padStart(2, '0')} — {nextRecommended.title}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartLesson(nextRecommended)}
          className="self-start lg:self-auto inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <span>
            {completedInCourse === 0
              ? 'লেসন ০১ থেকে শুরু করুন'
              : `লেসন ${String(nextRecommended.order).padStart(2, '0')} চালিয়ে যান`}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Tier Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tiers.map((t) => (
          <button
            key={t.tier}
            type="button"
            onClick={() => setTierFilter(t.tier)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              tierFilter === t.tier
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Lessons Grid (30 Lessons structured cleanly) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleLessons.map((lesson) => {
          const stats = lessonStats.get(lesson.id);
          const isNext = nextRecommended.id === lesson.id && !stats;
          const passedGoal =
            stats &&
            stats.bestWpm >= lesson.targetWpm &&
            stats.bestAccuracy >= lesson.targetAccuracy;

          return (
            <div
              key={lesson.id}
              className={`bg-white dark:bg-slate-900 border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                isNext
                  ? 'border-blue-500 dark:border-blue-500 ring-1 ring-blue-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                    লেসন {String(lesson.order).padStart(2, '0')} · {lesson.level}
                  </span>
                  {stats ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {passedGoal ? 'উত্তীর্ণ' : 'সম্পন্ন'}
                    </span>
                  ) : isNext ? (
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      প্রস্তাবিত
                    </span>
                  ) : null}
                </div>

                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {lesson.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lesson.description}
                </p>

                <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    মূল অক্ষর:{' '}
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                      {lesson.focusKeys.join(' ')}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular shrink-0">
                    <Target className="w-3 h-3" />
                    {lesson.targetWpm} WPM
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                {stats ? (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular">
                    সেরা: <strong className="text-blue-800 dark:text-blue-400">{stats.bestWpm} WPM</strong> ·{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {stats.bestAccuracy.toFixed(0)}%
                    </strong>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    লক্ষ্য সঠিকতা: {lesson.targetAccuracy}%
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onStartLesson(lesson)}
                  className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isNext
                      ? 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
                      : 'text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{stats ? 'পুনরায়' : 'শুরু করুন'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
