// All tuning values in one place. Mirrors maze/game/config.py: keep the two in step
// (web/tests/config.test.mjs checks the shared values against the Python file).

// Maze
export const CELL_SIZE = 4.5;          // m, width of a corridor
export const WALL_THICKNESS = 0.3;     // m
export const WALL_HEIGHT = 3.0;        // m, above eye height -> you can't look over the walls
export const START_HEADING = 0;        // degrees, 0 = north (top of the floor plan), 90 = west
export const BORDER_COLORS = {         // outer walls, one colour per side (sRGB)
  north: [0.22, 0.45, 0.9],   // blue
  east: [1.0, 0.8, 0.15],     // yellow
  south: [0.85, 0.22, 0.2],   // red
  west: [0.25, 0.7, 0.35],    // green
};

// Views
export const FIRST_PERSON = 'first-person';
export const BIRD = 'bird';
export const MODES = [FIRST_PERSON, BIRD];
export const BIRD_VIEW_RADIUS = 7.0;   // m, how far you can see around you in the bird's-eye view
export const BIRD_CAMERA_HEIGHT = 20.0;

// Study flow
export const NO_ROUTE_TWICE_IN_A_ROW = true;
export const TEST_POINTS = [1, 3, 5];  // null = all of them
export const TARGETS_PER_POINT = 3;
export const LEARNING_REQUIRED = 1.0;
export const EXTRA_LEARNING_TIME = 300.0; // s
export const EXPLORE_DISTANCE = 6.0;   // m
export const SKIP_KEY = 'F9';          // experimenter (only with #debug in the URL): skip learning / a question.
                                       // Not F12 as on the desktop: browsers open the developer tools with it.
export const TEST_MOVE_RADIUS = 4.5;   // m
export const TEST_RANDOM_ORDER = true;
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
export const SKY_ZENITH = [0.1, 0.36, 0.9];
export const SKY_HORIZON = [0.68, 0.83, 0.98];
export const HAZE = 0.004;             // Panda3D exponential fog density (converted for three.js in world.js)
export const TOP_LIGHT = 3.5;
export const HEAD_LIGHT = 2.5;
export const LIGHT_COLOR = [1.0, 0.97, 0.92];
export const AMBIENT = [0.6, 0.65, 0.72];
export const VIEW_DISTANCE = 1500;

// Browser version only
export const UPLOAD_URL = '/api/upload';
export const UPLOAD_RETRIES = 3;       // after the first try, with a growing delay
export const PARTICIPANT_PATTERN = /^(P\d{2,3}|pilot\d{0,2})$/;  // same rule as api/upload.js
export const CONTACT = 'the experimenter'; // shown when the upload fails: who to send the files to
