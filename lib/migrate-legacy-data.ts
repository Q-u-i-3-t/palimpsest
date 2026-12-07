// One-time move of data from Palimpsest's old, pre-packaging locations
// (relative to the app's own source directory -- engine/, harness/, and
// profiles/ at the repo root) into its real user-data directory (see
// app-paths.js). Needed because a packaged, installed app's own
// directory is read-only, and gets replaced outright on every update
// anyway, so nothing living there survives -- including, before this
// ever ran, every persona's real accumulated browsing history.
//
// Safe to call on every startup: once something has actually been moved
// (or there was nothing to move -- a fresh install has no old-location
// data at all), later calls are no-ops. Never deletes the old copy, only
// copies it, so nothing is lost if a copy is somehow interrupted partway
// through, or if this ever needs to run again by hand.

import fs from 'fs';
import path from 'path';
import { userDataPath, userDataDirPath } from './app-paths';

const REPO_ROOT = path.join(__dirname, '..');

function isNonEmptyDir(dirPath: string): boolean {
  try {
    return fs.readdirSync(dirPath).length > 0;
  } catch (err) {
    return false;
  }
}

// Copies `oldPath` (a file or a directory) to `newPath` only if the old
// location actually has something there and the new one doesn't yet --
// so this never overwrites real user-data with a stale repo copy, and
// does nothing at all once migration has already happened once.
function migrateOne(oldPath: string, newPath: string, isDirectory: boolean): void {
  const oldHasData = isDirectory ? isNonEmptyDir(oldPath) : fs.existsSync(oldPath);
  if (!oldHasData) return;

  const newHasData = isDirectory ? isNonEmptyDir(newPath) : fs.existsSync(newPath);
  if (newHasData) return;

  fs.cpSync(oldPath, newPath, { recursive: isDirectory });
}

// Every persona's own profile-folder name (see PROFILE_DIR in each
// engine/*-session.js) -- kept as its own list here rather than derived
// from the persona files themselves, since this needs to run before
// anything else (including those files) gets required.
const PERSONA_PROFILE_NAMES = [
  'antiques', 'aquarium-keeper', 'astrology', 'astronomy', 'baking', 'bat-fan', 'bbq', 'beauty', 'birding', 'birdwatcher', 'board-gamer', 'bodybuilder', 'bookworm', 'camper', 'cant-not-poop', 'cant-poop', 'car-enthusiast', 'car-guy', 'carnivore', 'cat-parent', 'cheapskate', 'chess-grinder', 'chess-streamer', 'coffee', 'comedian', 'conspiracy', 'cooking', 'couponer', 'craft-beer', 'crossword', 'cryptid-hunter', 'crypto-bro', 'crystal', 'cyclist', 'day-trader', 'disco-fan', 'dnd-player', 'dog-parent', 'early-retiree', 'endurance-athlete', 'expecting-parent', 'fashion', 'fi-retieree', 'film-buff', 'fitness', 'foodie', 'frugal', 'gamer', 'gardening', 'hifi-audiophile', 'hiker', 'history-buff', 'horror-hound', 'houseplants', 'jetsetter', 'knitting-granny', 'luddite', 'magic-player', 'metalhead', 'minimalist', 'motorcycle', 'new-age', 'nintendo-fan', 'north-oaks', 'parenting', 'personal-finance', 'pet-parent', 'photographer', 'poetry-lover', 'poker-player', 'puzzle-lover', 'rancher', 'retro-gamer', 'runner', 'salamander-lover', 'sci-fi-reader', 'side-hustler', 'skincare', 'sneakerhead', 'sourdough-snob', 'speedrunner', 'stock-trader', 'tarot', 'tea', 'tech-maximalist', 'thrifter', 'toddler-parent', 'train-enthusiast', 'traveler', 'true-crime', 'urban-forager', 'vegan', 'vegan-cook', 'vintage-fashion', 'vinyl-collector', 'warhammer', 'watch-collector', 'welding', 'wine', 'yacht-bro',
];

const ENGINE_STATE_FILES = [
  'idle.log',
  'session-count.json',
  'autorun-settings.json',
  'persona-stats.json',
  'persona-url-failures.json',
  'persona-removed-since-add.json',
  'persona-tracker-observations.json',
];

const HARNESS_STATE_FILES = [
  'priority-trackers.json',
  'baseline-stats.json',
  'tracker-stats.json',
  'config.local.js',
];

let didRun = false;

// Called once, as the very first thing an entry point (engine/main.js,
// harness/ui/main.js) does -- before any other local module gets
// required, since several of those compute their own user-data file
// paths (and so create the, still-empty, containing folders there) the
// moment they're loaded, which would otherwise make this think there's
// already data at the new location.
function migrateLegacyDataIfNeeded(): void {
  if (didRun) return;
  didRun = true;

  for (const name of PERSONA_PROFILE_NAMES) {
    migrateOne(path.join(REPO_ROOT, 'profiles', name), userDataDirPath('profiles', name), true);
  }
  migrateOne(path.join(REPO_ROOT, 'baseline'), userDataDirPath('baseline'), true);

  for (const file of ENGINE_STATE_FILES) {
    migrateOne(path.join(REPO_ROOT, 'engine', file), userDataPath('engine', file), false);
  }
  for (const file of HARNESS_STATE_FILES) {
    migrateOne(path.join(REPO_ROOT, 'harness', file), userDataPath('harness', file), false);
  }
}

export { migrateLegacyDataIfNeeded };