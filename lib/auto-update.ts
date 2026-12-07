// Auto-update is DISABLED for this fork.
//
// It would pull packaged builds from the original project's public releases
// repo -- not this fork's -- so it must not run. The exported functions are
// kept as no-ops because main.ts and the tray menu still call them.
//
// To re-enable: point electron-builder's `publish` at your own releases repo
// and restore the electron-updater logic here.

let started = false;

function startAutoUpdate(): void {
  if (started) return;
  started = true;
  // Fork: auto-update disabled -- do nothing.
}

function checkNow(_opts: { manual?: boolean } = {}): void {
  // Fork: auto-update disabled -- do nothing.
}

export { startAutoUpdate, checkNow };