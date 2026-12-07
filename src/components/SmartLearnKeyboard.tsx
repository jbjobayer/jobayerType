import React, { useMemo, useState } from 'react';
import { Flame, Keyboard, Lock } from 'lucide-react';
import { SmartLearnLanguage } from '../types/typing';
import { DerivedUnitMetrics } from '../utils/smartLearnEngine';
import { KEYBOARD_ROWS, KeyDef } from './VisualKeyboard';

interface SmartLearnKeyboardProps {
  language: SmartLearnLanguage;
  nextTargetChar: string;
  unitMetricsByKey: Map<string, DerivedUnitMetrics>;
  showHeatmap: boolean;
  onToggleHeatmap: () => void;
  onDrillUnit: (unit: string) => void;
}

const FINGER_BAR_CLASS: Record<KeyDef['fingerGroup'], string> = {
  'l-pinky': 'bg-rose-400',
  'l-ring': 'bg-amber-400',
  'l-mid': 'bg-emerald-400',
  'l-index': 'bg-sky-400',
  'r-index': 'bg-indigo-400',
  'r-mid': 'bg-emerald-400',
  'r-ring': 'bg-amber-400',
  'r-pinky': 'bg-rose-400',
  thumb: 'bg-slate-400',
};

const FINGER_LEGEND: Array<{ label: string; colorClass: string }> = [
  { label: 'কনিষ্ঠা', colorClass: 'bg-rose-400' },
  { label: 'অনামিকা', colorClass: 'bg-amber-400' },
  { label: 'মধ্যমা', colorClass: 'bg-emerald-400' },
  { label: 'বাম তর্জনী', colorClass: 'bg-sky-400' },
  { label: 'ডান তর্জনী', colorClass: 'bg-indigo-400' },
];

function findMappedMetricForKey(
  keyDef: KeyDef,
  language: SmartLearnLanguage,
  bnLayout: 'phonetic' | 'bijoy',
  unitMetricsByKey: Map<string, DerivedUnitMetrics>
): DerivedUnitMetrics | undefined {
  if (keyDef.code === 'Space') return undefined;
  if (language === 'en') {
    return unitMetricsByKey.get(keyDef.en.toLowerCase());
  }

  const rawLabel = bnLayout === 'bijoy' ? keyDef.bnBijoy : keyDef.bnPhonetic;
  if (rawLabel) {
    for (const part of rawLabel.split('/')) {
      const m = unitMetricsByKey.get(part);
      if (m) return m;
    }
  }
  const shiftLabel = bnLayout === 'bijoy' ? keyDef.bnBijoyShift : keyDef.bnShift;
  if (shiftLabel) {
    for (const part of shiftLabel.split('/')) {
      const m = unitMetricsByKey.get(part);
      if (m) return m;
    }
  }
  return undefined;
}

