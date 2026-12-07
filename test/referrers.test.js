// Tests for lib/referrers.js -- the synthetic Referer picker used so a
// persona's first page load doesn't look like a bot arriving from nowhere.

const test = require('node:test');
const assert = require('node:assert/strict');
const { pickReferrer, queryWordsForUrl } = require('../dist/lib/referrers');

test('queryWordsForUrl uses the label right before the TLD', () => {
  assert.equal(queryWordsForUrl('https://shop.petsmart.com/x'), 'petsmart');
  assert.equal(queryWordsForUrl('https://railwayage.com/x'), 'railwayage');
  assert.equal(queryWordsForUrl('https://www.deere.com/'), 'deere');
});

test('queryWordsForUrl turns separators into spaces', () => {
  assert.equal(queryWordsForUrl('https://some-site.com/'), 'some site');
});

test('pickReferrer returns either null or a plausible http(s) URL', () => {
  // It is random, so sample it many times and assert the shape of every
  // result rather than a single outcome.
  const seenNull = { value: false };
  for (let i = 0; i < 200; i++) {
    const ref = pickReferrer('https://www.deere.com/');
    if (ref === null) {
      seenNull.value = true;
      continue;
    }
    assert.match(ref, /^https:\/\//);
  }
  // Over 200 draws both branches (direct ~45%, referrer ~55%) should appear.
  assert.equal(seenNull.value, true, 'expected at least one direct (null) referrer');
});

test('a search referrer embeds a query string for the site', () => {
  // Force the search branch deterministically by stubbing Math.random.
  const original = Math.random;
  try {
    Math.random = () => 0.6; // lands in [0.45, 0.80) -> search engine
    const ref = pickReferrer('https://shop.petsmart.com/x');
    assert.match(ref, /search\?q=/);
    assert.match(ref, /petsmart/);
  } finally {
    Math.random = original;
  }
});