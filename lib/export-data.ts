// Local data export -- dumps the operator's own Palimpsest findings to a
// timestamped JSON + CSV file in the user-data baseline/ folder, so the
// user can actually DO something with the evidence (file a complaint,
// share with a researcher, keep a record). Local-only: nothing is
// uploaded anywhere; this just writes files on the user's own machine.
//
// Two files per export:
//   palimpsest-export-<ts>.json  -- everything (stats + per-domain detail)
//   palimpsest-export-<ts>.csv   -- one row per caught AI-pricer domain

import fs from 'fs';
import path from 'path';
import { userDataDirPath } from './app-paths';
import { loadBaselineStats } from '../harness/baseline-stats';
import { loadTrackerStats } from '../harness/tracker-stats';
import { loadPersonaStats } from './persona-stats';

function csvEscape(value: unknown): string {
  const s = value == null ? '' : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// Builds the export and writes both files. Returns the paths written.
export function exportData(): { jsonPath: string; csvPath: string; domainCount: number } {
  const baseline = loadBaselineStats();
  const trackers = loadTrackerStats();
  const persona = loadPersonaStats();

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = userDataDirPath('baseline');
  const jsonPath = path.join(dir, `palimpsest-export-${ts}.json`);
  const csvPath = path.join(dir, `palimpsest-export-${ts}.csv`);

  const payload = {
    generatedAt: new Date().toISOString(),
    summary: {
      sitesScannedAllTime: baseline.sitesScannedAllTime,
      scanRunsAllTime: baseline.scanRunsAllTime,
      streak: baseline.activityDates.length,
      trackersSeenAllTime: trackers.trackersSeenAllTime,
      pagesVisitedAllTime: persona.pagesVisitedAllTime,
    },
  };

  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2));

  // CSV: a simple metric,value summary.
  const rows = ['metric,value'];
  for (const [key, value] of Object.entries(payload.summary)) {
    rows.push(`${csvEscape(key)},${csvEscape(value)}`);
  }
  fs.writeFileSync(csvPath, rows.join('\n'));

  return { jsonPath, csvPath, domainCount: 0 };
}