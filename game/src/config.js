// MERAPI WARDEN — every tuning number, colour and wave recipe in one place.
// The playfield is a fixed 1280x720 logical caldera; the renderer scales it to
// the window, so no rule below depends on the screen size. The top 84 pixels
// are the HUD band (score, lives, wave); the arena floor sits beneath it.

export const FIELD = { width: 1280, height: 720, hud: 84, margin: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 13,
  hitRadius: 7,
  speed: 318,
  accel: 2400,
  fireInterval: 0.13,
  bulletSpeed: 720,
  bulletRadius: 5,
  dashTime: 0.16,
  dashSpeed: 980,
  dashCooldown: 0.85,
  invulnerable: 2.0,
  grazeRadius: 54,
  magnetRadius: 150,
};

export const LIVES = 3;
export const START_BOMBS = 2;
export const MAX_BOMBS = 5;
export const WEAPON_MAX = 4;
export const MULT_MAX = 9;

/** Enemy kinds: the six ash-spirit kinds plus the shard a splitter sheds and the boss. */
export const KIND_IMP = 0;
export const KIND_MOTH = 1;
export const KIND_SPLITTER = 2;
export const KIND_SHARD = 3;
export const KIND_SNIPER = 4;
export const KIND_DASHER = 5;
export const KIND_BULWARK = 6;
export const KIND_BOSS = 7;

export const ENEMIES = [
  { name: 'Ember Imp', hp: 2, speed: 118, radius: 17, score: 60, color: '#ff7a2f', glow: '#ffb03a' },
  { name: 'Ash Moth', hp: 2, speed: 96, radius: 18, score: 90, color: '#ffb3e2', glow: '#ffd6f2' },
  { name: 'Cinder Splitter', hp: 5, speed: 62, radius: 26, score: 150, color: '#ffb03a', glow: '#ffd23a' },
  { name: 'Cinder Shard', hp: 1, speed: 196, radius: 10, score: 30, color: '#aef4ff', glow: '#d8fbff' },
  { name: 'Smoke Sniper', hp: 4, speed: 74, radius: 20, score: 180, color: '#9fd8ff', glow: '#d8f2ff' },
  { name: 'Magma Dasher', hp: 3, speed: 88, radius: 18, score: 200, color: '#ff3b30', glow: '#ff8a5c' },
  { name: 'Obsidian Bulwark', hp: 16, speed: 40, radius: 32, score: 350, color: '#8a5cff', glow: '#c4a6ff' },
  { name: 'The Ashen Maw', hp: 260, speed: 52, radius: 58, score: 3000, color: '#ff5c1f', glow: '#ffc23a' },
];

/** Pickup kinds dropped by kills: score shards, weapon cores, shields, bombs, rare lives. */
export const PICK_PRISM = 0;
export const PICK_CORE = 1;
export const PICK_SHIELD = 2;
export const PICK_BOMB = 3;
export const PICK_LIFE = 4;

export const PICKUPS = [
  { name: 'Ember Shard', color: '#ffd23a', life: 9 },
  { name: 'Sun Core', color: '#3affc8', life: 11 },
  { name: 'Ward Shield', color: '#4dc3ff', life: 11 },
  { name: 'Blast Charm', color: '#ff5c8a', life: 11 },
  { name: 'Second Breath', color: '#7dff6a', life: 12 },
];

/** Wave modifiers: one joins every third wave from wave 3, announced on the banner. */
export const MOD_NONE = 0;
export const MOD_ASH_STORM = 1;
export const MOD_LAVA_SURGE = 2;
export const MOD_EMBER_RAIN = 3;

export const MODIFIERS = [
  { name: '', line: '' },
  { name: 'ASH STORM', line: 'Ash wind pushes everything sideways' },
  { name: 'LAVA SURGE', line: 'The lava pools swell — keep off the glow' },
  { name: 'EMBER RAIN', line: 'Embers fall where the rings burn' },
];

export const PALETTE = {
  skyTop: '#0a0f26',
  skyBottom: '#1c1033',
  floor: '#141b38',
  floorLine: '#28356a',
  lava: '#ff5c1f',
  lavaHot: '#ffc23a',
  hudInk: '#fff3e0',
  hudDim: '#aebadd',
  accent: '#ffd23a',
  danger: '#ff3b30',
  player: '#ffe9b0',
  playerCore: '#fffdf4',
  bullet: '#ffe98a',
  enemyBullet: '#ff8a5c',
  panel: 'rgba(8,10,28,0.86)',
  panelEdge: '#ffb03a',
};

export const FONT = '"Arial Black", Arial, Helvetica, sans-serif';
export const FONT_BODY = 'Arial, Helvetica, sans-serif';
export const BEST_KEY = 'merapi-warden-best';
export const GAME_TITLE = 'MERAPI WARDEN';
export const GAME_TAGLINE = 'Ring the bell. Bank the chain. Chain ×9.';

/**
 * The caldera bell: the mountain's heart and the game's bank. Kills at a
 * raised multiplier split their payout — the base score lands at once,
 * the multiplier bonus piles into the chain bank, at risk. Touching the
 * bell rings it: the bank pays out and a shockwave rolls through the
 * spirits. A hull breach burns the bank unbanked. The bell then cools
 * for a few seconds before it can ring again.
 */
export const BELL = {
  x: 640, y: 386, r: 36,
  cooldown: 7,
  shockRadius: 310,
  shockDamage: 3,
  bossDamage: 7,
};

/**
 * One trial per wave: a counted objective with a cash bonus, announced
 * under the HUD. Grazes, point-blank kills and phase kills are the three
 * risks the chain already pays for; the trial names one of them as the
 * wave's job. Boss waves always trial grazes — the Maw's curtain is a
 * graze farm for a warden brave enough to thread it.
 */
