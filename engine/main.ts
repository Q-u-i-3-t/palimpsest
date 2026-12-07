// The noise engine's half of the main process: idle detection, Background
// Mode's daily limit and pacing, and the tray icon. No window of its own -- see main.js at
// the repo root for how this and harness/ui/main.js's harness window are
// wired together into one app, and startEngine() below for this half's
// entry point.
import { app, powerMonitor, Tray, Menu, nativeImage } from 'electron';
import fs from 'fs';
import path from 'path';
import { appendLog } from '../lib/rotating-log';
// Must run before any other local module -- several of them compute
// their own user-data file paths (see lib/app-paths.js) the moment
// they're first required, which would make this think there's nothing
// left to migrate even on a machine that still has real, pre-packaging
// data sitting in the old locations.
//
// Kept as a bare require (not an ES import) on purpose: ES imports are
// hoisted and would all run before this line, defeating the "migrate
// first" ordering this comment and the original CommonJS relied on.
const { migrateLegacyDataIfNeeded } = require('../lib/migrate-legacy-data');
migrateLegacyDataIfNeeded();
import { userDataPath } from '../lib/app-paths';
import { loadAutorunSettings, saveAutorunEnabled, randomWaitMs } from '../lib/autorun-settings';
import { recordPersonaActivity, recordPersonaRun } from '../lib/persona-stats';
import { personaWeight, weightedRandomPick, loadPriorityDomains, loadObservations } from '../lib/persona-priority';
import * as antiques from './antiques-session';
import * as aquariumKeeper from './aquarium-keeper-session';
import * as astrology from './astrology-session';
import * as astronomy from './astronomy-session';
import * as baking from './baking-session';
import * as batFan from './bat-fan-session';
import * as bbq from './bbq-session';
import * as beauty from './beauty-session';
import * as birding from './birding-session';
import * as birdwatcher from './birdwatcher-session';
import * as boardGamer from './board-gamer-session';
import * as bodybuilder from './bodybuilder-session';
import * as bookworm from './bookworm-session';
import * as camper from './camper-session';
import * as cantNotPoop from './cant-not-poop-session';
import * as cantPoop from './cant-poop-session';
import * as carEnthusiast from './car-enthusiast-session';
import * as carGuy from './car-guy-session';
import * as carnivore from './carnivore-session';
import * as catParent from './cat-parent-session';
import * as cheapskate from './cheapskate-session';
import * as chessGrinder from './chess-grinder-session';
import * as chessStreamer from './chess-streamer-session';
import * as coffee from './coffee-session';
import * as comedian from './comedian-session';
import * as conspiracy from './conspiracy-session';
import * as cooking from './cooking-session';
import * as couponer from './couponer-session';
import * as craftBeer from './craft-beer-session';
import * as crossword from './crossword-session';
import * as cryptidHunter from './cryptid-hunter-session';
import * as cryptoBro from './crypto-bro-session';
import * as crystal from './crystal-session';
import * as cyclist from './cyclist-session';
import * as dayTrader from './day-trader-session';
import * as discoFan from './disco-fan-session';
import * as dndPlayer from './dnd-player-session';
import * as dogParent from './dog-parent-session';
import * as earlyRetiree from './early-retiree-session';
import * as enduranceAthlete from './endurance-athlete-session';
import * as expectingParent from './expecting-parent-session';
import * as fashion from './fashion-session';
import * as fiRetieree from './fi-retieree-session';
import * as filmBuff from './film-buff-session';
import * as fitness from './fitness-session';
import * as foodie from './foodie-session';
import * as frugal from './frugal-session';
import * as gamer from './gamer-session';
import * as gardening from './gardening-session';
import * as hifiAudiophile from './hifi-audiophile-session';
import * as hiker from './hiker-session';
import * as historyBuff from './history-buff-session';
import * as horrorHound from './horror-hound-session';
import * as houseplants from './houseplants-session';
import * as jetsetter from './jetsetter-session';
import * as knittingGranny from './knitting-granny-session';
import * as luddite from './luddite-session';
import * as magicPlayer from './magic-player-session';
import * as metalhead from './metalhead-session';
import * as minimalist from './minimalist-session';
import * as motorcycle from './motorcycle-session';
import * as newAge from './new-age-session';
import * as nintendoFan from './nintendo-fan-session';
import * as northOaks from './north-oaks-session';
import * as parenting from './parenting-session';
import * as personalFinance from './personal-finance-session';
import * as petParent from './pet-parent-session';
import * as photographer from './photographer-session';
import * as poetryLover from './poetry-lover-session';
import * as pokerPlayer from './poker-player-session';
import * as puzzleLover from './puzzle-lover-session';
import * as rancher from './rancher-session';
import * as retroGamer from './retro-gamer-session';
import * as runner from './runner-session';
import * as salamanderLover from './salamander-lover-session';
import * as sciFiReader from './sci-fi-reader-session';
import * as sideHustler from './side-hustler-session';
import * as skincare from './skincare-session';
import * as sneakerhead from './sneakerhead-session';
import * as sourdoughSnob from './sourdough-snob-session';
import * as speedrunner from './speedrunner-session';
import * as stockTrader from './stock-trader-session';
import * as tarot from './tarot-session';
import * as tea from './tea-session';
import * as techMaximalist from './tech-maximalist-session';
import * as thrifter from './thrifter-session';
import * as toddlerParent from './toddler-parent-session';
import * as trainEnthusiast from './train-enthusiast-session';
import * as traveler from './traveler-session';
import * as trueCrime from './true-crime-session';
import * as urbanForager from './urban-forager-session';
import * as vegan from './vegan-session';
import * as veganCook from './vegan-cook-session';
import * as vintageFashion from './vintage-fashion-session';
import * as vinylCollector from './vinyl-collector-session';
import * as warhammer from './warhammer-session';
import * as watchCollector from './watch-collector-session';
import * as welding from './welding-session';
import * as wine from './wine-session';
import * as yachtBro from './yacht-bro-session';
import { isPaused, togglePaused } from '../lib/run-state';

