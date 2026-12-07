// Human-like browser interaction helpers.
//
// Why: bot detection in 2025-2026 leans heavily on BEHAVIORAL entropy --
// mouse path curvature, scroll acceleration, dwell-time variance, and
// time-to-first-interaction. A tool that navigates with page.goto(), waits
// a fixed 4-12s, and never moves the mouse is trivially flagged. These
// helpers add realistic, seeded-but-varied micro-behavior:
//
//   - curved (Bezier-ish) mouse paths with jitter, not teleporting
//   - scroll with acceleration/deceleration and variable distance
//   - log-normal-ish dwell times (a few short, a few long) instead of uniform
//   - a randomized "read" delay before the first interaction
//
// Everything here is best-effort: any failure (page closed, element gone)
// is swallowed so a flaky page never takes a session down.

import { hashSeed, mulberry32 } from './fingerprint-overrides';

// A per-session RNG so a persona's behavior is varied but reproducible
// within a run. Seeded from the persona file + a random salt.
export function makeBehaviorRng(file: string): () => number {
  return mulberry32(hashSeed(file) ^ (Math.floor(Math.random() * 0xffffffff) >>> 0));
}

// Roughly log-normal dwell: mostly moderate, occasionally short or long.
// Returns milliseconds in [MIN, MAX].
export function humanDwell(rng: () => number, minMs = 2500, maxMs = 15000): number {
  // Sum of two uniforms -> triangular-ish, then skew with a power curve.
  let u = (rng() + rng()) / 2;
  u = Math.pow(u, 1.6); // bias toward shorter, with a tail toward longer
  return Math.round(minMs + u * (maxMs - minMs));
}

// Moves the mouse to (x,y) along a jittered multi-segment path rather than
// teleporting. Uses several small steps with perpendicular noise.
export async function humanMouseMove(page: any, x: number, y: number, rng: () => number): Promise<void> {
  try {
    const steps = 6 + Math.floor(rng() * 8);
    // Start from a random-ish current position near the target's vicinity.
    let cx = x + (rng() - 0.5) * 400;
    let cy = y + (rng() - 0.5) * 400;
    await page.mouse.move(cx, cy);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      // ease-in-out
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const nx = cx + (x - cx) * e + (rng() - 0.5) * 12;
      const ny = cy + (y - cy) * e + (rng() - 0.5) * 12;
      await page.mouse.move(nx, ny);
      await sleep(8 + rng() * 20);
    }
    // A tiny overshoot-and-settle, like a real hand.
    await page.mouse.move(x + (rng() - 0.5) * 6, y + (rng() - 0.5) * 6);
  } catch (err) {
    // best-effort
  }
}

// Scrolls the page a random amount with acceleration/deceleration and a
// couple of pauses, then maybe a small scroll back up (re-reading).
export async function humanScroll(page: any, rng: () => number): Promise<void> {
  try {
    const total = 300 + Math.floor(rng() * 1200);
    const steps = 8 + Math.floor(rng() * 10);
    let scrolled = 0;
    for (let i = 0; i < steps; i++) {
      const t = (i + 1) / steps;
      // accelerate then decelerate
      const speed = Math.sin(t * Math.PI);
      const delta = (total / steps) * (0.4 + speed);
      await page.mouse.wheel(0, delta);
      scrolled += delta;
      await sleep(20 + rng() * 60);
    }
    // Occasionally drift back up a little, like someone re-reading.
    if (rng() < 0.4) {
      await page.mouse.wheel(0, -(100 + rng() * 300));
      await sleep(200 + rng() * 400);
    }
  } catch (err) {
    // best-effort
  }
}

// A short randomized pause. Returns the ms chosen.
export function pauseFor(rng: () => number, minMs = 300, maxMs = 1200): number {
  return Math.round(minMs + rng() * (maxMs - minMs));
}

// Moves the mouse toward a real element's center (a link/image the persona
// "reads"), then to a nearby point -- the human signature from the
// mouse-dynamics literature is movement *between HTML elements*, not random
// empty space. Picks a visible anchor at random from a[href], img, [role=link].
// Returns true if it moved to an element, false if none were found.
export async function humanMoveToElement(page: any, rng: () => number): Promise<boolean> {
  try {
    const boxes: { x: number; y: number; w: number; h: number }[] = await page.$$eval(
      'a[href], img, [role="link"], button',
      (els: any[]) =>
        els
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height };
          })
          .filter((b) => b.w > 4 && b.h > 4 && b.x >= 0 && b.y >= 0)
    );
    if (boxes.length === 0) return false;
    const b = boxes[Math.floor(rng() * boxes.length)];
    // Aim near the center with a little human imprecision.
    const tx = b.x + b.w * (0.35 + rng() * 0.3);
    const ty = b.y + b.h * (0.35 + rng() * 0.3);
    await humanMouseMove(page, tx, ty, rng);
    return true;
  } catch (err) {
    return false;
  }
}

// Occasionally navigate back (re-reading) or re-visit a page seen earlier
// this session -- real users don't only move forward. Returns true if it
// navigated. `seenUrls` is mutated: the current url is pushed on forward
// navigation by the caller; here we may pop one to revisit.
export async function maybeBacktrack(page: any, rng: () => number, seenUrls: string[]): Promise<boolean> {
  try {
    const roll = rng();
    // ~12% go back, ~6% revisit an earlier page, else forward.
    if (roll < 0.12) {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null);
      await sleep(pauseFor(rng, 500, 2000));
      return true;
    }
    if (roll < 0.18 && seenUrls.length > 1) {
      // Revisit a random earlier page (not the current one).
      const idx = Math.floor(rng() * (seenUrls.length - 1));
      const target = seenUrls[idx];
      await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => null);
      await sleep(pauseFor(rng, 500, 2000));
      return true;
    }
    return false;
  } catch (err) {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}