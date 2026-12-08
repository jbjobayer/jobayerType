import { pickWordForEnemy } from '../data/gameWords';
import {
  EnemyEntity,
  EnemyShipKind,
  FloatingScoreEntity,
  GameDifficulty,
  GameHudSnapshot,
  GameMode,
  GameSettings,
  LaserBoltEntity,
  ParticleEntity,
  ShockwaveEntity,
  ShootingStarEntity,
  StarEntity,
} from '../types/game';
import { splitGraphemes } from './typingMetrics';

export interface GameEngineState {
  width: number;
  height: number;
  settings: GameSettings;
  score: number;
  level: number;
  highestLevel: number;
  levelWordsCompleted: number;
  levelWordsTarget: number;
  lives: number;
  maxLives: number;
  combo: number;
  wordsTyped: number;
  enemiesDestroyed: number;
  correctKeystrokes: number;
  totalKeystrokes: number;
  elapsedSeconds: number;
  remainingSeconds: number | null;
  spawnTimer: number;
  enemies: EnemyEntity[];
  lockedEnemyId: string | null;
  bolts: LaserBoltEntity[];
  particles: ParticleEntity[];
  shockwaves: ShockwaveEntity[];
  floatingScores: FloatingScoreEntity[];
  stars: StarEntity[];
  shootingStars: ShootingStarEntity[];
  shootingStarTimer: number;
  recentlyUsedWords: string[];
  playerAngle: number;
  playerRecoil: number;
  muzzleFlash: number;
  portalFlash: number;
  damageFlash: number;
  screenShake: number;
  levelBannerText: string | null;
  levelBannerTimer: number;
  ended: boolean;
  endReason: 'lives' | 'timeup';
}

export interface KeyActionEvents {
  matched: boolean;
  lockedNewTarget: boolean;
  wordCompleted: boolean;
  leveledUp: number | null;
  enemyKind?: EnemyShipKind;
}

export interface FrameTickEvents {
  playerHit: boolean;
  leveledUp: number | null;
  gameEnded: boolean;
}

const DIFFICULTY_CONFIG: Record<
  GameDifficulty,
  { speedFactor: number; spawnInterval: number; maxConcurrent: number; lives: number }
> = {
  easy: { speedFactor: 0.78, spawnInterval: 2.3, maxConcurrent: 5, lives: 4 },
  normal: { speedFactor: 1.0, spawnInterval: 1.78, maxConcurrent: 7, lives: 3 },
  hard: { speedFactor: 1.28, spawnInterval: 1.32, maxConcurrent: 9, lives: 3 },
};

export function getTargetWordsForLevel(level: number): number {
  return Math.min(24, 6 + Math.max(1, level) * 2);
}

export function getPortalPosition(state: Pick<GameEngineState, 'width' | 'height'>): {
  x: number;
  y: number;
} {
  // Position the warp portal at the exact top-middle of the arena
  return {
    x: state.width / 2,
    y: 26,
  };
}

function getPlayerPosition(state: Pick<GameEngineState, 'width' | 'height'>): {
  x: number;
  y: number;
} {
  return {
    x: state.width / 2,
    y: Math.max(140, state.height - 72),
  };
}

export function createStarfield(width: number, height: number): StarEntity[] {
  const stars: StarEntity[] = [];
  const count = Math.min(165, Math.max(80, Math.floor((width * height) / 8200)));
  for (let i = 0; i < count; i++) {
    const layer = (i % 3) as 0 | 1 | 2;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: layer === 0 ? 1 : layer === 1 ? 1.55 : 2.2,
      speed: layer === 0 ? 14 : layer === 1 ? 30 : 54,
      alpha: layer === 0 ? 0.35 : layer === 1 ? 0.62 : 0.9,
      layer,
      twinklePhase: Math.random() * Math.PI * 2,
    });
  }
  return stars;
}

export function createInitialGameState(
  width: number,
  height: number,
  settings: GameSettings
): GameEngineState {
  const diff = DIFFICULTY_CONFIG[settings.difficulty];
  const initialLives = settings.mode === 'time-attack' ? 5 : diff.lives;
  const startLevel = Math.max(1, Math.min(15, settings.startLevel || 1));
  const initialTarget = getTargetWordsForLevel(startLevel);

  const state: GameEngineState = {
    width,
    height,
    settings,
    score: 0,
    level: startLevel,
    highestLevel: startLevel,
    levelWordsCompleted: 0,
    levelWordsTarget: initialTarget,
    lives: initialLives,
    maxLives: initialLives,
    combo: 0,
    wordsTyped: 0,
    enemiesDestroyed: 0,
    correctKeystrokes: 0,
    totalKeystrokes: 0,
    elapsedSeconds: 0,
    remainingSeconds:
      settings.mode === 'time-attack' ? settings.timeAttackSeconds : null,
    spawnTimer: 0.45,
    enemies: [],
    lockedEnemyId: null,
    bolts: [],
    particles: [],
    shockwaves: [],
    floatingScores: [],
    stars: createStarfield(width, height),
    shootingStars: [],
    shootingStarTimer: 3.5,
    recentlyUsedWords: [],
    playerAngle: 0,
    playerRecoil: 0,
    muzzleFlash: 0,
    portalFlash: 1,
    damageFlash: 0,
    screenShake: 0,
    levelBannerText: `LEVEL ${startLevel} · TARGET: ${initialTarget} WORDS`,
    levelBannerTimer: 2.1,
    ended: false,
    endReason: 'lives',
  };

  // Spawn 2 initial enemies emerging cleanly downward from the top-middle portal
  spawnEnemy(state, { initialOffsetY: 36, laneBias: -0.28 });
  spawnEnemy(state, { initialOffsetY: 0, laneBias: 0.28 });
  return state;
}

