// Trial order and test plan, exactly as maze/game/study.py draws them (same participant ID -> same session).
import { MODES, NO_ROUTE_TWICE_IN_A_ROW, TEST_POINTS, TEST_RANDOM_ORDER } from './config.js';
import { checkLayout, checkRoutes, Maze } from './maze.js';

/** routes.json -> {route number: {maze, points: {number: {near, targets}}}} */
export function loadRoutes(data) {
  const numbers = Object.keys(data.routes).map(Number).sort((a, b) => a - b);
  const grids = numbers.map((n) => data.routes[n].grid);
  grids.forEach(checkLayout);
  checkRoutes(grids);
  const routes = new Map();
  for (const n of numbers) {
    const maze = new Maze(data.routes[n].grid);
    const points = new Map(data.routes[n].points.map((p) => [p.number, p]));
    const missing = maze.testPoints().filter(([number]) => !points.has(number));
    if (missing.length) throw new Error(`routes.json is out of date (route ${n}): run python web/tools/export_routes.py`);
    routes.set(n, { maze, points });
  }
  return routes;
}

/** [[mode, route], ...]: every route in every view once, random order, no route twice in a row. */
export function planTrials(rng, routes, modes = MODES, noRepeat = NO_ROUTE_TWICE_IN_A_ROW) {
  const trials = modes.flatMap((mode) => routes.map((route) => [mode, route]));
  for (let i = 0; i < 1000; i++) {
    rng.shuffle(trials);
    if (!noRepeat || trials.every((t, k) => k === 0 || trials[k - 1][1] !== t[1])) return trials.map((t) => [...t]);
  }
  throw new Error('No order without the same route twice in a row.');
}

/** [{number, position, heading, targets: [[kind, position], ...], near}, ...] for one trial. */
export function planTest(route, rng) {
  const { maze, points } = route;
  const positions = Object.fromEntries(maze.landmarks().map(([kind, pos]) => [kind, pos]));
  const plan = [];
  for (const [number, position] of maze.testPoints()) {
    if (TEST_POINTS !== null && !TEST_POINTS.includes(number)) continue;
    const info = points.get(number);
    const targets = info.targets.map((kind) => [kind, positions[kind]]);
    if (TEST_RANDOM_ORDER) rng.shuffle(targets);
    if (targets.length) {
      plan.push({ number, position, heading: rng.uniform(0, 360), targets, near: [...info.near].sort() });
    }
  }
  if (TEST_RANDOM_ORDER) rng.shuffle(plan);
  return plan;
}
