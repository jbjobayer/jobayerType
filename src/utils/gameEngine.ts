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
  recentlyUsedWords: string[];
  playerAngle: number;
  playerRecoil: number;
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
  normal: { speedFactor: 1.0, spawnInterval: 1.75, maxConcurrent: 7, lives: 3 },
  hard: { speedFactor: 1.28, spawnInterval: 1.32, maxConcurrent: 9, lives: 3 },
};

export function createStarfield(width: number, height: number): StarEntity[] {
  const stars: StarEntity[] = [];
  const count = Math.min(140, Math.max(70, Math.floor((width * height) / 9500)));
  for (let i = 0; i < count; i++) {
    const layer = (i % 3) as 0 | 1 | 2;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: layer === 0 ? 1 : layer === 1 ? 1.5 : 2.1,
      speed: layer === 0 ? 14 : layer === 1 ? 30 : 54,
      alpha: layer === 0 ? 0.35 : layer === 1 ? 0.6 : 0.88,
      layer,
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
  const initialLives =
    settings.mode === 'time-attack' ? 5 : diff.lives;

  const state: GameEngineState = {
    width,
    height,
    settings,
    score: 0,
    level: 1,
    highestLevel: 1,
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
    spawnTimer: 0.35,
    enemies: [],
    lockedEnemyId: null,
    bolts: [],
    particles: [],
    shockwaves: [],
    floatingScores: [],
    stars: createStarfield(width, height),
    recentlyUsedWords: [],
    playerAngle: 0,
    playerRecoil: 0,
    damageFlash: 0,
    screenShake: 0,
    levelBannerText: `LEVEL 1 · ${getModeTitle(settings.mode).toUpperCase()}`,
    levelBannerTimer: 1.8,
    ended: false,
    endReason: 'lives',
  };

  // Spawn 2 initial scouts right away so gameplay starts immediately
  spawnEnemy(state);
  spawnEnemy(state, -85);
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

  if (level >= 4 && roll + hardBoost > 0.88) {
    return { kind: 'carrier', tier: 4, speedBias: 0.68, points: 260 };
  }
  if (level >= 2 && roll + hardBoost > 0.65) {
    return { kind: 'cruiser', tier: 3, speedBias: 0.84, points: 170 };
  }
  if (roll + hardBoost > 0.35 || level >= 3) {
    return { kind: 'interceptor', tier: 2, speedBias: 1.0, points: 120 };
  }
  return { kind: 'scout', tier: 1, speedBias: 1.18, points: 80 };
}

export function spawnEnemy(state: GameEngineState, customY?: number): void {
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

  const safeMargin = Math.min(120, Math.max(74, state.width * 0.12));
  const usableWidth = Math.max(120, state.width - safeMargin * 2);

  // Pick horizontal slot avoiding close overlap with recently spawned ships
  let chosenX = safeMargin + Math.random() * usableWidth;
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = safeMargin + Math.random() * usableWidth;
    const tooClose = state.enemies.some(
      (e) => e.y < 140 && Math.abs(e.x - candidate) < 98
    );
    if (!tooClose) {
      chosenX = candidate;
      break;
    }
  }

  // Base downward velocity scales smoothly with level, mode, difficulty, and user Speed setting
  // Slightly gentler velocity in Bangla mode to balance conjunct / multi-keystroke typing
  const langSpeedFactor = lang === 'bn' ? 0.86 : 1.0;
  const levelBoost =
    state.settings.mode === 'survival'
      ? 1 + (state.level - 1) * 0.14 + state.elapsedSeconds * 0.004
      : 1 + (state.level - 1) * 0.11;

  const basePxPerSec =
    36 *
    diff.speedFactor *
    state.settings.speedMultiplier *
    levelBoost *
    speedBias *
    langSpeedFactor;

  state.enemies.push({
    id: `en_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    word,
    typedLength: 0,
    kind,
    x: chosenX,
    y: customY ?? -28,
    vx: 0,
    vy: Math.min(185, Math.max(20, basePxPerSec)),
    baseX: chosenX,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: kind === 'scout' ? 14 : kind === 'interceptor' ? 9 : 4,
    hitFlash: 0,
    pulsePhase: Math.random() * Math.PI * 2,
    points,
  });
}

function getPlayerPosition(state: GameEngineState): { x: number; y: number } {
  return {
    x: state.width / 2,
    y: Math.max(120, state.height - 64),
  };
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
    maxRadius: enemy.kind === 'carrier' ? 68 : enemy.kind === 'cruiser' ? 54 : 42,
    alpha: 0.9,
    color,
  });

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 55 + Math.random() * 190;
    state.particles.push({
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1.5 + Math.random() * 2.8,
      alpha: 1,
      decay: 1.25 + Math.random() * 1.1,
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
    return { matched: false, lockedNewTarget: false, wordCompleted: false };
  }

  const lang = state.settings.language;
  const char = lang === 'en' ? rawKey.toLowerCase() : rawKey.normalize('NFC');
  const isValidKey =
    lang === 'bn'
      ? /^[\u0980-\u09FF]$/.test(char)
      : /^[a-z'-]$/.test(char);

  if (!isValidKey) {
    return { matched: false, lockedNewTarget: false, wordCompleted: false };
  }

  state.totalKeystrokes += 1;
  const playerPos = getPlayerPosition(state);

  let lockedEnemy = state.lockedEnemyId
    ? state.enemies.find((e) => e.id === state.lockedEnemyId)
    : undefined;

  let lockedNewTarget = false;

  if (!lockedEnemy) {
    // Choose the lowest (closest to player) enemy whose word starts with char
    const candidates = state.enemies
      .filter((e) => {
        const first = Array.from(e.word.normalize('NFC'))[0] ?? '';
        const normalizedFirst = lang === 'en' ? first.toLowerCase() : first;
        return normalizedFirst === char;
      })
      .sort((a, b) => b.y - a.y);

    if (candidates.length === 0) {
      state.combo = 0;
      return { matched: false, lockedNewTarget: false, wordCompleted: false };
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
    return { matched: false, lockedNewTarget, wordCompleted: false };
  }

  // Matched character!
  state.correctKeystrokes += 1;
  lockedEnemy.typedLength += 1;
  state.playerRecoil = 1;

  const dx = lockedEnemy.x - playerPos.x;
  const dy = lockedEnemy.y - playerPos.y;
  state.playerAngle = Math.atan2(dx, -dy);

  const color = getShipAccentColor(lockedEnemy.kind);
  const completed = lockedEnemy.typedLength >= wordChars.length;

  state.bolts.push({
    id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    startX: playerPos.x + Math.sin(state.playerAngle) * 20,
    startY: playerPos.y - Math.cos(state.playerAngle) * 20,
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
    state.combo += 1;

    const multiplier = Math.min(4, 1 + Math.floor(state.combo / 12) * 0.5);
    const earned = Math.round(
      (lockedEnemy.points + wordChars.length * 10) * multiplier
    );
    state.score += earned;

    createExplosion(
      state,
      lockedEnemy,
      color,
      destroyedKind === 'carrier' ? 32 : destroyedKind === 'cruiser' ? 24 : 18
    );

    state.floatingScores.push({
      x: lockedEnemy.x,
      y: lockedEnemy.y - 12,
      text: `+${earned}`,
      alpha: 1,
      color,
    });

    state.enemies = state.enemies.filter((e) => e.id !== lockedEnemy!.id);
    state.lockedEnemyId = null;

    return {
      matched: true,
      lockedNewTarget,
      wordCompleted: true,
      enemyKind: destroyedKind,
    };
  }

  return {
    matched: true,
    lockedNewTarget,
    wordCompleted: false,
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

  // Update background starfield
  for (const s of state.stars) {
    s.y += s.speed * safeDt;
    if (s.y > state.height + 4) {
      s.y = -4;
      s.x = Math.random() * state.width;
    }
  }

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

  // Level progression check
  const nextLevel =
    state.settings.mode === 'survival'
      ? 1 + Math.floor(state.elapsedSeconds / 16) + Math.floor(state.enemiesDestroyed / 12)
      : 1 + Math.floor(state.enemiesDestroyed / 8);

  if (nextLevel > state.level) {
    state.level = nextLevel;
    state.highestLevel = Math.max(state.highestLevel, nextLevel);
    state.levelBannerText = `LEVEL ${nextLevel}`;
    state.levelBannerTimer = 1.65;
    events.leveledUp = nextLevel;
  }

  if (state.levelBannerTimer > 0) {
    state.levelBannerTimer = Math.max(0, state.levelBannerTimer - safeDt);
    if (state.levelBannerTimer === 0) {
      state.levelBannerText = null;
    }
  }

  state.playerRecoil = Math.max(0, state.playerRecoil - safeDt * 6);
  state.damageFlash = Math.max(0, state.damageFlash - safeDt * 2.5);
  state.screenShake = Math.max(0, state.screenShake - safeDt * 22);

  // Enemy spawning
  const diff = DIFFICULTY_CONFIG[state.settings.difficulty];
  const dynamicMaxConcurrent = Math.min(
    14,
    diff.maxConcurrent + Math.floor((state.level - 1) * 0.7)
  );
  const dynamicInterval = Math.max(
    0.58,
    (diff.spawnInterval / state.settings.speedMultiplier) *
      Math.pow(0.93, state.level - 1)
  );

  state.spawnTimer -= safeDt;
  if (state.spawnTimer <= 0 && state.enemies.length < dynamicMaxConcurrent) {
    spawnEnemy(state);
    state.spawnTimer = dynamicInterval;
  } else if (state.enemies.length === 0) {
    spawnEnemy(state);
    state.spawnTimer = dynamicInterval * 0.7;
  }

  // Move enemies and check defense line breach
  const playerPos = getPlayerPosition(state);
  const breachY = playerPos.y - 26;
  const survivingEnemies: EnemyEntity[] = [];

  for (const enemy of state.enemies) {
    enemy.y += enemy.vy * safeDt;
    enemy.swayPhase += safeDt * 1.8;
    enemy.pulsePhase += safeDt * 4;
    enemy.hitFlash = Math.max(0, enemy.hitFlash - safeDt * 4.5);

    const targetX = enemy.baseX + Math.sin(enemy.swayPhase) * enemy.swayAmp;
    enemy.x = Math.min(state.width - 62, Math.max(62, targetX));

    if (enemy.y >= breachY) {
      events.playerHit = true;
      state.lives = Math.max(0, state.lives - 1);
      state.combo = 0;
      state.damageFlash = 1;
      state.screenShake = 9;
      if (state.lockedEnemyId === enemy.id) {
        state.lockedEnemyId = null;
      }
      createExplosion(state, enemy, '#EF4444', 20);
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
    .map((b) => ({ ...b, progress: b.progress + safeDt * (b.isFinisher ? 9 : 12) }))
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
      alpha: sw.alpha - safeDt * 2.4,
    }))
    .filter((sw) => sw.alpha > 0.02);

  // Update floating scores
  state.floatingScores = state.floatingScores
    .map((fs) => ({
      ...fs,
      y: fs.y - safeDt * 34,
      alpha: fs.alpha - safeDt * 1.3,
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

  // 1. Deep Dark Galaxy Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#020617');
  bgGrad.addColorStop(0.55, '#070F24');
  bgGrad.addColorStop(1, '#0B1530');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle nebula wash
  const nebula1 = ctx.createRadialGradient(
    width * 0.22,
    height * 0.28,
    20,
    width * 0.22,
    height * 0.28,
    width * 0.45
  );
  nebula1.addColorStop(0, 'rgba(37, 99, 235, 0.11)');
  nebula1.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = nebula1;
  ctx.fillRect(0, 0, width, height);

  const nebula2 = ctx.createRadialGradient(
    width * 0.78,
    height * 0.62,
    15,
    width * 0.78,
    height * 0.62,
    width * 0.42
  );
  nebula2.addColorStop(0, 'rgba(99, 102, 241, 0.09)');
  nebula2.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, width, height);

  // 2. Parallax Starfield
  for (const s of state.stars) {
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.layer === 2 ? '#DBEAFE' : '#94A3B8';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const playerPos = getPlayerPosition(state);

  // Subtle defense perimeter line above player ship
  ctx.strokeStyle =
    state.damageFlash > 0.1
      ? `rgba(239, 68, 68, ${0.35 + state.damageFlash * 0.45})`
      : 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(24, playerPos.y - 26);
  ctx.lineTo(width - 24, playerPos.y - 26);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. Targeting laser sight line to currently locked enemy
  const lockedEnemy = state.lockedEnemyId
    ? state.enemies.find((e) => e.id === state.lockedEnemyId)
    : undefined;
  if (lockedEnemy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(playerPos.x, playerPos.y - 16);
    ctx.lineTo(lockedEnemy.x, lockedEnemy.y + 10);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Laser Bolts
  for (const bolt of state.bolts) {
    const cx = bolt.startX + (bolt.targetX - bolt.startX) * bolt.progress;
    const cy = bolt.startY + (bolt.targetY - bolt.startY) * bolt.progress;
    const tx = bolt.startX + (bolt.targetX - bolt.startX) * Math.max(0, bolt.progress - 0.25);
    const ty = bolt.startY + (bolt.targetY - bolt.startY) * Math.max(0, bolt.progress - 0.25);

    ctx.save();
    ctx.strokeStyle = bolt.color;
    ctx.lineWidth = bolt.isFinisher ? 4 : 2.5;
    ctx.shadowColor = bolt.color;
    ctx.shadowBlur = bolt.isFinisher ? 14 : 8;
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

  // 5. Shockwaves & Explosion Particles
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

  // 6. Enemy Ships & Word Plates (draw non-locked first, locked on top for clarity!)
  const orderedEnemies = [...state.enemies].sort((a, b) => {
    if (a.id === state.lockedEnemyId) return 1;
    if (b.id === state.lockedEnemyId) return -1;
    return a.y - b.y;
  });

  for (const enemy of orderedEnemies) {
    const isLocked = enemy.id === state.lockedEnemyId;
    drawEnemyShip(ctx, enemy, isLocked, nowMs);
  }

  for (const enemy of orderedEnemies) {
    const isLocked = enemy.id === state.lockedEnemyId;
    drawEnemyWordLabel(ctx, enemy, isLocked, width);
  }

  // 7. Player Spaceship at bottom center
  drawPlayerShip(ctx, playerPos.x, playerPos.y, state.playerAngle, state.playerRecoil, nowMs);

  // 8. Floating Score Popups
  for (const fs of state.floatingScores) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, fs.alpha);
    ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = fs.color;
    ctx.fillText(fs.text, fs.x, fs.y);
    ctx.restore();
  }

  // 9. Red damage vignette pulse when hit
  if (state.damageFlash > 0.02) {
    ctx.fillStyle = `rgba(220, 38, 38, ${state.damageFlash * 0.2})`;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

function drawPlayerShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  recoil: number,
  nowMs: number
): void {
  ctx.save();
  ctx.translate(x, y + recoil * 4);
  ctx.rotate(angle);

  // Thruster exhaust flame
  const flicker = 0.8 + Math.sin(nowMs * 0.03) * 0.25;
  const flameGrad = ctx.createLinearGradient(0, 14, 0, 14 + 20 * flicker);
  flameGrad.addColorStop(0, '#60A5FA');
  flameGrad.addColorStop(0.5, '#38BDF8');
  flameGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(-7, 14);
  ctx.lineTo(0, 14 + 22 * flicker);
  ctx.lineTo(7, 14);
  ctx.closePath();
  ctx.fill();

  // Outer wings
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#60A5FA';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(22, 14);
  ctx.lineTo(9, 10);
  ctx.lineTo(6, 16);
  ctx.lineTo(-6, 16);
  ctx.lineTo(-9, 10);
  ctx.lineTo(-22, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner metallic fuselage
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(0, -24);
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
  nowMs: number
): void {
  const accent = getShipAccentColor(enemy.kind);
  ctx.save();
  ctx.translate(enemy.x, enemy.y);

  // Target lock reticle ring
  if (isLocked) {
    const rot = nowMs * 0.003;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    const r = enemy.kind === 'carrier' ? 28 : enemy.kind === 'cruiser' ? 23 : 19;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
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
  ctx.strokeStyle = enemy.hitFlash > 0.2 ? '#EF4444' : accent;
  ctx.lineWidth = isLocked ? 2.1 : 1.5;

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
  canvasWidth: number
): void {
  const isBangla = /[\u0980-\u09FF]/.test(enemy.word);
  const fontSize = isBangla ? (isLocked ? 16 : 15) : isLocked ? 15 : 14;
  ctx.font = isBangla
    ? `600 ${fontSize}px "Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif`
    : `600 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;

  // Group into Unicode graphemes so partially typed Bangla vowel signs/conjuncts never show dotted circles
  const graphemes = splitGraphemes(enemy.word.normalize('NFC'));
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

  const padX = isBangla ? 11 : 9;
  const boxW = totalWidth + padX * 2;
  const boxH = isBangla ? 29 : 26;

  // Keep label strictly within horizontal screen boundaries
  const halfW = boxW / 2;
  const labelCenterX = Math.min(
    canvasWidth - halfW - 10,
    Math.max(halfW + 10, enemy.x)
  );
  const labelTopY = enemy.y + 22;

  ctx.save();

  // Subtle dark plate behind word for crisp legibility over stars
  ctx.fillStyle = isLocked
    ? 'rgba(15, 23, 42, 0.94)'
    : 'rgba(9, 14, 28, 0.84)';
  ctx.strokeStyle =
    enemy.hitFlash > 0.2
      ? '#EF4444'
      : isLocked
        ? '#38BDF8'
        : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = isLocked ? 1.5 : 1;

  const rx = labelCenterX - halfW;
  const ry = labelTopY;
  const r = 6;
  ctx.beginPath();
  ctx.roundRect(rx, ry, boxW, boxH, r);
  ctx.fill();
  ctx.stroke();

  // Draw fully matched graphemes in emerald, partially typed conjunct/kar grapheme in sky cyan, remaining in crisp white
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const textStartX = rx + padX;
  const textY = ry + boxH / 2 + (isBangla ? 0 : 0.5);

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