function getModeTitle(mode: GameMode): string {
  if (mode === 'time-attack') return 'Time Attack';
  if (mode === 'survival') return 'Survival';
  return 'Classic';
}

function chooseShipKindAndTier(
  level: number,
  difficulty: GameDifficulty
): { kind: EnemyShipKind; tier: 1 | 2 | 3 | 4; speedBias: number; points: number } {
  const roll = Math.random();
  const hardBoost = difficulty === 'hard' ? 0.15 : difficulty === 'easy' ? -0.12 : 0;

  if (level >= 4 && roll + hardBoost > 0.86) {
    return { kind: 'carrier', tier: 4, speedBias: 0.68, points: 260 };
  }
  if (level >= 2 && roll + hardBoost > 0.62) {
    return { kind: 'cruiser', tier: 3, speedBias: 0.84, points: 170 };
  }
  if (roll + hardBoost > 0.34 || level >= 3) {
    return { kind: 'interceptor', tier: 2, speedBias: 1.0, points: 120 };
  }
  return { kind: 'scout', tier: 1, speedBias: 1.16, points: 80 };
}

export function spawnEnemy(
  state: GameEngineState,
  options?: { initialOffsetY?: number; laneBias?: number }
): void {
  const diff = DIFFICULTY_CONFIG[state.settings.difficulty];
  const lang = state.settings.language;
  const usedFirstLetters = new Set(
    state.enemies
      .map((e) => {
        const first = Array.from(e.word.normalize('NFC'))[0] ?? '';
        return lang === 'en' ? first.toLowerCase() : first;
      })
      .filter(Boolean)
  );
  const recentSet = new Set(state.recentlyUsedWords.slice(-24));

  const { kind, tier, speedBias, points } = chooseShipKindAndTier(
    state.level,
    state.settings.difficulty
  );

  const word = pickWordForEnemy(tier, usedFirstLetters, recentSet, lang).normalize('NFC');
  state.recentlyUsedWords.push(word);
  if (state.recentlyUsedWords.length > 40) {
    state.recentlyUsedWords.shift();
  }

  const portal = getPortalPosition(state);
  const safeMargin = Math.min(130, Math.max(76, state.width * 0.11));
  const usableWidth = Math.max(120, state.width - safeMargin * 2);

  // Assign a well-spaced horizontal destination lane so words fanning out from center never overlap
  let targetLaneX =
    options?.laneBias !== undefined
      ? portal.x + options.laneBias * (usableWidth * 0.5)
      : safeMargin + Math.random() * usableWidth;

  if (options?.laneBias === undefined) {
    let bestCandidate = targetLaneX;
    let bestMinDist = -1;
    for (let attempt = 0; attempt < 9; attempt++) {
      const candidate = safeMargin + Math.random() * usableWidth;
      const nearby = state.enemies.filter((e) => Math.abs(e.y - portal.y) < 190);
      const minDist =
        nearby.length === 0
          ? 999
          : Math.min(...nearby.map((e) => Math.abs(e.baseX - candidate)));
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestCandidate = candidate;
      }
      if (minDist >= 115) break;
    }
    targetLaneX = Math.min(state.width - safeMargin, Math.max(safeMargin, bestCandidate));
  }

  const langSpeedFactor = lang === 'bn' ? 0.85 : 1.0;
  const levelBoost =
    state.settings.mode === 'survival'
      ? 1 + (state.level - 1) * 0.14 + state.elapsedSeconds * 0.004
      : 1 + (state.level - 1) * 0.11;

  const basePxPerSec =
    34 *
    diff.speedFactor *
    state.settings.speedMultiplier *
    levelBoost *
    speedBias *
    langSpeedFactor;

  const targetVy = Math.min(175, Math.max(20, basePxPerSec));
  const startY = portal.y + (options?.initialOffsetY ?? 0);
  const startX = portal.x + (Math.random() - 0.5) * 10;

  // Portal warp ripple & emission particles
  state.portalFlash = 1;
  const accent = getShipAccentColor(kind);
  state.shockwaves.push({
    x: portal.x,
    y: portal.y,
    radius: 8,
    maxRadius: 46,
    alpha: 0.72,
    color: accent,
  });

  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.5;
    const spd = 38 + Math.random() * 65;
    state.particles.push({
      x: portal.x,
      y: portal.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      radius: 1.5 + Math.random() * 1.4,
      alpha: 0.85,
      decay: 2.1,
      color: accent,
    });
  }

  state.enemies.push({
    id: `en_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    word,
    typedLength: 0,
    kind,
    x: startX,
    y: startY,
    originX: portal.x,
    originY: portal.y,
    vx: 0,
    vy: targetVy,
    baseX: targetLaneX,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: kind === 'scout' ? 14 : kind === 'interceptor' ? 9 : 4,
    hitFlash: 0,
    pulsePhase: Math.random() * Math.PI * 2,
    spawnProgress: options?.initialOffsetY ? 0.55 : 0.02,
    points,
  });
}

function createExplosion(
  state: GameEngineState,
  enemy: EnemyEntity,
  color: string,
  count: number
): void {
  state.shockwaves.push({
    x: enemy.x,
    y: enemy.y,
    radius: 6,
    maxRadius: enemy.kind === 'carrier' ? 76 : enemy.kind === 'cruiser' ? 58 : 44,
    alpha: 0.95,
    color,
  });

  if (enemy.kind === 'carrier' || enemy.kind === 'cruiser') {
    state.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      radius: 3,
      maxRadius: 42,
      alpha: 0.75,
      color: '#FFFFFF',
    });
  }

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const speed = 60 + Math.random() * 210;
    state.particles.push({
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1.5 + Math.random() * 2.8,
      alpha: 1,
      decay: 1.2 + Math.random() * 1.05,
      color: i % 3 === 0 ? '#FFFFFF' : color,
    });
  }
}

export function getShipAccentColor(kind: EnemyShipKind): string {
  if (kind === 'scout') return '#34D399';
  if (kind === 'interceptor') return '#38BDF8';
  if (kind === 'cruiser') return '#FBBF24';
  return '#FB7185';
}

export function processGameKeyInput(
  state: GameEngineState,
  rawKey: string
): KeyActionEvents {
  if (state.ended || !rawKey) {
    return { matched: false, lockedNewTarget: false, wordCompleted: false, leveledUp: null };
  }

  const lang = state.settings.language;
  const char = lang === 'en' ? rawKey.toLowerCase() : rawKey.normalize('NFC');
  const isValidKey =
    lang === 'bn'
      ? /^[\u0980-\u09FF]$/.test(char)
      : /^[a-z'-]$/.test(char);

  if (!isValidKey) {
    return { matched: false, lockedNewTarget: false, wordCompleted: false, leveledUp: null };
  }

  state.totalKeystrokes += 1;
  const playerPos = getPlayerPosition(state);

  let lockedEnemy = state.lockedEnemyId
    ? state.enemies.find((e) => e.id === state.lockedEnemyId)
    : undefined;

  let lockedNewTarget = false;

  if (!lockedEnemy) {
    // Prefer closest threat (highest y) whose word starts with char
    const candidates = state.enemies
      .filter((e) => {
        const first = Array.from(e.word.normalize('NFC'))[0] ?? '';
        const normalizedFirst = lang === 'en' ? first.toLowerCase() : first;
        return normalizedFirst === char;
      })
      .sort((a, b) => b.y - a.y);

    if (candidates.length === 0) {
      state.combo = 0;
      return { matched: false, lockedNewTarget: false, wordCompleted: false, leveledUp: null };
    }

    lockedEnemy = candidates[0];
    state.lockedEnemyId = lockedEnemy.id;
    lockedNewTarget = true;
  }

  const wordChars = Array.from(lockedEnemy.word.normalize('NFC'));
  const expectedRaw = wordChars[lockedEnemy.typedLength] ?? '';
  const expectedChar = lang === 'en' ? expectedRaw.toLowerCase() : expectedRaw;

  if (expectedChar !== char) {
    lockedEnemy.hitFlash = 1;
    state.combo = 0;
    return { matched: false, lockedNewTarget, wordCompleted: false, leveledUp: null };
  }

  // Matched character!
  state.correctKeystrokes += 1;
  lockedEnemy.typedLength += 1;
  state.playerRecoil = 1;
  state.muzzleFlash = 1;

  const dx = lockedEnemy.x - playerPos.x;
  const dy = lockedEnemy.y - playerPos.y;
  state.playerAngle = Math.atan2(dx, -dy);

  const color = getShipAccentColor(lockedEnemy.kind);
  const completed = lockedEnemy.typedLength >= wordChars.length;

  state.bolts.push({
    id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    startX: playerPos.x + Math.sin(state.playerAngle) * 22,
    startY: playerPos.y - Math.cos(state.playerAngle) * 22,
    targetX: lockedEnemy.x,
    targetY: lockedEnemy.y,
    progress: 0,
    color: completed ? '#38BDF8' : color,
    isFinisher: completed,
  });

  if (completed) {
    const destroyedKind = lockedEnemy.kind;
    state.wordsTyped += 1;
    state.enemiesDestroyed += 1;
    state.levelWordsCompleted += 1;
    state.combo += 1;

    const multiplier = Math.min(4, 1 + Math.floor(state.combo / 12) * 0.5);
    const earned = Math.round(
      (lockedEnemy.points + wordChars.length * 10) * multiplier
    );
    state.score += earned;

    if (destroyedKind === 'carrier' || destroyedKind === 'cruiser') {
      state.screenShake = Math.max(state.screenShake, destroyedKind === 'carrier' ? 5.5 : 3.2);
    }

    createExplosion(
      state,
      lockedEnemy,
      color,
      destroyedKind === 'carrier' ? 36 : destroyedKind === 'cruiser' ? 26 : 18
    );

    const scoreLabel =
      multiplier > 1 ? `+${earned} · x${multiplier.toFixed(1)}` : `+${earned}`;
    state.floatingScores.push({
      x: lockedEnemy.x,
      y: lockedEnemy.y - 14,
      text: scoreLabel,
      alpha: 1,
      color,
    });

    state.enemies = state.enemies.filter((e) => e.id !== lockedEnemy!.id);
    state.lockedEnemyId = null;

    // Check explicit Word-Target Level Progression!
    let leveledUp: number | null = null;
    if (state.levelWordsCompleted >= state.levelWordsTarget) {
      const clearBonus = state.level * 100;
      state.score += clearBonus;
      state.level += 1;
      state.highestLevel = Math.max(state.highestLevel, state.level);
      state.levelWordsCompleted = 0;
      state.levelWordsTarget = getTargetWordsForLevel(state.level);
      state.levelBannerText = `LEVEL ${state.level} · TARGET: ${state.levelWordsTarget} WORDS`;
      state.levelBannerTimer = 2.25;
      leveledUp = state.level;

      // Celebratory EMP pulse from player ship + bonus popup
      state.shockwaves.push({
        x: playerPos.x,
        y: playerPos.y,
        radius: 16,
        maxRadius: Math.min(state.width * 0.45, 280),
        alpha: 0.78,
        color: '#38BDF8',
      });
      state.floatingScores.push({
        x: playerPos.x,
        y: playerPos.y - 46,
        text: `LEVEL CLEAR +${clearBonus}`,
        alpha: 1.1,
        color: '#FBBF24',
      });

      // Gently nudge remaining enemies slightly back upward to celebrate clearing the wave
      for (const e of state.enemies) {
        e.y = Math.max(getPortalPosition(state).y + 20, e.y - 26);
      }
    }

    return {
      matched: true,
      lockedNewTarget,
      wordCompleted: true,
      leveledUp,
      enemyKind: destroyedKind,
    };
  }

  return {
    matched: true,
    lockedNewTarget,
    wordCompleted: false,
    leveledUp: null,
  };
}

export function releaseLockedTarget(state: GameEngineState): void {
  if (!state.lockedEnemyId) return;
  const locked = state.enemies.find((e) => e.id === state.lockedEnemyId);
  if (locked) {
    locked.typedLength = 0;
  }
  state.lockedEnemyId = null;
}

export function stepGameFrame(
  state: GameEngineState,
  dt: number
): FrameTickEvents {
  const safeDt = Math.min(0.08, Math.max(0.001, dt));
  const events: FrameTickEvents = {
    playerHit: false,
    leveledUp: null,
    gameEnded: false,
  };

  if (state.ended) return events;

  // Update background parallax starfield
  for (const s of state.stars) {
    s.y += s.speed * safeDt;
    s.twinklePhase += safeDt * (1.8 + s.layer);
    if (s.y > state.height + 4) {
      s.y = -4;
      s.x = Math.random() * state.width;
    }
  }

  // Occasional shooting star streaks
  state.shootingStarTimer -= safeDt;
  if (state.shootingStarTimer <= 0) {
    state.shootingStarTimer = 2.8 + Math.random() * 4.2;
    const fromLeft = Math.random() > 0.5;
    state.shootingStars.push({
      x: fromLeft ? Math.random() * state.width * 0.45 : state.width * (0.55 + Math.random() * 0.45),
      y: Math.random() * state.height * 0.35,
      vx: (fromLeft ? 1 : -1) * (360 + Math.random() * 220),
      vy: 150 + Math.random() * 140,
      length: 55 + Math.random() * 55,
      alpha: 0.9,
    });
  }

  state.shootingStars = state.shootingStars
    .map((ss) => ({
      ...ss,
      x: ss.x + ss.vx * safeDt,
      y: ss.y + ss.vy * safeDt,
      alpha: ss.alpha - safeDt * 1.15,
    }))
    .filter((ss) => ss.alpha > 0.03);

  state.elapsedSeconds += safeDt;
  if (state.remainingSeconds !== null) {
    state.remainingSeconds = Math.max(0, state.remainingSeconds - safeDt);
    if (state.remainingSeconds <= 0) {
      state.ended = true;
      state.endReason = 'timeup';
      events.gameEnded = true;
      return events;
    }
  }

  if (state.levelBannerTimer > 0) {
    state.levelBannerTimer = Math.max(0, state.levelBannerTimer - safeDt);
    if (state.levelBannerTimer === 0) {
      state.levelBannerText = null;
    }
  }

  state.playerRecoil = Math.max(0, state.playerRecoil - safeDt * 6);
  state.muzzleFlash = Math.max(0, state.muzzleFlash - safeDt * 11);
  state.portalFlash = Math.max(0, state.portalFlash - safeDt * 2.8);
  state.damageFlash = Math.max(0, state.damageFlash - safeDt * 2.5);
  state.screenShake = Math.max(0, state.screenShake - safeDt * 22);

  // Enemy spawning from center warp portal
  const diff = DIFFICULTY_CONFIG[state.settings.difficulty];
  const dynamicMaxConcurrent = Math.min(
    14,
    diff.maxConcurrent + Math.floor((state.level - 1) * 0.7)
  );
  const dynamicInterval = Math.max(
    0.62,
    (diff.spawnInterval / state.settings.speedMultiplier) *
      Math.pow(0.93, state.level - 1)
  );

  state.spawnTimer -= safeDt;
  if (state.spawnTimer <= 0 && state.enemies.length < dynamicMaxConcurrent) {
    spawnEnemy(state);
    state.spawnTimer = dynamicInterval;
  } else if (state.enemies.length === 0) {
    spawnEnemy(state);
    state.spawnTimer = dynamicInterval * 0.65;
  }

  // Move enemies outward from center warp portal & glide down toward defense shield
  const playerPos = getPlayerPosition(state);
  const breachY = playerPos.y - 30;
  const survivingEnemies: EnemyEntity[] = [];

  for (const enemy of state.enemies) {
    enemy.spawnProgress = Math.min(1, enemy.spawnProgress + safeDt * 1.55);
    enemy.swayPhase += safeDt * 1.8;
    enemy.pulsePhase += safeDt * 4;
    enemy.hitFlash = Math.max(0, enemy.hitFlash - safeDt * 4.5);

    // Emerge smoothly downward from the exact top-middle portal and fan into assigned lane
    const emergenceFactor = 0.5 + 0.5 * enemy.spawnProgress;
    enemy.y += enemy.vy * emergenceFactor * safeDt;

    const targetX = enemy.baseX + Math.sin(enemy.swayPhase) * enemy.swayAmp;
    const clampedTargetX = Math.min(state.width - 68, Math.max(68, targetX));
    // Smoothly spread outward from top-middle to non-overlapping horizontal lane
    enemy.x += (clampedTargetX - enemy.x) * (1 - Math.exp(-2.6 * safeDt));

    if (enemy.y >= breachY) {
      events.playerHit = true;
      state.lives = Math.max(0, state.lives - 1);
      state.combo = 0;
      state.damageFlash = 1;
      state.screenShake = 9;
      if (state.lockedEnemyId === enemy.id) {
        state.lockedEnemyId = null;
      }
      createExplosion(state, enemy, '#EF4444', 22);
      if (state.lives <= 0) {
        state.ended = true;
        state.endReason = 'lives';
        events.gameEnded = true;
      }
    } else {
      survivingEnemies.push(enemy);
    }
  }
  state.enemies = survivingEnemies;

  // Update bolts
  state.bolts = state.bolts
    .map((b) => ({ ...b, progress: b.progress + safeDt * (b.isFinisher ? 9 : 12.5) }))
    .filter((b) => b.progress < 1);

  // Update particles
  state.particles = state.particles
    .map((p) => ({
      ...p,
      x: p.x + p.vx * safeDt,
      y: p.y + p.vy * safeDt,
      vx: p.vx * 0.96,
      vy: p.vy * 0.96,
      alpha: p.alpha - p.decay * safeDt,
    }))
    .filter((p) => p.alpha > 0.02);

  // Update shockwaves
  state.shockwaves = state.shockwaves
    .map((sw) => ({
      ...sw,
      radius: sw.radius + (sw.maxRadius - sw.radius) * Math.min(1, safeDt * 8),
      alpha: sw.alpha - safeDt * 2.2,
    }))
    .filter((sw) => sw.alpha > 0.02);

  // Update floating scores
  state.floatingScores = state.floatingScores
    .map((fs) => ({
      ...fs,
      y: fs.y - safeDt * 34,
      alpha: fs.alpha - safeDt * 1.25,
    }))
    .filter((fs) => fs.alpha > 0.02);

  return events;
}

export function extractHudSnapshot(state: GameEngineState): GameHudSnapshot {
  const accuracy =
    state.totalKeystrokes > 0
      ? Number(((state.correctKeystrokes / state.totalKeystrokes) * 100).toFixed(1))
      : 100;
  const elapsedMin = Math.max(state.elapsedSeconds, 1) / 60;
  const wpm =
    state.correctKeystrokes > 0
      ? Math.min(400, Math.round((state.correctKeystrokes / 5) / elapsedMin))
      : 0;
  const lockedEnemy = state.lockedEnemyId
    ? state.enemies.find((e) => e.id === state.lockedEnemyId)
    : undefined;

  return {
    score: state.score,
    level: state.level,
    levelWordsCompleted: state.levelWordsCompleted,
    levelWordsTarget: state.levelWordsTarget,
    lives: state.lives,
    maxLives: state.maxLives,
    combo: state.combo,
    wordsTyped: state.wordsTyped,
    enemiesDestroyed: state.enemiesDestroyed,
    accuracy,
    wpm,
    elapsedSeconds: Math.floor(state.elapsedSeconds),
    remainingSeconds:
      state.remainingSeconds !== null ? Math.ceil(state.remainingSeconds) : null,
    lockedEnemyWord: lockedEnemy ? lockedEnemy.word : null,
    lockedEnemyTypedLength: lockedEnemy ? lockedEnemy.typedLength : 0,
    lockedEnemyKind: lockedEnemy ? lockedEnemy.kind : null,
    levelBannerText: state.levelBannerText,
  };
}

// --- High-DPI Procedural 2D Canvas Renderer ---

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  state: GameEngineState,
  nowMs: number
): void {
  const { width, height } = state;
  ctx.save();

  if (state.screenShake > 0.2) {
    const sx = (Math.random() - 0.5) * state.screenShake * 1.4;
    const sy = (Math.random() - 0.5) * state.screenShake * 1.4;
    ctx.translate(sx, sy);
  }

  // 1. Deep Space Cosmic Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#020617');
  bgGrad.addColorStop(0.45, '#060D22');
  bgGrad.addColorStop(1, '#0A1633');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const portal = getPortalPosition(state);

  // Subtle nebula clouds framing the central portal & sides
  const portalNebula = ctx.createRadialGradient(
    portal.x,
    portal.y,
    12,
    portal.x,
    portal.y,
    Math.min(width, height) * 0.45
  );
  portalNebula.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  portalNebula.addColorStop(0.45, 'rgba(79, 70, 229, 0.08)');
  portalNebula.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = portalNebula;
  ctx.fillRect(0, 0, width, height);

  const sideNebula = ctx.createRadialGradient(
    width * 0.82,
    height * 0.68,
    15,
    width * 0.82,
    height * 0.68,
    width * 0.4
  );
  sideNebula.addColorStop(0, 'rgba(16, 185, 129, 0.06)');
  sideNebula.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = sideNebula;
  ctx.fillRect(0, 0, width, height);

  // 2. Parallax Twinkling Starfield + Shooting Stars
  for (const s of state.stars) {
    const twinkle = 0.78 + Math.sin(s.twinklePhase) * 0.22;
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillStyle = s.layer === 2 ? '#E0F2FE' : s.layer === 1 ? '#CBD5E1' : '#64748B';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const ss of state.shootingStars) {
    const mag = Math.hypot(ss.vx, ss.vy) || 1;
    const tx = ss.x - (ss.vx / mag) * ss.length;
    const ty = ss.y - (ss.vy / mag) * ss.length;
    const grad = ctx.createLinearGradient(tx, ty, ss.x, ss.y);
    grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
    grad.addColorStop(1, `rgba(224, 242, 254, ${ss.alpha})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(ss.x, ss.y);
    ctx.stroke();
  }

  // 3. Central Warp Vortex Portal (where words emerge from the center!)
  drawCentralWarpPortal(ctx, portal.x, portal.y, state.portalFlash, nowMs);

  const playerPos = getPlayerPosition(state);
  const defenseY = playerPos.y - 30;

  // 4. Curved Planetary Defense Shield Perimeter
  ctx.save();
  ctx.strokeStyle =
    state.damageFlash > 0.1
      ? `rgba(239, 68, 68, ${0.45 + state.damageFlash * 0.5})`
      : 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = state.damageFlash > 0.1 ? 2.2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(20, defenseY + 18);
  ctx.quadraticCurveTo(width / 2, defenseY - 22, width - 20, defenseY + 18);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(20, defenseY + 18);
  ctx.quadraticCurveTo(width / 2, defenseY - 22, width - 20, defenseY + 18);
  ctx.stroke();
  ctx.restore();

  // 5. Warp Emergence Guide Trails (subtle glowing tether while exiting center portal)
  for (const enemy of state.enemies) {
    if (enemy.spawnProgress < 0.92) {
      const trailAlpha = (1 - enemy.spawnProgress / 0.92) * 0.32;
      ctx.save();
      ctx.strokeStyle = getShipAccentColor(enemy.kind);
      ctx.globalAlpha = trailAlpha;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(portal.x, portal.y);
      ctx.lineTo(enemy.x, enemy.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Active Target Lock Laser Sight Line
  const lockedEnemy = state.lockedEnemyId
    ? state.enemies.find((e) => e.id === state.lockedEnemyId)
    : undefined;
  if (lockedEnemy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -(nowMs * 0.04);
    ctx.beginPath();
    ctx.moveTo(playerPos.x + Math.sin(state.playerAngle) * 20, playerPos.y - Math.cos(state.playerAngle) * 20);
    ctx.lineTo(lockedEnemy.x, lockedEnemy.y + 8);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Laser Bolts
  for (const bolt of state.bolts) {
    const cx = bolt.startX + (bolt.targetX - bolt.startX) * bolt.progress;
    const cy = bolt.startY + (bolt.targetY - bolt.startY) * bolt.progress;
    const tx = bolt.startX + (bolt.targetX - bolt.startX) * Math.max(0, bolt.progress - 0.28);
    const ty = bolt.startY + (bolt.targetY - bolt.startY) * Math.max(0, bolt.progress - 0.28);

    ctx.save();
    ctx.strokeStyle = bolt.color;
    ctx.lineWidth = bolt.isFinisher ? 4.5 : 2.6;
    ctx.shadowColor = bolt.color;
    ctx.shadowBlur = bolt.isFinisher ? 16 : 9;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = bolt.isFinisher ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.restore();
  }

  // 8. Shockwaves & Explosion Particles
  for (const sw of state.shockwaves) {
    ctx.save();
    ctx.globalAlpha = sw.alpha;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9. Enemy Ships & Target Word Plates (draw locked target on top for zero occlusion)
  const orderedEnemies = [...state.enemies].sort((a, b) => {
    if (a.id === state.lockedEnemyId) return 1;
    if (b.id === state.lockedEnemyId) return -1;
    return a.y - b.y;
  });

  for (const enemy of orderedEnemies) {
    const isLocked = enemy.id === state.lockedEnemyId;
    const inDanger = defenseY - enemy.y < 115;
    drawEnemyShip(ctx, enemy, isLocked, inDanger, nowMs);
  }

  for (const enemy of orderedEnemies) {
    const isLocked = enemy.id === state.lockedEnemyId;
    const inDanger = defenseY - enemy.y < 115;
    drawEnemyWordLabel(ctx, enemy, isLocked, inDanger, width);
  }

  // 10. Player Starfighter at bottom center
  drawPlayerShip(
    ctx,
    playerPos.x,
    playerPos.y,
    state.playerAngle,
    state.playerRecoil,
    state.muzzleFlash,
    state.combo >= 10,
    nowMs
  );

  // 11. Floating Score & Level Popups
  for (const fs of state.floatingScores) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, fs.alpha));
    ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = fs.color;
    ctx.fillText(fs.text, fs.x, fs.y);
    ctx.restore();
  }

  // 12. Red damage vignette pulse when hit
  if (state.damageFlash > 0.02) {
    ctx.fillStyle = `rgba(220, 38, 38, ${state.damageFlash * 0.22})`;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

function drawCentralWarpPortal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  portalFlash: number,
  nowMs: number
): void {
  ctx.save();
  ctx.translate(x, y);

  const pulse = 1 + Math.sin(nowMs * 0.004) * 0.06 + portalFlash * 0.14;

  // Outer energy bloom
  const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 56 * pulse);
  halo.addColorStop(0, `rgba(56, 189, 248, ${0.34 + portalFlash * 0.22})`);
  halo.addColorStop(0.55, 'rgba(99, 102, 241, 0.14)');
  halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Outer counter-rotating ring
  ctx.save();
  ctx.rotate(nowMs * 0.0012);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 30 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner spinning vortex ring
  ctx.save();
  ctx.rotate(-nowMs * 0.0024);
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 19 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Bright core singularity
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = portalFlash > 0.2 ? '#E0F2FE' : '#38BDF8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#E0F2FE';
  ctx.globalAlpha = 0.75 + portalFlash * 0.25;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayerShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  recoil: number,
  muzzleFlash: number,
  overdrive: boolean,
  nowMs: number
): void {
  ctx.save();
  ctx.translate(x, y + recoil * 4.5);
  ctx.rotate(angle);

  // Overdrive subtle wing aura at 10+ combo
  if (overdrive) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Main thruster exhaust flame
  const flicker = 0.8 + Math.sin(nowMs * 0.032) * 0.25;
  const flameGrad = ctx.createLinearGradient(0, 14, 0, 14 + (overdrive ? 28 : 22) * flicker);
  flameGrad.addColorStop(0, overdrive ? '#FDE68A' : '#93C5FD');
  flameGrad.addColorStop(0.45, overdrive ? '#F59E0B' : '#38BDF8');
  flameGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(-7, 14);
  ctx.lineTo(0, 14 + (overdrive ? 28 : 22) * flicker);
  ctx.lineTo(7, 14);
  ctx.closePath();
  ctx.fill();

  // Muzzle flash burst when firing
  if (muzzleFlash > 0.08) {
    ctx.save();
    ctx.globalAlpha = muzzleFlash;
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(0, -26, 5 + muzzleFlash * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Outer swept wings
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = overdrive ? '#FBBF24' : '#60A5FA';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(24, 14);
  ctx.lineTo(10, 10);
  ctx.lineTo(7, 16);
  ctx.lineTo(-7, 16);
  ctx.lineTo(-10, 10);
  ctx.lineTo(-24, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wingtip cannon pods
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(-20, 6, 2.5, 7);
  ctx.fillRect(17.5, 6, 2.5, 7);

  // Inner metallic fuselage
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(8, 8);
  ctx.lineTo(0, 12);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();

  // Glowing Cockpit Canopy
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.ellipse(0, -4, 3.6, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawEnemyShip(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  isLocked: boolean,
  inDanger: boolean,
  nowMs: number
): void {
  const accent = getShipAccentColor(enemy.kind);
  const scale = 0.32 + 0.68 * Math.min(1, enemy.spawnProgress);

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.scale(scale, scale);

  // Target Lock-on Corner Brackets + Rotating Ring
  if (isLocked) {
    const r = enemy.kind === 'carrier' ? 30 : enemy.kind === 'cruiser' ? 24 : 20;
    const rot = nowMs * 0.003;

    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4 crisp tactical corner brackets
    const b = r + 5;
    const arm = 7;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(-b, -b + arm);
    ctx.lineTo(-b, -b);
    ctx.lineTo(-b + arm, -b);
    // Top-right
    ctx.moveTo(b - arm, -b);
    ctx.lineTo(b, -b);
    ctx.lineTo(b, -b + arm);
    // Bottom-right
    ctx.moveTo(b, b - arm);
    ctx.lineTo(b, b);
    ctx.lineTo(b - arm, b);
    // Bottom-left
    ctx.moveTo(-b + arm, b);
    ctx.lineTo(-b, b);
    ctx.lineTo(-b, b - arm);
    ctx.stroke();
  } else if (inDanger) {
    const warnAlpha = 0.45 + Math.sin(nowMs * 0.012) * 0.35;
    ctx.strokeStyle = `rgba(244, 63, 94, ${warnAlpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Top thruster glow
  const glow = 0.65 + Math.sin(enemy.pulsePhase) * 0.25;
  ctx.fillStyle = accent;
  ctx.globalAlpha = glow * 0.55;
  ctx.beginPath();
  ctx.arc(0, -14, enemy.kind === 'carrier' ? 7 : 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = enemy.hitFlash > 0.2 ? '#7F1D1D' : '#1E293B';
  ctx.strokeStyle = enemy.hitFlash > 0.2 ? '#EF4444' : inDanger ? '#FB7185' : accent;
  ctx.lineWidth = isLocked ? 2.2 : 1.5;

  if (enemy.kind === 'scout') {
    ctx.beginPath();
    ctx.moveTo(0, 15);
    ctx.lineTo(12, -10);
    ctx.lineTo(0, -5);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (enemy.kind === 'interceptor') {
    ctx.beginPath();
    ctx.moveTo(0, 17);
    ctx.lineTo(6, 2);
    ctx.lineTo(17, -6);
    ctx.lineTo(10, -14);
    ctx.lineTo(0, -8);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-17, -6);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (enemy.kind === 'cruiser') {
    ctx.beginPath();
    ctx.moveTo(0, 19);
    ctx.lineTo(11, 8);
    ctx.lineTo(19, -4);
    ctx.lineTo(14, -15);
    ctx.lineTo(-14, -15);
    ctx.lineTo(-19, -4);
    ctx.lineTo(-11, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Carrier flagship
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(14, 12);
    ctx.lineTo(25, -2);
    ctx.lineTo(20, -17);
    ctx.lineTo(6, -13);
    ctx.lineTo(0, -20);
    ctx.lineTo(-6, -13);
    ctx.lineTo(-20, -17);
    ctx.lineTo(-25, -2);
    ctx.lineTo(-14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Core dot
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 2, enemy.kind === 'carrier' ? 4.5 : 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawEnemyWordLabel(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  isLocked: boolean,
  inDanger: boolean,
  canvasWidth: number
): void {
  const isBangla = /[\u0980-\u09FF]/.test(enemy.word);
  const fontSize = isBangla ? (isLocked ? 16.5 : 15) : isLocked ? 15.5 : 14;
  ctx.font = isBangla
    ? `600 ${fontSize}px "Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif`
    : `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;

  // Group into Unicode graphemes so partially typed Bangla vowel signs/conjuncts never show dotted circles
  const normalizedWord = enemy.word.normalize('NFC');
  const totalCodePoints = Array.from(normalizedWord).length || 1;
  const graphemes = splitGraphemes(normalizedWord);
  let cpCursor = 0;
  let completedPrefix = '';
  let activePartialGrapheme = '';
  let remainingSuffix = '';

  for (const g of graphemes) {
    const gLen = Array.from(g).length;
    const gEnd = cpCursor + gLen;
    if (enemy.typedLength >= gEnd) {
      completedPrefix += g;
    } else if (enemy.typedLength > cpCursor) {
      activePartialGrapheme += g;
    } else {
      remainingSuffix += g;
    }
    cpCursor = gEnd;
  }

  const matchedW = completedPrefix ? ctx.measureText(completedPrefix).width : 0;
  const partialW = activePartialGrapheme ? ctx.measureText(activePartialGrapheme).width : 0;
  const remainingW = remainingSuffix ? ctx.measureText(remainingSuffix).width : 0;
  const totalWidth = matchedW + partialW + remainingW;

  const targetGlyphWidth = isLocked ? 12 : 0;
  const padX = isBangla ? 11 : 10;
  const boxW = totalWidth + padX * 2 + targetGlyphWidth;
  const boxH = isBangla ? 31 : 27;

  const halfW = boxW / 2;
  const labelCenterX = Math.min(
    canvasWidth - halfW - 10,
    Math.max(halfW + 10, enemy.x)
  );
  const labelTopY = enemy.y + 23;
  const accent = getShipAccentColor(enemy.kind);
  const fadeAlpha = Math.min(1, 0.45 + enemy.spawnProgress * 0.55);

  ctx.save();
  ctx.globalAlpha = fadeAlpha;

  // Target Plate Surface
  ctx.fillStyle = isLocked
    ? 'rgba(10, 20, 42, 0.96)'
    : 'rgba(7, 13, 28, 0.88)';
  ctx.strokeStyle =
    enemy.hitFlash > 0.2
      ? '#EF4444'
      : isLocked
        ? '#38BDF8'
        : inDanger
          ? '#FB7185'
          : 'rgba(148, 163, 184, 0.36)';
  ctx.lineWidth = isLocked ? 1.8 : 1;

  const rx = labelCenterX - halfW;
  const ry = labelTopY;
  const r = 7;
  ctx.beginPath();
  ctx.roundRect(rx, ry, boxW, boxH, r);
  ctx.fill();
  ctx.stroke();

  // Tiny progress underline on locked or partially typed targets
  if (isLocked || enemy.typedLength > 0) {
    const pct = Math.min(1, enemy.typedLength / totalCodePoints);
    const barW = Math.max(0, (boxW - 8) * pct);
    ctx.fillStyle = 'rgba(51, 65, 85, 0.7)';
    ctx.fillRect(rx + 4, ry + boxH - 3, boxW - 8, 2);
    if (barW > 0) {
      ctx.fillStyle = '#34D399';
      ctx.fillRect(rx + 4, ry + boxH - 3, barW, 2);
    }
  }

  // Target crosshair icon on locked word plate
  let textOffset = 0;
  if (isLocked) {
    const cx = rx + padX + 3;
    const cy = ry + boxH / 2 - 0.5;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.3, 0, Math.PI * 2);
    ctx.fill();
    textOffset = 12;
  } else {
    // Subtle colored tier indicator pip on left border
    ctx.fillStyle = accent;
    ctx.fillRect(rx + 1.5, ry + 6, 2, boxH - 12);
  }

  // Draw matched graphemes (emerald), active Bangla partial (sky), remaining (crisp white)
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const textStartX = rx + padX + textOffset;
  const textY = ry + boxH / 2 + (isBangla ? -0.5 : 0);

  let drawX = textStartX;
  if (completedPrefix) {
    ctx.fillStyle = '#34D399';
    ctx.fillText(completedPrefix, drawX, textY);
    drawX += matchedW;
  }
  if (activePartialGrapheme) {
    ctx.fillStyle = enemy.hitFlash > 0.2 ? '#FCA5A5' : '#38BDF8';
    ctx.fillText(activePartialGrapheme, drawX, textY);
    drawX += partialW;
  }
  if (remainingSuffix) {
    ctx.fillStyle = enemy.hitFlash > 0.2 ? '#FCA5A5' : '#F8FAFC';
    ctx.fillText(remainingSuffix, drawX, textY);
  }

  ctx.restore();
}
