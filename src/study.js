// Study flow (within-subject): first a practice in a small maze (not saved), then
// 6 trials = 3 routes x 2 views in random order.
// Every trial: free exploration (learning), then the pointing test (turning only, no walking).
// Data: path, pointing and meta CSVs, uploaded after every trial.
import {
  BIRD, CONTACT, EXTRA_LEARNING_TIME, LEARNING_REQUIRED, LOG_INTERVAL, PRACTICE, PRACTICE_EXTRA_TIME, PRACTICE_HEADING,
  PRACTICE_MODES, PRACTICE_ROUTE,
} from './config.js';
import { CsvLog, download, environment, FrameStats, int, META_COLUMNS, PATH_COLUMNS, POINTING_COLUMNS, Uploader } from './log.js';
import { bearing, compass, NAMES } from './maze.js';
import { planTest, planTrials } from './plan.js';
import { pmod } from './rng.js';

const SCREEN_DELAY = 0.8; // s, clicks on a new screen are ignored this long
const SAVED_PAUSE = 0.6;  // s after an answer before the next question
const FEEDBACK_PAUSE = 2.5; // s, practice: how long the feedback on an answer is shown
const WELL_DONE = 20;      // degrees, practice: an answer this close counts as good
const GREEN = '#59d98e';
const GOLD = '#ffcc33';
const VIEW_NAMES = { [BIRD]: "Bird's-eye view" };

export class Study {
  /** app: {player, world, routes, ui, pictures, practice, practicePictures, setTrial(mode, route), mode, paused,
   * onDone()} */
  constructor(app, { participant, session, studyCode, rng, debug, test = false }) {
    Object.assign(this, { app, participant, session, debug, rng, test }); // test: nothing is uploaded
    this.player = app.player;
    this.ui = app.ui;
    this.pictures = app.pictures; // mode -> {kind: url}
    this.trials = planTrials(rng, [...app.routes.keys()]);
    this.trialIndex = -1;
    this.points = [];
    this.cells = [];
    this.visited = new Set();
    this.time = 0;
    this.nextLog = 0;
    this.phase = 'break'; // break (screens between trials) | learning | test | done
    this.practicing = false;
    this.practiceIndex = -1;
    this.pointIndex = -1;
    this.question = null;
    this.targets = [];
    this.answerTime = 0;
    this.extraLeft = null;
    this.questionCount = 0;
    this.cooldown = 0;
    this.screenAction = null;
    this.frames = new FrameStats();

    this.answers = new CsvLog(POINTING_COLUMNS);
    this.path = new CsvLog(PATH_COLUMNS);
    this.meta = new CsvLog(META_COLUMNS);
    this.uploader = new Uploader({ studyCode, participant, session,
      files: { pointing: this.answers, path: this.path, meta: this.meta } });
    console.info('Trial order:', this.trials.map(([m, r]) => `${m} route ${r}`).join(', '));
    if (PRACTICE && app.practice && PRACTICE_MODES.length) this.nextPractice();
    else this.nextTrial();
  }

  get maze() { return this.app.world.maze; }

  get bird() { return this.app.mode === BIRD; }

  get trial() { return this.trials[this.trialIndex]; }

  /** Inside a trial or the practice (also on the screens between test places): no pausing there. */
  get inTrial() { return this.phase === 'learning' || this.phase === 'test'; }

  get currentPictures() { return (this.practicing ? this.app.practicePictures : this.pictures)[this.app.mode]; }

  get blocking() { return this.screenAction !== null || this.phase === 'done'; }

  // ---------- Screens ----------

  showScreen(text, action, options = {}) {
    this.ui.showScreen(text, options);
    this.screenAction = action;
    this.cooldown = SCREEN_DELAY;
  }

  closeScreen() {
    const action = this.screenAction;
    this.screenAction = null;
    this.ui.hideScreen();
    this.player.input.takeMouse();
    action();
  }

  // ---------- Input (called by main.js) ----------

  click() {
    if (this.app.paused || this.cooldown > 0) return;
    if (this.screenAction) this.closeScreen();
    else if (this.phase === 'test' && this.question) this.answer();
  }

  confirm() {
    if (this.app.paused || this.cooldown > 0) return;
    if (this.screenAction) this.closeScreen();
    else if (this.phase === 'learning' && this.extraLeft !== null) {
      this.event('skip_extra_time');
      this.startTestIntro();
    }
  }

