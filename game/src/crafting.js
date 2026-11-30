// Crafting and the fire: feeding logs, throwing embers and torches,
// building stone rings, and roasting mushrooms. Every action spends one
// resource to save another — the game's central trade.
import {
  EMBER_DAMAGE, EMBER_FUEL_COST, EMBER_RANGE, EMBER_SPEED, FEED_WOOD,
  FIRE_MAX, MAX_RINGS, RING_COST_STONE, THROW_COOLDOWN, TORCH_COST_WOOD,
  TORCH_DAMAGE, TORCH_RANGE, TORCH_SPEED,
} from './config.js';
import { addFloater, burstParticles, distanceToFire } from './world.js';

export function feedFire(state) {
  if (state.inv.wood <= 0) return 'no wood — chop a tree first (E)';
  if (state.fuel >= FIRE_MAX) return 'the fire is already roaring';
  state.inv.wood -= 1;
  state.fuel = Math.min(FIRE_MAX, state.fuel + FEED_WOOD);
  state.fireDying = false;
  burstParticles(state, state.fireX, state.fireY - 10, '#ffb347', 14);
  addFloater(state, state.fireX, state.fireY - 40, `+${FEED_WOOD} fire`, '#ffb347');
  return 'fed the fire';
}

export function craftTorch(state) {
  if (state.inv.wood < TORCH_COST_WOOD) return `need ${TORCH_COST_WOOD} wood for a torch`;
  state.inv.wood -= TORCH_COST_WOOD;
  state.inv.torches += 1;
  state.stats.crafted += 1;
  addFloater(state, state.player.x, state.player.y - 30, 'torch crafted', '#ffb347');
  return 'torch crafted — Q to throw it';
}

export function buildRing(state) {
  if (distanceToFire(state) > 170) return 'stand by the fire to build';
  if (state.rings >= MAX_RINGS) return 'the stone ring is complete';
  if (state.inv.stone < RING_COST_STONE) return `need ${RING_COST_STONE} stone for a ring`;
  state.inv.stone -= RING_COST_STONE;
  state.rings += 1;
  state.stats.crafted += 1;
  burstParticles(state, state.fireX, state.fireY, '#b9c4cc', 16);
  addFloater(state, state.fireX, state.fireY - 46, 'stone ring built — fire burns slower', '#b9c4cc');
  return 'stone ring built';
}

export function cookMushroom(state) {
  if (distanceToFire(state) > 170) return 'stand by the fire to cook';
  if (state.fuel < 10) return 'the fire is too low to cook';
  if (state.inv.mushrooms <= 0) return 'no mushrooms to roast';
  state.inv.mushrooms -= 1;
  state.inv.cooked += 1;
  state.stats.cooked += 1;
  addFloater(state, state.player.x, state.player.y - 30, 'roasted mushroom', '#ffd76a');
  return 'roasted a mushroom';
}

function throwProjectile(state, kind, damage, speed, range) {
  const p = state.player;
  const now = state.time;
  if (state.throwCooldownUntil && now < state.throwCooldownUntil) return '';
  state.throwCooldownUntil = now + THROW_COOLDOWN;
  let angle = Math.atan2(p.dirY, p.dirX);
  // Aim at the nearest creature if one is close; else throw where facing.
  let best = null;
  let bestD = 460;
  for (const c of state.creatures) {
    if (c.dead) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  if (best) angle = Math.atan2(best.y - p.y, best.x - p.x);
  state.projectiles.push({
    kind, x: p.x, y: p.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    damage, range, travelled: 0, life: 2,
  });
  p.swingT = 0.2;
  return 'thrown';
}

export function throwEmber(state) {
  if (state.fuel <= EMBER_FUEL_COST + 2) return 'the fire is too low to spare an ember';
  state.fuel -= EMBER_FUEL_COST;
  return throwProjectile(state, 'ember', EMBER_DAMAGE, EMBER_SPEED, EMBER_RANGE);
}

export function throwTorch(state) {
  if (state.inv.torches <= 0) return 'no torches — craft one with T (2 wood)';
  state.inv.torches -= 1;
  return throwProjectile(state, 'torch', TORCH_DAMAGE, TORCH_SPEED, TORCH_RANGE);
}
