// The simulation: waves of enemies with spawn warnings, bullets and
// collisions, combo scoring that pays for grazes, pickups, and deaths
// that name their cause. Rendering and sound read this state; they
// never change it.

import { FIELD, PICKUPS, SCORE, STREAK } from './config.js';
import { bulwarkBlocks, onEnemyDeath, spawnEnemy, updateEnemy } from './enemies.js';
import { makeParticles } from './particles.js';
import { makePlayer, resetPlayerForRespawn, updatePlayer } from './player.js';
import { makeRng, pick, range } from './rng.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;

const SPAWN_WARN = 0.65; // seconds a spawn marker shows before the enemy arrives
const WAVE_BREATHER = 1.7;

function waveComposition(wave) {
  if (wave % 5 === 0) {
    return { warden: 1, drifter: 4 + wave, weaver: Math.floor(wave / 2) };
  }
  const comp = {
    drifter: 4 + wave * 2,
    weaver: wave >= 2 ? 1 + wave : 0,
    splitter: wave >= 3 ? Math.floor(wave * 0.8) : 0,
    lancer: wave >= 4 ? Math.floor(wave * 0.7) : 0,
    bulwark: wave >= 6 ? Math.floor((wave - 4) / 2) : 0,
  };
  return comp;
}

export function createWorld(seed) {
  const world = {
    rng: makeRng(seed),
    player: makePlayer(),
    bullets: [],
    enemyBullets: [],
    enemies: [],
    pickups: [],
    markers: [], // spawn warnings {x, y, kind, t}
    spawnQueue: [], // kinds still to spawn this wave
    spawnT: 0,
    particles: makeParticles(),
    events: [],
    score: 0,
    combo: 1,
    comboProgress: 0,
    comboT: 0,
    kills: 0,
    streak: 0,
    streakT: 0,
    bestStreak: 0,
    surgeT: 0,
    killsSinceSurge: 0,
    wave: 0,
    waveState: 'banner',
    bannerT: 0,
    time: 0,
    over: false,
    deathCause: '',
    lastKiller: '',
    hitStop: 0,
    boss: null,
  };

  world.reset = function reset() {
    world.rng = makeRng(seed);
    world.player = makePlayer();
    world.bullets = [];
    world.enemyBullets = [];
    world.enemies = [];
    world.pickups = [];
    world.markers = [];
    world.spawnQueue = [];
    world.particles = makeParticles();
    world.events = [];
    world.score = 0;
    world.combo = 1;
    world.comboProgress = 0;
    world.comboT = 0;
    world.kills = 0;
    world.streak = 0;
    world.streakT = 0;
    world.bestStreak = 0;
    world.surgeT = 0;
    world.killsSinceSurge = 0;
    world.wave = 0;
    world.time = 0;
    world.over = false;
    world.deathCause = '';
    world.boss = null;
    startWave(world, 1);
  };

  world.step = function step(dt, input) {
    world.events = [];
    if (world.over) return EVENT_OVER;
    if (world.hitStop > 0) {
      world.hitStop -= dt;
      world.particles.step(dt);
      return EVENT_NONE;
    }
    world.time += dt;
    const p = world.player;

    if (!p.alive) {
      p.respawnT -= dt;
      if (p.respawnT <= 0) resetPlayerForRespawn(p);
    } else {
      updatePlayer(p, world, input, dt);
    }

    updateSpawning(world, dt);
    for (const e of world.enemies) updateEnemy(e, world, dt);
    stepBullets(world, dt);
    stepPickups(world, dt);
    collide(world);
    world.particles.step(dt);

    // Combo decay.
    if (world.combo > 1) {
      world.comboT -= dt;
      if (world.comboT <= 0) {
        world.combo = Math.max(1, world.combo - 1);
        world.comboT = SCORE.comboWindow * 0.55;
      }
    }

    // Streak decay and the surge clock.
    if (world.streak > 0) {
      world.streakT -= dt;
      if (world.streakT <= 0) world.streak = 0;
    }
    if (world.surgeT > 0) world.surgeT = Math.max(0, world.surgeT - dt);

    // Wave flow.
    if (world.waveState === 'banner') {
      world.bannerT -= dt;
      if (world.bannerT <= 0) world.waveState = 'fight';
    } else if (world.spawnQueue.length === 0 && world.markers.length === 0 && world.enemies.length === 0 && p.alive) {
      addScore(world, SCORE.waveClearBonus, FIELD.width / 2, 120, 'WAVE CLEAR');
      world.events.push('waveClear');
      world.waveState = 'banner';
      world.bannerT = WAVE_BREATHER;
      startWave(world, world.wave + 1);
    }

    return world.over ? EVENT_OVER : EVENT_NONE;
  };

  return world;
}

