# Sunset Kart GP

An original, fully offline kart racer for the browser. Eight karts, three
laps, drift mini-turbos, item-box chaos and one risky dirt shortcut — all
drawn on a single canvas, no external assets, no network.

## Play

Open `game/index.html` in any modern browser (or serve the `game/` folder
with any static server). Click or press **Enter** to race.

| Control | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer |
| Shift / Space (hold, steering) | Drift — release after the ring fills for a mini-turbo |
| E / click | Use item |
| Hold mouse | Accelerate + steer toward pointer |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |

## The race

- **Grid & countdown** — 8 distinct karts launch from a staggered grid at
  the chequered start line; 3 laps to the podium.
- **AI rivals** — seven drivers follow a curvature-aware racing line, brake
  for hairpins, drift when aggressive, pick up and fire items, and
  rubber-band mildly (±7% max) so the pack stays honest and close.
- **Drift** — hold Shift through a bend; the ring around your kart fills,
  gold means charged, release for a mini-turbo.
- **Items** — drive through `?` boxes (they respawn): **Turbo** boost,
  **Shield** (blocks one hit), **Slick** (dropped oil that spins rivals),
  **Bubble** (homing shot at the kart ahead). Rolls are position-weighted:
  leaders draw defence, trailers draw comebacks.
- **The shortcut** — a signed dirt chord cuts the west hairpin. Shorter but
  narrower and slower than asphalt, with two item boxes as bait. Grass is
  slower still, so cutting corners the honest way costs you.
- **Race furniture** — live position, lap counter, race timer with
  best/last lap, standings tower, minimap with every kart, speedometer,
  item slot, countdown, pause, finish podium with times and confetti,
  particles (drift smoke, boost flame, grass/dirt spray), kart-to-kart
  collision, and a small WebAudio synth (engine hum + effects, starts only
  after your first click/keypress).

Lap counting is sector-validated: you must pass the quarter, half and
three-quarter marks in order, so the shortcut is legal but infield cuts
never count.

## Screenshots

Deterministic scenes rendered by the real game code — serve `game/` and
open `index.html?shot=start|play|items|finish&seed=7` at 960×600.
See `shots.json` for the captured set (cover = `play`).

## Code layout

`game/src/` is split by job, plain scripts on one `KR` namespace (works
from `file://`, no build step):

- `config.js` — tunables, palette, seeded RNG, formatting helpers
- `track.js` — Catmull-Rom loop sampling, racing line, surface tests,
  shortcut geometry, progress-safe nearest-sample search
- `karts.js` — arcade physics (velocity + grip), drift charge, lap/sector
  bookkeeping, AI steering + rubber-banding, collision, ranking
- `items.js` — item boxes, position-weighted rolls, slicks, homing bubbles
- `input.js` — keyboard + mouse
- `audio.js` — WebAudio synth (gesture-gated)
- `render.js` — camera, track/kerbs/scenery, karts, HUD, minimap, overlays
- `main.js` — state machine, fixed-step (120 Hz) simulation, particles,
  `?shot=` staging

`main.ts` (Node ≥ 22) copies `game/` + `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` via the
vendored `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
