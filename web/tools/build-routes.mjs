// Reads layouts/route_*.txt, checks them and writes data/routes.json: the floor plans, the questions per test
// point, and the geometry (walls, landmarks, test points) for tools/plot_results.py.
//     node tools/build-routes.mjs        (or: npm run routes)
// Run it after changing a floor plan or config.js, then npm test.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { TARGETS_PER_POINT } from '../src/config.js';
import { checkRoutes, Maze, NAMES, parseLayout } from '../src/maze.js';

const dir = new URL('../layouts/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^route_\d+\.txt$/.test(f)).sort((a, b) => parseInt(a.slice(6), 10) - parseInt(b.slice(6), 10));
const grids = files.map((f) => parseLayout(readFileSync(new URL(f, dir), 'utf8')));
checkRoutes(grids);

export function buildRoutes() {
  const routes = {};
  files.forEach((f, i) => {
    const maze = new Maze(grids[i]);
    routes[f.match(/\d+/)[0]] = {
      grid: grids[i],
      points: maze.testPoints().map(([number, position]) => ({
        number,
        near: maze.nearLandmarks(position),
        targets: maze.testTargets(number, position, TARGETS_PER_POINT),
      })),
      geometry: {
        width: maze.width, depth: maze.depth, start: maze.start(), walls: maze.walls(),
        landmarks: maze.landmarks().map(([kind, position, heading]) => ({ kind, name: NAMES[kind], position, heading })),
        test_points: maze.testPoints().map(([number, position]) => ({ number, position })),
      },
    };
  });
  return { routes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = new URL('../data/routes.json', import.meta.url);
  writeFileSync(out, `${JSON.stringify(buildRoutes(), null, 1)}\n`);
  for (const [n, r] of Object.entries(buildRoutes().routes)) {
    console.log(`route ${n}: ${r.points.map((p) => `point ${p.number} asks ${p.targets.join(', ')}`).join(' | ')}`);
  }
  console.log('wrote data/routes.json');
}
