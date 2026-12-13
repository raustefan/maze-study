# maze-study

A browser-based navigation study (three.js on Vercel). Participants explore a small closed maze with 7 landmarks,
then point towards landmarks they can't see. 3 routes × 2 views (first person, bird's-eye) = 6 trials in random
order.

- **Study:** https://maze-study-rho.vercel.app. Send each participant `…/?code=<STUDY_CODE>&participant=P07`.
- **Data:** saved after every trial to the private repo
  [sofiyapamaranova/navigation-data](https://github.com/sofiyapamaranova/navigation-data) (`results/`).
- **Deploys:** every push to `main` (Vercel project `maze-study`, root directory: the repository root).

```
browser (static site) ──POST CSV──▶ /api/upload (Vercel function, holds the token) ──GitHub API──▶ navigation-data/results
```

## Study design

- **Routes:** three floor plans ([`layouts/`](layouts)) with the same border, start, landmarks and test
  points; a few inner walls differ. The outer walls are painted per side (north blue, east yellow, south red,
  west green). There is no sun and there are no shadows.
- **Views:** *first person* (mouse look) and *bird's-eye* (top-down, north up, only a 7 m circle visible).
- **Practice:** before the first trial, a small maze with two landmarks of its own (well, flag) and one test
  place, in the first-person view. The participant gets feedback on each answer; nothing is saved.
- **Order:** shuffled per participant (seed = participant ID, so the same ID gives the same order), never the same
  route twice in a row.
- **Learning:** a ring fills as the participant explores. Once it is full, they have 5 more minutes (or press
  Enter to start the test).
- **Test:** at test points 1, 3 and 5 they can only turn, not walk. They turn towards 3 landmarks they can't see
  from there (shown as pictures) and click.
- **No pausing inside a trial:** `Esc` or switching windows only releases the mouse (logged as `mouse_released` /
  `tab_hidden`); the trial goes on. The pause menu (with *Quit*) is available only on the screens between trials.

All values, including the practice maze, are in [`src/config.js`](src/config.js).

## Data

| File in `results/` | One row per | Main columns |
|---|---|---|
| `<id>_<session>_pointing.csv` | answer | trial, mode, route, point, landmark, `pointed`, `correct`, `error` (−180…180, + = clockwise), `abs_error`, `rt` |
| `<id>_<session>_path.csv` | 0.1 s | trial, mode, route, time, phase, x, y, heading, explored, event |
| `<id>_<session>_meta.csv` | trial | frame rate, window/screen size, browser and OS family |

Directions are compass degrees (0 = north). Positions are metres, maze centre = (0, 0), y = north. If an upload
fails, the end screen offers the files as downloads.

To plot a session (needs `pip install matplotlib`):

```sh
git clone https://github.com/sofiyapamaranova/navigation-data.git
python tools/plot_results.py navigation-data/results     # newest complete session, or pass a _pointing.csv
```

## Controls

`W A S D` walk (`Shift` sprint) · mouse looks around / turns the pointer · click confirms · `R` back to start ·
`Enter` starts the test early · `Esc` pauses (between trials only). With `#debug` in the URL, `F9` skips the learning phase or a
question.


## Development

```sh
python -m http.server 8000     # http://localhost:8000/?participant=pilot&code=x#debug  (plays without uploads)
npm test                       # Node 20+
```

After editing a floor plan in `layouts/` or a value in `config.js`, run `node tools/build-routes.mjs`, then
`npm test`. The script checks the plans and prints which landmarks are asked at each test point.

| Path | Content |
|---|---|
| `index.html`, `style.css` | start screen and overlay |
| `src/` | `world.js` scene · `player.js` movement · `study.js` flow · `plan.js` trial order · `maze.js` floor plans · `log.js` CSV + upload · `rng.js` seeded random generator |
| `api/upload.js` | Vercel function, no dependencies |
| `layouts/`, `data/routes.json` | floor plans and the generated questions |
| `tools/` | `build-routes.mjs`, `plot_results.py` |

## Credits

Textures: [Poly Haven](https://polyhaven.com), CC0. three.js: MIT.
