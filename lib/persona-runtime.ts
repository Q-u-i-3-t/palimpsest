// Shared by every persona script (engine/*-session.js) and by the harness
// window's The Confuser. Each persona script uses this to run its own
// list solo; The Confuser uses the lower-level pieces (openPersonaContext,
// visitOneSite) directly so it can open one persona's window, visit a
// single page, close it, and move on to a different persona — the same
// single-site-visit behavior either way, just driven one page at a time
// instead of a whole list at once.

import { chromium } from 'playwright';
import { isSafeInternalLink } from './safe-links';
import { pickReferrer } from './referrers';
import { recordUrlOutcome } from './persona-url-health';
import { detectTrackers } from './page-trackers';
import { recordTrackersObserved } from './persona-tracker-observations';
import { loadPriorityDomains, loadObservations, weightedShuffle, urlWeight } from './persona-priority';
import { discoverNewUrls } from './persona-discovery';
import { dismissCookieBanner } from './cookie-banner';
import { buildFingerprintInitScript, hashSeed } from './fingerprint-overrides';
import { makeBehaviorRng, humanDwell, humanMoveToElement, humanScroll, maybeBacktrack, pauseFor } from './human-interaction';
import { decideRest, capRest } from './rest-cycles';
import { newBreakerState, recordOutcome, isBackingOff, startBackoff } from './circuit-breaker';
import { maybeClickAds } from './ad-click';

// How many extra pages to follow into a site after landing on it, so a
// visit looks like someone actually browsing instead of just loading a
// homepage and leaving.
const MAX_DEPTH_PER_SITE = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// After landing on a site, follows a few more same-site links (it reads the
// links off the page, moves the mouse toward one, and navigates directly --
// never an actual click on an ad/cart, per the safe-links filter) so the
// visit looks like actual browsing instead of one page load per site.
async function browseDeeper(page: any, landingUrl: string, rng: () => number, seenUrls: string[]): Promise<void> {
  let currentUrl = landingUrl;

  for (let i = 0; i < MAX_DEPTH_PER_SITE; i++) {
    // Read a little before deciding where to go (human-ish).
    await humanScroll(page, rng);
    // Move toward a real element (a link/image), not empty space.
    await humanMoveToElement(page, rng);
    // Occasionally go back / revisit instead of only moving forward.
    if (maybeBacktrack(page, rng, seenUrls)) {
      currentUrl = page.url();
      continue;
    }
    const pause = pauseFor(rng);
    await sleep(pause);

    const links = await page.$$eval('a[href]', (anchors: any[]) =>
      anchors.map((a) => ({ href: a.href, rel: a.rel || '' }))
    );
    const candidates = links.filter((link: { href: string; rel: string }) => isSafeInternalLink(link.href, link.rel, currentUrl));

    if (candidates.length === 0) {
      console.log('  No safe links to go deeper on here — moving to the next site.');
      break;
    }

    const next = candidates[Math.floor(Math.random() * candidates.length)];
    console.log(`  Going deeper: ${next.href}`);
    // Move the mouse toward a real element before navigating, so the
    // session has human pointer motion (a teleport-free path between
    // elements is a strong human signal).
    await humanMoveToElement(page, rng);
    // The real referrer for this hop is just the page we're already on --
    // Playwright doesn't set that automatically for a goto() the way a
    // real click would, so it has to be passed in by hand.
    await page.goto(next.href, { waitUntil: 'domcontentloaded', referer: currentUrl });
    currentUrl = next.href;
    seenUrls.push(next.href);

    const dwell = humanDwell(rng);
    console.log(`  Reading for ${Math.round(dwell / 1000)}s before going deeper...`);
    await sleep(dwell);
  }
}

