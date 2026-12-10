import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Lock } from 'lucide-react';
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

type FullKeyCap = {
  code: string;
  label: string;
  subLabel?: string;
  flexClass: string;
  fingerGroup: KeyDef['fingerGroup'];
  interactiveDef?: KeyDef;
  isModifier?: boolean;
};

// Map interactive KeyDefs from VisualKeyboard so Bangla Phonetic & Bijoy stay synced
const KEY_DEF_MAP = new Map<string, KeyDef>(
  KEYBOARD_ROWS.flat().map((k) => [k.code, k])
);

function capFromDef(
  code: string,
  flexClass = 'w-9 sm:w-11',
  overrideLabel?: string
): FullKeyCap {
  const def = KEY_DEF_MAP.get(code);
  return {
    code,
    label: overrideLabel ?? (def ? def.en.toUpperCase() : code),
    subLabel: def?.enShift,
    flexClass,
    fingerGroup: def?.fingerGroup ?? 'l-pinky',
    interactiveDef: def,
  };
}

const FULL_KEYBR_ROWS: FullKeyCap[][] = [
  [
    { code: 'Backquote', label: '`', subLabel: '~', flexClass: 'w-9 sm:w-10', fingerGroup: 'l-pinky', isModifier: true },
    capFromDef('Digit1', 'w-9 sm:w-10', '1'),
    capFromDef('Digit2', 'w-9 sm:w-10', '2'),
    capFromDef('Digit3', 'w-9 sm:w-10', '3'),
    capFromDef('Digit4', 'w-9 sm:w-10', '4'),
    capFromDef('Digit5', 'w-9 sm:w-10', '5'),
    capFromDef('Digit6', 'w-9 sm:w-10', '6'),
    capFromDef('Digit7', 'w-9 sm:w-10', '7'),
    capFromDef('Digit8', 'w-9 sm:w-10', '8'),
    capFromDef('Digit9', 'w-9 sm:w-10', '9'),
    capFromDef('Digit0', 'w-9 sm:w-10', '0'),
    { code: 'Minus', label: '-', subLabel: '_', flexClass: 'w-9 sm:w-10', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'Equal', label: '=', subLabel: '+', flexClass: 'w-9 sm:w-10', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'Backspace', label: 'Backspace', flexClass: 'w-16 sm:w-20', fingerGroup: 'r-pinky', isModifier: true },
  ],
  [
    { code: 'Tab', label: 'Tab', flexClass: 'w-12 sm:w-14', fingerGroup: 'l-pinky', isModifier: true },
    capFromDef('KeyQ'),
    capFromDef('KeyW'),
    capFromDef('KeyE'),
    capFromDef('KeyR'),
    capFromDef('KeyT'),
    capFromDef('KeyY'),
    capFromDef('KeyU'),
    capFromDef('KeyI'),
    capFromDef('KeyO'),
    capFromDef('KeyP'),
    { code: 'BracketLeft', label: '[', subLabel: '{', flexClass: 'w-9 sm:w-10', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'BracketRight', label: ']', subLabel: '}', flexClass: 'w-9 sm:w-10', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'Backslash', label: '\\', subLabel: '|', flexClass: 'w-12 sm:w-14', fingerGroup: 'r-pinky', isModifier: true },
  ],
  [
    { code: 'CapsLock', label: 'Caps', flexClass: 'w-14 sm:w-[68px]', fingerGroup: 'l-pinky', isModifier: true },
    capFromDef('KeyA'),
    capFromDef('KeyS'),
    capFromDef('KeyD'),
    capFromDef('KeyF'),
    capFromDef('KeyG'),
    capFromDef('KeyH'),
    capFromDef('KeyJ'),
    capFromDef('KeyK'),
    capFromDef('KeyL'),
    capFromDef('Semicolon', 'w-9 sm:w-10', ';'),
    { code: 'Quote', label: "'", subLabel: '"', flexClass: 'w-9 sm:w-10', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'Enter', label: 'Enter', flexClass: 'w-16 sm:w-[76px]', fingerGroup: 'r-pinky', isModifier: true },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', flexClass: 'w-16 sm:w-[86px]', fingerGroup: 'l-pinky', isModifier: true },
    capFromDef('KeyZ'),
    capFromDef('KeyX'),
    capFromDef('KeyC'),
    capFromDef('KeyV'),
    capFromDef('KeyB'),
    capFromDef('KeyN'),
    capFromDef('KeyM'),
    capFromDef('Comma', 'w-9 sm:w-10', ','),
    capFromDef('Period', 'w-9 sm:w-10', '.'),
    capFromDef('Slash', 'w-9 sm:w-10', '/'),
    { code: 'ShiftRight', label: 'Shift', flexClass: 'w-20 sm:w-[98px]', fingerGroup: 'r-pinky', isModifier: true },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', flexClass: 'w-12 sm:w-14', fingerGroup: 'l-pinky', isModifier: true },
    { code: 'AltLeft', label: 'Alt', flexClass: 'w-12 sm:w-14', fingerGroup: 'l-pinky', isModifier: true },
    capFromDef('Space', 'w-52 sm:w-[270px]', ' '),
    { code: 'AltRight', label: 'Alt', flexClass: 'w-12 sm:w-14', fingerGroup: 'r-pinky', isModifier: true },
    { code: 'ControlRight', label: 'Ctrl', flexClass: 'w-12 sm:w-14', fingerGroup: 'r-pinky', isModifier: true },
  ],
];

