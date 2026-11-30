import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, GraduationCap, Lock, Target } from 'lucide-react';
import { BANGLA_LESSONS_30, ENGLISH_LESSONS_30 } from '../data/lessons';
import { LessonItem, SessionLanguage, TypingSessionRecord } from '../types/typing';
import { toBanglaDigits } from '../utils/typingMetrics';
import { TargetSpeedBar } from './TargetSpeedBar';

interface LessonsViewProps {
  sessions: TypingSessionRecord[];
  selectedLanguage: SessionLanguage;
  onChangeLanguage: (lang: SessionLanguage) => void;
  onStartLesson: (lesson: LessonItem) => void;
  lessonTargetWpm: number;
  onUpdateLessonTargetWpm: (wpm: number) => void;
}

export const LessonsView: React.FC<LessonsViewProps> = ({
  sessions,
  selectedLanguage,
  onChangeLanguage,
  onStartLesson,
  lessonTargetWpm,
  onUpdateLessonTargetWpm,
}) => {
  const [tierFilter, setTierFilter] = useState<number>(0);

  const getEffectiveTarget = (lesson: LessonItem) =>
    lessonTargetWpm > 0 ? lessonTargetWpm : lesson.targetWpm;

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

  // Sequential mastery gate: Lesson N unlocks only when Lesson N-1 passes learner's targetWpm & targetAccuracy
  const { passedSet, highestUnlockedOrder, currentActiveLesson } = useMemo(() => {
    const passed = new Set<string>();
    let highestOrder = 1;

    for (const lesson of courseLessons) {
      const stats = lessonStats.get(lesson.id);
      const targetWpm = lessonTargetWpm > 0 ? lessonTargetWpm : lesson.targetWpm;
      const isPassed = Boolean(
        stats &&
          stats.bestWpm >= targetWpm &&
          stats.bestAccuracy >= lesson.targetAccuracy
      );
      if (isPassed) {
        passed.add(lesson.id);
        if (lesson.order === highestOrder) {
          highestOrder = Math.min(30, lesson.order + 1);
        }
      }
    }

    const active =
      courseLessons.find((l) => l.order === highestOrder) ?? courseLessons[0];
    return {
      passedSet: passed,
      highestUnlockedOrder: highestOrder,
      currentActiveLesson: active,
    };
  }, [courseLessons, lessonStats, lessonTargetWpm]);

  const visibleLessons = useMemo(() => {
    if (tierFilter === 0) return courseLessons;
    return courseLessons.filter((l) => l.tier === tierFilter);
  }, [courseLessons, tierFilter]);

  const passedCount = passedSet.size;
  const completionPct = Math.round((passedCount / 30) * 100);
  const tiers = useMemo(() => {
    const suffix = (autoWpm: string) =>
      lessonTargetWpm > 0 ? ` (${toBanglaDigits(lessonTargetWpm)} WPM)` : ` (${autoWpm})`;

    if (selectedLanguage === 'bn') {
      return [
        { tier: 0, label: 'সব ধাপ (৩০)' },
        { tier: 1, label: `১. অক্ষর${suffix('২০ WPM')}` },
        { tier: 2, label: `২. কার-চিহ্ন${suffix('২০ WPM')}` },
        { tier: 3, label: `৩. যুক্তবর্ণ${suffix('২৫ WPM')}` },
        { tier: 4, label: `৪. শব্দ${suffix('৩০ WPM')}` },
        { tier: 5, label: `৫. বাক্য${suffix('৩৫ WPM')}` },
      ];
    }
    const enSuffix = (autoWpm: string) =>
      lessonTargetWpm > 0 ? ` (${lessonTargetWpm} WPM)` : ` (${autoWpm})`;
    return [
      { tier: 0, label: 'All Steps (30)' },
      { tier: 1, label: `1. Letters${enSuffix('20 WPM')}` },
      { tier: 2, label: `2. Clusters${enSuffix('20 WPM')}` },
      { tier: 3, label: `3. Symbols${enSuffix('25 WPM')}` },
      { tier: 4, label: `4. Words${enSuffix('30 WPM')}` },
      { tier: 5, label: `5. Sentences${enSuffix('35 WPM')}` },
    ];
  }, [selectedLanguage, lessonTargetWpm]);

  const currentLessonEffectiveTarget = getEffectiveTarget(currentActiveLesson);

  return (
    <section className="space-y-6">
      {/* Top Target Speed Control (Visible right at the top for learner customization) */}
      <TargetSpeedBar
        lessonTargetWpm={lessonTargetWpm}
        onUpdateLessonTargetWpm={onUpdateLessonTargetWpm}
        activeLessonDefaultWpm={currentActiveLesson.targetWpm}
        activeLessonOrder={currentActiveLesson.order}
        activeLessonAccuracy={currentActiveLesson.targetAccuracy}
      />

      {/* Header & Language Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-400">
            <GraduationCap className="w-4 h-4" />
            <span>
              {selectedLanguage === 'bn'
                ? 'বাংলা টাইপিং কোর্স · অক্ষর → কার → যুক্তবর্ণ → শব্দ → বাক্য (৩০ লেসন)'
                : 'English Course · Letters → Clusters → Symbols → Words → Sentences (30 Lessons)'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mt-1">
            {selectedLanguage === 'bn'
              ? 'শূন্য থেকে অ্যাডভান্সড বাংলা টাইপিং শিখুন'
              : 'Learn English Typing from Zero to Advanced'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            উপরে আপনার নির্ধারিত টার্গেট গতি (
            {lessonTargetWpm > 0
              ? `${toBanglaDigits(lessonTargetWpm)} WPM`
              : 'স্বয়ংক্রিয় ২০–৩৫ WPM'}
            ) অর্জন করলে পরের লেসন আনলক হবে; না হলে আবার অনুশীলন করতে হবে।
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

      {/* Course Progress Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex-1 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              টার্গেট উত্তীর্ণ: {toBanglaDigits(passedCount)} / ৩০ টি লেসন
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
            বর্তমান ধাপ:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              লেসন {String(currentActiveLesson.order).padStart(2, '0')} — {currentActiveLesson.title}
            </strong>{' '}
            (টার্গেট: {currentLessonEffectiveTarget} WPM · {currentActiveLesson.targetAccuracy}% সঠিকতা)
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartLesson(currentActiveLesson)}
          className="self-start lg:self-auto inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <span>
            {passedCount === 0
              ? 'লেসন ০১ শুরু করুন'
              : `লেসন ${String(currentActiveLesson.order).padStart(2, '0')} অনুশীলন করুন`}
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

      {/* Lessons Grid with Sequential Target Lock */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleLessons.map((lesson) => {
          const stats = lessonStats.get(lesson.id);
          const effectiveTarget = getEffectiveTarget(lesson);
          const isPassed = passedSet.has(lesson.id);
          const isUnlocked = lesson.order <= highestUnlockedOrder || isPassed;
          const isCurrent = lesson.order === highestUnlockedOrder && !isPassed;

          return (
            <div
              key={lesson.id}
              className={`border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                !isUnlocked
                  ? 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/80 opacity-80'
                  : isCurrent
                    ? 'bg-white dark:bg-slate-900 border-blue-500 dark:border-blue-500 ring-1 ring-blue-500/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                    লেসন {String(lesson.order).padStart(2, '0')} · {lesson.level}
                  </span>
                  {isPassed ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      উত্তীর্ণ
                    </span>
                  ) : isCurrent ? (
                    <span className="font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      চলমান
                    </span>
                  ) : !isUnlocked ? (
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <Lock className="w-3.5 h-3.5" />
                      লকড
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
                    মূল:{' '}
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                      {lesson.focusKeys.join(' ')}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-blue-800 dark:text-blue-400 shrink-0">
                    <Target className="w-3 h-3" />
                    টার্গেট: {effectiveTarget} WPM
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                {stats ? (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular">
                    আপনার সেরা:{' '}
                    <strong
                      className={
                        stats.bestWpm >= effectiveTarget
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {stats.bestWpm} WPM
                    </strong>{' '}
                    · {stats.bestAccuracy.toFixed(0)}%
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {isUnlocked
                      ? `লক্ষ্য: ${effectiveTarget} WPM · ${lesson.targetAccuracy}%`
                      : `লেসন ${String(lesson.order - 1).padStart(2, '0')} উত্তীর্ণ হোন`}
                  </span>
                )}

                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onStartLesson(lesson)}
                    className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isCurrent
                        ? 'text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700'
                        : 'text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{stats ? 'আবার চর্চা' : 'শুরু করুন'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/60 rounded-lg whitespace-nowrap shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>অপেক্ষমাণ</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
