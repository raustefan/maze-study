// Trial order, landmark arrangements and test plan, drawn from the participant's random generator
// (same ID -> same session).
import {
  FIXED_CLEARANCE, FIXED_LANDMARKS, MIN_TARGETS_PER_POINT, MOVING_SPACING, MODES, MOVING_LANDMARKS, TARGETS_PER_POINT, TEST_POINTS, TEST_RANDOM_ORDER,
  TRIALS_PER_MODE,
} from './config.js';
import { checkLayout, Maze, START, WALL } from './maze.js';

/** data/maze.json -> the study maze, with the fixed landmarks only. */
export function loadMaze(data) {
  checkLayout(data.grid);
  const maze = new Maze(data.grid);
  const kinds = maze.landmarks().map(([kind]) => kind).sort();
  if (JSON.stringify(kinds) !== JSON.stringify([...FIXED_LANDMARKS].sort())) {
    throw new Error('data/maze.json is out of date: run node tools/build-maze.mjs');
  }
  return maze;
}

/** [mode, ...]: every view TRIALS_PER_MODE times, in random order. */
export function planTrials(rng, modes = MODES, perMode = TRIALS_PER_MODE) {
  return rng.shuffle(modes.flatMap((mode) => Array(perMode).fill(mode)));
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Same or next cell (sharing a side); cells are 2 characters apart.
const neighbours = ([r0, c0], [r1, c1]) => Math.abs(r0 - r1) + Math.abs(c0 - c1) <= 2;

/** Places the moving landmarks in the maze (which has the fixed ones only). */
export class Arranger {
  constructor(maze, points = TEST_POINTS) {
    this.maze = maze;
    this.points = maze.testPoints().filter(([n]) => points === null || points.includes(n)).map(([n]) => n);
    const reach = maze.testPoints().filter(([n]) => this.points.includes(n)).map(([n, p]) => [n, maze.reachable(p)]);
    // Not on or next to the start or a test point used, and away from the fixed landmarks.
    const used = this.points.map(String).join('');
    const taken = maze.find(START + used).map(([, r, c]) => [r, c]);
    const fixed = maze.landmarks().map(([, pos]) => pos);
    /** Cells (centres of the corridor squares) where a moving landmark may stand, and the test points it is
     * hidden from there (not visible from anywhere you can turn around in). */
    this.spots = [];
    const { grid } = maze;
    for (let r = 1; r < grid.length; r += 2) {
      for (let c = 1; c < grid[0].length; c += 2) {
        if (grid[r][c] === WALL || taken.some((t) => neighbours(t, [r, c]))) continue;
        const pos = maze.center(r, c);
        if (fixed.some((f) => dist(f, pos) < FIXED_CLEARANCE)) continue;
        const hidden = reach.filter(([, spots]) => !spots.some((s) => maze.seesLandmark(s, pos))).map(([n]) => n);
        this.spots.push({ cell: [r, c], pos, hidden });
      }
    }
  }

  /** A new Maze with every moving landmark at a random spot: at least MOVING_SPACING apart, and at least
   * MIN_TARGETS_PER_POINT hidden from every test point. */
  arrange(rng, kinds = MOVING_LANDMARKS) {
    for (let i = 0; i < 10000; i++) {
      const pick = rng.sample(this.spots, kinds.length);
      if (pick.some((a, k) => pick.slice(k + 1).some((b) => dist(a.pos, b.pos) < MOVING_SPACING))) continue;
      if (this.points.some((n) => pick.filter((s) => s.hidden.includes(n)).length < MIN_TARGETS_PER_POINT)) continue;
      return this.maze.withLandmarks(Object.fromEntries(kinds.map((kind, k) => [kind, pick[k].cell])));
    }
    throw new Error('No landmark arrangement found: lower MIN_TARGETS_PER_POINT or move fewer landmarks.');
  }
}

/** [{number, position, heading, targets: [[kind, position], ...], near}, ...] for one trial in the arranged maze.
 * Asked are moving landmarks that are not visible from the test point. */
export function planTest(maze, rng, moving = MOVING_LANDMARKS) {
  const positions = Object.fromEntries(maze.landmarks().map(([kind, pos]) => [kind, pos]));
  const plan = [];
  for (const [number, position] of maze.testPoints()) {
    if (TEST_POINTS !== null && !TEST_POINTS.includes(number)) continue;
    const near = maze.nearLandmarks(position);
    const asked = moving.filter((kind) => kind in positions && !near.includes(kind)).sort();
    const targets = rng.sample(asked, Math.min(TARGETS_PER_POINT, asked.length)).map((kind) => [kind, positions[kind]]);
    if (targets.length) plan.push({ number, position, heading: rng.uniform(0, 360), targets, near });
  }
  if (TEST_RANDOM_ORDER) rng.shuffle(plan);
  return plan;
}
