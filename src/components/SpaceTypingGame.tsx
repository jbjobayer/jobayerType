import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Clock,
  Flame,
  Gauge,
  Heart,
  Keyboard,
  Languages,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Shield,
  Sliders,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  computeBestGameScore,
  saveCloudGameScore,
  saveLocalGameHistory,
} from '../services/gameService';
import { isCloudSyncEligible } from '../services/progressService';
import {
  GameDifficulty,
  GameHudSnapshot,
  GameLanguage,
  GameMode,
  GameRunResult,
  GameScoreRecord,
  GameSettings,
  GameStatus,
} from '../types/game';
import {
  playGameDamageSound,
  playGameExplosionSound,
  playGameKeyHitSound,
  playGameKeyMissSound,
  playGameLaserSound,
  playGameLevelUpSound,
  playGameOverSound,
} from '../utils/gameAudio';
import {
  createInitialGameState,
  createStarfield,
  extractHudSnapshot,
  GameEngineState,
  processGameKeyInput,
  releaseLockedTarget,
  renderGameCanvas,
  stepGameFrame,
} from '../utils/gameEngine';
import { formatClock, getTodayDateKey } from '../utils/typingMetrics';
import { GameResultModal } from './GameResultModal';

interface SpaceTypingGameProps {
  user: User | null;
  gameHistory: GameScoreRecord[];
  onRecordCompletedRun: (record: GameScoreRecord) => void;
  initialSoundEnabled: boolean;
  onExitToBestType: () => void;
  onPromptSignIn: () => void;
}

const SPEED_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0.75, label: '0.75x' },
  { value: 1.0, label: '1.0x' },
  { value: 1.25, label: '1.25x' },
  { value: 1.5, label: '1.5x' },
];

const TIME_ATTACK_DURATIONS = [60, 90, 120];

