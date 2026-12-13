// Floor plan -> walls, cells, landmarks, test points and the questions per test point. No three.js in here
// (tested with node: tests/maze.test.mjs). Coordinates: metres, maze centre = (0, 0),
// x = east, y = north. Headings: 0 = north, 90 = west (Panda3D); compass: 0 = north, 90 = east.
import {
  BIRD_VIEW_RADIUS, CELL_SIZE, EXPLORE_DISTANCE, PLAYER_RADIUS, TEST_MOVE_RADIUS, WALL_THICKNESS,
} from './config.js';
import { pmod, PyRandom } from './rng.js';

export const WALL = '#';
export const FLOOR = '.';
export const START = 'S';
export const TEST_POINT_CHARS = '123456789';
export const LANDMARKS = { F: 'fountain', M: 'statue', T: 'tree', B: 'bench', O: 'obelisk', L: 'lamp', P: 'planter',
  W: 'well', G: 'flag' }; // W and G: practice maze only
export const NAMES = {
  fountain: 'fountain', statue: 'statue', tree: 'tree', bench: 'bench', obelisk: 'obelisk',
  lamp: 'street lamp', planter: 'flower tub', well: 'well', flag: 'flag',
};

export function parseLayout(text) {
  const grid = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l && !l.startsWith(';'));
  checkLayout(grid);
  return grid;
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function checkLayout(grid) {
  if (new Set(grid.map((r) => r.length)).size !== 1) throw new Error('All rows of the floor plan must have the same length.');
  const allowed = WALL + FLOOR + START + Object.keys(LANDMARKS).join('') + TEST_POINT_CHARS;
  if (grid.some((row) => [...row].some((ch) => !allowed.includes(ch)))) throw new Error(`Only these characters are allowed: ${allowed}`);
  const h = grid.length;
  const w = grid[0].length;
  const border = grid[0] + grid[h - 1] + grid.map((row) => row[0] + row[w - 1]).join('');
  if ([...border].some((ch) => ch !== WALL)) throw new Error('The border must be all wall (no entrance or exit).');
  const at = (r, c) => (r >= 0 && r < h && c >= 0 && c < w ? grid[r][c] : undefined);
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      if (grid[r][c] === WALL && NEIGHBOURS.every(([dr, dc]) => at(r + dr, c + dc) !== WALL)) {
        throw new Error(`Free-standing single wall block at row ${r}, column ${c}.`);
      }
    }
  }
  // Every wall joined to the border.
  const key = (r, c) => r * w + c;
  const todo = [];
  const attached = new Set();
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (grid[r][c] === WALL && (r === 0 || r === h - 1 || c === 0 || c === w - 1)) {
        todo.push([r, c]);
        attached.add(key(r, c));
      }
    }
  }
  while (todo.length) {
    const [r, c] = todo.pop();
    for (const [dr, dc] of NEIGHBOURS) {
      if (at(r + dr, c + dc) === WALL && !attached.has(key(r + dr, c + dc))) {
        attached.add(key(r + dr, c + dc));
        todo.push([r + dr, c + dc]);
      }
    }
  }
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (grid[r][c] === WALL && !attached.has(key(r, c))) throw new Error(`Free-standing wall at row ${r}, column ${c}.`);
    }
  }
  const starts = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => ch === START && starts.push([r, c])));
  if (starts.length !== 1) throw new Error(`There must be exactly one start ${START}.`);
  for (const marks of [Object.keys(LANDMARKS).join(''), TEST_POINT_CHARS]) {
    for (const ch of marks) {
      if (grid.join('').split(ch).length - 1 > 1) throw new Error(`${ch} may only appear once.`);
    }
  }
  const seen = new Set([key(...starts[0])]);
  const queue = [starts[0]];
  while (queue.length) {
    const [r, c] = queue.pop();
    for (const [dr, dc] of NEIGHBOURS) {
      if (at(r + dr, c + dc) !== WALL && !seen.has(key(r + dr, c + dc))) {
        seen.add(key(r + dr, c + dc));
        queue.push([r + dr, c + dc]);
      }
    }
  }
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (grid[r][c] !== WALL && !seen.has(key(r, c))) throw new Error(`Unreachable corridor at row ${r}, column ${c}.`);
    }
  }
}