interface PersonaModule {
  runSession: () => Promise<void>;
  ACTIVE_URLS: string[];
}
interface Persona {
  name: string;
  module: PersonaModule;
  file: string;
}
interface EngineCallbacks {
  onOpenWindow: () => void;
  onCheckForUpdates: () => void;
}

// Every wired-up persona. Each idle-triggered session picks one of these
// to run its full session — see startPersonaSession() below. file is each
// persona's own engine/*-session.js filename, matching what that same
// file passes to runPersonaSession internally -- personaWeight() needs it
// to look up what's been observed on that persona's own pages.
const PERSONAS: Persona[] = [
  { name: 'Antique Hunter', module: antiques, file: 'antiques-session.js' },
  { name: 'Aquarium Keeper', module: aquariumKeeper, file: 'aquarium-keeper-session.js' },
  { name: 'Astrology Believer', module: astrology, file: 'astrology-session.js' },
  { name: 'Astronomy Nerd', module: astronomy, file: 'astronomy-session.js' },
  { name: 'Baker', module: baking, file: 'baking-session.js' },
  { name: 'Bat Fan', module: batFan, file: 'bat-fan-session.js' },
  { name: 'BBQ Pitmaster', module: bbq, file: 'bbq-session.js' },
  { name: 'Beauty Junkie', module: beauty, file: 'beauty-session.js' },
  { name: 'Serious Birder', module: birding, file: 'birding-session.js' },
  { name: 'Birdwatcher', module: birdwatcher, file: 'birdwatcher-session.js' },
  { name: 'Board Gamer', module: boardGamer, file: 'board-gamer-session.js' },
  { name: 'Bodybuilder', module: bodybuilder, file: 'bodybuilder-session.js' },
  { name: 'Bookworm', module: bookworm, file: 'bookworm-session.js' },
  { name: 'Camper', module: camper, file: 'camper-session.js' },
  { name: 'Can\'t Not Poop', module: cantNotPoop, file: 'cant-not-poop-session.js' },
  { name: 'Can\'t Poop', module: cantPoop, file: 'cant-poop-session.js' },
  { name: 'Car Enthusiast', module: carEnthusiast, file: 'car-enthusiast-session.js' },
  { name: 'Loud Car Guy', module: carGuy, file: 'car-guy-session.js' },
  { name: 'Strict Carnivore', module: carnivore, file: 'carnivore-session.js' },
  { name: 'Cat Parent', module: catParent, file: 'cat-parent-session.js' },
  { name: 'Cheapskate', module: cheapskate, file: 'cheapskate-session.js' },
  { name: 'Chess Grinder', module: chessGrinder, file: 'chess-grinder-session.js' },
  { name: 'Chess Streamer', module: chessStreamer, file: 'chess-streamer-session.js' },
  { name: 'Coffee Snob', module: coffee, file: 'coffee-session.js' },
  { name: 'Comedian', module: comedian, file: 'comedian-session.js' },
  { name: 'Conspiracy Buff', module: conspiracy, file: 'conspiracy-session.js' },
  { name: 'Home Cook', module: cooking, file: 'cooking-session.js' },
  { name: 'Coupon Clipper', module: couponer, file: 'couponer-session.js' },
  { name: 'Craft Beer Fan', module: craftBeer, file: 'craft-beer-session.js' },
  { name: 'Crossword Addict', module: crossword, file: 'crossword-session.js' },
  { name: 'Cryptid Hunter', module: cryptidHunter, file: 'cryptid-hunter-session.js' },
  { name: 'Crypto Bro', module: cryptoBro, file: 'crypto-bro-session.js' },
  { name: 'Crystal Collector', module: crystal, file: 'crystal-session.js' },
  { name: 'Cyclist', module: cyclist, file: 'cyclist-session.js' },
  { name: 'Day Trader', module: dayTrader, file: 'day-trader-session.js' },
  { name: 'Disco Fan', module: discoFan, file: 'disco-fan-session.js' },
  { name: 'D&D Player', module: dndPlayer, file: 'dnd-player-session.js' },
  { name: 'Dog Parent', module: dogParent, file: 'dog-parent-session.js' },
  { name: 'Early Retiree', module: earlyRetiree, file: 'early-retiree-session.js' },
  { name: 'Endurance Athlete', module: enduranceAthlete, file: 'endurance-athlete-session.js' },
  { name: 'Expecting Parent', module: expectingParent, file: 'expecting-parent-session.js' },
  { name: 'Fashion Addict', module: fashion, file: 'fashion-session.js' },
  { name: 'FIRE Seeker', module: fiRetieree, file: 'fi-retieree-session.js' },
  { name: 'Film Buff', module: filmBuff, file: 'film-buff-session.js' },
  { name: 'Gym Rat', module: fitness, file: 'fitness-session.js' },
  { name: 'Foodie', module: foodie, file: 'foodie-session.js' },
  { name: 'Frugal Living', module: frugal, file: 'frugal-session.js' },
  { name: 'Gamer', module: gamer, file: 'gamer-session.js' },
  { name: 'Gardener', module: gardening, file: 'gardening-session.js' },
  { name: 'Hi-Fi Audiophile', module: hifiAudiophile, file: 'hifi-audiophile-session.js' },
  { name: 'Hiker', module: hiker, file: 'hiker-session.js' },
  { name: 'History Buff', module: historyBuff, file: 'history-buff-session.js' },
  { name: 'Horror Hound', module: horrorHound, file: 'horror-hound-session.js' },
  { name: 'Houseplant Parent', module: houseplants, file: 'houseplants-session.js' },
  { name: 'Jetsetter', module: jetsetter, file: 'jetsetter-session.js' },
  { name: 'Knitting Granny', module: knittingGranny, file: 'knitting-granny-session.js' },
  { name: 'Luddite', module: luddite, file: 'luddite-session.js' },
  { name: 'Magic: The Gathering Player', module: magicPlayer, file: 'magic-player-session.js' },
  { name: 'Metalhead', module: metalhead, file: 'metalhead-session.js' },
  { name: 'Minimalist', module: minimalist, file: 'minimalist-session.js' },
  { name: 'Motorcycle Rider', module: motorcycle, file: 'motorcycle-session.js' },
  { name: 'New Age Spiritual', module: newAge, file: 'new-age-session.js' },
  { name: 'Nintendo Fan', module: nintendoFan, file: 'nintendo-fan-session.js' },
  { name: 'North Oaks Resident', module: northOaks, file: 'north-oaks-session.js' },
  { name: 'New Parent', module: parenting, file: 'parenting-session.js' },
  { name: 'Personal Finance Nerd', module: personalFinance, file: 'personal-finance-session.js' },
  { name: 'Pet Parent', module: petParent, file: 'pet-parent-session.js' },
  { name: 'Photographer', module: photographer, file: 'photographer-session.js' },
  { name: 'Poetry Lover', module: poetryLover, file: 'poetry-lover-session.js' },
  { name: 'Poker Player', module: pokerPlayer, file: 'poker-player-session.js' },
  { name: 'Puzzle Lover', module: puzzleLover, file: 'puzzle-lover-session.js' },
  { name: 'Rancher', module: rancher, file: 'rancher-session.js' },
  { name: 'Retro Gamer', module: retroGamer, file: 'retro-gamer-session.js' },
  { name: 'Marathon Runner', module: runner, file: 'runner-session.js' },
  { name: 'Salamander Lover', module: salamanderLover, file: 'salamander-lover-session.js' },
  { name: 'Sci-Fi Reader', module: sciFiReader, file: 'sci-fi-reader-session.js' },
  { name: 'Side Hustler', module: sideHustler, file: 'side-hustler-session.js' },
  { name: 'Skincare Devotee', module: skincare, file: 'skincare-session.js' },
  { name: 'Sneakerhead', module: sneakerhead, file: 'sneakerhead-session.js' },
  { name: 'Sourdough Snob', module: sourdoughSnob, file: 'sourdough-snob-session.js' },
  { name: 'Speedrunner', module: speedrunner, file: 'speedrunner-session.js' },
  { name: 'Stock Trader', module: stockTrader, file: 'stock-trader-session.js' },
  { name: 'Tarot Reader', module: tarot, file: 'tarot-session.js' },
  { name: 'Tea Aficionado', module: tea, file: 'tea-session.js' },
  { name: 'Tech Maximalist', module: techMaximalist, file: 'tech-maximalist-session.js' },
  { name: 'Thrift Store Hauler', module: thrifter, file: 'thrifter-session.js' },
  { name: 'Toddler Parent', module: toddlerParent, file: 'toddler-parent-session.js' },
  { name: 'Train Enthusiast', module: trainEnthusiast, file: 'train-enthusiast-session.js' },
  { name: 'Budget Traveler', module: traveler, file: 'traveler-session.js' },
  { name: 'True Crime Junkie', module: trueCrime, file: 'true-crime-session.js' },
  { name: 'Urban Forager', module: urbanForager, file: 'urban-forager-session.js' },
  { name: 'Strict Vegan', module: vegan, file: 'vegan-session.js' },
  { name: 'Vegan Cook', module: veganCook, file: 'vegan-cook-session.js' },
  { name: 'Vintage Fashion', module: vintageFashion, file: 'vintage-fashion-session.js' },
  { name: 'Vinyl Collector', module: vinylCollector, file: 'vinyl-collector-session.js' },
  { name: 'Warhammer Painter', module: warhammer, file: 'warhammer-session.js' },
  { name: 'Watch Collector', module: watchCollector, file: 'watch-collector-session.js' },
  { name: 'New To Welding', module: welding, file: 'welding-session.js' },
  { name: 'Wine Lover', module: wine, file: 'wine-session.js' },
  { name: 'Yacht Bro', module: yachtBro, file: 'yacht-bro-session.js' },
];

