// The upload function: rejects bad requests, creates or replaces the file, retries once on a conflict.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HEADERS, handleUpload, MAX_CSV_BYTES, MAX_PDF_BYTES, sessionPaths } from '../api/upload.js';

const env = { GITHUB_TOKEN: 'secret-token', GITHUB_REPO: 'someone/navigation-data', STUDY_CODE: 'maze2027' };
const good = () => ({
  studyCode: 'maze2027', participant: 'P07', session: '20270114-103012', kind: 'path',
  csv: `${HEADERS.path}\nP07,1,bird,2,0.000,learning,,-2.400,2.400,0,0.000,start_learning\n`,
});

/** Fake GitHub: answers in order, records the calls. */
function fakeGithub(...answers) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, ...options, body: options.body && JSON.parse(options.body) });
    const [status, json] = answers.shift();
    return { status, json: async () => json };
  };
  return { calls, fetchImpl };
}

const noFetch = async () => assert.fail('GitHub must not be called');

test('creates a new file with the expected file name', async () => {
  const gh = fakeGithub([404, {}], [201, { content: {} }]);
  const [status, json] = await handleUpload('POST', good(), env, gh.fetchImpl);
  assert.equal(status, 200);
  assert.deepEqual(json, { ok: true, path: 'results/P07_20270114-103012_path.csv' });
  assert.equal(gh.calls[0].method, 'GET');
  assert.equal(gh.calls[1].method, 'PUT');
  assert.equal(gh.calls[1].url, 'https://api.github.com/repos/someone/navigation-data/contents/results/P07_20270114-103012_path.csv');
  assert.equal(gh.calls[1].headers.Authorization, 'Bearer secret-token');
  assert.equal(gh.calls[1].body.message, 'P07 20270114-103012 path');
  assert.equal(gh.calls[1].body.sha, undefined);
  assert.equal(Buffer.from(gh.calls[1].body.content, 'base64').toString(), good().csv);
});

test('replaces an existing file (sends its sha)', async () => {
  const gh = fakeGithub([200, { sha: 'abc' }], [200, {}]);
  const [status] = await handleUpload('POST', good(), env, gh.fetchImpl);
  assert.equal(status, 200);
  assert.equal(gh.calls[1].body.sha, 'abc');
});

test('retries once when the file changed in between', async () => {
  const gh = fakeGithub([200, { sha: 'old' }], [409, {}], [200, { sha: 'new' }], [200, {}]);
  const [status] = await handleUpload('POST', good(), env, gh.fetchImpl);
  assert.equal(status, 200);
  assert.equal(gh.calls.length, 4);
  assert.equal(gh.calls[3].body.sha, 'new');
});

test('gives up after the second conflict, without leaking GitHub details', async () => {
  const gh = fakeGithub([404, {}], [422, { message: 'secret detail' }], [404, {}], [422, { message: 'secret detail' }]);
  const [status, json] = await handleUpload('POST', good(), env, gh.fetchImpl);
  assert.equal(status, 502);
  assert.deepEqual(json, { ok: false, error: 'storage unavailable' });
});

test('network error -> 502, the token never appears in the answer', async () => {
  const [status, json] = await handleUpload('POST', good(), env, async () => { throw new Error('secret-token boom'); });
  assert.equal(status, 502);
  assert.ok(!JSON.stringify(json).includes('secret-token'));
});

test('wrong or missing study code -> 403', async () => {
  for (const studyCode of ['nope', '', undefined, 'maze2027 ']) {
    const [status] = await handleUpload('POST', { ...good(), studyCode }, env, noFetch);
    assert.equal(status, 403, String(studyCode));
  }
});

test('check: only the study code', async () => {
  assert.deepEqual(await handleUpload('POST', { studyCode: 'maze2027', kind: 'check' }, env, noFetch), [200, { ok: true }]);
  assert.equal((await handleUpload('POST', { studyCode: 'x', kind: 'check' }, env, noFetch))[0], 403);
});

test('malformed fields -> 400', async () => {
  const bad = [
    { participant: 'P7' }, { participant: 'P1234' }, { participant: '../P07' }, { participant: 'p07' },
    { session: '2027-01-14' }, { session: '20270114-103012/../x' },
    { kind: 'notes' }, { kind: '__proto__' }, { csv: 42 }, { csv: 'a,b\n1,2' },
    { csv: `${HEADERS.path}\nP08,1,bird,2,0,learning,,0,0,0,0,` },  // a row of someone else
  ];
  for (const change of bad) {
    const [status] = await handleUpload('POST', { ...good(), ...change }, env, noFetch);
    assert.equal(status, 400, JSON.stringify(change));
  }
  assert.equal((await handleUpload('POST', '{not json', env, noFetch))[0], 400);
  assert.equal((await handleUpload('POST', null, env, noFetch))[0], 400);
});

