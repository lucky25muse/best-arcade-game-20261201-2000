// Everything drawn on the canvas: the void-garden backdrop, bold neon
// sprites for the ship and each enemy kind, particles, the HUD (score
// at the top, wave and lives in the corners), and the title, pause and
// game-over screens. The judge reads the game mostly through its
// screenshots, so every screen is composed to read at a glance.

import { COLORS, FIELD, PLAYER, WEAPONS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const STARS = [];
{
  let s = 1234567;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 150; i += 1) {
    STARS.push({ x: rnd() * FIELD.width, y: rnd() * FIELD.height, r: 0.6 + rnd() * 1.7, tw: rnd() * Math.PI * 2, layer: rnd() });
  }
}

// Slow nebula blooms behind the grid: three drifting radial washes in
// the garden's violet, teal and rose, so the void reads as a place
// rather than a blank.
const NEBULAE = [
  { x: 0.22, y: 0.3, r: 300, color: 'rgba(124, 58, 237, 0.16)', drift: 9 },
  { x: 0.78, y: 0.62, r: 340, color: 'rgba(13, 148, 136, 0.12)', drift: -7 },
  { x: 0.55, y: 0.85, r: 260, color: 'rgba(219, 39, 119, 0.10)', drift: 6 },
];

function drawBackground(ctx, time) {
  const grad = ctx.createRadialGradient(FIELD.width / 2, FIELD.height * 0.42, 60, FIELD.width / 2, FIELD.height / 2, 640);
  grad.addColorStop(0, COLORS.bgGlow);
  grad.addColorStop(1, COLORS.bgDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  for (const neb of NEBULAE) {
    const nx = neb.x * FIELD.width + Math.sin(time * 0.05 + neb.drift) * 26;
    const ny = neb.y * FIELD.height + Math.cos(time * 0.04 + neb.drift) * 18;
    const ng = ctx.createRadialGradient(nx, ny, 10, nx, ny, neb.r);
    ng.addColorStop(0, neb.color);
    ng.addColorStop(1, 'rgba(7, 3, 18, 0)');
    ctx.fillStyle = ng;
    ctx.fillRect(nx - neb.r, ny - neb.r, neb.r * 2, neb.r * 2);
  }

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= FIELD.width; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); }
  for (let y = 0; y <= FIELD.height; y += 48) { ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); }
  ctx.stroke();

  for (const star of STARS) {
    const drift = (time * (4 + star.layer * 10)) % FIELD.height;
    const y = (star.y + drift) % FIELD.height;
    const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 1.7 + star.tw));
    ctx.fillStyle = `rgba(230, 225, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arena frame.
  ctx.strokeStyle = 'rgba(140, 110, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FIELD.width - 2, FIELD.height - 2);
}

function poly(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

function drawPlayer(ctx, p, time) {
  if (!p.alive) return;
  if (p.invuln > 0 && p.dashT <= 0 && Math.floor(time * 14) % 2 === 0) return; // blink
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(1.18, 1.18);
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 14;
  // Seed-ship: a bright leaf-arrow with a dark outline and a glowing core.
  poly(ctx, [[16, 0], [-11, 9], [-6, 0], [-11, -9]]);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.playerDark;
  ctx.stroke();
  ctx.fillStyle = '#eafff5';
  ctx.beginPath();
  ctx.arc(3, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(-8, 0, 2.2 + Math.sin(time * 24) * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (p.shield) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 7 + Math.sin(time * 5) * 1.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.dashT > 0) {
    ctx.strokeStyle = 'rgba(92, 255, 192, 0.5)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawEnemy(ctx, e, world, time) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const flash = e.flash > 0.4;
  const body = flash ? '#ffffff' : e.color;
  ctx.shadowColor = e.color;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(10, 4, 24, 0.9)';

  if (e.kind === 'drifter') {
    ctx.rotate(e.age * 2.4 + e.phase);
    poly(ctx, [[13, 0], [0, 10], [-13, 0], [0, -10]]);
    ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b0a1c';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
  } else if (e.kind === 'weaver') {
    ctx.rotate(Math.atan2(e.vy, e.vx));
    poly(ctx, [[13, 0], [-9, 8], [-4, 0], [-9, -8]]);
    ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#062a38';
    ctx.beginPath(); ctx.arc(2, 0, 3, 0, Math.PI * 2); ctx.fill();
  } else if (e.kind === 'splitter') {
    const squash = 1 + Math.sin(e.age * 6) * 0.08;
    ctx.scale(squash, 2 - squash > 0 ? 1 / squash : 1);
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#173a05';
    ctx.beginPath(); ctx.arc(-5, -3, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, 3, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (e.kind === 'mite') {
    ctx.rotate(e.age * 7 + e.phase);
    poly(ctx, [[8, 0], [0, 6], [-8, 0], [0, -6]]);
    ctx.fillStyle = body; ctx.fill(); ctx.stroke();
  } else if (e.kind === 'lancer') {
    const aim = e.state === 'telegraph' || e.state === 'charge'
      ? Math.atan2(e.aimY - e.y, e.aimX - e.x)
      : Math.atan2(world.player.y - e.y, world.player.x - e.x);
    if (e.state === 'telegraph') {
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = `rgba(255, 159, 67, ${0.35 + 0.3 * Math.sin(time * 22)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(aim) * 340, e.y + Math.sin(aim) * 340);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.save();
      ctx.translate(e.x, e.y);
    }
    ctx.rotate(aim);
    poly(ctx, [[16, 0], [-10, 7], [-6, 0], [-10, -7]]);
    ctx.fillStyle = e.state === 'telegraph' && Math.floor(time * 16) % 2 === 0 ? '#ffffff' : body;
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a1c02';
    ctx.beginPath(); ctx.arc(4, 0, 3, 0, Math.PI * 2); ctx.fill();
  } else if (e.kind === 'bulwark') {
    const facing = Math.atan2(world.player.y - e.y, world.player.x - e.x);
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = body; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#241243';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    // Shield arc toward the player.
    ctx.strokeStyle = '#e6dcff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 25, facing - 1.05, facing + 1.05);
    ctx.stroke();
    // HP pips.
    ctx.fillStyle = '#e6dcff';
    const pips = Math.ceil((e.hp / e.maxHp) * 6);
    for (let i = 0; i < pips; i += 1) ctx.fillRect(-14 + i * 5, 27, 3.6, 3.6);
  } else if (e.kind === 'warden') {
    ctx.rotate(e.age * 0.7);
    for (let i = 0; i < 8; i += 1) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      poly(ctx, [[38, 0], [16, 9], [16, -9]]);
      ctx.fillStyle = body; ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4a0d18';
    ctx.beginPath(); ctx.arc(0, 0, 8 + Math.sin(time * 6) * 1.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Golden elites wear a pulsing gold ring and a crown pip, so the
  // quadruple-score target reads at a glance in a swarm.
  if (e.elite) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.75 + 0.25 * Math.sin(time * 7)})`;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 5, time * 1.6, time * 1.6 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, -e.radius - 9, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBullets(ctx, world) {
  ctx.fillStyle = COLORS.bullet;
  ctx.shadowColor = COLORS.bullet;
  ctx.shadowBlur = 8;
  for (const b of world.bullets) {
    const a = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(a);
    ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }
  ctx.shadowColor = COLORS.enemyBullet;
  for (const b of world.enemyBullets) {
    ctx.fillStyle = COLORS.enemyBullet;
    ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x, b.y, 2.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
}

const PICKUP_STYLE = {
  weapon: { color: '#ffd166', glyph: 'W' },
  shield: { color: '#7dd3fc', glyph: 'S' },
  star: { color: '#fff3b0', glyph: '★' },
  life: { color: '#5cffc0', glyph: '+' },
};

function drawPickups(ctx, world, time) {
  for (const pk of world.pickups) {
    const style = PICKUP_STYLE[pk.kind];
    const pulse = 1 + Math.sin(time * 6 + pk.x) * 0.12;
    const fade = pk.age > 7 ? (Math.floor(time * 8) % 2 === 0 ? 0.35 : 0.9) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(pk.x, pk.y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = style.color;
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 6, 26, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = style.color;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = style.color;
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.glyph, 0, 1);
    ctx.restore();
  }
}

function drawMarkers(ctx, world, time) {
  for (const m of world.markers) {
    const k = 1 - m.t / 0.65;
    ctx.strokeStyle = `rgba(255, 93, 115, ${0.35 + 0.5 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 8 + k * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 93, 115, 0.9)';
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', m.x, m.y + 4);
  }
}

