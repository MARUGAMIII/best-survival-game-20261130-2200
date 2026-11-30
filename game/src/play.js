// Emberwild — the game loop. Wires controls, vale, creatures, crafting and
// painting together, and owns the rules that span them: the day/night cycle,
// hunger and health, the night's wolf pack, gathering, drops and the score.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_SECONDS, OPENING_TOD, SURVIVOR, WOLF_TUNE } from './tune.js';
import { clamp, distSq } from './rng.js';
import { SoundEngine } from './sfx.js';
import { Controls } from './controls.js';
import { growVale, nearestHarvest, takeHarvest, nearestCampfire, tickValeFx, puffEmbers, puffFireflies, dropLoot, addLabel, structuresOf, raiseStructure } from './vale.js';
import { makeSurvivor, stepSurvivor, survivorSwing, stepWolf, removeDeadWolves, spawnNightPack } from './creatures.js';
import { RECIPES, doRecipe, eatBerries, eatMeat, applyBandage, canAfford, pay } from './recipes.js';
import { render, lightFor, isNight } from './paint.js';
import { stageShot } from './scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = parseInt(params.get('seed') || '', 10);

const controls = new Controls(canvas);
const sfx = new SoundEngine();

function loadBest() {
  try {
    return parseInt(localStorage.getItem('emberwild-best-days') || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(days) {
  try {
    localStorage.setItem('emberwild-best-days', String(days));
  } catch {
    // Storage may be unavailable (hosted entry, private mode): best-days is a nicety.
  }
}

function freshGame(seed) {
  const vale = growVale(seed);
  const survivor = makeSurvivor(WORLD_W / 2, WORLD_H / 2);
  const game = {
    state: 'title',
    vale,
    survivor,
    wolves: [],
    day: 1,
    timeOfDay: OPENING_TOD,
    time: 0,
    night: false,
    nightSpawned: false,
    camera: { x: WORLD_W / 2 - VIEW_W / 2, y: WORLD_H / 2 - VIEW_H / 2 },
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2 },
    mouseWorld: { x: WORLD_W / 2, y: WORLD_H / 2 },
    messages: [],
    kills: 0,
    builtCount: 0,
    gathered: 0,
    score: 0,
    placing: null,
    craftOpen: false,
    showHelp: false,
    paused: false,
    raining: false,
    rainTimer: 0,
    rainDrops: [],
    clouds: [],
    light: lightFor(OPENING_TOD),
    objective: '',
    bestDays: loadBest(),
    deathCause: '',
    frozen: false,
    shotMode: false,
    sfx, // the synth engine, so crafting/eating can play sounds through the game
    emberTimer: 0,
    fireflyTimer: 0,
    rainChanceTimer: 40,
  };
  for (let i = 0; i < 7; i++) {
    game.clouds.push({ x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, r: 120 + Math.random() * 160, v: 6 + Math.random() * 8 });
  }
  return game;
}

let game = freshGame(Number.isFinite(seedParam) ? seedParam : (Date.now() % 100000));

// Debug hook: the live game state, readable from the console for playtests.
Object.defineProperty(window, '__emberwild', { get: () => game, configurable: true });

function say(text, color) {
  game.messages.push({ text, color: color || '#ffffff', life: 6 });
  if (game.messages.length > 5) game.messages.shift();
}

function refreshObjective() {
  const p = game.survivor;
  const hasFire = structuresOf(game.vale, 'campfire').length > 0;
  if (!hasFire) {
    const needWood = Math.max(0, 5 - p.pack.wood);
    const needStone = Math.max(0, 3 - p.pack.stone);
    if (needWood > 0 || needStone > 0) game.objective = `Gather for a campfire: ${needWood} more wood, ${needStone} more stone (hold E near trees & rocks)`;
    else game.objective = 'You have the makings — press 1 and click to build your campfire';
  } else if (!p.hasAxe) {
    game.objective = 'Craft a stone axe (press 4) — gather twice as fast, fight twice as hard';
  } else if (game.night) {
    game.objective = 'Night! Stay near the firelight — the wolves fear it';
  } else if (p.hunger < 45) {
    game.objective = 'Your belly is empty — eat berries (Q) or cook meat at the fire (6)';
  } else {
    game.objective = 'Stock up before dark: wood, stone, berries — and cook what the wolves drop';
  }
}

function recomputeScore() {
  game.score = (game.day - 1) * 150 + game.kills * 25 + game.builtCount * 15 + game.gathered * 2;
}

function beginPlay() {
  sfx.unlock();
  sfx.startMusic();
  game.state = 'play';
  say('Day 1 — gather wood and stone, build a campfire before dark.', '#ffe9a8');
}

function endGame(cause) {
  game.state = 'over';
  game.deathCause = cause;
  sfx.gameOver();
  if (game.day > game.bestDays) {
    game.bestDays = game.day;
    saveBest(game.day);
  }
  statusEl.textContent = `Game over. ${cause} You survived ${game.day} days.`;
}

function restart() {
  const keepBest = game.bestDays;
  game = freshGame(Date.now() % 100000);
  game.bestDays = keepBest;
  game.state = 'play';
  say('A new dawn in the vale. Gather, build, survive.', '#ffe9a8');
}

// ---- gathering ----

function tryGather(dt) {
  const p = game.survivor;
  const target = nearestHarvest(game.vale, p.x, p.y, SURVIVOR.gatherReach);
  if (!target) {
    p.harvestTarget = null;
    p.harvestProgress = 0;
    return;
  }
  if (p.harvestTarget !== target) {
    p.harvestTarget = target;
    p.harvestProgress = 0;
  }
  const need = SURVIVOR.gatherSeconds * (p.hasAxe && (target.kind === 'tree' || target.kind === 'rock') ? 0.5 : 1);
  p.harvestNeed = need;
  p.harvestProgress += dt;
  if (p.harvestProgress >= need) {
    p.harvestProgress = 0;
    const got = takeHarvest(game.vale, target);
    if (got) {
      p.pack[got.kind] = (p.pack[got.kind] || 0) + got.amount;
      game.gathered += got.amount;
      const names = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berries' };
      addLabel(game.vale, target.x, target.y - 30, `+${got.amount} ${names[got.kind]}`, '#c9f29a');
      if (target.kind === 'tree') sfx.chop();
      else if (target.kind === 'rock') sfx.thud();
      else sfx.pickup();
      if (got.finished) {
        if (target.kind === 'tree') say('The pine comes down. +3 wood.', '#c9f29a');
        if (target.kind === 'rock') say('The boulder breaks. +3 stone.', '#c9f29a');
        if (target.kind === 'grass') say('Fiber gathered — good for bandages and torches.', '#c9f29a');
      }
      if (target.kind === 'bush') say(`Picked berries. (${target.berries} left on the bush)`, '#c9f29a');
      recomputeScore();
    }
    if (!target.alive || (target.kind === 'bush' && target.berries <= 0)) {
      p.harvestTarget = null;
    }
  }
}

// ---- per-frame update ----

function update(dt) {
  game.time += dt;
  const p = game.survivor;

  // Day / night cycle.
  const prevTod = game.timeOfDay;
  game.timeOfDay = (game.timeOfDay + dt / DAY_SECONDS) % 1;
  if (game.timeOfDay < prevTod) {
    game.day += 1;
    game.nightSpawned = false;
    say(`Day ${game.day} — you survived the night!`, '#ffe9a8');
    sfx.dawn();
    recomputeScore();
  }
  const wasNight = game.night;
  game.night = isNight(game.timeOfDay);
  game.light = lightFor(game.timeOfDay);
  if (game.night && !wasNight) {
    say(`Night ${game.day} falls — the wolves are coming.`, '#ff9a7a');
    if (!game.nightSpawned) {
      game.nightSpawned = true;
      const n = spawnNightPack(game.vale, p, game.day, game.wolves);
      say(`${n} wolves slip out of the dark…`, '#ff9a7a');
      sfx.growl();
    }
  }

  // Weather: rain comes and goes.
  game.rainChanceTimer -= dt;
  if (!game.raining && game.rainChanceTimer <= 0) {
    if (Math.random() < 0.3) {
      game.raining = true;
      game.rainTimer = 18 + Math.random() * 22;
      say('Rain rolls in over the vale.', '#bcd6ff');
    }
    game.rainChanceTimer = 45 + Math.random() * 40;
  }
  if (game.raining) {
    game.rainTimer -= dt;
    if (game.rainTimer <= 0) game.raining = false;
    if (game.rainDrops.length < 90) {
      for (let i = 0; i < 4; i++) game.rainDrops.push({ x: Math.random() * VIEW_W, y: -20 });
    }
  }
  for (const d of game.rainDrops) {
    d.y += 620 * dt;
    d.x -= 60 * dt;
    if (d.y > VIEW_H + 20) {
      d.y = -20;
      d.x = Math.random() * (VIEW_W + 100);
    }
  }
  if (!game.raining && game.rainDrops.length > 0) game.rainDrops.length = 0;
  for (const c of game.clouds) {
    c.x += c.v * dt;
    if (c.x - c.r > WORLD_W) c.x = -c.r;
  }

  // Hunger, health, death.
  p.hunger = Math.max(0, p.hunger - SURVIVOR.hungerPerSecond * dt);
  if (p.hunger <= 0) {
    p.health -= SURVIVOR.starvePerSecond * dt;
    if (Math.random() < dt * 0.25) say('Starving! Eat something — berries, meat, anything.', '#ff9a7a');
  } else if (p.hunger > SURVIVOR.regenHungerAbove && p.health < SURVIVOR.maxHealth) {
    p.health = Math.min(SURVIVOR.maxHealth, p.health + SURVIVOR.regenPerSecond * dt);
  }
  p.swingCooldown = Math.max(0, p.swingCooldown - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 3.2);
  if (p.health <= 0) {
    endGame(p.hunger <= 0 ? 'Hunger took you in the end.' : 'The wolves took you in the end.');
    return;
  }

  // Movement + aim.
  const mv = controls.moveVector();
  stepSurvivor(p, game.vale, mv.x, mv.y, dt);
  p.facing = Math.atan2(game.mouseWorld.y - p.y, game.mouseWorld.x - p.x);

  // Gathering while E is held (or the mouse is held on a nearby resource).
  const wantGather = controls.held('KeyE') || (controls.mouseDown && nearestHarvest(game.vale, p.x, p.y, SURVIVOR.gatherReach));
  if (wantGather) tryGather(dt);
  else {
    p.harvestTarget = null;
    p.harvestProgress = 0;
  }

  // Attack on click (world clicks only) or Space.
  if (controls.tapped('Space')) survivorSwing(p, game.vale, game.wolves, sfx);

  // Pick up drops by walking over them.
  for (let i = game.vale.drops.length - 1; i >= 0; i--) {
    const d = game.vale.drops[i];
    if (distSq(p.x, p.y, d.x, d.y) < 30 * 30) {
      p.pack[d.kind] = (p.pack[d.kind] || 0) + d.amount;
      addLabel(game.vale, d.x, d.y - 24, `+${d.amount} ${d.kind === 'meat' ? 'Raw Meat' : d.kind}`, '#ff9a7a');
      sfx.pickup();
      game.vale.drops.splice(i, 1);
    }
  }

  // Wolves.
  const wolfCtx = {
    survivor: p,
    vale: game.vale,
    night: game.day,
    isNight: game.night,
    sfx,
    onSurvivorBitten: (dmg) => {
      p.health -= dmg;
      p.hurtFlash = 0.5;
      sfx.hurt();
      say(`A wolf bites you! −${dmg} health.`, '#ff9a7a');
    },
  };
  for (const w of game.wolves) stepWolf(w, dt, wolfCtx);
  const died = removeDeadWolves(game.vale, game.wolves, sfx);
  if (died > 0) {
    game.kills += died;
    say(died === 1 ? 'Wolf slain! It drops raw meat.' : `${died} wolves slain!`, '#ffe9a8');
    recomputeScore();
  }

  // Fire ambience: embers from campfires, fireflies at night.
  game.emberTimer -= dt;
  if (game.emberTimer <= 0) {
    game.emberTimer = 0.12;
    for (const b of structuresOf(game.vale, 'campfire')) puffEmbers(game.vale, b.x, b.y - 10, 1);
  }
  game.fireflyTimer -= dt;
  if (game.night && game.fireflyTimer <= 0) {
    game.fireflyTimer = 1.4;
    puffFireflies(game.vale, p.x, p.y, 3);
  }

  tickValeFx(game.vale, dt);

  // Messages age out.
  for (let i = game.messages.length - 1; i >= 0; i--) {
    game.messages[i].life -= dt;
    if (game.messages[i].life <= 0) game.messages.splice(i, 1);
  }

  // Camera follows the survivor.
  const tx = clamp(p.x - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W));
  const ty = clamp(p.y - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H));
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 6);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 6);

  refreshObjective();
  statusEl.textContent = `Day ${game.day}, ${game.night ? 'night' : 'daytime'}. Health ${Math.ceil(p.health)}, hunger ${Math.ceil(p.hunger)}. ${game.wolves.length} wolves near. Score ${game.score}.`;
}

