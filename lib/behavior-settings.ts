// Tunable behavior settings for the noise engine -- separate from
// autorun-settings (which is just on/off + runs-per-day). These control the
// 24/7 realism features: rest cycles, circuit breaker, discovery rate
// limiting, and the OPT-IN ad-click pollution.
//
// Stored as JSON in the user-data dir. Defaults are the safe ones: rest
// cycles / circuit breaker / rate limiting ON, ad-clicking OFF (it's the
// legally/ethically spicy one -- explicit opt-in only).

import fs from 'fs';
import { userDataPath } from './app-paths';

export interface BehaviorSettings {
  // Take human-like rest breaks (night sleep, occasional multi-hour away).
  restCycles: boolean;
  // Back off after repeated failures instead of grinding forever.
  circuitBreaker: boolean;
  // Rate-limit DuckDuckGo discovery so we don't get the IP blocked.
  discoveryRateLimit: boolean;
  // OPT-IN: click a fraction of detected ad iframes (AdNauseam-style).
  adClick: boolean;
  // Fraction of ads to click when adClick is on (0..1).
  adClickIntensity: number;
}

const DEFAULTS: BehaviorSettings = {
  restCycles: true,
  circuitBreaker: true,
  discoveryRateLimit: true,
  adClick: false,
  adClickIntensity: 0.15,
};

const SETTINGS_FILE = userDataPath('engine', 'behavior-settings.json');

function clampIntensity(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULTS.adClickIntensity;
  return Math.min(1, Math.max(0, n));
}

export function loadBehaviorSettings(): BehaviorSettings {
  try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    return {
      restCycles: saved.restCycles !== false,
      circuitBreaker: saved.circuitBreaker !== false,
      discoveryRateLimit: saved.discoveryRateLimit !== false,
      adClick: saved.adClick === true,
      adClickIntensity: clampIntensity(saved.adClickIntensity),
    };
  } catch (err) {
    return { ...DEFAULTS };
  }
}

function saveBehaviorSettings(settings: BehaviorSettings): void {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

export function saveAdClick(enabled: boolean, intensity?: number): BehaviorSettings {
  const current = loadBehaviorSettings();
  saveBehaviorSettings({
    ...current,
    adClick: enabled === true,
    adClickIntensity: intensity == null ? current.adClickIntensity : clampIntensity(intensity),
  });
  return loadBehaviorSettings();
}

export { SETTINGS_FILE };