test('pilot IDs are accepted', async () => {
  const csv = `${HEADERS.pointing}\n`;
  const gh = fakeGithub([404, {}], [201, {}]);
  const [status] = await handleUpload('POST', { ...good(), participant: 'pilot', kind: 'pointing', csv }, env, gh.fetchImpl);
  assert.equal(status, 200);
});

test('oversized csv -> 413', async () => {
  const csv = `${HEADERS.path}\n${'P07,'.padEnd(MAX_CSV_BYTES, 'x')}\n`;
  const [status] = await handleUpload('POST', { ...good(), csv }, env, noFetch);
  assert.equal(status, 413);
});

test('GET only -> 405; not configured -> 500', async () => {
  assert.equal((await handleUpload('GET', undefined, env, noFetch))[0], 405);
  assert.equal((await handleUpload('POST', good(), { ...env, GITHUB_TOKEN: '' }, noFetch))[0], 500);
});

test('consent PDF goes to consent/, as it is', async () => {
  const pdf = Buffer.from('%PDF-1.3 hello').toString('base64');
  const gh = fakeGithub([404, {}], [201, {}]);
  const [status, json] = await handleUpload('POST', { ...good(), participant: 'MU29NA', kind: 'consent', csv: undefined, pdf },
    env, gh.fetchImpl);
  assert.equal(status, 200);
  assert.equal(json.path, 'consent/MU29NA_20270114-103012_consent.pdf');
  assert.equal(gh.calls[1].body.content, pdf);
});

test('consent: not a PDF -> 400, too large -> 413', async () => {
  for (const pdf of [undefined, 42, 'not base64!', Buffer.from('hello').toString('base64')]) {
    const [status] = await handleUpload('POST', { ...good(), kind: 'consent', pdf }, env, noFetch);
    assert.equal(status, 400, String(pdf));
  }
  const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(MAX_PDF_BYTES + 10)]).toString('base64');
  assert.equal((await handleUpload('POST', { ...good(), kind: 'consent', pdf: big }, env, noFetch))[0], 413);
});

test('questionnaire and debrief CSVs are accepted, quoted free text included', async () => {
  const rows = {
    questionnaire: `MU29NA,20270114-103012,de,24,female,"Studentin, Psychologie",${'4,'.repeat(15)}15,4.000`,
    debrief: 'MU29NA,20270114-103012,1,bird,2,3,4,5,"I counted turns, mostly",',
  };
  for (const [kind, row] of Object.entries(rows)) {
    const gh = fakeGithub([404, {}], [201, {}]);
    const [status] = await handleUpload('POST', { ...good(), participant: 'MU29NA', kind, csv: `${HEADERS[kind]}
${row}
` },
      env, gh.fetchImpl);
    assert.equal(status, 200, kind);
  }
});

test('withdraw: deletes every file of the session that exists, nothing else', async () => {
  const answers = [];
  for (const path of sessionPaths('MU29NA', '20270114-103012')) {
    answers.push(path.endsWith('_path.csv') || path.endsWith('_consent.pdf') ? [200, { sha: path }] : [404, {}]);
    if (answers.at(-1)[0] === 200) answers.push([200, {}]);
  }
  const gh = fakeGithub(...answers);
  const [status, json] = await handleUpload('POST', { studyCode: 'maze2027', participant: 'MU29NA',
    session: '20270114-103012', kind: 'withdraw' }, env, gh.fetchImpl);
  assert.equal(status, 200);
  assert.deepEqual(json.deleted, ['results/MU29NA_20270114-103012_path.csv', 'consent/MU29NA_20270114-103012_consent.pdf']);
  const deletes = gh.calls.filter((c) => c.method === 'DELETE');
  assert.deepEqual(deletes.map((c) => c.body.sha), json.deleted);
  assert.ok(gh.calls.every((c) => c.url.includes('MU29NA_20270114-103012')));
});

test('withdraw: a failed delete -> 502', async () => {
  const gh = fakeGithub([200, { sha: 'a' }], [500, {}]);
  const [status] = await handleUpload('POST', { studyCode: 'maze2027', participant: 'MU29NA', session: '20270114-103012',
    kind: 'withdraw' }, env, gh.fetchImpl);
  assert.equal(status, 502);
});
