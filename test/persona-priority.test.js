// Tests for lib/persona-priority.js pure helpers -- weighted picking and
// shuffling. These read the on-disk observation files (returning empty
// when absent) but never write, so they are safe to run anywhere.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  weightedRandomPick,
  weightedShuffle,
  pickSessionUrls,
  MIN_URLS_PER_SESSION,
  MAX_URLS_PER_SESSION,
} = require('../dist/lib/persona-priority');

test('weightedRandomPick returns one of the items', () => {
  const items = ['a', 'b', 'c'];
  for (let i = 0; i < 50; i++) {
    assert.ok(items.includes(weightedRandomPick(items, () => 1)));
  }
});

test('weightedRandomPick strongly favors the heavier item', () => {
  // A 1000x weight should essentially always win.
  const items = ['light', 'heavy'];
  let heavyWins = 0;
  for (let i = 0; i < 100; i++) {
    if (weightedRandomPick(items, (x) => (x === 'heavy' ? 1000 : 1)) === 'heavy') heavyWins++;
  }
  assert.ok(heavyWins >= 95, `expected heavy to dominate, got ${heavyWins}/100`);
});

test('weightedShuffle keeps every item exactly once', () => {
  const input = [1, 2, 3, 4, 5];
  const out = weightedShuffle(input, () => 1);
  assert.equal(out.length, input.length);
  assert.deepEqual([...out].sort((a, b) => a - b), input);
});

test('pickSessionUrls returns between MIN and MAX (or the whole small list)', () => {
  const urls = Array.from({ length: 20 }, (_, i) => `u${i}`);
  for (let i = 0; i < 50; i++) {
    const picked = pickSessionUrls(urls, 'x-session.js');
    assert.ok(picked.length >= MIN_URLS_PER_SESSION);
    assert.ok(picked.length <= MAX_URLS_PER_SESSION);
    assert.equal(new Set(picked).size, picked.length, 'no duplicate URLs');
  }
});

test('pickSessionUrls returns the whole list when it is smaller than MIN', () => {
  const urls = ['a', 'b'];
  assert.equal(pickSessionUrls(urls, 'x-session.js').length, 2);
});