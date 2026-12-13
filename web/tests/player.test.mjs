// Collision as in maze/tests/test_collision.py: stops at walls, slides along them, lands, bumps the head.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PLAYER_RADIUS } from '../src/config.js';
import { moveAxis } from '../src/player.js';

test('collision like the desktop version', () => {
  const ground = { lo: [-400, -400, -0.5], hi: [400, 400, 0] };
  const wall = { lo: [1, -5, 0], hi: [2, 5, 3] };
  const p = { pos: [0, 0, 0], colliders: [ground, wall] };
  assert.ok(moveAxis(p, 0, 1.0));
  assert.ok(Math.abs(p.pos[0] - (1 - PLAYER_RADIUS)) < 1e-3);
  assert.ok(!moveAxis(p, 1, 2.0));
  assert.ok(Math.abs(p.pos[1] - 2.0) < 1e-6 && Math.abs(p.pos[0] - (1 - PLAYER_RADIUS)) < 1e-3);
  p.pos[2] = 0.5;
  assert.ok(moveAxis(p, 2, -1.0));
  assert.ok(Math.abs(p.pos[2]) < 1e-3);
  p.pos = [1.5, 0, 3.5];
  assert.ok(moveAxis(p, 2, -1.0));
  assert.ok(Math.abs(p.pos[2] - 3) < 1e-3);
  p.colliders = [{ lo: [-1, -1, 2], hi: [1, 1, 3] }];
  p.pos = [0, 0, 0];
  assert.ok(moveAxis(p, 2, 0.5));
  assert.ok(p.pos[2] + 1.8 <= 2);
});