// Opens one persona's persistent browser context, presenting as the
// device fingerprint that persona defines (see DEVICE in each
// engine/*-session.js file) rather than one fingerprint shared by every
// persona — same viewport/user-agent/pixel-density everywhere would let
// a tracker tell "these six profiles are the same physical device" even
// with cookies and browsing history kept apart. Uses the real,
// already-installed Google Chrome instead of downloading Playwright's own
// separate Chromium build — the persona still gets its own isolated
// profile folder, this only picks which browser binary runs it.
async function openPersonaContext(profileDir: string, device: any, file?: string): Promise<any> {
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chrome',
    headless: false,
    chromiumSandbox: true,
    ...device.playwright,
  });

  // Playwright's device profiles don't cover navigator.platform, so set
  // it by hand to match the OS the rest of the fingerprint claims,
  // instead of leaking this machine's real one.
  await context.addInitScript((platform: string) => {
    Object.defineProperty(navigator, 'platform', { get: () => platform });
  }, device.platform);

  // Per-persona fingerprint noise + coherence (canvas/WebGL/audio/hardware)
  // so every persona looks like a DIFFERENT, internally-consistent physical
  // device rather than 22 clones of this one machine. Seeded from the
  // persona file so it's stable run to run (a real device is stable).
  if (file) {
    const seed = hashSeed(file);
    await context.addInitScript({ content: buildFingerprintInitScript(seed, device.platform) });
  }

  return context;
}

// Visits one URL in an already-open persona context: navigates, pauses,
// then browses a couple of links deeper — the one-site-visit behavior
// every persona uses, whether it's running its own list top to bottom or
// The Confuser is calling it one page at a time.
//
// file is that persona's own engine/*-session.js filename, same as
// runPersonaSession takes below -- when given, whichever known trackers
// (see lib/page-trackers.js) show up while this landing page loads get
// recorded against this exact url, keyed by that file, in
// engine/persona-tracker-observations.json. Only the landing page is
// watched, not the deeper links browseDeeper follows after it, since
// those aren't part of any persona's own configured URL list. Optional so
// callers that don't care about this (none exist today, but nothing
// requires passing it) still work.
async function visitOneSite(context: any, url: string, file?: string, rng?: () => number, seenUrls?: string[]): Promise<void> {
  const page = context.pages()[0] || (await context.newPage());
  const behavior = rng || makeBehaviorRng(file || url);
  const seen = seenUrls || [url];
  // A landing visit needs a synthetic referrer -- there's no real
  // previous page in this session to credit it to, so it's picked to
  // look like it came from a search result, a social link, or nowhere
  // (a bookmark/typed URL), the same mix real traffic has.
  const referer = pickReferrer(url);
  console.log(`Visiting ${url}${referer ? ` (referred by ${referer})` : ' (direct, no referrer)'}`);
  const { trackers } = await detectTrackers(page, () =>
    page.goto(url, { waitUntil: 'domcontentloaded', ...(referer ? { referer } : {}) })
  );
  if (file) recordTrackersObserved(file, url, trackers);

  // If we landed on a Cloudflare/Akamai "verify you're human" interstitial,
  // wait a few seconds for it to auto-clear (real browsers pass these), then
  // re-read the page once. If it doesn't clear, we just move on.
  const title = await page.title().catch(() => '');
  if (/just a moment|verify you are human|client challenge|press (and|&) hold|checking your browser/i.test(title)) {
    console.log('  Hit a bot-check interstitial, waiting for it to clear...');
    await sleep(5000 + Math.random() * 5000);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  }

  // Dismiss cookie/consent popups like a real user would, so the page is
  // readable and the visit doesn't look automated.
  const dismissed = await dismissCookieBanner(page);
  if (dismissed) console.log('  Dismissed a cookie/consent banner.');

  // Settle in like a person: brief pause, move the mouse toward a real
  // element, scroll, then a varied read before moving on.
  await sleep(pauseFor(behavior, 400, 1500));
  await humanMoveToElement(page, behavior);
  await humanScroll(page, behavior);

  const dwell = humanDwell(behavior);
  console.log(`  Reading for ${Math.round(dwell / 1000)}s before going deeper...`);
  await sleep(dwell);

  // OPT-IN ad-click pollution (no-op unless the operator enabled it).
  const adsClicked = await maybeClickAds(page, behavior);
  if (adsClicked > 0) console.log(`  Clicked ${adsClicked} ad iframe(s).`);

  await browseDeeper(page, url, behavior, seen);
}

