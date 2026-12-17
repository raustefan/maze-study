// Intro (intro.js), loading, renderer, input (pointer lock + keys), pause (only between trials), game loop.
import * as THREE from 'three';

import {
  BIRD, BIRD_CAMERA_HEIGHT, BIRD_VIEW_RADIUS, FIRST_PERSON, MODES, PRACTICE, PRACTICE_LAYOUT, SKIP_KEY,
  START_HEADING, VIEW_DISTANCE,
} from './config.js';
import { t } from './i18n.js';
import { message, runIntro } from './intro.js';
import {
  checkStudyCode, CsvLog, DEBRIEF_COLUMNS, META_COLUMNS, PATH_COLUMNS, POINTING_COLUMNS, QUESTIONNAIRE_COLUMNS,
  sessionStamp, Uploader,
} from './log.js';
import { checkLayout, Maze } from './maze.js';
import { captureLandmarks } from './pictures.js';
import { Arranger, loadMaze } from './plan.js';
import { Player } from './player.js';
import { PyRandom } from './rng.js';
import { Study } from './study.js';
import { Ui, VIEW_MASK_RADIUS } from './ui.js';
import { addHeadLight, loadTextures, World } from './world.js';

const params = new URLSearchParams(location.search);
const debug = location.hash.includes('debug');
const testButton = document.getElementById('test-mode');
let starting = false;

/** CSV logs and uploader of one session. test: nothing is uploaded. */
function recorderFor(participant, studyCode, test = false) {
  const session = sessionStamp();
  const logs = {
    pointing: new CsvLog(POINTING_COLUMNS), path: new CsvLog(PATH_COLUMNS), meta: new CsvLog(META_COLUMNS),
    questionnaire: new CsvLog(QUESTIONNAIRE_COLUMNS), debrief: new CsvLog(DEBRIEF_COLUMNS),
  };
  const uploader = new Uploader({ studyCode, participant, session, files: logs });
  return {
    participant, session, logs, uploader,
    upload: () => (test ? Promise.resolve(true) : uploader.uploadAll()),
    withdraw: () => (test ? Promise.resolve(true) : uploader.withdraw()),
  };
}

async function launch(recorder, test) {
  starting = true;
  testButton.hidden = true;
  message(t('loading'));
  try {
    await start({ recorder, test });
  } catch (error) {
    console.error(error);
    message(t('cantStart', error.message));
  }
}

// Test mode: straight into the game in the chosen language (English before a choice), nothing is uploaded.
testButton.addEventListener('click', () => {
  if (!starting) launch(recorderFor('test', '', true), true);
});

async function checkCode(code) {
  const check = await checkStudyCode(code);
  return check === 'offline' && debug ? 'ok' : check; // local development without the server
}

if (debug && location.hash.includes('autostart')) { // local smoke test: no intro
  launch(recorderFor(params.get('participant') ?? 'pilot', params.get('code') ?? ''), false);
} else {
  runIntro({ studyCode: params.get('code'), checkCode, recorderFor }).then((recorder) => {
    if (!starting) launch(recorder, false);
  });
}

async function start({ recorder, test = false }) {
  // same ID -> same order; a test run gets a fresh order each time
  const rng = await PyRandom.fromString(test ? `test-${recorder.session}-${Math.random()}` : recorder.participant);
  const arranger = new Arranger(loadMaze(await (await fetch('data/maze.json')).json()));
  const first = arranger.arrange(new PyRandom(0)); // until the first trial (and for the landmark pictures)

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
  const world = new World(scene, textures, first, practice);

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
    world, arranger, ui, player, pictures, practice, practicePictures, mode: FIRST_PERSON, paused: false, done: false,
    /** maze: an arrangement from arranger.arrange(), or the practice maze. */
    setTrial(mode, maze) {
      world.setMaze(maze);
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
    releaseMouse() {
      keys.clear();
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
  const inForm = () => study?.form; // the debrief questions: the mouse is free on purpose
  document.addEventListener('pointerlockchange', () => {
    ui.show(relock, !locked() && !app.done && inTrial());
    if (locked() || app.done || inForm()) return;
    if (inTrial()) {
      keys.clear();
      study.event('mouse_released');
    } else setPaused(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || app.done || inForm()) return;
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
  // Quit: keep the data so far, or withdraw (everything is deleted, consent form included).
  const quitChoice = document.getElementById('quit-choice');
  const pauseButtons = [document.getElementById('continue'), document.getElementById('quit')];
  const showQuitChoice = (show) => {
    ui.show(quitChoice, show);
    pauseButtons.forEach((b) => ui.show(b, !show));
  };
  document.getElementById('quit').addEventListener('click', () => showQuitChoice(true));
  document.getElementById('quit-back').addEventListener('click', () => showQuitChoice(false));
  for (const [id, withdraw] of [['quit-keep', false], ['quit-withdraw', true]]) {
    document.getElementById(id).addEventListener('click', () => {
      showQuitChoice(false);
      setPaused(false);
      study.finish(true, withdraw);
    });
  }

  document.addEventListener('mousemove', (e) => {
    if (!locked() || app.paused) return;
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // browser glitch when locking
    mouse[0] += e.movementX;
    mouse[1] += e.movementY;
  });
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || app.done || app.paused || !study || inForm()) return;
    if (!locked()) {
      lock();
      return;
    }
    study.click();
  });
  document.getElementById('screen').addEventListener('click', () => {
    // On a screen the click itself continues; it also captures the mouse for the next phase.
    if (!locked() && !app.done && !app.paused && !inForm()) {
      lock().then(() => { if (locked()) study.click(); });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (app.done || !study || inForm()) return;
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
    const digit = /^(Digit|Numpad)([1-7])$/.exec(e.code);
    if (digit) study.rate(Number(digit[2])); // certainty after each answer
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
  document.getElementById('intro').hidden = true;
  testButton.hidden = true;
  const badge = document.getElementById('test-badge');
  badge.textContent = t('testBadge');
  ui.show(badge, test);
  document.querySelector('#pause h2').textContent = t('paused');
  document.getElementById('continue').textContent = t('resume');
  document.getElementById('quit').textContent = t('quit');
  document.getElementById('quit-text').textContent = t('quitText');
  document.getElementById('quit-keep').textContent = t('quitKeep');
  document.getElementById('quit-withdraw').textContent = t('quitWithdraw');
  document.getElementById('quit-back').textContent = t('back');
  relock.textContent = t('relock');
  app.setTrial(FIRST_PERSON, first);
  study = new Study(app, { recorder, rng, debug, test });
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