// ---- clicks: UI first, world second ----

function screenToLogical() {
  const r = canvas.getBoundingClientRect();
  return {
    x: (controls.mouseX / r.width) * VIEW_W,
    y: (controls.mouseY / r.height) * VIEW_H,
  };
}

function handleClick() {
  const m = screenToLogical();
  game.mouse.x = m.x;
  game.mouse.y = m.y;

  if (game.state === 'title') {
    beginPlay();
    return;
  }
  if (game.state === 'over') return;

  // Craft panel: header toggles, rows craft.
  const px = VIEW_W - 246;
  const py = 118;
  const pw = 230;
  if (m.x >= px && m.x <= px + pw && m.y >= py && m.y <= py + 30) {
    game.craftOpen = !game.craftOpen;
    sfx.click();
    return;
  }
  if (game.craftOpen && m.x >= px && m.x <= px + pw) {
    for (let i = 0; i < RECIPES.length; i++) {
      const ry = py + 30 + i * 44;
      if (m.y >= ry && m.y <= ry + 44) {
        const recipe = RECIPES[i];
        if (recipe.kind === 'place') {
          if (canAfford(game.survivor.pack, recipe.cost)) {
            game.placing = recipe.id;
            sfx.click();
          } else {
            say(`Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for ${recipe.name}.`, '#ff9a7a');
            sfx.denied();
          }
        } else {
          const res = doRecipe(recipe.id, game, null);
          if (res.ok) {
            say(res.msg, '#c9f29a');
            if (recipe.kind === 'tool' || recipe.kind === 'item') recomputeScore();
          } else {
            say(res.why, '#ff9a7a');
            sfx.denied();
          }
        }
        return;
      }
    }
  }

  // Ghost placement: click in the world to place.
  if (game.placing) {
    const recipe = RECIPES.find((r) => r.id === game.placing);
    const wx = game.mouseWorld.x;
    const wy = game.mouseWorld.y;
    if (distSq(wx, wy, game.survivor.x, game.survivor.y) > 260 * 260) {
      say('Too far — build closer to yourself.', '#ff9a7a');
      sfx.denied();
      return;
    }
    if (canAfford(game.survivor.pack, recipe.cost)) {
      pay(game.survivor.pack, recipe.cost);
      const placed = raiseStructure(game.vale, recipe.id, wx, wy);
      if (placed) {
        game.builtCount += 1;
        addLabel(game.vale, placed.x, placed.y - 30, `${recipe.name} built!`, '#ffd27a');
        say(`${recipe.name} built.`, '#c9f29a');
        if (recipe.id === 'campfire') sfx.fire();
        else sfx.craft();
        recomputeScore();
      }
      game.placing = null;
    } else {
      say('Not enough materials.', '#ff9a7a');
      game.placing = null;
    }
    return;
  }

  // World click: attack toward the mouse.
  survivorSwing(game.survivor, game.vale, game.wolves, sfx);
}

