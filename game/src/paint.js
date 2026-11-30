// Every pixel of Emberwild: the valley, its creatures, the firelight, and the HUD.
// Nothing here changes the rules — it only shows them, in the same art as the world.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, SURVIVOR, WOLF_TUNE } from './tune.js';
import { clamp, mix, makeRng, spread } from './rng.js';
import { RECIPES, canAfford } from './recipes.js';
import { structuresOf } from './vale.js';

const LIGHT_LAYER = document.createElement('canvas');
LIGHT_LAYER.width = VIEW_W;
LIGHT_LAYER.height = VIEW_H;
const LIGHT_CTX = LIGHT_LAYER.getContext('2d');

let groundCanvas = null;
let groundSeed = -1;

/** Daylight 0..1 and the colour the world is tinted with, from time-of-day. */
export function lightFor(timeOfDay) {
  // t: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
  const t = timeOfDay;
  let day = 0;
  let tint = '#fff2c8';
  if (t < 0.06) { day = mix(0.35, 1, t / 0.06); tint = '#ffd9a0'; }
  else if (t < 0.42) { day = 1; tint = '#fff2c8'; }
  else if (t < 0.52) { day = mix(1, 0.12, (t - 0.42) / 0.1); tint = '#ff9a5c'; }
  else if (t < 0.92) { day = 0.12; tint = '#5a6ea8'; }
  else { day = mix(0.12, 0.35, (t - 0.92) / 0.08); tint = '#ffb37a'; }
  return { day, darkness: 1 - day, tint };
}

export function isNight(timeOfDay) {
  return timeOfDay >= 0.52 && timeOfDay < 0.92;
}

