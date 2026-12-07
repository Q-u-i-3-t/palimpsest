// Failure circuit breaker for long 24/7 runs.
//
// If a persona's sites start blocking (Cloudflare "Just a moment", 403s,
// timeouts) or its list is mostly dead, grinding forward forever accomplishes
// nothing and just hammers blocked sites from your IP. This tracks
// consecutive failures and, past a threshold, tells the caller to back off
// for a while (and optionally rotate personas) instead of continuing.
//
// State is per-session and in-memory (a fresh run starts clean).

export interface BreakerState {
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  backoffUntil: number; // epoch ms; 0 = not backing off
}

export function newBreakerState(): BreakerState {
  return { consecutiveFailures: 0, consecutiveSuccesses: 0, backoffUntil: 0 };
}

export const FAILURE_THRESHOLD = 6;

// Record a page outcome. Returns true if this failure just tripped the
// breaker (caller should back off / rotate).
export function recordOutcome(state: BreakerState, ok: boolean): boolean {
  if (ok) {
    state.consecutiveSuccesses += 1;
    state.consecutiveFailures = 0;
    return false;
  }
  state.consecutiveFailures += 1;
  state.consecutiveSuccesses = 0;
  return state.consecutiveFailures >= FAILURE_THRESHOLD;
}

// Whether the caller should back off right now (breaker tripped and the
// backoff window hasn't elapsed).
export function isBackingOff(state: BreakerState, now: number = Date.now()): boolean {
  return state.backoffUntil > now;
}

// Puts the breaker into a backoff for a random-ish duration (seeded by the
// failure count so it grows with repeated trips). 15-45 min base.
export function startBackoff(state: BreakerState, rng: () => number = Math.random, now: number = Date.now()): number {
  const base = 15 * 60 * 1000;
  const extra = rng() * 30 * 60 * 1000;
  state.backoffUntil = now + base + extra;
  state.consecutiveFailures = 0; // reset so it needs a fresh run of failures
  return state.backoffUntil - now;
}