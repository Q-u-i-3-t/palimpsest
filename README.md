# Palimpsest

**Overwrite your data profile with noise.**

Palimpsest floods the web with decoy traffic from a cast of 100 personas, each
with its own device fingerprint and browsing history, so the data brokers can't
build an accurate profile of you. It also scans your real browser profile to
show how your data is being used for price and ad personalization.

## Credits

Palimpsest is a fork of [FrankOS](https://github.com/kyleoparr-cell/frankos-releases)
by kyleoparr-cell. The original idea, engine, and baseline scanner come from
that project. This fork diverges substantially — see below.

## What we changed from FrankOS

- **Rebranded** to Palimpsest (name, logo, copy, dark-only UI).
- **100 personas** (up from 22), with a wide range of vibes and device types.
- **24/7 operation** — removed the daily session cap; personas loop until
  stopped, with human-like rest-free pacing.
- **Human-like behavior** — curved mouse movement, scroll acceleration,
  varied dwell, and occasional backtracking.
- **Per-persona fingerprint isolation** — canvas/WebGL/audio/hardware/locale
  coherence so personas don't look like the same device.
- **Cookie/consent banner dismissal** and Cloudflare challenge waiting.
- **Removed** FrankPoints, feature locking, "Catch AI Pricers", "Send to
  Frank", the footer, and auto-update (it pointed at the original repo).
- **Added** a pause-everything kill switch, Chrome auto-detect (native,
  Flatpak, Snap), local JSON/CSV data export, 9 dark themes, and a pixel-art
  cat mascot.
- **Migrated** the codebase from JavaScript to TypeScript, added a test
  suite, and enabled the Chrome sandbox.

## What it does

- **100 personas** — a rancher, a jetsetter, a carnivore, a gamer, a
  cryptid hunter, and 94 more, each with its own Chrome profile, device
  fingerprint, and target sites.
- **24/7 background mode** — runs personas while you're away, with
  human-like pacing (mouse movement, scrolling, varied dwell, no night
  sleep, circuit-breaker backoff).
- **Fingerprint isolation** — per-persona canvas/WebGL/audio/hardware/
  locale coherence so the personas don't all look like the same device.
- **Baseline scan** — reads your real Chrome profile read-only and
  compares prices/trackers against a fresh profile.
- **The Great Confuser** — runs all personas at once in one shuffled mess.
- **9 dark themes**, local-only data, no telemetry, no accounts.

## Requirements

- Node.js 20+ (built/tested on Node 24)
- Google Chrome (real, not Chromium) — Playwright drives your installed
  Chrome via `channel: 'chrome'`.
- macOS, Windows, or Linux.

## Run from source

```bash
npm install
npm start          # build + launch the Electron app
npm run harness    # terminal-only baseline scan
npm test           # run the test suite (79 tests)
```

On first launch, open **Settings** and point it at your Chrome profile
folder (or click **Auto-detect**).

## Build installers

```bash
npm install
npm run dist       # build for the current OS (AppImage / NSIS / dmg)
```

Output lands in `release/`.

## Layout

- `main.ts` — Electron entry point
- `engine/` — the noise engine (idle detection, personas, tray)
- `harness/` — the clickable UI + baseline scanner
- `lib/` — shared logic
- `test/` — unit tests (Node's built-in test runner)

## Privacy

Everything stays on your machine (`~/.config/Palimpsest` on Linux,
`~/Library/Application Support/Palimpsest` on macOS). Nothing is uploaded;
the only network activity is the traffic the personas generate on the sites
they visit.

## License

MIT — see [LICENSE](LICENSE).