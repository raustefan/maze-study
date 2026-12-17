// Session data: CSV files kept in memory (Python csv style: floats with 3 decimals, CRLF) and uploaded
// to /api/upload after every trial, with retries. If uploading fails, the files can be downloaded instead.
import { UPLOAD_RETRIES, UPLOAD_URL } from './config.js';

// target_x, target_y: where the asked landmark stood in this trial. rt: s from the landmark picture to the click;
// time_since_drop: s from arriving at the test place to the click. certainty: 1 = not sure at all … 7 = completely
// sure (number keys, after the click), certainty_rt: s from the click to the rating.
export const POINTING_COLUMNS = ['participant', 'trial', 'mode', 'question', 'point', 'landmark',
  'landmark_name', 'target_x', 'target_y', 'start_heading', 'x', 'y', 'pointed', 'correct', 'error', 'abs_error', 'rt', 'time_since_drop', 'certainty', 'certainty_rt', 'visible_landmarks'];
export const PATH_COLUMNS = ['participant', 'trial', 'mode', 'time', 'phase', 'point', 'x', 'y', 'heading',
  'explored', 'event'];
// landmarks: where every landmark stood in this trial, kind:x:y|kind:x:y|...
export const META_COLUMNS = ['participant', 'session', 'trial', 'mode', 'fps_mean', 'fps_low', 'frames',
  'window_w', 'window_h', 'screen_w', 'screen_h', 'pixel_ratio', 'pointer', 'browser', 'os', 'landmarks'];
// SBSOD: sbsod_1..15 as answered (1 = strongly agree … 7 = strongly disagree), sbsod_score = mean after reversing
// items 1, 3, 4, 5, 7, 9, 14 (1 = poor … 7 = good sense of direction).
export const QUESTIONNAIRE_COLUMNS = ['participant', 'session', 'language', 'age', 'gender', 'profession',
  ...Array.from({ length: 15 }, (_, i) => `sbsod_${i + 1}`), 'sbsod_answered', 'sbsod_score'];
// Debrief after every trial: difficulties 1 = very easy … 5 = very hard, confidence 1 = least … 7 = most.
export const DEBRIEF_COLUMNS = ['participant', 'session', 'trial', 'mode', 'layout_difficulty',
  'pointing_difficulty', 'confidence', 'strategies', 'comments'];

/** An integer column value: written as is (Python ints), all other numbers with 3 decimals (Python floats). */
export class Int {
  constructor(value) { this.value = value; }
}
export const int = (v) => new Int(v);

