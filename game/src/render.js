// The look: a dark comic / graphic-novel forest — black ground with
// halftone dots, warm gold firelight, cool blue-purple night. The shadows
// are ugly-cute on purpose: lumpy purple-grey blobs with crossed googly
// eyes, big front teeth and droopy ears, and the fire puffs green slime
// smoke. Everything is drawn, nothing is an image file.
import {
  CREATURE_TYPES, FIRE_MAX, GATHER_RADIUS, PLAYER_RADIUS, WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { gatherPrompt } from './player.js';
import { distanceToFire, lightRadius } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HELP = 'help';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
const TITLE_FONT = 'Georgia, "Times New Roman", serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeHalftone() {
  const c = document.createElement('canvas');
  c.width = 14;
  c.height = 14;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.05)';
  g.beginPath();
  g.arc(7, 7, 1.6, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  const halftone = makeHalftone();
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  function darknessFactor(state) {
    // 0 in full day, 1 in full night, blending across the first/last 6 s.
    const blend = 6;
    if (state.phase === 'day') {
      const t = state.phaseLength - state.phaseT;
      if (t < blend) return 1 - t / blend;
      return 0;
    }
    if (state.phaseT < blend) return state.phaseT / blend;
    return 1;
  }

  function camera(state) {
    const p = state.player;
    const x = Math.max(viewW / 2, Math.min(WORLD_WIDTH - viewW / 2, p.x));
    const y = Math.max(viewH / 2, Math.min(WORLD_HEIGHT - viewH / 2, p.y));
    return { x: x - viewW / 2, y: y - viewH / 2 };
  }

  function drawGround(cam) {
    ctx.fillStyle = '#0c1410';
    ctx.fillRect(0, 0, viewW, viewH);
    const pat = ctx.createPattern(halftone, 'repeat');
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    ctx.fillStyle = '#101c14';
    ctx.fillRect(cam.x, cam.y, viewW, viewH);
    ctx.fillStyle = pat;
    ctx.fillRect(cam.x, cam.y, viewW, viewH);
    // Mossy patches and dirt.
    ctx.fillStyle = 'rgba(46,74,44,0.5)';
    for (let i = 0; i < 40; i += 1) {
      const x = ((i * 733) % WORLD_WIDTH);
      const y = ((i * 911) % WORLD_HEIGHT);
      ctx.beginPath();
      ctx.ellipse(x, y, 60 + (i % 5) * 22, 34 + (i % 3) * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(58,42,26,0.55)';
    for (let i = 0; i < 24; i += 1) {
      const x = ((i * 397 + 200) % WORLD_WIDTH);
      const y = ((i * 571 + 120) % WORLD_HEIGHT);
      ctx.beginPath();
      ctx.ellipse(x, y, 44 + (i % 4) * 16, 26 + (i % 3) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // World edge: the forest closes in.
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 26;
    ctx.strokeRect(4, 4, WORLD_WIDTH - 8, WORLD_HEIGHT - 8);
    ctx.restore();
  }

  function drawTree(node, time) {
    const sway = Math.sin(time * 0.7 + node.sway) * 3;
    ctx.save();
    ctx.translate(node.x + sway, node.y);
    ctx.fillStyle = '#05080a';
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    // Trunk and three tiers of pine.
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(-4, -6, 8, 22);
    ctx.fillStyle = '#0e2418';
    for (let tier = 0; tier < 3; tier += 1) {
      const w = 46 - tier * 11;
      const y = -14 - tier * 22;
      ctx.beginPath();
      ctx.moveTo(-w / 2, y + 22);
      ctx.lineTo(0, y - 6);
      ctx.lineTo(w / 2, y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBush(node) {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.fillStyle = '#12291a';
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-12, 4, 16, 0, Math.PI * 2);
    ctx.arc(10, 0, 18, 0, Math.PI * 2);
    ctx.arc(0, -10, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e86a8a';
    for (const [bx, by] of [[-14, -4], [4, -12], [14, 4], [-2, 8]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMushroom(node) {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.fillStyle = '#d8cbb2';
    ctx.fillRect(-3, -6, 6, 14);
    ctx.fillStyle = '#7a5cff';
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 13, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#efe6ff';
    ctx.beginPath();
    ctx.arc(-5, -12, 2.4, 0, Math.PI * 2);
    ctx.arc(4, -14, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRock(node) {
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.fillStyle = '#5d6b76';
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-18, 8);
    ctx.lineTo(-12, -10);
    ctx.lineTo(6, -14);
    ctx.lineTo(18, 2);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.lineTo(6, -14);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawNode(node, time) {
    if (!node.alive) return;
    if (node.kind === 'tree') drawTree(node, time);
    else if (node.kind === 'bush') drawBush(node);
    else if (node.kind === 'mushroom') drawMushroom(node);
    else drawRock(node);
  }

  function drawFire(state, time) {
    const { fireX, fireY } = state;
    const flick = Math.sin(time * 9) * 0.5 + Math.sin(time * 23) * 0.5;
    const fuelFrac = state.fuel / FIRE_MAX;
    const flameH = (26 + fuelFrac * 30) * (1 + flick * 0.06);
    // Stone ring.
    ctx.save();
    ctx.translate(fireX, fireY);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      ctx.fillStyle = '#5d6b76';
      ctx.strokeStyle = '#05080a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 34, Math.sin(a) * 30, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Built rings: extra stone circles.
    for (let r = 0; r < state.rings; r += 1) {
      ctx.strokeStyle = '#8b98a3';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + r * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Logs.
    ctx.strokeStyle = '#4a2f1a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, 8);
    ctx.lineTo(16, -6);
    ctx.moveTo(16, 8);
    ctx.lineTo(-16, -6);
    ctx.stroke();
    if (state.fuel > 0.5) {
      // Glow under the flame.
      const glow = ctx.createRadialGradient(0, -8, 4, 0, -8, 60 + fuelFrac * 40);
      glow.addColorStop(0, 'rgba(255,170,60,0.55)');
      glow.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -8, 100, 0, Math.PI * 2);
      ctx.fill();
      // Flame: three layered teardrops, each with a lumpy blob on one side
      // so the fire never looks neat.
      const flame = (w, h, color, lump) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -h);
        ctx.bezierCurveTo(w, -h * 0.4, w * 0.7, 2, 0, 2);
        ctx.bezierCurveTo(-w * 0.7, 2, -w, -h * 0.4, 0, -h);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w * 0.55 * lump, -h * 0.55, w * 0.42, 0, Math.PI * 2);
        ctx.fill();
      };
      ctx.translate(0, -4);
      flame(15 + flick, flameH, '#ff7a2f', 1);
      flame(10 + flick * 0.7, flameH * 0.68, '#ffb347', -1);
      flame(5.5, flameH * 0.4, '#ffe9a8', 1);
      // Green slimy smoke: bubbling blobs drifting up off the fire.
      const slime = ['#7ac74f', '#5da83c', '#9be15d'];
      for (let i = 0; i < 3; i += 1) {
        const rise = (time * 14 + i * 23) % 46;
        const sx = Math.sin(time * 2.2 + i * 2.1) * 8 + (i - 1) * 7;
        const sy = -flameH - 8 - rise;
        const sr = Math.max(2.5, 5.5 - rise * 0.05 + Math.sin(time * 5 + i) * 1.2);
        ctx.fillStyle = slime[i];
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(sx - 1.5, sy - 1.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state.fireDying) {
      // A last green slime puff instead of plain grey smoke.
      ctx.fillStyle = '#7ac74f';
      ctx.beginPath();
      ctx.arc(Math.sin(time * 3) * 4, -18, 6, 0, Math.PI * 2);
      ctx.arc(4, -32, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(122,199,79,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.bezierCurveTo(6, -20, -6, -30, 2, -44);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer(state, time) {
    const p = state.player;
    const bob = p.moving ? Math.sin(p.walkT * 11) * 2.5 : Math.sin(time * 2) * 1;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#1d4a4a';
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(13, -12, 12, 10);
    ctx.lineTo(-12, 10);
    ctx.quadraticCurveTo(-13, -12, 0, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold trim.
    ctx.strokeStyle = '#d8a94a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.quadraticCurveTo(0, 12, 11, 8);
    ctx.stroke();
    // Hood and face in shadow.
    ctx.fillStyle = '#14333a';
    ctx.beginPath();
    ctx.arc(0, -18, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(-3.4, -18, 1.6, 0, Math.PI * 2);
    ctx.arc(3.4, -18, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // Gathering swing: a little branch raised.
    if (p.swingT > 0) {
      ctx.strokeStyle = '#8a6a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, -6);
      ctx.lineTo(20, -22);
      ctx.stroke();
    }
    // Gather progress ring.
    if (p.gatherNode && p.gatherProgress > 0) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -34, 12, -Math.PI / 2, -Math.PI / 2 + (p.gatherProgress / 0.9) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ugly-cute blob colours: purple-grey bodies, one tint per type.
  const BLOB_COLORS = { shade: '#8a7f9e', wisp: '#a08fb0', brute: '#776b8c' };
  const BLOB_DARK = { shade: '#6e6480', wisp: '#857695', brute: '#5d5470' };

  function drawCreature(c, time) {
    const wob = Math.sin(c.wobble) * 2;
    const r = c.radius;
    // The brute is lopsided on purpose: one ear hangs lower, one eye bigger.
    const lopsided = c.type === 'brute' ? 1 : 0;
    ctx.save();
    ctx.translate(c.x, c.y + wob);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Droopy floppy ears, hanging out to the sides.
    ctx.fillStyle = BLOB_DARK[c.type];
    ctx.strokeStyle = '#3d3350';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const earX = side * r * 0.58;
      const earY = -r * 0.82 + (side < 0 ? lopsided * 4 : 0);
      ctx.save();
      ctx.translate(earX, earY);
      ctx.rotate(side * 0.55);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.2, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Body: a lumpy purple-grey blob — bumps along the top so it never
    // looks neat. The wisp is smaller and rounder by its radius already.
    ctx.fillStyle = BLOB_COLORS[c.type];
    ctx.strokeStyle = '#3d3350';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.5);
    ctx.quadraticCurveTo(-r * 1.15, -r * 0.4, -r * 0.55, -r * 0.95);
    ctx.quadraticCurveTo(-r * 0.2, -r * 1.25, 0, -r * 1.05);
    ctx.quadraticCurveTo(r * 0.35, -r * 1.3, r * 0.7, -r * 0.85);
    ctx.quadraticCurveTo(r * 1.15, -r * 0.3, r, r * 0.5);
    ctx.quadraticCurveTo(r * 0.5, r * 0.2, 0, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.5, r * 0.2, -r, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // A green slime drip on the brute's chin.
    if (c.type === 'brute') {
      ctx.fillStyle = '#7ac74f';
      ctx.beginPath();
      ctx.arc(r * 0.3, r * 0.42, 3.5, 0, Math.PI * 2);
      ctx.arc(r * 0.3, r * 0.56, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed googly eyes: white balls, pupils squinting toward the nose.
    const eyeY = -r * 0.38;
    const eyeDX = r * 0.32;
    const eyeR = r * (c.type === 'wisp' ? 0.32 : 0.26);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#3d3350';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-eyeDX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(eyeDX, eyeY, eyeR + lopsided * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1426';
    ctx.beginPath();
    ctx.arc(-eyeDX + eyeR * 0.35, eyeY + 1, eyeR * 0.42, 0, Math.PI * 2);
    ctx.arc(eyeDX - eyeR * 0.35, eyeY + 1, eyeR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    // Open mouth with two big white front teeth sticking out.
    ctx.fillStyle = '#3d3350';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.3, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#3d3350';
    ctx.lineWidth = 2.5;
    const toothW = r * 0.22;
    const toothH = r * (c.type === 'brute' ? 0.42 : 0.32);
    for (const side of [-1, 1]) {
      const tx = side * r * 0.14 - toothW / 2;
      const ty = r * 0.04;
      const th = side < 0 ? toothH : toothH + lopsided * 4;
      roundRect(ctx, tx, ty, toothW, th, 3);
      ctx.fill();
      ctx.stroke();
    }
    // Hurt: a health tick above.
    if (c.hp < c.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-16, -c.radius - 14, 32, 5);
      ctx.fillStyle = '#ff5c5c';
      ctx.fillRect(-16, -c.radius - 14, 32 * (c.hp / c.maxHp), 5);
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of stateParticles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      if (p.kind === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + 8, p.y + 22);
        ctx.stroke();
      } else if (p.kind === 'fly') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.7 + 0.3 * Math.sin(p.life * 6)), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  let stateParticles = [];
  let stateFloaters = [];

  function drawFloaters() {
    ctx.textAlign = 'center';
    ctx.font = `bold 15px ${FONT}`;
    for (const f of stateFloaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#05080a';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function punchLight(lctx, x, y, radius, strength) {
    const g = lctx.createRadialGradient(x, y, 4, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, radius, 0, Math.PI * 2);
    lctx.fill();
  }

  function drawDarkness(state, cam) {
    const dark = darknessFactor(state);
    if (dark <= 0.02) return;
    lightCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, viewW, viewH);
    lightCtx.fillStyle = `rgba(7,9,26,${0.86 * dark})`;
    lightCtx.fillRect(0, 0, viewW, viewH);
    lightCtx.globalCompositeOperation = 'destination-out';
    const fx = (state.fireX - cam.x) * dpr;
    const fy = (state.fireY - cam.y) * dpr;
    punchLight(lightCtx, fx, fy, lightRadius(state) * dpr, 0.96);
    const px = (state.player.x - cam.x) * dpr;
    const py = (state.player.y - cam.y) * dpr;
    punchLight(lightCtx, px, py, 80 * dpr, 0.75);
    for (const pr of state.projectiles) {
      punchLight(lightCtx, (pr.x - cam.x) * dpr, (pr.y - cam.y) * dpr, 90 * dpr, 0.85);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(lightCanvas, 0, 0);
    ctx.restore();
  }

  function drawBar(x, y, w, h, frac, color, label, icon) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,10,0.72)';
    roundRect(ctx, x, y, w, h, 7);
    ctx.fill();
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = color;
    const iw = Math.max(0, (w - 6) * Math.max(0, Math.min(1, frac)));
    if (iw > 0) {
      roundRect(ctx, x + 3, y + 3, iw, h - 6, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${icon} ${label}`, x + 8, y + h / 2 + 0.5);
    ctx.restore();
  }

  function drawDial(state) {
    const cx = viewW / 2;
    const cy = 30;
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,10,0.72)';
    roundRect(ctx, cx - 92, cy - 20, 184, 40, 10);
    ctx.fill();
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const frac = state.phaseT / state.phaseLength;
    const sunX = cx - 70 + frac * 140;
    const sunY = cy - 9 - Math.sin(frac * Math.PI) * 7;
    ctx.fillStyle = state.phase === 'day' ? '#ffd76a' : '#b9a7ff';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.phase === 'day' ? `DAY ${state.night}` : `NIGHT ${state.night}`, cx, cy + 10);
    ctx.restore();
  }

  function drawInventory(state) {
    const items = [
      ['wood', '#e8b06a', '🪵'],
      ['stone', '#b9c4cc', '🪨'],
      ['berries', '#e86a8a', '🫐'],
      ['mushrooms', '#c9a7ff', '🍄'],
      ['torches', '#ffb347', '🔥'],
      ['cooked', '#ffd76a', '🍲'],
    ];
    const slot = 62;
    const total = items.length * slot;
    let x = (viewW - total) / 2;
    const y = viewH - 58;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    items.forEach(([key, color, icon], i) => {
      ctx.fillStyle = 'rgba(4,6,10,0.72)';
      roundRect(ctx, x + 4, y, slot - 8, 46, 9);
      ctx.fill();
      ctx.strokeStyle = '#05080a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = '18px sans-serif';
      ctx.fillText(icon, x + slot / 2, y + 15);
      ctx.fillStyle = color;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(String(state.inv[key]), x + slot / 2, y + 35);
      x += slot;
    });
    ctx.restore();
  }

  function drawTouchControls(input) {
    if (!input.touchMode) return;
    const joy = input.joystick;
    // Joystick base where the thumb rests.
    if (joy) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,233,168,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(joy.baseX, joy.baseY, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,168,0.45)';
      ctx.beginPath();
      ctx.arc(joy.baseX + joy.x * 40, joy.baseY + joy.y * 40, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,233,168,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(96, viewH - 150, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,168,0.5)';
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('MOVE', 96, viewH - 150);
      ctx.restore();
    }
    const buttons = [
      { id: 'gather', label: 'GATHER', action: 0 },
      { id: 'feed', label: 'FEED', action: 16 },
      { id: 'throw', label: 'THROW', action: 32 },
      { id: 'eat', label: 'EAT', action: 1024 },
    ];
    const bw = 74;
    const bh = 52;
    const list = [];
    buttons.forEach((b, i) => {
      const bx = viewW - (buttons.length - i) * (bw + 8);
      const by = viewH - 132;
      ctx.save();
      ctx.fillStyle = 'rgba(4,6,10,0.66)';
      roundRect(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = '#d8a94a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, bx + bw / 2, by + bh / 2);
      ctx.restore();
      list.push({ ...b, x: bx, y: by, w: bw, h: bh });
    });
    input.setButtons(list);
  }

  function drawPrompt(state) {
    const prompt = gatherPrompt(state);
    const nearFire = distanceToFire(state) < 170;
    let line = prompt;
    if (!line && nearFire && state.inv.wood > 0) line = 'Feed the fire — F';
    if (!line && nearFire && state.inv.mushrooms > 0) line = 'Roast a mushroom — C';
    if (!line && state.fireDying) line = 'THE FIRE IS DYING — feed it wood (F)!';
    if (!line) return;
    ctx.save();
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(line).width + 28;
    ctx.fillStyle = 'rgba(4,6,10,0.72)';
    roundRect(ctx, (viewW - w) / 2, viewH - 128, w, 34, 9);
    ctx.fill();
    ctx.strokeStyle = state.fireDying ? '#ff5c5c' : '#d8a94a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = state.fireDying ? '#ff8a8a' : '#ffe9a8';
    ctx.textBaseline = 'middle';
    ctx.fillText(line, viewW / 2, viewH - 110);
    ctx.restore();
  }

  function drawToast(view) {
    if (!view.toast || view.toastT <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, view.toastT);
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(view.toast).width + 28;
    ctx.fillStyle = 'rgba(4,6,10,0.78)';
    roundRect(ctx, (viewW - w) / 2, 76, w, 32, 9);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.textBaseline = 'middle';
    ctx.fillText(view.toast, viewW / 2, 93);
    ctx.restore();
  }

  function drawHUD(state, view) {
    drawBar(14, 12, 210, 26, state.player.health / 100, '#e84a4a', `HEALTH ${Math.ceil(state.player.health)}`, '♥');
    drawBar(14, 44, 210, 26, state.player.hunger / 100, '#7ac74f', `HUNGER ${Math.ceil(state.player.hunger)}`, '◆');
    const fuelFrac = state.fuel / FIRE_MAX;
    const pulse = fuelFrac < 0.25 ? 0.7 + Math.sin(view.time * 8) * 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawBar(viewW - 224, 12, 210, 26, fuelFrac, '#ff8c2f', `FIRE ${Math.ceil(state.fuel)}`, '🔥');
    ctx.restore();
    drawBar(viewW - 224, 44, 210, 26, 1, '#5c7a99', `SCORE ${state.score}`, '★');
    drawDial(state);
    drawInventory(state);
    drawPrompt(state);
    drawToast(view);
    if (state.rain) {
      ctx.save();
      ctx.fillStyle = '#8fb4d8';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('☂  rain — the fire burns faster', viewW / 2, 122);
      ctx.restore();
    }
    if (state.fireDying) {
      ctx.save();
      ctx.strokeStyle = `rgba(255,60,60,${0.5 + Math.sin(view.time * 6) * 0.3})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, viewW - 6, viewH - 6);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(view.muted ? 'M — sound off' : 'M — sound on · P — pause · H — help', viewW - 14, viewH - 70);
    ctx.restore();
  }

  function drawTitle(state, view, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,14,0.55)';
    ctx.fillRect(0, 0, viewW, viewH);
    const cx = viewW / 2;
    const cy = viewH / 2 - 40;
    // A painted campfire glow behind the title.
    const glow = ctx.createRadialGradient(cx, cy + 130, 10, cx, cy + 130, 260);
    glow.addColorStop(0, 'rgba(255,150,50,0.5)');
    glow.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 260, cy - 130, 520, 520);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb347';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('A  S U R V I V A L  G A M E', cx, cy - 108);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold ${Math.min(72, viewW / 11)}px ${TITLE_FONT}`;
    ctx.strokeStyle = '#05080a';
    ctx.lineWidth = 6;
    ctx.strokeText('The Last Campfire', cx, cy - 46);
    ctx.fillText('The Last Campfire', cx, cy - 46);
    ctx.fillStyle = '#d8c9a8';
    ctx.font = `italic 19px ${TITLE_FONT}`;
    ctx.fillText('One fire. One night at a time. Keep it burning.', cx, cy - 8);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 20px ${FONT}`;
    const blink = 0.65 + Math.sin(time * 3) * 0.35;
    ctx.globalAlpha = blink;
    ctx.fillText('Press ENTER or tap to play', cx, cy + 52);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#c9d4e8';
    ctx.font = `15px ${FONT}`;
    ctx.fillText('WASD move · E gather · F feed the fire · Space throw ember · Q throw torch', cx, cy + 88);
    ctx.fillText('T craft torch · B build a stone ring · C roast a mushroom · 1 / 2 / 3 eat', cx, cy + 112);
    if (view.best > 0) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`Best: ${view.bestNights} night${view.bestNights === 1 ? '' : 's'} survived · ${view.best} points`, cx, cy + 148);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Gather by day. The shadows come at night — and they fear the light.', cx, viewH - 28);
    ctx.restore();
  }

  function drawHelp(view) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,14,0.82)';
    ctx.fillRect(0, 0, viewW, viewH);
    const cx = viewW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold 34px ${TITLE_FONT}`;
    ctx.fillText('How to survive', cx, 110);
    const lines = [
      ['DAY', 'Explore the forest. Chop wood, pick berries, gather mushrooms and stones.'],
      ['THE FIRE', 'It is your light and your life. Feed it wood (F) — it burns faster every night.'],
      ['NIGHT', 'Shadows circle the firelight. They creep closer as the fire burns low.'],
      ['FIGHT', 'Throw embers (Space) or torches (Q). Craft torches with T — 2 wood each.'],
      ['BUILD', 'A stone ring (B, 6 stone) slows the burn. Roast mushrooms at the fire (C).'],
      ['EAT', 'Berries (1), mushrooms (2), roasted mushrooms (3) — hunger kills as surely as teeth.'],
      ['SCORE', 'One hundred points per night survived. How many dawns can you see?'],
    ];
    ctx.font = `16px ${FONT}`;
    let y = 170;
    for (const [head, body] of lines) {
      ctx.fillStyle = '#ffb347';
      ctx.font = `bold 16px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(head, cx - 170, y);
      ctx.fillStyle = '#e8e2d2';
      ctx.font = `16px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(body, cx - 150, y);
      y += 40;
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('Press H or Enter to go back', cx, y + 30);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,14,0.6)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold 44px ${TITLE_FONT}`;
    ctx.fillText('Paused', viewW / 2, viewH / 2 - 10);
    ctx.fillStyle = '#e8e2d2';
    ctx.font = `18px ${FONT}`;
    ctx.fillText('The fire waits. Press P to keep going.', viewW / 2, viewH / 2 + 30);
    ctx.restore();
  }

  function drawOver(state, view) {
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,14,0.72)';
    ctx.fillRect(0, 0, viewW, viewH);
    const cx = viewW / 2;
    const cy = viewH / 2 - 30;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a8a';
    ctx.font = `bold ${Math.min(56, viewW / 13)}px ${TITLE_FONT}`;
    const title = state.overReason === 'fire' ? 'The fire went out' : 'The dark takes you';
    ctx.fillText(title, cx, cy - 30);
    ctx.fillStyle = '#d8c9a8';
    ctx.font = `italic 20px ${TITLE_FONT}`;
    ctx.fillText(
      state.overReason === 'fire'
        ? 'The light faded, and the shadows closed in.'
        : 'Hunger and cold did what the shadows could not.',
      cx, cy + 6,
    );
    ctx.fillStyle = '#fff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(
      `You survived ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'}  ·  ${state.score} points`,
      cx, cy + 56,
    );
    ctx.fillStyle = '#ffd76a';
    ctx.font = `16px ${FONT}`;
    ctx.fillText(
      `Best: ${view.bestNights} night${view.bestNights === 1 ? '' : 's'} · ${view.best} points`,
      cx, cy + 88,
    );
    ctx.fillStyle = '#fff';
    ctx.font = `bold 19px ${FONT}`;
    const blink = 0.65 + Math.sin(view.time * 3) * 0.35;
    ctx.globalAlpha = blink;
    ctx.fillText('Press ENTER or tap to try again', cx, cy + 132);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function draw(state, screen, view, input) {
    const time = view.time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    const cam = camera(state);
    const daylight = 1 - darknessFactor(state);
    stateParticles = state.particles;
    stateFloaters = state.floaters;

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawGround(cam);
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, fn: () => drawNode(node, time) });
    drawables.push({ y: state.fireY, fn: () => drawFire(state, time) });
    for (const c of state.creatures) drawables.push({ y: c.y, fn: () => drawCreature(c, time) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    // Projectiles above the world.
    for (const pr of state.projectiles) {
      ctx.fillStyle = pr.kind === 'torch' ? '#ffb347' : '#ff9d5c';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.kind === 'torch' ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    drawParticles();
    drawFloaters();
    ctx.restore();

    // A warm wash of sunlight over the whole scene by day.
    if (daylight > 0) {
      ctx.fillStyle = `rgba(112,158,102,${daylight * 0.26})`;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = `rgba(255,216,150,${daylight * 0.1})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    drawDarkness(state, cam);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHUD(state, view);
      drawTouchControls(input);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, view, time);
    else if (screen === SCREEN_HELP) drawHelp(view);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, view);
  }

  return { draw, resize };
}
