// The Last Campfire — tuning for the whole game. One place holds every
// number the design leans on, so a balance pass touches this file only.
// The world IS the big forest map now: the map image is 1024x577, so the
// world keeps its exact ratio (2400x1352) and the image draws unstretched.
export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1352;
// The campfire painted on the map sits just right of the tent, near the
// centre: image (490, 267) of 1024x577.
export const FIRE_FX = 490 / 1024;
export const FIRE_FY = 267 / 577;
export const FIRE_X = WORLD_WIDTH * FIRE_FX;
export const FIRE_Y = WORLD_HEIGHT * FIRE_FY;

// Water the player cannot wade into, as fractions of the map: the river
// and waterfall up the right side, the lake bottom-right, the pond
// bottom-left, and the cave mouth top-left. Creatures are shadows and
// ignore these; the player slides along their edges.
export const WATER_RECTS = [
  [0.70, 0.00, 0.88, 0.45], // upper river + waterfall
  [0.60, 0.50, 1.00, 0.95], // lower river + lake
  [0.00, 0.63, 0.27, 0.83], // bottom-left pond
  [0.02, 0.00, 0.17, 0.18], // cave mouth
];
const WATER_MARGIN = 8; // world px the player keeps from the water's edge

/** True when the point (world coords) is in the water / cave. */
export function isWaterAt(x, y) {
  for (const [fx0, fy0, fx1, fy1] of WATER_RECTS) {
    if (
      x > fx0 * WORLD_WIDTH - WATER_MARGIN
      && x < fx1 * WORLD_WIDTH + WATER_MARGIN
      && y > fy0 * WORLD_HEIGHT - WATER_MARGIN
      && y < fy1 * WORLD_HEIGHT + WATER_MARGIN
    ) return true;
  }
  return false;
}

export const STEP = 1 / 60;
export const DAY_LENGTH = 75; // seconds of daylight
export const NIGHT_LENGTH = 60; // seconds of night
export const FIRST_DAY_LENGTH = 70; // the first day is a little shorter than the rest, but long enough to learn the gathering

export const FIRE_MAX = 100;
export const FIRE_START = 78;
export const BURN_DAY = 0.85; // fuel lost per second in daylight
export const BURN_NIGHT = 1.9; // fuel lost per second at night
export const BURN_PER_NIGHT = 0.22; // extra burn each night survived
export const BURN_RAIN = 0.8; // extra burn while it rains
export const FEED_WOOD = 22; // fuel one log of wood adds
export const RING_REDUCTION = 0.15; // burn cut per stone ring built
export const MAX_RINGS = 3;
export const RING_COST_STONE = 6;
export const TORCH_COST_WOOD = 2;
export const EMBER_FUEL_COST = 3; // fuel an ember throw scoops from the fire

export const PLAYER_SPEED = 178;
export const PLAYER_RADIUS = 16;
export const PLAYER_HEALTH_MAX = 100;
export const PLAYER_HUNGER_MAX = 100;
export const HUNGER_DRAIN = 0.45; // hunger lost per second
export const STARVE_DAMAGE = 2; // health lost per second at zero hunger
export const CREATURE_HIT_COOLDOWN = 1.2; // seconds between creature hits

export const GATHER_TIME = 0.9; // seconds held at a node to gather it
export const GATHER_RADIUS = 78; // how close the player must stand
export const YIELD_WOOD = 2;
export const YIELD_BERRIES = 3;
export const YIELD_MUSHROOM = 2;
export const YIELD_STONE = 2;
export const NODE_RESPAWN = 25; // seconds before a spent node regrows elsewhere

export const EAT_BERRY_HUNGER = 12;
export const EAT_MUSHROOM_HUNGER = 8;
export const EAT_COOKED_HUNGER = 30;
export const EAT_COOKED_HEALTH = 5;

export const LIGHT_BASE = 150; // firelight radius at zero fuel
export const LIGHT_PER_FUEL = 1.6; // extra radius per fuel point
export const CREEP_FUEL = 30; // below this the creatures creep inside the light
export const PLAYER_LIGHT = 70; // the small light the player carries

// Shadow creatures: how many come, how tough, how fast, how hard they hit.
export function creaturesForNight(night) {
  return Math.min(2 + night, 9);
}
export const CREATURE_TYPES = {
  shade: { hp: 20, speed: 56, damage: 10, radius: 17, score: 10 },
  wisp: { hp: 10, speed: 118, damage: 6, radius: 12, score: 15 },
  brute: { hp: 60, speed: 42, damage: 16, radius: 26, score: 25 },
};
export const EMBER_DAMAGE = 15;
export const EMBER_SPEED = 520;
export const EMBER_RANGE = 420;
export const TORCH_DAMAGE = 45;
export const TORCH_SPEED = 460;
export const TORCH_RANGE = 520;
export const THROW_COOLDOWN = 0.45;

export const BEST_KEY = 'last-campfire-best';
export const NIGHTS_KEY = 'last-campfire-nights';
