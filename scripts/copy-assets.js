// Copies the non-code runtime assets (HTML, CSS, images, JSON data) that
// `tsc` does not emit, from the source tree into dist/ so the compiled app
// in dist/ is self-contained and launchable. Run after every `tsc` build.
//
// Kept as a tiny dependency-free script rather than pulling in a copy tool.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

// Extensions tsc already handles (emits JS for these). Everything else is
// copied verbatim. NOTE: .js is deliberately NOT in this set -- the only
// .js files left in the source tree are the browser-side UI scripts under
// harness/ui/, which are classic <script src> files with no module system.
// tsc must not touch them (it would prepend a CommonJS "exports" prelude
// that throws "exports is not defined" in the browser and kills every
// button listener), so they are copied verbatim here instead.
const CODE_EXTS = new Set(['.ts', '.map']);

function copyTree(srcDir, relBase) {
  let entries;
  try {
    entries = fs.readdirSync(srcDir, { withFileTypes: true });
  } catch (err) {
    return; // source dir doesn't exist -- nothing to copy
  }
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const rel = path.join(relBase, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      copyTree(srcPath, rel);
    } else if (!CODE_EXTS.has(path.extname(entry.name))) {
      const destPath = path.join(OUT, rel);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

for (const dir of ['lib', 'engine', 'harness']) {
  copyTree(path.join(ROOT, dir), dir);
}

console.log('Assets copied into dist/.');