const IDLE_THRESHOLD_SECONDS = 120;
const CHECK_INTERVAL_MS = 5000;
const LOG_FILE = userDataPath('engine', 'idle.log');

// Where today's count of Background Mode's own sessions is saved, so a
// restart doesn't forget how many have already run today. This is
// Background Mode's own count -- separate from engine/session-count.json,
// the 10-a-day budget The Great Confuser and manual persona runs use
// (see harness/ui/main.js), so a busy background day never locks the
// operator out of running a persona by hand, and vice versa.
const COUNT_FILE = userDataPath('engine', 'background-run-count.json');

// Background Mode's on/off switch and its runs-per-day choice (2, 5, 10
// or 98) both live in lib/autorun-settings.js -- shared with the harness
// window's Settings page, which is where the operator changes them. Read
// fresh from disk every time rather than once at startup, so a change
// made in the window takes effect on the very next check.
function isAutorunEnabled(): boolean {
  return loadAutorunSettings().enabled;
}

function runsPerDayLimit(): number {
  return loadAutorunSettings().runsPerDay;
}

// Only log/act once when the machine crosses into idle, not on every check.
let wasIdle = false;

// Counts today's sessions and resets when the calendar date changes.
// Loaded from disk on startup so a restart doesn't reset the count.
let sessionsToday = 0;
let currentDay = new Date().toDateString();
loadDailyCount();

