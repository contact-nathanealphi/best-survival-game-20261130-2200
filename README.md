[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/contact-nathanealphi/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/contact-nathanealphi/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberholt — Last Light of the Mossvale

A complete survival game in a desktop browser, built for the
[make.fun bounty](https://make.fun/bounty/best-survival-game-20261130-2200).
Wren the hearth-keeper is stranded in the Mossvale, a mossy pine valley that
forgets the sun. Gather by day, build a fire before dark, and keep the
Duskmaws — shade-wolves with glowing eyes — out of the firelight. Survive to
the dawn of Day 6.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No network needed — everything is drawn and sounded
in code.

| Key | What it does |
|---|---|
| WASD / arrows | Move |
| Click / Space | Swing the hatchet (chop, mine, pick, fight) |
| 1 | Build a campfire — 5 wood + 3 stone |
| 2 | Light a torch — 2 wood + 1 fiber |
| 3 | Raise a palisade — 6 wood |
| Q | Eat (a cooked meal first, else a berry) |
| F | Cook a meal at a campfire — 2 berries |
| E | Feed a campfire — 1 wood, +40s of burn |
| C | Crafting list |
| M | Mute · P / Esc pause · R restart after the end |

## The loop

- **Day (85s):** chop pines for wood, mine rocks for stone, pick red berry
  bushes and golden fiber shrubs. Hunger drains slowly.
- **Dusk (15s):** the light goes orange. Light the campfire now — its glow
  is the only thing Duskmaws will not enter.
- **Night (40s):** Duskmaws hunt. They circle the firelight and charge
  anything outside it. A torch lets you gather after dark; a palisade
  blocks a charge. Hunger drains faster.
- **Dawn (10s):** fog lifts, a new day begins. Berries regrow; fires burn
  down and must be fed.
- **Win:** reach the dawn of Day 6. **Lose:** health reaches zero — from
  bites, or from starving.

Cooking matters: a raw berry restores 14 hunger; a meal cooked at the fire
restores 55. Health comes back slowly while you are fed, faster beside a
lit fire. Rain sometimes falls and makes fires burn a little faster.

## Layout

- `game/` — the playable game as static files (`index.html` + `src/` modules)
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded random (mulberry32), so `?seed=N` replays
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio sounds, no audio files
- `game/src/world.js` — valley, player, wolves, gathering, crafting, clock
- `game/src/render.js` — sky, ground, creatures, firelight, HUD, screens
- `game/src/shots.js` — the autopilot that stages the four screenshots
- `game/src/main.js` — boot, the fixed-step loop, screens
- `tools/shots.mjs` — takes the screenshots and smoke-tests a live game
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library

## Screenshots

Four real renders of the game's own code, staged by the autopilot in
`game/src/shots.js` from seed 7 (`node tools/shots.mjs 7`):

1. `1-day.jpg` — day 1: Wren fells a pine beside her lit campfire and a
   raised palisade, wood in the air, a Duskmaw at the treeline, full HUD.
2. `2-night.jpg` — night: warm firelight, torch in hand, two Duskmaws at
   the light's edge, one already nicked by the hatchet.
3. `3-craft.jpg` — dusk: the crafting list open beside the built camp,
   each recipe marked ready or short of materials.
4. `4-dawn.jpg` — first light: rose-gold dawn, fog lifting, a meal just
   cooked on the still-burning fire.

## Originality

Every name, creature, sound and line of art is original to this game. No
assets, characters or music are taken from any commercial game.
