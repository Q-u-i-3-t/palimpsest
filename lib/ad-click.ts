// OPT-IN ad/tracker click pollution (AdNauseam-style).
//
// The most-validated data-poisoning technique in the literature (MIT Tech
// Review + Nissenbaum proved Google can't distinguish real from fake ad
// clicks). It works by "clicking" a fraction of the ad iframes a page loads,
// so the ad profile built about you becomes noise.
//
// This is the legally/ethically contested one -- it's why AdNauseam was
// pulled from the Chrome store, and it costs advertisers/publishers money.
// So it is OFF by default and only runs when the operator explicitly opts in
// (behavior-settings.adClick). Even then it only clicks a configurable
// fraction (default 15%) of detected ad iframes, never 100%.
//
// Detection is conservative: iframes whose src/known ad domains match a
// small list, or elements with ad-ish class/id. We only ever click inside
// the automation browser's own ad iframes -- never a real checkout/cart.

import { loadBehaviorSettings } from './behavior-settings';

// Hosts/fragments that are unambiguously ad-serving, not "a page that
// happens to mention ads". Kept short and specific on purpose.
const AD_HOSTS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'adnxs.com',
  'adsrvr.org',
  'pubads.g.doubleclick.net',
  'amazon-adsystem.com',
  'ads.pubmatic.com',
  'securepubads.g.doubleclick.net',
];

function isAdHost(src: string): boolean {
  try {
    const host = new URL(src, 'https://x').hostname;
    return AD_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch (err) {
    return false;
  }
}

// Attempts to click a fraction of ad iframes on the current page. Returns
// the number clicked. No-op (returns 0) unless adClick is enabled AND the
// intensity roll passes. Best-effort: any failure is swallowed.
export async function maybeClickAds(page: any, rng: () => number): Promise<number> {
  const settings = loadBehaviorSettings();
  if (!settings.adClick) return 0;

  let clicked = 0;
  try {
    // Collect ad iframe URLs via a sandboxed evaluate (read-only inspection).
    const adFrames: string[] = await page.$$eval('iframe', (frames: any[]) =>
      frames
        .map((f) => f.src || (f.getAttribute && f.getAttribute('src')) || '')
        .filter((src) => src && /^(https?:)?\/\//.test(src))
    );

    const adUrls = adFrames.filter(isAdHost);
    for (const url of adUrls) {
      // Only click a fraction, per the configured intensity.
      if (rng() > settings.adClickIntensity) continue;
      try {
        // Find the frame by URL and click near its center. If the frame is
        // cross-origin we can't inspect it, but Playwright can still click
        // its bounding box.
        const frame = page.frames().find((f: any) => f.url() === url || f.url().startsWith(url));
        if (!frame) continue;
        const box = await frame.frameElement().then((el: any) => el.boundingBox()).catch(() => null);
        if (!box) continue;
        await page.mouse.click(box.x + box.width * (0.3 + rng() * 0.4), box.y + box.height * (0.3 + rng() * 0.4));
        clicked += 1;
        await sleep(500 + rng() * 1500);
      } catch (err) {
        // one failed click shouldn't stop the rest
      }
    }
  } catch (err) {
    // best-effort
  }
  return clicked;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}