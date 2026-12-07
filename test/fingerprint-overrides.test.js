// Tests for lib/fingerprint-overrides.ts pure logic -- deterministic
// seeding and coherent per-platform profile selection. The injected init
// script string is exercised by hand (it needs a real browser), but the
// seed/PRNG/profile math is deterministic and testable.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  hashSeed,
  mulberry32,
  pickCoherentProfile,
  buildFingerprintInitScript,
} = require('../dist/lib/fingerprint-overrides');

test('hashSeed is deterministic and order-sensitive', () => {
  assert.equal(hashSeed('rancher-session.js'), hashSeed('rancher-session.js'));
  assert.notEqual(hashSeed('rancher-session.js'), hashSeed('comedian-session.js'));
});

test('mulberry32 is deterministic for a given seed', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  for (let i = 0; i < 20; i++) {
    assert.equal(a(), b());
  }
});

test('mulberry32 stays in [0,1)', () => {
  const r = mulberry32(999);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1, `value ${v} out of range`);
  }
});

test('pickCoherentProfile is deterministic per (platform, seed)', () => {
  const p1 = pickCoherentProfile('Win32', hashSeed('rancher-session.js'));
  const p2 = pickCoherentProfile('Win32', hashSeed('rancher-session.js'));
  assert.deepEqual(p1, p2);
});

test('pickCoherentProfile returns a fully-populated profile', () => {
  for (const platform of ['Win32', 'MacIntel', 'Linux armv8l']) {
    const p = pickCoherentProfile(platform, 42);
    assert.equal(typeof p.hardwareConcurrency, 'number');
    assert.equal(typeof p.deviceMemory, 'number');
    assert.ok(p.webglVendor.length > 0);
    assert.ok(p.webglRenderer.length > 0);
  }
});

test('different personas get (very likely) different profiles', () => {
  // Across the 22 persona seeds, we should see more than one distinct
  // hardware profile -- otherwise they'd all be clones.
  const files = [
    'rancher-session.js', 'comedian-session.js', 'yacht-bro-session.js',
    'cheapskate-session.js', 'jetsetter-session.js', 'train-enthusiast-session.js',
    'cant-poop-session.js', 'cant-not-poop-session.js', 'bodybuilder-session.js',
    'endurance-athlete-session.js', 'tech-maximalist-session.js', 'luddite-session.js',
    'carnivore-session.js', 'vegan-session.js', 'car-guy-session.js',
    'birdwatcher-session.js', 'north-oaks-session.js', 'welding-session.js',
    'early-retiree-session.js', 'expecting-parent-session.js', 'bat-fan-session.js',
    'salamander-lover-session.js',
  ];
  const profiles = new Set(files.map((f) => JSON.stringify(pickCoherentProfile('Win32', hashSeed(f)))));
  assert.ok(profiles.size > 1, 'personas should not all share one profile');
});

test('buildFingerprintInitScript embeds the seed and profile', () => {
  const script = buildFingerprintInitScript(123456, 'Win32');
  assert.match(script, /hardwareConcurrency/);
  assert.match(script, /webglRenderer/);
  assert.match(script, /toDataURL/);
  assert.match(script, /"SEED": 123456|SEED = 123456/);
});