// Tests for lib/human-interaction.ts pure math -- the seeded RNG, the
// log-normal-ish dwell distribution, and bounds. The actual mouse/scroll
// helpers need a live page and are exercised by hand.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  makeBehaviorRng,
  humanDwell,
  pauseFor,
} = require('../dist/lib/human-interaction');

test('makeBehaviorRng returns a deterministic-per-call generator in [0,1)', () => {
  const r = makeBehaviorRng('rancher-session.js');
  for (let i = 0; i < 500; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test('humanDwell stays within [min,max]', () => {
  const r = makeBehaviorRng('comedian-session.js');
  for (let i = 0; i < 1000; i++) {
    const d = humanDwell(r, 2500, 15000);
    assert.ok(d >= 2500 && d <= 15000, `dwell ${d} out of range`);
  }
});

test('humanDwell is varied, not constant', () => {
  const r = makeBehaviorRng('vegan-session.js');
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(humanDwell(r, 2500, 15000));
  assert.ok(seen.size > 20, `expected varied dwell, got ${seen.size} distinct`);
});

test('pauseFor stays within [min,max]', () => {
  const r = makeBehaviorRng('luddite-session.js');
  for (let i = 0; i < 500; i++) {
    const p = pauseFor(r, 300, 1200);
    assert.ok(p >= 300 && p <= 1200);
  }
});