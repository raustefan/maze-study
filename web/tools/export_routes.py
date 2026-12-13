"""Exports the floor plans for the browser version, computed by the Python code itself.

    python web/tools/export_routes.py        (from the project folder, any Python with no extra packages)

Writes
  web/data/routes.json      grids of the 3 routes + per test point the visible landmarks and the asked ones.
                            The browser takes these from here, so the questions are exactly the desktop ones.
  web/tests/fixtures.json   reference values (walls, cells, line of sight, trial order, test plan) that
                            web/tests/*.test.mjs compare the JavaScript port against.
Run it again after changing a floor plan or game/config.py."""
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "maze"))

from game import config  # noqa: E402
from game.maze import Maze, check_routes, load_layout  # noqa: E402
from game.study import plan_test, plan_trials  # noqa: E402

grids = {n: load_layout(path) for n, path in config.ROUTES.items()}
check_routes(list(grids.values()))
mazes = {n: Maze(g) for n, g in grids.items()}

routes = {}
for n, maze in mazes.items():
    points = []
    for number, position in maze.test_points():
        points.append({
            "number": number,
            "near": sorted(maze.near_landmarks(position)),
            "targets": maze.test_targets(number, position, config.TARGETS_PER_POINT),
        })
    routes[str(n)] = {"grid": grids[n], "points": points}

web = ROOT / "web"
(web / "data").mkdir(exist_ok=True)
(web / "data" / "routes.json").write_text(json.dumps({"routes": routes}, indent=1) + "\n", encoding="utf-8")

# ---------- Reference values for the tests ----------
CONFIG_KEYS = ("CELL_SIZE", "WALL_THICKNESS", "WALL_HEIGHT", "START_HEADING", "BIRD_VIEW_RADIUS", "TEST_POINTS",
               "TARGETS_PER_POINT", "LEARNING_REQUIRED", "EXTRA_LEARNING_TIME", "EXPLORE_DISTANCE",
               "TEST_MOVE_RADIUS", "TEST_RANDOM_ORDER", "LOG_INTERVAL", "NO_ROUTE_TWICE_IN_A_ROW", "MODES",
               "MOUSE_SENSITIVITY", "WALK_SPEED", "SPRINT_SPEED", "EYE_HEIGHT", "PLAYER_RADIUS", "PLAYER_HEIGHT",
               "FOV", "SPRINT_FOV")
fixtures = {"config": {k: getattr(config, k) for k in CONFIG_KEYS}, "mazes": {}, "rng": {}, "sessions": {}}

probe = random.Random(1234)
for n, maze in mazes.items():
    cells = maze.cells()
    spots = [(probe.uniform(-maze.width / 2, maze.width / 2), probe.uniform(-maze.depth / 2, maze.depth / 2))
             for _ in range(40)]
    fixtures["mazes"][str(n)] = {
        "width": maze.width, "depth": maze.depth, "start": maze.start(),
        "walls": maze.walls(), "border": maze.border(), "cells": cells,
        "landmarks": maze.landmarks(), "test_points": maze.test_points(),
        "seen": [{"from": s, "cells": maze.seen_cells(s, cells)} for s in spots],
        "visible": [{"p": a, "q": b, "visible": maze.visible(a, b)} for a, b in zip(spots, spots[1:])],
    }

# Mersenne Twister: the same draws as Python's random module (int and str seeds).
for seed in (0, 1, 5, 2**40 + 7, "P01", "pilot", "Ünïcode"):
    rng = random.Random(seed)
    fixtures["rng"][str(seed)] = {
        "seed": seed,
        "bits32": [rng.getrandbits(32) for _ in range(5)],
        "random": [rng.random() for _ in range(5)],
        "randbelow7": [rng._randbelow(7) for _ in range(10)],
        "shuffle": (lambda x: (rng.shuffle(x), x)[1])(list(range(10))),
        "sample": rng.sample(list("abcdefg"), 3),
        "uniform": [rng.uniform(0, 360) for _ in range(3)],
    }

# A whole session as study.py plans it: trial order, then per trial the test plan from the same generator.
for pid in ("P01", "P02", "P17", "P123", "pilot"):
    rng = random.Random(pid)
    trials = plan_trials(rng, list(mazes))
    tests = []
    for mode, route in trials:
        tests.append([{"number": number, "position": position, "heading": heading,
                       "targets": [kind for kind, _ in targets], "near": near}
                      for number, position, heading, targets, near in plan_test(mazes[route], rng)])
    fixtures["sessions"][pid] = {"trials": trials, "tests": tests}

(web / "tests" / "fixtures.json").write_text(json.dumps(fixtures) + "\n", encoding="utf-8")
print("wrote web/data/routes.json and web/tests/fixtures.json")
