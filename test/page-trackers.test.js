// Tests for lib/page-trackers.js -- matching requested hostnames against
// the static tracker-domains.json list, by exact match or subdomain.

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyTrackers } = require('../dist/lib/page-trackers');

test('matches a known tracker domain exactly', () => {
  const result = classifyTrackers(['doubleclick.net']);
  assert.equal(result.length, 1);
  assert.equal(result[0].domain, 'doubleclick.net');
  assert.equal(result[0].company, 'Google');
});

test('matches a subdomain of a known tracker domain', () => {
  // tracker-domains.json keys include both "ads.linkedin.com" and the more
  // specific "px.ads.linkedin.com"; a request for the latter matches.
  const result = classifyTrackers(['px.ads.linkedin.com']);
  assert.ok(result.length >= 1);
  assert.ok(result.every((t) => /linkedin\.com$/.test(t.domain)));
});

test('ignores unrelated hosts', () => {
  assert.deepEqual(classifyTrackers(['clean.example.com']), []);
});

test('dedupes a tracker seen on multiple hosts', () => {
  const result = classifyTrackers(['doubleclick.net', 'ad.doubleclick.net']);
  assert.equal(result.filter((t) => t.domain === 'doubleclick.net').length, 1);
});

test('an empty host list yields no trackers', () => {
  assert.deepEqual(classifyTrackers([]), []);
});