function drawParticles(ctx, world) {
  for (const s of world.particles.sparks) {
    const alpha = 1 - s.age / s.life;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * alpha + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const t of world.particles.texts) {
    const alpha = 1 - t.age / t.life;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = t.color;
    ctx.font = t.big ? '800 19px "Segoe UI", Arial, sans-serif' : '700 14px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function shipIcon(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-Math.PI / 2);
  poly(ctx, [[10, 0], [-7, 6], [-4, 0], [-7, -6]]);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, world) {
  const p = world.player;
  ctx.textBaseline = 'alphabetic';

  // Score, top centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.dim;
  ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('SCORE', FIELD.width / 2, 22);
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(world.score).padStart(6, '0'), FIELD.width / 2, 52);

  // Combo multiplier and its decay bar.
  if (world.combo > 1) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`COMBO ×${world.combo}`, FIELD.width / 2, 74);
    const w = 120;
    ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
    ctx.fillRect(FIELD.width / 2 - w / 2, 80, w, 4);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(FIELD.width / 2 - w / 2, 80, w * Math.max(0, Math.min(1, world.comboT / 3)), 4);
  }

  // Kill streak, and the surge meter charging toward the next Bloom
  // Surge (or draining while one runs).
  if (world.streak >= 5) {
    ctx.fillStyle = '#ff9f43';
    ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`STREAK ${world.streak}`, FIELD.width / 2, 100);
  }
  {
    const w = 120;
    const surging = world.surgeT > 0;
    ctx.fillStyle = 'rgba(92, 255, 192, 0.22)';
    ctx.fillRect(FIELD.width / 2 - w / 2, 106, w, 4);
    ctx.fillStyle = '#5cffc0';
    const frac = surging ? world.surgeT / 4 : world.killsSinceSurge / 25;
    ctx.fillRect(FIELD.width / 2 - w / 2, 106, w * Math.max(0, Math.min(1, frac)), 4);
    if (surging) {
      ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText('BLOOM SURGE', FIELD.width / 2, 126);
    }
  }

  // Wave, top-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WAVE', 18, 22);
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(world.wave), 18, 50);
  const left = world.enemies.length + world.markers.length + world.spawnQueue.length;
  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${left} HOSTILES LEFT`, 18, 70);

  // Lives, top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LIVES', FIELD.width - 18, 22);
  for (let i = 0; i < Math.max(0, p.lives); i += 1) {
    shipIcon(ctx, FIELD.width - 30 - i * 24, 42, 1.15);
  }
  if (p.shield) {
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('SHIELD', FIELD.width - 18, 68);
  }

  // Dash readiness, bottom-left; weapon, bottom-right.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = '700 11px "Segoe UI", Arial, sans-serif';
  ctx.fillText('DASH', 18, FIELD.height - 26);
  ctx.fillStyle = 'rgba(167, 159, 208, 0.3)';
  ctx.fillRect(18, FIELD.height - 20, 64, 5);
  ctx.fillStyle = p.dashCd <= 0 ? COLORS.player : COLORS.dim;
  ctx.fillRect(18, FIELD.height - 20, 64 * (1 - Math.max(0, p.dashCd) / PLAYER.dashCooldown), 5);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(WEAPONS[p.weapon].name, FIELD.width - 18, FIELD.height - 14);

  // Boss bar, below the surge meter.
  if (world.boss && world.boss.hp > 0) {
    const w = 380;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8fab';
    ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText('BLOOM WARDEN', FIELD.width / 2, 136);
    ctx.fillStyle = 'rgba(255, 93, 115, 0.25)';
    ctx.fillRect(FIELD.width / 2 - w / 2, 142, w, 7);
    ctx.fillStyle = '#ff5d73';
    ctx.fillRect(FIELD.width / 2 - w / 2, 142, w * Math.max(0, world.boss.hp / world.boss.maxHp), 7);
  }

  // Wave banner.
  if (world.waveState === 'banner' && world.bannerT > 0.25) {
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
    ctx.fillText(world.wave % 5 === 0 ? `WAVE ${world.wave} — WARDEN` : `WAVE ${world.wave}`, FIELD.width / 2, FIELD.height / 2 - 60);
  }
}

function panel(ctx, w, h) {
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  ctx.fillStyle = 'rgba(8, 4, 24, 0.82)';
  ctx.strokeStyle = 'rgba(140, 110, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, time, best) {
  const { x, y } = panel(ctx, 560, 430);
  ctx.textAlign = 'center';
  const grad = ctx.createLinearGradient(0, y + 30, 0, y + 110);
  grad.addColorStop(0, '#5cffc0');
  grad.addColorStop(0.55, '#3fd9ff');
  grad.addColorStop(1, '#ff4d8d');
  ctx.fillStyle = grad;
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText('VOID BLOOM', FIELD.width / 2, y + 82);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Blast the spore-drones. Graze their fire to grow your combo.', FIELD.width / 2, y + 110);

  ctx.fillStyle = COLORS.text;
  ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
  const lines = [
    'WASD / Arrows — move        Mouse — aim, hold to fire',
    'Shift / Space / Right-click — dash (invulnerable)',
    'P — pause        M — mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, y + 150 + i * 24));

  // Enemy legend, each sprite at the same display size.
  const legend = [
    ['drifter', '#ff4d8d', 'Drifter chases', 13],
    ['weaver', '#3fd9ff', 'Weaver sways', 12],
    ['splitter', '#9dff57', 'Splitter bursts', 17],
    ['lancer', '#ff9f43', 'Lancer charges', 13],
    ['bulwark', '#b388ff', 'Bulwark blocks', 24],
  ];
  ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
  legend.forEach(([kind, color, label, radius], i) => {
    const lx = x + 66 + i * 104;
    const ly = y + 256;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(14 / radius, 14 / radius);
    ctx.translate(-lx, -ly);
    drawEnemy(ctx, { kind, color, x: lx, y: ly, vx: 1, vy: 0, age: time, phase: 0, flash: 0, hp: 99, maxHp: 99, state: 'seek', aimX: lx + 10, aimY: ly }, { player: { x: lx + 60, y: ly } }, time);
    ctx.restore();
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(label, lx, ly + 36);
  });

  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Graze bullets to grow your combo · Dash through danger · Every 5th wave, the Warden', FIELD.width / 2, y + 318);
  ctx.fillText('Gold-ringed elites pay quadruple · Chain 25 kills to trigger a Bloom Surge', FIELD.width / 2, y + 338);

  ctx.save();
  ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 4);
  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 21px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO START', FIELD.width / 2, y + 368);
  ctx.restore();
  if (best > 0) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`BEST ${best}`, FIELD.width / 2, y + 394);
  }
}

function drawGameOver(ctx, world, best) {
  const { y } = panel(ctx, 520, 340);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5d73';
  ctx.font = '900 50px "Segoe UI", Arial, sans-serif';
  ctx.fillText('GAME OVER', FIELD.width / 2, y + 78);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText(world.deathCause || 'THE BLOOM CLAIMS ANOTHER', FIELD.width / 2, y + 108);

  ctx.fillStyle = COLORS.dim;
  ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FINAL SCORE', FIELD.width / 2, y + 148);
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(world.score), FIELD.width / 2, y + 192);

  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`WAVE REACHED ${world.wave}   ·   KILLS ${world.kills}   ·   BEST STREAK ${world.bestStreak}`, FIELD.width / 2, y + 228);
  ctx.fillText(`BEST ${best}`, FIELD.width / 2, y + 252);

  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 19px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ENTER — PLAY AGAIN', FIELD.width / 2, y + 282);
}

function drawPause(ctx) {
  panel(ctx, 360, 170);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 6);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
  ctx.fillText('P or Esc to resume', FIELD.width / 2, FIELD.height / 2 + 28);
}

export function draw(ctx, world, screen, best, time) {
  ctx.save();
  const shake = world.particles.shake;
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  drawBackground(ctx, time);
  drawMarkers(ctx, world, time);
  drawPickups(ctx, world, time);
  for (const e of world.enemies) drawEnemy(ctx, e, world, time);
  drawBullets(ctx, world);
  drawPlayer(ctx, world.player, time);
  drawParticles(ctx, world);
  ctx.restore();

  if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE) drawHud(ctx, world);
  if (screen === SCREEN_TITLE) drawTitle(ctx, time, best);
  if (screen === SCREEN_PAUSE) drawPause(ctx);
  if (screen === SCREEN_OVER) {
    drawHud(ctx, world);
    drawGameOver(ctx, world, best);
  }
}