function startWave(world, wave) {
  world.wave = wave;
  world.waveState = 'banner';
  world.bannerT = Math.max(world.bannerT, 1.1);
  const comp = waveComposition(wave);
  const queue = [];
  for (const [kind, count] of Object.entries(comp)) {
    for (let i = 0; i < count; i += 1) queue.push(kind);
  }
  // Shuffle, but a warden always leads its wave.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(world.rng() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  const wi = queue.indexOf('warden');
  if (wi > 0) { queue.splice(wi, 1); queue.unshift('warden'); }
  world.spawnQueue = queue;
  world.spawnT = 0.1;
  world.burstLeft = 4; // the wave opens with a small burst, then settles to its interval
  world.events.push('wave');
}

function spawnPoint(world) {
  const p = world.player;
  for (let tries = 0; tries < 12; tries += 1) {
    const edge = Math.floor(world.rng() * 4);
    const x = edge === 0 ? 30 : edge === 1 ? FIELD.width - 30 : range(world.rng, 40, FIELD.width - 40);
    const y = edge === 2 ? 30 : edge === 3 ? FIELD.height - 30 : range(world.rng, 40, FIELD.height - 40);
    if (Math.hypot(x - p.x, y - p.y) > 190) return { x, y };
  }
  return { x: 40, y: 40 };
}

function updateSpawning(world, dt) {
  for (let i = world.markers.length - 1; i >= 0; i -= 1) {
    const m = world.markers[i];
    m.t -= dt;
    if (m.t <= 0) {
      const e = spawnEnemy(m.kind, m.x, m.y, world.rng);
      world.enemies.push(e);
      if (m.kind === 'warden') world.boss = e;
      world.markers.splice(i, 1);
    }
  }
  if (world.waveState !== 'fight') return;
  world.spawnT -= dt;
  const aliveCap = 9 + world.wave;
  if (world.spawnT <= 0 && world.spawnQueue.length > 0 && world.enemies.length + world.markers.length < aliveCap) {
    if (world.burstLeft > 0) {
      world.burstLeft -= 1;
      world.spawnT = 0.12;
    } else {
      world.spawnT = Math.max(0.22, 0.66 - world.wave * 0.035);
    }
    const kind = world.spawnQueue.shift();
    const at = spawnPoint(world);
    world.markers.push({ x: at.x, y: at.y, kind, t: SPAWN_WARN });
  }
}

function stepBullets(world, dt) {
  for (let i = world.bullets.length - 1; i >= 0; i -= 1) {
    const b = world.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
      world.bullets.splice(i, 1);
    }
  }
  for (let i = world.enemyBullets.length - 1; i >= 0; i -= 1) {
    const b = world.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
      world.enemyBullets.splice(i, 1);
    }
  }
}

function stepPickups(world, dt) {
  const p = world.player;
  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const pk = world.pickups[i];
    pk.age += dt;
    pk.y += PICKUPS.fallSpeed * dt;
    pk.x += Math.sin(pk.age * 2.2) * 14 * dt;
    // During a Bloom Surge, pickups stream toward the ship.
    if (world.surgeT > 0 && p.alive) {
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < STREAK.surgeMagnetRadius) {
        pk.x += (dx / d) * 300 * dt;
        pk.y += (dy / d) * 300 * dt;
      }
    }
    if (pk.age > PICKUPS.life || pk.y > FIELD.height + 16) world.pickups.splice(i, 1);
  }
}

function addScore(world, points, x, y, label) {
  const gained = points * world.combo;
  world.score += gained;
  world.comboT = SCORE.comboWindow;
  if (label) world.particles.floatText(x, y, label, '#ffd166', true);
  else world.particles.floatText(x, y, `+${gained}`, '#f4f1ff', false);
  return gained;
}

