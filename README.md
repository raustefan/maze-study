# maze-study

A browser-based navigation study (three.js on Vercel). Participants explore a small closed maze with 7 landmarks,
then point towards landmarks they can't see. One maze, 2 views (first person, bird's-eye) × 3 = 6 trials in
random order. 3 landmarks always stay in place on the main ways; the other 4 stand somewhere new in every trial, and only those are
asked.

- **Study:** https://maze-study-rho.vercel.app. Send each participant `…/?code=<STUDY_CODE>` (without it, they
  type the study code on the participant-code page).
- **Data:** saved after every trial to the private repo
  [sofiyapamaranova/navigation-data](https://github.com/sofiyapamaranova/navigation-data) (`results/`).
- **Deploys:** every push to `main` (Vercel project `maze-study`, root directory: the repository root).

```
browser (static site) ──POST CSV──▶ /api/upload (Vercel function, holds the token) ──GitHub API──▶ navigation-data/results
```

## Session flow

English or German, chosen on the first page; everything after it is in that language (texts in
[`src/i18n.js`](src/i18n.js) and [`src/questionnaire.js`](src/questionnaire.js)).

1. **Requirements:** 18 or older, laptop/desktop, mouse. Under 18 or no computer ends here with an apology; without
   a mouse they are asked to connect one (or the study ends).
2. **Preparation:** quiet room, about 1 hour, no interruptions.
3. **Participant code**, made by the participant: first two letters of the father's last name, day of birth, last
   two letters of the mother's first name (Georg Müller, 29.07.2002, Anna → `MU29NA`). Umlauts lose their dots.
4. **Consent:** the informed consent form, two boxes to tick, the full name as signature. Declining ends the
   session (nothing saved). The signed form is uploaded as a PDF and offered as a download.
5. **Demographics** (age, gender, profession) and the **SBSOD** (15 items). Questions may be skipped (one warning).
6. **Practice**, then the instructions for the trials, then the **6 trials**, each followed by the **debrief**
   questions.
7. Thank-you screen: they can close the website.

**Withdrawal:** after signing, a *Withdraw from the study* button sits under the questionnaires and the debrief
questions, and *Quit the study* in the pause menu (between trials) asks whether to keep the data or withdraw.
Withdrawing deletes every file of that session in the data repo, the consent PDF included
(`kind: "withdraw"` in `api/upload.js`); if that fails, the participant is asked to e-mail their code.

**Test mode** (button in the top right corner before the start): straight into the maze in the chosen language,
nothing is uploaded.

## Study design

- **Maze:** one floor plan ([`layouts/maze.txt`](layouts/maze.txt)), the same in every trial. The outer walls are
  painted per side (north blue, east yellow, south red, west green). There is no sun and there are no shadows.
- **Landmarks:** *fixed* ones stand on the main ways, where you pass anyway: fountain (east room), obelisk (start
  room, straight ahead), statue (south hall, where the middle corridor comes in). The *moving* ones (tree, bench,
  flower tub, street lamp) are placed at random cells in every trial, filling the rest of the maze: not on or next
  to the start or a test point, at least 7 m from every fixed landmark and 9 m from each other, and so that at
  least 2 of them are hidden from every test point (13 possible cells). Which are fixed and moving: `FIXED_LANDMARKS` / `MOVING_LANDMARKS` in
  `config.js`.
- **Views:** *first person* (mouse look) and *bird's-eye* (top-down, north up, only a 7 m circle visible).
- **Practice:** before the first trial, a small maze with two landmarks of its own (well, flag) and one test
  place, in the first-person view. The participant gets feedback on each answer; nothing is saved.
- **Order:** shuffled per participant (seed = participant ID, so the same ID gives the same order and the same
  landmark arrangements).
- **Learning:** a ring fills as the participant explores (full at 90 % of the maze seen, so a few dead-end corners can be skipped). Once it is full, they have 5 more minutes (or press
  Enter to start the test).
- **Test:** at test points 1, 3 and 5 they can only turn, not walk. They turn towards up to 3 moving landmarks
  they can't see from there (shown as pictures) and click: 6–9 answers per trial. After every click they rate how
  sure they are with the number keys 1–7 (also in the practice).
- **No pausing inside a trial:** `Esc` or switching windows only releases the mouse (logged as `mouse_released` /
  `tab_hidden`); the trial goes on. The pause menu (with *Quit*) is available only on the screens between trials.

All values, including the practice maze, are in [`src/config.js`](src/config.js).

## Data

| File in `results/` | One row per | Main columns |
|---|---|---|
| `<id>_<session>_pointing.csv` | answer | trial, mode, point, landmark, `target_x`/`target_y` (where it stood), `pointed`, `correct`, `error` (−180…180, + = clockwise), `abs_error` (pointing error), `rt` (s from the picture to the click), `time_since_drop` (s from arriving at the test place to the click), `certainty` (1 = not sure at all … 7 = completely sure), `certainty_rt` |
| `<id>_<session>_path.csv` | 0.1 s | trial, mode, time, phase, x, y, heading, explored, event |
| `<id>_<session>_meta.csv` | trial | frame rate, window/screen size, browser and OS family, `landmarks` (where every landmark stood: `kind:x:y\|…`) |
| `<id>_<session>_questionnaire.csv` | session | language, age, gender, profession, `sbsod_1`…`sbsod_15` as answered (1 = strongly agree … 7 = strongly disagree), `sbsod_answered`, `sbsod_score` |
| `<id>_<session>_debrief.csv` | trial | `layout_difficulty`, `pointing_difficulty` (1 = very easy … 5 = very hard), `confidence` (1 = least … 7 = most), `strategies`, `comments` |
| `consent/<id>_<session>_consent.pdf` (repo root) | session | the signed consent form (contains the name) |

`sbsod_score` follows the scoring instructions: items 1, 3, 4, 5, 7, 9 and 14 are reversed (8 − answer), then the
mean over the answered items: 1 = poor, 7 = good sense of direction. Skipped answers are empty cells.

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
python -m http.server 8000     # http://localhost:8000/?code=x#debug  (any study code is accepted offline)
                               # …/?participant=pilot#debug&autostart skips the intro
npm test                       # Node 20+
```

After editing `layouts/maze.txt` or a value in `config.js`, run `node tools/build-maze.mjs`, then `npm test`.
The script checks the plan and prints the cells where moving landmarks can stand.

| Path | Content |
|---|---|
| `index.html`, `style.css` | start screen and overlay |
| `src/` | `intro.js` pages before the maze · `consent.js` consent PDF · `questionnaire.js` questions, code, SBSOD score · `i18n.js` texts · `world.js` scene · `player.js` movement · `study.js` flow · `plan.js` trial order, landmark arrangements, questions · `maze.js` floor plan · `log.js` CSV + upload · `rng.js` seeded random generator |
| `api/upload.js` | Vercel function, no dependencies |
| `layouts/maze.txt`, `data/maze.json` | floor plan and its generated geometry (fixed landmarks only) |
| `tools/` | `build-maze.mjs`, `plot_results.py` |

## Credits

Textures: [Poly Haven](https://polyhaven.com), CC0. three.js, jsPDF: MIT.
