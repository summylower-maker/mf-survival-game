// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between five screens: title, help, play, paused and game over.
//
// ?seed=N fixes the forest. ?shot=title|day|night|over (with &seed=N)
// stages that scene instead of running the loop, paints it, and sets
// window.__shotReady for a screenshot. The single-file build loads from a
// data: URL, so it reads the same values from a #shot=name&seed=N hash.
//
// window.__campfireProbe is a small test hook: the state, and a few ways to
// drive it (start the game, force night, kill the fire) for automated
// play-testing.
import { BEST_KEY, NIGHTS_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  EVENT_BANISH, EVENT_DAWN, EVENT_FIRE_LOW, EVENT_GATHER, EVENT_HIT,
  EVENT_NIGHT, EVENT_OVER, createWorld, resetWorld, stepWorld,
} from './world.js';
import { eatFood } from './player.js';
import {
  buildRing, cookMushroom, craftTorch, feedFire, throwEmber, throwTorch,
} from './crafting.js';
import {
  ACTION_BUILD_RING, ACTION_CONFIRM, ACTION_COOK, ACTION_CRAFT_TORCH,
  ACTION_EAT_BERRY, ACTION_EAT_COOKED, ACTION_EAT_MUSHROOM, ACTION_FEED,
  ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_THROW_EMBER,
  ACTION_THROW_TORCH, createInput,
} from './input.js';
import {
  SCREEN_HELP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
// A data: URL (the standalone single file) carries no query string, so a
// #shot=name hash stages the scene there too.
const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const shot = params.get('shot') ?? hashParams.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? hashParams.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state, stepWorld);
  const view = {
    time: name === 'night' ? 42 : 12,
    toast: '', toastT: 0,
    // The staged best is never below what the staged game itself scored.
    best: Math.max(scene.best, state.score),
    bestNights: Math.max(scene.bestNights, state.nightsSurvived),
    muted: false,
  };
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, view, input);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest(BEST_KEY);
  let bestNights = readBest(NIGHTS_KEY);
  let accumulator = 0;
  let last = performance.now();
  let viewTime = 0;
  let toast = '';
  let toastT = 0;
  let hurtFlashT = 0;
  let muted = false;

  function view() {
    return { time: viewTime, toast, toastT, best, bestNights, muted, hurtFlashT };
  }

  function say(message) {
    toast = message;
    toastT = 3;
  }

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(state);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Keep the fire burning.');
    say('Day 1 — gather wood and food before dark');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (state.score > best) {
      best = state.score;
      saveBest(BEST_KEY, best);
    }
    if (state.nightsSurvived > bestNights) {
      bestNights = state.nightsSurvived;
      saveBest(NIGHTS_KEY, bestNights);
    }
    announce(`Game over. Survived ${state.nightsSurvived} nights, ${state.score} points.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_HELP) screen = SCREEN_HELP;
      else if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_HELP) {
      if (actions & (ACTION_HELP | ACTION_CONFIRM | ACTION_PAUSE)) screen = SCREEN_TITLE;
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        return;
      }
      if (actions & ACTION_HELP) {
        screen = SCREEN_HELP;
        return;
      }
      if (actions & ACTION_FEED) {
        const msg = feedFire(state);
        if (msg) say(msg);
        if (msg === 'fed the fire') audio.feedFire();
      }
      if (actions & ACTION_THROW_EMBER) {
        const msg = throwEmber(state);
        if (msg && msg !== 'thrown') say(msg);
      }
      if (actions & ACTION_THROW_TORCH) {
        const msg = throwTorch(state);
        if (msg && msg !== 'thrown') say(msg);
      }
      if (actions & ACTION_CRAFT_TORCH) {
        const msg = craftTorch(state);
        if (msg) say(msg);
        if (msg.startsWith('torch crafted')) audio.craft();
      }
      if (actions & ACTION_BUILD_RING) {
        const msg = buildRing(state);
        if (msg) say(msg);
        if (msg === 'stone ring built') audio.build();
      }
      if (actions & ACTION_COOK) {
        const msg = cookMushroom(state);
        if (msg) say(msg);
        if (msg === 'roasted a mushroom') audio.craft();
      }
      if (actions & ACTION_EAT_BERRY) {
        const msg = eatFood(state, 'berry');
        if (msg) {
          say(msg);
          audio.eat();
        }
      }
      if (actions & ACTION_EAT_MUSHROOM) {
        const msg = eatFood(state, 'mushroom');
        if (msg) {
          say(msg);
          audio.eat();
        }
      }
      if (actions & ACTION_EAT_COOKED) {
        const msg = eatFood(state, 'cooked');
        if (msg) {
          say(msg);
          audio.eat();
        }
      }
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) audio.pickup();
    if (events & EVENT_BANISH) audio.banish();
    if (events & EVENT_HIT) {
      audio.hurt();
      say('A shadow struck you!');
      hurtFlashT = 0.25;
    }
    if (events & EVENT_NIGHT) {
      audio.nightfall();
      const coming = state.creatures.length;
      say(`Night ${state.night} — ${coming} shadow${coming === 1 ? '' : 's'} closing in`);
      announce(`Night ${state.night}.`);
    }
    if (events & EVENT_DAWN) {
      audio.dawn();
      say(`Dawn of day ${state.night} — you survived the night!`);
      announce(`Day ${state.night}.`);
    }
    if (events & EVENT_FIRE_LOW) say('The fire is burning low — feed it!');
    if (events & EVENT_OVER) endGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen shows the forest breathing behind the words.
      // The fire is kept fed here: the title is a backdrop, not a game.
      stepWorld(state, { moveX: 0, moveY: 0, gather: false }, STEP);
      if (state.over) resetWorld(state);
      if (state.fuel < 60) state.fuel = 60;
      return;
    }
    const mv = input.move();
    const events = stepWorld(state, { moveX: mv.x, moveY: mv.y, gather: input.gather }, STEP);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    viewTime += dt;
    if (toastT > 0) toastT -= dt;
    if (hurtFlashT > 0) hurtFlashT -= dt;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.setMood(state.fuel, state.phase === 'night', state.rain);
    // A creature's growl now and then, from the dark.
    for (const c of state.creatures) {
      if (c.growled) {
        c.growled = false;
        audio.growl();
      }
    }
    renderer.draw(state, screen, view(), input);
  }

  // Leaving the tab pauses a running game rather than letting the fire die unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Test hook: drive the game from an automated play-test.
  window.__campfireProbe = {
    state,
    get screen() {
      return screen;
    },
    start: startGame,
    press(action) {
      if (action === 'confirm') startGame();
    },
    setFuel(value) {
      state.fuel = value;
    },
    forceNight() {
      state.phaseT = state.phaseLength;
    },
    forceDawn() {
      if (state.phase === 'night') state.phaseT = state.phaseLength;
    },
    give(item, amount) {
      state.inv[item] = (state.inv[item] ?? 0) + amount;
    },
    teleportNearFire() {
      state.player.x = state.fireX + 80;
      state.player.y = state.fireY + 50;
    },
    teleportToNode(kind) {
      const node = state.nodes.find((n) => n.kind === kind && n.alive);
      if (node) {
        state.player.x = node.x;
        state.player.y = node.y + 40;
        return true;
      }
      return false;
    },
  };

  announce('The Last Campfire. Press Enter or tap to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
