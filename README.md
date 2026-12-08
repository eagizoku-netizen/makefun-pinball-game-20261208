[![make.fun bounty](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/eagizoku-netizen/makefun-pinball-game-20261208/rank.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/eagizoku-netizen/makefun-pinball-game-20261208/reward.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600)

# Comet Lane — Pinball

A complete pinball game for the [make.fun](https://make.fun/bounty/best-pinball-game-20261208-1600) "best pinball game" bounty. Static files only: open `game/index.html` in a desktop browser and play offline — no network requests, no build step.

## How to play

- **Launch:** hold `Space` (or `Down`) to charge the plunger, release to fire. You can also press and hold in the plunger lane with the mouse.
- **Flippers:** `Z` or `Left` for the left flipper, `/` (slash) or `Right` for the right flipper. Clicking the left or right half of the table flips too.
- **Goal:** keep the ball alive. Three balls per game; the first launch of each ball carries a 5-second ball saver that forgives one quick drain.
- `P` pauses, `R` restarts.

## Scoring

| Shot | Points |
| --- | --- |
| Bumper | 100 |
| Stand-up target | 150 |
| Rollover lane | 50 |
| Ramp (shoot the arch) | 250 |
| Slingshot | 10 |
| All four targets | +1000 bonus |
| All three lanes | multiplier +1 (up to x5) |

All points are multiplied by the current multiplier.

## Layout

- `game/` — the game itself. `index.html` plus ES modules under `src/`: `config.js` (tuning and colours), `table.js` (the table geometry), `physics.js` (ball, walls, flippers), `game.js` (rules and scoring), `input.js`, `audio.js` (synthesized WebAudio sounds), `render.js`, `shots.js` (screenshot scenes), `main.js` (boot and loop).
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
- `serve.ts` — `node serve.ts`, then play at http://localhost:8080.
- `shots.json` — the four screenshot scenes (`?shot=title|play|score|end`).
- `tools/shoot.mjs` — the screenshot driver (CDP against the headless Chromium shell).
- `screenshots/` — four unedited renders of the game.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## License

MIT — see [LICENSE](LICENSE).
