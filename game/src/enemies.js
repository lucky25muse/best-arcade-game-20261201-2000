// The seven enemy kinds and how each one moves and attacks. Every kind
// reads differently at a glance: drifters chase, weavers sway, splitters
// burst into mites, lancers telegraph a charge, bulwarks shrug off
// frontal fire and answer with bursts, and the Bloom Warden anchors
// every fifth wave.

import { ELITE, ENEMIES, FIELD } from './config.js';
import { range } from './rng.js';

let nextId = 1;

export function spawnEnemy(kind, x, y, rng) {
  const base = ENEMIES[kind];
  // Golden elites: a tougher, richer variant of a regular kind. The
  // warden is already the event and mites are splitter debris, so
  // neither rolls for elite.
  const elite = kind !== 'warden' && kind !== 'mite' && rng() < ELITE.chance;
  return {
    id: nextId++,
    kind,
    elite,
    x, y,
    vx: 0, vy: 0,
    hp: elite ? base.hp * ELITE.hpMul : base.hp,
    maxHp: elite ? base.hp * ELITE.hpMul : base.hp,
    radius: elite ? Math.round(base.radius * ELITE.radiusMul) : base.radius,
    score: elite ? base.score * ELITE.scoreMul : base.score,
    color: base.color,
    age: 0,
    phase: rng() * Math.PI * 2,
    state: 'seek',
    stateT: 0,
    aimX: 0, aimY: 0,
    fireT: range(rng, 1.2, 2.4),
    grazed: false,
    flash: 0,
  };
}

function seek(e, tx, ty, speed, dt, turnRate) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  const k = Math.min(1, turnRate * dt);
  e.vx += (wantX - e.vx) * k;
  e.vy += (wantY - e.vy) * k;
}

function fireBullet(world, x, y, angle, speed) {
  world.enemyBullets.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 4,
    grazed: false,
  });
}

function updateDrifter(e, world, dt) {
  const p = world.player;
  const wobble = Math.sin(e.age * 3 + e.phase) * 26;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  seek(e, p.x + (-dy / d) * wobble, p.y + (dx / d) * wobble, ENEMIES.drifter.speed, dt, 2.2);
}

function updateWeaver(e, world, dt) {
  const p = world.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const sway = Math.sin(e.age * 5.2 + e.phase) * 130;
  seek(e, p.x + (-dy / d) * sway, p.y + (dx / d) * sway, ENEMIES.weaver.speed, dt, 3.2);
}

function updateSplitter(e, world, dt) {
  seek(e, world.player.x, world.player.y, ENEMIES.splitter.speed, dt, 1.6);
}

function updateMite(e, world, dt) {
  const p = world.player;
  const jitter = Math.sin(e.age * 11 + e.phase) * 30;
  seek(e, p.x + jitter, p.y - jitter, ENEMIES.mite.speed, dt, 4.5);
}

function updateLancer(e, world, dt) {
  const p = world.player;
  e.stateT -= dt;
  if (e.state === 'seek') {
    seek(e, p.x, p.y, ENEMIES.lancer.speed, dt, 2.6);
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d < 330 && e.stateT <= 0) {
      e.state = 'telegraph';
      e.stateT = 0.55;
    }
  } else if (e.state === 'telegraph') {
    e.vx *= 1 - 6 * dt;
    e.vy *= 1 - 6 * dt;
    e.aimX = p.x;
    e.aimY = p.y;
    if (e.stateT <= 0) {
      const d = Math.hypot(e.aimX - e.x, e.aimY - e.y) || 1;
      e.vx = ((e.aimX - e.x) / d) * 430;
      e.vy = ((e.aimY - e.y) / d) * 430;
      e.state = 'charge';
      e.stateT = 0.62;
      world.events.push('lancerCharge');
    }
  } else if (e.state === 'charge') {
    if (e.stateT <= 0) {
      e.state = 'recover';
      e.stateT = 0.8;
    }
  } else {
    e.vx *= 1 - 3 * dt;
    e.vy *= 1 - 3 * dt;
    if (e.stateT <= 0) {
      e.state = 'seek';
      e.stateT = 0.4;
    }
  }
}

