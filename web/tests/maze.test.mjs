// The JavaScript maze and study plan match the Python version (reference values: python web/tools/export_routes.py).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as config from '../src/config.js';
import { bearing, checkLayout, compass, Maze, segmentHitsRect } from '../src/maze.js';
import { loadRoutes, planTest, planTrials } from '../src/plan.js';
import { PyRandom } from '../src/rng.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url)));
const routesJson = JSON.parse(readFileSync(new URL('../data/routes.json', import.meta.url)));
const routes = loadRoutes(routesJson);
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} != ${b}`);
const closeDeep = (a, b, msg = '') => {
  if (Array.isArray(b)) {
    assert.equal(a.length, b.length, `${msg} length`);
    b.forEach((v, i) => closeDeep(a[i], v, `${msg}[${i}]`));
  } else if (typeof b === 'number') close(a, b, msg);
  else assert.deepEqual(a, b, msg);
};

test('config.js has the values of game/config.py', () => {
  for (const [key, value] of Object.entries(fixtures.config)) {
    assert.deepEqual(config[key], value, key);
  }
});

for (const [n, want] of Object.entries(fixtures.mazes)) {
  test(`route ${n}: walls, cells, landmarks, line of sight as in Python`, () => {
    const { maze } = routes.get(Number(n));
    close(maze.width, want.width, 'width');
    close(maze.depth, want.depth, 'depth');
    closeDeep(maze.start(), want.start, 'start');
    closeDeep(maze.walls(), want.walls, 'walls');
    for (const side of ['north', 'east', 'south', 'west']) closeDeep(maze.border()[side], want.border[side], side);
    const cells = maze.cells();
    closeDeep(cells, want.cells, 'cells');
    closeDeep(maze.landmarks(), want.landmarks, 'landmarks');
    closeDeep(maze.testPoints(), want.test_points, 'test points');
    for (const s of want.seen) assert.deepEqual(maze.seenCells(s.from, cells), s.cells, `seen from ${s.from}`);
    for (const v of want.visible) assert.equal(maze.visible(v.p, v.q), v.visible);
  });
}

for (const [pid, want] of Object.entries(fixtures.sessions)) {
  test(`participant ${pid}: same trial order and test plan as study.py`, async () => {
    const rng = await PyRandom.fromString(pid);
    const trials = planTrials(rng, [...routes.keys()]);
    assert.deepEqual(trials, want.trials);
    trials.forEach(([, route], i) => {
      const plan = planTest(routes.get(route), rng);
      assert.equal(plan.length, want.tests[i].length);
      plan.forEach((p, k) => {
        const w = want.tests[i][k];
        assert.equal(p.number, w.number);
        closeDeep(p.position, w.position, 'position');
        close(p.heading, w.heading, 'heading');
        assert.deepEqual(p.targets.map(([kind]) => kind), w.targets);
        assert.deepEqual(p.near, w.near);
      });
    });
  });
}

test('the asked landmarks are never visible from the test point (bird circle or line of sight)', () => {
  for (const [, { maze, points }] of routes) {
    const positions = Object.fromEntries(maze.landmarks().map(([k, p]) => [k, p]));
    for (const [number, point] of maze.testPoints()) {
      for (const kind of points.get(number).targets) {
        assert.ok(!maze.seesLandmark(point, positions[kind]), `${kind} visible from point ${number}`);
      }
    }
  }
});

test('helpers as in test_maze.py', () => {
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
