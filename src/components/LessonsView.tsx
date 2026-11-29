import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';
import { GUIDED_LESSONS } from '../data/passages';
import { LessonItem, TypingSessionRecord } from '../types/typing';

interface LessonsViewProps {
  sessions: TypingSessionRecord[];
  onStartLesson: (lesson: LessonItem) => void;
}

export const LessonsView: React.FC<LessonsViewProps> = ({ sessions, onStartLesson }) => {
  const [filter, setFilter] = useState<'all' | 'bn' | 'en'>('all');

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

  const filteredLessons = useMemo(() => {
    if (filter === 'all') return GUIDED_LESSONS;
    return GUIDED_LESSONS.filter((l) => l.language === filter);
  }, [filter]);

  const completedLessonsCount = useMemo(() => {
    return GUIDED_LESSONS.filter((l) => lessonStats.has(l.id)).length;
  }, [lessonStats]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            ধাপে ধাপে টাইপিং পাঠ অনুশীলন
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            মৌলিক বর্ণ থেকে যুক্তাক্ষর ও দ্রুতগতির অনুচ্ছেদ — {completedLessonsCount}/
            {GUIDED_LESSONS.length} টি পাঠ সম্পন্ন হয়েছে।
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'সব পাঠ' },
              { id: 'bn', label: 'বাংলা পাঠ' },
              { id: 'en', label: 'English Lessons' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lessons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredLessons.map((lesson) => {
          const stats = lessonStats.get(lesson.id);
          return (
            <div
              key={lesson.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-2.5">
                {/* Unboxed quiet metadata line */}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {lesson.language === 'bn' ? 'বাংলা' : 'English'} · {lesson.level}
                  </span>
                  {stats ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      সম্পন্ন ({stats.attempts} বার)
                    </span>
                  ) : (
                    <span>নতুন পাঠ</span>
                  )}
                </div>

                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {lesson.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lesson.description}
                </p>

                <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  মূল অক্ষর: <span className="font-mono-tabular text-slate-700 dark:text-slate-300">{lesson.focusKeys.join(' · ')}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                {stats ? (
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-tabular">
                    সেরা গতি: <strong className="text-blue-800 dark:text-blue-400">{stats.bestWpm} WPM</strong> · সঠিকতা:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">{stats.bestAccuracy.toFixed(1)}%</strong>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>প্রস্তুত</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onStartLesson(lesson)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{stats ? 'আবার অনুশীলন' : 'শুরু করুন'}</span>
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
