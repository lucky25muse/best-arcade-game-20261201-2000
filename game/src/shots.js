// The screenshot scenes behind ?shot=start|play|boss|end&seed=N. Each
// scene plays the real rules forward from a fresh world with an
// autopilot — aim at the nearest threat, keep clear of bullets, dash
// when cornered — so every frame is one a real game reaches, and the
// same seed always gives the same frame. The end scene's pilot is
// deliberately careless (no dash, stale aim) so it dies, as a hurried
// player does, and the game-over screen shows a real final score.

import { FIELD, STEP } from './config.js';
import { makeInput } from './input.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function nearestEnemy(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function autopilot(world, input, careless) {
  const p = world.player;
  input.fire = world.enemies.length > 0;
  input.dash = false;

  // Aim at the nearest enemy, leading it slightly.
  const target = nearestEnemy(world);
  if (target) {
    const d = Math.hypot(target.x - p.x, target.y - p.y);
    const lead = careless ? 0 : Math.min(0.35, d / 600);
    input.aimX = target.x + target.vx * lead;
    input.aimY = target.y + target.vy * lead;
  }

  // Movement: repulsion from enemies and bullets, a pull toward
  // pickups, and a gentle orbit around the target at firing range.
  // The careless pilot (end scene) notices enemies late and never
  // dodges bullets at all.
  let mx = 0;
  let my = 0;
  let danger = false;
  for (const e of world.enemies) {
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const safe = e.radius + (careless ? 34 : 120);
    if (d < safe) {
      const w = (safe - d) / safe;
      mx += (dx / d) * w * 2.2;
      my += (dy / d) * w * 2.2;
      if (d < e.radius + 44) danger = true;
    }
  }
  for (const b of careless ? [] : world.enemyBullets) {
    const ahead = 0.28;
    const bx = b.x + b.vx * ahead;
    const by = b.y + b.vy * ahead;
    const dx = p.x - bx;
    const dy = p.y - by;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 86) {
      const w = (86 - d) / 86;
      mx += (dx / d) * w * 2.6;
      my += (dy / d) * w * 2.6;
      if (d < 40) danger = true;
    }
  }
  if (target) {
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = careless ? 90 : 230;
    mx += (dx / d) * ((d - want) / want) * 0.55 + (-dy / d) * 0.5;
    my += (dy / d) * ((d - want) / want) * 0.55 + (dx / d) * 0.5;
  }
  for (const pk of world.pickups) {
    const dx = pk.x - p.x;
    const dy = pk.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 300) { mx += (dx / d) * 0.8; my += (dy / d) * 0.8; }
  }
  // Stay off the walls.
  if (p.x < 90) mx += (90 - p.x) / 90;
  if (p.x > FIELD.width - 90) mx -= (p.x - (FIELD.width - 90)) / 90;
  if (p.y < 90) my += (90 - p.y) / 90;
  if (p.y > FIELD.height - 90) my -= (p.y - (FIELD.height - 90)) / 90;

  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  input.moveX = mx;
  input.moveY = my;
  if (danger && !careless) input.dash = true;
  return input;
}

function runScene(world, seconds, careless, until) {
  const input = makeInput();
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world, input, careless);
    if (world.step(STEP, input) === 1) break;
    if (until && until(world)) break;
  }
}

/** How much is happening on screen: nearby enemies and variety count most. */
function frameDensity(world) {
  const p = world.player;
  let score = 0;
  const kinds = new Set();
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    score += d < 340 ? 4 : 1;
    kinds.add(e.kind);
  }
  score += kinds.size * 3;
  score += world.enemyBullets.length * 0.35;
  score += world.bullets.length * 0.15;
  score += world.particles.sparks.length * 0.05;
  score += world.pickups.length * 4;
  if (world.combo >= 4) score += 3;
  return score;
}

/**
 * Play the scene twice: once to find the densest frame in the window,
 * once to stop on it. Deterministic, so the second run lands on the
 * same frame the first one measured.
 */
function runToBestFrame(world, fromSec, toSec) {
  const input = makeInput();
  let bestT = fromSec;
  let bestScore = -1;
  const steps = Math.floor(toSec / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world, input, false);
    if (world.step(STEP, input) === 1) break;
    const p = world.player;
    const framed = p.x > 90 && p.x < FIELD.width - 90 && p.y > 90 && p.y < FIELD.height - 90;
    if (world.time >= fromSec && i % 3 === 0 && world.boss === null && world.enemies.length >= 4 && framed) {
      const s = frameDensity(world);
      if (s > bestScore) { bestScore = s; bestT = world.time; }
    }
  }
  world.reset();
  runScene(world, bestT, false, null);
}

/** Stage the named scene in `world`; returns the screen to draw and the best score to show. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runToBestFrame(world, 14, 90);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'boss') {
    // Play through waves 1-4 for real, then hold on the Warden fight
    // once its bullet patterns are up and it has taken damage.
    runScene(world, 200, false, (w) => w.boss !== null && w.boss.hp < w.boss.maxHp * 0.9 && w.enemyBullets.length >= 20);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'end') {
    runScene(world, 420, true, null);
    return { screen: SCREEN_OVER, best: world.score };
  }
  // start: a few seconds of attract-mode play behind the title panel.
  runScene(world, 5, false, null);
  return { screen: SCREEN_TITLE, best: 0 };
}