// Set while a jittered start is waiting to fire, or while a session is
// actually running, so we don't double-schedule or overlap runs.
let pendingStartTimer: NodeJS.Timeout | null = null;
let sessionInProgress = false;
// Set alongside sessionInProgress, for the tray tooltip/menu to name the
// persona currently running -- the tray is the engine's only visible
// surface (see CLAUDE.md: no renderer UI beyond it), so a background run
// otherwise happens with nothing on screen to say which persona it is.
let currentPersonaName: string | null = null;

function loadDailyCount(): void {
  try {
    const saved = JSON.parse(fs.readFileSync(COUNT_FILE, 'utf8'));
    if (saved.day === currentDay) {
      sessionsToday = saved.count;
    }
  } catch (err) {
    // No count file yet, or it's unreadable/corrupt — start today at 0.
  }
}

function saveDailyCount(): void {
  fs.writeFileSync(COUNT_FILE, JSON.stringify({ day: currentDay, count: sessionsToday }));
}

function resetDailyCountIfNewDay(): void {
  const today = new Date().toDateString();
  if (today !== currentDay) {
    currentDay = today;
    sessionsToday = 0;
    saveDailyCount();
  }
}

function startPersonaSession(): void {
  pendingStartTimer = null;

  // Kill switch: if everything is paused, don't start a background session.
  if (isPaused()) {
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} paused — skipping scheduled session\n`);
    return;
  }

  // Checked again here, not just when the wait was first scheduled — the
  // operator may have flipped the checkbox off, or picked a lower
  // runs-per-day number, during the wait, and this is the actual point
  // of no return.
  if (!isAutorunEnabled()) {
    appendLog(LOG_FILE, `${new Date().toISOString()} autorun is turned off — skipping this scheduled session\n`);
    return;
  }
  if (sessionsToday >= runsPerDayLimit()) {
    appendLog(LOG_FILE, `${new Date().toISOString()} today's background limit is already reached — skipping this scheduled session\n`);
    return;
  }

  sessionInProgress = true;
  sessionsToday += 1;
  saveDailyCount();

  // Soft-weighted toward personas whose own pages have shown trackers the
  // harness's own measurements say are actually watching this household
  // (see lib/persona-priority.js) -- loaded fresh each time rather than
  // once at startup, so today's weighting reflects the latest observation
  // and harness data, not whatever it looked like when the engine booted.
  const priorityDomains = loadPriorityDomains();
  const observations = loadObservations();
  const persona = weightedRandomPick(PERSONAS, (candidate) =>
    personaWeight(candidate.file, { priorityDomains, observations })
  );
  currentPersonaName = persona.name;
  appendLog(LOG_FILE, `${new Date().toISOString()} starting persona session: ${persona.name}\n`);

  persona.module
    .runSession()
    .then(() => {
      // runSession() itself skips past any URL that fails to load (see
      // runPersonaSession in lib/persona-runtime.js) rather than aborting
      // the whole session, so this only ever runs once the full list has
      // actually been attempted. ACTIVE_URLS, not DEV_URLS, so this stays
      // correct once a persona's wired to its real list -- and reads it
      // fresh here rather than capturing a stale length, since a URL that
      // failed 3 times in a row during this very session gets spliced out
      // of that same array before this callback runs.
      recordPersonaActivity(persona.name, persona.module.ACTIVE_URLS.length);
      recordPersonaRun(persona.name);
    })
    .catch((err) => {
      console.error('Persona session failed:', err);
    })
    .finally(() => {
      sessionInProgress = false;
      currentPersonaName = null;
    });
}

