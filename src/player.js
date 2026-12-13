// The player: looking around (pointer lock), walking, sprinting, collision, head bobbing; first person or
// bird's-eye. While pointing (test) only turning, no walking. State in maze coordinates (x east, y north, z up), headings in
// Panda degrees (0 = north, 90 = west).
import {
  BIRD_CAMERA_HEIGHT, BOB_HEIGHT, BOB_STRIDE, BOB_SWAY, EYE_HEIGHT, FOV, GRAVITY, JUMP_ENABLED, JUMP_SPEED,
  MOUSE_SENSITIVITY, PLAYER_HEIGHT, PLAYER_RADIUS, SPRINT_FOV, SPRINT_SPEED, WALK_SPEED,
} from './config.js';

const RAD = Math.PI / 180;

/** Moves `body.pos` along one axis and pushes it out of anything it then overlaps. True if it bumped. */
export function moveAxis(body, axis, delta) {
  if (delta === 0) return false;
  const pos = body.pos;
  pos[axis] += delta;
  const size = [PLAYER_RADIUS, PLAYER_RADIUS, 0];
  const top = [PLAYER_RADIUS, PLAYER_RADIUS, PLAYER_HEIGHT];
  let hit = false;
  for (const { lo, hi } of body.colliders) {
    let overlap = true;
    for (let i = 0; i < 3; i++) {
      if (!(pos[i] - size[i] < hi[i] && pos[i] + top[i] > lo[i])) { overlap = false; break; }
    }
    if (overlap) {
      pos[axis] = delta > 0 ? lo[axis] - top[axis] - 1e-4 : hi[axis] + size[axis] + 1e-4;
      hit = true;
    }
  }
  return hit;
}

export class Player {
  /** input: {keys: Set of KeyboardEvent.code, takeMouse(): [dx, dy]} */
  constructor(view, colliders, input, start, startHeading) {
    this.view = view; // {perspective, bird, marker, pointer, aspect()}
    this.colliders = colliders;
    this.input = input;
    this.start = start;
    this.startHeading = startHeading;
    this.leash = null;
    this.pointing = false;
    this.bird = false;
    this.camH = 0;
    this.camP = 0;
    this.setMode(false);
  }

  setMode(bird) {
    this.bird = bird;
    this.view.marker.visible = bird;
    this.setPointing(this.pointing);
    this.reset();
  }

  reset() {
    this.teleport(this.start, this.startHeading);
  }

  teleport(position, heading) {
    this.pos = [position[0], position[1], 0];
    this.vz = 0;
    this.onGround = true;
    this.bobPhase = 0;
    this.bobAmount = 0;
    this.fov = FOV;
    this.heading = heading;
    this.camH = this.bird ? 0 : heading;
    this.camP = 0;
    this.input.takeMouse(); // no jump from mouse movements before
    this.placeCamera();
  }

  setLeash(center = null, radius = 0) {
    this.leash = center ? { center, radius } : null;
  }

  setPointing(pointing) {
    this.pointing = pointing;
    this.view.pointer.visible = pointing && this.bird;
  }

  look() {
    const [dx, dy] = this.input.takeMouse();
    if (this.bird) {
      this.heading -= dx * MOUSE_SENSITIVITY;
    } else {
      this.camH -= dx * MOUSE_SENSITIVITY;
      this.camP = Math.max(-89, Math.min(89, this.camP - dy * MOUSE_SENSITIVITY));
    }
  }

  update(dt) {
    const keys = this.input.keys;
    const key = (code) => (keys.has(code) ? 1 : 0);
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
    let dir;
    let sprinting;
    if (this.bird) {
      dir = [key('KeyD') - key('KeyA'), key('KeyW') - key('KeyS')]; // W = north, D = east
      sprinting = shift && (dir[0] !== 0 || dir[1] !== 0);
      if (this.pointing) this.look();
      else this.input.takeMouse();
    } else {
      this.look();
      const h = this.camH * RAD;
      const forward = [-Math.sin(h), Math.cos(h)];
      const right = [Math.cos(h), Math.sin(h)];
      const f = key('KeyW') - key('KeyS');
      const r = key('KeyD') - key('KeyA');
      dir = [forward[0] * f + right[0] * r, forward[1] * f + right[1] * r];
      sprinting = Boolean(key('KeyW') && !key('KeyS') && shift); // forward only
      this.heading = this.camH;
    }
    if (this.pointing) { // test: turn only, no walking
      dir = [0, 0];
      sprinting = false;
    }
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    const length = Math.hypot(dir[0], dir[1]);
    const moving = length > 0;
    if (this.bird && moving && !this.pointing) this.heading = Math.atan2(-dir[0], dir[1]) / RAD;
    const step = moving ? [(dir[0] / length) * speed * dt, (dir[1] / length) * speed * dt] : [0, 0];

    if (JUMP_ENABLED && this.onGround && keys.has('Space')) this.vz = JUMP_SPEED;
    this.vz -= GRAVITY * dt;

    for (const axis of [0, 1]) {
      const before = this.pos[axis];
      moveAxis(this, axis, step[axis]);
      if (this.leash && Math.hypot(this.pos[0] - this.leash.center[0], this.pos[1] - this.leash.center[1]) > this.leash.radius) {
        this.pos[axis] = before; // invisible boundary in the test
      }
    }
    const falling = this.vz < 0;
    this.onGround = false;
    if (moveAxis(this, 2, this.vz * dt)) {
      this.onGround = falling;
      this.vz = 0;
    }

    const walking = moving && this.onGround && !this.bird;
    if (walking) this.bobPhase += (speed * dt * Math.PI) / BOB_STRIDE;
    this.bobAmount += ((walking ? 1 : 0) - this.bobAmount) * Math.min(1, dt * 10);
    const targetFov = sprinting && moving && !this.bird ? SPRINT_FOV : FOV;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 8);
    this.placeCamera();
  }

  placeCamera() {
    const { perspective, bird, marker } = this.view;
    if (this.bird) {
      bird.position.set(this.pos[0], BIRD_CAMERA_HEIGHT, -this.pos[1]);
      bird.rotation.set(-Math.PI / 2, 0, 0, 'YXZ'); // straight down, north up
      marker.position.set(this.pos[0], this.pos[1], this.pos[2]);
      marker.rotation.z = this.heading * RAD;
      return;
    }
    const h = this.camH * RAD;
    const bobUp = Math.abs(Math.sin(this.bobPhase)) * BOB_HEIGHT * this.bobAmount;
    const bobSide = Math.sin(this.bobPhase) * BOB_SWAY * this.bobAmount;
    const x = this.pos[0] + Math.cos(h) * bobSide;
    const y = this.pos[1] + Math.sin(h) * bobSide;
    perspective.position.set(x, this.pos[2] + EYE_HEIGHT + bobUp, -y);
    perspective.rotation.set(this.camP * RAD, h, 0, 'YXZ');
    // Panda's FOV is horizontal, three.js's vertical.
    const aspect = this.view.aspect();
    const vfov = (2 * Math.atan(Math.tan((this.fov * RAD) / 2) / aspect)) / RAD;
    if (Math.abs(perspective.fov - vfov) > 1e-4 || perspective.aspect !== aspect) {
      perspective.fov = vfov;
      perspective.aspect = aspect;
      perspective.updateProjectionMatrix();
    }
  }
}
