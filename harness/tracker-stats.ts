// Tracks a lifetime, non-deduped count of every third-party tracker
// spotted during a scan (see classifyTrackers in capture.js) -- every
// sighting counts, even the same tracker on the same site run to run.
// This feeds the points total as a "background noise" signal, which is a
// different job than analyze.js's saved-capture tracker breakdown (that
// one counts distinct trackers/domains, not raw sightings).

import fs from 'fs';
import { userDataPath } from '../lib/app-paths';

export interface TrackerStats {
  trackersSeenAllTime: number;
}

const STATS_FILE = userDataPath('harness', 'tracker-stats.json');

function loadTrackerStats(): TrackerStats {
  try {
    const saved = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    return { trackersSeenAllTime: saved.trackersSeenAllTime || 0 };
  } catch (err) {
    return { trackersSeenAllTime: 0 };
  }
}

function saveTrackerStats(stats: TrackerStats): void {
  fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
}

// Called once per page capture (real + fresh combined) with however many
// trackers were seen on it.
function recordTrackersSeen(count: number): TrackerStats {
  if (!count) return loadTrackerStats();
  const stats = loadTrackerStats();
  stats.trackersSeenAllTime += count;
  saveTrackerStats(stats);
  return stats;
}

export { loadTrackerStats, recordTrackersSeen };