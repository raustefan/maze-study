// Reads layouts/maze.txt, checks it and writes data/maze.json: the floor plan with the fixed landmarks only, and
// its geometry (walls, fixed landmarks, test points) for tools/plot_results.py. The moving landmarks are placed in
// the browser, a new arrangement every trial (src/plan.js); their positions are in the meta CSV.
//     node tools/build-maze.mjs        (or: npm run maze)
// Run it after changing the floor plan or config.js, then npm test.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { FIXED_LANDMARKS, MOVING_LANDMARKS } from '../src/config.js';
import { Maze, NAMES, parseLayout } from '../src/maze.js';
import { Arranger } from '../src/plan.js';

const layout = parseLayout(readFileSync(new URL('../layouts/maze.txt', import.meta.url), 'utf8'));

export function buildMaze() {
  const full = new Maze(layout);
  const kinds = full.landmarks().map(([kind]) => kind);
  const missing = FIXED_LANDMARKS.filter((kind) => !kinds.includes(kind));
  if (missing.length) throw new Error(`Fixed landmarks missing in layouts/maze.txt: ${missing.join(', ')}`);
  const both = FIXED_LANDMARKS.filter((kind) => MOVING_LANDMARKS.includes(kind));
  if (both.length) throw new Error(`Both fixed and moving: ${both.join(', ')}`);
  const maze = full.withLandmarks({}, kinds.filter((kind) => !FIXED_LANDMARKS.includes(kind)));
  return {
    grid: maze.grid,
    geometry: {
      width: maze.width, depth: maze.depth, start: maze.start(), walls: maze.walls(),
      landmarks: maze.landmarks().map(([kind, position, heading]) => ({ kind, name: NAMES[kind], position, heading })),
      test_points: maze.testPoints().map(([number, position]) => ({ number, position })),
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = buildMaze();
  writeFileSync(new URL('../data/maze.json', import.meta.url), `${JSON.stringify(data, null, 1)}\n`);
  const arranger = new Arranger(new Maze(data.grid));
  const plan = data.grid.map((row) => [...row]);
  for (const { cell: [r, c], hidden } of arranger.spots) plan[r][c] = '-abcdefghi'[hidden.length];
  console.log(`Spots for moving landmarks (${arranger.spots.length}; a, b, c: hidden from 1, 2, 3 test points `
    + `of ${arranger.points.join(', ')}; - : seen from all of them):`);
  console.log(plan.map((row) => `  ${row.join('')}`).join('\n'));
  console.log('wrote data/maze.json');
}