// Queues up the next background session, if one is allowed right now:
// Background Mode is on, nothing is already running or waiting to start,
// and today's runs-per-day limit hasn't been reached. The session starts
// after a random wait (see randomWaitMs in lib/autorun-settings.js),
// never immediately.
function scheduleNextSessionIfAllowed(): void {
  if (sessionInProgress || pendingStartTimer) return;
  if (!isAutorunEnabled()) return;

  const limit = runsPerDayLimit();
  if (sessionsToday >= limit) return;

  pendingStartTimer = setTimeout(startPersonaSession, randomWaitMs(limit));
}

function checkIdle(): void {
  resetDailyCountIfNewDay();

  const idleSeconds = powerMonitor.getSystemIdleTime();
  const isIdle = idleSeconds >= IDLE_THRESHOLD_SECONDS;

  if (isIdle && !wasIdle) {
    const timestamp = new Date().toISOString();
    appendLog(LOG_FILE, `${timestamp} idle\n`);
  }

  // Asked on every check while the computer is idle, not only at the
  // moment it first goes idle -- that's what lets one session follow
  // another for as long as the operator stays away, each after its own
  // random wait, until they come back or today's limit is reached.
  if (isIdle) {
    scheduleNextSessionIfAllowed();
  }

  // The user came back before the waiting session started: cancel it rather
  // than opening a persona session while they're actively using the machine.
  if (!isIdle && wasIdle && pendingStartTimer) {
    clearTimeout(pendingStartTimer);
    pendingStartTimer = null;
  }

  wasIdle = isIdle;
}

