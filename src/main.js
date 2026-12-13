// Start screen, loading, renderer, input (pointer lock + keys), pause (only between trials), game loop.
import * as THREE from 'three';

import {
  BIRD, BIRD_CAMERA_HEIGHT, BIRD_VIEW_RADIUS, FIRST_PERSON, MODES, PARTICIPANT_PATTERN, PRACTICE, PRACTICE_LAYOUT,
  SKIP_KEY, START_HEADING, VIEW_DISTANCE,
} from './config.js';
import { checkStudyCode, sessionStamp } from './log.js';
import { checkLayout, Maze } from './maze.js';
import { captureLandmarks } from './pictures.js';
import { loadRoutes } from './plan.js';
import { Player } from './player.js';
import { PyRandom } from './rng.js';
import { Study } from './study.js';
import { Ui, VIEW_MASK_RADIUS } from './ui.js';
import { addHeadLight, loadTextures, World } from './world.js';

const params = new URLSearchParams(location.search);
const debug = location.hash.includes('debug');
const form = document.getElementById('start');
const errorText = document.getElementById('start-error');
document.getElementById('code').value = params.get('code') ?? '';
document.getElementById('participant').value = params.get('participant') ?? '';
if (debug && location.hash.includes('autostart')) queueMicrotask(() => form.requestSubmit()); // local smoke test

