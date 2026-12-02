// The seed-ship: acceleration-based movement with a dash that carries
// brief invulnerability, mouse-aimed fire across four weapon tiers, and
// a shield pickup that eats one hit. Deaths are always readable: the
// world names what killed you.

import { FIELD, PLAYER, WEAPONS } from './config.js';

export function makePlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    lives: PLAYER.lives,
    invuln: 0,
    dashT: 0,
    dashCd: 0,
    fireT: 0,
    weapon: 0,
    shield: false,
    alive: true,
    respawnT: 0,
  };
}

export function resetPlayerForRespawn(p) {
  p.x = FIELD.width / 2;
  p.y = FIELD.height / 2;
  p.vx = 0;
  p.vy = 0;
  p.invuln = PLAYER.invulnTime;
  p.dashT = 0;
  p.dashCd = 0;
  p.weapon = Math.max(0, p.weapon - 1); // death costs one weapon tier
  p.shield = false;
  p.alive = true;
}

export function updatePlayer(p, world, input, dt) {
  if (!p.alive) return;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.fireT -= dt;

  // Aim: toward the pointer; keyboard-only fire aims along movement.
  const aimDx = input.aimX - p.x;
  const aimDy = input.aimY - p.y;
  if (Math.hypot(aimDx, aimDy) > 6) p.angle = Math.atan2(aimDy, aimDx);

  // Dash: a burst along the move direction (or facing), invulnerable.
  if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
    let dx = input.moveX;
    let dy = input.moveY;
    const len = Math.hypot(dx, dy);
    if (len < 0.1) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
    else { dx /= len; dy /= len; }
    p.vx = dx * PLAYER.dashSpeed;
    p.vy = dy * PLAYER.dashSpeed;
    p.dashT = PLAYER.dashTime;
    p.dashCd = PLAYER.dashCooldown;
    p.invuln = Math.max(p.invuln, PLAYER.dashTime + 0.06);
    world.events.push('dash');
  }

  if (p.dashT > 0) {
    p.dashT -= dt;
    world.particles.trail(p.x, p.y, '#5cffc0');
  } else {
    p.vx += input.moveX * PLAYER.accel * dt;
    p.vy += input.moveY * PLAYER.accel * dt;
    const damp = Math.max(0, 1 - PLAYER.friction * dt);
    p.vx *= damp;
    p.vy *= damp;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.speed) {
      p.vx = (p.vx / speed) * PLAYER.speed;
      p.vy = (p.vy / speed) * PLAYER.speed;
    }
    // Engine trail while moving.
    if (speed > 40 && world.rng() < 0.55) {
      world.particles.trail(p.x - Math.cos(p.angle) * 10, p.y - Math.sin(p.angle) * 10, '#2b8f6e');
    }
  }

  p.x = Math.max(p.radius, Math.min(FIELD.width - p.radius, p.x + p.vx * dt));
  p.y = Math.max(p.radius, Math.min(FIELD.height - p.radius, p.y + p.vy * dt));

  // Fire. A Bloom Surge doubles the rate and widens the muzzle flash.
  if (input.fire && p.fireT <= 0) {
    const w = WEAPONS[p.weapon];
    const surging = world.surgeT > 0;
    p.fireT = surging ? w.interval / 2 : w.interval;
    for (const off of w.streams) {
      const a = p.angle + off;
      world.bullets.push({
        x: p.x + Math.cos(p.angle) * 14,
        y: p.y + Math.sin(p.angle) * 14,
        vx: Math.cos(a) * w.speed + p.vx * 0.25,
        vy: Math.sin(a) * w.speed + p.vy * 0.25,
        life: PLAYER.bulletLife,
        pierce: w.pierce,
        hits: new Set(),
      });
    }
    world.events.push('shoot');
    world.particles.burst(world.rng, p.x + Math.cos(p.angle) * 16, p.y + Math.sin(p.angle) * 16, surging ? '#5cffc0' : '#fff3b0', surging ? 4 : 2, 60, 0.12, 2);
  }
}