export const SpaceTypingGame: React.FC<SpaceTypingGameProps> = ({
  user,
  gameHistory,
  onRecordCompletedRun,
  initialSoundEnabled,
  onExitToBestType,
  onPromptSignIn,
}) => {
  const [gameStatus, setGameStatus] = useState<GameStatus>('menu');
  const [settings, setSettings] = useState<GameSettings>({
    language: 'en',
    mode: 'classic',
    difficulty: 'normal',
    speedMultiplier: 1.0,
    timeAttackSeconds: 90,
    soundEnabled: initialSoundEnabled,
  });

  const [hud, setHud] = useState<GameHudSnapshot>({
    score: 0,
    level: 1,
    lives: 3,
    maxLives: 3,
    combo: 0,
    wordsTyped: 0,
    enemiesDestroyed: 0,
    accuracy: 100,
    wpm: 0,
    elapsedSeconds: 0,
    remainingSeconds: null,
    lockedEnemyWord: null,
    levelBannerText: null,
  });

  const [runResult, setRunResult] = useState<GameRunResult | null>(null);
  const [composingText, setComposingText] = useState('');
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);

  const arenaContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuStarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameInputRef = useRef<HTMLInputElement | null>(null);

  const engineRef = useRef<GameEngineState | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const lastKeyHandledRef = useRef<number>(0);
  const isComposingRef = useRef<boolean>(false);
  const soundEnabledRef = useRef(settings.soundEnabled);
  const languageRef = useRef(settings.language);
  const gameStatusRef = useRef(gameStatus);

  useEffect(() => {
    soundEnabledRef.current = settings.soundEnabled;
  }, [settings.soundEnabled]);

  useEffect(() => {
    languageRef.current = settings.language;
  }, [settings.language]);

  useEffect(() => {
    gameStatusRef.current = gameStatus;
  }, [gameStatus]);

  const languageBestScore = useMemo(
    () => computeBestGameScore(gameHistory, undefined, settings.language),
    [gameHistory, settings.language]
  );
  const modeBestScore = useMemo(
    () => computeBestGameScore(gameHistory, settings.mode, settings.language),
    [gameHistory, settings.mode, settings.language]
  );

  // Sync canvas dimensions cleanly with ResizeObserver
  const resizeActiveCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = arenaContainerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const cssWidth = Math.max(320, Math.floor(rect.width));
    const cssHeight = Math.max(360, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (engineRef.current) {
      engineRef.current.width = cssWidth;
      engineRef.current.height = cssHeight;
      if (engineRef.current.stars.length === 0) {
        engineRef.current.stars = createStarfield(cssWidth, cssHeight);
      }
    }
  }, []);

  // Gentle animated starfield for Menu backdrop
  useEffect(() => {
    if (gameStatus !== 'menu') return;
    const canvas = menuStarCanvasRef.current;
    if (!canvas) return;

    let animId = 0;
    const updateSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w;
      canvas.height = h;
      return { w, h };
    };

    const dims = updateSize() ?? { w: 900, h: 520 };
    const stars = createStarfield(dims.w, dims.h);
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#04091A';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (const s of stars) {
          s.y += s.speed * 0.45 * dt;
          if (s.y > canvas.height) {
            s.y = -2;
            s.x = Math.random() * canvas.width;
          }
          ctx.globalAlpha = s.alpha;
          ctx.fillStyle = s.layer === 2 ? '#BAE6FD' : '#94A3B8';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    const onResize = () => updateSize();
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, [gameStatus]);

  const finishGameRun = useCallback(
    (finalState: GameEngineState) => {
      if (soundEnabledRef.current) {
        playGameOverSound();
      }

      const snap = extractHudSnapshot(finalState);
      const prevBest = computeBestGameScore(
        gameHistory,
        undefined,
        finalState.settings.language
      );
      const nextBest = Math.max(prevBest, snap.score);
      const isNewBest = snap.score > 0 && snap.score > prevBest;

      const totalSecs = Math.max(1, snap.elapsedSeconds);
      const record: GameScoreRecord = {
        id: `game_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId: user?.uid ?? 'guest',
        language: finalState.settings.language,
        mode: finalState.settings.mode,
        difficulty: finalState.settings.difficulty,
        score: snap.score,
        wordsTyped: snap.wordsTyped,
        enemiesDestroyed: snap.enemiesDestroyed,
        accuracy: snap.accuracy,
        wpm: snap.wpm,
        durationSeconds: totalSecs,
        highestLevel: finalState.highestLevel,
        dateKey: getTodayDateKey(),
        createdAtMs: Date.now(),
        synced: Boolean(user && isCloudSyncEligible(user)),
      };

      const uidKey = user?.uid ?? 'guest';
      saveLocalGameHistory(uidKey, [record, ...gameHistory]);
      onRecordCompletedRun(record);

      if (user && isCloudSyncEligible(user)) {
        saveCloudGameScore(user, record).catch((err) => console.error(err));
      }

      setRunResult({
        language: finalState.settings.language,
        mode: finalState.settings.mode,
        difficulty: finalState.settings.difficulty,
        score: snap.score,
        bestScore: nextBest,
        isNewBest,
        wordsTyped: snap.wordsTyped,
        enemiesDestroyed: snap.enemiesDestroyed,
        accuracy: snap.accuracy,
        wpm: snap.wpm,
        totalSeconds: totalSecs,
        highestLevel: finalState.highestLevel,
        endReason: finalState.endReason,
      });
      setHud(snap);
      setGameStatus('gameover');
    },
    [gameHistory, user, onRecordCompletedRun]
  );

  const focusGameInput = useCallback(() => {
    gameInputRef.current?.focus({ preventScroll: true });
  }, []);

  // Keep hidden Unicode/IME input focused whenever gameplay is active
  useEffect(() => {
    if (gameStatus === 'playing') {
      requestAnimationFrame(() => {
        focusGameInput();
      });
    } else {
      isComposingRef.current = false;
      setComposingText('');
      if (gameInputRef.current) {
        gameInputRef.current.value = '';
      }
    }
  }, [gameStatus, focusGameInput]);

  // Start / Restart game cleanly
  const startOrRestartGame = useCallback(
    (customSettings?: GameSettings) => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const activeSettings = customSettings ?? settings;
      isComposingRef.current = false;
      setComposingText('');
      if (gameInputRef.current) {
        gameInputRef.current.value = '';
      }
      setRunResult(null);
      setGameStatus('playing');

      requestAnimationFrame(() => {
        const container = arenaContainerRef.current;
        const w = container ? Math.max(320, container.clientWidth) : window.innerWidth;
        const h = container ? Math.max(360, container.clientHeight) : window.innerHeight;
        const fresh = createInitialGameState(w, h, activeSettings);
        engineRef.current = fresh;
        setHud(extractHudSnapshot(fresh));
        resizeActiveCanvas();
        lastFrameTimeRef.current = performance.now();
        focusGameInput();
      });
    },
    [settings, resizeActiveCanvas, focusGameInput]
  );

  // Main 60fps Game Loop (active strictly while gameStatus === 'playing')
  useEffect(() => {
    if (gameStatus !== 'playing') {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    resizeActiveCanvas();
    const ro = new ResizeObserver(() => resizeActiveCanvas());
    if (arenaContainerRef.current) {
      ro.observe(arenaContainerRef.current);
    }

    let hudSyncCounter = 0;

    const frame = (now: number) => {
      if (gameStatusRef.current !== 'playing' || !engineRef.current) return;

      const dt = (now - (lastFrameTimeRef.current || now)) / 1000;
      lastFrameTimeRef.current = now;

      const tickEvents = stepGameFrame(engineRef.current, dt);

      if (soundEnabledRef.current) {
        if (tickEvents.playerHit) playGameDamageSound();
        if (tickEvents.leveledUp) playGameLevelUpSound();
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderGameCanvas(ctx, engineRef.current, now);
      }

      if (tickEvents.gameEnded) {
        finishGameRun(engineRef.current);
        return;
      }

      hudSyncCounter += 1;
      if (hudSyncCounter % 3 === 0 || tickEvents.playerHit || tickEvents.leveledUp) {
        setHud(extractHudSnapshot(engineRef.current));
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    lastFrameTimeRef.current = performance.now();
    rafRef.current = window.requestAnimationFrame(frame);

    return () => {
      ro.disconnect();
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [gameStatus, resizeActiveCanvas, finishGameRun]);

  // Keep paused canvas rendered cleanly on screen while frozen
  useEffect(() => {
    if (gameStatus !== 'paused' && gameStatus !== 'gameover') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && engineRef.current) {
      renderGameCanvas(ctx, engineRef.current, performance.now());
    }
  }, [gameStatus]);

  const applyTypedChar = useCallback((char: string) => {
    const engine = engineRef.current;
    if (!engine || gameStatusRef.current !== 'playing') return;

    const res = processGameKeyInput(engine, char);
    if (soundEnabledRef.current) {
      if (!res.matched) {
        playGameKeyMissSound();
      } else if (res.wordCompleted) {
        playGameLaserSound();
        playGameExplosionSound(
          res.enemyKind === 'carrier' || res.enemyKind === 'cruiser'
        );
      } else {
        playGameKeyHitSound();
      }
    }
    setHud(extractHudSnapshot(engine));
  }, []);

  const consumeCommittedText = useCallback(
    (rawText: string) => {
      if (!rawText || gameStatusRef.current !== 'playing') return;
      const normalized = rawText.normalize('NFC');
      for (const ch of Array.from(normalized)) {
        if (/\s/.test(ch)) continue;
        applyTypedChar(ch);
      }
    },
    [applyTypedChar]
  );

  // Global Keyboard listener for Escape / Tab lock + fallback if hidden input lost focus
  useEffect(() => {
    if (gameStatus !== 'playing' && gameStatus !== 'paused') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (gameStatusRef.current === 'playing' && engineRef.current) {
          if (engineRef.current.lockedEnemyId) {
            releaseLockedTarget(engineRef.current);
            setHud(extractHudSnapshot(engineRef.current));
          } else {
            setGameStatus('paused');
          }
        } else if (gameStatusRef.current === 'paused') {
          lastFrameTimeRef.current = performance.now();
          setGameStatus('playing');
        }
        return;
      }

      if (gameStatusRef.current !== 'playing') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        focusGameInput();
        return;
      }

      if (e.isComposing || e.key === 'Process' || e.keyCode === 229) {
        return;
      }

      // If our hidden input already has focus, let onInput / onComposition handle all characters cleanly
      if (document.activeElement === gameInputRef.current) {
        return;
      }

      if (e.key.length === 1) {
        const lang = languageRef.current;
        const matchesLang =
          lang === 'bn' ? /^[\u0980-\u09FF]$/.test(e.key) : /^[a-zA-Z'-]$/.test(e.key);
        if (matchesLang) {
          e.preventDefault();
          lastKeyHandledRef.current = performance.now();
          applyTypedChar(e.key);
          focusGameInput();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameStatus, applyTypedChar, focusGameInput]);

  // Unicode & IME Composition handlers on the always-focused hidden input
  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionUpdate = (e: React.CompositionEvent<HTMLInputElement>) => {
    setComposingText(e.currentTarget.value);
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = false;
    setComposingText('');
    const committed = e.currentTarget.value;
    e.currentTarget.value = '';
    if (committed && gameStatusRef.current === 'playing') {
      lastKeyHandledRef.current = performance.now();
      consumeCommittedText(committed);
    }
  };

  const handleGameInput = (e: React.FormEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const native = e.nativeEvent as InputEvent | undefined;
    const composing = isComposingRef.current || Boolean(native?.isComposing);

    if (composing) {
      setComposingText(el.value);
      return;
    }

    const val = el.value;
    el.value = '';
    setComposingText('');
    if (!val || gameStatusRef.current !== 'playing') return;
    if (performance.now() - lastKeyHandledRef.current < 15) return;

    consumeCommittedText(val);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && arenaContainerRef.current) {
        await arenaContainerRef.current.requestFullscreen();
        setIsBrowserFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsBrowserFullscreen(false);
      }
    } catch {
      // Iframe environments may restrict Fullscreen API; full-viewport layout remains active
    }
  };

  const handleExitFullArena = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setIsBrowserFullscreen(false);
    setGameStatus('menu');
  }, []);

  const handleExitToSite = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setIsBrowserFullscreen(false);
    setGameStatus('menu');
    onExitToBestType();
  }, [onExitToBestType]);

  // --- VIEW 1: GAME MENU ---
  if (gameStatus === 'menu') {
    return (
      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-[#04091A] text-slate-100 shadow-xl">
        {/* Live Ambient Starfield Canvas */}
        <canvas
          ref={menuStarCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-8">
          {/* Top Title & Best Score Strip */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-400">
                <Rocket className="w-4 h-4" />
                <span>BestType Space Shooter</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Space Word Defender
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                মহাকাশ থেকে নেমে আসা শত্রু মহাকাশযানের শব্দগুলো সরাসরি কিবোর্ডে টাইপ করে লেজার ছুঁড়ে ধ্বংস করুন। দ্রুত ও নির্ভুল টাইপিংয়ে লেভেল জিতুন!
              </p>
            </div>

            <div className="flex items-center gap-4 bg-slate-900/80 border border-slate-800 rounded-xl px-5 py-3.5 shrink-0">
              <div>
                <span className="text-xs text-slate-400 block">
                  সর্বোচ্চ স্কোর ({settings.language === 'bn' ? 'বাংলা' : 'English'})
                </span>
                <span className="text-2xl font-bold font-mono-tabular text-amber-400">
                  {languageBestScore.toLocaleString()}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Trophy className="w-5 h-5" />
              </span>
            </div>
          </div>

          {/* Language Selector (English vs Bangla Unicode) */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <Languages className="w-4 h-4" />
                <span>গেমের ভাষা নির্বাচন করুন (Game Language)</span>
              </div>
              <p className="text-xs text-slate-400">
                {settings.language === 'bn'
                  ? 'কম্পিউটার বা ফোনের বাংলা ইউনিকোড কীবোর্ড (Inscript, Avro, Probhat, Bijoy Unicode) দিয়ে সরাসরি টাইপ করুন।'
                  : 'ইংরেজি শব্দ ও দ্রুতগতির স্পেস শুটার টাইপিং চ্যালেঞ্জ।'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
              {(
                [
                  { id: 'en' as GameLanguage, label: 'English' },
                  { id: 'bn' as GameLanguage, label: 'বাংলা (Unicode)' },
                ] as const
              ).map((langOpt) => {
                const active = settings.language === langOpt.id;
                return (
                  <button
                    key={langOpt.id}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, language: langOpt.id }))
                    }
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {langOpt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Game Modes */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-300">গেম মোড নির্বাচন করুন</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    id: 'classic' as GameMode,
                    title: 'Classic Mode',
                    subtitle: 'ধীরে ধীরে গতি ও শত্রু বাড়বে। ৩টি লাইফ নিয়ে সর্বোচ্চ স্কোর গড়ুন।',
                    icon: <Rocket className="w-5 h-5 text-sky-400" />,
                  },
                  {
                    id: 'time-attack' as GameMode,
                    title: 'Time Attack',
                    subtitle: 'নির্দিষ্ট সময়ের মধ্যে যত বেশি সম্ভব শত্রু ধ্বংস করে স্কোর করুন।',
                    icon: <Clock className="w-5 h-5 text-emerald-400" />,
                  },
                  {
                    id: 'survival' as GameMode,
                    title: 'Survival Mode',
                    subtitle: 'ক্রমাগত বাড়তে থাকা গতি ও শত্রুর ঢেউ মোকাবিলা করে টিকে থাকুন।',
                    icon: <Flame className="w-5 h-5 text-amber-400" />,
                  },
                ] as const
              ).map((m) => {
                const selected = settings.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, mode: m.id }))}
                    className={`p-5 rounded-xl border text-left transition-all flex flex-col justify-between gap-3 ${
                      selected
                        ? 'bg-sky-950/60 border-sky-500 shadow-lg shadow-sky-500/10'
                        : 'bg-slate-900/75 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-10 h-10 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-center">
                        {m.icon}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          selected ? 'text-sky-400' : 'text-slate-500'
                        }`}
                      >
                        {selected ? 'নির্বাচিত' : 'বাছাই করুন'}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">{m.title}</h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {m.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Game Settings Controls */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Difficulty */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-sky-400" />
                <span>Difficulty</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-950 border border-slate-800">
                {(['easy', 'normal', 'hard'] as GameDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, difficulty: diff }))}
                    className={`py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                      settings.difficulty === diff
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>

            {/* Game Speed */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                <span>Game Speed</span>
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({ ...s, speedMultiplier: opt.value }))
                    }
                    className={`py-1.5 rounded-md text-xs font-mono-tabular font-semibold transition-colors ${
                      settings.speedMultiplier === opt.value
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Time Attack Duration OR Sound */}
            {settings.mode === 'time-attack' ? (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>সময় (Time Attack)</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-950 border border-slate-800">
                  {TIME_ATTACK_DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({ ...s, timeAttackSeconds: sec }))
                      }
                      className={`py-1.5 rounded-md text-xs font-mono-tabular font-semibold transition-colors ${
                        settings.timeAttackSeconds === sec
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>এই মোডে সর্বোচ্চ</span>
                </span>
                <div className="h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-xs font-mono-tabular">
                  <span className="text-slate-400">Best Score</span>
                  <span className="font-bold text-amber-400">
                    {modeBestScore.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* Sound On / Off */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                <span>Sound Effects</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))
                }
                aria-pressed={settings.soundEnabled}
                className={`w-full h-[38px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-between transition-colors ${
                  settings.soundEnabled
                    ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {settings.soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                  <span>{settings.soundEnabled ? 'Sound On' : 'Sound Off'}</span>
                </span>
                <span className="text-[11px] opacity-80">
                  {settings.soundEnabled ? 'চালু' : 'বন্ধ'}
                </span>
              </button>
            </div>
          </div>

          {/* Start CTA & Guest Status */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-xs text-slate-400">
              {user ? (
                <span>
                  ক্লাউড সিঙ্ক সক্রিয় · আপনার গেম স্কোর প্রোফাইলে সংরক্ষিত হবে
                </span>
              ) : (
                <span>
                  অতিথি হিসেবে খেলতে পারেন · স্কোর ক্লাউডে সংরক্ষণ করতে{' '}
                  <button
                    type="button"
                    onClick={onPromptSignIn}
                    className="text-sky-400 font-semibold underline hover:text-sky-300"
                  >
                    লগইন করুন
                  </button>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => startOrRestartGame()}
              className="h-12 px-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center gap-2.5 shadow-lg shadow-blue-600/30 transition-all hover:-translate-y-0.5 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Start Game</span>
            </button>
          </div>

          {/* Recent Game Scores Table (if any) */}
          {gameHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-400">
                  সাম্প্রতিক গেম রেকর্ড
                </h3>
                <span className="text-xs font-mono-tabular text-slate-500">
                  সর্বশেষ {Math.min(5, gameHistory.length)} টি
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {gameHistory.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="capitalize">
                        {item.language === 'bn' ? 'বাংলা' : 'EN'} · {item.mode}
                      </span>
                      <span>Lv.{item.highestLevel}</span>
                    </div>
                    <p className="text-base font-bold font-mono-tabular text-white">
                      {item.score.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-slate-400">
                      {item.wpm} WPM · {item.accuracy}%
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- VIEW 2: FULL-SCREEN SPACE ARENA (PLAYING / PAUSED / GAMEOVER) ---
  return (
    <div
      ref={arenaContainerRef}
      className="fixed inset-0 z-50 bg-[#020617] text-slate-100 flex flex-col select-none overflow-hidden"
    >
      {/* Always-focused Hidden Input for Full Bengali Unicode IME & Desktop/Mobile Typing */}
      <input
        ref={gameInputRef}
        type="text"
        lang={settings.language}
        aria-label="Game typing input"
        inputMode="text"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onCompositionStart={handleCompositionStart}
        onCompositionUpdate={handleCompositionUpdate}
        onCompositionEnd={handleCompositionEnd}
        onInput={handleGameInput}
        className="fixed top-2 left-2 w-px h-px opacity-0 pointer-events-none"
      />

      {/* Top Non-Obstructive Space HUD */}
      <header className="relative z-20 h-14 px-4 sm:px-6 bg-slate-950/85 border-b border-slate-800/80 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        {/* Left: Brand, Language, Level & Timer */}
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <div className="hidden sm:flex items-center gap-2 font-bold text-sm tracking-tight whitespace-nowrap">
            <Rocket className="w-4 h-4 text-sky-400" />
            <span className="text-white">BestType</span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 text-xs sm:text-sm font-mono-tabular whitespace-nowrap">
            <span className="px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[11px] font-semibold text-sky-300">
              {settings.language === 'bn' ? 'বাংলা' : 'EN'}
            </span>
            <span className="font-bold text-sky-400">
              Level {hud.level}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span
              className={`font-semibold ${
                hud.remainingSeconds !== null && hud.remainingSeconds <= 15
                  ? 'text-red-400'
                  : 'text-slate-300'
              }`}
            >
              {hud.remainingSeconds !== null
                ? formatClock(hud.remainingSeconds)
                : formatClock(hud.elapsedSeconds)}
            </span>
          </div>
        </div>

        {/* Center: Score, Combo & Health Hearts */}
        <div className="flex items-center gap-4 sm:gap-7">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] text-slate-400 hidden sm:inline">Score</span>
            <span className="text-lg sm:text-xl font-bold font-mono-tabular text-white">
              {hud.score.toLocaleString()}
            </span>
            {hud.combo >= 6 && (
              <span className="text-xs font-bold font-mono-tabular text-amber-400 ml-1">
                x{Math.min(4, 1 + Math.floor(hud.combo / 12) * 0.5).toFixed(1)}
              </span>
            )}
          </div>

          <div
            className="flex items-center gap-1.5"
            aria-label={`Lives remaining: ${hud.lives} of ${hud.maxLives}`}
          >
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.maxLives }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`w-4 h-4 transition-colors ${
                    idx < hud.lives
                      ? 'text-rose-500 fill-rose-500'
                      : 'text-slate-700'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-mono-tabular text-slate-400 hidden sm:inline">
              {hud.lives}/{hud.maxLives}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs font-mono-tabular text-slate-400">
            <span>{hud.wpm} WPM</span>
            <span aria-hidden="true">·</span>
            <span>{hud.accuracy}%</span>
          </div>
        </div>

        {/* Right: Sound, Fullscreen, Pause, Restart, Exit */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
              if (gameStatusRef.current === 'playing') {
                focusGameInput();
              }
            }}
            aria-label={settings.soundEnabled ? 'Sound Off' : 'Sound On'}
            title={settings.soundEnabled ? 'Sound On' : 'Sound Off'}
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-sky-400" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              toggleFullscreen();
              if (gameStatusRef.current === 'playing') {
                focusGameInput();
              }
            }}
            aria-label="Fullscreen"
            title="Fullscreen"
            className="hidden sm:inline-flex w-9 h-9 rounded-lg items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            {isBrowserFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          {gameStatus !== 'gameover' && (
            <button
              type="button"
              onClick={() => {
                if (gameStatus === 'playing') {
                  setGameStatus('paused');
                } else {
                  lastFrameTimeRef.current = performance.now();
                  setGameStatus('playing');
                }
              }}
              aria-label={gameStatus === 'paused' ? 'Resume Game' : 'Pause Game'}
              title={gameStatus === 'paused' ? 'Resume Game' : 'Pause Game'}
              className="h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 bg-slate-800/80 hover:bg-slate-700 transition-colors"
            >
              {gameStatus === 'paused' ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span className="hidden sm:inline">Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Pause</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => startOrRestartGame()}
            aria-label="Restart Game"
            title="Restart Game"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExitFullArena}
            aria-label="Exit Game"
            title="Exit Game"
            className="h-9 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-600/20 border border-rose-500/30 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Main Canvas Stage */}
      <div
        className="relative flex-1 w-full overflow-hidden"
        onClick={focusGameInput}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Non-blocking Level Transition Banner */}
        {gameStatus === 'playing' && hud.levelBannerText && (
          <div className="pointer-events-none absolute top-10 inset-x-0 flex justify-center">
            <div className="px-5 py-2 rounded-xl bg-slate-900/85 border border-sky-500/40 text-sky-300 text-sm sm:text-base font-bold font-mono-tabular tracking-wider shadow-lg">
              {hud.levelBannerText}
            </div>
          </div>
        )}

        {/* Quiet IME Composition Buffer Indicator (for Phonetic/Mobile Bangla IMEs) */}
        {gameStatus === 'playing' && composingText && (
          <div className="pointer-events-none absolute bottom-12 inset-x-0 flex justify-center">
            <div className="px-3.5 py-1 rounded-lg bg-slate-900/90 border border-sky-500/50 text-sky-300 text-sm font-semibold shadow-lg">
              {composingText}
            </div>
          </div>
        )}

        {/* Quiet Gameplay Hint & Mobile Virtual Keyboard Trigger */}
        {gameStatus === 'playing' && (
          <div className="absolute bottom-3 inset-x-4 flex items-center justify-between pointer-events-none">
            <span className="text-[11px] text-slate-400/80 hidden sm:inline">
              {settings.language === 'bn'
                ? 'বাংলা ইউনিকোড কীবোর্ডে শব্দ টাইপ করে লেজার ছুঁড়ুন · Esc দিয়ে টার্গেট পরিবর্তন বা Pause করুন'
                : 'শব্দ টাইপ করে লেজার ছুঁড়ুন · Esc দিয়ে টার্গেট পরিবর্তন বা Pause করুন'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                focusGameInput();
              }}
              className="pointer-events-auto md:hidden ml-auto h-10 px-3.5 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg"
            >
              <Keyboard className="w-4 h-4 text-sky-400" />
              <span>Keyboard</span>
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {gameStatus === 'paused' && (
          <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-5 shadow-2xl">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-sky-400">
                  Level {hud.level} · Score {hud.score.toLocaleString()}
                </p>
                <h2 className="text-2xl font-bold text-white">Game Paused</h2>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    lastFrameTimeRef.current = performance.now();
                    setGameStatus('playing');
                  }}
                  className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Resume Game</span>
                </button>

                <button
                  type="button"
                  onClick={() => startOrRestartGame()}
                  className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart Game</span>
                </button>

                <button
                  type="button"
                  onClick={handleExitFullArena}
                  className="w-full h-10 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Game Menu & Settings</span>
                </button>

                <button
                  type="button"
                  onClick={handleExitToSite}
                  className="w-full h-10 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit Game</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over / Result Screen */}
        {gameStatus === 'gameover' && runResult && (
          <div className="absolute inset-0 z-30 bg-slate-950/75 backdrop-blur-xs overflow-y-auto flex items-center justify-center">
            <GameResultModal
              result={runResult}
              onPlayAgain={() => startOrRestartGame()}
              onBackToMenu={handleExitFullArena}
              onExitGame={handleExitToSite}
            />
          </div>
        )}
      </div>
    </div>
  );
};
