// The maze and the study plan. fixtures.json holds reference values from the former Python version of the study
// for the floor plan: as long as its walls, start, test points and the config are unchanged, the geometry must be
// exactly the same (landmarks are placed differently now and not compared).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as config from '../src/config.js';
import { buildMaze } from '../tools/build-maze.mjs';
import { bearing, checkLayout, compass, LANDMARKS, Maze, parseLayout, segmentHitsRect } from '../src/maze.js';
import { Arranger, loadMaze, planTest, planTrials } from '../src/plan.js';
import { PyRandom } from '../src/rng.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url)));
const mazeJson = JSON.parse(readFileSync(new URL('../data/maze.json', import.meta.url)));
const layout = parseLayout(readFileSync(new URL('../layouts/maze.txt', import.meta.url), 'utf8'));
const maze = loadMaze(mazeJson);
const arranger = new Arranger(maze);
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} != ${b}`);
const closeDeep = (a, b, msg = '') => {
  if (Array.isArray(b)) {
    assert.equal(a.length, b.length, `${msg} length`);
    b.forEach((v, i) => closeDeep(a[i], v, `${msg}[${i}]`));
  } else if (typeof b === 'number') close(a, b, msg);
  else assert.deepEqual(a, b, msg);
};

const noLandmarks = (grid) => grid.map((row) => row.replace(new RegExp(`[${Object.keys(LANDMARKS).join('')}]`, 'g'), '.'));
const unchanged = JSON.stringify(noLandmarks(layout)) === JSON.stringify(noLandmarks(fixtures.grids['1']))
  && Object.entries(fixtures.config).every(([key, value]) => JSON.stringify(config[key]) === JSON.stringify(value));
const reference = { skip: unchanged ? false : 'floor plan or config changed since the Python reference' };

test('data/maze.json is up to date (else: node tools/build-maze.mjs)', () => {
  assert.deepEqual(buildMaze(), mazeJson);
});

test('walls, cells, line of sight as in Python', reference, () => {
  const want = fixtures.mazes['1'];
  const full = new Maze(layout);
  close(full.width, want.width, 'width');
  close(full.depth, want.depth, 'depth');
  closeDeep(full.start(), want.start, 'start');
  closeDeep(full.walls(), want.walls, 'walls');
  for (const side of ['north', 'east', 'south', 'west']) closeDeep(full.border()[side], want.border[side], side);
  const cells = full.cells();
  closeDeep(cells, want.cells, 'cells');
  closeDeep(full.testPoints(), want.test_points, 'test points');
  for (const s of want.seen) assert.deepEqual(full.seenCells(s.from, cells), s.cells, `seen from ${s.from}`);
  for (const v of want.visible) assert.equal(full.visible(v.p, v.q), v.visible);
});

test('trials: every view TRIALS_PER_MODE times', async () => {
  const trials = planTrials(await PyRandom.fromString('MU29NA'));
  assert.equal(trials.length, config.MODES.length * config.TRIALS_PER_MODE);
  for (const mode of config.MODES) assert.equal(trials.filter((m) => m === mode).length, config.TRIALS_PER_MODE);
});

test('arrangements: fixed landmarks stay, moving ones on free spots, apart, hidden enough', () => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const fixed = Object.fromEntries(maze.landmarks().map(([kind, pos]) => [kind, pos]));
  const spots = arranger.spots.map((s) => JSON.stringify(s.cell));
  const layouts = new Set();
  const rng = new PyRandom(7);
  for (let i = 0; i < 40; i++) {
    const m = arranger.arrange(rng);
    checkLayout(m.grid);
    const where = Object.fromEntries(m.landmarks().map(([kind, pos]) => [kind, pos]));
    assert.deepEqual(Object.keys(where).sort(), [...config.FIXED_LANDMARKS, ...config.MOVING_LANDMARKS].sort());
    for (const kind of config.FIXED_LANDMARKS) assert.deepEqual(where[kind], fixed[kind], kind);
    const cells = m.find(Object.keys(LANDMARKS).join('')).filter(([ch]) => config.MOVING_LANDMARKS.includes(LANDMARKS[ch]));
    for (const [, r, c] of cells) assert.ok(spots.includes(JSON.stringify([r, c])), `spot ${r},${c}`);
    const moving = cells.map(([, r, c]) => m.center(r, c));
    moving.forEach((p, k) => {
      for (const q of moving.slice(k + 1)) assert.ok(dist(p, q) >= config.MOVING_SPACING, 'moving landmarks too close');
      for (const kind of config.FIXED_LANDMARKS) assert.ok(dist(p, fixed[kind]) >= config.FIXED_CLEARANCE, `too close to ${kind}`);
    });
    const plan = planTest(m, rng);
    assert.equal(plan.length, config.TEST_POINTS.length);
    for (const p of plan) {
      assert.ok(p.targets.length >= config.MIN_TARGETS_PER_POINT, `point ${p.number}: ${p.targets.length} asked`);
      for (const [kind, pos] of p.targets) {
        assert.ok(config.MOVING_LANDMARKS.includes(kind), `${kind} is fixed`);
        assert.ok(!p.near.includes(kind) && !m.seesLandmark(p.position, pos), `${kind} visible from ${p.number}`);
      }
    }
    layouts.add(m.grid.join(''));
  }
  assert.ok(layouts.size > 30, `only ${layouts.size} different arrangements`);
});

test('same participant, same session', async () => {
  const session = async () => {
    const rng = await PyRandom.fromString('MU29NA');
    const trials = planTrials(rng);
    return trials.map((mode) => {
      const m = arranger.arrange(rng);
      return [mode, m.grid, planTest(m, rng)];
    });
  };
  assert.deepEqual(await session(), await session());
});

test('directions, line of sight, size, broken floor plans', () => {
  const wall = [0.0, -1.0, 0.3, 1.0];
  assert.ok(segmentHitsRect([-1, 0], [1, 0], wall) && !segmentHitsRect([-1, 2], [1, 2], wall));
  assert.ok(bearing([0, 0], [0, 5]) === 0 && Math.abs(bearing([0, 0], [5, 0]) - 90) < 1e-9);
  assert.ok(compass(90) === 270 && compass(-90) === 90);
  close(new Maze(Array(13).fill('#'.repeat(13))).width, 6 * config.CELL_SIZE + 7 * config.WALL_THICKNESS, 'size');
  for (const bad of [['###', '#S.', '###'], ['#####', '#S#.#', '#####'], ['###', '#.#', '###'],
    ['#####', '#...#', '#.#.#', '#S..#', '#####'], ['#####', '#S.X#', '#####'], ['#####', '#SFF#', '#####'],
    ['#######', '#.....#', '#.#.#.#', '#.###.#', '#S....#', '#######']]) {
    assert.throws(() => checkLayout(bad), undefined, bad.join('/'));
  }
});
