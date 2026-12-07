// Standalone, manual-only script for one persona (the sourdough snob). No
// idle trigger, no scheduling, no other personas — just open the profile,
// browse the list below, close.
//
// Run with: node engine/sourdough-snob-session.js

import { userDataDirPath } from '../lib/app-paths';
import { runPersonaSession } from '../lib/persona-runtime';
import { applyUrlOverrides } from '../lib/persona-url-overrides';

const PROFILE_DIR = userDataDirPath('profiles', 'sourdough-snob');

// This persona's own device fingerprint — distinct from every other persona
// so they don't all look like the same physical device to a fingerprinting
// script. Must stay Chrome-based (never a Safari descriptor): this always
// launches real Chrome.
const DEVICE = {
  playwright: {
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.7922.34 Safari/537.36',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: false,
    defaultBrowserType: 'chromium',
  },
  platform: 'MacIntel',
};

// Localhost placeholders -- not used while ACTIVE_URLS (below) points at
// REAL_URLS, but kept here to switch back to if this persona ever needs
// to run against localhost again.
const DEV_URLS = [
  'http://localhost:3000/page-1',
  'http://localhost:3000/page-2',
  'http://localhost:3000/page-3',
  'http://localhost:3000/page-4',
  'http://localhost:3000/page-5',
  'http://localhost:3000/page-6',
  'http://localhost:3000/page-7',
  'http://localhost:3000/page-8',
  'http://localhost:3000/page-9',
  'http://localhost:3000/page-10',
];

// Real, vetted target URLs -- this persona's actual site list.
const REAL_URLS = [
  'https://www.theperfectloaf.com/',
  'https://www.kingarthurbaking.com/recipes',
  'https://sourdough.com/',
  'https://www.thefreshloaf.com/',
  'https://www.theperfectloaf.com/recipes',
  'https://www.kingarthurbaking.com/blog',
  'https://www.thefreshloaf.com/forum',
  'https://sourdoughlibrary.com/',
  'https://www.maurizio.com/',
  'https://www.bbcgoodfood.com/recipes/sourdough-bread',
];

applyUrlOverrides('sourdough-snob-session.js', REAL_URLS);

const ACTIVE_URLS = REAL_URLS;

async function runSession() {
  return runPersonaSession(PROFILE_DIR, ACTIVE_URLS, DEVICE, 'sourdough-snob-session.js');
}

export { runSession, PROFILE_DIR, DEV_URLS, REAL_URLS, ACTIVE_URLS, DEVICE };

// Only run immediately when launched directly, not when main.js requires it.
if (require.main === module) {
  runSession();
}