// The engine's only visible presence -- see tray-icons/ for the three
// states (idle/persona-on/paused), imported from the "Persona icon
// system design" Claude Design project and hand-translated here as
// plain PNGs, same as every other icon in this app started as an SVG
// mockup and got translated by hand (see CLAUDE.md).
const TRAY_ICONS_DIR = path.join(__dirname, 'tray-icons');
let tray: Tray | null = null;

function trayState(): 'persona-on' | 'paused' | 'idle' {
  if (sessionInProgress) return 'persona-on';
  if (!isAutorunEnabled()) return 'paused';
  return 'idle';
}

function trayTooltip(state: string): string {
  if (state === 'persona-on') return `Palimpsest — running ${currentPersonaName || 'a persona'} now`;
  if (state === 'paused') return 'Palimpsest — background mode is off';
  return 'Palimpsest — waiting for you to step away';
}

// macOS's menu bar expects an icon around 22x22pt -- the source PNGs are
// rendered at 64x64 for crisp downscaling (see the design-import commit),
// but hand them to Tray at that size unresized and the icon just never
// renders in the menu bar at all, with no error anywhere to explain why.
const TRAY_ICON_SIZE = 22;

// Loads one of the three tray PNGs, throwing a clear error instead of
// handing Electron's Tray an empty image if the file's missing -- an
// empty image makes `new Tray()` itself throw a much less useful error,
// and on a fresh clone (or one that hasn't pulled since these PNGs were
// added) that's exactly what would otherwise happen here.
function loadTrayImage(state: string) {
  const iconPath = path.join(TRAY_ICONS_DIR, `${state}.png`);
  const image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) {
    throw new Error(`Tray icon missing or unreadable: ${iconPath} (git pull? this file should be in the repo)`);
  }
  return image.resize({ width: TRAY_ICON_SIZE, height: TRAY_ICON_SIZE });
}

