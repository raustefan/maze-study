# Maze study in the browser

The browser version of [`maze/`](../maze), for online sessions. It runs on Vercel and saves the data to a
**private GitHub repo**. The Python version stays as it is for lab sessions.

```
Participant's browser                 Vercel                          GitHub
┌───────────────────────┐   POST    ┌──────────────────────┐  PUT   ┌─────────────────────────┐
│ static site (three.js)│ ───────▶  │ /api/upload          │ ─────▶ │ private repo            │
│ maze, trials, logging │   CSV     │ checks input, holds  │  API   │ navigation-data/results │
└───────────────────────┘           │ the GitHub token     │        └─────────────────────────┘
                                    └──────────────────────┘
```

The GitHub token exists only as a Vercel environment variable and never reaches the browser.

## Same study as the desktop version

- **Same sessions.** Python's random generator is ported draw for draw (`src/rng.js`), so a participant ID gives
  the same trial order, test points, questions and start headings as `python maze/main.py --participant …`.
- **Same questions.** The visible and asked landmarks per test point come from the Python code itself
  (`data/routes.json`, written by `tools/export_routes.py`).
- **Same data files.** The upload stores `results/<id>_<session>_pointing.csv` and `…_path.csv`, with the same
  columns and number format, so `maze/plot_results.py` reads them unchanged. Coordinates are the desktop ones
  (metres, maze centre = 0, y = north) and directions are compass degrees.
- There is also a `…_meta.csv` with one row per trial: frame rate (mean and slowest 5 %), window and screen
  size, pixel ratio, pointer type, and browser and OS family. It records nothing that identifies a person.

Differences from the desktop version:

| | Desktop | Browser |
|---|---|---|
| Experimenter skip key | F12 | **F9**, and only with `#debug` at the end of the URL (browsers open the developer tools with F12) |
| Esc | pause menu | pause menu (the browser releases the mouse; *Continue* captures it again) |
| Quit | Esc → Quit | Pause menu → *Quit the study* (logs `quit`, saves, shows the end screen) |
| Fog | Panda3D exponential haze | the same formula (`exp(-HAZE·d)`), patched into three.js |
| Lighting | simplepbr | three.js `MeshStandardMaterial`, same lights and intensities. It looks very close, but is not pixel-identical. |
| Textures | 1k/2k JPEG, 13 MB | 1024 px WebP, 2 MB |

## Files

```
web/
  index.html, style.css   start screen (participant ID + study code) and the HTML overlay
  src/
    config.js       ← maze/game/config.py (tests check the shared values)
    rng.js          Python's random module (Mersenne Twister)
    maze.js         ← maze.py: floor plan, walls, cells, line of sight
    plan.js         ← study.py: trial order and test plan
    world.js        ← world.py + graphics.py: three.js scene, textures, sky, light, fog
    player.js       ← player.py: pointer lock, movement, collision
    pictures.js     ← pictures.py: landmark pictures rendered at startup
    ui.js           ← ui.py: help text, crosshair, view circle, progress ring, screens
    study.js        ← study.py: learning and test phases, logging, uploads after every trial
    log.js          CSVs in memory, upload with retries, download fallback, frame stats
    main.js         start screen, renderer, input, pause, game loop
  api/upload.js     the Vercel function (no dependencies)
  data/routes.json  floor plans + questions per test point (generated, see below)
  textures/         WebP copies of assets/textures (generated)
  vendor/           three.js 0.170.0 (MIT), so no build step and no CDN are needed
  tests/            node tests against reference values from the Python code
  tools/            export_routes.py, make_textures.py
```

There is no build step: Vercel serves the folder as it is and runs `api/upload.js` as a function.

## Current deployment

| | |
|---|---|
| Site | https://maze-study-rho.vercel.app (Vercel project `maze-study`) |
| Data repo | https://github.com/sofiyapamaranova/navigation-data (private) |
| Participant link | `https://maze-study-rho.vercel.app/?code=<STUDY_CODE>&participant=P07` |