export function checkRoutes(grids) {
  const first = grids[0];
  const marks = START + Object.keys(LANDMARKS).join('') + TEST_POINT_CHARS;
  grids.slice(1).forEach((grid, i) => {
    const n = i + 2;
    if (grid.length !== first.length || grid[0].length !== first[0].length) throw new Error(`Route ${n} has a different size than route 1.`);
    grid.forEach((row, r) => [...row].forEach((ch, c) => {
      if ((marks.includes(ch) || marks.includes(first[r][c])) && ch !== first[r][c]) {
        throw new Error(`Route ${n}: start, landmarks and test points must be where they are on route 1 (row ${r}, column ${c}).`);
      }
    }));
    const a = JSON.stringify(new Maze(first).landmarks().sort());
    const b = JSON.stringify(new Maze(grid).landmarks().sort());
    if (a !== b) throw new Error(`Route ${n}: a landmark faces another way than on route 1.`);
  });
}

/** Does the segment p-q cross the rectangle [x0, y0, x1, y1], grown by pad? */
export function segmentHitsRect(p, q, rect, pad = 0) {
  let t0 = 0;
  let t1 = 1;
  const axes = [[q[0] - p[0], rect[0] - pad, rect[2] + pad, p[0]], [q[1] - p[1], rect[1] - pad, rect[3] + pad, p[1]]];
  for (const [d, lo, hi, s] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (s < lo || s > hi) return false;
    } else {
      const u = (lo - s) / d;
      const v = (hi - s) / d;
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** Panda heading (0 = north, 90 = west) -> compass (0 = north, 90 = east), 0..360. */
export function compass(heading) {
  return pmod(-heading, 360);
}

/** Compass direction from frm to to in degrees. */
export function bearing(frm, to) {
  return pmod((Math.atan2(to[0] - frm[0], to[1] - frm[1]) * 180) / Math.PI, 360);
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export class Maze {
  constructor(grid) {
    this.grid = grid;
    this.width = Maze.edge(grid[0].length);
    this.depth = Maze.edge(grid.length);
    this.wallRects = this.walls();
  }

  static edge(i) {
    return Math.floor(i / 2) * (CELL_SIZE + WALL_THICKNESS) + (i % 2) * WALL_THICKNESS;
  }

  /** Area of the characters r0..r1, c0..c1 (inclusive): [x_min, y_min, x_max, y_max]. */
  rect(r0, c0, r1, c1) {
    return [Maze.edge(c0) - this.width / 2, this.depth / 2 - Maze.edge(r1 + 1),
      Maze.edge(c1 + 1) - this.width / 2, this.depth / 2 - Maze.edge(r0)];
  }

  center(r, c) {
    const [x0, y0, x1, y1] = this.rect(r, c, r, c);
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }

  find(chars) {
    const found = [];
    this.grid.forEach((row, r) => [...row].forEach((ch, c) => chars.includes(ch) && found.push([ch, r, c])));
    return found;
  }

  start() {
    const [, r, c] = this.find(START)[0];
    return this.center(r, c);
  }

  /** [[kind, [x, y], heading], ...]; in dead ends the heading points to the open side. */
  landmarks() {
    return this.find(Object.keys(LANDMARKS).join('')).map(([ch, r, c]) => {
      const open = [[0, -1, 0], [90, 0, -1], [180, 1, 0], [270, 0, 1]]
        .filter(([, dr, dc]) => this.grid[r + dr][c + dc] !== WALL).map(([h]) => h);
      return [LANDMARKS[ch], this.center(r, c), open.length === 1 ? open[0] : 0];
    });
  }

  /** [[number, [x, y]], ...] sorted by number. */
  testPoints() {
    return this.find(TEST_POINT_CHARS).map(([ch, r, c]) => [Number(ch), this.center(r, c)]).sort((a, b) => a[0] - b[0]);
  }

  cells() {
    const cells = [];
    for (let r = 1; r < this.grid.length; r += 2) {
      for (let c = 1; c < this.grid[0].length; c += 2) {
        if (this.grid[r][c] !== WALL) cells.push(this.center(r, c));
      }
    }
    return cells;
  }

  seenCells(position, cells = this.cells()) {
    const seen = [];
    cells.forEach((cell, i) => {
      if (dist(position, cell) <= EXPLORE_DISTANCE && this.visible(position, cell)) seen.push(i);
    });
    return seen;
  }

  visible(p, q) {
    return !this.wallRects.some((w) => segmentHitsRect(p, q, w));
  }

  free(p) {
    return !this.wallRects.some((w) => segmentHitsRect(p, p, w, PLAYER_RADIUS));
  }

  /** Points (grid `step`) reachable from `center` without moving further away than `radius`. */
  reachable(center, radius = TEST_MOVE_RADIUS, step = 0.25) {
    const [cx, cy] = center;
    const seen = new Set(['0,0']);
    const todo = [[0, 0]];
    const spots = [[cx, cy]];
    while (todo.length) {
      const [i, j] = todo.pop();
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const p = [cx + a * step, cy + b * step];
        if (!seen.has(`${a},${b}`) && Math.hypot(a * step, b * step) <= radius && this.free(p)
          && this.visible([cx + i * step, cy + j * step], p)) {
          seen.add(`${a},${b}`);
          todo.push([a, b]);
          spots.push(p);
        }
      }
    }
    return spots;
  }

  /** Landmarks you can see from the test point in either view (line of sight or inside the bird's-eye
   * circle) from anywhere in the reachable area. These are never asked there. Sorted. */
  nearLandmarks(point) {
    const spots = this.reachable(point);
    return this.landmarks().filter(([, pos]) => spots.some((s) => this.seesLandmark(s, pos))).map(([kind]) => kind).sort();
  }

  /** The `count` landmarks asked at test point `number`: drawn from those you can't see, with the point number
   * as seed, so they are the same for every participant. */
  testTargets(number, point, count) {
    const near = this.nearLandmarks(point);
    const asked = this.landmarks().map(([kind]) => kind).filter((kind) => !near.includes(kind)).sort();
    return new PyRandom(number).sample(asked, Math.min(count, asked.length));
  }

  /** Visible from p: within the bird's-eye circle or in line of sight (an edge peeking out is enough). */
  seesLandmark(p, [x, y]) {
    const parts = [[x, y], [x + 0.5, y], [x - 0.5, y], [x, y + 0.5], [x, y - 0.5]];
    return parts.some((part) => dist(p, part) <= BIRD_VIEW_RADIUS || this.visible(p, part));
  }

  border() {
    const h = this.grid.length;
    const w = this.grid[0].length;
    return {
      north: this.rect(0, 0, 0, w - 1), south: this.rect(h - 1, 0, h - 1, w - 1),
      west: this.rect(1, 0, h - 2, 0), east: this.rect(1, w - 1, h - 2, w - 1),
    };
  }

  walls() {
    const rects = [];
    const single = new Set();
    const key = (r, c) => `${r},${c}`;
    this.grid.forEach((row, r) => {
      let c = 0;
      while (c < row.length) {
        if (row[c] !== WALL) { c++; continue; }
        let end = c;
        while (end + 1 < row.length && row[end + 1] === WALL) end++;
        if (end > c) rects.push(this.rect(r, c, r, end));
        else single.add(key(r, c));
        c = end + 1;
      }
    });
    const order = [...single].map((k) => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [r, c] of order) {
      if (!single.has(key(r, c))) continue;
      let end = r;
      while (single.has(key(end + 1, c))) end++;
      for (let i = r; i <= end; i++) single.delete(key(i, c));
      rects.push(this.rect(r, c, end, c));
    }
    return rects;
  }
}