export const SmartLearnKeyboard: React.FC<SmartLearnKeyboardProps> = ({
  language,
  nextTargetChar,
  unitMetricsByKey,
  showHeatmap,
  onToggleHeatmap,
  onDrillUnit,
}) => {
  const [bnLayout, setBnLayout] = useState<'phonetic' | 'bijoy'>('phonetic');

  const normalizedNext = (nextTargetChar ?? '').toLowerCase();

  const { activeKeyDef, needsShift } = useMemo(() => {
    if (!nextTargetChar) return { activeKeyDef: undefined, needsShift: false };
    if (nextTargetChar === ' ') {
      return {
        activeKeyDef: KEYBOARD_ROWS.flat().find((k) => k.code === 'Space'),
        needsShift: false,
      };
    }

    for (const k of KEYBOARD_ROWS.flat()) {
      if (language === 'en') {
        if (k.en === normalizedNext) return { activeKeyDef: k, needsShift: nextTargetChar !== normalizedNext };
        if (k.enShift === nextTargetChar) return { activeKeyDef: k, needsShift: true };
      } else if (bnLayout === 'bijoy') {
        if (k.bnBijoy?.split('/').some((p) => p === nextTargetChar)) {
          return { activeKeyDef: k, needsShift: false };
        }
        if (k.bnBijoyShift?.split('/').some((p) => p === nextTargetChar)) {
          return { activeKeyDef: k, needsShift: true };
        }
      } else {
        if (k.bnPhonetic.split('/').some((p) => p === nextTargetChar)) {
          return { activeKeyDef: k, needsShift: false };
        }
        if (k.bnShift?.split('/').some((p) => p === nextTargetChar)) {
          return { activeKeyDef: k, needsShift: true };
        }
      }
    }
    return { activeKeyDef: undefined, needsShift: false };
  }, [nextTargetChar, normalizedNext, language, bnLayout]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
      {/* Top Guidance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <Keyboard className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-semibold">
            {language === 'bn'
              ? 'বাংলা ইন্টারেক্টিভ কীবোর্ড ও আঙুল গাইড'
              : 'QWERTY ভিজুয়াল কীবোর্ড ও আঙুল গাইড'}
          </span>
          {activeKeyDef && (
            <span className="text-blue-700 dark:text-blue-400 font-semibold">
              · পরবর্তী: {activeKeyDef.code === 'Space' ? 'Space' : activeKeyDef.en.toUpperCase()}
              {needsShift ? ' (+ Shift)' : ''} · আঙুল: {activeKeyDef.finger}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {language === 'bn' && (
            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setBnLayout('phonetic')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                  bnLayout === 'phonetic'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                অভ্র/ফোনেটিক
              </button>
              <button
                type="button"
                onClick={() => setBnLayout('bijoy')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                  bnLayout === 'bijoy'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                বিজয় ইউনিকোড
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleHeatmap}
            aria-pressed={showHeatmap}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors ${
              showHeatmap
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3 h-3" />
            <span>হিটম্যাপ: {showHeatmap ? 'চালু' : 'বন্ধ'}</span>
          </button>
        </div>
      </div>

      {/* Keyboard Matrix */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[560px] flex flex-col items-center gap-1.5 select-none">
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-1.5">
              {row.map((keyDef) => {
                const isTarget = activeKeyDef?.code === keyDef.code;
                const isHomeAnchor = keyDef.code === 'KeyF' || keyDef.code === 'KeyJ';
                const metric = findMappedMetricForKey(
                  keyDef,
                  language,
                  bnLayout,
                  unitMetricsByKey
                );

                const isWeak = metric?.status === 'weak';
                const isSlow = !isWeak && metric?.isSlow;
                const isStrong = metric?.status === 'strong';
                const isLocked = metric?.status === 'locked';

                let keyToneClass =
                  'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';

                if (isTarget) {
                  keyToneClass =
                    'bg-blue-600 border-blue-700 text-white shadow-sm ring-2 ring-blue-400/50 scale-[1.04]';
                } else if (showHeatmap && metric) {
                  if (isLocked) {
                    keyToneClass =
                      'bg-slate-100/60 dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-600 opacity-65';
                  } else if (isWeak) {
                    keyToneClass =
                      'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 hover:border-red-400';
                  } else if (isSlow) {
                    keyToneClass =
                      'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:border-amber-400';
                  } else if (isStrong) {
                    keyToneClass =
                      'bg-emerald-50/80 dark:bg-emerald-950/45 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200';
                  } else if (metric.attempts > 0) {
                    keyToneClass =
                      'bg-blue-50/60 dark:bg-blue-950/35 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200';
                  }
                }

                const bnLabel =
                  bnLayout === 'bijoy'
                    ? keyDef.bnBijoy ?? keyDef.bnPhonetic
                    : keyDef.bnPhonetic;

                const drillTarget =
                  metric?.unit ?? (language === 'en' ? keyDef.en : undefined);

                return (
                  <button
                    key={keyDef.code}
                    type="button"
                    onClick={() => {
                      if (drillTarget && keyDef.code !== 'Space') {
                        onDrillUnit(drillTarget);
                      }
                    }}
                    title={
                      metric && metric.attempts > 0
                        ? `${metric.unit} · সঠিকতা ${metric.accuracy}% · গতি ${metric.unitWpm} WPM · আঙুল: ${keyDef.finger}`
                        : `${keyDef.finger}`
                    }
                    className={`${keyDef.widthClass ?? 'w-11 sm:w-12'} relative h-11 sm:h-12 rounded-lg border flex flex-col items-center justify-center px-1 transition-all duration-150 overflow-hidden ${keyToneClass}`}
                  >
                    <span className="text-[10px] font-mono-tabular uppercase leading-none opacity-80">
                      {keyDef.en}
                    </span>

                    {language === 'bn' && keyDef.code !== 'Space' && (
                      <span className="text-xs font-semibold leading-tight mt-0.5 truncate max-w-full">
                        {bnLabel}
                      </span>
                    )}

                    {showHeatmap && metric && metric.attempts > 0 && !isTarget && (
                      <span className="text-[9px] font-mono-tabular leading-none mt-0.5 opacity-80">
                        {metric.accuracy}%
                      </span>
                    )}

                    {showHeatmap && isLocked && !isTarget && (
                      <Lock className="w-2.5 h-2.5 absolute top-1 right-1 opacity-45" />
                    )}

                    {isHomeAnchor && !isTarget && (
                      <span className="w-2.5 h-0.5 rounded-full bg-slate-400 dark:bg-slate-500 mt-0.5" />
                    )}

                    {/* Bottom finger-zone color indicator */}
                    <span
                      className={`absolute bottom-0 inset-x-0 h-[2.5px] ${
                        isTarget ? 'bg-blue-200' : FINGER_BAR_CLASS[keyDef.fingerGroup]
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Compact Finger Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          {FINGER_LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-1.5 rounded-xs ${item.colorClass}`} />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
        <span>যেকোনো কী-তে ক্লিক করলে সেটির নিবিড় অনুশীলন শুরু হবে</span>
      </div>
    </div>
  );
};