// The multiplier is earned, not automatic: three progress points raise
// it one step. A kill is worth one point, a graze two — skimming enemy
// fire is the fastest way up, which is the risk the scoring pays for.
function bumpCombo(world, points) {
  world.comboProgress = (world.comboProgress ?? 0) + points;
  world.comboT = SCORE.comboWindow;
  while (world.comboProgress >= 3 && world.combo < SCORE.comboMax) {
    world.comboProgress -= 3;
    world.combo += 1;
  }
  if (world.combo >= SCORE.comboMax) world.comboProgress = Math.min(world.comboProgress, 2);
}

function killEnemy(world, e, index) {
  world.enemies.splice(index, 1);
  world.kills += 1;
  const big = e.kind === 'bulwark' || e.kind === 'warden';
  world.particles.burst(world.rng, e.x, e.y, e.elite ? '#ffd166' : e.color, big ? 42 : e.elite ? 30 : 16, big ? 260 : 190, 0.65, 3.4);
  world.particles.addShake(big ? 7 : e.elite ? 3.6 : 2.2);
  if (big) world.hitStop = 0.045;
  world.events.push(big ? 'explosionBig' : 'explosion');
  addScore(world, e.score, e.x, e.y - 14, null);
  bumpCombo(world, 1);
  noteStreakKill(world, e);
  for (const mite of onEnemyDeath(e, world)) world.enemies.push(mite);
  if (e.kind === 'warden') {
    world.boss = null;
    dropPickup(world, e.x, e.y, 'life');
  } else if (e.elite) {
    // Elites always pay out: a guaranteed pickup, whatever is falling.
    dropPickup(world, e.x, e.y, pick(world.rng, ['star', 'weapon', 'shield', 'star']));
    world.particles.floatText(e.x, e.y - 30, 'ELITE DOWN', '#ffd166', true);
  } else if (world.pickups.length === 0 && world.rng() < PICKUPS.dropChance) {
    dropPickup(world, e.x, e.y, pick(world.rng, PICKUPS.kinds));
  }
}

// Chain kills to climb the callouts; every surgeKills kills the Bloom
// Surge fires — double-rate fire that pulls pickups in (player.js and
// stepPickups read world.surgeT).
function noteStreakKill(world, e) {
  world.streak += 1;
  world.streakT = STREAK.window;
  world.bestStreak = Math.max(world.bestStreak, world.streak);
  for (const callout of STREAK.callouts) {
    if (world.streak === callout.at) {
      addScore(world, callout.bonus, world.player.x, world.player.y - 44, callout.label);
      world.events.push('streak');
      world.particles.addShake(3);
    }
  }
  world.killsSinceSurge += 1;
  if (world.killsSinceSurge >= STREAK.surgeKills) {
    world.killsSinceSurge = 0;
    world.surgeT = STREAK.surgeTime;
    world.particles.floatText(world.player.x, world.player.y - 58, 'BLOOM SURGE', '#5cffc0', true);
    world.particles.burst(world.rng, world.player.x, world.player.y, '#5cffc0', 26, 240, 0.6, 3);
    world.events.push('surge');
  }
  void e;
}

function dropPickup(world, x, y, kind) {
  world.pickups.push({ x, y, kind, age: 0, radius: 11 });
}

function hitPlayer(world, cause) {
  const p = world.player;
  if (!p.alive || p.invuln > 0) return;
  if (p.shield) {
    p.shield = false;
    p.invuln = 1.2;
    world.particles.burst(world.rng, p.x, p.y, '#7dd3fc', 22, 220, 0.5, 3);
    world.particles.floatText(p.x, p.y - 22, 'SHIELD DOWN', '#7dd3fc', true);
    world.events.push('shieldDown');
    return;
  }
  p.lives -= 1;
  world.combo = 1;
  world.comboProgress = 0;
  world.comboT = 0;
  world.streak = 0;
  world.streakT = 0;
  world.surgeT = 0;
  world.particles.burst(world.rng, p.x, p.y, '#5cffc0', 38, 280, 0.8, 3.6);
  world.particles.addShake(11);
  world.hitStop = 0.06;
  world.lastKiller = cause;
  world.events.push('playerHit');
  if (p.lives <= 0) {
    p.alive = false;
    world.over = true;
    world.deathCause = cause;
    world.events.push('gameOver');
  } else {
    p.alive = false;
    p.respawnT = 1.1;
    world.particles.floatText(p.x, p.y - 26, cause, '#ff8fab', true);
  }
}

