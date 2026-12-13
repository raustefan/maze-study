// The 3D scene: floor, landmarks (the same on every route), the walls of the current route, sky, light, fog,
// player marker.
//
// Everything is built in maze coordinates (x = east, y = north, z = up, metres) inside `root`,
// which is turned so that three.js's y is up: maze (x, y, z) -> three.js (x, z, -y).
import * as THREE from 'three';

import {
  AMBIENT, BORDER_COLORS, HAZE, HEAD_LIGHT, LIGHT_COLOR, PRACTICE_ROUTE, SKY_HORIZON, SKY_ZENITH, TOP_LIGHT, VIEW_DISTANCE, WALL_HEIGHT,
  WALL_THICKNESS,
} from './config.js';

// Colours (sRGB). They tint the textures: muted, close to real materials.
export const LAWN = [0.72, 0.8, 0.6];
const WALL = [0.9, 0.87, 0.82];
const PLINTH = [0.68, 0.66, 0.63];
const CAP = [0.84, 0.82, 0.78];
const MARBLE = [0.88, 0.87, 0.85];
const GOLD = [0.76, 0.62, 0.38];
const LEAVES_DARK = [0.27, 0.4, 0.24];
const WATER = [0.3, 0.42, 0.5];
const SPRAY = [0.8, 0.85, 0.88];
const BRONZE = [0.5, 0.4, 0.3];
const BARK = [0.82, 0.74, 0.66];
const LEAVES = [0.38, 0.52, 0.32];
const OUTSIDE = [0.12, 0.12, 0.13];
const METAL = [0.16, 0.17, 0.17];
const WOOD = [0.58, 0.44, 0.32];
const GRANITE = [0.5, 0.5, 0.52];
const GLOW = [1.0, 0.9, 0.7];
const CLAY = [0.66, 0.43, 0.32];
const SOIL = [0.25, 0.18, 0.12];
const RED = [0.72, 0.24, 0.24];
const YELLOW = [0.84, 0.72, 0.3];
const PURPLE = [0.5, 0.34, 0.6];
const STONE = [0.7, 0.68, 0.64];
const CLOTH = [0.72, 0.4, 0.26];
const POLE = [0.8, 0.8, 0.78];

// CC0 textures from Poly Haven (textures/LICENSE.md), 1024 px WebP.
// Value: [file, tile size in metres]
const TEXTURES = {
  grass: ['leafy_grass_diff.webp', 2.0],
  bark: ['bark_brown_02_diff.webp', 1.0],
  plaster: ['grey_plaster_diff.webp', 1.0],
  bricks: ['white_sandstone_bricks_diff.webp', 2.0],
  smooth: ['white_plaster_02_diff.webp', 2.0],
  stone: ['stone_wall_diff.webp', 1.0],
  granite: ['granite_tile_diff.webp', 1.0],
  marble: ['marble_01_diff.webp', 1.0],
  wood: ['wood_table_001_diff.webp', 1.0],
};

export const BOX = 'box';
export const SPHERE = 'sphere';
export const CYLINDER = 'cylinder';

export const srgb = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
const linearColor = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);

/** Panda3D's exponential fog is exp(-density * d); three.js's FogExp2 squares it. Make FogExp2 behave like Panda. */
function usePandaFog() {
  const chunk = THREE.ShaderChunk.fog_fragment;
  const squared = 'fogDensity * fogDensity * vFogDepth * vFogDepth';
  if (chunk.includes(squared)) THREE.ShaderChunk.fog_fragment = chunk.replace(squared, 'fogDensity * vFogDepth');
}

export async function loadTextures(renderer, base = 'textures/') {
  const loader = new THREE.TextureLoader();
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const entries = await Promise.all(Object.entries(TEXTURES).map(async ([name, [file, meters]]) => {
    const tex = await loader.loadAsync(base + file);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    return [name, [tex, meters]];
  }));
  return Object.fromEntries(entries);
}

// ---------- Geometry (maze coordinates, z up) ----------

