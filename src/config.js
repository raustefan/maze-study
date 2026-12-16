// All tuning values in one place. After changing maze or study values: node tools/build-maze.mjs, then npm test.

// Maze
export const CELL_SIZE = 4.5;          // m, width of a corridor
export const WALL_THICKNESS = 0.3;     // m
export const WALL_HEIGHT = 3.0;        // m, above eye height -> you can't look over the walls
export const START_HEADING = 0;        // degrees, 0 = north (top of the floor plan), 90 = west
export const BORDER_COLORS = {         // outer walls, one colour per side (sRGB)
  north: [0.32, 0.43, 0.6],   // blue (muted, like painted plaster)
  east: [0.8, 0.68, 0.36],    // yellow ochre
  south: [0.66, 0.32, 0.28],  // brick red
  west: [0.36, 0.52, 0.37],   // sage green
};

// Views
export const FIRST_PERSON = 'first-person';
export const BIRD = 'bird';
export const MODES = [FIRST_PERSON, BIRD];
export const BIRD_VIEW_RADIUS = 7.0;   // m, how far you can see around you in the bird's-eye view
export const BIRD_CAMERA_HEIGHT = 20.0;

// Study flow: one maze. Every trial the fixed landmarks stay where layouts/maze.txt puts them; the moving ones are
// placed at random spots (a new arrangement every trial). Only the moving ones are asked in the test.
export const TRIALS_PER_MODE = 3;      // 2 views x 3 = 6 trials, in random order
// Fixed ones stand on the main ways (you pass them while exploring); moving ones fill the rest of the maze.
export const FIXED_LANDMARKS = ['fountain', 'obelisk', 'statue'];
export const MOVING_LANDMARKS = ['tree', 'bench', 'planter', 'lamp'];
export const FIXED_CLEARANCE = 7.0;    // m, a moving landmark stands at least this far from every fixed one
export const MOVING_SPACING = 9.0;     // m, and from every other moving one (cells are 4.8 m apart)
export const TEST_POINTS = [1, 3, 5];  // null = all of them
export const TARGETS_PER_POINT = 3;    // moving landmarks asked per test point (never one you can see from there)
export const MIN_TARGETS_PER_POINT = 2; // the random arrangement hides at least this many from every test point
export const LEARNING_REQUIRED = 0.9;     // share of the maze to see before the ring is full (0.9: 33 of 36 cells; dead-end
                                       // corners may stay unvisited)
export const EXTRA_LEARNING_TIME = 300.0; // s
export const EXPLORE_DISTANCE = 6.0;   // m
export const SKIP_KEY = 'F9';          // experimenter (only with #debug in the URL): skip learning / a question.
                                       // Not F12: browsers open the developer tools with it.
export const TEST_MOVE_RADIUS = 4.5;   // m, area around a test point checked for visible landmarks (they are not
                                       // asked there). You can't walk in the test, only turn: this is a safety margin.
export const TEST_RANDOM_ORDER = true;
export const PRACTICE = true;          // a small practice maze with two landmarks before the first trial (not saved)
export const PRACTICE_MODES = [FIRST_PERSON]; // views to practise in, e.g. [FIRST_PERSON, BIRD]
export const PRACTICE_EXTRA_TIME = 20.0; // s, after the practice maze is fully explored
export const PRACTICE_HEADING = 90;    // degrees, facing direction at the practice test point
// Floor plan as in layouts/maze.txt. W well, G flag (practice only), 1 the test point.
export const PRACTICE_LAYOUT = [
  '#########',
  '#W..#...#',
  '###.#.#.#',
  '#...#S#G#',
  '###.#.#.#',
  '#1....#.#',
  '#########',
];
export const LOG_INTERVAL = 0.1;       // s between two rows in the path log

// Controls
export const MOUSE_SENSITIVITY = 0.2;  // degrees per pixel

// Movement
export const WALK_SPEED = 4.3;
export const SPRINT_SPEED = 5.6;
export const GRAVITY = 32.0;
export const JUMP_SPEED = 9.0;
export const JUMP_ENABLED = false;

// Player body
export const EYE_HEIGHT = 1.62;
export const PLAYER_RADIUS = 0.3;
export const PLAYER_HEIGHT = 1.8;

// Camera
export const FOV = 90;                 // horizontal
export const SPRINT_FOV = 100;
export const BOB_STRIDE = 1.6;
export const BOB_HEIGHT = 0.06;
export const BOB_SWAY = 0.04;

// Light
export const SKY_ZENITH = [0.36, 0.5, 0.7];
export const SKY_HORIZON = [0.76, 0.81, 0.86];
export const HAZE = 0.004;             // Panda3D exponential fog density (converted for three.js in world.js)
export const TOP_LIGHT = 3.5;
export const HEAD_LIGHT = 2.5;
export const LIGHT_COLOR = [1.0, 0.97, 0.92];
export const AMBIENT = [0.55, 0.57, 0.6];
export const VIEW_DISTANCE = 1500;

// Browser version only
export const UPLOAD_URL = '/api/upload';
export const UPLOAD_RETRIES = 3;       // after the first try, with a growing delay
// Self-made code MU29NA (see intro.js); P07 and pilot IDs from earlier still work. Same rule as api/upload.js.
export const PARTICIPANT_PATTERN = /^([A-Z]{2}(0[1-9]|[12]\d|3[01])[A-Z]{2}|P\d{2,3}|pilot\d{0,2})$/;
