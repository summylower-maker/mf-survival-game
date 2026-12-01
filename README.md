# The Last Campfire — a survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/summylower-maker/mf-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/summylower-maker/mf-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

One fire. One night at a time. Keep it burning.

You are alone in a dark forest with one campfire — the fire is your light,
warmth, and safety. By day, explore the forest and gather wood, berries,
mushrooms and stone. By night, shadow creatures circle the firelight; they
will not enter the light, but as the fire burns low they creep closer. Feed
the fire with wood to keep them back, throw embers and torches to drive them
off, and build stone rings so the fire burns slower. If the fire dies, the
dark takes you. How many dawns can you see?

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server — no network, no install). Keyboard and mouse, with touch
controls on a phone or tablet: a virtual joystick on the left, action
buttons on the right.

- **Move** — WASD / arrow keys (or the joystick)
- **E** — gather: chop wood, pick berries, gather mushrooms, collect stones
- **F** — feed the fire with wood (stand by the fire)
- **Space** — throw an ember (costs a little fire)
- **Q** — throw a torch (craft one first)
- **T** — craft a torch (2 wood)
- **B** — build a stone ring (6 stone, by the fire; slows the burn)
- **C** — roast a mushroom at the fire
- **1 / 2 / 3** — eat a berry / mushroom / roasted mushroom
- **P** — pause, **H** — how to play, **M** — mute

Survive the night to score: 100 points a night, plus what you gather,
craft, cook and banish. Each night brings more creatures and a faster
burn. Health, hunger and fire are all on the HUD, with your inventory
along the bottom.

## Files

- `game/` — the game itself, plain static files: `index.html` and
  `src/` (one module per job: `config`, `world`, `player`, `creatures`,
  `crafting`, `input`, `audio`, `render`, `shots`, `main`, plus `sprites`,
  which loads the pixel-art sprite sheet)
- `game/assets/` — the art: `sprites/` (42 pixel-art sprites sliced from
  the reference atlas: the boy, wolves, boars, shadow creatures, trees,
  campfire, tent, HUD slots), `maps/` (two forest-camp maps used as the
  title and game-over backdrops), `reference/` (the six GPT-made
  reference sheets the sprites and maps come from), and
  `sprite_manifest.json` (the slice coordinates for every sprite)
- `screenshots/` — four renders of the game itself: title, a day of
  gathering with the first stone ring built, the second night with the
  shadows closing in, and the game-over screen
- `shots.json` — which `?shot=` scene each screenshot comes from
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes the dossier with `vendor/makefun-game.ts`

The art is pixel art sliced from the reference sheets (a soft, cozy
forest: sage-green ground, warm browns, a boy with a backpack, grey
wolves and boars for the night creatures, a tent and a cooking-pot
tripod by the fire) with the green slime smoke and the "啪叽！" banish
splat kept from the ugly-cute version, and all sound is synthesised
with Web Audio (fire crackle, wind, goofy honks, wet splats and boings).
Nothing is loaded over the network.

## Comfort (v1.3)

The camera no longer follows the player 1:1 — it has a 70px dead zone
around the screen centre and eases toward the player, so the view
glides instead of jerking. A creature hit no longer teleports the
player: the feedback is a red burst, a red "−damage" floater and a
brief red edge flash, with no movement. The touch joystick has a small
dead zone so a resting thumb does not drift the player.
