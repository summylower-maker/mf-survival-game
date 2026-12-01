// The survivor: movement, gathering, and eating. Gathering is a held
// action — stand close, hold E, and the node gives up its goods.
import {
  EAT_BERRY_HUNGER, EAT_COOKED_HEALTH, EAT_COOKED_HUNGER, EAT_MUSHROOM_HUNGER,
  GATHER_RADIUS, GATHER_TIME, NODE_RESPAWN, PLAYER_HEALTH_MAX, PLAYER_HUNGER_MAX,
  PLAYER_RADIUS, PLAYER_SPEED, WORLD_HEIGHT, WORLD_WIDTH, YIELD_BERRIES,
  YIELD_MUSHROOM, YIELD_STONE, YIELD_WOOD, isWaterAt,
} from './config.js';
import { EVENT_GATHER, EVENT_HIT, addFloater, burstParticles } from './world.js';

const YIELDS = {
  tree: ['wood', YIELD_WOOD, '#e8b06a'],
  bush: ['berries', YIELD_BERRIES, '#e86a8a'],
  mushroom: ['mushrooms', YIELD_MUSHROOM, '#c9a7ff'],
  rock: ['stone', YIELD_STONE, '#b9c4cc'],
};

function nearestNode(state) {
  const p = state.player;
  let best = null;
  let bestD = GATHER_RADIUS;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Move the player, run gathering, return events. */
export function updatePlayer(state, input, dt) {
  const p = state.player;
  let events = 0;
  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  p.moving = len > 0.15;
  if (p.moving) {
    // One axis at a time: a blocked axis stops, the other still moves,
    // so the player slides along the riverbank instead of sticking to it.
    const nx = p.x + mx * PLAYER_SPEED * dt;
    if (!isWaterAt(nx, p.y)) p.x = nx;
    const ny = p.y + my * PLAYER_SPEED * dt;
    if (!isWaterAt(p.x, ny)) p.y = ny;
    p.dirX = mx;
    p.dirY = my;
    p.walkT += dt;
    p.gatherProgress = 0;
    p.gatherNode = null;
  }
  p.x = Math.max(PLAYER_RADIUS, Math.min(WORLD_WIDTH - PLAYER_RADIUS, p.x));
  p.y = Math.max(PLAYER_RADIUS, Math.min(WORLD_HEIGHT - PLAYER_RADIUS, p.y));

  // Gathering: hold the gather key beside a living node.
  const node = p.moving ? null : nearestNode(state);
  if (input.gather && node) {
    p.gatherNode = node;
    p.gatherProgress += dt;
    p.swingT = 0.12;
    if (p.gatherProgress >= GATHER_TIME) {
      const [key, amount, color] = YIELDS[node.kind];
      state.inv[key] += amount;
      state.stats.gathered += amount;
      node.alive = false;
      node.respawnT = NODE_RESPAWN;
      p.gatherProgress = 0;
      p.gatherNode = null;
      burstParticles(state, node.x, node.y, color, 10);
      addFloater(state, node.x, node.y - 20, `+${amount} ${key}`, color);
      events |= EVENT_GATHER;
    }
  } else {
    p.gatherProgress = 0;
    p.gatherNode = null;
  }
  return events;
}

/** What the gather key would do right now, for the prompt line. */
export function gatherPrompt(state) {
  const p = state.player;
  if (p.moving) return '';
  const node = nearestNode(state);
  if (!node) return '';
  const names = { tree: 'Chop wood', bush: 'Pick berries', mushroom: 'Gather mushrooms', rock: 'Collect stones' };
  return `${names[node.kind]} — hold E`;
}

/** Eat from the inventory. Returns a message for the HUD, or ''. */
export function eatFood(state, kind) {
  const p = state.player;
  if (kind === 'berry' && state.inv.berries > 0) {
    state.inv.berries -= 1;
    p.hunger = Math.min(PLAYER_HUNGER_MAX, p.hunger + EAT_BERRY_HUNGER);
    addFloater(state, p.x, p.y - 30, `+${EAT_BERRY_HUNGER} hunger`, '#e86a8a');
    return 'ate a berry';
  }
  if (kind === 'mushroom' && state.inv.mushrooms > 0) {
    state.inv.mushrooms -= 1;
    p.hunger = Math.min(PLAYER_HUNGER_MAX, p.hunger + EAT_MUSHROOM_HUNGER);
    addFloater(state, p.x, p.y - 30, `+${EAT_MUSHROOM_HUNGER} hunger`, '#c9a7ff');
    return 'ate a mushroom';
  }
  if (kind === 'cooked' && state.inv.cooked > 0) {
    state.inv.cooked -= 1;
    p.hunger = Math.min(PLAYER_HUNGER_MAX, p.hunger + EAT_COOKED_HUNGER);
    p.health = Math.min(PLAYER_HEALTH_MAX, p.health + EAT_COOKED_HEALTH);
    addFloater(state, p.x, p.y - 30, `+${EAT_COOKED_HUNGER} hunger`, '#ffd76a');
    return 'ate a roasted mushroom';
  }
  return '';
}

/** A creature lands a hit on the player. No knockback: the player takes
 * the hit in place, so the camera never jumps (comfort fix). */
export function hurtPlayer(state, damage, fromX, fromY) {
  const p = state.player;
  if (p.hitCooldown > 0 || state.over) return 0;
  p.health -= damage;
  p.hitCooldown = 1.2;
  burstParticles(state, p.x, p.y, '#ff5c5c', 12);
  addFloater(state, p.x, p.y - 30, `-${damage}`, '#ff5c5c');
  return EVENT_HIT;
}
