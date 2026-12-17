// Study flow (within-subject): first a practice in a small maze (not saved), then
// 6 trials = 2 views x 3 in random order, all in the same maze. The fixed landmarks stay in place; the moving ones
// stand somewhere else in every trial (plan.js), and only they are asked.
// Every trial: free exploration (learning), then the pointing test (turning only, no walking), then the debrief
// questions. Data: path, pointing, meta and debrief CSVs, uploaded after every trial (the questionnaire and the
// consent form were uploaded before, see intro.js).
import {
  BIRD, EXTRA_LEARNING_TIME, LEARNING_REQUIRED, LOG_INTERVAL, PRACTICE, PRACTICE_EXTRA_TIME, PRACTICE_HEADING,
  PRACTICE_MODES,
} from './config.js';
import { language, t } from './i18n.js';
import { debriefForm, el } from './intro.js';
import { download, environment, FrameStats, int } from './log.js';
import { bearing, compass, NAMES } from './maze.js';
import { planTest, planTrials } from './plan.js';
import { DEBRIEF } from './questionnaire.js';
import { pmod } from './rng.js';

const SCREEN_DELAY = 0.8; // s, clicks on a new screen are ignored this long
const SAVED_PAUSE = 0.6;  // s after an answer before the next question
const FEEDBACK_PAUSE = 2.5; // s, practice: how long the feedback on an answer is shown
const WELL_DONE = 20;      // degrees, practice: an answer this close counts as good
const GREEN = '#59d98e';
const GOLD = '#ffcc33';

export class Study {
  /** app: {player, world, arranger, ui, pictures, practice, practicePictures, setTrial(mode, maze), mode, paused,
   * onDone()} */
  /** recorder: {participant, session, logs, uploader} from main.js. test: nothing is uploaded. */
  constructor(app, { recorder, rng, debug, test = false }) {
    const { participant, session } = recorder;
    Object.assign(this, { app, participant, session, debug, rng, test });
    this.player = app.player;
    this.ui = app.ui;
    this.pictures = app.pictures; // mode -> {kind: url}
    this.trials = planTrials(rng); // [mode, ...]
    this.trialMaze = null; // this trial's landmark arrangement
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
    this.answerTime = 0; // s since the landmark picture appeared
    this.pointTime = 0;  // s since arriving at the test place
    this.certainty = null; // waiting for the 1-7 rating: {done, time}
    this.extraLeft = null;
    this.questionCount = 0;
    this.cooldown = 0;
    this.screenAction = null;
    this.frames = new FrameStats();

    this.form = false; // the debrief questions are open: the mouse is free, the keys are for typing
    this.answers = recorder.logs.pointing;
    this.path = recorder.logs.path;
    this.meta = recorder.logs.meta;
    this.debrief = recorder.logs.debrief;
    this.uploader = recorder.uploader;
    console.info('Trial order:', this.trials.join(', '));
    if (PRACTICE && app.practice && PRACTICE_MODES.length) this.nextPractice();
    else this.nextTrial();
  }

  get maze() { return this.app.world.maze; }

  get bird() { return this.app.mode === BIRD; }

  get trial() { return this.trials[this.trialIndex]; }

  /** Inside a trial or the practice (also on the screens between test places): no pausing there. */
  get inTrial() { return this.phase === 'learning' || this.phase === 'test'; }

  get currentPictures() { return (this.practicing ? this.app.practicePictures : this.pictures)[this.app.mode]; }

