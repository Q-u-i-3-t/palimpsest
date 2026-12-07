// Tests for the 24/7 realism modules: rest cycles and circuit breaker.
// Both are pure/deterministic given an RNG and time.

const test = require('node:test');
const assert = require('node:assert/strict');
const { decideRest, capRest } = require('../dist/lib/rest-cycles');
const {
  newBreakerState,
  recordOutcome,
  isBackingOff,
  startBackoff,
  FAILURE_THRESHOLD,
} = require('../dist/lib/circuit-breaker');

// A deterministic RNG that returns a fixed value.
function fixedRng(v) {
  return () => v;
}

test('night hours no longer produce a long rest (runs 24/7)', () => {
  const at3am = new Date(2026, 0, 1, 3, 0, 0); // 3am local
  // rng 0.9 -> no away, no break -> active, even at 3am.
  const d = decideRest(fixedRng(0.9), at3am);
  assert.equal(d.reason, 'active');
  assert.equal(d.restMs, 0);
});

test('daytime with no break roll is active', () => {
  const atNoon = new Date(2026, 0, 1, 12, 0, 0);
  // rng 0.9 -> no away (0.03), not night, not evening, break roll 0.9 >= 0.15
  const d = decideRest(fixedRng(0.9), atNoon);
  assert.equal(d.reason, 'active');
  assert.equal(d.restMs, 0);
});

test('daytime break roll produces a short break', () => {
  const atNoon = new Date(2026, 0, 1, 12, 0, 0);
  // rng 0.1 -> not away, not night/evening, break roll 0.1 < 0.15 -> break
  const d = decideRest(fixedRng(0.1), atNoon);
  assert.equal(d.reason, 'break');
  assert.ok(d.restMs > 0 && d.restMs <= 15 * 60 * 1000);
});

test('capRest caps an absurd rest at 4h', () => {
  assert.equal(capRest(30 * 60 * 60 * 1000), 4 * 60 * 60 * 1000);
  assert.equal(capRest(1000), 1000);
});

test('circuit breaker trips after FAILURE_THRESHOLD failures', () => {
  const s = newBreakerState();
  let tripped = false;
  for (let i = 0; i < FAILURE_THRESHOLD; i++) {
    tripped = recordOutcome(s, false);
  }
  assert.equal(tripped, true, 'should trip at the threshold');
});

test('a success resets the failure count', () => {
  const s = newBreakerState();
  for (let i = 0; i < FAILURE_THRESHOLD - 1; i++) recordOutcome(s, false);
  recordOutcome(s, true); // reset
  assert.equal(recordOutcome(s, false), false, 'should not trip right after a success');
});

test('startBackoff sets a future backoffUntil and isBackingOff reflects it', () => {
  const s = newBreakerState();
  const now = Date.now();
  const ms = startBackoff(s, fixedRng(0.5), now);
  assert.ok(ms > 0);
  assert.equal(isBackingOff(s, now), true);
  assert.equal(isBackingOff(s, now + ms + 1), false);
});