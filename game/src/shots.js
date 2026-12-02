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

/** How much is happening on screen: a swarm around the ship, variety,
 *  explosions mid-burst and a live streak or surge count most — the
 *  frame should read as the game's peak, not its lull. */
function frameDensity(world) {
  const p = world.player;
  let score = 0;
  const kinds = new Set();
  let near = 0;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    score += d < 340 ? 5 : d < 520 ? 2 : 0.5;
    if (d < 340) near += 1;
    if (e.elite) score += 4;
    kinds.add(e.kind);
  }
  score += near * 1.5;
  score += kinds.size * 3.5;
  // Keep the HUD readable: an enemy parked over the score/combo block
  // or the corner readouts spoils the frame however dense it is.
  for (const e of world.enemies) {
    if (e.y < 150 && e.x > 340 && e.x < 620) score -= 16;
    if (e.y < 84 && (e.x < 180 || e.x > FIELD.width - 180)) score -= 5;
  }
  score += world.enemyBullets.length * 0.4;
  score += world.bullets.length * 0.2;
  score += world.particles.sparks.length * 0.14;
  score += world.particles.texts.length * 1.2;
  score += world.pickups.length * 4;
  score += world.markers.length * 1.5;
  if (world.combo >= 4) score += 3;
  if (world.streak >= 10) score += 4;
  if (world.surgeT > 0) score += 5;
  return score;
}

/**
 * Play the scene twice: once to find the densest frame in the window,
 * once to stop on it. The replay counts steps, not seconds — hit-stop
 * pauses world.time, so a time-based replay lands on a different
 * frame than the one measured. Step counts replay exactly.
 */
function runToBestFrame(world, fromSec, toSec) {
  const input = makeInput();
  let bestStep = Math.floor(fromSec / STEP);
  let bestScore = -1;
  const steps = Math.floor(toSec / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world, input, false);
    if (world.step(STEP, input) === 1) break;
    const p = world.player;
    const framed = p.x > 90 && p.x < FIELD.width - 90 && p.y > 90 && p.y < FIELD.height - 90;
    const hudSparks = world.particles.sparks.filter((s) => s.y < 150 && s.x > 340 && s.x < 620).length;
    const hudClear = !world.enemies.some((e) => e.y < 150 && e.x > 340 && e.x < 620) && hudSparks < 8;
    if (world.time >= fromSec && i % 2 === 0 && world.boss === null && world.enemies.length >= 6 && framed && hudClear) {
      const s = frameDensity(world);
      if (s > bestScore) { bestScore = s; bestStep = i + 1; }
    }
  }
  world.reset();
  const replay = makeInput();
  for (let i = 0; i < bestStep; i += 1) {
    autopilot(world, replay, false);
    if (world.step(STEP, replay) === 1) break;
  }
}

/** Stage the named scene in `world`; returns the screen to draw and the best score to show. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runToBestFrame(world, 16, 150);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'boss') {
    // Play through waves 1-4 for real, then hold on the Warden fight
    // once its bullet patterns are up, it has taken damage, and both
    // ship and Warden sit inside the frame with room to read.
    runScene(world, 240, false, (w) => {
      if (w.boss === null || w.boss.hp >= w.boss.maxHp * 0.9 || w.enemyBullets.length < 20) return false;
      const p = w.player;
      const b = w.boss;
      return p.x > 130 && p.x < FIELD.width - 130 && p.y > 150 && p.y < FIELD.height - 90
        && b.x > 70 && b.x < FIELD.width - 70 && b.y > 90 && b.y < FIELD.height - 70;
    });
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'end') {
    // The careless pilot dies for real; give the denser late waves
    // time to finish it so the screen shows a true final score and
    // the cause that caught it.
    runScene(world, 900, true, (w) => w.over);
    return { screen: SCREEN_OVER, best: world.score };
  }
  // start: a few seconds of attract-mode play behind the title panel.
  runScene(world, 5, false, null);
  return { screen: SCREEN_TITLE, best: 0 };
}
