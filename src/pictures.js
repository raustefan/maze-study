// Pictures of the landmarks for the test questions, rendered at startup:
// each landmark alone on a lawn (no walls, so no hint where it stands).
// First person: from the front at eye level, a little from the side. Bird's-eye: straight from above, north up.
import * as THREE from 'three';

import { addHeadLight, BOX, LAWN } from './world.js';

const PICTURE_SIZE = 256;
const RENDER_SIZE = 512; // rendered larger and scaled down: smoother edges
const FOV = 30;
const ANGLE = 25;

/** {kind: data URL} for one view; set: world.mainSet or world.practiceSet. */
export function captureLandmarks(renderer, scene, world, topDown, set = world.mainSet) {
  const lawn = world.make(BOX, [0, 0, -0.25], [300, 300, 0.25], LAWN, 'grass', { collide: false });
  const sets = [world.mainSet, world.practiceSet].filter(Boolean);
  const hide = [world.wallsNode, world.markerNode, ...sets.flatMap((s) => [s.floor, s.outside])];
  const groups = sets.map((s) => s.group);
  const groupsVisible = groups.map((g) => g.visible);
  groups.forEach((g) => { g.visible = true; });
  const allNodes = sets.flatMap((s) => [...s.landmarkNodes.values()].map((l) => l.node));
  const wasVisible = hide.map((o) => o.visible);
  hide.forEach((o) => { o.visible = false; });
  const fog = scene.fog;
  if (topDown) world.setFog(false);

  const camera = topDown
    ? new THREE.OrthographicCamera(-1.8, 1.8, 1.8, -1.8, 1, 50) // the paved square (2.8 m) with a little lawn
    : new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);
  addHeadLight(camera);
  scene.add(camera);
  const target = new THREE.WebGLRenderTarget(RENDER_SIZE, RENDER_SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const pictures = {};
  try {
    for (const [kind, { node, height }] of set.landmarkNodes) {
      allNodes.forEach((other) => { other.visible = other === node; });
      const [x, y] = [node.position.x, node.position.y];
      if (topDown) {
        camera.position.set(x, 20, -y);
        camera.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
      } else {
        const size = Math.max(height, 1.8) * 1.35;
        const distance = size / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
        const a = node.rotation.z + (ANGLE * Math.PI) / 180; // in front of it (front = +y), a little to the side
        camera.position.set(x - Math.sin(a) * distance, height * 0.5 + 0.6, -(y + Math.cos(a) * distance));
        camera.lookAt(x, height * 0.45, -y);
      }
      world.sky.position.copy(camera.position);
      camera.updateMatrixWorld();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      pictures[kind] = readPicture(renderer, target);
    }
  } finally {
    renderer.setRenderTarget(null);
    allNodes.forEach((other) => { other.visible = true; });
    hide.forEach((o, i) => { o.visible = wasVisible[i]; });
    groups.forEach((g, i) => { g.visible = groupsVisible[i]; });
    scene.fog = fog;
    scene.remove(camera);
    world.root.remove(lawn);
    lawn.geometry.dispose();
    target.dispose();
  }
  return pictures;
}

function readPicture(renderer, target) {
  const pixels = new Uint8Array(RENDER_SIZE * RENDER_SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, RENDER_SIZE, RENDER_SIZE, pixels);
  const big = document.createElement('canvas');
  big.width = big.height = RENDER_SIZE;
  const ctx = big.getContext('2d');
  const image = ctx.createImageData(RENDER_SIZE, RENDER_SIZE);
  const row = RENDER_SIZE * 4;
  for (let r = 0; r < RENDER_SIZE; r++) { // WebGL rows start at the bottom
    image.data.set(pixels.subarray((RENDER_SIZE - 1 - r) * row, (RENDER_SIZE - r) * row), r * row);
  }
  ctx.putImageData(image, 0, 0);
  const small = document.createElement('canvas');
  small.width = small.height = PICTURE_SIZE;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(big, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
  return small.toDataURL('image/png');
}
