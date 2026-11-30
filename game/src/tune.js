// Emberwild tuning: every number that shapes how the game feels lives here,
// so balance can be changed in one place without touching the rules.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const WORLD_W = 2400;
export const WORLD_H = 1700;

export const DAY_SECONDS = 160; // seconds for one full day + night
export const OPENING_TOD = 0.08; // time-of-day the game opens on (morning)

export const SURVIVOR = {
  radius: 16,
  speed: 210,
  maxHealth: 100,
  maxHunger: 100,
  swingRange: 80,
  swingArc: 2.0, // radians of the axe swing in front of the survivor
  swingCooldown: 0.42,
  fistDamage: 13,
  axeDamage: 26,
  gatherReach: 95,
  gatherSeconds: 0.55, // seconds of holding a resource to take one hit
  hungerPerSecond: 100 / 270, // an empty belly after ~4m30s
  starvePerSecond: 2.2,
  regenPerSecond: 1.6, // only while well fed
  regenHungerAbove: 60,
};

export const WOLF_TUNE = {
  radius: 17,
  speed: 165,
  nightSpeed: 188,
  maxHealth: 34,
  damage: 12,
  biteCooldown: 1.1,
  biteRange: 42,
  meatDrop: 2,
  // Wolves will not step this close to a lit campfire while the pack is shy.
  fireKeepOut: 210,
  boldFromNight: 3,
};

export const YIELD = {
  treeHits: 3,
  treeWood: 3,
  rockHits: 3,
  rockStone: 3,
  bushBerries: 3,
  bushRegrowSeconds: 45,
  grassFiber: 2,
};

export const PRICE = {
  campfire: { wood: 5, stone: 3 },
  palisade: { wood: 4 },
  torch: { wood: 2, fiber: 1 },
  axe: { wood: 2, stone: 3 },
  bandage: { fiber: 2 },
  cookMeat: { meat: 1 }, // cooked at a campfire
};

export const MEAL = {
  berryHunger: 12,
  berryHealth: 2,
  rawHunger: 9,
  rawHealth: -4,
  cookedHunger: 46,
  cookedHealth: 12,
  bandageHealth: 28,
};

export const DENSITY = {
  trees: 62,
  rocks: 28,
  bushes: 26,
  grass: 88,
  flowers: 44,
  ponds: 3,
};

// How many wolves the night brings, by night number.
export function wolvesForNight(night) {
  return Math.min(2 + night, 7);
}

export const PALETTE = {
  grassDay: '#5d8f4a',
  grassDusk: '#6b7a44',
  grassNight: '#2c4630',
  dirt: '#8a6b46',
  water: '#3f7d8c',
  waterNight: '#22434e',
  trunk: '#6b4a2f',
  leaf: '#3f7a34',
  leafDark: '#2c5a26',
  rock: '#8d8d94',
  rockDark: '#6a6a72',
  berry: '#c0392b',
  fiber: '#b7c25e',
};
