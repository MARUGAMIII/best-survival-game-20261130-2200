// The vale: one valley, procedurally grown from a seed — pine woods, boulders,
// berry bushes, tall grass, ponds and clearings — plus everything the survivor
// builds in it (campfires, palisades, torches) and harvests from it.

import { WORLD_W, WORLD_H, DENSITY, YIELD } from './tune.js';
import { makeRng, spread, whole, clamp, distSq } from './rng.js';

export const TREE = 'tree';
export const ROCK = 'rock';
export const BUSH = 'bush';
export const GRASS = 'grass';

export function growVale(seed) {
  const rng = makeRng(seed);
  const vale = {
    seed,
    trees: [],
    rocks: [],
    bushes: [],
    grass: [],
    flowers: [],
    ponds: [],
    structures: [], // { kind: 'campfire'|'palisade'|'torch', x, y, hp, lit, ... }
    drops: [], // { kind: 'meat'|'berry'|'wood'|'stone', x, y, amount, bob }
    motes: [], // particles { x, y, vx, vy, life, maxLife, size, color, kind }
    labels: [], // floating "+1 Wood" texts { x, y, text, life, color }
  };

  // Ponds first: everything else keeps its distance from water.
  for (let i = 0; i < DENSITY.ponds; i++) {
    vale.ponds.push({
      x: spread(rng, 300, WORLD_W - 300),
      y: spread(rng, 300, WORLD_H - 300),
      r: spread(rng, 90, 150),
    });
  }

  const clearOfWater = (x, y, pad) =>
    vale.ponds.every((p) => distSq(x, y, p.x, p.y) > (p.r + pad) * (p.r + pad));
  const inside = (x, y, m) => x > m && x < WORLD_W - m && y > m && y < WORLD_H - m;

  const scatter = (count, gap, pad, make) => {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard++;
      const x = spread(rng, 60, WORLD_W - 60);
      const y = spread(rng, 60, WORLD_H - 60);
      if (!inside(x, y, 70) || !clearOfWater(x, y, pad)) continue;
      if (placed.some((p) => distSq(x, y, p.x, p.y) < gap * gap)) continue;
      // Keep the spawn clearing open so the survivor starts somewhere readable.
      if (distSq(x, y, WORLD_W / 2, WORLD_H / 2) < 150 * 150) continue;
      placed.push(make(x, y));
    }
    return placed;
  };

  vale.trees = scatter(DENSITY.trees, 95, 30, (x, y) => ({
    kind: TREE, x, y, hits: YIELD.treeHits, maxHits: YIELD.treeHits,
    size: spread(rng, 0.85, 1.25), sway: rng() * Math.PI * 2, alive: true,
  }));
  vale.rocks = scatter(DENSITY.rocks, 110, 20, (x, y) => ({
    kind: ROCK, x, y, hits: YIELD.rockHits, maxHits: YIELD.rockHits,
    size: spread(rng, 0.8, 1.3), alive: true,
  }));
  vale.bushes = scatter(DENSITY.bushes, 130, 20, (x, y) => ({
    kind: BUSH, x, y, berries: YIELD.bushBerries, regrow: 0,
    size: spread(rng, 0.85, 1.15), alive: true,
  }));
  vale.grass = scatter(DENSITY.grass, 55, 10, (x, y) => ({
    kind: GRASS, x, y, hits: 1, size: spread(rng, 0.8, 1.3), alive: true,
  }));
  for (let i = 0; i < DENSITY.flowers; i++) {
    const x = spread(rng, 50, WORLD_W - 50);
    const y = spread(rng, 50, WORLD_H - 50);
    if (clearOfWater(x, y, 0)) vale.flowers.push({ x, y, hue: whole(rng, 0, 5), size: spread(rng, 0.7, 1.2) });
  }
  return vale;
}