function paintGround(vale) {
  groundCanvas = document.createElement('canvas');
  groundCanvas.width = WORLD_W;
  groundCanvas.height = WORLD_H;
  const g = groundCanvas.getContext('2d');
  const rng = makeRng(vale.seed * 7 + 3);
  g.fillStyle = '#5d8f4a';
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  // Mottled grass: thousands of soft darker/lighter patches.
  for (let i = 0; i < 2600; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 12 + rng() * 42;
    g.fillStyle = rng() < 0.5 ? 'rgba(46,110,52,0.20)' : 'rgba(140,180,90,0.16)';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.7, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Dirt clearings.
  for (let i = 0; i < 14; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 40 + rng() * 80;
    g.fillStyle = 'rgba(138,107,70,0.28)';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.62, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Tiny grass blades.
  g.strokeStyle = 'rgba(30,80,34,0.5)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 5200; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 6, y - 4 - rng() * 5);
    g.stroke();
  }
  // Flowers.
  for (const f of vale.flowers) {
    const hues = ['#e8e8f0', '#f2c94c', '#e88bb0', '#c98bf2', '#f28c5a', '#8bd8e8'];
    g.fillStyle = hues[f.hue % hues.length];
    g.beginPath();
    g.arc(f.x, f.y, 3.4 * f.size, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2d13c';
    g.beginPath();
    g.arc(f.x, f.y, 1.5, 0, Math.PI * 2);
    g.fill();
  }
  groundSeed = vale.seed;
}

// ---- small drawing helpers ----

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function disc(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function rrect(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function label(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function meter(ctx, x, y, w, h, frac, fill, bg = 'rgba(0,0,0,0.55)') {
  rrect(ctx, x, y, w, h, h / 2, bg);
  if (frac > 0) {
    const fw = Math.max(h, w * clamp(frac, 0, 1));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, fw - 2, h - 2, (h - 2) / 2);
    ctx.fill();
  }
}

export function drawItemIcon(ctx, kind, x, y, s) {
  const u = s / 24;
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-7 * u, -4 * u, 14 * u, 8 * u);
    ctx.fillStyle = '#8a6b46';
    ctx.beginPath();
    ctx.arc(7 * u, 0, 4 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.arc(7 * u, 0, 2.2 * u, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#8d8d94';
    ctx.beginPath();
    ctx.moveTo(-8 * u, 5 * u);
    ctx.lineTo(-4 * u, -6 * u);
    ctx.lineTo(5 * u, -6 * u);
    ctx.lineTo(8 * u, 5 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6a6a72';
    ctx.beginPath();
    ctx.moveTo(-4 * u, -6 * u);
    ctx.lineTo(5 * u, -6 * u);
    ctx.lineTo(2 * u, 1 * u);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'fiber') {
    ctx.strokeStyle = '#b7c25e';
    ctx.lineWidth = 2 * u;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5 * u, 7 * u);
      ctx.quadraticCurveTo(i * 7 * u, -2 * u, i * 3 * u, -8 * u);
      ctx.stroke();
    }
  } else if (kind === 'berry') {
    ctx.fillStyle = '#c0392b';
    for (const [bx, by] of [[-4, 3], [4, 2], [0, -5]]) {
      ctx.beginPath();
      ctx.arc(bx * u, by * u, 4.4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e88';
    ctx.beginPath();
    ctx.arc(-5 * u, 1 * u, 1.4 * u, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'meat') {
    ctx.fillStyle = '#c65a4a';
    ctx.beginPath();
    ctx.ellipse(0, 1 * u, 8 * u, 6 * u, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e8dc';
    ctx.beginPath();
    ctx.arc(8 * u, -4 * u, 2.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10 * u, 6 * u, 2.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2e8dc';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(7 * u, -3 * u);
    ctx.lineTo(9 * u, 5 * u);
    ctx.stroke();
  } else if (kind === 'cooked') {
    ctx.fillStyle = '#a34a28';
    ctx.beginPath();
    ctx.ellipse(0, 1 * u, 8 * u, 6 * u, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e8dc';
    ctx.beginPath();
    ctx.arc(8 * u, -4 * u, 2.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.moveTo(-2 * u, -8 * u);
    ctx.quadraticCurveTo(-4 * u, -12 * u, -2 * u, -15 * u);
    ctx.stroke();
  } else if (kind === 'bandage') {
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(-9 * u, -5 * u, 18 * u, 10 * u);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-2 * u, -5 * u, 4 * u, 10 * u);
    ctx.fillRect(-9 * u, -2 * u, 18 * u, 4 * u);
  } else if (kind === 'torch') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-2 * u, -2 * u, 4 * u, 10 * u);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(0, -5 * u, 5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath();
    ctx.arc(0, -5 * u, 2.6 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- world pieces ----

function drawPond(ctx, pond, time) {
  const grad = ctx.createRadialGradient(pond.x, pond.y, pond.r * 0.2, pond.x, pond.y, pond.r);
  grad.addColorStop(0, '#4d8f9e');
  grad.addColorStop(1, '#2c5a68');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.r * 0.6, pond.r * 0.4, 0.2 + Math.sin(time * 0.4) * 0.05, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 0.7 + tree.sway) * 3 * tree.size;
  const s = tree.size;
  // Shadow.
  ellipse(ctx, tree.x + 6, tree.y + 4, 26 * s, 9 * s, 'rgba(0,0,0,0.22)');
  // Trunk.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(tree.x - 4 * s, tree.y - 22 * s, 8 * s, 26 * s);
  // Canopy: three stacked cones of pine green.
  const layers = [
    [0, -58, 26], [0, -40, 32], [0, -20, 36],
  ];
  for (const [dx, dy, r] of layers) {
    ctx.fillStyle = '#2c5a26';
    ctx.beginPath();
    ctx.moveTo(tree.x + dx + sway * 0.4 - r * s, tree.y + dy * s + 12 * s);
    ctx.lineTo(tree.x + dx + sway, tree.y + dy * s - 16 * s);
    ctx.lineTo(tree.x + dx + sway * 0.4 + r * s, tree.y + dy * s + 12 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#3f7a34';
  ctx.beginPath();
  ctx.moveTo(tree.x + sway * 0.4 - 26 * s, tree.y - 46 * s);
  ctx.lineTo(tree.x + sway, tree.y - 74 * s);
  ctx.lineTo(tree.x + sway * 0.4 + 26 * s, tree.y - 46 * s);
  ctx.closePath();
  ctx.fill();
  if (tree.hits < tree.maxHits) {
    // Chop marks show the tree is being worked on.
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tree.x - 6 * s, tree.y - 14 * s);
    ctx.lineTo(tree.x + 4 * s, tree.y - 8 * s);
    ctx.stroke();
  }
}

function drawRock(ctx, rock) {
  const s = rock.size;
  ellipse(ctx, rock.x + 4, rock.y + 6, 24 * s, 8 * s, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = '#6a6a72';
  ctx.beginPath();
  ctx.moveTo(rock.x - 22 * s, rock.y + 8 * s);
  ctx.lineTo(rock.x - 14 * s, rock.y - 16 * s);
  ctx.lineTo(rock.x + 6 * s, rock.y - 20 * s);
  ctx.lineTo(rock.x + 22 * s, rock.y + 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(rock.x - 18 * s, rock.y + 6 * s);
  ctx.lineTo(rock.x - 12 * s, rock.y - 12 * s);
  ctx.lineTo(rock.x + 4 * s, rock.y - 15 * s);
  ctx.lineTo(rock.x + 16 * s, rock.y + 6 * s);
  ctx.closePath();
  ctx.fill();
  if (rock.hits < rock.maxHits) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rock.x - 6 * s, rock.y - 8 * s);
    ctx.lineTo(rock.x + 6 * s, rock.y - 2 * s);
    ctx.stroke();
  }
}

function drawBush(ctx, bush) {
  const s = bush.size;
  ellipse(ctx, bush.x + 4, bush.y + 4, 20 * s, 7 * s, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = '#2c5a26';
  ctx.beginPath();
  ctx.arc(bush.x - 8 * s, bush.y - 4 * s, 11 * s, 0, Math.PI * 2);
  ctx.arc(bush.x + 8 * s, bush.y - 4 * s, 11 * s, 0, Math.PI * 2);
  ctx.arc(bush.x, bush.y - 12 * s, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f7a34';
  ctx.beginPath();
  ctx.arc(bush.x, bush.y - 10 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < bush.berries; i++) {
    const a = -0.6 + i * 0.7;
    disc(ctx, bush.x + Math.cos(a) * 10 * s, bush.y - 10 * s + Math.sin(a) * 6 * s, 3.4 * s, '#c0392b');
  }
}

function drawGrassTuft(ctx, g, time) {
  const s = g.size;
  const bend = Math.sin(time * 1.1 + g.x * 0.05) * 2;
  ctx.strokeStyle = '#7fae4e';
  ctx.lineWidth = 2;
  for (const dx of [-5, 0, 5]) {
    ctx.beginPath();
    ctx.moveTo(g.x + dx * s, g.y);
    ctx.quadraticCurveTo(g.x + dx * s + bend, g.y - 8 * s, g.x + dx * s + bend * 1.6, g.y - 13 * s);
    ctx.stroke();
  }
}

function drawCampfire(ctx, b, time) {
  const flick = Math.sin(time * 9 + b.flicker) * 0.5 + Math.sin(time * 23 + b.flicker * 2) * 0.3;
  // Stone ring.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    disc(ctx, b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 12, 5, '#7a7a82');
  }
  // Logs.
  ctx.strokeStyle = '#5a3a22';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(b.x - 14, b.y + 4);
  ctx.lineTo(b.x + 14, b.y - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b.x + 14, b.y + 4);
  ctx.lineTo(b.x - 14, b.y - 4);
  ctx.stroke();
  // Flames: two layered teardrops that wobble with the flicker.
  const h1 = 30 + flick * 5;
  const h2 = 20 + flick * 4;
  ctx.fillStyle = '#ff7b2f';
  ctx.beginPath();
  ctx.moveTo(b.x - 11, b.y);
  ctx.quadraticCurveTo(b.x - 8, b.y - h1, b.x + flick * 2, b.y - h1 - 8);
  ctx.quadraticCurveTo(b.x + 9, b.y - h1 * 0.6, b.x + 11, b.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(b.x - 7, b.y);
  ctx.quadraticCurveTo(b.x - 5, b.y - h2, b.x + flick * 2, b.y - h2 - 5);
  ctx.quadraticCurveTo(b.x + 6, b.y - h2 * 0.6, b.x + 7, b.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.ellipse(b.x + flick, b.y - 6, 4, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTorch(ctx, b, time) {
  const flick = Math.sin(time * 11 + b.flicker) * 1.5;
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(b.x - 3, b.y - 8, 6, 18);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.ellipse(b.x + flick * 0.4, b.y - 14, 6, 9 + flick * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7b2f';
  ctx.beginPath();
  ctx.ellipse(b.x + flick * 0.4, b.y - 12, 3.4, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPalisade(ctx, b) {
  // Three upright logs bound by a rope.
  for (const dx of [-14, 0, 14]) {
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(b.x + dx - 6, b.y - 20, 12, 40);
    ctx.fillStyle = '#8a6b46';
    ctx.beginPath();
    ctx.moveTo(b.x + dx - 6, b.y - 20);
    ctx.lineTo(b.x + dx, b.y - 28);
    ctx.lineTo(b.x + dx + 6, b.y - 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(b.x - 20, b.y - 4, 40, 5);
  if (b.hp < 40) {
    // Damage shows as cracks.
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x - 8, b.y - 16);
    ctx.lineTo(b.x + 2, b.y - 4);
    ctx.lineTo(b.x - 4, b.y + 8);
    ctx.stroke();
  }
}

function drawDrop(ctx, d) {
  const bobY = Math.sin(d.bob) * 3;
  const glow = ctx.createRadialGradient(d.x, d.y + bobY, 0, d.x, d.y + bobY, 20);
  glow.addColorStop(0, 'rgba(255,220,120,0.5)');
  glow.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(d.x, d.y + bobY, 20, 0, Math.PI * 2);
  ctx.fill();
  drawItemIcon(ctx, d.kind, d.x, d.y + bobY, 26);
  label(ctx, `x${d.amount}`, d.x + 14, d.y + bobY - 12, 12, '#ffe9a8', 'left', '700');
}

// ---- creatures ----

function drawSurvivor(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(time * 2) * 1;
  const hurt = p.hurtFlash > 0;
  // Shadow.
  ellipse(ctx, p.x, p.y + 14, 16, 6, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  // Cloak body, with a pale rim so the survivor reads on dark grass.
  ctx.strokeStyle = 'rgba(232,220,170,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.quadraticCurveTo(-15, -6, -8, -12);
  ctx.lineTo(8, -12);
  ctx.quadraticCurveTo(15, -6, 13, 12);
  ctx.quadraticCurveTo(0, 17, -13, 12);
  ctx.closePath();
  ctx.fillStyle = hurt ? '#c0392b' : '#5d8148';
  ctx.fill();
  ctx.stroke();
  // Hood + face.
  ctx.fillStyle = hurt ? '#a93226' : '#4a6b3a';
  ctx.beginPath();
  ctx.arc(0, -16, 10, 0, Math.PI * 2);
  ctx.fill();
  const fx = Math.cos(p.facing) * 3;
  const fy = Math.sin(p.facing) * 3;
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(fx, -16 + fy, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes look where the survivor faces.
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(fx - 2.4, -17 + fy, 1.4, 0, Math.PI * 2);
  ctx.arc(fx + 2.4, -17 + fy, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // The axe (or fists) in hand, pointing at the facing.
  const hx = Math.cos(p.facing) * 16;
  const hy = Math.sin(p.facing) * 16;
  if (p.hasAxe) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx * 0.4, hy * 0.4);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#b9c0c8';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(p.facing) * 4, hy + Math.sin(p.facing) * 4, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while attacking.
  if (p.swing > 0) {
    const a0 = p.swingAngle - 1.1 + (1 - p.swing) * 1.6;
    ctx.strokeStyle = `rgba(255,240,180,${0.85 * p.swing})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, a0, a0 + 1.1);
    ctx.stroke();
  }
  // Harvest progress ring above the head.
  if (p.harvestTarget && p.harvestNeed > 0) {
    const frac = clamp(p.harvestProgress / p.harvestNeed, 0, 1);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -30, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#c9f29a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -30, 9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function wolfEyePositions(w, time) {
  // Head is at the front of the body, along the facing; eyes sit either side.
  const hx = w.x + Math.cos(w.facing) * 16;
  const hy = w.y + Math.sin(w.facing) * 10;
  const px = Math.cos(w.facing + Math.PI / 2);
  const py = Math.sin(w.facing + Math.PI / 2);
  const bob = Math.sin(time * 3 + w.walkPhase) * 0.8;
  return [
    { x: hx + px * 4.5, y: hy + py * 4.5 - 4 + bob * 0.3 },
    { x: hx - px * 4.5, y: hy - py * 4.5 - 4 + bob * 0.3 },
  ];
}

function drawWolf(ctx, w, time, night) {
  const bob = Math.sin(w.walkPhase) * 2;
  const flash = w.flash > 0;
  // Shadow.
  ellipse(ctx, w.x, w.y + 12, 20, 7, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(w.x, w.y + bob * 0.3);
  // A thick dark outline first, so the wolf reads against firelit grass and
  // against the night — this is what makes the threat visible at a glance.
  ctx.strokeStyle = 'rgba(10,10,14,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Body.
  ctx.fillStyle = flash ? '#c9c9c9' : '#7d7d88';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Back ridge, darker.
  ctx.fillStyle = flash ? '#a9a9b2' : '#5f5f68';
  ctx.beginPath();
  ctx.ellipse(-2, -5, 18, 7, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Head.
  const hx = Math.cos(w.facing) * 20;
  const hy = Math.sin(w.facing) * 11;
  ctx.strokeStyle = 'rgba(10,10,14,0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(hx, hy - 4, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = flash ? '#c9c9c9' : '#8a8a95';
  ctx.beginPath();
  ctx.arc(hx, hy - 4, 11, 0, Math.PI * 2);
  ctx.fill();
  // Snout.
  ctx.fillStyle = flash ? '#b5b5be' : '#6e6e78';
  ctx.beginPath();
  ctx.ellipse(hx + Math.cos(w.facing) * 10, hy - 4 + Math.sin(w.facing) * 5, 7, 4.5, w.facing, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = flash ? '#b5b5be' : '#6e6e78';
  for (const s of [-1, 1]) {
    const ex = hx + Math.cos(w.facing + s * 0.7) * 8;
    const ey = hy - 12 + Math.sin(w.facing + s * 0.7) * 3;
    ctx.beginPath();
    ctx.moveTo(ex - 4, ey + 3);
    ctx.lineTo(ex, ey - 6);
    ctx.lineTo(ex + 4, ey + 3);
    ctx.closePath();
    ctx.fill();
  }
  // Tail, wagging with the walk.
  const wag = Math.sin(w.walkPhase * 1.4) * 6;
  ctx.strokeStyle = flash ? '#c9c9c9' : '#5f5f68';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.quadraticCurveTo(-32, -6 + wag, -34, -12 + wag);
  ctx.stroke();
  // Legs, mid-stride.
  ctx.strokeStyle = flash ? '#b5b5be' : '#5f5f68';
  ctx.lineWidth = 4;
  for (const [lx, ph] of [[-12, 0], [-4, Math.PI], [6, Math.PI * 0.5], [14, Math.PI * 1.5]]) {
    const lift = Math.max(0, Math.sin(w.walkPhase + ph)) * 4;
    ctx.beginPath();
    ctx.moveTo(lx, 8);
    ctx.lineTo(lx + Math.sin(w.walkPhase + ph) * 3, 14 - lift);
    ctx.stroke();
  }
  // Eyes: they glow at night — bigger, brighter, with a halo, so the threat
  // reads even in the dark. Drawn small here; the post-lighting pass re-glows them.
  const eyeColor = night ? '#ff5a35' : '#e8c84a';
  const eyeR = night ? 3.4 : 2.2;
  for (const e of wolfEyePositions({ x: 0, y: 0, facing: w.facing, walkPhase: w.walkPhase }, time)) {
    const ex = e.x;
    const ey = e.y - 4;
    if (night) {
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 10);
      g.addColorStop(0, 'rgba(255,90,53,0.9)');
      g.addColorStop(1, 'rgba(255,90,53,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    disc(ctx, ex, ey, eyeR, eyeColor);
    disc(ctx, ex, ey, eyeR * 0.45, '#1a0505');
  }
  // Health bar when hurt.
  if (w.hp < w.maxHp) {
    meter(ctx, -18, -30, 36, 5, w.hp / w.maxHp, '#e05a4a');
  }
  ctx.restore();
}

function drawMotes(ctx, motes) {
  for (const p of motes) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'firefly') {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 8);
      g.addColorStop(0, `rgba(216,255,122,${0.8 * a})`);
      g.addColorStop(1, 'rgba(216,255,122,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ember') {
      disc(ctx, p.x, p.y, p.size * a, p.color);
    } else {
      ctx.globalAlpha = a;
      disc(ctx, p.x, p.y, p.size, p.color);
      ctx.globalAlpha = 1;
    }
  }
}

function drawLabels(ctx, labels) {
  for (const f of labels) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    label(ctx, f.text, f.x, f.y, 14, f.color, 'center', '700');
  }
  ctx.globalAlpha = 1;
}

// ---- lighting ----

function applyLighting(ctx, game, cam) {
  const lc = LIGHT_CTX;
  const dark = game.light.darkness;
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  // Night darkness over the whole view.
  lc.fillStyle = `rgba(8,12,34,${0.62 * dark})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  // Warm tint at dawn/dusk.
  if (game.light.tint !== '#fff2c8') {
    lc.fillStyle = game.light.tint;
    lc.globalAlpha = 0.06 * dark + 0.03;
    lc.fillRect(0, 0, VIEW_W, VIEW_H);
    lc.globalAlpha = 1;
  }
  // Holes of light: campfires, torches, and the survivor's lantern glow.
  lc.globalCompositeOperation = 'destination-out';
  const holes = [];
  for (const s of game.vale.structures) {
    if (s.kind === 'campfire') holes.push({ x: s.x, y: s.y, r: s.radius });
    if (s.kind === 'torch') holes.push({ x: s.x, y: s.y, r: s.radius });
  }
  holes.push({ x: game.survivor.x, y: game.survivor.y, r: 130 });
  for (const h of holes) {
    const sx = h.x - cam.x;
    const sy = h.y - cam.y;
    const g = lc.createRadialGradient(sx, sy, h.r * 0.08, sx, sy, h.r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(sx, sy, h.r, 0, Math.PI * 2);
    lc.fill();
  }
  lc.globalCompositeOperation = 'source-over';
  // Moonlight: a faint wide glow so the night is never pitch black.
  if (dark > 0.3) {
    const g = lc.createRadialGradient(VIEW_W * 0.8, VIEW_H * 0.15, 0, VIEW_W * 0.8, VIEW_H * 0.15, 520);
    g.addColorStop(0, `rgba(160,180,255,${0.05 * dark})`);
    g.addColorStop(1, 'rgba(160,180,255,0)');
    lc.fillStyle = g;
    lc.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  ctx.drawImage(LIGHT_LAYER, 0, 0);
}

// After the night overlay: the wolves' red eyes shine through the dark, so the
// threat is unmistakable even where the firelight does not reach.
function drawWolfEyeGlow(ctx, game, cam) {
  if (!game.night) return;
  for (const w of game.wolves) {
    for (const e of wolfEyePositions(w, game.time)) {
      const ex = e.x - cam.x;
      const ey = e.y - 4 - cam.y;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 14);
      g.addColorStop(0, 'rgba(255,70,40,0.95)');
      g.addColorStop(0.35, 'rgba(255,70,40,0.45)');
      g.addColorStop(1, 'rgba(255,70,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, 14, 0, Math.PI * 2);
      ctx.fill();
      disc(ctx, ex, ey, 3.4, '#ff5a35');
      disc(ctx, ex, ey, 1.5, '#1a0505');
    }
  }
}

// ---- HUD ----

const PACK_SLOTS = [
  { kind: 'wood', name: 'Wood' },
  { kind: 'stone', name: 'Stone' },
  { kind: 'fiber', name: 'Fiber' },
  { kind: 'berry', name: 'Berry' },
  { kind: 'meat', name: 'Meat' },
  { kind: 'cooked', name: 'Cooked' },
  { kind: 'bandage', name: 'Bandage' },
  { kind: 'torch', name: 'Torch' },
];

function drawHUD(ctx, game) {
  const p = game.survivor;
  // Top-left panel: day/time, health, hunger, score.
  rrect(ctx, 14, 12, 300, 108, 10, 'rgba(10,14,10,0.62)');
  label(ctx, `Day ${game.day} — ${game.night ? 'Night' : 'Daytime'}`, 26, 30, 17, '#ffe9a8', 'left', '700');
  // Sun / moon dot: gold by day, pale blue by night (no emoji — headless
  // Chrome has no colour-emoji font and would draw a tofu box).
  disc(ctx, 296, 30, 8, game.night ? '#cdd8ff' : '#ffd94a');
  if (game.night) disc(ctx, 299, 28, 6, 'rgba(10,14,10,0.62)');
  label(ctx, 'HEALTH', 26, 56, 11, '#ffb3a0', 'left', '700');
  meter(ctx, 88, 48, 212, 14, p.health / 100, p.health < 30 ? '#e05a4a' : '#7ac74f');
  label(ctx, `${Math.ceil(p.health)}`, 304, 56, 12, '#ffffff', 'right', '700');
  label(ctx, 'HUNGER', 26, 80, 11, '#ffd27a', 'left', '700');
  meter(ctx, 88, 72, 212, 14, p.hunger / 100, p.hunger < 30 ? '#e0a44a' : '#e8b84a');
  label(ctx, `${Math.ceil(p.hunger)}`, 304, 80, 12, '#ffffff', 'right', '700');
  label(ctx, `Score ${game.score}   •   Wolves slain ${game.kills}   •   Best ${game.bestDays} days`, 26, 104, 12, '#cfe8c0', 'left', '600');

  // Objective line under the panel.
  if (game.objective) {
    ctx.font = '600 13px "Trebuchet MS", "Segoe UI", sans-serif';
    const w = ctx.measureText(game.objective).width;
    rrect(ctx, 14, 128, Math.min(1000, w + 40), 28, 8, 'rgba(10,14,10,0.55)');
    label(ctx, `➤ ${game.objective}`, 24, 143, 13, '#ffe9a8', 'left', '600');
  }

  // Bottom-left: the pack (inventory), 8 slots.
  const slotW = 62;
  const slotH = 52;
  const x0 = 14;
  const y0 = VIEW_H - slotH - 14;
  rrect(ctx, x0 - 6, y0 - 26, PACK_SLOTS.length * slotW + 12, slotH + 32, 10, 'rgba(10,14,10,0.62)');
  label(ctx, 'PACK', x0, y0 - 12, 11, '#cfe8c0', 'left', '700');
  PACK_SLOTS.forEach((slot, i) => {
    const x = x0 + i * slotW;
    rrect(ctx, x, y0, slotW - 6, slotH, 8, 'rgba(255,255,255,0.08)');
    drawItemIcon(ctx, slot.kind, x + 28, y0 + 20, 22);
    label(ctx, String(p.pack[slot.kind] || 0), x + 28, y0 + 42, 13, '#ffffff', 'center', '700');
  });
  label(ctx, 'Q berry · Z cooked · X raw · 7 bandage · E gather · C craft', 14, VIEW_H - 10, 11, 'rgba(255,255,255,0.75)', 'left', '600');

  // Message feed, bottom-right above the craft panel, right-aligned so no
  // line ever runs off the edge of the frame.
  let my = VIEW_H - 170;
  for (const m of game.messages) {
    const a = clamp(m.life / 2, 0, 1);
    ctx.globalAlpha = a;
    label(ctx, m.text, VIEW_W - 14, my, 13, m.color, 'right', '600');
    my += 20;
    ctx.globalAlpha = 1;
  }

  // Vignette: darkened edges pull the eye to the middle of the frame.
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Hurt flash.
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200,30,20,${0.25 * (p.hurtFlash / 0.5)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawCraftPanel(ctx, game) {
  const px = VIEW_W - 246;
  const py = 118;
  const pw = 230;
  rrect(ctx, px, py, pw, 30, 8, 'rgba(10,14,10,0.72)');
  label(ctx, game.craftOpen ? '▾ CRAFT  (C)' : '▸ CRAFT  (C)', px + 12, py + 16, 14, '#ffe9a8', 'left', '700');
  if (!game.craftOpen) return;
  RECIPES.forEach((r, i) => {
    const ry = py + 30 + i * 44;
    const afford = canAfford(game.survivor.pack, r.cost);
    rrect(ctx, px, ry, pw, 42, 8, game.placing === r.id ? 'rgba(255,210,122,0.35)' : 'rgba(10,14,10,0.72)');
    label(ctx, `${r.icon} ${r.name}`, px + 10, ry + 12, 13, afford ? '#ffffff' : '#9a9a9a', 'left', '700');
    label(ctx, `[${r.key}]`, px + pw - 10, ry + 12, 12, '#ffe9a8', 'right', '700');
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    label(ctx, cost, px + 10, ry + 30, 11, afford ? '#c9f29a' : '#ff9a7a', 'left', '600');
  });
  const by = py + 30 + RECIPES.length * 44;
  label(ctx, 'Click a recipe to build it. 1–6 are shortcuts.', px + 10, by + 12, 11, 'rgba(255,255,255,0.75)', 'left', '600');
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6,10,8,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  label(ctx, 'EMBERWILD', VIEW_W / 2, 250, 64, '#ffe9a8', 'center', '800');
  label(ctx, '— Survive the Vale —', VIEW_W / 2, 300, 22, '#cfe8c0', 'center', '600');
  label(ctx, 'Gather by day. Build before dark. The wolves come at night.', VIEW_W / 2, 344, 17, '#ffffff', 'center', '600');
  label(ctx, 'WASD move · mouse aim · click / Space attack · E gather', VIEW_W / 2, 384, 15, '#d8e8d0', 'center', '600');
  label(ctx, 'C craft · Q eat berry · Z cooked · X raw · 7 bandage · H help', VIEW_W / 2, 410, 15, '#d8e8d0', 'center', '600');
  const pulse = 0.6 + Math.sin(game.time * 3) * 0.4;
  ctx.globalAlpha = pulse;
  label(ctx, 'Click or press Enter to begin', VIEW_W / 2, 470, 19, '#ffe9a8', 'center', '700');
  ctx.globalAlpha = 1;
  if (game.bestDays > 0) label(ctx, `Best run: ${game.bestDays} day${game.bestDays === 1 ? '' : 's'}`, VIEW_W / 2, 510, 14, '#cfe8c0', 'center', '600');
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10,4,4,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  label(ctx, 'THE VALE CLAIMS YOU', VIEW_W / 2, 300, 44, '#ff9a7a', 'center', '800');
  label(ctx, game.deathCause, VIEW_W / 2, 348, 18, '#ffffff', 'center', '600');
  label(ctx, `You survived ${game.day} day${game.day === 1 ? '' : 's'} · ${game.kills} wolves slain · score ${game.score}`, VIEW_W / 2, 384, 16, '#ffe9a8', 'center', '600');
  label(ctx, 'Press R to try again', VIEW_W / 2, 440, 17, '#ffffff', 'center', '700');
}

function drawHelp(ctx, game) {
  ctx.fillStyle = 'rgba(6,10,8,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const lines = [
    ['HOW TO SURVIVE', 26, '#ffe9a8'],
    ['Move — WASD or arrow keys. Aim with the mouse.', 16, '#ffffff'],
    ['Gather — hold E near trees, rocks, bushes and grass.', 16, '#ffffff'],
    ['Attack — click or Space. The axe swing hits wolves in front of you.', 16, '#ffffff'],
    ['Build — press C, pick a recipe, click where it goes.', 16, '#ffffff'],
    ['Eat — Q berries, Z cooked meat, X raw meat (risky), 7 bandage.', 16, '#ffffff'],
    ['Cook — stand by a campfire and press 6 with raw meat.', 16, '#ffffff'],
    ['Wolves fear firelight. Stay near the fire after dark.', 16, '#ffd27a'],
    ['Hunger drains all day. Eat, or starve. Sleep is for the dead.', 16, '#ffd27a'],
    ['Press H to close this help.', 15, '#cfe8c0'],
  ];
  let y = 180;
  for (const [txt, size, color] of lines) {
    label(ctx, txt, VIEW_W / 2, y, size, color, 'center', size > 20 ? '800' : '600');
    y += size > 20 ? 48 : 32;
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,10,8,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  label(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2, 44, '#ffe9a8', 'center', '800');
  label(ctx, 'Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 44, 16, '#ffffff', 'center', '600');
}

function drawRain(ctx, game) {
  ctx.strokeStyle = 'rgba(180,200,230,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const d of game.rainDrops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 6, d.y + 18);
  }
  ctx.stroke();
}

function drawClouds(ctx, game) {
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (const c of game.clouds) {
    const sx = c.x - game.camera.x;
    const sy = c.y - game.camera.y;
    if (sx < -c.r || sx > VIEW_W + c.r || sy < -c.r || sy > VIEW_H + c.r) continue;
    ctx.beginPath();
    ctx.ellipse(sx, sy, c.r, c.r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- the frame ----

export function render(ctx, game) {
  const cam = game.camera;
  if (groundSeed !== game.vale.seed || !groundCanvas) paintGround(game.vale);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Ground, tinted by the time of day.
  ctx.drawImage(groundCanvas, -cam.x, -cam.y);
  ctx.fillStyle = game.light.tint;
  ctx.globalAlpha = game.light.darkness * 0.12;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const pond of game.vale.ponds) drawPond(ctx, pond, game.time);
  // Y-sorted drawables: things lower on the screen draw over things higher up.
  const drawables = [];
  for (const t of game.vale.trees) if (t.alive) drawables.push({ y: t.y, f: () => drawTree(ctx, t, game.time) });
  for (const r of game.vale.rocks) if (r.alive) drawables.push({ y: r.y, f: () => drawRock(ctx, r) });
  for (const b of game.vale.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b) });
  for (const g of game.vale.grass) if (g.alive) drawables.push({ y: g.y, f: () => drawGrassTuft(ctx, g, game.time) });
  for (const s of game.vale.structures) {
    if (s.kind === 'campfire') drawables.push({ y: s.y, f: () => drawCampfire(ctx, s, game.time) });
    else if (s.kind === 'torch') drawables.push({ y: s.y, f: () => drawTorch(ctx, s, game.time) });
    else drawables.push({ y: s.y, f: () => drawPalisade(ctx, s) });
  }
  for (const d of game.vale.drops) drawables.push({ y: d.y, f: () => drawDrop(ctx, d) });
  drawables.push({ y: game.survivor.y, f: () => drawSurvivor(ctx, game.survivor, game.time) });
  for (const w of game.wolves) drawables.push({ y: w.y, f: () => drawWolf(ctx, w, game.time, game.night) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();
  // Ghost preview while placing a structure.
  if (game.placing) {
    const gx = game.mouseWorld.x;
    const gy = game.mouseWorld.y;
    ctx.globalAlpha = 0.55;
    if (game.placing === 'campfire') drawCampfire(ctx, { x: gx, y: gy, flicker: 0 }, game.time);
    else if (game.placing === 'torch') drawTorch(ctx, { x: gx, y: gy, flicker: 0 }, game.time);
    else drawPalisade(ctx, { x: gx, y: gy, hp: 40 });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,210,122,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawMotes(ctx, game.vale.motes);
  drawLabels(ctx, game.vale.labels);
  ctx.restore();

  // Night darkness + firelight, then the wolves' eyes shining through it.
  if (game.light.darkness > 0.05) applyLighting(ctx, game, cam);
  drawWolfEyeGlow(ctx, game, cam);

  drawClouds(ctx, game);
  if (game.raining) drawRain(ctx, game);

  drawHUD(ctx, game);
  drawCraftPanel(ctx, game);

  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'over') drawGameOver(ctx, game);
  if (game.showHelp) drawHelp(ctx, game);
  if (game.paused) drawPaused(ctx);
}