// Test mode: no participant ID or study code, nothing is uploaded.
const testButton = document.getElementById('test-mode');
testButton.addEventListener('click', async () => {
  if (form.querySelector('button').disabled) return; // a normal start is already loading
  testButton.disabled = true;
  form.querySelector('button').disabled = true;
  errorText.textContent = 'Loading the maze (test mode)…';
  try {
    await start({ participant: 'test', studyCode: '', test: true });
  } catch (error) {
    console.error(error);
    errorText.textContent = `This browser could not start the study (${error.message}). Please try a recent Chrome or Firefox.`;
    testButton.disabled = false;
    form.querySelector('button').disabled = false;
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const participant = document.getElementById('participant').value.trim();
  const studyCode = document.getElementById('code').value.trim();
  const button = form.querySelector('button');
  if (!PARTICIPANT_PATTERN.test(participant)) {
    errorText.textContent = 'The participant ID looks like P07 (a P and 2–3 digits).';
    return;
  }
  if (testButton.disabled) return; // a test run is already loading
  button.disabled = true;
  testButton.disabled = true;
  errorText.textContent = 'Checking…';
  const check = await checkStudyCode(studyCode);
  if (check === 'wrong' || (check === 'offline' && !debug)) {
    errorText.textContent = check === 'wrong' ? 'The study code is not right.'
      : 'The server can not be reached. Please check your internet connection and try again.';
    button.disabled = false;
    testButton.disabled = false;
    return;
  }
  errorText.textContent = 'Loading the maze…';
  try {
    await start({ participant, studyCode });
  } catch (error) {
    console.error(error);
    errorText.textContent = `This browser could not start the study (${error.message}). Please try a recent Chrome or Firefox.`;
    button.disabled = false;
    testButton.disabled = false;
  }
});

async function start({ participant, studyCode, test = false }) {
  const session = sessionStamp();
  // same ID -> same order; a test run gets a fresh order each time
  const rng = await PyRandom.fromString(test ? `test-${session}-${Math.random()}` : participant);
  const routes = loadRoutes(await (await fetch('data/routes.json')).json());

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const container = document.getElementById('game');
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const textures = await loadTextures(renderer);
  let practice = null;
  if (PRACTICE) {
    checkLayout(PRACTICE_LAYOUT);
    practice = new Maze(PRACTICE_LAYOUT);
  }
  const world = new World(scene, textures, routes, practice);

  const perspective = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, VIEW_DISTANCE); // near: depth precision
  perspective.rotation.order = 'YXZ';
  const bird = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, BIRD_CAMERA_HEIGHT + 5); // top-down, like a map
  bird.rotation.order = 'YXZ';
  addHeadLight(perspective);
  addHeadLight(bird);

  // Pictures first: the cameras (with their head lights) join the scene afterwards.
  const pictures = {};
  const practicePictures = {};
  for (const mode of MODES) {
    pictures[mode] = captureLandmarks(renderer, scene, world, mode === BIRD);
    if (practice) practicePictures[mode] = captureLandmarks(renderer, scene, world, mode === BIRD, world.practiceSet);
  }
  scene.add(perspective, bird);

  let study = null; // set below; the handlers check it

  // ---------- Input ----------
  const keys = new Set();
  let mouse = [0, 0];
  const input = {
    keys,
    takeMouse() {
      const m = mouse;
      mouse = [0, 0];
      return m;
    },
  };
  const canvas = renderer.domElement;
  const ui = new Ui();
  const view = { perspective, bird, marker: world.markerNode, pointer: world.pointer, aspect: () => innerWidth / innerHeight };
  const player = new Player(view, world.colliders, input, world.maze.start(), START_HEADING);

  const app = {
    world, routes, ui, player, pictures, practice, practicePictures, mode: FIRST_PERSON, paused: false, done: false,
    setTrial(mode, route) {
      world.setRoute(route);
      player.start = world.maze.start();
      app.mode = mode;
      const isBird = mode === BIRD;
      world.setFog(!isBird);
      ui.setBird(isBird);
      perspective.visible = !isBird; // the inactive camera's head light is off
      bird.visible = isBird;
      fitBird();
      player.setMode(isBird);
    },
    onDone() {
      app.done = true;
      document.exitPointerLock?.();
    },
  };

  function fitBird() {
    // The mask's view circle measures exactly BIRD_VIEW_RADIUS metres at any window size.
    const aspect = innerWidth / innerHeight;
    const across = (2 * BIRD_VIEW_RADIUS) / VIEW_MASK_RADIUS; // metres across the shorter side
    const w = across * Math.max(aspect, 1);
    const h = across / Math.min(aspect, 1);
    Object.assign(bird, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    bird.updateProjectionMatrix();
  }

  const pauseMenu = document.getElementById('pause');
  const relock = document.getElementById('relock');
  const locked = () => document.pointerLockElement === canvas;
  async function lock() {
    try {
      await canvas.requestPointerLock({ unadjustedMovement: true });
    } catch {
      try {
        await canvas.requestPointerLock(); // unadjustedMovement isn't supported everywhere
      } catch {
        // Chrome refuses right after leaving pointer lock: the next click tries again
      }
    }
  }
  function setPaused(paused) {
    app.paused = paused && !app.done;
    ui.show(pauseMenu, app.paused);
    ui.show(ui.hud, !app.paused);
    keys.clear();
    input.takeMouse();
  }
  // Pausing only between trials. Inside a trial (Esc, another window) the trial goes on: the mouse is
  // captured again with the next click, and the event is logged.
  const inTrial = () => study?.inTrial;
  document.addEventListener('pointerlockchange', () => {
    ui.show(relock, !locked() && !app.done && inTrial());
    if (locked() || app.done) return;
    if (inTrial()) {
      keys.clear();
      study.event('mouse_released');
    } else setPaused(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || app.done) return;
    if (inTrial()) {
      keys.clear();
      study.event('tab_hidden');
    } else setPaused(true);
  });
  window.addEventListener('blur', () => keys.clear());
  document.getElementById('continue').addEventListener('click', async () => {
    await lock();
    if (locked()) setPaused(false);
  });
  document.getElementById('quit').addEventListener('click', () => {
    if (!confirm(test ? 'Really end the test run now?' : 'Really end the study now? What you have done so far is saved.')) return;
    setPaused(false);
    study.finish(true);
  });

  document.addEventListener('mousemove', (e) => {
    if (!locked() || app.paused) return;
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // browser glitch when locking
    mouse[0] += e.movementX;
    mouse[1] += e.movementY;
  });
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || app.done || app.paused || !study) return;
    if (!locked()) {
      lock();
      return;
    }
    study.click();
  });
  document.getElementById('screen').addEventListener('click', () => {
    // On a screen the click itself continues; it also captures the mouse for the next phase.
    if (!locked() && !app.done && !app.paused) {
      lock().then(() => { if (locked()) study.click(); });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (app.done || !study) return;
    if (e.code === SKIP_KEY) {
      e.preventDefault();
      study.skip();
      return;
    }
    if (app.paused) return;
    if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') study.confirm();
    if (e.code === 'KeyR') study.backToStart();
  });
  document.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    fitBird();
    player.placeCamera();
  });
  window.addEventListener('beforeunload', (e) => {
    if (!app.done && !test) e.preventDefault(); // "Leave site?" – the last trial may not be saved yet
  });

  // ---------- Go ----------
  form.hidden = true;
  testButton.hidden = true;
  ui.show(document.getElementById('test-badge'), test);
  app.setTrial(FIRST_PERSON, routes.keys().next().value);
  study = new Study(app, { participant, session, studyCode, rng, debug, test });
  ui.show(ui.hud);
  if (debug) window.study = study; // for checks in the browser console
  await lock(); // still inside the click on Start

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!app.paused && !study.blocking) player.update(dt);
    study.update(dt);
    const camera = app.mode === BIRD ? bird : perspective;
    world.sky.position.copy(perspective.position);
    renderer.render(scene, camera);
  });
}
