// The world: one campfire in a dark forest, and everything that lives
// around it. This module owns the state and the fixed-step advance — the
// day/night clock, the fire burning down, hunger, nodes regrowing, and the
// moment the dark finally takes the player.
import {
  BURN_DAY, BURN_NIGHT, BURN_PER_NIGHT, BURN_RAIN, CREATURE_TYPES, CREEP_FUEL,
  DAY_LENGTH, EMBER_DAMAGE, EMBER_RANGE, EMBER_SPEED, FIRE_MAX, FIRE_START,
  FIRE_X, FIRE_Y, FIRST_DAY_LENGTH, GATHER_RADIUS, HUNGER_DRAIN, LIGHT_BASE,
  LIGHT_PER_FUEL, MAX_RINGS, NIGHT_LENGTH, NODE_RESPAWN, PLAYER_HEALTH_MAX,
  PLAYER_HUNGER_MAX, RING_REDUCTION, STARVE_DAMAGE, TORCH_DAMAGE, TORCH_RANGE,
  TORCH_SPEED, WORLD_HEIGHT, WORLD_WIDTH, creaturesForNight, isWaterAt,
} from './config.js';
import { updatePlayer } from './player.js';
import { spawnNightCreatures, updateCreatures } from './creatures.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_NIGHT = 8;
export const EVENT_DAWN = 16;
export const EVENT_FIRE_LOW = 32;
export const EVENT_BANISH = 64;
export const EVENT_GATHER = 128;
export const EVENT_CRAFT = 256;

const NODE_SPOTS = [
  ['tree', 15], ['bush', 9], ['mushroom', 7], ['rock', 8],
];

function scatterNodes(rng, state) {
  state.nodes = [];
  for (const [kind, count] of NODE_SPOTS) {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let tries = 0;
      // Nodes grow on walkable ground: clear of the fire, and out of the
      // river, the lake, the pond and the cave mouth.
      do {
        x = rng.range(90, WORLD_WIDTH - 90);
        y = rng.range(90, WORLD_HEIGHT - 90);
        tries += 1;
      } while (tries < 40 && (isWaterAt(x, y) || Math.hypot(x - state.fireX, y - state.fireY) < 260));
      state.nodes.push({ kind, x, y, alive: true, respawnT: 0, sway: rng.range(0, Math.PI * 2) });
    }
  }
}

/** A fresh walkable spot for a regrown node. */
function regrowSpot(rng) {
  let x = 0;
  let y = 0;
  let tries = 0;
  do {
    x = rng.range(90, WORLD_WIDTH - 90);
    y = rng.range(90, WORLD_HEIGHT - 90);
    tries += 1;
  } while (tries < 20 && isWaterAt(x, y));
  return { x, y };
}

export function createWorld(rng) {
  const state = {
    rng,
    phase: 'day',
    phaseT: 0,
    phaseLength: FIRST_DAY_LENGTH,
    night: 1,
    fuel: FIRE_START,
    rings: 0,
    rain: false,
    rainT: 0,
    fireX: FIRE_X,
    fireY: FIRE_Y,
    player: {
      x: FIRE_X + 90, y: FIRE_Y + 60,
      dirX: 0, dirY: 1, moving: false, health: PLAYER_HEALTH_MAX,
      hunger: PLAYER_HUNGER_MAX, hitCooldown: 0, gatherProgress: 0,
      gatherNode: null, swingT: 0, walkT: 0,
    },
    inv: { wood: 0, stone: 0, berries: 2, mushrooms: 0, torches: 0, cooked: 0 },
    creatures: [],
    projectiles: [],
    particles: [],
    floaters: [],
    nodes: [],
    stats: { gathered: 0, banished: 0, cooked: 0, crafted: 0 },
    score: 0,
    nightsSurvived: 0,
    over: false,
    overReason: '',
    fireDying: false,
    fireDyingT: 0,
    fireLowWarned: false,
    time: 0,
    embers: 0,
  };
  scatterNodes(rng, state);
  return state;
}

export function resetWorld(state) {
  const fresh = createWorld(state.rng);
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
}