function collide(world) {
  const p = world.player;

  // Player bullets vs enemies.
  for (let bi = world.bullets.length - 1; bi >= 0; bi -= 1) {
    const b = world.bullets[bi];
    let spent = false;
    for (let ei = world.enemies.length - 1; ei >= 0; ei -= 1) {
      const e = world.enemies[ei];
      if (b.hits.has(e.id)) continue;
      const d = Math.hypot(b.x - e.x, b.y - e.y);
      if (d > e.radius + 4) continue;
      if (e.kind === 'bulwark' && bulwarkBlocks(e, world, b.vx, b.vy)) {
        world.particles.burst(world.rng, b.x, b.y, '#d8c9ff', 4, 120, 0.25, 2);
        world.events.push('blocked');
        spent = true;
        break;
      }
      b.hits.add(e.id);
      e.hp -= 1;
      e.flash = 1;
      world.events.push('enemyHit');
      world.particles.burst(world.rng, b.x, b.y, e.color, 3, 110, 0.22, 2);
      if (e.hp <= 0) killEnemy(world, e, ei);
      if (b.pierce > 0) b.pierce -= 1;
      else { spent = true; break; }
    }
    if (spent) world.bullets.splice(bi, 1);
  }

  if (!p.alive) return;

  // Enemies vs player, with graze credit for near misses.
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < e.radius + p.radius - 2) {
      hitPlayer(world, `CAUGHT BY A ${e.kind.toUpperCase()}`);
      if (!p.alive) return;
    } else if (!e.grazed && d < e.radius + SCORE.grazeRadius && p.invuln <= 0) {
      e.grazed = true;
      addScore(world, SCORE.grazeBonus, p.x, p.y - 18, null);
      bumpCombo(world, 2);
      world.events.push('graze');
    }
  }

  // Enemy bullets vs player.
  for (let i = world.enemyBullets.length - 1; i >= 0; i -= 1) {
    const b = world.enemyBullets[i];
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < p.radius + 3) {
      world.enemyBullets.splice(i, 1);
      hitPlayer(world, 'SHOT DOWN');
      if (!p.alive) return;
    } else if (!b.grazed && d < SCORE.grazeRadius && p.invuln <= 0) {
      b.grazed = true;
      addScore(world, SCORE.grazeBonus, p.x, p.y - 18, null);
      bumpCombo(world, 2);
      world.events.push('graze');
    }
  }

  // Pickups vs player.
  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const pk = world.pickups[i];
    if (Math.hypot(pk.x - p.x, pk.y - p.y) < pk.radius + p.radius + 4) {
      world.pickups.splice(i, 1);
      applyPickup(world, pk);
    }
  }
}

function applyPickup(world, pk) {
  const p = world.player;
  world.events.push('pickup');
  if (pk.kind === 'weapon') {
    if (p.weapon < 3) {
      p.weapon += 1;
      world.particles.floatText(p.x, p.y - 24, 'WEAPON UP', '#ffd166', true);
    } else {
      addScore(world, 300, p.x, p.y - 24, 'MAX WEAPON +300');
    }
  } else if (pk.kind === 'shield') {
    p.shield = true;
    world.particles.floatText(p.x, p.y - 24, 'SHIELD UP', '#7dd3fc', true);
  } else if (pk.kind === 'star') {
    addScore(world, 500, p.x, p.y - 24, 'STAR +500');
    bumpCombo(world, 2);
  } else if (pk.kind === 'life') {
    p.lives = Math.min(5, p.lives + 1);
    world.particles.floatText(p.x, p.y - 24, '+1 LIFE', '#5cffc0', true);
  }
  world.particles.burst(world.rng, pk.x, pk.y, '#ffd166', 14, 150, 0.4, 2.6);
}
