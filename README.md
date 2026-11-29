[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/fuhehehe/physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/fuhehehe/physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Crashyard — Physics Sandbox

Entry for the [make.fun](https://make.fun) bounty
[best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

An original 2D physics sandbox game. Build towers out of crates and planks,
roll wheels and boulders, light TNT, flip gravity, and chase three
challenges: **Topple the Crown**, **Bridge Run** (roll a ball onto the green
pad across the gap), and **Sky Stack** (stack anything past the star line).

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files — open
`game/index.html` from any static server and it plays.

- **Tools (keys 1–9):** Hand, Ball, Crate, Plank, Wheel, Boulder, TNT, Pin, Eraser
- **Mouse:** click to spawn, drag a body to grab and throw it, drag while placing a plank to aim its angle, click TNT to light its fuse
- **Keys:** Space pause · C clear · E detonate all TNT · G flip gravity · S slow-mo · M mute
- **Sliders:** gravity strength, wind. **Presets:** Tower, Dominoes, Ball Pyramid, Bridge Kit.

## How it works

- `game/js/physics.js` — a from-scratch rigid-body engine: circles and convex
  polygons, SAT collision, impulse + friction solving, sleep for stable stacks.
- `game/js/world.js` — the yard: floor, gap, goal pad, spawn tools, presets, TNT fuses, challenges.
- `game/js/render.js` — all art drawn on canvas (sky, hills, wood, steel, crown, particles); no image assets.
- `game/js/particles.js` — dust, wood chips, sparks, smoke, fire, confetti.
- `game/js/audio.js` — sounds synthesised with WebAudio; no audio files.
- `game/js/input.js` — mouse + keyboard, grab-and-throw, plank aiming.
- `game/js/scenes.js` — deterministic setups behind `?shot=cover|collapse|bridge|stack` for screenshots.
- `game/js/main.js` — game loop, HUD, toolbar and slider wiring.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the kit's vendored
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots live in `screenshots/` (the first by name is the cover); the shot
list is in `shots.json` and `tools/shot.mjs` drives headless Chrome over CDP
to take them.

## License

MIT — see `LICENSE`.
