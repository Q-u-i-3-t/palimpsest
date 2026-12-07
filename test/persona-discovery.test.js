// Tests for the pure helpers in lib/persona-discovery.js -- domain
// normalization, DuckDuckGo redirect unwrapping, and safe-candidate
// filtering. discoverNewUrl itself needs a live page and is exercised by
// hand (see SPEC.md), so only the pure exports are covered here.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  bareDomain,
  domainMatches,
  unwrapDuckDuckGoLink,
  safeCandidates,
} = require('../dist/lib/persona-discovery');

test('bareDomain strips www. and lowercases', () => {
  assert.equal(bareDomain('https://www.Deere.com/x'), 'deere.com');
  assert.equal(bareDomain('not a url'), null);
});

test('domainMatches matches the domain itself and its subdomains', () => {
  assert.equal(domainMatches('example.com', ['example.com']), true);
  assert.equal(domainMatches('a.example.com', ['example.com']), true);
  assert.equal(domainMatches('bad.com', ['example.com']), false);
});

test('unwrapDuckDuckGoLink decodes the uddg redirect target', () => {
  const wrapped = 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://example.com/a');
  assert.equal(unwrapDuckDuckGoLink(wrapped), 'https://example.com/a');
});

test('unwrapDuckDuckGoLink returns null for a non-redirect href', () => {
  assert.equal(unwrapDuckDuckGoLink('https://example.com/plain'), null);
});

test('safeCandidates drops ads, existing domains, and search/social domains', () => {
  const results = [
    { href: 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://good.com/a'), isAd: false },
    { href: 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://sponsored.com/x'), isAd: true },
    { href: 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://good.com/already'), isAd: false },
    { href: 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://google.com/x'), isAd: false },
  ];
  const existingDomains = ['good.com']; // note: domain-level, so good.com/a is excluded too
  const candidates = safeCandidates(results, existingDomains);
  // Only the non-ad, non-existing, non-search result would remain -- but
  // good.com is excluded, sponsored is an ad, google is blocked => none.
  assert.deepEqual(candidates, []);
});

test('safeCandidates keeps a fresh, non-ad result on a new domain', () => {
  const results = [
    { href: 'https://duckduckgo.com/l/?uddg=' + encodeURIComponent('https://fresh.com/p'), isAd: false },
  ];
  assert.deepEqual(safeCandidates(results, ['good.com']), ['https://fresh.com/p']);
});