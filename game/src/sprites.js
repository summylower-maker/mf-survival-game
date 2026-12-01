// Sprite atlas: ann's GPT reference art, sliced into transparent PNGs.
// The game draws these where it used to draw vector shapes; if a sprite has
// not loaded yet (or fails), the renderer falls back to the vector drawing,
// so the game never shows a blank.
//
// Each entry: file (relative to game/), h (world px tall when drawn),
// anchor 'feet' (sprite bottom sits at the entity's y) or 'center'.
export const SPRITE_DEFS = {
  // The survivor: the boy from the sprite atlas. Walk frames face left/right,
  // the big front pose faces down, the back view (from the character sheet)
  // faces up. All are drawn at the same height so the size never jumps.
  'player-down': { file: 'assets/sprites/player-down.png', h: 58, anchor: 'feet' },
  'player-up': { file: 'assets/sprites/player-up.png', h: 58, anchor: 'feet' },
  'player-right-1': { file: 'assets/sprites/player-right-1.png', h: 58, anchor: 'feet' },
  'player-right-2': { file: 'assets/sprites/player-right-2.png', h: 58, anchor: 'feet' },
  'player-left-1': { file: 'assets/sprites/player-left-1.png', h: 58, anchor: 'feet' },
  'player-left-2': { file: 'assets/sprites/player-left-2.png', h: 58, anchor: 'feet' },
  'player-side-stand': { file: 'assets/sprites/player-side-stand.png', h: 58, anchor: 'feet' },
  'player-sit': { file: 'assets/sprites/player-sit.png', h: 58, anchor: 'feet' },
  // Night creatures: the wolf is the standard shade, the boar is the big
  // brute, and the little shadow blob is the fast wisp.
  'wolf-1': { file: 'assets/sprites/wolf-1.png', h: 52, anchor: 'feet' },
  'wolf-2': { file: 'assets/sprites/wolf-2.png', h: 52, anchor: 'feet' },
  'boar-1': { file: 'assets/sprites/boar-1.png', h: 64, anchor: 'feet' },
  'boar-2': { file: 'assets/sprites/boar-2.png', h: 64, anchor: 'feet' },
  'shadow-1': { file: 'assets/sprites/shadow-1.png', h: 40, anchor: 'feet' },
  'shadow-2': { file: 'assets/sprites/shadow-2.png', h: 40, anchor: 'feet' },
  // Forest: oak and pine, bushes, mushrooms and rocks to gather from.
  'tree-oak': { file: 'assets/sprites/tree-oak.png', h: 132, anchor: 'feet' },
  'tree-pine': { file: 'assets/sprites/tree-pine.png', h: 112, anchor: 'feet' },
  'bush': { file: 'assets/sprites/bush.png', h: 36, anchor: 'feet' },
  'mushroom': { file: 'assets/sprites/mushroom.png', h: 30, anchor: 'feet' },
  'rock': { file: 'assets/sprites/rock.png', h: 26, anchor: 'feet' },
  // Camp: the tent by the fire, a torch, a lantern, and the four campfires
  // (small to big flame). The cooking pot, workbench and furnace appear
  // beside the fire as stone rings are built.
  'tent': { file: 'assets/sprites/tent.png', h: 78, anchor: 'feet' },
  'torch': { file: 'assets/sprites/torch.png', h: 56, anchor: 'feet' },
  'lantern': { file: 'assets/sprites/lantern.png', h: 40, anchor: 'feet' },
  'fire-1': { file: 'assets/sprites/fire-1.png', h: 62, anchor: 'feet' },
  'fire-2': { file: 'assets/sprites/fire-2.png', h: 66, anchor: 'feet' },
  'fire-3': { file: 'assets/sprites/fire-3.png', h: 70, anchor: 'feet' },
  'fire-4': { file: 'assets/sprites/fire-4.png', h: 72, anchor: 'feet' },
  'prop-pot': { file: 'assets/sprites/prop-pot.png', h: 72, anchor: 'feet' },
  'prop-workbench': { file: 'assets/sprites/prop-workbench.png', h: 62, anchor: 'feet' },
  'prop-furnace': { file: 'assets/sprites/prop-furnace.png', h: 78, anchor: 'feet' },
  // HUD: a heart for the health bar and the item-slot icons.
  'heart': { file: 'assets/sprites/heart.png', h: 20, anchor: 'center' },
  'bowl': { file: 'assets/sprites/bowl.png', h: 26, anchor: 'center' },
  'slot-berry': { file: 'assets/sprites/slot-berry.png', h: 46, anchor: 'center' },
  'slot-wood': { file: 'assets/sprites/slot-wood.png', h: 46, anchor: 'center' },
  'slot-stone': { file: 'assets/sprites/slot-stone.png', h: 46, anchor: 'center' },
  'slot-lantern': { file: 'assets/sprites/slot-lantern.png', h: 46, anchor: 'center' },
  // Full-scene maps for the title and game-over screens.
  'map-title': { file: 'assets/maps/map1.jpg', h: 0, anchor: 'cover' },
  'map-over': { file: 'assets/maps/map2.jpg', h: 0, anchor: 'cover' },
};

const images = new Map();
let loaded = 0;
let total = 0;

function loadAll() {
  for (const [name, def] of Object.entries(SPRITE_DEFS)) {
    total += 1;
    const img = new Image();
    img.onload = () => { loaded += 1; };
    img.onerror = () => { loaded += 1; };
    img.src = def.file;
    images.set(name, img);
  }
}

// Start loading as soon as this module is imported.
loadAll();

/** The loaded image for a sprite, or null while it is still loading. */
export function spriteImage(name) {
  const img = images.get(name);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

/** True once every sprite has either loaded or failed. */
export function spritesReady() {
  return loaded >= total;
}

/**
 * Draw a sprite centred on (x, y) at its defined height, keeping its
 * aspect ratio. anchor 'feet' puts the sprite's bottom at y; 'center'
 * centres it on (x, y). Returns false when the sprite is not loaded yet.
 */
export function drawSprite(ctx, name, x, y, flipX = false) {
  const def = SPRITE_DEFS[name];
  const img = spriteImage(name);
  if (!def || !img) return false;
  const w = (def.h * img.naturalWidth) / img.naturalHeight;
  const h = def.h;
  const top = def.anchor === 'feet' ? y - h : y - h / 2;
  ctx.save();
  if (flipX) {
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, top, w, h);
  } else {
    ctx.drawImage(img, x - w / 2, top, w, h);
  }
  ctx.restore();
  return true;
}

/**
 * Draw a sprite at an explicit width/height (for HUD icons). Returns false
 * when the sprite is not loaded yet.
 */
export function drawSpriteSized(ctx, name, x, y, w, h) {
  const img = spriteImage(name);
  if (!img) return false;
  ctx.drawImage(img, x, y, w, h);
  return true;
}

/**
 * Draw an image to cover the whole screen (for the map backdrops), keeping
 * its aspect ratio and cropping the overflow. Returns false when not loaded.
 */
export function drawCover(ctx, name, viewW, viewH) {
  const img = spriteImage(name);
  if (!img) return false;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.max(viewW / iw, viewH / ih);
  const w = iw * scale;
  const h = ih * scale;
  ctx.drawImage(img, (viewW - w) / 2, (viewH - h) / 2, w, h);
  return true;
}