// ---- keys ----

function handleKeys() {
  if (controls.tapped('KeyM')) {
    sfx.setMuted(!sfx.muted);
    say(sfx.muted ? 'Sound off.' : 'Sound on.', '#ffffff');
  }
  if (game.state === 'title') {
    if (controls.tapped('Enter') || controls.tapped('Space')) beginPlay();
    return;
  }
  if (game.state === 'over') {
    if (controls.tapped('KeyR') || controls.tapped('Enter')) restart();
    return;
  }
  if (controls.tapped('KeyP')) {
    game.paused = !game.paused;
    return;
  }
  if (game.paused) return;
  if (controls.tapped('KeyH')) {
    game.showHelp = !game.showHelp;
    return;
  }
  if (controls.tapped('KeyC')) {
    game.craftOpen = !game.craftOpen;
    sfx.click();
    return;
  }
  if (controls.tapped('Escape')) {
    game.placing = null;
    game.showHelp = false;
    return;
  }
  if (game.showHelp) return;

  const p = game.survivor;
  for (const recipe of RECIPES) {
    if (controls.tapped('Digit' + recipe.key) || controls.tapped('Numpad' + recipe.key)) {
      if (recipe.kind === 'place') {
        if (canAfford(p.pack, recipe.cost)) {
          game.placing = recipe.id;
          sfx.click();
        } else {
          say(`Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for ${recipe.name}.`, '#ff9a7a');
          sfx.denied();
        }
      } else {
        const res = doRecipe(recipe.id, game, null);
        if (res.ok) say(res.msg, '#c9f29a');
        else {
          say(res.why, '#ff9a7a');
          sfx.denied();
        }
      }
    }
  }
  if (controls.tapped('KeyQ')) {
    const res = eatBerries(p, sfx);
    say(res.ok ? res.msg : res.why, res.ok ? '#c9f29a' : '#ff9a7a');
  }
  if (controls.tapped('KeyZ')) {
    const res = eatMeat(p, sfx, true);
    say(res.ok ? res.msg : res.why, res.ok ? '#c9f29a' : '#ff9a7a');
  }
  if (controls.tapped('KeyX')) {
    const res = eatMeat(p, sfx, false);
    say(res.ok ? res.msg : res.why, res.ok ? '#c9f29a' : '#ff9a7a');
  }
  if (controls.tapped('Digit7')) {
    const res = applyBandage(p, sfx);
    say(res.ok ? res.msg : res.why, res.ok ? '#c9f29a' : '#ff9a7a');
  }
  if (controls.tapped('KeyE')) sfx.unlock();
}

