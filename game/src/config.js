// Tuning constants for VOID BLOOM: field size, ship handling, weapons,
// enemy stats, wave pacing and scoring. One place to balance the game.

export const FIELD = { width: 960, height: 600 };
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 11,
  speed: 265, // px/s
  accel: 2400, // px/s^2 toward the input direction
  friction: 6.5, // velocity damping per second
  lives: 3,
  invulnTime: 2.2, // seconds of grace after a hit
  dashSpeed: 640,
  dashTime: 0.16,
  dashCooldown: 1.1,
  fireInterval: 0.13,
  bulletSpeed: 560,
  bulletLife: 1.1,
};

export const WEAPONS = [
  { name: 'SEED GUN', streams: [0], interval: 0.13, speed: 560, pierce: 0 },
  { name: 'TWIN BLOOM', streams: [-0.055, 0.055], interval: 0.12, speed: 580, pierce: 0 },
  { name: 'TRIPLE BLOOM', streams: [-0.13, 0, 0.13], interval: 0.115, speed: 600, pierce: 0 },
  { name: 'LANCE BLOOM', streams: [-0.09, 0, 0.09], interval: 0.105, speed: 680, pierce: 3 },
];

export const ENEMIES = {
  drifter: { hp: 1, radius: 13, speed: 104, score: 50, color: '#ff4d8d' },
  weaver: { hp: 2, radius: 12, speed: 124, score: 80, color: '#3fd9ff' },
  splitter: { hp: 3, radius: 17, speed: 66, score: 120, color: '#9dff57' },
  mite: { hp: 1, radius: 8, speed: 162, score: 30, color: '#c6ff8a' },
  lancer: { hp: 3, radius: 13, speed: 96, score: 150, color: '#ff9f43' },
  bulwark: { hp: 14, radius: 24, speed: 34, score: 300, color: '#b388ff' },
  warden: { hp: 90, radius: 38, speed: 46, score: 2000, color: '#ff5d73' },
};

export const SCORE = {
  comboMax: 8,
  comboWindow: 3.0, // seconds before the multiplier starts to fall
  grazeBonus: 25, // a bullet or enemy passing within grazeRadius, once each
  grazeRadius: 30,
  waveClearBonus: 250,
};

// Golden elites: rare tougher variants of the regular kinds. They are
// worth chasing — quadruple score and a guaranteed pickup — and the
// gold ring makes them readable in a crowd.
export const ELITE = {
  chance: 0.09, // per spawn, wardens and mites excluded
  hpMul: 3,
  radiusMul: 1.25,
  scoreMul: 4,
  speedMul: 0.92,
  color: '#ffd166',
};

// Kill streaks and the Bloom Surge they charge: chain kills without a
// 2.5 s gap to climb the callouts, and every 25 kills the surge fires
// — four seconds of double-rate fire that also pulls pickups in.
export const STREAK = {
  window: 2.5, // seconds between kills before the streak resets
  callouts: [
    { at: 10, label: 'SPORE STREAK', bonus: 100 },
    { at: 20, label: 'BLOOM RAMPAGE', bonus: 250 },
    { at: 35, label: 'VOID ONSLAUGHT', bonus: 500 },
    { at: 50, label: 'UNSTOPPABLE BLOOM', bonus: 1000 },
  ],
  surgeKills: 25,
  surgeTime: 4,
  surgeMagnetRadius: 190,
};

export const PICKUPS = {
  dropChance: 0.16, // per kill, when no pickup is already falling
  fallSpeed: 46,
  life: 9, // seconds before an uncollected pickup fades
  kinds: ['weapon', 'weapon', 'shield', 'star', 'weapon', 'shield'],
};

export const COLORS = {
  bgDeep: '#070312',
  bgGlow: '#1b0b3d',
  grid: 'rgba(120, 90, 255, 0.07)',
  player: '#5cffc0',
  playerDark: '#0d5c3a',
  bullet: '#fff3b0',
  enemyBullet: '#ff6b9d',
  text: '#f4f1ff',
  dim: '#a79fd0',
  gold: '#ffd166',
};
