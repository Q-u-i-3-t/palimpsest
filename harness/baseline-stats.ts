// Tracks lifetime baseline-scan stats across every run, whether started
// from the clickable harness window or the terminal (`npm run harness`)
// -- both go through runCapture() in capture.js, which is what calls
// recordSiteScanned()/recordScanRunCompleted() below, so the count shown
// in the window reflects every scan that's actually happened, not just
// ones launched from the window itself.

import fs from 'fs';
import { userDataPath } from '../lib/app-paths';
import { todayStr, computeStreak } from '../lib/date-streak';

export interface BaselineStats {
  sitesScannedAllTime: number;
  scanRunsAllTime: number;
  activityDates: string[];
}

const STATS_FILE = userDataPath('harness', 'baseline-stats.json');

function loadBaselineStats(): BaselineStats {
  try {
    const saved = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    return {
      sitesScannedAllTime: saved.sitesScannedAllTime || 0,
      scanRunsAllTime: saved.scanRunsAllTime || 0,
      activityDates: Array.isArray(saved.activityDates) ? saved.activityDates : [],
    };
  } catch (err) {
    return { sitesScannedAllTime: 0, scanRunsAllTime: 0, activityDates: [] };
  }
}

function saveBaselineStats(stats: BaselineStats): void {
  fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
}

// Called once per product read (its real+fresh pair, plus any deep-browse
// pages), right after it finishes -- same reasoning as
// lib/persona-stats.js's recordPersonaActivity: a run that's interrupted
// partway still gets credit for what it actually read.
function recordSiteScanned(): BaselineStats {
  const stats = loadBaselineStats();
  stats.sitesScannedAllTime += 1;
  const today = todayStr();
  if (!stats.activityDates.includes(today)) stats.activityDates.push(today);
  saveBaselineStats(stats);
  return stats;
}

// Called once, after a run's product list has been fully worked through.
function recordScanRunCompleted(): BaselineStats {
  const stats = loadBaselineStats();
  stats.scanRunsAllTime += 1;
  saveBaselineStats(stats);
  return stats;
}

export { loadBaselineStats, recordSiteScanned, recordScanRunCompleted, computeStreak };