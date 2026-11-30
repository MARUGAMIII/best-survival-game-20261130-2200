// Crafting and eating: the recipes that turn gathered stuff into survival.
// Every recipe is data here; the rules that spend and grant live in the functions.

import { PRICE, MEAL } from './tune.js';
import { raiseStructure, nearestCampfire, addLabel } from './vale.js';

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', key: '1', desc: 'Light + warmth. Wolves fear it. Cook meat nearby.', cost: PRICE.campfire, kind: 'place', icon: '🔥' },
  { id: 'palisade', name: 'Palisade', key: '2', desc: 'Blocks wolves. They will gnaw through it.', cost: PRICE.palisade, kind: 'place', icon: '🪵' },
  { id: 'torch', name: 'Torch', key: '3', desc: 'A small light to plant in the dark.', cost: PRICE.torch, kind: 'place', icon: '🕯️' },
  { id: 'axe', name: 'Stone Axe', key: '4', desc: 'Gather twice as fast, hit much harder.', cost: PRICE.axe, kind: 'tool', icon: '🪓' },
  { id: 'bandage', name: 'Bandage', key: '5', desc: 'Woven fiber. Restores 28 health.', cost: PRICE.bandage, kind: 'item', icon: '🩹' },
  { id: 'cook', name: 'Cook Meat', key: '6', desc: 'Roast raw meat at a campfire. +46 hunger.', cost: PRICE.cookMeat, kind: 'cook', icon: '🍖' },
];

export function canAfford(pack, cost) {
  return Object.entries(cost).every(([k, v]) => (pack[k] || 0) >= v);
}

export function pay(pack, cost) {
  for (const [k, v] of Object.entries(cost)) pack[k] -= v;
}

export function missing(pack, cost) {
  return Object.entries(cost)
    .filter(([k, v]) => (pack[k] || 0) < v)
    .map(([k, v]) => `${v - (pack[k] || 0)} ${k}`);
}

/**
 * Craft / place / cook a recipe. `spot` is where a structure goes (near the
 * survivor, or the mouse when placing with a ghost preview). Returns a message
 * for the HUD feed, or a reason it cannot be done.
 */
export function doRecipe(recipeId, game, spot) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, why: 'Unknown recipe.' };
  const { survivor, vale, sfx } = game;

  if (recipe.id === 'axe' && survivor.hasAxe) return { ok: false, why: 'You already carry a stone axe.' };
  if (recipe.kind === 'cook') {
    const fire = nearestCampfire(vale, survivor.x, survivor.y, 150);
    if (!fire) return { ok: false, why: 'Cook at a campfire — stand close to one.' };
    if (!canAfford(survivor.pack, recipe.cost)) return { ok: false, why: `Need ${missing(survivor.pack, recipe.cost).join(', ')}.` };
    pay(survivor.pack, recipe.cost);
    survivor.pack.cooked += 1;
    sfx.craft();
    return { ok: true, msg: 'Cooked meat! Smells like safety.' };
  }
  if (!canAfford(survivor.pack, recipe.cost)) {
    return { ok: false, why: `Need ${missing(survivor.pack, recipe.cost).join(', ')}.` };
  }
  pay(survivor.pack, recipe.cost);
  if (recipe.kind === 'tool') {
    survivor.hasAxe = true;
    sfx.craft();
    return { ok: true, msg: 'Stone axe crafted — chopping is twice as fast.' };
  }
  if (recipe.kind === 'item') {
    survivor.pack.bandage += 1;
    sfx.craft();
    return { ok: true, msg: 'Bandage woven. Press 7 to use it.' };
  }
  // Placeable structure.
  const at = spot || { x: survivor.x + Math.cos(survivor.facing) * 56, y: survivor.y + Math.sin(survivor.facing) * 56 };
  const s = raiseStructure(vale, recipe.id, at.x, at.y);
  if (recipe.id === 'campfire') sfx.fire();
  else sfx.craft();
  addLabel(vale, s.x, s.y - 30, `${recipe.name} built!`, '#ffd27a');
  return { ok: true, msg: `${recipe.name} built.` };
}

export function eatBerries(survivor, sfx) {
  if (survivor.pack.berry <= 0) return { ok: false, why: 'No berries. Gather some from bushes.' };
  survivor.pack.berry -= 1;
  survivor.hunger = Math.min(100, survivor.hunger + MEAL.berryHunger);
  survivor.health = Math.min(100, survivor.health + MEAL.berryHealth);
  sfx.eat();
  return { ok: true, msg: 'Ate berries. +12 hunger.' };
}

export function eatMeat(survivor, sfx, cooked) {
  if (cooked) {
    if (survivor.pack.cooked <= 0) return { ok: false, why: 'No cooked meat. Roast raw meat at a campfire.' };
    survivor.pack.cooked -= 1;
    survivor.hunger = Math.min(100, survivor.hunger + MEAL.cookedHunger);
    survivor.health = Math.min(100, survivor.health + MEAL.cookedHealth);
    sfx.eat();
    return { ok: true, msg: 'Ate cooked meat. +46 hunger, +12 health.' };
  }
  if (survivor.pack.meat <= 0) return { ok: false, why: 'No raw meat. Cook it first — raw meat is risky.' };
  survivor.pack.meat -= 1;
  survivor.hunger = Math.min(100, survivor.hunger + MEAL.rawHunger);
  survivor.health = Math.max(1, survivor.health + MEAL.rawHealth);
  sfx.eat();
  return { ok: true, msg: 'Ate raw meat. +9 hunger, −4 health. Cook it next time.' };
}

export function applyBandage(survivor, sfx) {
  if (survivor.pack.bandage <= 0) return { ok: false, why: 'No bandages. Weave one from fiber (key 5).' };
  if (survivor.health >= 100) return { ok: false, why: 'Already at full health.' };
  survivor.pack.bandage -= 1;
  survivor.health = Math.min(100, survivor.health + MEAL.bandageHealth);
  sfx.craft();
  return { ok: true, msg: `Bandaged up. +${MEAL.bandageHealth} health.` };
}
