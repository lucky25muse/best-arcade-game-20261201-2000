// Keyboard, mouse and touch input, read once per simulation step into a
// plain object: a move vector, an aim point, and fire/dash/start flags.
// The screenshot autopilot fills the same shape, so the world never
// knows which one is driving.

import { FIELD } from './config.js';

export function makeInput() {
  return {
    moveX: 0,
    moveY: 0,
    aimX: FIELD.width / 2,
    aimY: 0,
    fire: false,
    dash: false,
    start: false,
    pause: false,
    mute: false,
  };
}

export function attachInput(canvas, input) {
  const keys = new Set();
  let mouseDown = false;
  let dashQueued = false;
  let startQueued = false;
  let pauseQueued = false;
  let muteQueued = false;
  let touchMove = null;
  let touchAim = null;

  const toField = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'shift' || k === ' ') dashQueued = true;
    if (k === 'enter') startQueued = true;
    if (k === 'p' || k === 'escape') pauseQueued = true;
    if (k === 'm') muteQueued = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const p = toField(e.clientX, e.clientY);
    input.aimX = p.x;
    input.aimY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) mouseDown = true;
    if (e.button === 2) dashQueued = true;
    startQueued = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startQueued = true;
    for (const t of e.changedTouches) {
      const p = toField(t.clientX, t.clientY);
      if (p.x < FIELD.width / 2 && touchMove === null) touchMove = { id: t.identifier, x: p.x, y: p.y, ox: p.x, oy: p.y };
      else if (touchAim === null) touchAim = { id: t.identifier, x: p.x, y: p.y };
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const p = toField(t.clientX, t.clientY);
      if (touchMove && t.identifier === touchMove.id) { touchMove.x = p.x; touchMove.y = p.y; }
      if (touchAim && t.identifier === touchAim.id) { touchAim.x = p.x; touchAim.y = p.y; }
    }
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (touchMove && t.identifier === touchMove.id) touchMove = null;
      if (touchAim && t.identifier === touchAim.id) touchAim = null;
    }
  };
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);

  return function readInput() {
    let mx = 0;
    let my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    if (touchMove) {
      mx = (touchMove.x - touchMove.ox) / 40;
      my = (touchMove.y - touchMove.oy) / 40;
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      if (len < 0.15) { mx = 0; my = 0; }
    }
    input.moveX = mx;
    input.moveY = my;
    if (touchAim) {
      input.aimX = touchAim.x;
      input.aimY = touchAim.y;
    }
    input.fire = mouseDown || keys.has('z') || keys.has('j') || touchAim !== null;
    input.dash = dashQueued;
    input.start = startQueued;
    input.pause = pauseQueued;
    input.mute = muteQueued;
    dashQueued = false;
    startQueued = false;
    pauseQueued = false;
    muteQueued = false;
    return input;
  };
}