function updateBulwark(e, world, dt) {
  const p = world.player;
  seek(e, p.x, p.y, ENEMIES.bulwark.speed, dt, 1.4);
  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = 2.6;
    const base = Math.atan2(p.y - e.y, p.x - e.x);
    for (const off of [-0.14, 0, 0.14]) fireBullet(world, e.x, e.y, base + off, 210);
    world.events.push('enemyShoot');
  }
}

/** True when a bullet arriving with velocity (vx, vy) hits the bulwark's shielded front arc. */
export function bulwarkBlocks(e, world, vx, vy) {
  const p = world.player;
  const fx = p.x - e.x;
  const fy = p.y - e.y;
  const fd = Math.hypot(fx, fy) || 1;
  const bd = Math.hypot(vx, vy) || 1;
  // The shield faces the player; a bullet travelling roughly toward the
  // player meets the shield, one arriving from the flank or rear does not.
  return (vx / bd) * (fx / fd) + (vy / bd) * (fy / fd) > 0.35;
}

function updateWarden(e, world, dt) {
  const p = world.player;
  const enraged = e.hp < e.maxHp * 0.3;
  // Hold a menacing mid-range orbit around the player.
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const want = 250;
  const radial = (d - want) * 0.9;
  const orbit = (enraged ? 70 : 46) * (Math.sin(e.age * 0.23) > 0 ? 1 : -1);
  e.vx = (dx / d) * radial + (-dy / d) * orbit;
  e.vy = (dy / d) * radial + (dx / d) * orbit;

  e.fireT -= dt;
  if (e.fireT <= 0) {
    e.fireT = enraged ? 1.15 : 1.7;
    const base = Math.atan2(p.y - e.y, p.x - e.x);
    const spokes = enraged ? 16 : 12;
    for (let i = 0; i < spokes; i += 1) {
      fireBullet(world, e.x, e.y, base + (i / spokes) * Math.PI * 2 + e.age * 0.4, 165);
    }
    for (const off of [-0.18, 0, 0.18]) fireBullet(world, e.x, e.y, base + off, 250);
    world.events.push('enemyShoot');
  }
  e.stateT -= dt;
  if (e.stateT <= 0) {
    e.stateT = enraged ? 3.4 : 4.6;
    for (let i = 0; i < 2; i += 1) {
      const a = world.rng() * Math.PI * 2;
      world.enemies.push(spawnEnemy('drifter', e.x + Math.cos(a) * 46, e.y + Math.sin(a) * 46, world.rng));
    }
    world.events.push('wardenSpawn');
  }
}

const UPDATERS = {
  drifter: updateDrifter,
  weaver: updateWeaver,
  splitter: updateSplitter,
  mite: updateMite,
  lancer: updateLancer,
  bulwark: updateBulwark,
  warden: updateWarden,
};

export function updateEnemy(e, world, dt) {
  e.age += dt;
  e.flash = Math.max(0, e.flash - dt * 9);
  UPDATERS[e.kind](e, world, dt);
  if (e.elite) { e.vx *= ELITE.speedMul; e.vy *= ELITE.speedMul; }
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  e.x = Math.max(e.radius, Math.min(FIELD.width - e.radius, e.x));
  e.y = Math.max(e.radius, Math.min(FIELD.height - e.radius, e.y));
}

/** Death side effects: splitters burst into mites (elites into three); returns spawned enemies. */
export function onEnemyDeath(e, world) {
  if (e.kind !== 'splitter') return [];
  const mites = [];
  for (let i = 0; i < (e.elite ? 3 : 2); i += 1) {
    const a = world.rng() * Math.PI * 2;
    const mite = spawnEnemy('mite', e.x + Math.cos(a) * 10, e.y + Math.sin(a) * 10, world.rng);
    mite.vx = Math.cos(a) * 130;
    mite.vy = Math.sin(a) * 130;
    mites.push(mite);
  }
  return mites;
}