export function lightRadius(state) {
  const dying = state.fireDying ? Math.max(0.15, state.fireDyingT / 6) : 1;
  return (LIGHT_BASE + state.fuel * LIGHT_PER_FUEL) * dying;
}

/** Force nightfall now (used by the screenshot stager): same path as the
 * clock takes, so the creatures are the game's own spawn. */
export function startNightForShot(state) {
  if (state.phase === 'night') return 0;
  return startNight(state);
}

export function fireBurnRate(state) {
  let rate = state.phase === 'day' ? BURN_DAY : BURN_NIGHT + (state.night - 1) * BURN_PER_NIGHT;
  rate *= 1 - RING_REDUCTION * state.rings;
  if (state.rain) rate += BURN_RAIN;
  return rate;
}

function startNight(state) {
  state.phase = 'night';
  state.phaseT = 0;
  state.phaseLength = NIGHT_LENGTH;
  state.rain = state.night >= 2 && state.rng.next() < 0.35;
  state.rainT = state.rain ? state.rng.range(18, 40) : 0;
  spawnNightCreatures(state, creaturesForNight(state.night));
  return EVENT_NIGHT;
}

function startDay(state) {
  state.phase = 'day';
  state.phaseT = 0;
  state.phaseLength = state.night === 1 ? FIRST_DAY_LENGTH : DAY_LENGTH;
  state.night += 1;
  state.nightsSurvived += 1;
  // Dawn burns the shadows away; a few fresh nodes sprout.
  for (const c of state.creatures) {
    burstParticles(state, c.x, c.y, '#ffd76a', 10);
  }
  state.creatures = [];
  for (const node of state.nodes) {
    if (!node.alive && state.rng.next() < 0.5) {
      node.alive = true;
      const spot = regrowSpot(state.rng);
      node.x = spot.x;
      node.y = spot.y;
    }
  }
  return EVENT_DAWN;
}

export function burstParticles(state, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng.range(0, Math.PI * 2);
    const sp = state.rng.range(30, 140);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: state.rng.range(0.4, 0.9), maxLife: 0.9, size: state.rng.range(2, 5),
      color, gravity: 60, kind: 'spark',
    });
  }
  if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color ?? '#ffe9a8', life: 1.2, maxLife: 1.2 });
  if (state.floaters.length > 24) state.floaters.shift();
}

function updateProjectiles(state, dt) {
  let events = 0;
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.travelled += Math.hypot(p.vx, p.vy) * dt;
    p.life -= dt;
    if (Math.random() < 0.4) {
      state.particles.push({
        x: p.x, y: p.y, vx: 0, vy: -20, life: 0.3, maxLife: 0.3,
        size: 2.5, color: p.kind === 'torch' ? '#ffb347' : '#ff9d5c', gravity: 0, kind: 'spark',
      });
    }
    for (const c of state.creatures) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < c.radius + 10) {
        c.hp -= p.damage;
        c.repelX = (c.x - state.fireX) / Math.max(1, Math.hypot(c.x - state.fireX, c.y - state.fireY));
        c.repelY = (c.y - state.fireY) / Math.max(1, Math.hypot(c.x - state.fireX, c.y - state.fireY));
        c.repelT = 0.7;
        burstParticles(state, p.x, p.y, '#ffcf5c', 8);
        if (c.hp <= 0) {
          c.dead = true;
          state.stats.banished += 1;
          events |= EVENT_BANISH;
          addFloater(state, c.x, c.y, `+${CREATURE_TYPES[c.type].score} banished`, '#ffd76a');
          burstParticles(state, c.x, c.y, '#b9a7ff', 18);
          // Ugly send-off: a green splat and a goofy 啪叽！ floater.
          burstParticles(state, c.x, c.y, '#7ac74f', 14);
          addFloater(state, c.x, c.y + 22, '啪叽！', '#7ac74f');
        }
        p.life = 0;
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0 && p.travelled < p.range);
  state.creatures = state.creatures.filter((c) => !c.dead);
  return events;
}

