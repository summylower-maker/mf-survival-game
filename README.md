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
  `crafting`, `input`, `audio`, `render`, `shots`, `main`)
- `screenshots/` — four renders of the game itself: title, a day of
  gathering with the first stone ring built, the second night with the
  shadows closing in, and the game-over screen
- `shots.json` — which `?shot=` scene each screenshot comes from
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes the dossier with `vendor/makefun-game.ts`

All art is drawn in code (dark comic style: black ground, gold firelight,
blue-purple night — with ugly-cute shadow blobs, crossed googly eyes, big
front teeth, droopy ears, and green slime smoke over the fire) and all
sound is synthesised with Web Audio (fire crackle, wind, goofy honks, wet
splats and boings). Nothing is loaded over the network.
