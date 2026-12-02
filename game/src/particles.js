// Particles, floating score text and screen shake: the juice layer.
// Pure simulation here; render.js draws what this file maintains.

import { range } from './rng.js';

export function makeParticles() {
  const sparks = [];
  const texts = [];
  let shake = 0;

  return {
    sparks,
    texts,
    get shake() { return shake; },

    burst(rng, x, y, color, count, speed, life, size) {
      for (let i = 0; i < count; i += 1) {
        const angle = rng() * Math.PI * 2;
        const v = range(rng, speed * 0.25, speed);
        sparks.push({
          x, y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: range(rng, life * 0.4, life),
          age: 0,
          color,
          size: range(rng, size * 0.5, size * 1.4),
        });
      }
    },

    trail(x, y, color) {
      sparks.push({ x, y, vx: range(Math.random, -14, 14), vy: range(Math.random, -14, 14), life: 0.32, age: 0, color, size: 3.2 });
    },

    floatText(x, y, text, color, big) {
      texts.push({ x, y, text, color, age: 0, life: big ? 1.15 : 0.8, big: Boolean(big) });
    },

    addShake(amount) {
      shake = Math.min(16, shake + amount);
    },

    step(dt) {
      shake = Math.max(0, shake - dt * 42);
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) { sparks.splice(i, 1); continue; }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 1 - 2.6 * dt;
        s.vy *= 1 - 2.6 * dt;
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const t = texts[i];
        t.age += dt;
        t.y -= 34 * dt;
        if (t.age >= t.life) texts.splice(i, 1);
      }
    },
  };
}
