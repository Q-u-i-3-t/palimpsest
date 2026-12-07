// Size-based log rotation.
//
// A 24/7 run appends to idle.log / update.log forever, which would
// eventually fill the disk. This wraps appendFileSync: before writing, if
// the file has grown past a threshold, it's rotated to <name>.1 (and an
// existing .1 is dropped). Keeps the most recent ~1MB of history without
// unbounded growth.
//
// Usage: replace `fs.appendFileSync(path, line)` with
//        `appendLog(path, line)`.

import fs from 'fs';

// Rotate once a file passes this size. 1 MB is plenty of recent history.
const MAX_BYTES = 1024 * 1024;

function rotateIfNeeded(filePath: string): void {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < MAX_BYTES) return;
    const rotated = `${filePath}.1`;
    // Drop any previous rotation, then move the current file aside.
    try {
      fs.rmSync(rotated, { force: true });
    } catch (err) {
      // ignore
    }
    fs.renameSync(filePath, rotated);
  } catch (err) {
    // File doesn't exist yet, or can't be stat'd -- nothing to rotate.
  }
}

// Append a line (a newline is added if missing), rotating first if needed.
// Best-effort: a logging failure must never take the app down.
export function appendLog(filePath: string, line: string): void {
  try {
    rotateIfNeeded(filePath);
    const needsNewline = line.endsWith('\n') ? '' : '\n';
    fs.appendFileSync(filePath, line + needsNewline);
  } catch (err) {
    // best-effort -- ignore logging errors
  }
}

export { MAX_BYTES };