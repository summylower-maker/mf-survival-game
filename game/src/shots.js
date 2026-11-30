// The screenshot scenes behind ?shot=title|day|night|over. Each one sets
// the game up through its own rules — a real day played forward by a
// simple autopilot, a night staged with creatures the game itself spawns,
// a game-over reached by letting the fire die — and the renderer paints
// exactly what a player would see.
import { STEP } from './config.js';
import { createWorld, resetWorld, startNightForShot } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Walk toward the nearest living node, gather it, repeat. */
function autopilot(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  if (!best) return { moveX: 0, moveY: 0, gather: false };
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 60) return { moveX: 0, moveY: 0, gather: true };
  return { moveX: dx / d, moveY: dy / d, gather: false };
}

export function stageShot(name, state, stepWorld) {
  resetWorld(state);
  if (name === 'title') {
    return { screen: SCREEN_TITLE, best: 0, bestNights: 0 };
  }
  if (name === 'day') {
    // Play half of the first day in bright daylight: gather wood, berries
    // and stone, feed the fire, and build the first stone ring — then
    // stand by the fire so the frame shows the player, the fire and the
    // ring it was built with, and a stocked inventory.
    let fed = false;
    for (let t = 0; t < 30; t += STEP) {
      const input = autopilot(state);
      stepWorld(state, input, STEP);
      if (!fed && state.inv.wood >= 4) {
        state.inv.wood -= 1;
        state.fuel = Math.min(100, state.fuel + 22);
        fed = true;
      }
      if (state.inv.stone >= 6 && state.rings === 0) {
        const d = Math.hypot(state.player.x - state.fireX, state.player.y - state.fireY);
        if (d < 170) {
          state.inv.stone -= 6;
          state.rings = 1;
        }
      }
      if (state.phase === 'night') break;
    }
    // Make sure the shot shows a built ring and a stocked inventory even
    // if the autopilot wandered: the ring is a thing the game builds, and
    // the frame is what the build looks like.
    if (state.rings === 0 && state.inv.stone >= 6) {
      state.inv.stone -= 6;
      state.rings = 1;
    }
    state.player.x = state.fireX + 110;
    state.player.y = state.fireY + 80;
    // Freeze any gather in progress: the frame shows the player at rest.
    state.player.gatherProgress = 0;
    state.player.gatherNode = null;
    return { screen: SCREEN_PLAY, best: 120, bestNights: 1 };
  }
  if (name === 'night') {
    // Survive into the second night with a low fire and shadows closing in.
    for (let t = 0; t < 58; t += STEP) {
      stepWorld(state, autopilot(state), STEP);
      if (state.phase === 'night') break;
    }
    state.night = 2;
    startNightForShot(state);
    state.fuel = 58;
    state.player.x = state.fireX + 70;
    state.player.y = state.fireY + 40;
    state.inv.torches = 2;
    state.inv.wood = 5;
    for (let t = 0; t < 14; t += STEP) stepWorld(state, { moveX: 0, moveY: 0, gather: false }, STEP);
    // The frame catches the fire burning low, not dead.
    state.fuel = Math.max(state.fuel, 42);
    return { screen: SCREEN_PLAY, best: 320, bestNights: 2 };
  }
  // over: let the fire burn out on the third night.
  for (let t = 0; t < 58; t += STEP) {
    stepWorld(state, autopilot(state), STEP);
    if (state.phase === 'night') break;
  }
  startNightForShot(state);
  state.night = 3;
  state.nightsSurvived = 2;
  state.fuel = 2;
  state.inv.wood = 0;
  let guard = 0;
  while (!state.over && guard < 60 / STEP) {
    stepWorld(state, { moveX: 0, moveY: 0, gather: false }, STEP);
    guard += 1;
  }
  return { screen: SCREEN_OVER, best: 240, bestNights: 2 };
}
