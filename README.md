# Lumen Labyrinth — Torchlight Maze Escape

[![Make the best maze game](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Entry rank](https://make.fun/badge/best-maze-game-20261212-1200/ferdizi/best-maze-game-20261212-1200-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Entry reward](https://make.fun/badge/best-maze-game-20261212-1200/ferdizi/best-maze-game-20261212-1200-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A torch-lit maze escape game for the browser. Eight seeded labyrinths grow
from a gentle first ember to the Heart of the Labyrinth: bronze doors need
gold keys hidden off the main path, treasure chests hide gold in the dead
ends, warden sentries patrol the later halls, spike floors bite, and every
run is timed, step-counted and gold-counted against a par time for up to
three stars. Your corner map fills in as you explore, a ghost trail marks
where you have just walked, and the glowing exit portal burns a beacon of
light through the dark, always worth hunting for.

## Play

Open `game/index.html` in a desktop browser. No build step, no network.

- **WASD / arrow keys** move, with smooth acceleration and wall sliding
- **Click** a corridor to set a waypoint and walk there
- **1** compass charm (pulse toward the exit), **2** wall-breaker,
  **3** torch oil (wider light), **4** hourglass (freeze the wardens)
- **R** restart, **P** pause, **M** mute

Caught by a warden costs 10 seconds and sends you back to the last
checkpoint; a spike floor adds 3. Dead ends hide extra tool charges and
treasure chests full of gold, so a wrong turn is a decision, not just a
delay: detour for loot, or race the par time clean.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.

## Source layout

- `game/js/levels.js` — the eight level definitions and star pars
- `game/js/maze-generator.js` — seeded maze carving, doors, keys, patrols
- `game/js/player-controller.js` — movement, collision, waypoint walking
- `game/js/sentries.js` — warden patrols and catching
- `game/js/renderer.js` — torchlight, fog, portal, characters
- `game/js/minimap.js` — the map that fills as you explore
- `game/js/audio-synth.js` — every sound synthesized with WebAudio
- `game/js/hud.js` — stats, tools, level select, finish panel
- `game/js/main.js` — game state, input, interactions, screenshot scenes

Entered in [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200)
on make.fun. New here? [Join make.fun](https://make.fun/?ref=qgr0hfw9) and
enter a bounty of your own.