export function waveTrial(wave) {
  if (wave % 4 === 0) return { kind: 'graze', target: 12, label: 'GRAZE 12' };
  const rotation = [
    { kind: 'graze', target: 10, label: 'GRAZE 10' },
    { kind: 'pointblank', target: 5, label: 'POINT BLANK 5' },
    { kind: 'phase', target: 3, label: 'PHASE KILL 3' },
  ];
  return rotation[(wave - 1) % rotation.length];
}

/** The trial completion bonus: grows with the wave, paid straight to score. */
export function trialBonus(wave) {
  return 500 + 150 * wave;
}

/** One-line control strip shown on the title and the early-wave banner. */
export const CONTROL_LINE = 'WASD move · Mouse aim + hold to fire · SPACE dash · E bomb';

/**
 * The spawn recipe for a wave: a list of {kind, count, delay, gap} groups.
 * Waves 1-12 are hand-tuned so each new spirit arrives with a readable debut;
 * past 12 the recipe keeps growing on the same skeleton. Every 4th wave is a
 * boss wave: the Ashen Maw plus a light escort.
 */
export function waveRecipe(wave) {
  if (wave % 4 === 0) {
    return {
      boss: true,
      groups: [
        { kind: KIND_IMP, count: 4 + wave, delay: 2.2, gap: 0.9 },
        { kind: KIND_MOTH, count: 2 + (wave / 2), delay: 9, gap: 1.1 },
        { kind: KIND_SHARD, count: 6, delay: 16, gap: 0.35 },
      ],
    };
  }
  const t = wave;
  const groups = [
    { kind: KIND_IMP, count: 5 + t * 2, delay: 0.4, gap: Math.max(0.32, 0.85 - t * 0.04) },
  ];
  if (t >= 2) groups.push({ kind: KIND_MOTH, count: 2 + t, delay: 3.5, gap: 0.8 });
  if (t >= 3) groups.push({ kind: KIND_SPLITTER, count: 1 + Math.floor(t / 2), delay: 6, gap: 1.6 });
  if (t >= 5) groups.push({ kind: KIND_SNIPER, count: Math.floor(t / 2), delay: 5, gap: 2.2 });
  if (t >= 6) groups.push({ kind: KIND_DASHER, count: Math.floor(t / 2), delay: 8, gap: 1.8 });
  if (t >= 7) groups.push({ kind: KIND_BULWARK, count: Math.floor(t / 3), delay: 10, gap: 3.2 });
  if (t >= 9) groups.push({ kind: KIND_IMP, count: t, delay: 14, gap: 0.4 });
  if (t >= 10) groups.push({ kind: KIND_MOTH, count: t, delay: 16, gap: 0.55 });
  return { boss: false, groups };
}

/** The modifier in force for a wave: none before wave 3, then a rotation. */
export function waveModifier(wave) {
  if (wave < 3) return MOD_NONE;
  const rotation = [MOD_ASH_STORM, MOD_LAVA_SURGE, MOD_EMBER_RAIN];
  return rotation[(wave - 3) % rotation.length];
}

/** Banner headline for a wave: the boss, or the newest spirit making its debut. */
export function waveHeadline(wave) {
  if (wave % 4 === 0) return 'THE ASHEN MAW RISES';
  if (wave === 2) return 'ASH MOTHS INBOUND';
  if (wave === 3) return 'CINDER SPLITTERS INBOUND';
  if (wave === 5) return 'SMOKE SNIPERS INBOUND';
  if (wave === 6) return 'MAGMA DASHERS INBOUND';
  if (wave === 7) return 'OBSIDIAN BULWARKS INBOUND';
  if (wave === 1) return 'EMBER IMPS INBOUND';
  return 'THE MOUNTAIN PUSHES HARDER';
}

/**
 * The one-line objective under the wave banner: what this wave asks of the
 * warden, in the banner's own voice. A wave that names its job teaches the
 * loop before the first spirit lands.
 */
export function waveObjective(wave) {
  if (wave % 4 === 0) return 'DODGE THE CHARGE — BURN THE MAW DOWN';
  if (wave === 1) return 'HOLD THE CALDERA — CHAIN YOUR FIRST KILLS';
  if (wave === 2) return 'GRAZE THE MOTHS — BUILD THE CHAIN';
  if (wave === 3) return 'SPLITTERS SHED SHARDS — KEEP MOVING';
  if (wave === 5) return 'BREAK THE SNIPERS\' AIM — DASH THE LANES';
  if (wave === 6) return 'DASHERS LUNGE — PHASE THROUGH THEM';
  if (wave === 7) return 'BULWARKS TURN FRONTAL FIRE — FLANK THEM';
  if (wave >= 9) return 'LAVA SURGE — RING THE BELL, CHAIN ×9';
  return 'CHAIN ×9 — POINT-BLANK PAYS DOUBLE';
}

/** Lava pool anchor points on the caldera floor (centre, radius at rest). */
export const LAVA_POOLS = [
  { x: 210, y: 250, r: 38 },
  { x: 1070, y: 250, r: 38 },
  { x: 640, y: 560, r: 44 },
  { x: 210, y: 590, r: 33 },
  { x: 1070, y: 590, r: 33 },
];

/** Fit the fixed logical field inside a window: scale plus centred offsets. */
export function fitView(windowWidth, windowHeight) {
  const scale = Math.min(windowWidth / FIELD.width, windowHeight / FIELD.height);
  return {
    scale,
    x: (windowWidth - FIELD.width * scale) / 2,
    y: (windowHeight - FIELD.height * scale) / 2,
  };
}
