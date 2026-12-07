// Tests for lib/date-streak.js -- the shared "consecutive active days"
// math used by both the baseline and persona stats.

const test = require('node:test');
const assert = require('node:assert/strict');
const { todayStr, computeStreak } = require('../dist/lib/date-streak');

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return todayStr(d);
}

test('todayStr formats a date as YYYY-MM-DD', () => {
  assert.equal(todayStr(new Date('2026-12-06T12:00:00Z')), '2026-12-06');
});

test('an empty history is a zero streak', () => {
  assert.equal(computeStreak([]), 0);
});

test('a run ending today counts every consecutive day', () => {
  const dates = [daysAgo(0), daysAgo(1), daysAgo(2)];
  assert.equal(computeStreak(dates), 3);
});

test('a run ending yesterday still counts (grace of one day)', () => {
  const dates = [daysAgo(1), daysAgo(2)];
  assert.equal(computeStreak(dates), 2);
});

test('a gap breaks the streak', () => {
  // Active today and 2 days ago, but not yesterday -> streak is 1.
  const dates = [daysAgo(0), daysAgo(2)];
  assert.equal(computeStreak(dates), 1);
});

test('duplicate dates do not inflate the streak', () => {
  const dates = [daysAgo(0), daysAgo(0), daysAgo(1)];
  assert.equal(computeStreak(dates), 2);
});