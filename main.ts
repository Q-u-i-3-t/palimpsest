// The whole app's single Electron entry point (see package.json's "main"
// and "start" script) -- wires together the two halves that used to be
// separate processes launched separately (`npm start` for the tray/idle
// engine, `npm run harness-ui` for the clickable window):
//
//   engine/main.js     idle detection, the daily session cap, the tray icon
//   harness/ui/main.js the harness window (scans, roster, The Confuser, etc.)
//
// Kept as two files rather than merged into one, both because they're
// large on their own and because CLAUDE.md's engine/harness split still
// holds at the code level -- engine/main.js never requires anything from
// harness/, only this file does, so that rule doesn't depend on the two
// running as separate OS processes to hold.
import { app, Menu } from 'electron';
// Must run before any other local module -- several of them compute
// their own user-data file paths (see lib/app-paths.js) the moment
// they're first required, which would make this think there's nothing
// left to migrate even on a machine that still has real, pre-packaging
// data sitting in the old locations.
//
// Kept as a bare require (not an ES import) on purpose: ES imports are
// hoisted and would all run before this line, defeating the "migrate
// first" ordering the original CommonJS relied on.
const { migrateLegacyDataIfNeeded } = require('./lib/migrate-legacy-data');
migrateLegacyDataIfNeeded();
import * as engine from './engine/main';
import * as harnessUi from './harness/ui/main';
import * as autoUpdate from './lib/auto-update';

app.whenReady().then(() => {
  harnessUi.registerIpcHandlers();
  engine.startEngine({
    onOpenWindow: harnessUi.showWindow,
    onCheckForUpdates: () => autoUpdate.checkNow({ manual: true }),
  });
  harnessUi.showWindow();
  // The top-of-screen application menu -- separate from the tray's own
  // right-click menu (engine/main.js), which still exists as-is. Without
  // this, Electron falls back to a generic default menu with no working
  // Edit items, which silently breaks Cmd+C/Cmd+V in every text field
  // (the feedback box, the Catch AI Pricers URL list) since macOS only
  // recognizes those shortcuts when a menu actually defines them.
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Palimpsest',
        submenu: [
          { label: 'About Palimpsest', click: () => harnessUi.showAboutPage() },
          { type: 'separator' },
          { label: 'Check for Updates', click: () => autoUpdate.checkNow({ manual: true }) },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      { role: 'editMenu' },
      {
        label: 'Window',
        submenu: [
          { label: 'Open Palimpsest', click: () => harnessUi.showWindow() },
          { type: 'separator' },
          { role: 'minimize' },
          { role: 'zoom' },
        ],
      },
    ])
  );
  // No-ops entirely when running unpackaged (`npm start` from a git
  // checkout) -- see lib/auto-update.js.
  autoUpdate.startAutoUpdate();
});

// Closing the harness window doesn't quit Palimpsest -- the tray icon and
// the idle-triggered engine behind it are meant to keep running in the
// background regardless of whether the window's open, the same as
// before this file existed. "Quit Palimpsest" on the tray menu is the only
// way out.
app.on('window-all-closed', () => {});