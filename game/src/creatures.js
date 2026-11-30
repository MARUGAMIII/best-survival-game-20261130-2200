// The living things: the survivor and the wolves that hunt them after dark.
// Movement, combat and the night's spawn logic live here; drawing lives in paint.js.

import { SURVIVOR, WOLF_TUNE, WORLD_W, WORLD_H, wolvesForNight } from './tune.js';
import { clamp, distSq, heading, angleGap } from './rng.js';
import { blockedByPalisade, puffBlood, dropLoot, addLabel } from './vale.js';

export function makeSurvivor(x, y) {
  return {
    x, y,
    radius: SURVIVOR.radius,
    facing: -Math.PI / 2,
    moving: false,
    walkPhase: 0,
    health: SURVIVOR.maxHealth,
    hunger: SURVIVOR.maxHunger,
    swingCooldown: 0,
    swing: 0, // 0..1 swing animation, 0 = not swinging
    swingAngle: 0,
    hurtFlash: 0,
    hasAxe: false,
    pack: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0, bandage: 0, torch: 0 },
    harvestTarget: null,
    harvestProgress: 0,
    harvestNeed: 0,
  };
}

export function makeWolf(x, y, night) {
  return {
    x, y,
    radius: WOLF_TUNE.radius,
    hp: WOLF_TUNE.maxHealth + (night - 1) * 4,
    maxHp: WOLF_TUNE.maxHealth + (night - 1) * 4,
    speed: WOLF_TUNE.speed + Math.min(18, (night - 1) * 6),
    biteCooldown: 0,
    facing: 0,
    walkPhase: Math.random() * 6,
    growled: false,
    gnawing: null,
    flash: 0,
  };
}

/** Move the survivor, clamped to the world and pushed out of palisades. */
export function stepSurvivor(survivor, vale, dx, dy, dt) {
  if (dx === 0 && dy === 0) {
    survivor.moving = false;
    return;
  }
  survivor.moving = true;
  survivor.walkPhase += dt * 11;
  survivor.facing = Math.atan2(dy, dx);
  const step = SURVIVOR.speed * dt;
  const nx = clamp(survivor.x + dx * step, 26, WORLD_W - 26);
  const ny = clamp(survivor.y + dy * step, 26, WORLD_H - 26);
  if (!blockedByPalisade(vale, nx, survivor.y, survivor.radius)) survivor.x = nx;
  if (!blockedByPalisade(vale, survivor.x, ny, survivor.radius)) survivor.y = ny;
}

/** The survivor's axe swing: hits wolves in range inside the swing arc. */
export function survivorSwing(survivor, vale, wolves, sfx) {
  if (survivor.swingCooldown > 0) return;
  survivor.swingCooldown = SURVIVOR.swingCooldown;
  survivor.swing = 1;
  survivor.swingAngle = survivor.facing;
  const damage = survivor.hasAxe ? SURVIVOR.axeDamage : SURVIVOR.fistDamage;
  let hitAny = false;
  for (const wolf of wolves) {
    const d = Math.sqrt(distSq(survivor.x, survivor.y, wolf.x, wolf.y));
    if (d > SURVIVOR.swingRange + wolf.radius) continue;
    const ang = heading(survivor.x, survivor.y, wolf.x, wolf.y);
    if (angleGap(ang, survivor.facing) > SURVIVOR.swingArc / 2 + 0.35) continue;
    wolf.hp -= damage;
    wolf.flash = 0.18;
    wolf.x += Math.cos(ang) * 16;
    wolf.y += Math.sin(ang) * 16;
    puffBlood(vale, wolf.x, wolf.y, 8);
    hitAny = true;
  }
  if (hitAny) sfx.wolfHit();
  else sfx.swing();
}