// ---- main loop ----

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  try {
    const m = screenToLogical();
    game.mouse.x = m.x;
    game.mouse.y = m.y;
    game.mouseWorld.x = m.x + game.camera.x;
    game.mouseWorld.y = m.y + game.camera.y;

    if (controls.clicked) handleClick();
    handleKeys();

    if (game.state === 'title') {
      // Attract mode: slow drift over the valley behind the title.
      game.time += dt;
      game.camera.x = clamp(WORLD_W / 2 - VIEW_W / 2 + Math.sin(game.time * 0.05) * 260, 0, WORLD_W - VIEW_W);
      game.camera.y = clamp(WORLD_H / 2 - VIEW_H / 2 + Math.cos(game.time * 0.04) * 160, 0, WORLD_H - VIEW_H);
      game.light = lightFor(game.timeOfDay);
      tickValeFx(game.vale, dt);
    } else if (game.state === 'play' && !game.paused && !game.frozen) {
      update(dt);
    } else if (game.state === 'over') {
      game.time += dt;
      tickValeFx(game.vale, dt);
    }

    render(ctx, game);
  } catch (err) {
    // A bug in one frame must never kill the game: log it and keep playing.
    console.error(err);
  } finally {
    controls.endFrame();
    requestAnimationFrame(frame);
  }
}

// Screenshot staging: a fixed, deterministic scene, frozen in time.
if (shotName) {
  game.shotMode = true;
  stageShot(shotName, game, { sfx, say, recomputeScore });
  game.frozen = true;
  game.state = 'play';
}

requestAnimationFrame(frame);
