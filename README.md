# MERAPI WARDEN: 12 waves, 6 ash-spirit kinds, 4 weapon levels, a boss every 4th wave, graze-chain scoring

[![competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/doms99999/arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/doms99999/arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

**Pitch: hold Mount Merapi's caldera against the ash spirits — and get paid
for flying close.**

You are the Warden, last keeper of the caldera shrine. Every wave the
mountain sends its spirits up out of the ash: ember imps that swarm, ash
moths that weave, cinder splitters that burst into shards, smoke snipers
that telegraph their shots, magma dashers that lunge, and obsidian
bulwarks whose stone faces turn frontal fire aside. Every fourth wave the
Ashen Maw itself rises. Your score does not come from playing safe: graze
ember fire by a hair, dash clean through a spirit for a phase kill, and
finish kills point-blank to chain your multiplier to ×9 — then watch it
bleed away if you hesitate.

## How it plays

- **One rule, learned in ten seconds:** WASD moves, the mouse aims, hold to
  fire. Everything else — dash, blast charms, the chain — is mastery.
- **Scoring pays for risk:** kills feed a chain multiplier (×1–×9); grazes
  (+10, chain-safe), phase kills (×3) and point-blank finishes (×2) pay
  the brave. Taking a hit resets the chain and drops a weapon level.
- **Readable escalation:** each spirit debuts with a banner and a spawn
  ring; snipers draw their aim line, dashers paint their lunge path, and
  the Ashen Maw locks a burning charge lane across the caldera before it
  lunges, so every death has a visible cause. From wave 3 every wave
  carries a rotating modifier — ash storm winds, swelling lava pools, or
  ember rain with warning rings. Twelve waves are hand-tuned; past them
  the mountain keeps scaling, endless.
- **The caldera fights too:** basalt-rimmed lava pools burn spirits and
  warden alike, so baiting a bulwark into the glow is a real tactic; the
  Ashen Maw charges when wounded, telegraphed by its lane.
- **Arcade-complete:** boxed HUD panels — score huge top-centre, lives
  top-left, wave and spirits-remaining top-right — a segmented ×1–×9
  graze-chain bar with graze/kill counts at bottom-centre, a thick
  segmented boss health bar with phase readout, wave banners, pause, and
  a game over that names what destroyed you and breaks down wave, kills,
  best chain, accuracy, grazes and time. R restarts the same frame.
- **Feel:** same-frame controls with a tiny true hitbox (the white core
  inside a neon warden ring), hit-stop on big kills, screen shake, dash
  trails, outlined floating score text, a centred banner when the chain
  runs hot, and synthesized WebAudio sound — a pentatonic bass pulse
  under every wave, no audio files.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Aim · hold to fire (or hold J) |
| SPACE / SHIFT | Dash (invulnerable; dash through spirits for phase kills) |
| E / right-click | Blast charm (clears ember fire, wipes the wave) |
| P / ESC | Pause |
| R | Instant restart |
| M | Mute |

## Run it

Serve `game/` with any static server and open `index.html` in desktop
Chrome — it plays fully offline:

```sh
node serve.ts        # http://localhost:8080
```

Hand the entry in (copies `game/` + `screenshots/` to `out/` and writes
the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged deterministically with `?shot=cover|early|boss|over&seed=7`
(see `shots.json`); an autopilot plays the real rules to each scene.

## Layout

- `main.ts` — hands the entry in (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/config.js` — tuning, palette, wave recipes, modifiers
- `game/src/random.js` — seeded RNG (same seed, same waves)
- `game/src/world.js` — rules: spirits, boss, lava, graze-chain scoring
- `game/src/render.js` — caldera, sprites, HUD, title and game-over screens
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesized sound and music
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — boot, loop, screens, hit-stop and shake

A make.fun arcade. Original idea, art, sounds and names; no commercial
game copied.
