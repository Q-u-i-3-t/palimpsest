// Tests for the bulk-discovery query builder in persona-discovery.ts.
// The actual search/harvest loop needs a live page, but buildDiscoveryQueries
// is pure and deterministic.

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDiscoveryQueries } = require('../dist/lib/persona-discovery');

test('buildDiscoveryQueries derives topics from domains', () => {
  const urls = [
    'https://www.tractorsupply.com/',
    'https://www.deere.com/',
    'https://cattlerange.com/',
  ];
  const queries = buildDiscoveryQueries(urls, 6);
  assert.ok(queries.length > 0);
  // Should mention at least one derived topic word.
  const joined = queries.join(' ').toLowerCase();
  assert.ok(/tractor|deere|cattle/.test(joined), `expected a topic word, got: ${joined}`);
});

test('buildDiscoveryQueries produces varied templates, not all identical', () => {
  const urls = ['https://www.deere.com/', 'https://cattlerange.com/'];
  const queries = buildDiscoveryQueries(urls, 8);
  const unique = new Set(queries);
  assert.ok(unique.size > 1, `expected varied queries, got ${unique.size} unique`);
});

test('buildDiscoveryQueries respects the max count', () => {
  const urls = ['https://www.deere.com/'];
  assert.equal(buildDiscoveryQueries(urls, 4).length, 4);
});

test('buildDiscoveryQueries returns empty for no usable topics', () => {
  // Only generic labels -> no topics -> no queries.
  const urls = ['https://www.the.com/', 'https://shop.com/'];
  assert.deepEqual(buildDiscoveryQueries(urls, 5), []);
});

test('buildDiscoveryQueries ignores generic labels', () => {
  const urls = ['https://www.the.com/', 'https://www.deere.com/'];
  const joined = buildDiscoveryQueries(urls, 5).join(' ').toLowerCase();
  assert.ok(!/\bthe\b/.test(joined.replace(/alternatives|best|reviews|guide|similar|community|blog|top|websites|recommendations|news|sites/g, '')), 'generic label leaked');
});