/** The nearest harvestable thing of any kind within `reach` of a point. */
export function nearestHarvest(vale, x, y, reach) {
  let best = null;
  let bestD = reach * reach;
  const scan = (list) => {
    for (const item of list) {
      if (!item.alive) continue;
      if (item.kind === BUSH && item.berries <= 0) continue;
      const d = distSq(x, y, item.x, item.y);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
  };
  scan(vale.trees);
  scan(vale.rocks);
  scan(vale.bushes);
  scan(vale.grass);
  return best;
}

/** Take one hit from a resource. Returns what the survivor got, or null. */
export function takeHarvest(vale, item) {
  if (item.kind === TREE) {
    item.hits -= 1;
    puffLeaves(vale, item.x, item.y - 20, 6);
    if (item.hits <= 0) {
      item.alive = false;
      puffLeaves(vale, item.x, item.y - 30, 14);
      return { kind: 'wood', amount: YIELD.treeWood, finished: true };
    }
    return { kind: 'wood', amount: 1, finished: false };
  }
  if (item.kind === ROCK) {
    item.hits -= 1;
    puffChips(vale, item.x, item.y, 5);
    if (item.hits <= 0) {
      item.alive = false;
      return { kind: 'stone', amount: YIELD.rockStone, finished: true };
    }
    return { kind: 'stone', amount: 1, finished: false };
  }
  if (item.kind === BUSH) {
    if (item.berries <= 0) return null;
    item.berries -= 1;
    if (item.berries === 0) item.regrow = YIELD.bushRegrowSeconds;
    return { kind: 'berry', amount: 1, finished: false };
  }
  if (item.kind === GRASS) {
    item.alive = false;
    return { kind: 'fiber', amount: YIELD.grassFiber, finished: true };
  }
  return null;
}

/** A structure the survivor placed. Palisades block wolves; fires and torches give light. */
export function raiseStructure(vale, kind, x, y) {
  const s = { kind, x, y, lit: true, hp: kind === 'palisade' ? 40 : 0, flicker: Math.random() * 10 };
  if (kind === 'campfire') s.radius = 270;
  if (kind === 'torch') s.radius = 165;
  vale.structures.push(s);
  return s;
}

export function structuresOf(vale, kind) {
  return vale.structures.filter((s) => s.kind === kind);
}

export function nearestCampfire(vale, x, y, reach) {
  let best = null;
  let bestD = reach * reach;
  for (const s of vale.structures) {
    if (s.kind !== 'campfire') continue;
    const d = distSq(x, y, s.x, s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** Is a point blocked by a palisade? Used for wolves and the survivor. */
export function blockedByPalisade(vale, x, y, radius) {
  for (const s of vale.structures) {
    if (s.kind !== 'palisade') continue;
    if (Math.abs(x - s.x) < 26 + radius && Math.abs(y - s.y) < 26 + radius) return s;
  }
  return null;
}

export function dropLoot(vale, kind, x, y, amount) {
  vale.drops.push({ kind, x: clamp(x, 30, WORLD_W - 30), y: clamp(y, 30, WORLD_H - 30), amount, bob: Math.random() * 6 });
}

export function addLabel(vale, x, y, text, color) {
  vale.labels.push({ x, y, text, life: 1.1, maxLife: 1.1, color });
}

export function puffLeaves(vale, x, y, n) {
  for (let i = 0; i < n; i++) {
    vale.motes.push({
      x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 40, vy: 20 + Math.random() * 40,
      life: 0.9 + Math.random() * 0.5, maxLife: 1.4, size: 3 + Math.random() * 3,
      color: Math.random() < 0.5 ? '#4c8a3a' : '#6fae4e', kind: 'leaf',
    });
  }
}

export function puffChips(vale, x, y, n) {
  for (let i = 0; i < n; i++) {
    vale.motes.push({
      x, y: y - 6,
      vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60,
      life: 0.5 + Math.random() * 0.3, maxLife: 0.8, size: 2 + Math.random() * 2,
      color: '#a9a9b2', kind: 'chip',
    });
  }
}

export function puffBlood(vale, x, y, n) {
  for (let i = 0; i < n; i++) {
    vale.motes.push({
      x, y,
      vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
      life: 0.4 + Math.random() * 0.3, maxLife: 0.7, size: 2.5 + Math.random() * 2.5,
      color: '#b03030', kind: 'blood',
    });
  }
}

export function puffEmbers(vale, x, y, n) {
  for (let i = 0; i < n; i++) {
    vale.motes.push({
      x: x + (Math.random() - 0.5) * 22, y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 12, vy: -28 - Math.random() * 45,
      life: 0.7 + Math.random() * 0.7, maxLife: 1.4, size: 2 + Math.random() * 2.5,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7b2f', kind: 'ember',
    });
  }
}

export function puffFireflies(vale, x, y, n) {
  for (let i = 0; i < n; i++) {
    vale.motes.push({
      x: x + (Math.random() - 0.5) * 500, y: y + (Math.random() - 0.5) * 340,
      vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14,
      life: 2 + Math.random() * 2, maxLife: 4, size: 2 + Math.random() * 1.5,
      color: '#d8ff7a', kind: 'firefly',
    });
  }
}

/** Advance motes, labels and berry-bush regrowth. */
export function tickValeFx(vale, dt) {
  for (let i = vale.motes.length - 1; i >= 0; i--) {
    const p = vale.motes[i];
    p.life -= dt;
    if (p.life <= 0) {
      vale.motes.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'leaf') p.vy += 30 * dt;
    if (p.kind === 'chip' || p.kind === 'blood') p.vy += 220 * dt;
    if (p.kind === 'firefly') {
      p.vx += (Math.random() - 0.5) * 20 * dt;
      p.vy += (Math.random() - 0.5) * 20 * dt;
    }
  }
  for (let i = vale.labels.length - 1; i >= 0; i--) {
    const f = vale.labels[i];
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) vale.labels.splice(i, 1);
  }
  for (const b of vale.bushes) {
    if (b.berries < YIELD.bushBerries && b.regrow > 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = YIELD.bushBerries;
    }
  }
  for (const d of vale.drops) d.bob += dt * 3;
}
