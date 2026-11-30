import React from 'react';
import { SessionLanguage } from '../types/typing';

export interface KeyDef {
  code: string;
  en: string;
  enShift?: string;
  bnPhonetic: string;
  bnShift?: string;
  bnBijoy?: string;
  bnBijoyShift?: string;
  finger: string;
  fingerGroup: 'l-pinky' | 'l-ring' | 'l-mid' | 'l-index' | 'r-index' | 'r-mid' | 'r-ring' | 'r-pinky' | 'thumb';
  widthClass?: string;
}

export const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { code: 'Digit1', en: '1', enShift: '!', bnPhonetic: '১', bnBijoy: '১', finger: 'বাম কনিষ্ঠা', fingerGroup: 'l-pinky' },
    { code: 'Digit2', en: '2', enShift: '@', bnPhonetic: '২', bnBijoy: '২', finger: 'বাম অনামিকা', fingerGroup: 'l-ring' },
    { code: 'Digit3', en: '3', enShift: '#', bnPhonetic: '৩', bnBijoy: '৩', finger: 'বাম মধ্যমা', fingerGroup: 'l-mid' },
    { code: 'Digit4', en: '4', enShift: '$', bnPhonetic: '৪', bnBijoy: '৪', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'Digit5', en: '5', enShift: '%', bnPhonetic: '৫', bnBijoy: '৫', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'Digit6', en: '6', enShift: '^', bnPhonetic: '৬', bnShift: 'ঁ', bnBijoy: '৬', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'Digit7', en: '7', enShift: '&', bnPhonetic: '৭', bnBijoy: '৭', bnBijoyShift: 'ঁ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'Digit8', en: '8', enShift: '*', bnPhonetic: '৮', bnBijoy: '৮', finger: 'ডান মধ্যমা', fingerGroup: 'r-mid' },
    { code: 'Digit9', en: '9', enShift: '(', bnPhonetic: '৯', bnBijoy: '৯', finger: 'ডান অনামিকা', fingerGroup: 'r-ring' },
    { code: 'Digit0', en: '0', enShift: ')', bnPhonetic: '০', bnBijoy: '০', finger: 'ডান কনিষ্ঠা', fingerGroup: 'r-pinky' },
  ],
  [
    { code: 'KeyQ', en: 'q', bnPhonetic: 'ক', bnBijoy: 'ঙ', bnBijoyShift: 'ং', finger: 'বাম কনিষ্ঠা', fingerGroup: 'l-pinky' },
    { code: 'KeyW', en: 'w', bnPhonetic: 'ও', bnBijoy: 'য', bnBijoyShift: 'য়', finger: 'বাম অনামিকা', fingerGroup: 'l-ring' },
    { code: 'KeyE', en: 'e', bnPhonetic: 'এ/ে', bnBijoy: 'ড', bnBijoyShift: 'ঢ', finger: 'বাম মধ্যমা', fingerGroup: 'l-mid' },
    { code: 'KeyR', en: 'r', bnPhonetic: 'র', bnShift: 'ড়', bnBijoy: 'প', bnBijoyShift: 'ফ', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'KeyT', en: 't', bnPhonetic: 'ত', bnShift: 'ট', bnBijoy: 'ট', bnBijoyShift: 'ঠ', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'KeyY', en: 'y', bnPhonetic: 'য়', bnShift: 'য', bnBijoy: 'চ', bnBijoyShift: 'ছ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'KeyU', en: 'u', bnPhonetic: 'উ/ু', bnShift: 'ঊ/ূ', bnBijoy: 'জ', bnBijoyShift: 'ঝ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'KeyI', en: 'i', bnPhonetic: 'ই/ি', bnShift: 'ঈ/ী', bnBijoy: 'হ', bnBijoyShift: 'ঞ', finger: 'ডান মধ্যমা', fingerGroup: 'r-mid' },
    { code: 'KeyO', en: 'o', bnPhonetic: 'অ', bnShift: 'ও/ো', bnBijoy: 'গ', bnBijoyShift: 'ঘ', finger: 'ডান অনামিকা', fingerGroup: 'r-ring' },
    { code: 'KeyP', en: 'p', bnPhonetic: 'প', bnBijoy: 'ড়', bnBijoyShift: 'ঢ়', finger: 'ডান কনিষ্ঠা', fingerGroup: 'r-pinky' },
  ],
  [
    { code: 'KeyA', en: 'a', bnPhonetic: 'আ/া', bnBijoy: 'ৃ', bnBijoyShift: 'র্', finger: 'বাম কনিষ্ঠা', fingerGroup: 'l-pinky' },
    { code: 'KeyS', en: 's', bnPhonetic: 'স', bnShift: 'ষ', bnBijoy: 'ু', bnBijoyShift: 'ূ', finger: 'বাম অনামিকা', fingerGroup: 'l-ring' },
    { code: 'KeyD', en: 'd', bnPhonetic: 'দ', bnShift: 'ড', bnBijoy: 'ি', bnBijoyShift: 'ী', finger: 'বাম মধ্যমা', fingerGroup: 'l-mid' },
    { code: 'KeyF', en: 'f', bnPhonetic: 'ফ', bnBijoy: 'া', bnBijoyShift: 'অ', finger: 'বাম তর্জনী (মূল)', fingerGroup: 'l-index' },
    { code: 'KeyG', en: 'g', bnPhonetic: 'গ', bnBijoy: '্', bnBijoyShift: '।', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'KeyH', en: 'h', bnPhonetic: 'হ', bnBijoy: 'ব', bnBijoyShift: 'ভ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'KeyJ', en: 'j', bnPhonetic: 'জ', bnBijoy: 'ক', bnBijoyShift: 'খ', finger: 'ডান তর্জনী (মূল)', fingerGroup: 'r-index' },
    { code: 'KeyK', en: 'k', bnPhonetic: 'ক', bnBijoy: 'ত', bnBijoyShift: 'থ', finger: 'ডান মধ্যমা', fingerGroup: 'r-mid' },
    { code: 'KeyL', en: 'l', bnPhonetic: 'ল', bnBijoy: 'দ', bnBijoyShift: 'ধ', finger: 'ডান অনামিকা', fingerGroup: 'r-ring' },
    { code: 'Semicolon', en: ';', enShift: ':', bnPhonetic: ';', bnShift: 'ঃ', bnBijoy: ';', finger: 'ডান কনিষ্ঠা', fingerGroup: 'r-pinky' },
  ],
  [
    { code: 'KeyZ', en: 'z', bnPhonetic: 'য', bnBijoy: '্র', bnBijoyShift: '্য', finger: 'বাম কনিষ্ঠা', fingerGroup: 'l-pinky' },
    { code: 'KeyX', en: 'x', bnPhonetic: 'ক্স', bnBijoy: 'ও', bnBijoyShift: 'ৌ', finger: 'বাম অনামিকা', fingerGroup: 'l-ring' },
    { code: 'KeyC', en: 'c', bnPhonetic: 'চ', bnBijoy: 'ে', bnBijoyShift: 'ৈ', finger: 'বাম মধ্যমা', fingerGroup: 'l-mid' },
    { code: 'KeyV', en: 'v', bnPhonetic: 'ভ', bnBijoy: 'র', bnBijoyShift: 'ল', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'KeyB', en: 'b', bnPhonetic: 'ব', bnBijoy: 'ন', bnBijoyShift: 'ণ', finger: 'বাম তর্জনী', fingerGroup: 'l-index' },
    { code: 'KeyN', en: 'n', bnPhonetic: 'ন', bnShift: 'ণ', bnBijoy: 'স', bnBijoyShift: 'ষ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'KeyM', en: 'm', bnPhonetic: 'ম', bnBijoy: 'ম', bnBijoyShift: 'শ', finger: 'ডান তর্জনী', fingerGroup: 'r-index' },
    { code: 'Comma', en: ',', bnPhonetic: ',', bnBijoy: ',', finger: 'ডান মধ্যমা', fingerGroup: 'r-mid' },
    { code: 'Period', en: '.', bnPhonetic: '।', bnBijoy: '.', finger: 'ডান অনামিকা', fingerGroup: 'r-ring' },
    { code: 'Slash', en: '/', enShift: '?', bnPhonetic: '?', bnBijoy: '/', finger: 'ডান কনিষ্ঠা', fingerGroup: 'r-pinky' },
  ],
  [
    { code: 'Space', en: 'Space', bnPhonetic: 'স্পেস (শব্দ বিরতি)', bnBijoy: 'স্পেস', finger: 'বৃদ্ধাঙ্গুলি', fingerGroup: 'thumb', widthClass: 'w-64' },
  ],
];

const FINGER_BG: Record<KeyDef['fingerGroup'], string> = {
  'l-pinky': 'border-b-2 border-b-rose-400/70',
  'l-ring': 'border-b-2 border-b-amber-400/70',
  'l-mid': 'border-b-2 border-b-emerald-400/70',
  'l-index': 'border-b-2 border-b-sky-400/70',
  'r-index': 'border-b-2 border-b-indigo-400/70',
  'r-mid': 'border-b-2 border-b-emerald-400/70',
  'r-ring': 'border-b-2 border-b-amber-400/70',
  'r-pinky': 'border-b-2 border-b-rose-400/70',
  thumb: 'border-b-2 border-b-slate-400/70',
};

interface VisualKeyboardProps {
  language: SessionLanguage;
  banglaLayout?: 'phonetic' | 'bijoy';
  highlightChar?: string;
  onSelectKey?: (key: KeyDef) => void;
  selectedCode?: string;
  errorCounts?: Record<string, number>;
  showHeatmap?: boolean;
}

export function getKeyErrorScore(
  keyDef: KeyDef,
  language: SessionLanguage,
  banglaLayout: 'phonetic' | 'bijoy',
  errorCounts?: Record<string, number>
): number {
  if (!errorCounts || keyDef.code === 'Space') return 0;
  if (language === 'en') {
    return (
      (errorCounts[keyDef.en] ?? 0) +
      (keyDef.enShift ? errorCounts[keyDef.enShift] ?? 0 : 0)
    );
  }
  if (banglaLayout === 'bijoy') {
    let sum = 0;
    if (keyDef.bnBijoy && errorCounts[keyDef.bnBijoy]) sum += errorCounts[keyDef.bnBijoy];
    if (keyDef.bnBijoyShift && errorCounts[keyDef.bnBijoyShift]) {
      sum += errorCounts[keyDef.bnBijoyShift];
    }
    return sum;
  }
  let sum = 0;
  for (const part of keyDef.bnPhonetic.split('/')) {
    sum += errorCounts[part] ?? 0;
  }
  if (keyDef.bnShift) {
    for (const part of keyDef.bnShift.split('/')) {
      sum += errorCounts[part] ?? 0;
    }
  }
  return sum;
}

export const VisualKeyboard: React.FC<VisualKeyboardProps> = ({
  language,
  banglaLayout = 'phonetic',
  highlightChar,
  onSelectKey,
  selectedCode,
  errorCounts,
  showHeatmap = false,
}) => {
  const normalizedTarget = (highlightChar ?? '').toLowerCase();

  const isKeyHighlighted = (k: KeyDef): boolean => {
    if (selectedCode && k.code === selectedCode) return true;
    if (!highlightChar) return false;
    if (highlightChar === ' ' && k.code === 'Space') return true;
    if (language === 'en') {
      return k.en === normalizedTarget || k.enShift === highlightChar;
    }
    if (banglaLayout === 'bijoy') {
      return (
        (k.bnBijoy ? k.bnBijoy.includes(highlightChar) : false) ||
        (k.bnBijoyShift ? k.bnBijoyShift.includes(highlightChar) : false) ||
        k.en === normalizedTarget
      );
    }
    return (
      k.bnPhonetic.includes(highlightChar) ||
      (k.bnShift ? k.bnShift.includes(highlightChar) : false) ||
      k.en === normalizedTarget
    );
  };

  const activeKey = KEYBOARD_ROWS.flat().find((k) => isKeyHighlighted(k));

  const maxHeat = showHeatmap
    ? Math.max(
        1,
        ...KEYBOARD_ROWS.flat().map((k) =>
          getKeyErrorScore(k, language, banglaLayout, errorCounts)
        )
      )
    : 1;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {language === 'bn'
            ? banglaLayout === 'bijoy'
              ? 'বিজয় (UniBijoy) বাংলা লেআউট নির্দেশিকা'
              : 'ফোনেটিক বাংলা ও মূল কীবোর্ড নির্দেশিকা'
            : 'ইংরেজি QWERTY ও আঙুলের অবস্থান নির্দেশিকা'}
        </span>
        {activeKey && (
          <span className="font-medium text-blue-700 dark:text-blue-400">
            পরবর্তী কী: {activeKey.en.toUpperCase()} · আঙুল: {activeKey.finger}
          </span>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="min-w-[580px] flex flex-col items-center gap-1.5 select-none">
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-1.5">
              {row.map((keyDef) => {
                const active = isKeyHighlighted(keyDef);
                const isHomeAnchor = keyDef.code === 'KeyF' || keyDef.code === 'KeyJ';
                const errScore = showHeatmap
                  ? getKeyErrorScore(keyDef, language, banglaLayout, errorCounts)
                  : 0;
                const heatRatio = errScore > 0 ? errScore / maxHeat : 0;

                const heatClass =
                  !showHeatmap || errScore === 0
                    ? `bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ${FINGER_BG[keyDef.fingerGroup]}`
                    : heatRatio >= 0.6
                      ? 'bg-red-100 dark:bg-red-950/80 border-red-400 dark:border-red-700 text-red-900 dark:text-red-200'
                      : 'bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200';

                const bnLabel =
                  banglaLayout === 'bijoy'
                    ? keyDef.bnBijoy ?? keyDef.bnPhonetic
                    : keyDef.bnPhonetic;

                return (
                  <button
                    key={keyDef.code}
                    type="button"
                    onClick={() => onSelectKey?.(keyDef)}
                    title={errScore > 0 ? `ভুলের সংখ্যা: ${errScore}` : keyDef.finger}
                    className={`${keyDef.widthClass ?? 'w-11 sm:w-12'} relative h-11 sm:h-12 rounded-lg border flex flex-col items-center justify-center px-1 transition-all duration-150 ${
                      active
                        ? 'bg-blue-700 border-blue-800 text-white shadow-sm scale-[1.03]'
                        : heatClass
                    }`}
                  >
                    <span className="text-[11px] font-mono-tabular uppercase leading-none opacity-80">
                      {keyDef.en}
                    </span>
                    {language === 'bn' && keyDef.code !== 'Space' && (
                      <span className="text-xs font-semibold leading-tight mt-0.5 truncate max-w-full">
                        {bnLabel}
                      </span>
                    )}
                    {showHeatmap && errScore > 0 && !active && (
                      <span className="absolute -top-1.5 -right-1 px-1 rounded bg-red-600 text-white text-[9px] font-bold font-mono-tabular leading-tight">
                        {errScore}
                      </span>
                    )}
                    {isHomeAnchor && !active && (
                      <span className="w-2.5 h-0.5 rounded-full bg-slate-400 dark:bg-slate-500 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
