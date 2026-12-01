// Survival game play-test + screenshot run (CDP pipe mode).
// 1) Plays the multi-file game end to end: title -> play -> gather ->
//    feed/build -> night -> throw -> game over -> restart, failing on any
//    page exception. 2) Takes the 4 submission screenshots from ?shot=
//    scenes at 1280x800 JPEG. 3) Quick touch check at phone width.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const ROOT = '/tmp/campfire-v14';
const SINGLE = '/home/hatch/workspace/goals/make-fun-bounty-batch-submissions/files/survival-game.html';
const OUT = `${ROOT}/screenshots`;
const dataUrl = 'data:text/html;base64,' + Buffer.from(readFileSync(SINGLE, 'utf8'), 'utf8').toString('base64');
const WRAPPER = '/opt/hatch/bin/hatch-chromium-sandbox';
const CHROME = '/opt/meta-chromium/chrome';

mkdirSync(OUT, { recursive: true });
mkdirSync('/tmp/chrome-survival-profile', { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];

const chrome = spawn(WRAPPER, [
  CHROME, '--headless=new', '--remote-debugging-pipe', '--no-sandbox',
  '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1280,800',
  '--user-data-dir=/tmp/chrome-survival-profile',
], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });

let nextId = 1;
const pending = new Map();
const exceptions = [];
let sessionId = null;
let buf = Buffer.alloc(0);

function send(method, params, session) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const msg = { id, method, params: params || {} };
    if (session) msg.sessionId = session;
    chrome.stdio[3].write(JSON.stringify(msg) + '\0');
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }
    }, 30000);
  });
}

chrome.stdio[4].on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  let idx;
  while ((idx = buf.indexOf(0)) !== -1) {
    const raw = buf.slice(0, idx).toString('utf8');
    buf = buf.slice(idx + 1);
    if (!raw.trim()) continue;
    let msg;
    try { msg = JSON.parse(raw); } catch { continue; }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).resolve(msg.result || {});
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 600));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      exceptions.push('console.error: ' + JSON.stringify(msg.params.args).slice(0, 300));
    }
  }
});

async function evalJs(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (res.exceptionDetails) throw new Error('page exception: ' + JSON.stringify(res.exceptionDetails).slice(0, 500));
  return res.result ? res.result.value : undefined;
}

const KEYMAP = {
  Enter: { key: 'Enter', code: 'Enter', vk: 13 },
  ' ': { key: ' ', code: 'Space', vk: 32 },
  e: { key: 'e', code: 'KeyE', vk: 69 },
  f: { key: 'f', code: 'KeyF', vk: 70 },
  b: { key: 'b', code: 'KeyB', vk: 66 },
  w: { key: 'w', code: 'KeyW', vk: 87 },
  a: { key: 'a', code: 'KeyA', vk: 65 },
  s: { key: 's', code: 'KeyS', vk: 83 },
  d: { key: 'd', code: 'KeyD', vk: 68 },
  p: { key: 'p', code: 'KeyP', vk: 80 },
};

async function keyPress(name, holdMs = 80) {
  const k = KEYMAP[name];
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }, sessionId);
  await sleep(holdMs);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }, sessionId);
}

async function keyHold(name, ms) {
  const k = KEYMAP[name];
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }, sessionId);
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }, sessionId);
}

async function shotJpeg(path) {
  const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }, sessionId);
  writeFileSync(path, Buffer.from(res.data, 'base64'));
  console.log('screenshot saved:', path);
}

function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