// Keybr signature pastel finger-zone palette (light & dark paired cleanly)
const KEYBR_FINGER_ZONE_CLASS: Record<KeyDef['fingerGroup'], string> = {
  'l-pinky': 'bg-[#a9cfa8]/85 border-[#8cb58b] text-slate-900 dark:bg-emerald-950/60 dark:border-emerald-800/80 dark:text-emerald-100',
  'l-ring': 'bg-[#e5cc49]/85 border-[#cbb234] text-slate-900 dark:bg-amber-950/60 dark:border-amber-800/80 dark:text-amber-100',
  'l-mid': 'bg-[#7dc0e6]/80 border-[#5ea5ce] text-slate-900 dark:bg-sky-950/65 dark:border-sky-800/80 dark:text-sky-100',
  'l-index': 'bg-[#8cb7e8]/85 border-[#6d9bd1] text-slate-900 dark:bg-blue-950/65 dark:border-blue-800/80 dark:text-blue-100',
  'r-index': 'bg-[#c5a8dc]/80 border-[#a989c4] text-slate-900 dark:bg-indigo-950/65 dark:border-indigo-800/80 dark:text-indigo-100',
  'r-mid': 'bg-[#7dc0e6]/80 border-[#5ea5ce] text-slate-900 dark:bg-sky-950/65 dark:border-sky-800/80 dark:text-sky-100',
  'r-ring': 'bg-[#e5cc49]/85 border-[#cbb234] text-slate-900 dark:bg-amber-950/60 dark:border-amber-800/80 dark:text-amber-100',
  'r-pinky': 'bg-[#a9cfa8]/85 border-[#8cb58b] text-slate-900 dark:bg-emerald-950/60 dark:border-emerald-800/80 dark:text-emerald-100',
  thumb: 'bg-[#d98d9d]/85 border-[#be7080] text-slate-900 dark:bg-rose-950/55 dark:border-rose-800/80 dark:text-rose-100',
};

