# Lantern Drift — The Veyra Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/nguyenhuong74/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/nguyenhuong74/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Pilot the survey ship *Lantern* across the uncharted Veyra sector. Scan strange
worlds, land your rover to gather samples, skirt ion storms and asteroid belts,
trade at Anchorlight Station, and bring six discoveries home before fuel, hull
or sols run out. Far worlds pay best — if your route home still closes.

Controls: WASD/arrows thrust and drift, Shift boost, Space brake, click the map
to plot a course with autopilot, E scan, F land/dock/launch, wheel zoom,
P pause, H help, R restart.

## Run it

Serve the static game folder with any static file server and open it in a
desktop browser, for example:

```sh
python3 -m http.server 8080 --directory game
```

Then open the local address the server prints. The game plays fully offline:
every script and style is a file under `game/`, and all art and sound are
drawn and synthesized in code.

To produce the make.fun hand-in (game, screenshots and dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
