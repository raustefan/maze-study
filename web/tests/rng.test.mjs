// The JavaScript random generator draws exactly what Python's random module draws.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PyRandom } from '../src/rng.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url)));

for (const [name, want] of Object.entries(fixtures.rng)) {
  test(`same draws as Python for seed ${name}`, async () => {
    const rng = typeof want.seed === 'string' ? await PyRandom.fromString(want.seed) : new PyRandom(BigInt(want.seed));
    assert.deepEqual(Array.from({ length: 5 }, () => rng.getrandbits(32)), want.bits32);
    assert.deepEqual(Array.from({ length: 5 }, () => rng.random()), want.random);
    assert.deepEqual(Array.from({ length: 10 }, () => rng.randbelow(7)), want.randbelow7);
    assert.deepEqual(rng.shuffle([...Array(10).keys()]), want.shuffle);
    assert.deepEqual(rng.sample([...'abcdefg'], 3), want.sample);
    assert.deepEqual(Array.from({ length: 3 }, () => rng.uniform(0, 360)), want.uniform);
  });
}
