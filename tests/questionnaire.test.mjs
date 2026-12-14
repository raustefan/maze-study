// Participant code and SBSOD scoring.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PARTICIPANT } from '../api/upload.js';
import { PARTICIPANT_PATTERN } from '../src/config.js';
import { codeLetters, oneLine, participantCode, SBSOD_ITEMS, sbsodScore } from '../src/questionnaire.js';

test('participant code: 2 letters, day of birth, 2 letters', () => {
  assert.equal(participantCode('mu', '29', 'na'), 'MU29NA');
  assert.equal(participantCode('Mü', ' 3 ', 'NA'), 'MU03NA');
  assert.equal(participantCode('ÖZ', '1', 'ße'), 'OZ01SE');
  for (const bad of [['M', '29', 'NA'], ['MU', '0', 'NA'], ['MU', '32', 'NA'], ['MU', '2.5', 'NA'], ['MU', '', 'NA'],
    ['MU', '29', 'N1']]) {
    assert.equal(participantCode(...bad), null, bad.join(' '));
  }
  assert.equal(codeLetters('Émile-Ånne'), 'EMILEANNE');
});

test('participant codes pass the browser and server checks', () => {
  for (const id of ['MU29NA', 'AB01CD', 'P07', 'pilot']) {
    assert.ok(PARTICIPANT_PATTERN.test(id) && PARTICIPANT.test(id), id);
  }
  for (const id of ['MU00NA', 'MU32NA', 'mu29na', 'MU2NA', 'MU29NAX']) {
    assert.ok(!PARTICIPANT_PATTERN.test(id) && !PARTICIPANT.test(id), id);
  }
  assert.equal(PARTICIPANT_PATTERN.source, PARTICIPANT.source);
});

test('SBSOD score: positive items reversed, mean of the answered ones', () => {
  assert.equal(SBSOD_ITEMS.en.length, 15);
  assert.equal(SBSOD_ITEMS.de.length, 15);
  // Strongly agree with everything: positive items count 7, negative ones 1 -> (7*7 + 8*1) / 15
  assert.equal(sbsodScore(Array(15).fill(1)), 57 / 15);
  assert.equal(sbsodScore(Array(15).fill(4)), 4);
  // Best possible: agree (1) with the positive items, disagree (7) with the others
  const best = Array.from({ length: 15 }, (_, i) => ([1, 3, 4, 5, 7, 9, 14].includes(i + 1) ? 1 : 7));
  assert.equal(sbsodScore(best), 7);
  assert.equal(sbsodScore([1, null, ...Array(13).fill(null)]), 7);
  assert.equal(sbsodScore(Array(15).fill(null)), null);
});

test('free text becomes one CSV-safe line', () => {
  assert.equal(oneLine('  a\r\nb\t c  '), 'a b c');
  assert.equal(oneLine('x'.repeat(50), 10), 'x'.repeat(10));
});