  get blocking() { return this.screenAction !== null || this.form || this.phase === 'done'; }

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
    } else if (this.certainty) this.rate(null);
    else if (this.phase === 'test' && this.question) this.answer(true);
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
    if (!this.practicing) return t('trial', this.trialIndex + 1, this.trials.length);
    return PRACTICE_MODES.length > 1 ? t('practiceOf', this.practiceIndex + 1, PRACTICE_MODES.length) : t('practice');
  }

  showLearningScreen(intro) {
    const mode = this.app.mode;
    const view = mode === BIRD ? t('birdView') : t('firstPerson');
    const move = mode === BIRD ? t('moveBird') : t('moveFirst');
    this.showScreen(
      `${intro}${this.title} – ${view}\n\n${t('learningText', move)}`,
      () => this.startLearning(),
      { pictures: Object.values(this.currentPictures), below: t('learningBelow', t('moreTime', this.extraTime)) },
    );
  }

  // ---------- Practice: a small maze with two landmarks, one test place; nothing is saved ----------

  nextPractice() {
    this.practiceIndex++;
    if (this.practiceIndex >= PRACTICE_MODES.length) return this.endPractice();
    this.practicing = true;
    this.phase = 'break';
    this.app.setTrial(PRACTICE_MODES[this.practiceIndex], this.app.practice);
    const maze = this.maze;
    this.points = maze.testPoints().map(([number, position]) => ({
      number, position, heading: PRACTICE_HEADING, targets: maze.landmarks().map(([kind, pos]) => [kind, pos]), near: [],
    }));
    this.pointIndex = -1;
    this.showLearningScreen(this.practiceIndex === 0 ? t('practiceIntro') : '');
  }

  endPractice() {
    this.practicing = false;
    this.phase = 'break';
    this.player.setPointing(false);
    this.time = 0;
    this.nextLog = 0;
    this.showScreen(t('practiceDone', t('contact'), this.trials.length), () => this.nextTrial());
  }

  // ---------- Trials ----------

  nextTrial() {
    this.phase = 'break';
    this.trialIndex++;
    if (this.trialIndex >= this.trials.length) return this.finish();
    this.trialMaze = this.app.arranger.arrange(this.rng);
    this.app.setTrial(this.trial, this.trialMaze);
    this.points = planTest(this.trialMaze, this.rng);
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
    this.ui.setHelp(t('help', this.bird));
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
    this.ui.setStatus(t('explored', left));
  }

  // ---------- Test phase ----------

  startTestIntro() {
    this.phase = 'test';
    this.extraLeft = null;
    this.ui.show(this.ui.progressBox, false);
    this.ui.show(this.ui.status, false);
    this.showScreen(`${t('testTitle', this.title)}\n\n${t('testText', this.bird, this.points.length > 1, this.practicing)}`,
      () => this.nextPoint());
  }

  nextPoint() {
    this.pointIndex++;
    if (this.pointIndex >= this.points.length) {
      if (this.practicing) return this.nextPractice();
      this.endTrial();
      return this.askDebrief();
    }
    this.player.setPointing(false);
    this.showScreen(t('place', this.pointIndex + 1, this.points.length), () => this.enterPoint());
  }

  enterPoint() {
    const { number, position, heading, targets } = this.points[this.pointIndex];
    this.player.teleport(position, heading);
    this.player.setPointing(true); // turning only
    this.ui.setHelp(t('pointHelp', this.bird));
    this.targets = [...targets];
    this.pointTime = 0;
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
    this.ui.showPicture(this.currentPictures[this.question[0]]);
    this.ui.setPrompt(t('pointPrompt', this.bird));
    this.ui.show(this.ui.prompt);
  }

  answer(skipped = false) {
    if (this.practicing) return this.answerPractice(skipped);
    const { number, heading: startHeading, near } = this.points[this.pointIndex];
    const [kind, target] = this.question;
    const mode = this.trial;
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
    const row = [this.participant, int(this.trialIndex + 1), mode, int(this.questionCount), int(number), kind,
      NAMES[kind], target[0], target[1], compass(startHeading), x, y, pointed, correct, error, absError,
      this.answerTime, this.pointTime];
    this.event(`${skipped ? 'skip' : 'answer'}_${kind}`);
    this.question = null;
    this.ui.show(this.ui.picture, false);
    const save = (certainty, certaintyTime) => {
      this.answers.write(...row, certainty, certaintyTime, near.join('|'));
      this.ui.setPrompt(t('saved'));
      this.cooldown = SAVED_PAUSE;
      setTimeout(() => this.ask(), SAVED_PAUSE * 1000);
    };
    if (skipped) save('', '');
    else this.askCertainty(save);
  }

  /** Practice: nothing is saved; the certainty question, then feedback how close the answer was. */
  answerPractice(skipped) {
    const [kind, target] = this.question;
    const error = pmod(compass(this.player.heading) - bearing(this.player.pos, target) + 180, 360) - 180;
    const off = Math.round(Math.abs(error));
    this.question = null;
    this.ui.show(this.ui.picture, false);
    const feedback = () => {
      let text = t('skipped');
      if (!skipped && off <= WELL_DONE) text = t('wellDone', off);
      else if (!skipped) text = t('furtherTo', off, t('landmarks')[kind], error > 0);
      this.ui.setPrompt(text);
      this.cooldown = FEEDBACK_PAUSE;
      setTimeout(() => this.ask(), FEEDBACK_PAUSE * 1000);
    };
    if (skipped) feedback();
    else this.askCertainty(feedback);
  }

  /** After every answer: how sure? 1-7 with the number keys (the mouse stays captured). done(certainty, time). */
  askCertainty(done) {
    this.certainty = { done, time: 0 };
    this.ui.setPrompt(t('certaintyPrompt'));
  }

  /** A number key 1-7 (main.js); null: skipped by the experimenter (F9). */
  rate(value) {
    if (!this.certainty || this.app.paused) return;
    const { done, time } = this.certainty;
    this.certainty = null;
    this.event(value === null ? 'skip_certainty' : `certainty_${value}`);
    done(value === null ? '' : int(value), value === null ? '' : time);
  }

  /** After every trial: a few questions on a full screen, with the mouse free. Then the next trial. */
  askDebrief() {
    this.phase = 'break';
    this.player.setPointing(false);
    this.ui.setHelp('');
    this.ui.show(this.ui.prompt, false);
    this.form = true;
    this.app.releaseMouse();
    const mode = this.trial;
    const form = debriefForm(DEBRIEF[language()], (a) => {
      const v = (x) => (x === null ? '' : int(x));
      this.debrief.write(this.participant, this.session, int(this.trialIndex + 1), mode, v(a.layout),
        v(a.pointing), v(a.confidence), a.strategies, a.comments);
      if (!this.test) this.uploader.uploadAll();
      this.form = false;
      this.ui.screen.classList.remove('form-screen');
      this.nextTrial();
    }, () => {
      this.form = false;
      this.ui.screen.classList.remove('form-screen');
      this.finish(true, true);
    });
    this.ui.showScreen(t('debriefTitle', this.trialIndex + 1, this.trials.length), { extra: [form] });
    this.ui.screen.classList.add('form-screen');
    this.ui.screen.scrollTop = 0;
    this.screenAction = null;
  }

  /** After every trial: one meta row, then save everything written so far. */
  endTrial() {
    const { mean, low, frames } = this.frames.summary();
    const env = environment();
    // Where every landmark stood in this trial: kind:x:y|kind:x:y|...
    const landmarks = this.trialMaze.landmarks().map(([kind, [x, y]]) => `${kind}:${x.toFixed(3)}:${y.toFixed(3)}`)
      .join('|');
    this.meta.write(this.participant, this.session, int(this.trialIndex + 1), this.trial, mean, low, int(frames),
      int(innerWidth), int(innerHeight), int(screen.width), int(screen.height), devicePixelRatio, env.pointer,
      env.browser, env.os, landmarks);
    if (!this.test) this.uploader.uploadAll();
  }

  /** withdraw: the participant withdraws, all their data is deleted. */
  finish(quit = false, withdraw = false) {
    if (this.phase === 'done') return;
    if (withdraw) return this.withdraw();
    if (quit && this.trialIndex >= 0 && this.trialIndex < this.trials.length) this.endTrial(); // meta row of the unfinished trial
    this.phase = 'done';
    this.player.setPointing(false);
    this.event(quit ? 'quit' : 'end');
    this.ui.setHelp('');
    this.ui.show(this.ui.progressBox, false);
    this.ui.show(this.ui.status, false);
    const state = document.createElement('p');
    state.textContent = this.test ? t('testNothingSaved') : t('saving');
    this.showScreen(quit ? t('quitTitle') : t('doneTitle'), () => {},
      { extra: [state] });
    this.screenAction = null; // the screen stays
    this.app.onDone();
    if (!this.test) this.saveFinal(state);
  }

  async withdraw() {
    this.phase = 'done';
    this.player.setPointing(false);
    this.ui.setHelp('');
    this.ui.show(this.ui.progressBox, false);
    this.ui.show(this.ui.status, false);
    const state = el('p', { textContent: this.test ? t('testDeleted') : t('deleting') });
    this.showScreen(t('withdrawnTitle'), () => {}, { extra: [state] });
    this.screenAction = null;
    this.app.onDone();
    if (this.test) return;
    const ok = await this.uploader.withdraw();
    state.className = ok ? 'ok' : 'error';
    state.textContent = ok ? t('deleted') : t('deleteFailed', t('contact'), this.participant);
  }

  async saveFinal(state) {
    const ok = await this.uploader.uploadAll();
    if (ok && this.uploader.complete) {
      state.className = 'ok';
      state.textContent = t('dataSaved');
      return;
    }
    state.className = 'error';
    state.textContent = t('uploadFailed', t('contact'));
    const retry = el('button', { type: 'button', textContent: t('retryUpload') });
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      if ((await this.uploader.uploadAll()) && this.uploader.complete) {
        state.className = 'ok';
        state.textContent = t('dataSaved');
        retry.remove();
      }
      retry.disabled = false;
    });
    const buttons = this.uploader.downloads().map(([name, blob]) => {
      const b = el('button', { type: 'button', className: 'secondary', textContent: t('download', name) });
      b.addEventListener('click', () => download(name, blob));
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
    this.pointTime += dt;
    if (this.certainty) this.certainty.time += dt;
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
    const mode = this.trials[index];
    const point = this.phase === 'test' && this.pointIndex >= 0 && this.pointIndex < this.points.length
      ? int(this.points[this.pointIndex].number) : '';
    this.path.write(this.participant, int(index + 1), mode, this.time, this.phase, point,
      this.player.pos[0], this.player.pos[1], compass(this.player.heading), this.explored, event);
  }
}
