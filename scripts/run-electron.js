// Cross-platform launcher for Electron.
//
// On Linux, some distros (e.g. Fedora) ship a malformed /etc/fonts/conf.d
// that makes fontconfig print a wall of "invalid attribute/constant"
// warnings on every Electron launch. Chromium ignores FONTCONFIG_FILE and
// loads the system config anyway, so the only reliable fix is to filter
// those specific noise lines out of the child's stderr. Everything else
// (real errors, app output) passes through untouched.
//
// Usage: node scripts/run-electron.js <app-entry> [electron-args...]

const { spawn } = require('child_process');

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/run-electron.js <app-entry> [electron-args...]');
  process.exit(1);
}

// Matches only the fontconfig config-parse noise, e.g.:
//   Fontconfig warning: "/etc/fonts/conf.d/48-guessfamily.conf", line 19: ...
//   Fontconfig error: "...", line 10: Double hyphen within comment
const FONTCONFIG_NOISE = /^Fontconfig (warning|error):/;

function filterStderr(stream) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep the last partial line
    for (const line of lines) {
      if (!FONTCONFIG_NOISE.test(line)) process.stderr.write(line + '\n');
    }
  });
  stream.on('end', () => {
    if (buffer && !FONTCONFIG_NOISE.test(buffer)) process.stderr.write(buffer);
  });
}

const electron = require('electron');
const child = spawn(electron, args, { stdio: ['inherit', 'inherit', 'pipe'] });

filterStderr(child.stderr);

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code == null ? 0 : code);
});