function field(v) {
  let s;
  if (v instanceof Int) s = String(v.value);
  else if (typeof v === 'number') s = Number.isFinite(v) ? v.toFixed(3) : String(v);
  else s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export class CsvLog {
  constructor(columns) {
    this.lines = [columns.join(',')];
  }

  write(...values) {
    this.lines.push(values.map(field).join(','));
  }

  text() {
    return `${this.lines.join('\r\n')}\r\n`; // like Python's csv module
  }
}

/** Local start time for the file names: 20270114-103012 */
export function sessionStamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Uploader {
  /** files: {kind: CsvLog}; pdfs: {kind: base64} (added later, e.g. the consent form).
   * fetchImpl and delay are replaceable for tests. */
  constructor({ studyCode, participant, session, files, fetchImpl = (...a) => fetch(...a), delay = (n) => 1000 * 2 ** n }) {
    Object.assign(this, { studyCode, participant, session, files, fetchImpl, delay });
    this.pdfs = {};
    this.withdrawn = false; // after a withdrawal nothing is uploaded any more
    this.chain = Promise.resolve();
    this.saved = {};  // kind -> number of lines last saved
    this.failed = false;
  }

  /** Uploads the current state of every file, one after the other. Resolves true if all of them were saved. */
  uploadAll() {
    const snapshot = Object.entries(this.files).map(([kind, log]) => [kind, { csv: log.text() }, log.lines.length]);
    for (const [kind, pdf] of Object.entries(this.pdfs)) snapshot.push([kind, { pdf }, 1]);
    const run = this.chain.then(async () => {
      if (this.withdrawn) return false;
      let ok = true;
      for (const [kind, payload, lines] of snapshot) {
        if (this.withdrawn) return false; // withdrawn while this run was going on
        if (this.saved[kind] === lines) continue; // nothing new since the last upload
        if (await this.send(kind, payload)) this.saved[kind] = Math.max(this.saved[kind] ?? 0, lines);
        else ok = false;
      }
      this.failed = !ok;
      return ok;
    });
    this.chain = run.catch(() => false);
    return run;
  }

  /** Withdrawal: after the uploads already on their way, deletes every file of the session on the server.
   * Resolves true if that worked. */
  withdraw() {
    this.withdrawn = true;
    const run = this.chain.then(() => this.send('withdraw', {}));
    this.chain = run.catch(() => false);
    return run;
  }

  /** payload: {csv} or {pdf: base64} or nothing. */
  async send(kind, payload) {
    const body = JSON.stringify({ studyCode: this.studyCode, participant: this.participant, session: this.session, kind,
      ...payload });
    for (let attempt = 0; attempt <= UPLOAD_RETRIES; attempt++) {
      if (attempt > 0) await sleep(this.delay(attempt - 1));
      try {
        const res = await this.fetchImpl(UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (res.ok) return true;
        if (res.status === 400 || res.status === 403 || res.status === 413) return false; // retrying won't help
      } catch {
        // offline or server unreachable: try again
      }
    }
    return false;
  }

  /** True when everything written so far is saved. */
  get complete() {
    return Object.entries(this.files).every(([kind, log]) => this.saved[kind] === log.lines.length)
      && Object.keys(this.pdfs).every((kind) => this.saved[kind] === 1);
  }

  fileName(kind) {
    return `${this.participant}_${this.session}_${kind}.${Object.hasOwn(this.pdfs, kind) ? 'pdf' : 'csv'}`;
  }

  /** Every file for the download fallback: [[name, Blob]]. */
  downloads() {
    const csvs = Object.entries(this.files).map(([kind, log]) => [this.fileName(kind),
      new Blob([log.text()], { type: 'text/csv' })]);
    const pdfs = Object.entries(this.pdfs).map(([kind, pdf]) => [this.fileName(kind),
      new Blob([Uint8Array.from(atob(pdf), (ch) => ch.charCodeAt(0))], { type: 'application/pdf' })]);
    return [...csvs, ...pdfs];
  }
}

/** Checks the study code with the server before the session starts. Returns 'ok' | 'wrong' | 'offline'. */
export async function checkStudyCode(studyCode, fetchImpl = (...a) => fetch(...a)) {
  try {
    const res = await fetchImpl(UPLOAD_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studyCode, kind: 'check' }),
    });
    if (res.ok) return 'ok';
    return res.status === 403 ? 'wrong' : 'offline';
  } catch {
    return 'offline';
  }
}

/** Saves a Blob (or text as CSV) as a file. */
export function download(name, data) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Coarse browser facts for the meta file: what the hardware could do, nothing identifying. */
export function environment() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome'
    : /Safari\//.test(ua) ? 'safari' : 'other';
  const os = /Windows/.test(ua) ? 'windows' : /iPhone|iPad/.test(ua) ? 'ios' : /Mac OS X/.test(ua) ? 'macos'
    : /Android/.test(ua) ? 'android' : /Linux/.test(ua) ? 'linux' : 'other';
  const pointer = matchMedia('(pointer: fine)').matches ? 'fine' : matchMedia('(pointer: coarse)').matches ? 'coarse' : 'none';
  return { browser, os, pointer };
}

/** Frame times of one trial -> mean frames per second and the 5th percentile (the slow frames). */
export class FrameStats {
  constructor() { this.reset(); }

  reset() { this.dts = []; }

  add(dt) { if (dt > 0) this.dts.push(dt); }

  summary() {
    const n = this.dts.length;
    if (!n) return { mean: 0, low: 0, frames: 0 };
    const total = this.dts.reduce((a, b) => a + b, 0);
    const sorted = [...this.dts].sort((a, b) => b - a); // slowest first
    return { mean: n / total, low: 1 / sorted[Math.floor(n * 0.05)], frames: n };
  }
}