/** One wolf's brain: stalk the survivor, fear the firelight, gnaw through palisades. */
export function stepWolf(wolf, dt, ctx) {
  const { survivor, vale, night, isNight, sfx, onSurvivorBitten } = ctx;
  wolf.biteCooldown -= dt;
  wolf.flash = Math.max(0, wolf.flash - dt);
  wolf.walkPhase += dt * 9;

  const dSurvivor = Math.sqrt(distSq(wolf.x, wolf.y, survivor.x, survivor.y));
  const fire = nearestFlame(vale, wolf.x, wolf.y);
  const bold = night >= WOLF_TUNE.boldFromNight;
  const scared = fire && fire.d < WOLF_TUNE.fireKeepOut && !bold;

  let tx = survivor.x;
  let ty = survivor.y;
  if (scared) {
    // Back away from the fire, circling the camp at the edge of the light.
    const away = heading(fire.x, fire.y, wolf.x, wolf.y);
    tx = wolf.x + Math.cos(away) * 60;
    ty = wolf.y + Math.sin(away) * 60;
  }
  const ang = heading(wolf.x, wolf.y, tx, ty);
  wolf.facing = ang;

  const speed = isNight ? WOLF_TUNE.nightSpeed : wolf.speed;
  const step = speed * dt;
  const nx = wolf.x + Math.cos(ang) * step;
  const ny = wolf.y + Math.sin(ang) * step;

  // Palisades: a wolf that cannot reach the survivor gnaws the one in its way.
  const wall = blockedByPalisade(vale, nx, ny, wolf.radius);
  if (wall) {
    wolf.gnawing = wall;
    if (wolf.biteCooldown <= 0) {
      wolf.biteCooldown = 1.0;
      wall.hp -= 8;
      puffBlood(vale, wall.x, wall.y, 3);
      if (wall.hp <= 0) {
        vale.structures.splice(vale.structures.indexOf(wall), 1);
        addLabel(vale, wall.x, wall.y, 'Palisade destroyed!', '#ff9a7a');
      }
    }
    return;
  }
  wolf.gnawing = null;
  wolf.x = clamp(nx, 20, WORLD_W - 20);
  wolf.y = clamp(ny, 20, WORLD_H - 20);

  // Bite when close enough.
  if (dSurvivor < WOLF_TUNE.biteRange + survivor.radius && wolf.biteCooldown <= 0) {
    wolf.biteCooldown = WOLF_TUNE.biteCooldown;
    onSurvivorBitten(WOLF_TUNE.damage, wolf);
    if (!wolf.growled) {
      wolf.growled = true;
      sfx.growl();
    }
  }
}

function nearestFlame(vale, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of vale.structures) {
    if (s.kind !== 'campfire' && s.kind !== 'torch') continue;
    const d = Math.sqrt(distSq(x, y, s.x, s.y));
    if (d < bestD) {
      bestD = d;
      best = { x: s.x, y: s.y, d, kind: s.kind };
    }
  }
  return best;
}

/** Remove dead wolves, drop their meat. Returns how many died this frame. */
export function removeDeadWolves(vale, wolves, sfx) {
  let died = 0;
  for (let i = wolves.length - 1; i >= 0; i--) {
    const wolf = wolves[i];
    if (wolf.hp > 0) continue;
    wolves.splice(i, 1);
    died++;
    sfx.wolfDie();
    dropLoot(vale, 'meat', wolf.x, wolf.y, WOLF_TUNE.meatDrop);
    addLabel(vale, wolf.x, wolf.y - 20, `+${WOLF_TUNE.meatDrop} Raw Meat`, '#ff9a7a');
  }
  return died;
}

/** Spawn the night's pack at the world edge, away from the survivor's fire. */
export function spawnNightPack(vale, survivor, night, wolves) {
  const count = wolvesForNight(night);
  for (let i = 0; i < count; i++) {
    const side = i % 4;
    let x;
    let y;
    if (side === 0) { x = 60 + Math.random() * 200; y = 60 + Math.random() * (WORLD_H - 120); }
    else if (side === 1) { x = WORLD_W - 60 - Math.random() * 200; y = 60 + Math.random() * (WORLD_H - 120); }
    else if (side === 2) { x = 60 + Math.random() * (WORLD_W - 120); y = 60 + Math.random() * 200; }
    else { x = 60 + Math.random() * (WORLD_W - 120); y = WORLD_H - 60 - Math.random() * 200; }
    // Never spawn on top of the survivor.
    if (distSq(x, y, survivor.x, survivor.y) < 420 * 420) {
      x = clamp(x + 500, 60, WORLD_W - 60);
      y = clamp(y + 500, 60, WORLD_H - 60);
    }
    wolves.push(makeWolf(x, y, night));
  }
  return count;
}
