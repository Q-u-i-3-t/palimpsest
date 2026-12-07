// Global "pause everything" kill switch.
//
// A single flag that halts all automated activity -- background mode AND
// any manual persona / Confuser run -- without quitting the app. Shared by
// the engine (engine/main.ts) and the harness UI (harness/ui/main.ts) so
// one toggle stops everything, no matter which half started it.
//
// In-memory only (not persisted): a fresh launch starts unpaused. The
// operator flips it from the tray menu or the window.

let paused = false;

function isPaused(): boolean {
  return paused;
}

function setPaused(value: boolean): void {
  paused = value === true;
}

function togglePaused(): boolean {
  paused = !paused;
  return paused;
}

export { isPaused, setPaused, togglePaused };