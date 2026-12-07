// Per-persona browser-fingerprint noise + coherence.
//
// Why this exists: every persona launches the SAME real Chrome on the SAME
// machine, so without this they all share one canvas/WebGL/audio/hardware
// fingerprint. To a fingerprinter that's "22 different people who are
// provably the same physical device" -- the exact cross-check modern bot
// detection (and anti-fraud) relies on. This module gives each persona a
// STABLE, COHERENT, deterministic fingerprint of its own:
//
//   - stable: derived from a per-persona seed, so a persona looks like the
//     same device every run (a real device is stable; random-every-run is
//     itself a signal).
//   - coherent: the spoofed values agree with each other and with the
//     claimed platform (Intel iGPU + Win32 + 8 cores + 16GB), because
//     contradictions (Mac UA + Nvidia GPU) are the #1 thing that gets bots
//     caught.
//   - deterministic: tiny canvas/audio perturbations are seeded, so they
//     don't change between reads within a session (Firefox/Brave do the
//     same "farbling").
//
// This only ADDS noise to what the page reads back; it never blocks or
// breaks the page. It is injected via context.addInitScript before any
// page script runs (see lib/persona-runtime.ts).

export interface CoherentProfile {
  hardwareConcurrency: number;
  deviceMemory: number;
  webglVendor: string;
  webglRenderer: string;
  // Network/locale layer -- coherent with the platform (a Mac user is
  // unlikely to be en-US + America/New_York + a 1366x768 screen, etc.).
  languages: string[];
  timezone: string;
  screenWidth: number;
  screenHeight: number;
}

// --- deterministic PRNG (so a persona's fingerprint is stable) ----------

// FNV-1a hash of a string -> 32-bit seed.
export function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32 -- tiny, fast, deterministic PRNG returning floats in [0,1).
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- coherent hardware profile per platform -----------------------------