function updateAmbient(state, dt) {
  // Embers rising off the fire, leaves drifting, fireflies after dark.
  if (state.fuel > 2 && Math.random() < dt * (6 + state.fuel * 0.12)) {
    state.particles.push({
      x: state.fireX + (Math.random() - 0.5) * 26, y: state.fireY - 6,
      vx: (Math.random() - 0.5) * 14, vy: -state.rng.range(28, 70),
      life: state.rng.range(0.8, 1.6), maxLife: 1.6, size: state.rng.range(1.5, 3),
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2f', gravity: -30, kind: 'spark',
    });
  }
  if (state.phase === 'night' && Math.random() < dt * 3) {
    state.particles.push({
      x: state.rng.range(0, WORLD_WIDTH), y: state.rng.range(0, WORLD_HEIGHT),
      vx: state.rng.range(-12, 12), vy: state.rng.range(-8, 8),
      life: state.rng.range(2, 4), maxLife: 4, size: 2.5,
      color: '#cfe8a8', gravity: 0, kind: 'fly',
    });
  }
  if (state.rain && Math.random() < dt * 40) {
    state.particles.push({
      x: state.player.x + state.rng.range(-500, 500), y: state.player.y - 320,
      vx: -60, vy: 520, life: 0.9, maxLife: 0.9, size: 1.5,
      color: '#8fb4d8', gravity: 0, kind: 'rain',
    });
  }
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.gravity ?? 0) * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

/** Advance the world one fixed step. `input` is the frame's input snapshot. */
export function stepWorld(state, input, dt) {
  if (state.over) return 0;
  let events = 0;
  state.time += dt;

  // The clock.
  state.phaseT += dt;
  if (state.phaseT >= state.phaseLength) {
    events |= state.phase === 'day' ? startNight(state) : startDay(state);
  }
  if (state.rain) {
    state.rainT -= dt;
    if (state.rainT <= 0) state.rain = false;
  }

  // The fire burns — faster at night, faster every night, slower behind stone.
  state.fuel -= fireBurnRate(state) * dt;
  if (state.fuel <= 0 && !state.fireDying) {
    state.fuel = 0;
    state.fireDying = true;
    state.fireDyingT = 6;
  }
  if (state.fireDying) {
    state.fireDyingT -= dt;
    if (state.fuel > 0) {
      state.fireDying = false;
    } else if (state.fireDyingT <= 0) {
      state.over = true;
      state.overReason = 'fire';
      return events | EVENT_OVER;
    }
  }
  if (state.fuel < 25 && !state.fireLowWarned) {
    state.fireLowWarned = true;
    events |= EVENT_FIRE_LOW;
  } else if (state.fuel >= 40) {
    state.fireLowWarned = false;
  }

  // Hunger, and starving when it runs out.
  const p = state.player;
  p.hunger -= HUNGER_DRAIN * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= STARVE_DAMAGE * dt;
  }
  if (p.health <= 0) {
    p.health = 0;
    state.over = true;
    state.overReason = 'health';
    return events | EVENT_OVER;
  }
  if (p.hitCooldown > 0) p.hitCooldown -= dt;
  if (p.swingT > 0) p.swingT -= dt;

  // Spent nodes regrow somewhere new.
  for (const node of state.nodes) {
    if (!node.alive) {
      node.respawnT -= dt;
      if (node.respawnT <= 0) {
        node.alive = true;
        const spot = regrowSpot(state.rng);
        node.x = spot.x;
        node.y = spot.y;
      }
    }
  }

  events |= updatePlayer(state, input, dt);
  events |= updateCreatures(state, dt);
  events |= updateProjectiles(state, dt);
  updateAmbient(state, dt);

  state.score = state.nightsSurvived * 100 + state.stats.gathered * 2
    + state.stats.banished * 10 + state.stats.cooked * 5 + state.stats.crafted * 5;
  return events;
}

/** Distance from the player to the fire. */
export function distanceToFire(state) {
  return Math.hypot(state.player.x - state.fireX, state.player.y - state.fireY);
}