function findMappedMetricForKey(
  keyDef: KeyDef | undefined,
  language: SmartLearnLanguage,
  bnLayout: 'phonetic' | 'bijoy',
  unitMetricsByKey: Map<string, DerivedUnitMetrics>
): DerivedUnitMetrics | undefined {
  if (!keyDef || keyDef.code === 'Space') return undefined;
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
  const boardRef = useRef<HTMLDivElement | null>(null);
  const keyButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevTargetCodeRef = useRef<string | null>(null);
  const [arcCoords, setArcCoords] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const normalizedNext = (nextTargetChar ?? '').toLowerCase();

  const { activeKeyDef, needsShift } = useMemo(() => {
    if (!nextTargetChar) return { activeKeyDef: undefined, needsShift: false };
    if (nextTargetChar === ' ') {
      return {
        activeKeyDef: KEY_DEF_MAP.get('Space'),
        needsShift: false,
      };
    }

    for (const k of KEYBOARD_ROWS.flat()) {
      if (language === 'en') {
        if (k.en === normalizedNext) {
          return { activeKeyDef: k, needsShift: nextTargetChar !== normalizedNext };
        }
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

  // Compute subtle Keybr-style finger movement path from previous key to next target key
  useEffect(() => {
    const nextCode = activeKeyDef?.code ?? null;
    const prevCode = prevTargetCodeRef.current;

    if (!nextCode || !boardRef.current) {
      setArcCoords(null);
      prevTargetCodeRef.current = nextCode;
      return;
    }

    if (prevCode && prevCode !== nextCode) {
      const boardRect = boardRef.current.getBoundingClientRect();
      const fromEl = keyButtonRefs.current[prevCode];
      const toEl = keyButtonRefs.current[nextCode];
      if (fromEl && toEl) {
        const fr = fromEl.getBoundingClientRect();
        const tr = toEl.getBoundingClientRect();
        setArcCoords({
          x1: fr.left - boardRect.left + fr.width / 2,
          y1: fr.top - boardRect.top + fr.height / 2,
          x2: tr.left - boardRect.left + tr.width / 2,
          y2: tr.top - boardRect.top + tr.height / 2,
        });
      }
    }
    prevTargetCodeRef.current = nextCode;
  }, [activeKeyDef?.code]);

  return (
    <div className="space-y-2.5">
      {/* Full Keybr-Style Color-Coded Keyboard Surface */}
      <div className="overflow-x-auto pb-1">
        <div
          ref={boardRef}
          className="relative min-w-[600px] w-fit mx-auto flex flex-col items-center gap-1 select-none p-2.5 rounded-xl bg-slate-100/75 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800"
        >
          {/* Keybr-style SVG transition arc between consecutive keys */}
          {arcCoords && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full z-20 overflow-visible"
            >
              <line
                x1={arcCoords.x1}
                y1={arcCoords.y1}
                x2={arcCoords.x2}
                y2={arcCoords.y2}
                stroke="rgba(37, 99, 235, 0.42)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle
                cx={arcCoords.x1}
                cy={arcCoords.y1}
                r="6"
                fill="rgba(59, 130, 246, 0.25)"
              />
              <circle
                cx={arcCoords.x2}
                cy={arcCoords.y2}
                r="14"
                fill="rgba(37, 99, 235, 0.22)"
                stroke="rgba(37, 99, 235, 0.55)"
                strokeWidth="1.5"
              />
            </svg>
          )}

          {FULL_KEYBR_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-1 relative z-10">
              {row.map((cap) => {
                const keyDef = cap.interactiveDef;
                const isTarget = activeKeyDef?.code === cap.code;
                const isShiftTarget =
                  needsShift && (cap.code === 'ShiftLeft' || cap.code === 'ShiftRight');
                const isHomeAnchor = cap.code === 'KeyF' || cap.code === 'KeyJ';

                const metric = findMappedMetricForKey(
                  keyDef,
                  language,
                  bnLayout,
                  unitMetricsByKey
                );

                const isWeak = metric?.status === 'weak';
                const isSlow = !isWeak && metric?.isSlow;
                const isLocked = metric?.status === 'locked';

                let keyClass = KEYBR_FINGER_ZONE_CLASS[cap.fingerGroup];

                if (isTarget || isShiftTarget) {
                  keyClass =
                    'bg-blue-600 border-blue-700 text-white shadow-md ring-2 ring-blue-400/70 scale-[1.04]';
                } else if (showHeatmap && metric && isWeak) {
                  keyClass =
                    'bg-red-200/90 border-red-400 text-red-950 dark:bg-red-950/75 dark:border-red-700 dark:text-red-100';
                } else if (showHeatmap && metric && isSlow) {
                  keyClass =
                    'bg-amber-200/90 border-amber-400 text-amber-950 dark:bg-amber-950/70 dark:border-amber-700 dark:text-amber-100';
                } else if (showHeatmap && isLocked) {
                  keyClass = `${KEYBR_FINGER_ZONE_CLASS[cap.fingerGroup]} opacity-65`;
                }

                const bnLabel = keyDef
                  ? bnLayout === 'bijoy'
                    ? keyDef.bnBijoy ?? keyDef.bnPhonetic
                    : keyDef.bnPhonetic
                  : '';

                const drillTarget =
                  metric?.unit ?? (language === 'en' && keyDef ? keyDef.en : undefined);

                return (
                  <button
                    key={cap.code}
                    ref={(el) => {
                      keyButtonRefs.current[cap.code] = el;
                    }}
                    type="button"
                    disabled={cap.isModifier || Boolean(isLocked)}
                    onClick={() => {
                      if (!cap.isModifier && !isLocked && drillTarget && cap.code !== 'Space') {
                        onDrillUnit(drillTarget);
                      }
                    }}
                    title={
                      isLocked
                        ? `${metric?.unit ?? cap.label} — এখনো আনলক হয়নি`
                        : metric && metric.attempts > 0
                          ? `${metric.unit} · সঠিকতা ${metric.accuracy}% · গতি ${metric.unitWpm} WPM`
                          : keyDef?.finger ?? cap.label
                    }
                    className={`${cap.flexClass} relative h-9 sm:h-10 rounded-[5px] border flex flex-col items-center justify-center px-1 transition-transform duration-100 ${
                      cap.isModifier || isLocked ? 'cursor-default' : 'cursor-pointer'
                    } ${cap.isModifier ? 'text-[10px] font-medium' : ''} ${keyClass}`}
                  >
                    {cap.subLabel && (
                      <span className="text-[8px] leading-none opacity-65 self-start ml-0.5">
                        {cap.subLabel}
                      </span>
                    )}

                    <span
                      className={`leading-none font-semibold ${
                        cap.isModifier ? 'text-[10px]' : 'text-xs font-mono-tabular'
                      }`}
                    >
                      {cap.code === 'Space' ? '' : cap.label}
                    </span>

                    {language === 'bn' && keyDef && cap.code !== 'Space' && (
                      <span className="text-[11px] font-semibold leading-tight mt-0.5 truncate max-w-full">
                        {bnLabel}
                      </span>
                    )}

                    {/* Home-row tactile anchor dots on F & J just like Keybr */}
                    {isHomeAnchor && (
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                          isTarget ? 'bg-white' : 'bg-slate-800/80 dark:bg-slate-200/80'
                        }`}
                      />
                    )}

                    {showHeatmap && isLocked && !isTarget && (
                      <Lock className="w-2.5 h-2.5 absolute top-0.5 right-0.5 opacity-40" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Quiet Compact Keyboard Controls Footer */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        {activeKeyDef && (
          <span>
            পরবর্তী কী:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {activeKeyDef.code === 'Space' ? 'Space' : activeKeyDef.en.toUpperCase()}
              {needsShift ? ' (+ Shift)' : ''}
            </strong>{' '}
            · আঙুল: <strong className="text-slate-700 dark:text-slate-300">{activeKeyDef.finger}</strong>
          </span>
        )}

        {language === 'bn' && (
          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setBnLayout('phonetic')}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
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
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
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
          className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
            showHeatmap
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Flame className="w-3 h-3" />
          <span>হিটম্যাপ: {showHeatmap ? 'চালু' : 'বন্ধ'}</span>
        </button>
      </div>
    </div>
  );
};
