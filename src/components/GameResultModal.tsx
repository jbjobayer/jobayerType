import React from 'react';
import {
  Award,
  Clock,
  Crosshair,
  Flame,
  Gauge,
  LogOut,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { GameRunResult } from '../types/game';
import { formatClock } from '../utils/typingMetrics';

interface GameResultModalProps {
  result: GameRunResult;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
  onExitGame: () => void;
}

export const GameResultModal: React.FC<GameResultModalProps> = ({
  result,
  onPlayAgain,
  onBackToMenu,
  onExitGame,
}) => {
  const languageLabel = result.language === 'bn' ? 'বাংলা (Unicode)' : 'English';

  const modeLabel =
    result.mode === 'time-attack'
      ? 'Time Attack'
      : result.mode === 'survival'
        ? 'Survival Mode'
        : 'Classic Mode';

  const difficultyLabel =
    result.difficulty === 'easy'
      ? 'Easy'
      : result.difficulty === 'hard'
        ? 'Hard'
        : 'Normal';

  return (
    <div className="relative z-10 w-full max-w-2xl mx-auto px-4 py-6">
      <div className="bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl p-6 sm:p-8 text-slate-100 space-y-6 backdrop-blur-md">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="text-xs font-medium text-sky-400">
              {languageLabel} · {modeLabel} · {difficultyLabel} ·{' '}
              {result.endReason === 'timeup' ? 'সময় সমাপ্ত' : 'মিশন সমাপ্ত'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
              {result.endReason === 'timeup' ? 'Time Up!' : 'Game Over'}
            </h2>
          </div>

          {result.isNewBest ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>নতুন Best Score!</span>
            </div>
          ) : (
            <div className="text-right">
              <span className="text-xs text-slate-400 block">Best Score</span>
              <span className="text-lg font-bold font-mono-tabular text-amber-400">
                {result.bestScore.toLocaleString()}
              </span>
            </div>
          )}
        </div>

        {/* Hero Final Score & Best Score */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-sky-950/45 border border-sky-700/50 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-medium text-sky-300 block">Final Score</span>
              <span className="text-4xl font-bold font-mono-tabular text-white mt-1 block">
                {result.score.toLocaleString()}
              </span>
            </div>
            <span className="w-11 h-11 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </span>
          </div>

          <div className="p-5 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-medium text-slate-400 block">Best Score</span>
              <span className="text-4xl font-bold font-mono-tabular text-amber-400 mt-1 block">
                {result.bestScore.toLocaleString()}
              </span>
            </div>
            <span className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </span>
          </div>
        </div>

        {/* Detailed 6 Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-sky-400" />
              <span>WPM</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-white">{result.wpm}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-emerald-400" />
              <span>Accuracy</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-emerald-400">
              {result.accuracy}%
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-indigo-400" />
              <span>Enemies Destroyed</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-white">
              {result.enemiesDestroyed}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>Total Words Typed</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-white">
              {result.wordsTyped}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-300" />
              <span>Total Time</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-white">
              {formatClock(result.totalSeconds)}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-1">
            <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Highest Level</span>
            </span>
            <p className="text-2xl font-bold font-mono-tabular text-white">
              Level {result.highestLevel}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToMenu}
              className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>মোড ও সেটিংস</span>
            </button>
            <button
              type="button"
              onClick={onExitGame}
              className="h-10 px-4 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit Game</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onPlayAgain}
            className="h-11 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg shadow-blue-600/25 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
};
