import React, { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import { toBanglaDigits } from '../utils/typingMetrics';

interface TargetSpeedBarProps {
  lessonTargetWpm: number;
  onUpdateLessonTargetWpm: (wpm: number) => void;
  activeLessonDefaultWpm?: number;
  activeLessonOrder?: number;
  activeLessonAccuracy?: number;
}

const SPEED_PRESETS = [15, 20, 25, 30, 35, 40];

export const TargetSpeedBar: React.FC<TargetSpeedBarProps> = ({
  lessonTargetWpm,
  onUpdateLessonTargetWpm,
  activeLessonDefaultWpm,
  activeLessonOrder,
  activeLessonAccuracy,
}) => {
  const [customInput, setCustomInput] = useState<string>(
    lessonTargetWpm > 0 ? String(lessonTargetWpm) : ''
  );

  useEffect(() => {
    setCustomInput(lessonTargetWpm > 0 ? String(lessonTargetWpm) : '');
  }, [lessonTargetWpm]);

  const effectiveActiveWpm =
    lessonTargetWpm > 0 ? lessonTargetWpm : (activeLessonDefaultWpm ?? 20);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customInput);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(150, Math.max(5, Math.round(parsed)));
    setCustomInput(String(clamped));
    onUpdateLessonTargetWpm(clamped);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-800/80 rounded-xl p-4 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        {/* Active Target Display */}
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-800 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold text-blue-800 dark:text-blue-400">
                টার্গেট গতি (পরের লেসনে যেতে প্রয়োজন)
              </span>
              {activeLessonOrder !== undefined && (
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  · লেসন {String(activeLessonOrder).padStart(2, '0')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
              <span className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {lessonTargetWpm > 0
                  ? `${toBanglaDigits(lessonTargetWpm)} WPM`
                  : activeLessonDefaultWpm !== undefined
                    ? `${toBanglaDigits(effectiveActiveWpm)} WPM`
                    : '২০–৩৫ WPM'}
              </span>
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {lessonTargetWpm === 0
                  ? '(স্বয়ংক্রিয় ধাপ অনুযায়ী)'
                  : '(আপনার নির্ধারিত টার্গেট)'}
                {activeLessonAccuracy !== undefined
                  ? ` · কমপক্ষে ${toBanglaDigits(activeLessonAccuracy)}% সঠিকতা`
                  : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Speed Selector Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-0.5">
            {SPEED_PRESETS.map((speed) => {
              const active = lessonTargetWpm === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  onClick={() => onUpdateLessonTargetWpm(speed)}
                  className={`px-2.5 py-1.5 text-xs font-semibold font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {toBanglaDigits(speed)} WPM
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onUpdateLessonTargetWpm(0)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                lessonTargetWpm === 0
                  ? 'bg-blue-800 text-white shadow-sm dark:bg-blue-600'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
              }`}
            >
              স্বয়ংক্রিয় (২০-৩৫)
            </button>
          </div>

          <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
            <label
              htmlFor="custom-target-wpm"
              className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
            >
              নিজস্ব:
            </label>
            <input
              id="custom-target-wpm"
              type="number"
              min={5}
              max={150}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="WPM"
              className="w-16 px-2 py-1.5 text-xs font-semibold font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              সেট করুন
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
