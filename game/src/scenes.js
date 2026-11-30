// Staged screenshot scenes: each one builds a real game state with the game's
// own functions — a fresh seeded world, real structures, real wolves, real
// inventory — then freezes time, so the frame is exactly what a short game
// looks like and the same seed always gives the same frame.

import { WORLD_W, WORLD_H } from './tune.js';
import { clamp } from './rng.js';
import { growVale, raiseStructure, puffEmbers, puffFireflies } from './vale.js';
import { makeSurvivor, makeWolf } from './creatures.js';
import { lightFor, isNight } from './paint.js';

function baseScene(game, helpers, { day, timeOfDay, health, hunger, pack, kills, built }) {
  game.vale = growVale(7);
  game.survivor = makeSurvivor(WORLD_W / 2, WORLD_H / 2);
  game.wolves = [];
  game.day = day;
  game.timeOfDay = timeOfDay;
  game.night = isNight(timeOfDay);
  game.light = lightFor(timeOfDay);
  game.survivor.health = health;
  game.survivor.hunger = hunger;
  Object.assign(game.survivor.pack, pack);
  game.kills = kills;
  game.builtCount = built;
  game.messages = [];
  game.placing = null;
  game.raining = false;
  game.rainDrops = [];
  game.craftOpen = false;
  game.showHelp = false;
  game.paused = false;
  helpers.recomputeScore();
}

function focusCamera(game) {
  const p = game.survivor;
  game.camera.x = clamp(p.x - 640, 0, Math.max(0, WORLD_W - 1280));
  game.camera.y = clamp(p.y - 400, 0, Math.max(0, WORLD_H - 800));
}

function buildCamp(game, x, y, withWalls) {
  raiseStructure(game.vale, 'campfire', x, y);
  if (withWalls) {
    raiseStructure(game.vale, 'palisade', x - 90, y + 70);
    raiseStructure(game.vale, 'palisade', x + 90, y + 70);
    raiseStructure(game.vale, 'palisade', x - 90, y - 70);
    raiseStructure(game.vale, 'torch', x - 120, y - 20);
    raiseStructure(game.vale, 'torch', x + 120, y - 20);
  }
}

function sceneNight(game, helpers) {
  baseScene(game, helpers, {
    day: 2, timeOfDay: 0.74, health: 82, hunger: 64,
    pack: { wood: 12, stone: 8, fiber: 6, berry: 4, meat: 2, cooked: 1, bandage: 1, torch: 2 },
    kills: 3, built: 5,
  });
  const p = game.survivor;
  p.hasAxe = true;
  const fx = p.x + 60;
  const fy = p.y + 40;
  buildCamp(game, fx, fy, true);
  // The pack closes in INSIDE the firelight: each wolf 130–175 px from the
  // campfire (light radius 270), so the flames light their grey coats and
  // their red eyes read clearly — one low in the foreground, two flanking
  // the survivor. A wolf outside the light would be a dark smudge; these
  // are the threat, lit and unmistakable.
  const spots = [
    [fx + 130, fy + 95], [fx - 150, fy + 60], [fx + 20, fy - 160],
  ];
  for (const [x, y] of spots) {
    const w = makeWolf(x, y, 2);
    w.facing = Math.atan2(p.y - y, p.x - x);
    game.wolves.push(w);
  }
  puffEmbers(game.vale, fx, fy - 10, 8);
  puffFireflies(game.vale, p.x, p.y, 10);
  game.craftOpen = true;
  game.objective = 'Night! Stay near the firelight — the wolves fear it';
  game.messages.push(
    { text: 'Night 2 falls — the wolves are coming.', color: '#ff9a7a', life: 6 },
    { text: '3 wolves slip out of the dark…', color: '#ff9a7a', life: 6 },
    { text: 'Stay near the firelight — the wolves fear it', color: '#ffe9a8', life: 6 },
  );
  focusCamera(game);
}