async function main() {
  await sleep(3000);
  if (chrome.exitCode !== null) throw new Error('chrome exited early with code ' + chrome.exitCode);
  const created = await send('Target.createTarget', { url: 'about:blank' });
  const attached = await send('Target.attachToTarget', { targetId: created.targetId, flatten: true });
  sessionId = attached.sessionId;
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);

  // ---- Play-test the live game ----
  await send('Page.navigate', { url: dataUrl + '#seed=1234' }, sessionId);
  await sleep(2000);
  check('probe present', (await evalJs('typeof window.__campfireProbe')) === 'object');
  check('title screen', (await evalJs('window.__campfireProbe.screen')) === 'title');

  await keyPress('Enter');
  await sleep(800);
  check('starts game', (await evalJs('window.__campfireProbe.screen')) === 'play');

  // Move with WASD for a moment.
  const x0 = await evalJs('window.__campfireProbe.state.player.x');
  await keyHold('d', 700);
  const x1 = await evalJs('window.__campfireProbe.state.player.x');
  check('WASD moves player', x1 > x0 + 20, `x ${x0.toFixed(0)} -> ${x1.toFixed(0)}`);

  // Gather wood: teleport to a tree, hold E.
  await evalJs('window.__campfireProbe.teleportToNode("tree")');
  await sleep(300);
  await keyHold('e', 2200);
  const wood = await evalJs('window.__campfireProbe.state.inv.wood');
  check('gather wood', wood >= 2, `wood=${wood}`);

  // Feed the fire.
  await evalJs('window.__campfireProbe.give("wood", 5)');
  await evalJs('window.__campfireProbe.teleportNearFire()');
  const fuel0 = await evalJs('window.__campfireProbe.state.fuel');
  await keyPress('f');
  await sleep(200);
  const fuel1 = await evalJs('window.__campfireProbe.state.fuel');
  check('feed fire', fuel1 > fuel0, `fuel ${fuel0.toFixed(1)} -> ${fuel1.toFixed(1)}`);

  // Build a stone ring.
  await evalJs('window.__campfireProbe.give("stone", 6)');
  await keyPress('b');
  await sleep(200);
  check('build stone ring', (await evalJs('window.__campfireProbe.state.rings')) === 1);

  // Night falls: creatures spawn.
  await evalJs('window.__campfireProbe.forceNight()');
  await sleep(2500);
  const phase = await evalJs('window.__campfireProbe.state.phase');
  const creatureCount = await evalJs('window.__campfireProbe.state.creatures.length');
  check('night starts', phase === 'night', `phase=${phase}`);
  check('creatures spawn', creatureCount >= 3, `creatures=${creatureCount}`);

  // Throw an ember.
  const fuelBefore = await evalJs('window.__campfireProbe.state.fuel');
  await keyPress(' ');
  await sleep(300);
  const proj = await evalJs('window.__campfireProbe.state.projectiles.length');
  const fuelAfter = await evalJs('window.__campfireProbe.state.fuel');
  check('throw ember', proj >= 1 || fuelAfter < fuelBefore, `projectiles=${proj} fuel ${fuelBefore.toFixed(1)}->${fuelAfter.toFixed(1)}`);

  // Pause and resume.
  await keyPress('p');
  await sleep(200);
  check('pause', (await evalJs('window.__campfireProbe.screen')) === 'paused');
  await keyPress('p');
  await sleep(200);
  check('resume', (await evalJs('window.__campfireProbe.screen')) === 'play');

  // Let the fire die: game over, then restart.
  await evalJs('window.__campfireProbe.setFuel(0.5)');
  let over = false;
  for (let i = 0; i < 20; i += 1) {
    await sleep(600);
    if ((await evalJs('window.__campfireProbe.screen')) === 'over') { over = true; break; }
  }
  check('game over when fire dies', over);
  const nights = await evalJs('window.__campfireProbe.state.nightsSurvived');
  console.log(`  game over after ${nights} night(s), score=${await evalJs('window.__campfireProbe.state.score')}`);
  await keyPress('Enter');
  await sleep(500);
  check('restart works', (await evalJs('window.__campfireProbe.screen')) === 'play'
    && (await evalJs('window.__campfireProbe.state.fuel')) > 50);

  // ---- Screenshots from the staged scenes ----
  const shots = [['title', '1-title.jpg'], ['day', '2-day.jpg'], ['night', '3-night.jpg'], ['over', '4-over.jpg']];
  for (const [name, file] of shots) {
    // A fragment-only navigation does not reload a data: URL, so go via
    // about:blank first to force a fresh load of the staged scene.
    await send('Page.navigate', { url: 'about:blank' }, sessionId);
    await sleep(400);
    await send('Page.navigate', { url: `${dataUrl}#shot=${name}&seed=1234` }, sessionId);
    let ready = false;
    for (let i = 0; i < 30; i += 1) {
      await sleep(300);
      if (await evalJs('window.__shotReady === true')) { ready = true; break; }
    }
    check(`shot ${name} ready`, ready);
    if (ready) await shotJpeg(`${OUT}/${file}`);
  }

  // ---- Touch check at phone width ----
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await send('Page.navigate', { url: 'about:blank' }, sessionId);
  await sleep(400);
  await send('Page.navigate', { url: dataUrl + '#seed=99' }, sessionId);
  // The restyled single-file is ~1.1 MB (inlined sprites/maps); wait for the
  // probe to be ready instead of a fixed short sleep.
  let touchReady = false;
  for (let i = 0; i < 30; i += 1) {
    await sleep(300);
    if ((await evalJs('typeof window.__campfireProbe')) === 'object'
      && (await evalJs('window.__campfireProbe.screen')) === 'title') { touchReady = true; break; }
  }
  check('touch page ready', touchReady);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 422, id: 1 }] }, sessionId);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
  await sleep(600);
  check('touch tap starts game', (await evalJs('window.__campfireProbe.screen')) === 'play');
  const tx0 = await evalJs('window.__campfireProbe.state.player.x');
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 96, y: 700, id: 2 }] }, sessionId);
  for (let i = 0; i < 8; i += 1) {
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 130, y: 700, id: 2 }] }, sessionId);
    await sleep(120);
  }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
  const tx1 = await evalJs('window.__campfireProbe.state.player.x');
  check('touch joystick moves player', tx1 > tx0 + 10, `x ${tx0.toFixed(0)} -> ${tx1.toFixed(0)}`);
  await shotJpeg('/tmp/touch-check-v14.jpg');

  console.log(`EXCEPTIONS: ${exceptions.length}`);
  for (const e of exceptions) console.log('EXCEPTION:', e);
  if (exceptions.length > 0) failures.push('page exceptions');
  console.log(failures.length === 0 ? 'PLAYTEST ALL PASS' : `PLAYTEST FAILURES: ${failures.join(', ')}`);
  chrome.kill();
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('PLAYTEST FAILED:', err.message);
  try { chrome.kill(); } catch { /* ignore */ }
  process.exit(2);
});
