// The shadows: what circles the firelight after dark. A creature keeps
// its distance while the fire burns bright, creeps closer as the fuel
// drops, and lunges at the player when it gets bold enough. Dawn burns
// them away.
import { CREATURE_TYPES, CREEP_FUEL, PLAYER_RADIUS } from './config.js';
import { hurtPlayer } from './player.js';
import { lightRadius } from './world.js';

function pickType(state, index, count) {
  if (state.night >= 3 && index === 0) return 'brute';
  if (state.night >= 2 && index % 3 === 2) return 'wisp';
  if (state.night >= 4 && index % 4 === 3) return 'brute';
  return 'shade';
}

export function spawnNightCreatures(state, count) {
  const radius = lightRadius(state);
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng.range(0, Math.PI * 2);
    const type = pickType(state, i, count);
    const spec = CREATURE_TYPES[type];
    const dist = radius + state.rng.range(180, 320);
    state.creatures.push({
      type, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
      x: state.fireX + Math.cos(angle) * dist,
      y: state.fireY + Math.sin(angle) * dist,
      angle, orbitDir: state.rng.next() < 0.5 ? -1 : 1,
      orbitSpeed: state.rng.range(0.25, 0.55),
      lungeT: 0, lungeCooldown: state.rng.range(1, 3),
      repelX: 0, repelY: 0, repelT: 0,
      wobble: state.rng.range(0, Math.PI * 2),
      dead: false, growlT: state.rng.range(2, 8),
    });
  }
}

export function updateCreatures(state, dt) {
  let events = 0;
  const p = state.player;
  const light = lightRadius(state);
  const bold = state.fuel < CREEP_FUEL;
  for (const c of state.creatures) {
    if (c.dead) continue;
    const dx = c.x - state.fireX;
    const dy = c.y - state.fireY;
    const distFire = Math.hypot(dx, dy);
    const spec = CREATURE_TYPES[c.type];
    c.wobble += dt * 2;
    c.growlT -= dt;
    if (c.growlT <= 0) {
      c.growlT = state.rng.range(5, 11);
      c.growled = true;
    }
    if (c.repelT > 0) {
      c.repelT -= dt;
      c.x += c.repelX * 260 * dt;
      c.y += c.repelY * 260 * dt;
      continue;
    }
    // Circle the fire just outside the light.
    const edge = light + 26 + Math.sin(c.wobble) * 14;
    const targetDist = bold ? Math.max(90, edge - (CREEP_FUEL - state.fuel) * 2.2) : edge;
    const ux = dx / Math.max(1, distFire);
    const uy = dy / Math.max(1, distFire);
    const radial = (targetDist - distFire) * 0.9;
    c.angle += c.orbitDir * c.orbitSpeed * dt * (bold ? 1.5 : 1);
    const ox = Math.cos(c.angle);
    const oy = Math.sin(c.angle);
    // Blend circling with drifting toward the target ring.
    const vx = ox * spec.speed * 0.9 + ux * radial;
    const vy = oy * spec.speed * 0.9 + uy * radial;
    c.x += vx * dt;
    c.y += vy * dt;

    // Lunge at the player when close and bold.
    const pd = Math.hypot(p.x - c.x, p.y - c.y);
    c.lungeCooldown -= dt;
    if (c.lungeT > 0) {
      c.lungeT -= dt;
      const ldx = (p.x - c.x) / Math.max(1, pd);
      const ldy = (p.y - c.y) / Math.max(1, pd);
      c.x += ldx * 300 * dt;
      c.y += ldy * 300 * dt;
      if (pd < c.radius + PLAYER_RADIUS + 4) {
        events |= hurtPlayer(state, spec.damage, c.x, c.y);
        c.lungeT = 0;
        c.lungeCooldown = 1.6;
      }
    } else if (pd < (bold ? 150 : 110) && c.lungeCooldown <= 0) {
      c.lungeT = 0.45;
    }
  }
  return events;
}