  /** Experimenter (#debug in the URL only): end the learning phase or skip the current question. */
  skip() {
    if (!this.debug || this.app.paused || this.screenAction) return;
    if (this.phase === 'learning') {
      this.event('skip_learning');
      this.startTestIntro();
    } else if (this.phase === 'test' && this.question) this.answer(true);
  }

  backToStart() {
    if (this.phase === 'learning' && !this.app.paused && !this.screenAction) {
      this.player.reset();
      this.event('back_to_start');
    }
  }

  // ---------- Learning phase ----------

  get explored() { return this.cells.length ? this.visited.size / this.cells.length : 0; }

  get extraTime() { return this.practicing ? PRACTICE_EXTRA_TIME : EXTRA_LEARNING_TIME; }

  get title() {
    if (!this.practicing) return `Trial ${this.trialIndex + 1} of ${this.trials.length}`;
    return PRACTICE_MODES.length > 1 ? `Practice ${this.practiceIndex + 1} of ${PRACTICE_MODES.length}` : 'Practice';
  }

  showLearningScreen(intro) {
    const mode = this.app.mode;
    const view = VIEW_NAMES[mode] ?? 'First-person view';
    const move = mode === BIRD ? 'with W A S D' : 'with W A S D and look around with the mouse';
    const t = this.extraTime;
    const more = t >= 60 ? `${t / 60} more minute${t !== 60 ? 's' : ''}` : `${t} more seconds`;
    this.showScreen(
      `${this.title} – ${view}\n\n${intro}`
      + `Learning phase: explore the maze. Move ${move}.\n\nRemember well where these landmarks are:`,
      () => this.startLearning(),
      {
        pictures: Object.values(this.currentPictures),
        below: 'The circle in the top right corner fills up as you explore the maze. '
          + `Once it is full, you have ${more} to keep exploring, `
          + 'then the test starts by itself. You can also start it earlier with Enter.\n\n'
          + 'During a trial you can not pause: please take breaks only between the trials.\n\nClick to start.',
      },
    );
  }

  // ---------- Practice: a small maze with two landmarks, one test place; nothing is saved ----------

  nextPractice() {
    this.practiceIndex++;
    if (this.practiceIndex >= PRACTICE_MODES.length) return this.endPractice();
    this.practicing = true;
    this.phase = 'break';
    this.app.setTrial(PRACTICE_MODES[this.practiceIndex], PRACTICE_ROUTE);
    const maze = this.maze;
    this.points = maze.testPoints().map(([number, position]) => ({
      number, position, heading: PRACTICE_HEADING, targets: maze.landmarks().map(([kind, pos]) => [kind, pos]), near: [],
    }));
    this.pointIndex = -1;
    this.showLearningScreen(this.practiceIndex === 0
      ? 'Before the study starts, a short practice in a small maze with two landmarks. It works just like the real '
        + 'trials, so you can get to know the task and check that everything works. The practice is not saved.\n\n'
      : '');
  }

  endPractice() {
    this.practicing = false;
    this.phase = 'break';
    this.player.setPointing(false);
    this.time = 0;
    this.nextLog = 0;
    this.showScreen(
      'Practice done!\n\nIf you could walk, look around and point, everything works. '
      + `If something did not work, please tell ${CONTACT} before you go on.\n\n`
      + `Now the study starts: ${this.trials.length} trials. Click to start.`,
      () => this.nextTrial(),
    );
  }

  // ---------- Trials ----------

  nextTrial() {
    if (this.trialIndex >= 0) this.endTrial();
    this.phase = 'break';
    this.trialIndex++;
    if (this.trialIndex >= this.trials.length) return this.finish();
    const [mode, route] = this.trial;
    this.app.setTrial(mode, route);
    this.points = planTest(this.app.routes.get(route), this.rng);
    this.pointIndex = -1;
    this.showLearningScreen('');
  }

  startLearning() {
    this.phase = 'learning';
    this.cells = this.maze.cells();
    this.visited = new Set();
    this.extraLeft = null;
    this.player.setPointing(false);
    this.player.reset();
    this.frames.reset();
    this.ui.setProgress(0, GREEN);
    this.ui.show(this.ui.progressBox);
    this.ui.setStatus('');
    this.ui.show(this.ui.status);
    this.ui.setHelp(`WASD: move | Shift: run\n${this.bird ? '' : 'Mouse: look around | '}R: back to start`);
    this.event('start_learning');
  }

