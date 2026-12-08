export type GameLanguage = 'en' | 'bn';
export type GameMode = 'classic' | 'time-attack' | 'survival';
export type GameDifficulty = 'easy' | 'normal' | 'hard';
export type GameStatus = 'menu' | 'playing' | 'paused' | 'gameover';
export type EnemyShipKind = 'scout' | 'interceptor' | 'cruiser' | 'carrier';

export interface GameSettings {
  language: GameLanguage;
  mode: GameMode;
  difficulty: GameDifficulty;
  speedMultiplier: number; // 0.75 | 1.0 | 1.25 | 1.5
  timeAttackSeconds: number; // 60 | 90 | 120
  startLevel: number; // 1 | 2 | 3 | 5
  soundEnabled: boolean;
}

export interface EnemyEntity {
  id: string;
  word: string;
  typedLength: number;
  kind: EnemyShipKind;
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  baseX: number;
  swayPhase: number;
  swayAmp: number;
  hitFlash: number; // 0..1 brief red pulse on wrong key
  pulsePhase: number;
  spawnProgress: number; // 0..1 smooth emergence from central warp portal
  points: number;
}

export interface LaserBoltEntity {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number; // 0..1
  color: string;
  isFinisher: boolean;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  decay: number;
  color: string;
}

export interface ShockwaveEntity {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface FloatingScoreEntity {
  x: number;
  y: number;
  text: string;
  alpha: number;
  color: string;
}

export interface StarEntity {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
  layer: 0 | 1 | 2;
  twinklePhase: number;
}

export interface ShootingStarEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
}

export interface GameHudSnapshot {
  score: number;
  level: number;
  levelWordsCompleted: number;
  levelWordsTarget: number;
  lives: number;
  maxLives: number;
  combo: number;
  wordsTyped: number;
  enemiesDestroyed: number;
  accuracy: number;
  wpm: number;
  elapsedSeconds: number;
  remainingSeconds: number | null;
  lockedEnemyWord: string | null;
  lockedEnemyTypedLength: number;
  lockedEnemyKind: EnemyShipKind | null;
  levelBannerText: string | null;
}

export interface GameRunResult {
  language: GameLanguage;
  mode: GameMode;
  difficulty: GameDifficulty;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  wordsTyped: number;
  enemiesDestroyed: number;
  accuracy: number;
  wpm: number;
  totalSeconds: number;
  highestLevel: number;
  endReason: 'lives' | 'timeup';
}

export interface GameScoreRecord {
  id: string;
  userId: string;
  language: GameLanguage;
  mode: GameMode;
  difficulty: GameDifficulty;
  score: number;
  wordsTyped: number;
  enemiesDestroyed: number;
  accuracy: number;
  wpm: number;
  durationSeconds: number;
  highestLevel: number;
  dateKey: string;
  createdAtMs: number;
  synced?: boolean;
}