/** Box with half axes (sx, sy, sz) around (0, 0, 0); UVs in metres like graphics.box_uvs, measured from
 * `offset` (the box's position): boxes that overlap with the same material then show the same texture where
 * their faces lie in one plane, so no flicker there. */
function boxGeometry(sx, sy, sz, meters, offset = [0, 0, 0]) {
  const s = [sx, sy, sz];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  // [normal axis, sign, U axis, V axis]: U x V points along the normal (counter-clockwise from outside)
  const faces = [[2, 1, 0, 1], [2, -1, 1, 0], [0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2]];
  for (const [n, sign, a, b] of faces) {
    const base = pos.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0];
      p[n] = sign * s[n];
      p[a] = i * s[a];
      p[b] = j * s[b];
      pos.push(...p);
      const normal = [0, 0, 0];
      normal[n] = sign;
      nor.push(...normal);
      // as box_uvs: top/bottom (x, y), east/west sides (y, z), north/south sides (x, z)
      const [u, v] = n === 2 ? [0, 1] : n === 0 ? [1, 2] : [0, 2];
      uv.push((p[u] + offset[u]) / meters, (p[v] + offset[v]) / meters);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Port of graphics.cylinder: lid on top, bottom at z = 0, UVs in metres. Few segments (an octagon, a pyramid):
 * flat faces with their own normals, so they don't look rounded. A bottom lid too, so overhangs seen from below
 * (lamp roof, well roof) are closed. */
export function cylinderGeometry(radius, height, meters,
  { segments = 32, startAngle = 0, topRadius = null, flat = segments <= 8, bottom = true } = {}) {
  const top = topRadius ?? radius;
  const slope = (radius - top) / height;
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const a0 = (startAngle * Math.PI) / 180;
  const angles = Array.from({ length: segments + 1 }, (_, i) => a0 + (2 * Math.PI * i) / segments);
  const edge = (a, n) => {
    for (const [z, r] of [[0, radius], [height, top]]) {
      pos.push(r * Math.cos(a), r * Math.sin(a), z);
      nor.push(n.x, n.y, n.z);
      uv.push(((a - a0) * radius) / meters, z / meters);
    }
  };
  if (flat) {
    for (let i = 0; i < segments; i++) {
      const mid = (angles[i] + angles[i + 1]) / 2;
      const n = new THREE.Vector3(Math.cos(mid), Math.sin(mid), slope * Math.cos(Math.PI / segments)).normalize();
      const b = pos.length / 3;
      edge(angles[i], n);
      edge(angles[i + 1], n);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  } else {
    for (const a of angles) edge(a, new THREE.Vector3(Math.cos(a), Math.sin(a), slope).normalize());
    for (let i = 0; i < segments; i++) {
      const b = 2 * i;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const lid = (z, r, up) => {
    if (r <= 0) return;
    const center = pos.length / 3;
    for (const [x, y] of [[0, 0], ...angles.map((a) => [r * Math.cos(a), r * Math.sin(a)])]) {
      pos.push(x, y, z);
      nor.push(0, 0, up ? 1 : -1);
      uv.push(x / meters, y / meters);
    }
    for (let i = 0; i < segments; i++) {
      if (up) idx.push(center, center + 1 + i, center + 2 + i);
      else idx.push(center, center + 2 + i, center + 1 + i);
    }
  };
  lid(height, top, true);
  if (bottom) lid(0, radius, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function sphereGeometry(size, meters) {
  const g = new THREE.SphereGeometry(1, 32, 16);
  g.rotateX(Math.PI / 2); // poles on z
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * 2 * Math.PI * size[0]) / meters, (uv.getY(i) * Math.PI * size[2]) / meters);
  }
  return g;
}

function glowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const d = Math.hypot(i - size / 2 + 0.5, j - size / 2 + 0.5) / (size / 2);
      const k = 4 * (j * size + i);
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(255 * 0.55 * Math.max(0, 1 - d) ** 1.5);
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

function skyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let row = 0; row < 256; row++) {
    const elevation = Math.asin(1 - (2 * row) / 255); // row 0 = zenith, middle = horizon
    const t = Math.max(0, Math.sin(elevation)) ** 0.45;
    const c = SKY_HORIZON.map((h, i) => h + (SKY_ZENITH[i] - h) * t);
    ctx.fillStyle = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
    ctx.fillRect(0, row, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Light that moves with a camera (slightly from above): walls you look at are brighter. */
export function addHeadLight(camera) {
  const head = new THREE.DirectionalLight(linearColor(LIGHT_COLOR), HEAD_LIGHT);
  const target = new THREE.Object3D();
  target.position.set(0, -Math.sin(Math.PI / 6), -Math.cos(Math.PI / 6)); // 30° down from the view direction
  camera.add(head, target);
  head.target = target;
  return head;
}

// ---------- World ----------

export class World {
  /** practice: Maze of the practice route, or null. */
  constructor(scene, textures, routes, practice = null) {
    usePandaFog();
    this.scene = scene;
    this.textures = textures;
    this.routes = routes; // Map: number -> {maze, points}
    this.practice = practice;
    this.materials = new Map();
    this.root = new THREE.Group();
    this.root.rotation.x = -Math.PI / 2; // maze z up -> three.js y up
    scene.add(this.root);

    scene.background = srgb(SKY_HORIZON);
    // Panda's haze: exp(-HAZE * distance), see usePandaFog
    this.fog = new THREE.FogExp2(srgb(SKY_HORIZON), HAZE);
    scene.fog = this.fog;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(VIEW_DISTANCE * 0.8, 32, 16), new THREE.MeshBasicMaterial({
      map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false,
    }));
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    // No sun: every light is the same in all compass directions .
    scene.add(new THREE.AmbientLight(linearColor(AMBIENT), Math.PI)); // simplepbr: ambient is not divided by π
    const topLight = new THREE.DirectionalLight(linearColor(LIGHT_COLOR), TOP_LIGHT);
    topLight.position.set(0, 1, 0);
    scene.add(topLight, topLight.target);

    this.colliders = []; // {lo: [x, y, z], hi: [x, y, z]}; the active set's and the walls of the current route
    // Floor and landmarks: one set for the study routes (the same on every route), one for the practice maze.
    this.mainSet = this.build(routes.values().next().value.maze);
    this.practiceSet = practice ? this.build(practice) : null;
    this.landmarkNodes = this.mainSet.landmarkNodes; // kind -> {node, height}
    this.wallsNode = null;
    this.setRoute(routes.keys().next().value);
    this.markerNode = this.makeMarker();
  }

  get isPractice() { return this.route === PRACTICE_ROUTE; }

  get maze() {
    return this.isPractice ? this.practice : this.routes.get(this.route).maze;
  }

  /** Floor, outside and landmarks of a maze in their own group, with their own colliders. */
  build(maze) {
    const group = new THREE.Group();
    this.root.add(group);
    const colliders = [];
    const saved = this.colliders;
    this.colliders = colliders;
    const floor = this.make(BOX, [0, 0, -0.25], [maze.width / 2, maze.depth / 2, 0.25], LAWN, 'grass', { parent: group });
    const outside = this.make(BOX, [0, 0, -0.3], [maze.width / 2 + 30, maze.depth / 2 + 30, 0.29], OUTSIDE, null,
      { collide: false, parent: group });
    const landmarkNodes = new Map();
    for (const [kind, [x, y], heading] of maze.landmarks()) {
      const node = new THREE.Group();
      node.name = kind;
      node.position.set(x, y, 0);
      node.rotation.z = (heading * Math.PI) / 180;
      group.add(node);
      let [halfX, halfY, height] = this[kind](node);
      if (heading % 180) [halfX, halfY] = [halfY, halfX];
      this.block(x, y, halfX, halfY, height);
      landmarkNodes.set(kind, { node, height });
    }
    this.colliders = saved;
    return { group, floor, outside, landmarkNodes, colliders };
  }

  /** number: a route number, or PRACTICE_ROUTE. */
  setRoute(number) {
    this.route = number;
    const maze = this.maze;
    const set = this.isPractice ? this.practiceSet : this.mainSet;
    this.mainSet.group.visible = set === this.mainSet;
    if (this.practiceSet) this.practiceSet.group.visible = set === this.practiceSet;
    if (this.wallsNode) {
      this.root.remove(this.wallsNode);
      this.wallsNode.traverse((o) => o.geometry?.dispose());
    }
    this.wallsNode = new THREE.Group();
    this.root.add(this.wallsNode);
    this.colliders.splice(0, this.colliders.length, ...set.colliders); // in place: the player keeps it
    // No two faces with different materials in one plane: they would flicker (z-fighting). Faces of the same
    // material in one plane are fine: boxes take their texture coordinates from world positions.
    // Inner walls: cut off where they run into the border, which is built on its own below.
    const inner = [-maze.width / 2 + WALL_THICKNESS, -maze.depth / 2 + WALL_THICKNESS,
      maze.width / 2 - WALL_THICKNESS, maze.depth / 2 - WALL_THICKNESS];
    for (const wall of maze.walls()) {
      const [x0, y0, x1, y1] = [Math.max(wall[0], inner[0]), Math.max(wall[1], inner[1]),
        Math.min(wall[2], inner[2]), Math.min(wall[3], inner[3])];
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) continue; // part of the border
      this.make(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, WALL_HEIGHT / 2], [(x1 - x0) / 2, (y1 - y0) / 2, WALL_HEIGHT / 2],
        WALL, 'bricks', { parent: this.wallsNode });
      // Plinth and cap stick out on every side, also around free wall ends (so they don't share the end face).
      this.slab([x0, y0, x1, y1], 0.03, 0.0, 0.3, PLINTH, 'stone', 0.03);
      this.slab([x0, y0, x1, y1], 0.06, WALL_HEIGHT, WALL_HEIGHT + 0.1, CAP, 'smooth', 0.06);
    }
    // Border: painted walls, one colour per side. The east and west caps end where the north and south caps
    // begin, so the colours don't overlap in the corners.
    for (const [side, rect] of Object.entries(maze.border())) {
      const [x0, y0, x1, y1] = rect;
      const color = BORDER_COLORS[side];
      const ns = side === 'north' || side === 'south';
      this.make(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, WALL_HEIGHT / 2], [(x1 - x0) / 2, (y1 - y0) / 2, WALL_HEIGHT / 2],
        color, 'smooth', { parent: this.wallsNode });
      this.slab(rect, 0.03, 0.0, 0.3, PLINTH, 'stone', 0.03);
      this.slab(rect, 0.065, WALL_HEIGHT, WALL_HEIGHT + 0.11, color, 'smooth', ns ? 0.065 : -0.065);
    }
  }

  // ---------- Landmarks: each builds itself around (0, 0), returns (half width, half depth, height) ----------

  part(node, shape, position, size, color, material = null, cylinder = {}) {
    return this.make(shape, position, size, color, material, { collide: false, parent: node, cylinder });
  }

  fountain(node) {
    const oct = { segments: 8, startAngle: 22.5 };
    this.part(node, CYLINDER, [0, 0, 0.25], [1.3, 1.3, 0.25], MARBLE, 'marble', oct);
    this.part(node, CYLINDER, [0, 0, 0.26], [1.17, 1.17, 0.26], WATER, null, oct);
    this.part(node, CYLINDER, [0, 0, 0.65], [0.15, 0.15, 0.65], MARBLE, 'marble');
    this.part(node, CYLINDER, [0, 0, 1.25], [0.6, 0.6, 0.08], MARBLE, 'marble', { topRadius: 0.65 });
    this.part(node, CYLINDER, [0, 0, 1.26], [0.53, 0.53, 0.08], WATER);
    this.part(node, CYLINDER, [0, 0, 1.38], [0.08, 0.08, 0.1], MARBLE, 'marble');
    this.part(node, SPHERE, [0, 0, 1.55], [0.13, 0.13, 0.13], SPRAY);
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 * Math.PI) / 180;
      this.part(node, SPHERE, [0.95 * Math.cos(a), 0.95 * Math.sin(a), 0.6], [0.07, 0.07, 0.12], SPRAY);
    }
    return [1.05, 1.05, 1.6];
  }

  statue(node) {
    this.part(node, BOX, [0, 0, 0.15], [0.65, 0.65, 0.15], MARBLE, 'marble');
    this.part(node, BOX, [0, 0, 0.75], [0.48, 0.48, 0.45], MARBLE, 'marble');
    for (const dx of [-0.1, 0.1]) this.part(node, CYLINDER, [dx, 0, 1.5], [0.08, 0.08, 0.3], BRONZE, 'plaster');
    this.part(node, CYLINDER, [0, 0, 2.0], [0.19, 0.19, 0.25], BRONZE, 'plaster', { topRadius: 0.22 });
    this.part(node, BOX, [0, 0, 2.2], [0.3, 0.12, 0.06], BRONZE, 'plaster');
    this.part(node, CYLINDER, [-0.26, 0, 1.98], [0.055, 0.055, 0.22], BRONZE, 'plaster');
    this.part(node, CYLINDER, [0.26, 0, 2.45], [0.055, 0.055, 0.25], BRONZE, 'plaster');
    this.part(node, CYLINDER, [0.26, 0, 2.76], [0.09, 0.09, 0.07], GOLD, 'plaster', { topRadius: 0.12 });
    this.part(node, SPHERE, [0, 0, 2.42], [0.14, 0.14, 0.16], BRONZE, 'plaster');
    return [0.65, 0.65, 2.8];
  }

  tree(node) {
    this.part(node, CYLINDER, [0, 0, 0.9], [0.16, 0.16, 0.9], BARK, 'bark', { topRadius: 0.12 });
    for (const [dx, dy, z, r, color] of [[0, 0, 2.05, 0.85, LEAVES], [0.55, 0.25, 1.75, 0.55, LEAVES_DARK],
      [-0.45, -0.35, 1.8, 0.55, LEAVES], [-0.35, 0.5, 1.85, 0.5, LEAVES_DARK], [0.35, -0.5, 1.8, 0.5, LEAVES_DARK],
      [0.1, 0.1, 2.6, 0.5, LEAVES]]) {
      this.part(node, SPHERE, [dx, dy, z], [r, r, r * 0.9], color, 'grass');
    }
    return [0.6, 0.6, 2.8];
  }

  bench(node) {
    for (const dx of [-0.75, 0.75]) {
      this.part(node, BOX, [dx, -0.17, 0.21], [0.04, 0.04, 0.21], METAL);
      this.part(node, BOX, [dx, 0.16, 0.3], [0.04, 0.04, 0.3], METAL); // front leg, up to the armrest
      this.part(node, BOX, [dx, -0.26, 0.66], [0.04, 0.03, 0.26], METAL); // back post, a little above the backrest
      this.part(node, BOX, [dx, 0.0, 0.6], [0.035, 0.24, 0.03], METAL);
    }
    for (const dy of [-0.18, -0.06, 0.06, 0.18]) this.part(node, BOX, [0, dy, 0.45], [0.85, 0.05, 0.03], WOOD, 'wood');
    for (const z of [0.68, 0.84]) this.part(node, BOX, [0, -0.28, z], [0.85, 0.025, 0.06], WOOD, 'wood');
    return [0.85, 0.32, 0.9];
  }

  obelisk(node) {
    this.part(node, BOX, [0, 0, 0.1], [0.55, 0.55, 0.1], GRANITE, 'granite');
    this.part(node, BOX, [0, 0, 0.3], [0.42, 0.42, 0.1], GRANITE, 'granite');
    this.part(node, CYLINDER, [0, 0, 1.45], [0.32, 0.32, 1.05], GRANITE, 'granite',
      { segments: 4, startAngle: 45, topRadius: 0.22 });
    this.part(node, CYLINDER, [0, 0, 2.65], [0.22, 0.22, 0.15], GOLD, 'plaster',
      { segments: 4, startAngle: 45, topRadius: 0.0 });
    return [0.55, 0.55, 2.8];
  }

  lamp(node) {
    // Warm glow around its foot: easy to spot from above, where you only see its roof.
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({
      map: glowTexture(), color: srgb([1.0, 0.86, 0.45]), transparent: true, depthWrite: false, fog: false,
    }));
    pool.position.z = 0.03;
    node.add(pool);
    this.part(node, CYLINDER, [0, 0, 0.15], [0.16, 0.16, 0.15], METAL);
    this.part(node, CYLINDER, [0, 0, 1.25], [0.05, 0.05, 1.15], METAL);
    this.part(node, CYLINDER, [0, 0, 2.43], [0.12, 0.12, 0.03], METAL, null, { segments: 6 });
    const glass = this.part(node, CYLINDER, [0, 0, 2.6], [0.2, 0.2, 0.15], GLOW, null, { segments: 6, topRadius: 0.24 });
    glass.material = new THREE.MeshBasicMaterial({ color: srgb(GLOW), fog: false }); // glows: no light and shade
    this.part(node, CYLINDER, [0, 0, 2.83], [0.3, 0.3, 0.08], METAL, null, { segments: 6, topRadius: 0.0 });
    this.part(node, SPHERE, [0, 0, 2.94], [0.05, 0.05, 0.05], METAL);
    return [0.2, 0.2, 2.9];
  }

  planter(node) {
    this.part(node, CYLINDER, [0, 0, 0.3], [0.55, 0.55, 0.3], CLAY, 'plaster', { topRadius: 0.62 });
    this.part(node, CYLINDER, [0, 0, 0.31], [0.52, 0.52, 0.3], SOIL);
    this.part(node, SPHERE, [0, 0, 0.75], [0.45, 0.45, 0.32], LEAVES, 'grass');
    const colors = [RED, YELLOW, PURPLE];
    for (let i = 0; i < 9; i++) {
      const a = (i * 2 * Math.PI) / 9;
      this.part(node, SPHERE, [0.36 * Math.cos(a), 0.36 * Math.sin(a), 0.88 + 0.06 * (i % 2)], [0.12, 0.12, 0.1],
        colors[i % 3]);
    }
    this.part(node, SPHERE, [0, 0, 1.08], [0.14, 0.14, 0.1], RED);
    return [0.55, 0.55, 1.15];
  }

  // Practice landmarks

  well(node) {
    this.part(node, CYLINDER, [0, 0, 0.4], [0.7, 0.7, 0.4], STONE, 'stone', { segments: 20 });
    this.part(node, CYLINDER, [0, 0, 0.41], [0.55, 0.55, 0.4], WATER, null, { segments: 20 });
    for (const dx of [-0.62, 0.62]) this.part(node, BOX, [dx, 0, 1.2], [0.06, 0.06, 0.8], WOOD, 'wood');
    this.part(node, BOX, [0, 0, 1.75], [0.7, 0.04, 0.04], WOOD, 'wood');
    this.part(node, CYLINDER, [0, 0, 1.35], [0.12, 0.12, 0.13], WOOD, 'wood', { topRadius: 0.14 });
    this.part(node, CYLINDER, [0, 0, 2.25], [0.95, 0.95, 0.25], CLAY, 'plaster', { segments: 4, startAngle: 45, topRadius: 0.0 });
    return [0.75, 0.75, 2.5];
  }

  flag(node) {
    this.part(node, BOX, [0, 0, 0.12], [0.35, 0.35, 0.12], STONE, 'stone');
    this.part(node, CYLINDER, [0, 0, 1.4], [0.05, 0.05, 1.3], POLE, null, { topRadius: 0.035 });
    this.part(node, SPHERE, [0, 0, 2.75], [0.07, 0.07, 0.07], GOLD, 'plaster');
    this.part(node, BOX, [0.53, 0, 2.35], [0.5, 0.015, 0.3], CLOTH, 'plaster');
    return [0.35, 0.35, 2.8];
  }

  /** Player figure for the bird's-eye view: red dot with a white arrow (north = 0°) and the test pointer line. */
  makeMarker() {
    const node = new THREE.Group();
    this.root.add(node);
    // Drawn over everything (close to a wall the dot would otherwise vanish under the wall caps):
    // dot, then the pointer line, then the arrow.
    const onTop = (mesh, order) => {
      mesh.material = mesh.material.clone();
      mesh.material.depthTest = false;
      mesh.renderOrder = order;
      return mesh;
    };
    onTop(this.make(CYLINDER, [0, 0, 1.85], [0.4, 0.4, 0.05], [0.9, 0.15, 0.1], null, { parent: node, collide: false }), 10);
    const arrow = new THREE.Mesh(cylinderGeometry(0.3, 0.05, 1.0, { segments: 3, startAngle: 90 }),
      this.material([1, 1, 1], null));
    arrow.position.z = 1.9;
    arrow.scale.set(0.75, 1.1, 1);
    node.add(onTop(arrow, 12));
    const pointer = onTop(this.make(BOX, [0, 2.2, 1.88], [0.06, 1.8, 0.02], [1, 1, 1], null, { parent: node, collide: false }), 11);
    pointer.visible = false;
    this.pointer = pointer;
    node.visible = false;
    return node;
  }

  // ---------- Building blocks ----------

  material(color, name) {
    const key = `${color.join(',')}|${name}`;
    if (!this.materials.has(key)) {
      this.materials.set(key, new THREE.MeshStandardMaterial({
        color: srgb(color), map: name ? this.textures[name][0] : null, roughness: 1, metalness: 0,
      }));
    }
    return this.materials.get(key);
  }

  /** Centre `position`, half axes `size`. Cylinder: size = (radius, radius, half height). */
  make(shape, position, size, color, material = null, { collide = true, parent = null, cylinder = {} } = {}) {
    const meters = material ? this.textures[material][1] : 1.0;
    let geometry;
    const mesh = new THREE.Mesh();
    if (shape === BOX) {
      geometry = boxGeometry(size[0], size[1], size[2], meters, position);
      mesh.position.set(...position);
    } else if (shape === SPHERE) {
      geometry = sphereGeometry(size, meters);
      mesh.scale.set(...size);
      mesh.position.set(...position);
    } else {
      geometry = cylinderGeometry(size[0], 2 * size[2], meters, cylinder);
      mesh.position.set(position[0], position[1], position[2] - size[2]);
    }
    mesh.geometry = geometry;
    mesh.material = this.material(color, material);
    (parent ?? this.root).add(mesh);
    if (collide) {
      const k = shape === BOX ? 1.0 : 0.8; // round shapes slightly smaller: no getting stuck on corners
      const half = [size[0] * k, size[1] * k, size[2]];
      this.colliders.push({ lo: position.map((p, i) => p - half[i]), hi: position.map((p, i) => p + half[i]) });
    }
    return mesh;
  }

  slab(rect, grow, z0, z1, color, material, along = 0.0) {
    const [x0, y0, x1, y1] = rect;
    let [gx, gy] = x1 - x0 > y1 - y0 ? [along, grow] : [grow, along];
    if (Math.abs(x1 - x0 - (y1 - y0)) < 1e-6) gx = gy = grow;
    return this.make(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      [(x1 - x0) / 2 + gx, (y1 - y0) / 2 + gy, (z1 - z0) / 2], color, material,
      { collide: false, parent: this.wallsNode });
  }

  block(x, y, halfX, halfY, height) {
    this.colliders.push({ lo: [x - halfX, y - halfY, 0], hi: [x + halfX, y + halfY, height] });
  }

  setFog(on) {
    this.scene.fog = on ? this.fog : null; // the bird's-eye view: haze would make everything grey from above
  }
}

/** Desktop position (x, y, z) -> three.js world position. */
export function toThree(x, y, z, target = new THREE.Vector3()) {
  return target.set(x, z, -y);
}
