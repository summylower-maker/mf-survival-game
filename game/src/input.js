// Input: keyboard, mouse and touch. WASD/arrows move, E gathers, F feeds
// the fire, Space throws an ember, Q throws a torch, T crafts a torch,
// B builds a stone ring, C cooks, 1/2/3 eat, P pauses, M mutes, H help.
// Touch gets a virtual joystick on the left and action buttons on the right.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_HELP = 8;
export const ACTION_FEED = 16;
export const ACTION_THROW_EMBER = 32;
export const ACTION_THROW_TORCH = 64;
export const ACTION_CRAFT_TORCH = 128;
export const ACTION_BUILD_RING = 256;
export const ACTION_COOK = 512;
export const ACTION_EAT_BERRY = 1024;
export const ACTION_EAT_MUSHROOM = 2048;
export const ACTION_EAT_COOKED = 4096;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_THROW_EMBER,
  p: ACTION_PAUSE, P: ACTION_PAUSE, Escape: ACTION_PAUSE,
  m: ACTION_MUTE, M: ACTION_MUTE,
  h: ACTION_HELP, H: ACTION_HELP,
  f: ACTION_FEED, F: ACTION_FEED,
  q: ACTION_THROW_TORCH, Q: ACTION_THROW_TORCH,
  t: ACTION_CRAFT_TORCH, T: ACTION_CRAFT_TORCH,
  b: ACTION_BUILD_RING, B: ACTION_BUILD_RING,
  c: ACTION_COOK, C: ACTION_COOK,
  1: ACTION_EAT_BERRY, 2: ACTION_EAT_MUSHROOM, 3: ACTION_EAT_COOKED,
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let joyActive = false;
  let joyId = -1;
  let joyBaseX = 0;
  let joyBaseY = 0;
  let joyX = 0;
  let joyY = 0;
  let touchMode = false;
  let buttonHeld = null;
  let tapStart = null;
  const buttons = [];

  function press(action) {
    actions |= action;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    const action = KEY_ACTIONS[e.key];
    if (action) {
      press(action);
      if (e.key === ' ') e.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touchMode = true;
    const pos = canvasPos(e);
    // Touch buttons first.
    for (const b of buttons) {
      if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
        buttonHeld = b;
        press(b.action);
        e.preventDefault();
        return;
      }
    }
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      joyActive = true;
      joyId = e.pointerId;
      joyBaseX = pos.x;
      joyBaseY = pos.y;
      joyX = 0;
      joyY = 0;
      tapStart = { x: pos.x, y: pos.y, t: performance.now() };
    }
    // A mouse click anywhere confirms on the title / game-over screens.
    if (e.pointerType === 'mouse') press(ACTION_CONFIRM);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!joyActive || e.pointerId !== joyId) return;
    const pos = canvasPos(e);
    const dx = pos.x - joyBaseX;
    const dy = pos.y - joyBaseY;
    const len = Math.hypot(dx, dy);
    const max = 56;
    const cl = len > max ? max / len : 1;
    joyX = (dx * cl) / max;
    joyY = (dy * cl) / max;
  });
  function endPointer(e) {
    if (e.pointerId === joyId) {
      // A quick tap (not a drag) confirms, so touch can start the game
      // from the title and game-over screens.
      if (tapStart && performance.now() - tapStart.t < 300) {
        const pos = canvasPos(e);
        if (Math.hypot(pos.x - tapStart.x, pos.y - tapStart.y) < 14) press(ACTION_CONFIRM);
      }
      tapStart = null;
      joyActive = false;
      joyX = 0;
      joyY = 0;
    }
    if (buttonHeld) buttonHeld = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  return {
    /** The movement vector for this frame, -1..1 on each axis. */
    move() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (joyActive) {
        // Dead zone: thumb micro-wobble must not move the player (and the
        // camera with it). Below it the stick reads as still.
        const mag = Math.hypot(joyX, joyY);
        if (mag < 0.18) return { x: 0, y: 0 };
        x = Math.round(joyX * 100) / 100;
        y = Math.round(joyY * 100) / 100;
      }
      return { x, y };
    },
    get moveX() {
      return this.move().x;
    },
    get moveY() {
      return this.move().y;
    },
    /** True while the gather key (E) or the on-screen gather button is held. */
    get gather() {
      return keys.has('e') || buttonHeld?.id === 'gather';
    },
    get spaceHeld() {
      return keys.has(' ');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    get touchMode() {
      return touchMode;
    },
    get joystick() {
      return joyActive ? { baseX: joyBaseX, baseY: joyBaseY, x: joyX, y: joyY } : null;
    },
    /** The renderer registers the touch buttons it draws, each frame. */
    setButtons(list) {
      buttons.length = 0;
      buttons.push(...list);
    },
  };
}
