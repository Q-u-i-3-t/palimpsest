// Tests for lib/safe-links.js -- the conservative "is this link safe to
// follow on its own?" filter shared by the engine and the harness.
//
// Kept to the pure, exported function only: isSafeInternalLink touches no
// filesystem, network, or browser, so these run anywhere with zero setup.

const test = require('node:test');
const assert = require('node:assert/strict');
const { isSafeInternalLink } = require('../dist/lib/safe-links');

const HOME = 'https://shop.example.com/';

test('allows a different same-site path', () => {
  assert.equal(isSafeInternalLink('https://shop.example.com/p/123', '', HOME), true);
});

test('rejects a link that leaves the current site', () => {
  assert.equal(isSafeInternalLink('https://other.example.com/p', '', HOME), false);
});

test('rejects the current page linking to itself', () => {
  assert.equal(isSafeInternalLink(HOME, '', HOME), false);
});

test('rejects rel="sponsored" and rel="nofollow"', () => {
  assert.equal(isSafeInternalLink('https://shop.example.com/p', 'sponsored', HOME), false);
  assert.equal(isSafeInternalLink('https://shop.example.com/p', 'nofollow', HOME), false);
});

test('rejects commerce/account path segments as whole segments', () => {
  for (const seg of ['cart', 'checkout', 'login', 'account', 'sspa']) {
    assert.equal(
      isSafeInternalLink(`https://shop.example.com/${seg}`, '', HOME),
      false,
      `expected /${seg} to be blocked`
    );
  }
});

test('does not misfire on words that merely contain a blocked segment', () => {
  // "adidas" contains "ad" but is not the whole segment "ad".
  assert.equal(isSafeInternalLink('https://shop.example.com/adidas', '', HOME), true);
  assert.equal(isSafeInternalLink('https://shop.example.com/gadget', '', HOME), true);
});

test('rejects unambiguous blocked substrings in path or query', () => {
  assert.equal(isSafeInternalLink('https://shop.example.com/p?utm_source=x', '', HOME), false);
  assert.equal(isSafeInternalLink('https://shop.example.com/affiliate/p', '', HOME), false);
  assert.equal(isSafeInternalLink('https://shop.example.com/doubleclick', '', HOME), false);
});

test('returns false for a malformed URL rather than throwing', () => {
  assert.equal(isSafeInternalLink('not a url', '', HOME), false);
});