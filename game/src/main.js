// VOID BLOOM — boot, the fixed-step game loop, and the screen state
// machine (title attract mode, play, pause, game over). Sound effects
// are driven by the event names the world emits each step. With
// ?shot=start|play|boss|end&seed=N the named scene is staged at once
// and held still for a screenshot.

import { makeAudio } from './audio.js';
import { FIELD, STEP } from './config.js';
import { attachInput, makeInput } from './input.js';
import { draw, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = Math.round(FIELD.width * scale);
  canvas.height = Math.round(FIELD.height * scale);
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

function frame() {
  const scale = canvas.width / FIELD.width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;

const world = createWorld(shotName ? seed : (Date.now() % 2147483647));
const audio = makeAudio();
const input = makeInput();
const readInput = attachInput(canvas, input);

let best = 0;
try {
  best = Number(window.localStorage.getItem('voidbloom-best') ?? 0) || 0;
} catch {
  best = 0;
}
function saveBest() {
  if (world.score > best) {
    best = world.score;
    try { window.localStorage.setItem('voidbloom-best', String(best)); } catch { /* private mode */ }
  }
}

let screen = SCREEN_TITLE;
world.reset();

const EVENT_SOUNDS = {
  shoot: () => audio.shoot(),
  enemyHit: () => audio.enemyHit(),
  blocked: () => audio.enemyHit(),
  explosion: () => audio.explosion(false),
  explosionBig: () => audio.explosion(true),
  playerHit: () => audio.playerHit(),
  shieldDown: () => audio.pickup(),
  dash: () => audio.dash(),
  graze: () => audio.graze(),
  pickup: () => audio.pickup(),
  wave: () => audio.waveSting(),
  waveClear: () => audio.pickup(),
  enemyShoot: () => audio.enemyHit(),
  lancerCharge: () => audio.dash(),
  wardenSpawn: () => audio.waveSting(),
  gameOver: () => audio.gameOver(),
};
let lastShootAt = 0;
function playEvents(now) {
  for (const name of world.events) {
    if (name === 'shoot') {
      if (now - lastShootAt < 45) continue;
      lastShootAt = now;
    }
    const fn = EVENT_SOUNDS[name];
    if (fn) fn();
  }
}

function startRun() {
  world.reset();
  screen = SCREEN_PLAY;
  audio.unlock();
  audio.startMusic();
  status.textContent = 'Void Bloom started. Wave 1.';
}

let lastStatus = '';
function updateStatus() {
  const text = screen === SCREEN_PLAY
    ? `Score ${world.score}, wave ${world.wave}, lives ${Math.max(0, world.player.lives)}`
    : screen === SCREEN_OVER
      ? `Game over. Final score ${world.score}.`
      : 'Void Bloom title screen. Press Enter to start.';
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}

if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  if (staged.best > best) best = staged.best;
  frame();
  draw(ctx, world, screen, best, world.time);
  window.__shotReady = true;
} else {
  let accumulator = 0;
  let last = performance.now();
  let attractInput = null;

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    readInput();

    if (input.mute) audio.toggleMute();
    if (input.pause && (screen === SCREEN_PLAY || screen === SCREEN_PAUSE)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSE : SCREEN_PLAY;
    }
    if (input.start && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRun();

    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        const over = world.step(STEP, input);
        playEvents(now);
        accumulator -= STEP;
        steps += 1;
        if (over) {
          screen = SCREEN_OVER;
          saveBest();
          audio.stopMusic();
          break;
        }
      }
      if (steps === 5) accumulator = 0;
    } else if (screen === SCREEN_TITLE) {
      // Attract mode: the autopilot plays behind the title panel.
      if (attractInput === null) attractInput = makeInput();
      accumulator += dt;
      while (accumulator >= STEP) {
        attractStep();
        accumulator -= STEP;
      }
    }

    frame();
    draw(ctx, world, screen, best, world.time);
    updateStatus();
  }

  // A light attract pilot: reuse the screenshot autopilot through a
  // staged world step is overkill; drift and fire at the nearest enemy.
  function attractStep() {
    const p = world.player;
    let target = null;
    let bestD = Infinity;
    for (const e of world.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; target = e; }
    }
    attractInput.fire = target !== null;
    if (target) {
      attractInput.aimX = target.x;
      attractInput.aimY = target.y;
      const dx = p.x - target.x;
      const dy = p.y - target.y;
      const d = Math.hypot(dx, dy) || 1;
      attractInput.moveX = (dx / d) * (d < 200 ? 1 : -0.3);
      attractInput.moveY = (dy / d) * (d < 200 ? 1 : -0.3);
    }
    if (world.step(STEP, attractInput) === 1) world.reset();
  }

  requestAnimationFrame(loop);
}
