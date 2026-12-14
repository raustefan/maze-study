// CSV format (Python csv module style), uploads with retries.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HEADERS } from '../api/upload.js';
import {
  CsvLog, DEBRIEF_COLUMNS, int, META_COLUMNS, PATH_COLUMNS, POINTING_COLUMNS, QUESTIONNAIRE_COLUMNS, sessionStamp, Uploader,
} from '../src/log.js';

test('headers match what the upload function accepts', () => {
  assert.equal(POINTING_COLUMNS.join(','), HEADERS.pointing);
  assert.equal(PATH_COLUMNS.join(','), HEADERS.path);
  assert.equal(META_COLUMNS.join(','), HEADERS.meta);
  assert.equal(QUESTIONNAIRE_COLUMNS.join(','), HEADERS.questionnaire);
  assert.equal(DEBRIEF_COLUMNS.join(','), HEADERS.debrief);
});

test('numbers as Python writes them: floats .3f, ints as they are, CRLF', () => {
  const log = new CsvLog(['a', 'b', 'c', 'd', 'e']);
  log.write('P07', int(3), -2.4, 0.0123456, '');
  log.write('x,y', int(0), 0, 'say "hi"', 'fountain|lamp');
  assert.equal(log.text(), 'a,b,c,d,e\r\nP07,3,-2.400,0.012,\r\n"x,y",0,0.000,"say ""hi""",fountain|lamp\r\n');
});

test('session stamp for the file names', () => {
  assert.equal(sessionStamp(new Date(2027, 0, 14, 10, 30, 12)), '20270114-103012');
});

function server(...statuses) {
  const bodies = [];
  const fetchImpl = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    const s = statuses.shift() ?? 200;
    if (s === 'down') throw new TypeError('network');
    return { ok: s === 200, status: s };
  };
  return { bodies, fetchImpl };
}

test('uploads every file, retries failures, skips files without news', async () => {
  const pointing = new CsvLog(['participant']);
  const path = new CsvLog(['participant']);
  const s = server(200, 'down', 503, 200);
  const up = new Uploader({ studyCode: 'c', participant: 'P07', session: '20270114-103012', files: { pointing, path },
    fetchImpl: s.fetchImpl, delay: () => 0 });
  assert.equal(await up.uploadAll(), true);
  assert.deepEqual(s.bodies.map((b) => b.kind), ['pointing', 'path', 'path', 'path']);
  assert.ok(up.complete);
  path.write('P07');
  assert.ok(!up.complete);
  assert.equal(await up.uploadAll(), true);
  assert.equal(s.bodies.at(-1).kind, 'path');
  assert.equal(s.bodies.length, 5);
});

test('gives up after the retries, and at once on a rejected request', async () => {
  const s = server('down', 'down', 'down', 'down', 403);
  const up = new Uploader({ studyCode: 'c', participant: 'P07', session: 's', files: { a: new CsvLog(['x']), b: new CsvLog(['y']) },
    fetchImpl: s.fetchImpl, delay: () => 0 });
  assert.equal(await up.uploadAll(), false);
  assert.equal(s.bodies.length, 5);
  assert.ok(up.failed && !up.complete);
});

test('uploads a PDF once, and names it .pdf', async () => {
  const s = server(200, 200);
  const up = new Uploader({ studyCode: 'c', participant: 'MU29NA', session: '20270114-103012', files: {},
    fetchImpl: s.fetchImpl, delay: () => 0 });
  up.pdfs.consent = 'JVBERi0xLjM=';
  assert.ok(!up.complete);
  assert.equal(await up.uploadAll(), true);
  assert.equal(await up.uploadAll(), true);
  assert.equal(s.bodies.length, 1);
  assert.deepEqual(s.bodies[0], { studyCode: 'c', participant: 'MU29NA', session: '20270114-103012', kind: 'consent',
    pdf: 'JVBERi0xLjM=' });
  assert.ok(up.complete);
  assert.equal(up.fileName('consent'), 'MU29NA_20270114-103012_consent.pdf');
});

test('withdraw: deletes after an upload already on its way, skips queued ones and all later ones', async () => {
  const pointing = new CsvLog(['participant']);
  const s = server(200, 200, 200);
  const up = new Uploader({ studyCode: 'c', participant: 'MU29NA', session: 's', files: { pointing },
    fetchImpl: s.fetchImpl, delay: () => 0 });
  const first = up.uploadAll();
  await first; // on its way (here: already done)
  pointing.write('MU29NA');
  up.uploadAll(); // queued, not started
  assert.equal(await up.withdraw(), true);
  assert.equal(await up.uploadAll(), false);
  assert.deepEqual(s.bodies.map((b) => b.kind), ['pointing', 'withdraw']);
});
