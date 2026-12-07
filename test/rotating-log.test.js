// Tests for the rotating log helper. Uses a temp dir so it never touches
// real logs.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { appendLog, MAX_BYTES } = require('../dist/lib/rotating-log');

function tmpFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'palimpsest-log-'));
  return path.join(dir, 'test.log');
}

test('appendLog writes a line with a trailing newline', () => {
  const f = tmpFile();
  appendLog(f, 'hello');
  appendLog(f, 'world\n');
  const contents = fs.readFileSync(f, 'utf8');
  assert.equal(contents, 'hello\nworld\n');
});

test('appendLog rotates when the file exceeds MAX_BYTES', () => {
  const f = tmpFile();
  // Write more than the max so the next append triggers rotation.
  fs.writeFileSync(f, 'x'.repeat(MAX_BYTES + 10));
  appendLog(f, 'after-rotate');
  assert.equal(fs.existsSync(f + '.1'), true, 'rotated file should exist');
  // The live file now holds only the new line.
  assert.equal(fs.readFileSync(f, 'utf8'), 'after-rotate\n');
});

test('appendLog never throws on a bad path', () => {
  // A path whose parent doesn't exist and can't be created.
  assert.doesNotThrow(() => appendLog('/nonexistent-dir-xyz/log.txt', 'x'));
});