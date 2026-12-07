// Tests for lib/autorun-settings.js pure helpers -- the runs-per-day
// validation and the wait-time bounds. load/save touch the real user-data
// file, so only the pure exports are exercised here.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validRunsPerDay,
  maxWaitMinutes,
  RUNS_PER_DAY_CHOICES,
  DEFAULT_RUNS_PER_DAY,
} = require('../dist/lib/autorun-settings');

test('validRunsPerDay accepts only the four offered choices', () => {
  for (const choice of RUNS_PER_DAY_CHOICES) {
    assert.equal(validRunsPerDay(choice), choice);
  }
});

test('validRunsPerDay falls back to the default for anything else', () => {
  assert.equal(validRunsPerDay(7), DEFAULT_RUNS_PER_DAY);
  assert.equal(validRunsPerDay(undefined), DEFAULT_RUNS_PER_DAY);
  assert.equal(validRunsPerDay('5'), DEFAULT_RUNS_PER_DAY);
});

test('the top choice (98) uses the shorter max wait', () => {
  assert.equal(maxWaitMinutes(98), 15);
  assert.equal(maxWaitMinutes(2), 40);
});