// Runs a session for one persona: opens its context, visits a random
// subset of its own URL list (see pickSessionUrls in
// lib/persona-priority.js -- not the same handful of URLs, or even the
// same number of them, every time), tries once to discover a brand-new
// URL to add to its list (see lib/persona-discovery.js), closes. What
// each persona script does when run on its own (node
// engine/rancher-session.js) and what the idle-triggered background
// engine calls too. The Confuser does not use this — it drives
// openPersonaContext/visitOneSite directly so it can mix pages across
// personas instead of finishing one list at a time, and doesn't attempt
// discovery itself.
//
// file is that persona's own engine/*-session.js filename (e.g.
// 'rancher-session.js') -- recordUrlOutcome needs it to know which file
// to edit if a URL ends up getting removed. A URL failing here doesn't
// stop the rest of the session (same resilience The Confuser already
// has); it's just recorded as a failure and the session moves on, same
// as a URL failing a manual persona-smoke-test check would be.
async function runPersonaSession(profileDir: string, urls: string[], device: any, file: string): Promise<void> {
  const context = await openPersonaContext(profileDir, device, file);
  // One behavior RNG per session, so pointer/scroll/dwell vary within a run
  // but are reproducible from the persona seed + a random salt.
  const rng = makeBehaviorRng(file);
  const priorityDomains = loadPriorityDomains();
  const observations = loadObservations();
  const { loadBehaviorSettings } = require('./behavior-settings');
  const behavior = loadBehaviorSettings();
  const breaker = newBreakerState();
  // Pages seen this session, for occasional backtrack/revisit. Reset each
  // pass so it doesn't grow without bound over a 24/7 run.
  let seenUrls: string[] = [];
  try {
    // Visits the persona's ENTIRE list, then reshuffles and goes again,
    // looping (and discovering new URLs in bulk each pass) until stopped.
    while (true) {
      // Circuit breaker: if we're in a backoff window, rest until it ends.
      if (behavior.circuitBreaker && isBackingOff(breaker)) {
        const wait = breaker.backoffUntil - Date.now();
        console.log(`[${file}] backing off for ${Math.round(wait / 1000)}s after repeated failures.`);
        await sleep(wait);
      }

      const urlsToVisit = weightedShuffle([...urls], (url) =>
        urlWeight(file, url, { priorityDomains, observations })
      );
      if (urlsToVisit.length === 0) break;
      seenUrls = [];

      for (const url of urlsToVisit) {
        try {
          seenUrls.push(url);
          await visitOneSite(context, url, file, rng, seenUrls);
          recordUrlOutcome(file, url, true);
          if (behavior.circuitBreaker) recordOutcome(breaker, true);
        } catch (err: any) {
          console.error(`Failed to visit ${url}: ${err.message}`);
          if (recordUrlOutcome(file, url, false)) {
            const index = urls.indexOf(url);
            if (index !== -1) urls.splice(index, 1);
          }
          // Circuit breaker: a run of failures trips a backoff.
          if (behavior.circuitBreaker && recordOutcome(breaker, false)) {
            const ms = startBackoff(breaker, rng);
            console.log(`[${file}] ${6}+ failures in a row -- backing off ${Math.round(ms / 1000)}s.`);
            break;
          }
        }
      }

      // Bulk-discover a batch of new URLs each pass so the list keeps
      // growing toward the (high) cap over a long 24/7 run.
      await discoverNewUrls(context, urls, file, 25);

      // Human-like rest cycle (night sleep, breaks, occasional away time).
      if (behavior.restCycles) {
        const rest = capRest(decideRest(rng).restMs);
        if (rest > 0) {
          console.log(`[${file}] resting ${Math.round(rest / 60000)} min before the next pass.`);
          await sleep(rest);
        }
      }
    }
  } finally {
    await context.close();
  }
}

export { openPersonaContext, visitOneSite, runPersonaSession };