function updateTrayIcon(): void {
  if (!tray) return;
  const state = trayState();
  const image = loadTrayImage(state);
  // Idle and paused are plain black-on-transparent, so macOS can tint
  // them itself for a light or dark menu bar. persona-on's teal dot is
  // real color, not something a template image can show -- macOS would
  // just flatten it to black -- so that's the one state that opts out.
  image.setTemplateImage(state !== 'persona-on');
  tray.setImage(image);
  tray.setToolTip(trayTooltip(state));
}

// callbacks.onOpenWindow opens (or focuses, if already open) the harness
// window; callbacks.onCheckForUpdates triggers a manual update check --
// both passed in from main.js at the repo root rather than required
// directly, so this file never has to import anything from harness/ or
// lib/auto-update.js (see CLAUDE.md: the engine never imports the
// harness).
function updateTrayMenu(callbacks: EngineCallbacks): void {
  if (!tray) return;
  const enabled = isAutorunEnabled();
  const items: any[] = [{ label: 'Open Palimpsest', click: () => callbacks.onOpenWindow() }, { type: 'separator' }];
  // Only shown while a background session is actually running -- the
  // tray is the only place this ever becomes visible, since a background
  // run has no window of its own to show it in.
  if (sessionInProgress && currentPersonaName) {
    items.push({ label: `Now running: ${currentPersonaName}`, enabled: false }, { type: 'separator' });
  }
  items.push(
    { label: enabled ? 'Background Mode is On' : 'Background Mode is Off', enabled: false },
    { type: 'separator' },
    {
      label: enabled ? 'Turn Off Background Mode' : 'Turn On Background Mode',
      click: () => {
        saveAutorunEnabled(!enabled);
        updateTrayMenu(callbacks);
        updateTrayIcon();
      },
    },
    { type: 'separator' },
    {
      label: isPaused() ? 'Resume Everything' : 'Pause Everything',
      click: () => {
        togglePaused();
        updateTrayMenu(callbacks);
        updateTrayIcon();
      },
    },
    { type: 'separator' },
    { label: 'Check for Updates', click: () => callbacks.onCheckForUpdates() },
    { type: 'separator' },
    { label: 'Quit Palimpsest', click: () => app.quit() }
  );
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

// Failing to set up the tray icon shouldn't take the whole background
// engine down with it -- the idle-detection/persona-running loop below
// is the actual point of this file, the tray is just a status light on
// top of it. Logged to idle.log too, since a window-less app crashing
// silently would otherwise be very hard to notice or debug.
function createTray(callbacks: EngineCallbacks): void {
  try {
    tray = new Tray(loadTrayImage('idle'));
    updateTrayMenu(callbacks);
    updateTrayIcon();
  } catch (err: any) {
    console.error('Could not create the tray icon:', err.message);
    appendLog(LOG_FILE, `${new Date().toISOString()} could not create the tray icon: ${err.message}\n`);
  }
}

// The engine's actual entry point -- called once, after app.whenReady(),
// by main.js at the repo root (alongside that same file starting up the
// harness window's own half of the app and lib/auto-update.js). See
// updateTrayMenu() above for what each callback does.
function startEngine(callbacks: EngineCallbacks): void {
  createTray(callbacks);
  setInterval(() => {
    checkIdle();
    // Covers every way the tray's own state could have changed since the
    // last tick: a session starting/finishing, or Background Mode being
    // flipped from the harness window's Settings checkbox rather than
    // from this tray's own menu (which already refreshes itself
    // immediately on click, without waiting for this). No-ops if the
    // tray itself failed to create -- see createTray() above.
    updateTrayIcon();
    updateTrayMenu(callbacks);
  }, CHECK_INTERVAL_MS);
}

export { startEngine };