function sceneDay(game, helpers) {
  baseScene(game, helpers, {
    day: 1, timeOfDay: 0.2, health: 100, hunger: 88,
    pack: { wood: 3, stone: 2, fiber: 1, berry: 2, meat: 0, cooked: 0, bandage: 0, torch: 0 },
    kills: 0, built: 0,
  });
  const p = game.survivor;
  // Stand beside the nearest pine and mid-chop it.
  let tree = null;
  let best = Infinity;
  for (const t of game.vale.trees) {
    const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
    if (d < best) {
      best = d;
      tree = t;
    }
  }
  p.x = tree.x - 62;
  p.y = tree.y + 30;
  p.facing = Math.atan2(tree.y - p.y, tree.x - p.x);
  p.harvestTarget = tree;
  p.harvestProgress = 0.34;
  p.harvestNeed = 0.55;
  p.hasAxe = false;
  game.objective = 'Gather for a campfire: 2 more wood, 1 more stone (hold E near trees & rocks)';
  game.messages.push(
    { text: 'Day 1 — gather wood and stone, build a campfire before dark.', color: '#ffe9a8', life: 6 },
    { text: '+1 Wood', color: '#c9f29a', life: 6 },
  );
  focusCamera(game);
}

function sceneBuild(game, helpers) {
  baseScene(game, helpers, {
    day: 1, timeOfDay: 0.3, health: 96, hunger: 91,
    pack: { wood: 18, stone: 12, fiber: 8, berry: 5, meat: 0, cooked: 2, bandage: 1, torch: 1 },
    kills: 0, built: 6,
  });
  const p = game.survivor;
  p.hasAxe = true;
  buildCamp(game, p.x + 40, p.y + 30, true);
  raiseStructure(game.vale, 'palisade', p.x + 40, p.y + 130);
  puffEmbers(game.vale, p.x + 40, p.y + 20, 6);
  game.craftOpen = true;
  game.objective = 'Craft a stone axe (press 4) — gather twice as fast, fight twice as hard';
  game.messages.push(
    { text: 'Campfire built.', color: '#c9f29a', life: 6 },
    { text: 'Stone axe crafted — chopping is twice as fast.', color: '#c9f29a', life: 6 },
    { text: 'Stock up before dark: wood, stone, berries', color: '#ffe9a8', life: 6 },
  );
  focusCamera(game);
}

function sceneHunt(game, helpers) {
  baseScene(game, helpers, {
    day: 2, timeOfDay: 0.5, health: 74, hunger: 58,
    pack: { wood: 9, stone: 5, fiber: 4, berry: 3, meat: 1, cooked: 1, bandage: 0, torch: 1 },
    kills: 2, built: 3,
  });
  const p = game.survivor;
  p.hasAxe = true;
  raiseStructure(game.vale, 'campfire', p.x - 260, p.y - 80);
  puffEmbers(game.vale, p.x - 260, p.y - 90, 5);
  // A wolf lunges in from the dusk; the survivor is mid-swing.
  const w = makeWolf(p.x + 62, p.y - 18, 2);
  w.hp = 12;
  w.facing = Math.atan2(p.y - w.y, p.x - w.x);
  game.wolves.push(w);
  const w2 = makeWolf(p.x + 300, p.y + 140, 2);
  w2.facing = Math.atan2(p.y - w2.y, p.x - w2.x);
  game.wolves.push(w2);
  p.facing = Math.atan2(w.y - p.y, w.x - p.x);
  p.swing = 0.6;
  p.swingAngle = p.facing;
  game.vale.drops.push({ kind: 'meat', x: p.x - 90, y: p.y - 70, amount: 2, bob: 1 });
  game.objective = 'Night! Stay near the firelight — the wolves fear it';
  game.messages.push(
    { text: 'A wolf bites you! −12 health.', color: '#ff9a7a', life: 6 },
    { text: 'Wolf slain! It drops raw meat.', color: '#ffe9a8', life: 6 },
  );
  focusCamera(game);
}

/** Set `game` to the named scene (night, day, build or hunt; any other name is night). */
export function stageShot(name, game, helpers) {
  if (name === 'day') sceneDay(game, helpers);
  else if (name === 'build') sceneBuild(game, helpers);
  else if (name === 'hunt') sceneHunt(game, helpers);
  else sceneNight(game, helpers);
  game.state = 'play';
  game.time = 12; // steady clock so flames and sways read mid-motion
}