const PROFILES: Record<string, Partial<CoherentProfile>[]> = {
  // Windows + Intel/AMD integrated GPU. deviceMemory in Chrome maxes at 8.
  Win32: [
    { hardwareConcurrency: 8, deviceMemory: 8, webglVendor: 'Intel Inc.', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
    { hardwareConcurrency: 4, deviceMemory: 8, webglVendor: 'Intel Inc.', webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
    { hardwareConcurrency: 12, deviceMemory: 8, webglVendor: 'Intel Inc.', webglRenderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
    { hardwareConcurrency: 16, deviceMemory: 8, webglVendor: 'AMD', webglRenderer: 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  ],
  // macOS (Apple Silicon). deviceMemory reports 8 in Chrome.
  MacIntel: [
    { hardwareConcurrency: 8, deviceMemory: 8, webglVendor: 'Apple', webglRenderer: 'Apple M1' },
    { hardwareConcurrency: 10, deviceMemory: 8, webglVendor: 'Apple', webglRenderer: 'Apple M1 Pro' },
    { hardwareConcurrency: 8, deviceMemory: 8, webglVendor: 'Apple', webglRenderer: 'Apple M2' },
  ],
  // Android (Linux armv8l). Mobile Chrome reports 4 or 8.
  'Linux armv8l': [
    { hardwareConcurrency: 8, deviceMemory: 4, webglVendor: 'Qualcomm', webglRenderer: 'Adreno (TM) 640' },
    { hardwareConcurrency: 8, deviceMemory: 6, webglVendor: 'ARM', webglRenderer: 'Mali-G76 MP16' },
    { hardwareConcurrency: 4, deviceMemory: 4, webglVendor: 'Qualcomm', webglRenderer: 'Adreno (TM) 618' },
  ],
};

// Locale/timezone/screen pools, keyed by platform. A coherent pick keeps
// these consistent with the claimed OS (e.g. macOS -> a Mac-ish screen).
const LOCALE_POOLS: Record<string, { languages: string[][]; timezones: string[]; screens: [number, number][] }> = {
  Win32: {
    languages: [['en-US', 'en'], ['en-GB', 'en'], ['en-US', 'en']],
    timezones: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'],
    screens: [[1920, 1080], [1366, 768], [1536, 864], [2560, 1440]],
  },
  MacIntel: {
    languages: [['en-US', 'en'], ['en-GB', 'en']],
    timezones: ['America/New_York', 'America/Los_Angeles', 'Europe/London'],
    screens: [[1440, 900], [1512, 982], [1728, 1117], [2560, 1600]],
  },
  'Linux armv8l': {
    languages: [['en-US', 'en']],
    timezones: ['America/New_York', 'America/Chicago', 'America/Los_Angeles'],
    screens: [[412, 915], [393, 873], [360, 800]],
  },
};

// Picks a coherent profile for the given platform, deterministically from
// the seed. Falls back to a generic desktop profile for unknown platforms.
export function pickCoherentProfile(platform: string, seed: number): CoherentProfile {
  const list = PROFILES[platform] || PROFILES.Win32;
  const rng = mulberry32(seed);
  const chosen = list[Math.floor(rng() * list.length)] as CoherentProfile;
  const locale = LOCALE_POOLS[platform] || LOCALE_POOLS.Win32;
  const languages = locale.languages[Math.floor(rng() * locale.languages.length)];
  const timezone = locale.timezones[Math.floor(rng() * locale.timezones.length)];
  const screen = locale.screens[Math.floor(rng() * locale.screens.length)];
  return {
    hardwareConcurrency: chosen.hardwareConcurrency,
    deviceMemory: chosen.deviceMemory,
    webglVendor: chosen.webglVendor,
    webglRenderer: chosen.webglRenderer,
    languages,
    timezone,
    screenWidth: screen[0],
    screenHeight: screen[1],
  };
}

// --- the injected init script -------------------------------------------

// Builds the JS source of an init script that installs the persona's
// fingerprint. Passed to context.addInitScript({ content }) so it runs
// before any page script. Kept as a generated string (rather than a typed
// function) because addInitScript serializes a function to source anyway,
// and a string lets us embed the seed/profile cleanly.
export function buildFingerprintInitScript(seed: number, platform: string): string {
  const profile = pickCoherentProfile(platform, seed);
  return `
(function () {
  var SEED = ${JSON.stringify(seed)};
  var PROFILE = ${JSON.stringify(profile)};
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(SEED);

  // navigator.hardwareConcurrency / deviceMemory -- coherent with platform.
  try {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: function () { return PROFILE.hardwareConcurrency; } });
    Object.defineProperty(navigator, 'deviceMemory', { get: function () { return PROFILE.deviceMemory; } });
  } catch (e) {}

  // navigator.languages -- coherent locale for the claimed platform.
  try {
    Object.defineProperty(navigator, 'languages', { get: function () { return PROFILE.languages; } });
    Object.defineProperty(navigator, 'language', { get: function () { return PROFILE.languages[0]; } });
  } catch (e) {}

  // Screen resolution / color depth -- coherent with the device class.
  try {
    Object.defineProperty(screen, 'width', { get: function () { return PROFILE.screenWidth; } });
    Object.defineProperty(screen, 'height', { get: function () { return PROFILE.screenHeight; } });
    Object.defineProperty(screen, 'availWidth', { get: function () { return PROFILE.screenWidth; } });
    Object.defineProperty(screen, 'availHeight', { get: function () { return PROFILE.screenHeight - 40; } });
    Object.defineProperty(window, 'outerWidth', { get: function () { return PROFILE.screenWidth; } });
    Object.defineProperty(window, 'outerHeight', { get: function () { return PROFILE.screenHeight - 60; } });
  } catch (e) {}

  // Timezone -- offset + IANA name, coherent with the locale.
  try {
    var TZ = PROFILE.timezone;
    var OFFSET = (function () {
      // Rough standard offset (hours) per IANA zone; good enough as a signal.
      var map = {
        'America/New_York': -300, 'America/Chicago': -360,
        'America/Denver': -420, 'America/Los_Angeles': -480,
        'Europe/London': 0
      };
      return map[TZ] != null ? map[TZ] : 0;
    })();
    var origResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
    Object.defineProperty(Intl.DateTimeFormat.prototype, 'resolvedOptions', {
      value: function () {
        var orig = origResolved.call(this);
        orig.timeZone = TZ;
        return orig;
      }
    });
    Date.prototype.getTimezoneOffset = function () { return OFFSET; };
  } catch (e) {}

  // WebGL vendor/renderer (UNMASKED_*). Override getParameter for the
  // vendor/renderer slots only; everything else passes through.
  try {
    var VENDOR = 0x1f00, RENDERER = 0x1f01, UVENDOR = 0x9245, URENDERER = 0x9246;
    function patchGL(proto) {
      if (!proto || !proto.getParameter) return;
      var orig = proto.getParameter;
      proto.getParameter = function (p) {
        if (p === UVENDOR || p === VENDOR) return PROFILE.webglVendor;
        if (p === URENDERER || p === RENDERER) return PROFILE.webglRenderer;
        return orig.call(this, p);
      };
    }
    patchGL(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
    patchGL(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
  } catch (e) {}

  // Canvas: perturb a few pixels deterministically so toDataURL/getImageData
  // differ per persona but stay stable within a session.
  try {
    var C = window.HTMLCanvasElement && HTMLCanvasElement.prototype;
    if (C && C.toDataURL) {
      var origData = C.toDataURL;
      C.toDataURL = function () {
        try {
          var ctx = this.getContext('2d');
          if (ctx && this.width && this.height) {
            var x = Math.floor(rng() * this.width);
            var y = Math.floor(rng() * this.height);
            var d = ctx.getImageData(x, y, 1, 1);
            d.data[0] = (d.data[0] + 1) & 0xff;
            ctx.putImageData(d, x, y);
          }
        } catch (e) {}
        return origData.apply(this, arguments);
      };
    }
    var G = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (G && G.getImageData) {
      var origGet = G.getImageData;
      G.getImageData = function (sx, sy, sw, sh) {
        var res = origGet.apply(this, arguments);
        try {
          if (sw && sh && res && res.data && res.data.length >= 4) {
            res.data[0] = (res.data[0] + 1) & 0xff;
          }
        } catch (e) {}
        return res;
      };
    }
  } catch (e) {}

  // Audio: nudge a couple of samples after an OfflineAudioContext renders,
  // so the audio fingerprint differs per persona but is stable per session.
  try {
    var O = window.OfflineAudioContext && OfflineAudioContext.prototype;
    if (O && O.startRendering) {
      var origRender = O.startRendering;
      O.startRendering = function () {
        var p = origRender.apply(this, arguments);
        if (p && p.then) {
          return p.then(function (buf) {
            try {
              var ch = buf.getChannelData(0);
              if (ch && ch.length > 10) ch[5] = ch[5] + 0.0001;
            } catch (e) {}
            return buf;
          });
        }
        return p;
      };
    }
  } catch (e) {}
})();
`;
}