[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/kahao84/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/kahao84/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Skyfall Isles

A floating-island voxel sandbox for make.fun's `make-minecraft-01` bounty.
Mine the isles, build on their undersides — and mind the gravity: every
40 seconds it flips, and you fall UP onto the islands hanging below.

Collect all 6 sky-gems (3 in the upper isles, 3 on the undersides), then
reach the Sky Anchor on the central island to win. Fall into the void or
touch a storm wisp and you lose a life — 3 lives, then game over.

- **World** — seeded floating islands (`?seed=N`, same seed = same world):
  skygrass, cloudstone, cloudwood skytrees, leaves, crystal ore, sky-gem
  ore, falling sand, flowing water, glowing lanterns, bouncy cloud blocks.
- **The twist** — gravity reverses every 40 seconds with a 5-second warning
  (screen edge pulses, countdown, whoosh). Jumping, sand and water all
  follow the current gravity; the sky itself mirrors.
- **Controls** — A/D or arrows to move, W / Up / Space to jump (jump
  follows gravity), hold left mouse to mine, right mouse to place (Q
  toggles mine/place for trackpads), hotbar 1–9, touch controls on phones.
  Esc/P pauses, M mutes, R restarts.
- **HUD** — gems 0/6, hearts, blocks mined/placed, flip countdown bar,
  altitude, gravity arrow, current seed. Day cycle shifts the sky hue.
- **Sound** — all synthesized with WebAudio: mine thock, place click,
  flip whoosh, gem chime, fall whistle, wisp zap, win fanfare. No audio
  files, no network requests, no libraries — plain canvas + ES modules.

## Run it

```sh
node serve.ts        # game/ on http://localhost:8080
```

Screenshot staging: `?shot=start|play|end|under&seed=7` puts the game in a
fixed, readable state for its screenshot (`window.__shotReady` signals the
scene is fully rendered). `shots.json` maps each screenshot to its scene.

## Hand-in layout

- `game/` — static game files (index.html + ES modules)
- `screenshots/` — 4 real renders of the game (title, play, end, phone)
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`,
  writes `dossier.json`)
- `serve.ts` — serves `game/` on http://localhost:8080 to play it
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