  updateLearning(dt) {
    for (const i of this.maze.seenCells([this.player.pos[0], this.player.pos[1]], this.cells)) this.visited.add(i);
    const complete = this.explored >= LEARNING_REQUIRED;
    this.ui.setProgress(this.explored / LEARNING_REQUIRED, complete ? GOLD : GREEN);
    if (!complete) return;
    if (this.extraLeft === null) {
      this.event('learning_complete');
      this.extraLeft = this.extraTime;
    }
    this.extraLeft -= dt;
    if (this.extraLeft <= 0) {
      this.event('extra_time_over');
      this.startTestIntro();
      return;
    }
    const left = Math.floor(this.extraLeft + 0.999);
    this.ui.setStatus(`Everything explored!\nKeep exploring: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}\n`
      + 'Enter: start the test now');
  }

  // ---------- Test phase ----------

  startTestIntro() {
    this.phase = 'test';
    this.extraLeft = null;
    this.ui.show(this.ui.progressBox, false);
    this.ui.show(this.ui.status, false);
    const turn = this.bird ? 'Turn the arrow with the mouse' : 'Turn with the mouse';
    const look = this.bird ? 'look at the map around you' : 'look around with the mouse';
    this.showScreen(
      `${this.title} – Test phase\n\n`
      + `You will now be taken to ${this.points.length > 1 ? 'different places' : 'a place'} in this maze. `
      + `There you can not walk, only ${look} to find out where you are.\n\n`
      + `Then you will see a picture of a landmark. ${turn} to face exactly towards it `
      + '(in a straight line, through the walls) and click.'
      + (this.practicing ? ' In the practice you are told how close you were.' : '') + '\n\nClick to start.',
      () => this.nextPoint(),
    );
  }

  nextPoint() {
    this.pointIndex++;
    if (this.pointIndex >= this.points.length) return this.practicing ? this.nextPractice() : this.nextTrial();
    this.player.setPointing(false);
    this.showScreen(`Place ${this.pointIndex + 1} of ${this.points.length}\n\nClick to go there.`, () => this.enterPoint());
  }

  enterPoint() {
    const { number, position, heading, targets } = this.points[this.pointIndex];
    this.player.teleport(position, heading);
    this.player.setPointing(true); // turning only
    this.ui.setHelp(`${this.bird ? 'Mouse: turn the arrow' : 'Mouse: look around'} | Click: confirm direction`);
    this.targets = [...targets];
    this.event(`teleport_point_${number}`);
    this.ask();
  }

  ask() {
    if (this.phase !== 'test') return;
    if (!this.targets.length) {
      this.question = null;
      return this.nextPoint();
    }
    this.question = this.targets.shift();
    this.answerTime = 0;
    const turn = this.bird ? 'Turn the arrow towards this landmark' : 'Turn towards this landmark';
    this.ui.showPicture(this.currentPictures[this.question[0]]);
    this.ui.setPrompt(`${turn} and click.`);
    this.ui.show(this.ui.prompt);
  }

  answer(skipped = false) {
    if (this.practicing) return this.answerPractice(skipped);
    const { number, heading: startHeading, near } = this.points[this.pointIndex];
    const [kind, target] = this.question;
    const [mode, route] = this.trial;
    const [x, y] = this.player.pos;
    const correct = bearing([x, y], target);
    let pointed = '';
    let error = '';
    let absError = '';
    if (!skipped) {
      pointed = compass(this.player.heading);
      error = pmod(pointed - correct + 180, 360) - 180; // + = pointed too far clockwise
      absError = Math.abs(error);
    }
    this.questionCount++;
    this.answers.write(this.participant, int(this.trialIndex + 1), mode, int(route), int(this.questionCount), int(number),
      kind, NAMES[kind], compass(startHeading), x, y, pointed, correct, error, absError, this.answerTime, near.join('|'));
    this.event(`${skipped ? 'skip' : 'answer'}_${kind}`);
    this.question = null;
    this.ui.show(this.ui.picture, false);
    this.ui.setPrompt('Saved');
    this.cooldown = SAVED_PAUSE;
    setTimeout(() => this.ask(), SAVED_PAUSE * 1000);
  }

