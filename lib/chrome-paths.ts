// Chrome profile path helpers -- expand `~` and auto-detect common install
// locations (including Flatpak) so the operator doesn't have to type a full
// absolute path. Used by the harness setup (setup:save) and the terminal
// prompt.

import fs from 'fs';
import os from 'os';
import path from 'path';

// Expands a leading `~` (or `~/...`) to the user's home directory. Leaves
// anything else untouched. Also trims surrounding whitespace.
export function expandHome(input: string): string {
  const trimmed = (input || '').trim();
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/')) return path.join(os.homedir(), trimmed.slice(2));
  return trimmed;
}

// Candidate Chrome "User Data" folders across common install layouts,
// including Flatpak and Snap. Returns the first that exists, or null.
export function detectChromeProfileDir(): string | null {
  const home = os.homedir();
  const candidates = [
    // Native installs
    path.join(home, '.config', 'google-chrome'),
    path.join(home, 'Library', 'Application Support', 'Google', 'Chrome'), // macOS
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data'), // Windows
    // Flatpak
    path.join(home, '.var', 'app', 'com.google.Chrome', 'config', 'google-chrome'),
    // Snap
    path.join(home, 'snap', 'google-chrome', 'common', '.config', 'google-chrome'),
    path.join(home, 'snap', 'google-chrome', 'current', '.config', 'google-chrome'),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(dir)) return dir;
  }
  return null;
}