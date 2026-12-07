// Human-like rest cycles for 24/7 operation.
//
// A real person sleeps and takes breaks. A process that runs at a perfectly
// steady pace with "no interruption during the night" is a textbook bot
// signal (it's called out explicitly in the bot-detection literature). This
// module decides, given the current time and a per-session RNG, how long to
// "rest" before the next burst of activity:
//
//   - Night (roughly midnight-6am local): long sleeps, like a person asleep.
//   - Workday: mostly active, with occasional short breaks.
//   - Random: rare multi-hour "away" gaps any time (lunch, errands, etc.).
//
// Returns a rest duration in ms (0 = keep going now).

export interface RestDecision {
  restMs: number;
  reason: string;
}

// Decides how long to rest before the next activity burst. `rng` is the
// per-session behavior RNG so the decision is reproducible within a run.
//
// NOTE: no night sleep -- the engine runs around the clock. Only occasional
// short breaks and rare longer "away" gaps, regardless of the hour.
export function decideRest(rng: () => number): RestDecision {
  // Rare long "away" gap any time (lunch, errands) -- ~3% of decisions.
  if (rng() < 0.03) {
    const restMs = (20 + rng() * 90) * 60 * 1000; // 20-110 min
    return { restMs, reason: 'away' };
  }

  // Daytime-style pacing at all hours: mostly active, occasional short break.
  if (rng() < 0.15) {
    const restMs = (3 + rng() * 12) * 60 * 1000; // 3-15 min
    return { restMs, reason: 'break' };
  }

  return { restMs: 0, reason: 'active' };
}

// Caps a rest so a single decision can't sleep for an absurd time. 4 hours
// max per decision.
export function capRest(restMs: number, maxMs = 4 * 60 * 60 * 1000): number {
  return Math.min(restMs, maxMs);
}