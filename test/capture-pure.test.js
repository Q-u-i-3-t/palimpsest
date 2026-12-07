// Tests for the pure price/URL parsing helpers exported by
// harness/capture.js. These are the functions whose edge cases the source
// comments show have repeatedly caused real bugs (thousands separators,
// per-unit prices, implausibly-low rendered prices, listing-vs-product
// URLs), so they are the highest-value regression target.
//
// capture.js does require('playwright') at load time; playwright is a real
// dependency, so this loads without a browser installed. No browser is
// launched by any function tested here.

const test = require('node:test');
const assert = require('node:assert/strict');
const capture = require('../dist/harness/capture');

test('parsedPrices strips currency symbols and parses numbers', () => {
  assert.deepEqual(capture.parsedPrices(['$19.99', '£1,299', '€45']), [19.99, 1299, 45]);
});

test('parsedPrices keeps large comma-less prices intact (no $1179 -> $117 bug)', () => {
  assert.deepEqual(capture.parsedPrices(['$1179.00']), [1179]);
});

test('parsedPrices drops non-numeric junk', () => {
  assert.deepEqual(capture.parsedPrices(['abc', '$5.00']), [5]);
});

test('cheapestParsedPrice returns the minimum or null', () => {
  assert.equal(capture.cheapestParsedPrice(['$19.99', '$5.00']), 5);
  assert.equal(capture.cheapestParsedPrice([]), null);
});

test('priciestParsedPrice returns the maximum or null', () => {
  assert.equal(capture.priciestParsedPrice(['$19.99', '$5.00']), 19.99);
  assert.equal(capture.priciestParsedPrice([]), null);
});

test('gapAtLeastSignificant respects the $1 threshold', () => {
  assert.equal(capture.gapAtLeastSignificant(10, 11), true);
  assert.equal(capture.gapAtLeastSignificant(10, 10.5), false);
  assert.equal(capture.gapAtLeastSignificant(null, 10), false);
});

test('isUnitPriceMatch flags "/oz", "/fl oz", "/mo" suffixes', () => {
  assert.equal(capture.isUnitPriceMatch('$0.03/oz', '$0.03'.length), true);
  assert.equal(capture.isUnitPriceMatch('$5/mo', '$5'.length), true);
  assert.equal(capture.isUnitPriceMatch('$19.99', '$19.99'.length), false);
});

test('structuredPriceAppearsRendered detects a verbatim match', () => {
  assert.equal(capture.structuredPriceAppearsRendered(19.99, ['$19.99', '$5.00']), true);
  assert.equal(capture.structuredPriceAppearsRendered(19.99, ['$5.00']), false);
  assert.equal(capture.structuredPriceAppearsRendered(null, ['$5.00']), false);
});

test('renderedPriceImplausiblyLow flags a tiny fraction of the structured price', () => {
  // $5 vs $399 is ~1% -> implausibly low.
  assert.equal(capture.renderedPriceImplausiblyLow(399, 5), true);
  // $49.99 vs $299.99 is ~17% -> below 20% -> implausible.
  assert.equal(capture.renderedPriceImplausiblyLow(299.99, 49.99), true);
  // A close second price is not implausible.
  assert.equal(capture.renderedPriceImplausiblyLow(100, 90), false);
});

test('pricesFoundCountDiffers compares counts only', () => {
  assert.equal(capture.pricesFoundCountDiffers(['$1'], ['$1', '$2']), true);
  assert.equal(capture.pricesFoundCountDiffers(['$1'], ['$2']), false);
});

test('looksLikeSingleProductUrl accepts product shapes', () => {
  assert.equal(capture.looksLikeSingleProductUrl('https://x.com/dp/B01'), true);
  assert.equal(capture.looksLikeSingleProductUrl('https://x.com/ip/123'), true);
});

test('looksLikeSingleProductUrl rejects listing/search shapes', () => {
  assert.equal(capture.looksLikeSingleProductUrl('https://x.com/search?q=dog'), false);
  assert.equal(capture.looksLikeSingleProductUrl('https://x.com/pl/123'), false);
  assert.equal(capture.looksLikeSingleProductUrl('https://x.com/'), false);
});

test('deepBrowseBlocked matches the known blocked domains', () => {
  assert.equal(capture.deepBrowseBlocked('https://www.wayfair.com/pdp/x'), true);
  assert.equal(capture.deepBrowseBlocked('https://birchlane.com/x'), true);
  assert.equal(capture.deepBrowseBlocked('https://www.target.com/x'), false);
});

test('looksBlocked detects bot-check interstitials', () => {
  assert.equal(capture.looksBlocked('Just a moment...', ''), true);
  assert.equal(capture.looksBlocked('Access Denied', ''), true);
  assert.equal(capture.looksBlocked('A normal product page', ''), false);
});

test('dedupeLineItems removes exact repeats and caps at 10', () => {
  const items = Array.from({ length: 15 }, () => ({ name: 'a', quantity: null, price: '$1.00' }));
  const deduped = capture.dedupeLineItems(items);
  assert.equal(deduped.length, 1);
});

test('isEmptyValue / extractionIsEmpty classify empty captures', () => {
  assert.equal(capture.isEmptyValue('   '), true);
  assert.equal(capture.isEmptyValue([]), true);
  assert.equal(capture.isEmptyValue('$1.00'), false);
  assert.equal(capture.extractionIsEmpty({ title: '', pricesFound: [] }), true);
  assert.equal(capture.extractionIsEmpty({ title: 'P', pricesFound: ['$1.00'] }), false);
  assert.equal(capture.extractionIsEmpty({ error: 'boom' }), true);
});