  /** Practice: nothing is saved; feedback how close the answer was. */
  answerPractice(skipped) {
    const [kind, target] = this.question;
    const error = pmod(compass(this.player.heading) - bearing(this.player.pos, target) + 180, 360) - 180;
    const off = Math.round(Math.abs(error));
    this.question = null;
    this.ui.show(this.ui.picture, false);
    let text = 'Skipped';
    if (!skipped && off <= WELL_DONE) text = `Well done: only ${off}° off.`;
    else if (!skipped) text = `${off}° off: the ${NAMES[kind]} is further to the ${error > 0 ? 'left' : 'right'}.`;
    this.ui.setPrompt(text);
    this.cooldown = FEEDBACK_PAUSE;
    setTimeout(() => this.ask(), FEEDBACK_PAUSE * 1000);
  }

  /** After every trial: one meta row, then save everything written so far. */
  endTrial() {
    const [mode, route] = this.trial;
    const { mean, low, frames } = this.frames.summary();
    const env = environment();
    this.meta.write(this.participant, this.session, int(this.trialIndex + 1), mode, int(route), mean, low, int(frames),
      int(innerWidth), int(innerHeight), int(screen.width), int(screen.height), devicePixelRatio, env.pointer,
      env.browser, env.os);
    if (!this.test) this.uploader.uploadAll();
  }

  finish(quit = false) {
    if (this.phase === 'done') return;
    if (quit && this.trialIndex >= 0 && this.trialIndex < this.trials.length) this.endTrial(); // meta row of the unfinished trial
    this.phase = 'done';
    this.player.setPointing(false);
    this.event(quit ? 'quit' : 'end');
    this.ui.setHelp('');
    this.ui.show(this.ui.progressBox, false);
    this.ui.show(this.ui.status, false);
    const state = document.createElement('p');
    state.textContent = this.test ? 'Test mode – nothing was saved.' : 'Saving your data…';
    this.showScreen(quit ? 'You ended the study early – thank you!' : 'Done – thank you very much!', () => {},
      { extra: [state] });
    this.screenAction = null; // the screen stays
    this.app.onDone();
    if (!this.test) this.saveFinal(state);
  }

  async saveFinal(state) {
    const ok = await this.uploader.uploadAll();
    if (ok && this.uploader.complete) {
      state.className = 'ok';
      state.textContent = 'Data saved ✓\n\nYou can close this tab now.';
      return;
    }
    state.className = 'error';
    state.textContent = 'Your data could not be uploaded. Please download the files below and send them to '
      + `${CONTACT}. Please keep this tab open until you have downloaded them.`;
    const retry = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Try uploading again' });
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      if ((await this.uploader.uploadAll()) && this.uploader.complete) {
        state.className = 'ok';
        state.textContent = 'Data saved ✓\n\nYou can close this tab now.';
        retry.remove();
      }
      retry.disabled = false;
    });
    const buttons = Object.entries(this.uploader.files).map(([kind, log]) => {
      const b = Object.assign(document.createElement('button'), {
        type: 'button', className: 'secondary', textContent: `Download ${this.uploader.fileName(kind)}`,
      });
      b.addEventListener('click', () => download(this.uploader.fileName(kind), log.text()));
      return b;
    });
    this.ui.screenExtra.append(retry, ...buttons);
  }

  // ---------- Every frame ----------

  update(dt) {
    if (this.app.paused) return;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.blocking || (this.phase !== 'learning' && this.phase !== 'test')) return;
    this.frames.add(dt);
    this.time += dt;
    this.answerTime += dt;
    if (this.phase === 'learning') this.updateLearning(dt);
    if (this.time >= this.nextLog) {
      this.nextLog = this.time + LOG_INTERVAL;
      this.logPosition('');
    }
  }

  event(name) { this.logPosition(name); }

  logPosition(event) {
    if (this.trialIndex < 0) return;
    const index = Math.min(this.trialIndex, this.trials.length - 1); // "end" comes after the last trial
    const [mode, route] = this.trials[index];
    const point = this.phase === 'test' && this.pointIndex >= 0 && this.pointIndex < this.points.length
      ? int(this.points[this.pointIndex].number) : '';
    this.path.write(this.participant, int(index + 1), mode, int(route), this.time, this.phase, point,
      this.player.pos[0], this.player.pos[1], compass(this.player.heading), this.explored, event);
  }
}
