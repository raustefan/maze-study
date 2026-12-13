# maze-study

A navigation study in a small closed maze with 7 landmarks. Every participant plays 3 routes × 2 views
(first person, bird's-eye) = 6 trials in random order. Each trial is free exploration, then a pointing test.

| Folder | What it is |
|---|---|
| [`maze/`](maze) | Desktop version (Python, [Panda3D](https://www.panda3d.org)) for lab sessions |
| [`web/`](web) | Browser version (three.js on Vercel) for online sessions: same trial order, questions and data files |
| [`test/`](test) | First test run (open meadow), kept for reference |

## Online sessions

- **Study:** https://maze-study-rho.vercel.app. Send each participant `https://maze-study-rho.vercel.app/?code=<STUDY_CODE>&participant=P07`.
- **Data:** saved after every trial to the private repo [sofiyapamaranova/navigation-data](https://github.com/sofiyapamaranova/navigation-data) (`results/`).
- **Deploys:** every push to `main` redeploys (Vercel project `maze-study`, root directory `web`).

Setup, environment variables and how it works: [`web/README.md`](web/README.md).

## Lab sessions (desktop)

Needs Python 3.9–3.13.

```sh
git clone https://github.com/raustefan/maze-study.git
cd maze-study
python -m venv .venv
.venv/bin/pip install -r requirements.txt          # Windows: .venv\Scripts\pip ...
.venv/bin/python maze/main.py --participant P07    # Windows: .venv\Scripts\python maze\main.py ...
```

Data goes to `maze/results/` (not in git), written line by line.

## Study design

- **Routes:** three floor plans ([`maze/layouts/`](maze/layouts)) with the same border, start, landmarks and test
  points; a few inner walls differ.
- **Views:** *first person* (eye level, mouse look) and *bird's-eye* (top-down, north up, only a 7 m circle
  around the player is visible).
- **Order:** shuffled per participant (seed = participant ID, so the same ID gives the same order), never the same
  route twice in a row. The browser version gives the same order as the desktop version.
- **Learning:** a ring in the top right fills as the participant explores. Once it is full, they have 5 more
  minutes (or press Enter to start the test).
- **Test:** at test points 1, 3 and 5, in random order, the participant may walk up to 4.5 m, then turns towards
  3 landmarks they can't see from there (shown as pictures) and clicks.
- **Cues:** outer walls are painted per side (north blue, east yellow, south red, west green). There is no sun and
  there are no shadows.

All values are in [`maze/game/config.py`](maze/game/config.py).

## Data

| File | One row per | Main columns |
|---|---|---|
| `<id>_<time>_pointing.csv` | answer | trial, mode, route, point, landmark, `pointed`, `correct`, `error` (−180…180, + = clockwise), `abs_error`, `rt` |
| `<id>_<time>_path.csv` | 0.1 s | trial, mode, route, time, phase, x, y, heading, explored, event |
| `<id>_<time>_meta.csv` | trial | browser only: frame rate, screen size, browser/OS family |

Directions are compass degrees (0 = north, 90 = east). Positions are metres, maze centre = (0, 0), y = north.
To plot one session: `python maze/plot_results.py [pointing csv]`.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` (+ `Shift`) | walk (sprint) |
| Mouse | look around / turn the pointer arrow (bird's-eye test) |
| Click | confirm a direction, continue on screens |
| `R` | back to start (learning phase) |
| `Enter` | start the test early, once everything is explored |
| `Esc` | pause |
| `F12` desktop / `F9` browser with `#debug` | experimenter: skip learning or a question |

## Changing the maze

Edit [`maze/layouts/route_*.txt`](maze/layouts) (`#` wall, `.` corridor, `S` start, letters = landmarks,
`1`–`9` test points; top = north). The game checks the plans at startup. Then:

```sh
python maze/export_map.py               # maps of the routes + which landmarks are asked where
python web/tools/export_routes.py       # update the browser version
```

## Tests

```sh
cd maze && python -m tests.test_maze && python -m tests.test_collision
cd web && npm test                      # Node 20+: compares the browser port with the Python code
```

## Credits

Textures: [Poly Haven](https://polyhaven.com), CC0 ([LICENSE](assets/textures/LICENSE.md)). three.js: MIT.
