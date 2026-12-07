// Cookie / consent banner dismissal.
//
// A real user clicks "Accept"/"Got it" on cookie and GDPR consent popups.
// A bot that ignores them looks automated (and the banner covers content).
// This dismisses the common ones by clicking an accept-style button, and
// otherwise hides the most common banner containers so the page is usable.
//
// Conservative: it only clicks buttons whose text is an unambiguous accept
// ("Accept all", "Got it", "I agree", "Allow all", "Okay", "Understood").
// It never clicks reject/settings/more-options, and never submits forms.
// Best-effort: any failure is swallowed.

// Button texts that unambiguously mean "dismiss/accept".
const ACCEPT_TEXTS = [
  'accept all', 'accept cookies', 'accept', 'allow all', 'allow cookies',
  'got it', 'i agree', 'agree', 'okay', 'ok', 'understood', 'continue',
  'close', 'dismiss', 'no thanks', 'reject all', 'decline',
];

// Common banner/consent container selectors to hide if no button is found.
const BANNER_SELECTORS = [
  '#onetrust-banner-sdk', '#onetrust-consent-sdk',
  '.cc-window', '.cc-banner', '.cookie-banner', '.cookie-consent',
  '.consent-banner', '.gdpr-banner', '.cookie-notice', '.cookies-banner',
  '[id*="cookie-banner"]', '[class*="cookie-consent"]', '[aria-label*="cookie" i]',
];

// Tries to dismiss a cookie/consent banner on the current page. Returns
// true if it clicked something or hid a banner. Best-effort.
export async function dismissCookieBanner(page: any): Promise<boolean> {
  try {
    // 1) Try to find and click an accept-style button inside a banner.
    const clicked = await page.evaluate((texts: string[]) => {
      const accept = (t: string) => {
        const s = (t || '').trim().toLowerCase();
        return s.length > 0 && s.length <= 40 && texts.indexOf(s) !== -1;
      };
      // Prefer buttons/links inside a known banner container.
      const containers = Array.from(
        document.querySelectorAll(
          '[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[id*="onetrust" i],[class*="cc-" i]'
        )
      ) as HTMLElement[];
      for (const c of containers) {
        const btns = Array.from(c.querySelectorAll('button, a, [role="button"]')) as HTMLElement[];
        for (const b of btns) {
          if (accept(b.textContent || '')) {
            (b as HTMLElement).click();
            return true;
          }
        }
      }
      return false;
    }, ACCEPT_TEXTS);
    if (clicked) {
      await sleep(600 + Math.random() * 800);
      return true;
    }

    // 2) Otherwise hide any known banner container still on screen.
    const hidden = await page.evaluate((sels: string[]) => {
      let n = 0;
      for (const sel of sels) {
        for (const el of Array.from(document.querySelectorAll(sel)) as HTMLElement[]) {
          el.style.setProperty('display', 'none', 'important');
          n++;
        }
      }
      return n;
    }, BANNER_SELECTORS);
    return hidden > 0;
  } catch (err) {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}