Redeploy after a change: `npx vercel@latest deploy --prod` inside `web/` (after `vercel login`).

## Setup (once)

1. **Data repo.** Create a private repo, e.g. `<you>/navigation-data`, containing a `README.md` (and later the
   `results/` folder).
2. **Fine-grained token.** GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens:
   - Repository access: **Only select repositories** → `navigation-data`
   - Permissions → Repository permissions → **Contents: Read and write** (Metadata: read-only is added
     automatically), nothing else
   - Expiration: the end of data collection plus a margin. Put the date in your calendar.
3. **Vercel.** Create a project from this repo and set **Root Directory** to `web`, framework preset *Other*,
   with no build command. Or use the CLI from inside `web/`: `vercel link`, then `vercel deploy --prod`.
   Add these environment variables (Production):

   | Name | Value |
   |---|---|
   | `GITHUB_TOKEN` | the token from step 2 |
   | `GITHUB_REPO` | `<you>/navigation-data` |
   | `STUDY_CODE` | a short shared code, e.g. `maze2027` |

   Redeploy after changing a variable.

**Link for participants:** `https://<project>.vercel.app/?code=maze2027&participant=P07` fills in both fields.
Without the parameters, participants type them in.

## Running a session

The participant opens the link, checks the ID, and clicks *Start*. The browser checks the study code with the
server before anything starts. If the server can't be reached, the study does not start.

- After **every trial** the browser uploads the CSVs so far (3 retries with growing delays). If the participant
  stops after trial 4, the data of trials 1–4 is saved.
- The **end screen** shows *Data saved ✓* once the final upload has worked. If it fails, it offers *Try again*
  plus one download button per file, and asks the participant to send the files to you (`CONTACT` in
  `src/config.js`).
- Closing the tab during the study asks "Leave site?".

## Getting the data

```sh
git clone https://github.com/<you>/navigation-data.git
# copy or link navigation-data/results/* into navigation/maze/results/
python maze/plot_results.py
```

Expect up to 21 commits per participant (3 files × 7 uploads). That's harmless; squash them later if they bother you.

## Development

```sh
cd web
npm test                         # node 20+: maze, random generator, study plan, collision, CSV, upload function
python tools/export_routes.py    # after changing a floor plan or maze/game/config.py (then npm test)
python tools/make_textures.py    # after changing assets/textures (needs Pillow)
```

To play it locally without the upload function: `python -m http.server 8000` inside `web/`, then
`http://localhost:8000/?participant=pilot&code=x#debug`. With `#debug` the study starts even when the server
can't be reached (the end screen then offers the downloads), and F9 skips the learning phase or a question.
With the function: `npx vercel dev` in `web/`, with a test repo and a test token in `web/.env.local`
(`GITHUB_TOKEN=…`, `GITHUB_REPO=…`, `STUDY_CODE=…`; the file is ignored by git).

Keep `src/config.js` in step with `maze/game/config.py`. `npm test` fails when the shared values differ, after
`tools/export_routes.py` has refreshed the reference values.

## Risks

| Issue | Mitigation |
|---|---|
| The study code is visible in the page and the link | It only filters casual traffic. The function accepts only well-formed CSVs (right header, IDs `P00`–`P999` or `pilot…`, every row of that participant, max 2 MB) in the `results/` folder of the data repo. Rotate the code in Vercel at any time. |
| Ethics / GDPR: data on US servers (GitHub, Vercel) | Check with your ethics board. Only pseudonymous IDs are stored. No IP addresses, no user agent strings, only the coarse browser/OS family. |
| Token expires mid-study | Calendar reminder. Uploads then fail visibly and the download button is the fallback. |
| GitHub limits (about 80 file writes per minute, 500 per hour) | About 21 writes per participant, so about 20 participants per hour finishing at the same time. Fine for normal recruitment. |
| Two tabs with the same ID | The session timestamp is in the file name, so nothing is overwritten. |
| Different hardware | `…_meta.csv` records the frame rate and screen size per trial. |
