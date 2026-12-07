// The harness half of the main process: a clickable front end for
// harness/capture.js's existing, read-only measurement logic. Never
// imported by anything under engine/ (see CLAUDE.md) — this file is free
// to import engine/ persona modules itself, just not the other way
// around. See main.js at the repo root for how this and engine/main.js's
// tray/idle-detection half are wired together into one app, and
// showWindow() / registerIpcHandlers() below for this half's entry
// points.

import { BrowserWindow, ipcMain, clipboard, shell } from 'electron';
import fs from 'fs';
import path from 'path';
// Must run before any other local module -- several of them compute
// their own user-data file paths (see lib/app-paths.js) the moment
// they're first required, which would make this think there's nothing
// left to migrate even on a machine that still has real, pre-packaging
// data sitting in the old locations.
require('../../lib/migrate-legacy-data').migrateLegacyDataIfNeeded();
import { userDataPath, userDataDirPath } from '../../lib/app-paths';
import { runCapture, isChromeRunning, saveLocalProfileConfig } from '../capture';
import { analyzeBaseline, analyzeTrackers } from '../analyze';

// config.js requires config.local.js internally, and both stay cached by
// Node's require system for the life of this process — so saving new
// profile settings from the setup page wouldn't show up anywhere without
// this: it clears both from the cache and re-requires config.js fresh,
// which is cheap enough to just call every time the current profile
// settings actually matter (never in a hot loop). Clearing a path
// nothing has cached yet (e.g. config.local.js before it's ever been
// saved) is a safe no-op -- deleting a key that was never there.
function getFreshConfig() {
  const configPath = require.resolve('../config');
  delete require.cache[configPath];
  delete require.cache[userDataPath('harness', 'config.local.js')];
  return require(configPath);
}

function needsSetup() {
  const freshConfig = getFreshConfig();
  return !freshConfig.chromeProfileDir || freshConfig.chromeProfileDir === 'REPLACE_ME';
}

import { loadBaselineStats, computeStreak as computeBaselineStreak } from '../baseline-stats';
import { openPersonaContext, visitOneSite } from '../../lib/persona-runtime';
import { discoverNewUrls } from '../../lib/persona-discovery';
import {
  urlWeight,
  weightedShuffle,
  loadPriorityDomains,
  loadObservations,
  personaPriorityDetail,
  pickSessionUrls,
} from '../../lib/persona-priority';
import { loadPersonaStats, recordPersonaActivity, recordPersonaRun, computeStreak as computePersonaStreak } from '../../lib/persona-stats';
import { addOverrideUrl } from '../../lib/persona-url-overrides';
import { loadAutorunSettings, saveAutorunEnabled, saveRunsPerDay } from '../../lib/autorun-settings';
import { loadBehaviorSettings, saveAdClick } from '../../lib/behavior-settings';
import { exportData } from '../../lib/export-data';
import { isPaused, setPaused } from '../../lib/run-state';
import { expandHome, detectChromeProfileDir } from '../../lib/chrome-paths';
import { loadRemovedCounts, clearRemovedCount } from '../../lib/persona-removed-tracker';
import { recordUrlOutcome } from '../../lib/persona-url-health';
import * as antiques from '../../engine/antiques-session';
import * as aquariumKeeper from '../../engine/aquarium-keeper-session';
import * as astrology from '../../engine/astrology-session';
import * as astronomy from '../../engine/astronomy-session';
import * as baking from '../../engine/baking-session';
import * as batFan from '../../engine/bat-fan-session';
import * as bbq from '../../engine/bbq-session';
import * as beauty from '../../engine/beauty-session';
import * as birding from '../../engine/birding-session';
import * as birdwatcher from '../../engine/birdwatcher-session';
import * as boardGamer from '../../engine/board-gamer-session';
import * as bodybuilder from '../../engine/bodybuilder-session';
import * as bookworm from '../../engine/bookworm-session';
import * as camper from '../../engine/camper-session';
import * as cantNotPoop from '../../engine/cant-not-poop-session';
import * as cantPoop from '../../engine/cant-poop-session';
import * as carEnthusiast from '../../engine/car-enthusiast-session';
import * as carGuy from '../../engine/car-guy-session';
import * as carnivore from '../../engine/carnivore-session';
import * as catParent from '../../engine/cat-parent-session';
import * as cheapskate from '../../engine/cheapskate-session';
import * as chessGrinder from '../../engine/chess-grinder-session';
import * as chessStreamer from '../../engine/chess-streamer-session';
import * as coffee from '../../engine/coffee-session';
import * as comedian from '../../engine/comedian-session';
import * as conspiracy from '../../engine/conspiracy-session';
import * as cooking from '../../engine/cooking-session';
import * as couponer from '../../engine/couponer-session';
import * as craftBeer from '../../engine/craft-beer-session';
import * as crossword from '../../engine/crossword-session';
import * as cryptidHunter from '../../engine/cryptid-hunter-session';
import * as cryptoBro from '../../engine/crypto-bro-session';
import * as crystal from '../../engine/crystal-session';
import * as cyclist from '../../engine/cyclist-session';
import * as dayTrader from '../../engine/day-trader-session';
import * as discoFan from '../../engine/disco-fan-session';
import * as dndPlayer from '../../engine/dnd-player-session';
import * as dogParent from '../../engine/dog-parent-session';
import * as earlyRetiree from '../../engine/early-retiree-session';
import * as enduranceAthlete from '../../engine/endurance-athlete-session';
import * as expectingParent from '../../engine/expecting-parent-session';
import * as fashion from '../../engine/fashion-session';
import * as fiRetieree from '../../engine/fi-retieree-session';
import * as filmBuff from '../../engine/film-buff-session';
import * as fitness from '../../engine/fitness-session';
import * as foodie from '../../engine/foodie-session';
import * as frugal from '../../engine/frugal-session';
import * as gamer from '../../engine/gamer-session';
import * as gardening from '../../engine/gardening-session';
import * as hifiAudiophile from '../../engine/hifi-audiophile-session';
import * as hiker from '../../engine/hiker-session';
import * as historyBuff from '../../engine/history-buff-session';
import * as horrorHound from '../../engine/horror-hound-session';
import * as houseplants from '../../engine/houseplants-session';
import * as jetsetter from '../../engine/jetsetter-session';
import * as knittingGranny from '../../engine/knitting-granny-session';
import * as luddite from '../../engine/luddite-session';
import * as magicPlayer from '../../engine/magic-player-session';
import * as metalhead from '../../engine/metalhead-session';
import * as minimalist from '../../engine/minimalist-session';
import * as motorcycle from '../../engine/motorcycle-session';
import * as newAge from '../../engine/new-age-session';
import * as nintendoFan from '../../engine/nintendo-fan-session';
import * as northOaks from '../../engine/north-oaks-session';
import * as parenting from '../../engine/parenting-session';
import * as personalFinance from '../../engine/personal-finance-session';
import * as petParent from '../../engine/pet-parent-session';
import * as photographer from '../../engine/photographer-session';
import * as poetryLover from '../../engine/poetry-lover-session';
import * as pokerPlayer from '../../engine/poker-player-session';
import * as puzzleLover from '../../engine/puzzle-lover-session';
import * as rancher from '../../engine/rancher-session';
import * as retroGamer from '../../engine/retro-gamer-session';
import * as runner from '../../engine/runner-session';
import * as salamanderLover from '../../engine/salamander-lover-session';
import * as sciFiReader from '../../engine/sci-fi-reader-session';
import * as sideHustler from '../../engine/side-hustler-session';
import * as skincare from '../../engine/skincare-session';
import * as sneakerhead from '../../engine/sneakerhead-session';
import * as sourdoughSnob from '../../engine/sourdough-snob-session';
import * as speedrunner from '../../engine/speedrunner-session';
import * as stockTrader from '../../engine/stock-trader-session';
import * as tarot from '../../engine/tarot-session';
import * as tea from '../../engine/tea-session';
import * as techMaximalist from '../../engine/tech-maximalist-session';
import * as thrifter from '../../engine/thrifter-session';
import * as toddlerParent from '../../engine/toddler-parent-session';
import * as trainEnthusiast from '../../engine/train-enthusiast-session';
import * as traveler from '../../engine/traveler-session';
import * as trueCrime from '../../engine/true-crime-session';
import * as urbanForager from '../../engine/urban-forager-session';
import * as vegan from '../../engine/vegan-session';
import * as veganCook from '../../engine/vegan-cook-session';
import * as vintageFashion from '../../engine/vintage-fashion-session';
import * as vinylCollector from '../../engine/vinyl-collector-session';
import * as warhammer from '../../engine/warhammer-session';
import * as watchCollector from '../../engine/watch-collector-session';
import * as welding from '../../engine/welding-session';
import * as wine from '../../engine/wine-session';
import * as yachtBro from '../../engine/yacht-bro-session';

// Manual runs ("Put on a persona" and The Great Confuser) are counted in
// engine/session-count.json for the "sessions run today" display, but there
// is no longer any daily cap -- run as many as you want.
// Background Mode has its own separate daily count and runs-per-day limit
// (see engine/main.js and lib/autorun-settings.js).
const SESSION_COUNT_FILE = userDataPath('engine', 'session-count.json');

// Same folder harness/analyze.js reads from — kept here too so
// analyze:open-report (below) can check a path it's asked to open is
// actually inside it before ever handing it to the OS.
const BASELINE_DIR = userDataDirPath('baseline');

// Every wired-up persona, with its own profile folder and its own URL
// list -- ACTIVE_URLS, same one each persona's own runSession() uses,
// so this never drifts out of sync with whether a persona is still on
// its dev-mode placeholders or has gone live. The Confuser mixes all
// of these together into one shuffled sequence rather than running
// each persona's list start to finish — see confuser:run below.
const CONFUSER_PERSONAS = [
  { name: 'Antique Hunter', profileDir: antiques.PROFILE_DIR, file: 'antiques-session.js', urls: antiques.ACTIVE_URLS, device: antiques.DEVICE },
  { name: 'Aquarium Keeper', profileDir: aquariumKeeper.PROFILE_DIR, file: 'aquarium-keeper-session.js', urls: aquariumKeeper.ACTIVE_URLS, device: aquariumKeeper.DEVICE },
  { name: 'Astrology Believer', profileDir: astrology.PROFILE_DIR, file: 'astrology-session.js', urls: astrology.ACTIVE_URLS, device: astrology.DEVICE },
  { name: 'Astronomy Nerd', profileDir: astronomy.PROFILE_DIR, file: 'astronomy-session.js', urls: astronomy.ACTIVE_URLS, device: astronomy.DEVICE },
  { name: 'Baker', profileDir: baking.PROFILE_DIR, file: 'baking-session.js', urls: baking.ACTIVE_URLS, device: baking.DEVICE },
  { name: 'Bat Fan', profileDir: batFan.PROFILE_DIR, file: 'bat-fan-session.js', urls: batFan.ACTIVE_URLS, device: batFan.DEVICE },
  { name: 'BBQ Pitmaster', profileDir: bbq.PROFILE_DIR, file: 'bbq-session.js', urls: bbq.ACTIVE_URLS, device: bbq.DEVICE },
  { name: 'Beauty Junkie', profileDir: beauty.PROFILE_DIR, file: 'beauty-session.js', urls: beauty.ACTIVE_URLS, device: beauty.DEVICE },
  { name: 'Serious Birder', profileDir: birding.PROFILE_DIR, file: 'birding-session.js', urls: birding.ACTIVE_URLS, device: birding.DEVICE },
  { name: 'Birdwatcher', profileDir: birdwatcher.PROFILE_DIR, file: 'birdwatcher-session.js', urls: birdwatcher.ACTIVE_URLS, device: birdwatcher.DEVICE },
  { name: 'Board Gamer', profileDir: boardGamer.PROFILE_DIR, file: 'board-gamer-session.js', urls: boardGamer.ACTIVE_URLS, device: boardGamer.DEVICE },
  { name: 'Bodybuilder', profileDir: bodybuilder.PROFILE_DIR, file: 'bodybuilder-session.js', urls: bodybuilder.ACTIVE_URLS, device: bodybuilder.DEVICE },
  { name: 'Bookworm', profileDir: bookworm.PROFILE_DIR, file: 'bookworm-session.js', urls: bookworm.ACTIVE_URLS, device: bookworm.DEVICE },
  { name: 'Camper', profileDir: camper.PROFILE_DIR, file: 'camper-session.js', urls: camper.ACTIVE_URLS, device: camper.DEVICE },
  { name: 'Can\'t Not Poop', profileDir: cantNotPoop.PROFILE_DIR, file: 'cant-not-poop-session.js', urls: cantNotPoop.ACTIVE_URLS, device: cantNotPoop.DEVICE },
  { name: 'Can\'t Poop', profileDir: cantPoop.PROFILE_DIR, file: 'cant-poop-session.js', urls: cantPoop.ACTIVE_URLS, device: cantPoop.DEVICE },
  { name: 'Car Enthusiast', profileDir: carEnthusiast.PROFILE_DIR, file: 'car-enthusiast-session.js', urls: carEnthusiast.ACTIVE_URLS, device: carEnthusiast.DEVICE },
  { name: 'Loud Car Guy', profileDir: carGuy.PROFILE_DIR, file: 'car-guy-session.js', urls: carGuy.ACTIVE_URLS, device: carGuy.DEVICE },
  { name: 'Strict Carnivore', profileDir: carnivore.PROFILE_DIR, file: 'carnivore-session.js', urls: carnivore.ACTIVE_URLS, device: carnivore.DEVICE },
  { name: 'Cat Parent', profileDir: catParent.PROFILE_DIR, file: 'cat-parent-session.js', urls: catParent.ACTIVE_URLS, device: catParent.DEVICE },
  { name: 'Cheapskate', profileDir: cheapskate.PROFILE_DIR, file: 'cheapskate-session.js', urls: cheapskate.ACTIVE_URLS, device: cheapskate.DEVICE },
  { name: 'Chess Grinder', profileDir: chessGrinder.PROFILE_DIR, file: 'chess-grinder-session.js', urls: chessGrinder.ACTIVE_URLS, device: chessGrinder.DEVICE },
  { name: 'Chess Streamer', profileDir: chessStreamer.PROFILE_DIR, file: 'chess-streamer-session.js', urls: chessStreamer.ACTIVE_URLS, device: chessStreamer.DEVICE },
  { name: 'Coffee Snob', profileDir: coffee.PROFILE_DIR, file: 'coffee-session.js', urls: coffee.ACTIVE_URLS, device: coffee.DEVICE },
  { name: 'Comedian', profileDir: comedian.PROFILE_DIR, file: 'comedian-session.js', urls: comedian.ACTIVE_URLS, device: comedian.DEVICE },
  { name: 'Conspiracy Buff', profileDir: conspiracy.PROFILE_DIR, file: 'conspiracy-session.js', urls: conspiracy.ACTIVE_URLS, device: conspiracy.DEVICE },
  { name: 'Home Cook', profileDir: cooking.PROFILE_DIR, file: 'cooking-session.js', urls: cooking.ACTIVE_URLS, device: cooking.DEVICE },
  { name: 'Coupon Clipper', profileDir: couponer.PROFILE_DIR, file: 'couponer-session.js', urls: couponer.ACTIVE_URLS, device: couponer.DEVICE },
  { name: 'Craft Beer Fan', profileDir: craftBeer.PROFILE_DIR, file: 'craft-beer-session.js', urls: craftBeer.ACTIVE_URLS, device: craftBeer.DEVICE },
  { name: 'Crossword Addict', profileDir: crossword.PROFILE_DIR, file: 'crossword-session.js', urls: crossword.ACTIVE_URLS, device: crossword.DEVICE },
  { name: 'Cryptid Hunter', profileDir: cryptidHunter.PROFILE_DIR, file: 'cryptid-hunter-session.js', urls: cryptidHunter.ACTIVE_URLS, device: cryptidHunter.DEVICE },
  { name: 'Crypto Bro', profileDir: cryptoBro.PROFILE_DIR, file: 'crypto-bro-session.js', urls: cryptoBro.ACTIVE_URLS, device: cryptoBro.DEVICE },
  { name: 'Crystal Collector', profileDir: crystal.PROFILE_DIR, file: 'crystal-session.js', urls: crystal.ACTIVE_URLS, device: crystal.DEVICE },
  { name: 'Cyclist', profileDir: cyclist.PROFILE_DIR, file: 'cyclist-session.js', urls: cyclist.ACTIVE_URLS, device: cyclist.DEVICE },
  { name: 'Day Trader', profileDir: dayTrader.PROFILE_DIR, file: 'day-trader-session.js', urls: dayTrader.ACTIVE_URLS, device: dayTrader.DEVICE },
  { name: 'Disco Fan', profileDir: discoFan.PROFILE_DIR, file: 'disco-fan-session.js', urls: discoFan.ACTIVE_URLS, device: discoFan.DEVICE },
  { name: 'D&D Player', profileDir: dndPlayer.PROFILE_DIR, file: 'dnd-player-session.js', urls: dndPlayer.ACTIVE_URLS, device: dndPlayer.DEVICE },
  { name: 'Dog Parent', profileDir: dogParent.PROFILE_DIR, file: 'dog-parent-session.js', urls: dogParent.ACTIVE_URLS, device: dogParent.DEVICE },
  { name: 'Early Retiree', profileDir: earlyRetiree.PROFILE_DIR, file: 'early-retiree-session.js', urls: earlyRetiree.ACTIVE_URLS, device: earlyRetiree.DEVICE },
  { name: 'Endurance Athlete', profileDir: enduranceAthlete.PROFILE_DIR, file: 'endurance-athlete-session.js', urls: enduranceAthlete.ACTIVE_URLS, device: enduranceAthlete.DEVICE },
  { name: 'Expecting Parent', profileDir: expectingParent.PROFILE_DIR, file: 'expecting-parent-session.js', urls: expectingParent.ACTIVE_URLS, device: expectingParent.DEVICE },
  { name: 'Fashion Addict', profileDir: fashion.PROFILE_DIR, file: 'fashion-session.js', urls: fashion.ACTIVE_URLS, device: fashion.DEVICE },
  { name: 'FIRE Seeker', profileDir: fiRetieree.PROFILE_DIR, file: 'fi-retieree-session.js', urls: fiRetieree.ACTIVE_URLS, device: fiRetieree.DEVICE },
  { name: 'Film Buff', profileDir: filmBuff.PROFILE_DIR, file: 'film-buff-session.js', urls: filmBuff.ACTIVE_URLS, device: filmBuff.DEVICE },
  { name: 'Gym Rat', profileDir: fitness.PROFILE_DIR, file: 'fitness-session.js', urls: fitness.ACTIVE_URLS, device: fitness.DEVICE },
  { name: 'Foodie', profileDir: foodie.PROFILE_DIR, file: 'foodie-session.js', urls: foodie.ACTIVE_URLS, device: foodie.DEVICE },
  { name: 'Frugal Living', profileDir: frugal.PROFILE_DIR, file: 'frugal-session.js', urls: frugal.ACTIVE_URLS, device: frugal.DEVICE },
  { name: 'Gamer', profileDir: gamer.PROFILE_DIR, file: 'gamer-session.js', urls: gamer.ACTIVE_URLS, device: gamer.DEVICE },
  { name: 'Gardener', profileDir: gardening.PROFILE_DIR, file: 'gardening-session.js', urls: gardening.ACTIVE_URLS, device: gardening.DEVICE },
  { name: 'Hi-Fi Audiophile', profileDir: hifiAudiophile.PROFILE_DIR, file: 'hifi-audiophile-session.js', urls: hifiAudiophile.ACTIVE_URLS, device: hifiAudiophile.DEVICE },
  { name: 'Hiker', profileDir: hiker.PROFILE_DIR, file: 'hiker-session.js', urls: hiker.ACTIVE_URLS, device: hiker.DEVICE },
  { name: 'History Buff', profileDir: historyBuff.PROFILE_DIR, file: 'history-buff-session.js', urls: historyBuff.ACTIVE_URLS, device: historyBuff.DEVICE },
  { name: 'Horror Hound', profileDir: horrorHound.PROFILE_DIR, file: 'horror-hound-session.js', urls: horrorHound.ACTIVE_URLS, device: horrorHound.DEVICE },
  { name: 'Houseplant Parent', profileDir: houseplants.PROFILE_DIR, file: 'houseplants-session.js', urls: houseplants.ACTIVE_URLS, device: houseplants.DEVICE },
  { name: 'Jetsetter', profileDir: jetsetter.PROFILE_DIR, file: 'jetsetter-session.js', urls: jetsetter.ACTIVE_URLS, device: jetsetter.DEVICE },
  { name: 'Knitting Granny', profileDir: knittingGranny.PROFILE_DIR, file: 'knitting-granny-session.js', urls: knittingGranny.ACTIVE_URLS, device: knittingGranny.DEVICE },
  { name: 'Luddite', profileDir: luddite.PROFILE_DIR, file: 'luddite-session.js', urls: luddite.ACTIVE_URLS, device: luddite.DEVICE },
  { name: 'Magic: The Gathering Player', profileDir: magicPlayer.PROFILE_DIR, file: 'magic-player-session.js', urls: magicPlayer.ACTIVE_URLS, device: magicPlayer.DEVICE },
  { name: 'Metalhead', profileDir: metalhead.PROFILE_DIR, file: 'metalhead-session.js', urls: metalhead.ACTIVE_URLS, device: metalhead.DEVICE },
  { name: 'Minimalist', profileDir: minimalist.PROFILE_DIR, file: 'minimalist-session.js', urls: minimalist.ACTIVE_URLS, device: minimalist.DEVICE },
  { name: 'Motorcycle Rider', profileDir: motorcycle.PROFILE_DIR, file: 'motorcycle-session.js', urls: motorcycle.ACTIVE_URLS, device: motorcycle.DEVICE },
  { name: 'New Age Spiritual', profileDir: newAge.PROFILE_DIR, file: 'new-age-session.js', urls: newAge.ACTIVE_URLS, device: newAge.DEVICE },
  { name: 'Nintendo Fan', profileDir: nintendoFan.PROFILE_DIR, file: 'nintendo-fan-session.js', urls: nintendoFan.ACTIVE_URLS, device: nintendoFan.DEVICE },
  { name: 'North Oaks Resident', profileDir: northOaks.PROFILE_DIR, file: 'north-oaks-session.js', urls: northOaks.ACTIVE_URLS, device: northOaks.DEVICE },
  { name: 'New Parent', profileDir: parenting.PROFILE_DIR, file: 'parenting-session.js', urls: parenting.ACTIVE_URLS, device: parenting.DEVICE },
  { name: 'Personal Finance Nerd', profileDir: personalFinance.PROFILE_DIR, file: 'personal-finance-session.js', urls: personalFinance.ACTIVE_URLS, device: personalFinance.DEVICE },
  { name: 'Pet Parent', profileDir: petParent.PROFILE_DIR, file: 'pet-parent-session.js', urls: petParent.ACTIVE_URLS, device: petParent.DEVICE },
  { name: 'Photographer', profileDir: photographer.PROFILE_DIR, file: 'photographer-session.js', urls: photographer.ACTIVE_URLS, device: photographer.DEVICE },
  { name: 'Poetry Lover', profileDir: poetryLover.PROFILE_DIR, file: 'poetry-lover-session.js', urls: poetryLover.ACTIVE_URLS, device: poetryLover.DEVICE },
  { name: 'Poker Player', profileDir: pokerPlayer.PROFILE_DIR, file: 'poker-player-session.js', urls: pokerPlayer.ACTIVE_URLS, device: pokerPlayer.DEVICE },
  { name: 'Puzzle Lover', profileDir: puzzleLover.PROFILE_DIR, file: 'puzzle-lover-session.js', urls: puzzleLover.ACTIVE_URLS, device: puzzleLover.DEVICE },
  { name: 'Rancher', profileDir: rancher.PROFILE_DIR, file: 'rancher-session.js', urls: rancher.ACTIVE_URLS, device: rancher.DEVICE },
  { name: 'Retro Gamer', profileDir: retroGamer.PROFILE_DIR, file: 'retro-gamer-session.js', urls: retroGamer.ACTIVE_URLS, device: retroGamer.DEVICE },
  { name: 'Marathon Runner', profileDir: runner.PROFILE_DIR, file: 'runner-session.js', urls: runner.ACTIVE_URLS, device: runner.DEVICE },
  { name: 'Salamander Lover', profileDir: salamanderLover.PROFILE_DIR, file: 'salamander-lover-session.js', urls: salamanderLover.ACTIVE_URLS, device: salamanderLover.DEVICE },
  { name: 'Sci-Fi Reader', profileDir: sciFiReader.PROFILE_DIR, file: 'sci-fi-reader-session.js', urls: sciFiReader.ACTIVE_URLS, device: sciFiReader.DEVICE },
  { name: 'Side Hustler', profileDir: sideHustler.PROFILE_DIR, file: 'side-hustler-session.js', urls: sideHustler.ACTIVE_URLS, device: sideHustler.DEVICE },
  { name: 'Skincare Devotee', profileDir: skincare.PROFILE_DIR, file: 'skincare-session.js', urls: skincare.ACTIVE_URLS, device: skincare.DEVICE },
  { name: 'Sneakerhead', profileDir: sneakerhead.PROFILE_DIR, file: 'sneakerhead-session.js', urls: sneakerhead.ACTIVE_URLS, device: sneakerhead.DEVICE },
  { name: 'Sourdough Snob', profileDir: sourdoughSnob.PROFILE_DIR, file: 'sourdough-snob-session.js', urls: sourdoughSnob.ACTIVE_URLS, device: sourdoughSnob.DEVICE },
  { name: 'Speedrunner', profileDir: speedrunner.PROFILE_DIR, file: 'speedrunner-session.js', urls: speedrunner.ACTIVE_URLS, device: speedrunner.DEVICE },
  { name: 'Stock Trader', profileDir: stockTrader.PROFILE_DIR, file: 'stock-trader-session.js', urls: stockTrader.ACTIVE_URLS, device: stockTrader.DEVICE },
  { name: 'Tarot Reader', profileDir: tarot.PROFILE_DIR, file: 'tarot-session.js', urls: tarot.ACTIVE_URLS, device: tarot.DEVICE },
  { name: 'Tea Aficionado', profileDir: tea.PROFILE_DIR, file: 'tea-session.js', urls: tea.ACTIVE_URLS, device: tea.DEVICE },
  { name: 'Tech Maximalist', profileDir: techMaximalist.PROFILE_DIR, file: 'tech-maximalist-session.js', urls: techMaximalist.ACTIVE_URLS, device: techMaximalist.DEVICE },
  { name: 'Thrift Store Hauler', profileDir: thrifter.PROFILE_DIR, file: 'thrifter-session.js', urls: thrifter.ACTIVE_URLS, device: thrifter.DEVICE },
  { name: 'Toddler Parent', profileDir: toddlerParent.PROFILE_DIR, file: 'toddler-parent-session.js', urls: toddlerParent.ACTIVE_URLS, device: toddlerParent.DEVICE },
  { name: 'Train Enthusiast', profileDir: trainEnthusiast.PROFILE_DIR, file: 'train-enthusiast-session.js', urls: trainEnthusiast.ACTIVE_URLS, device: trainEnthusiast.DEVICE },
  { name: 'Budget Traveler', profileDir: traveler.PROFILE_DIR, file: 'traveler-session.js', urls: traveler.ACTIVE_URLS, device: traveler.DEVICE },
  { name: 'True Crime Junkie', profileDir: trueCrime.PROFILE_DIR, file: 'true-crime-session.js', urls: trueCrime.ACTIVE_URLS, device: trueCrime.DEVICE },
  { name: 'Urban Forager', profileDir: urbanForager.PROFILE_DIR, file: 'urban-forager-session.js', urls: urbanForager.ACTIVE_URLS, device: urbanForager.DEVICE },
  { name: 'Strict Vegan', profileDir: vegan.PROFILE_DIR, file: 'vegan-session.js', urls: vegan.ACTIVE_URLS, device: vegan.DEVICE },
  { name: 'Vegan Cook', profileDir: veganCook.PROFILE_DIR, file: 'vegan-cook-session.js', urls: veganCook.ACTIVE_URLS, device: veganCook.DEVICE },
  { name: 'Vintage Fashion', profileDir: vintageFashion.PROFILE_DIR, file: 'vintage-fashion-session.js', urls: vintageFashion.ACTIVE_URLS, device: vintageFashion.DEVICE },
  { name: 'Vinyl Collector', profileDir: vinylCollector.PROFILE_DIR, file: 'vinyl-collector-session.js', urls: vinylCollector.ACTIVE_URLS, device: vinylCollector.DEVICE },
  { name: 'Warhammer Painter', profileDir: warhammer.PROFILE_DIR, file: 'warhammer-session.js', urls: warhammer.ACTIVE_URLS, device: warhammer.DEVICE },
  { name: 'Watch Collector', profileDir: watchCollector.PROFILE_DIR, file: 'watch-collector-session.js', urls: watchCollector.ACTIVE_URLS, device: watchCollector.DEVICE },
  { name: 'New To Welding', profileDir: welding.PROFILE_DIR, file: 'welding-session.js', urls: welding.ACTIVE_URLS, device: welding.DEVICE },
  { name: 'Wine Lover', profileDir: wine.PROFILE_DIR, file: 'wine-session.js', urls: wine.ACTIVE_URLS, device: wine.DEVICE },
  { name: 'Yacht Bro', profileDir: yachtBro.PROFILE_DIR, file: 'yacht-bro-session.js', urls: yachtBro.ACTIVE_URLS, device: yachtBro.DEVICE },
];

// A short pause between page visits so they don't start in the exact same
// instant — much shorter than the engine's idle-trigger jitter (which
// exists to make an unattended background start look less mechanical).
// The Confuser is a manual click the operator is watching, so there's no
// reason to hide it or delay it by tens of minutes.
const MIN_VISIT_GAP_MS = 10 * 1000;
const MAX_VISIT_GAP_MS = 30 * 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// One shuffled queue mixing a random subset of every persona's URLs —
// the whole point of The Confuser: not persona A's list top to bottom,
// then persona B's, but pages from every persona mixed into one random
// order. Each persona only contributes a subset of its own list (see
// pickSessionUrls in lib/persona-priority.js), the same as a solo
// persona session does, so a Confuser run isn't always the exact same
// pages either.
//
// Both which pages get included and the order they end up in are
// soft-weighted (see lib/persona-priority.js) toward pages that have
// shown trackers the harness's own measurements say are actually
// watching this household -- every persona still contributes something
// every run, this only leans which pages and which order, so a run that
// gets cut short (the operator cancelling) is
// more likely to have already reached the pages that matter more.
function buildConfuserQueue() {
  const priorityDomains = loadPriorityDomains();
  const observations = loadObservations();

  const entries = CONFUSER_PERSONAS.flatMap((persona) => {
    const urls = pickSessionUrls(persona.urls, persona.file, { priorityDomains, observations });
    return urls.map((url) => ({
      personaName: persona.name,
      profileDir: persona.profileDir,
      device: persona.device,
      file: persona.file,
      url,
    }));
  });

  return weightedShuffle(entries, (entry) => urlWeight(entry.file, entry.url, { priorityDomains, observations }));
}

// Same plain-language description progress.js's own copy renders on the
// roster page -- duplicated here rather than shared, since progress.js
// (describeSurveillanceReason removed along with the Catch AI Pricers feature.)

function todayKey() {
  return new Date().toDateString();
}

function loadSessionsToday() {
  try {
    const saved = JSON.parse(fs.readFileSync(SESSION_COUNT_FILE, 'utf8'));
    if (saved.day === todayKey()) return saved.count;
  } catch (err) {
    // No count file yet, or today's date doesn't match what's saved —
    // either way, today starts at 0.
  }
  return 0;
}

function saveSessionsToday(count) {
  fs.writeFileSync(SESSION_COUNT_FILE, JSON.stringify({ day: todayKey(), count }));
}

function confuserStatus() {
  // No daily cap anymore -- The Confuser and manual persona runs are
  // unlimited. sessionsToday is still counted (harmless) but nothing
  // gates on it. remaining is always positive so the UI never disables.
  const sessionsToday = loadSessionsToday();
  return {
    sessionsToday,
    maxSessionsPerDay: 0,
    remaining: Number.MAX_SAFE_INTEGER,
  };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 820,
    height: 820,
    icon: path.join(__dirname, 'app-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // A link to somewhere outside the app (e.g. the footer's "Support
  // Palimpsest" link) should open in the operator's real browser, not
  // navigate this window away from Palimpsest itself -- this covers every
  // page the window ever loads, not just the one it's on when created,
  // since it's set on the window's webContents rather than per-page.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  // First boot (or anytime the Chrome profile settings have been
  // cleared/never set) lands on the settings page instead of the scan
  // page — there's nothing useful to do here until that's filled in.
  win.loadFile(path.join(__dirname, needsSetup() ? 'settings.html' : 'index.html'));
  return win;
}

// Sends every console.log/warn/error line to the window while fn runs, in
// addition to printing it normally, then restores console afterward. This
// lets runCapture's existing progress messages show up in the window
// without changing a single line inside capture.js.
async function withCapturedConsole(onLine, fn) {
  const original = { log: console.log, warn: console.warn, error: console.error };
  const relay = (write) => (...args) => {
    onLine(args.map(String).join(' '));
    write(...args);
  };
  console.log = relay(original.log);
  console.warn = relay(original.warn);
  console.error = relay(original.error);
  try {
    return await fn();
  } finally {
    console.log = original.log;
    console.warn = original.warn;
    console.error = original.error;
  }
}

// Tracks the one harness window this app ever has open at a time, so
// re-opening it (the tray menu's "Open Palimpsest", or clicking the tray
// icon) focuses the existing window instead of creating a second one.
let win = null;

// The harness window's entry point -- called by main.js at the repo root
// once the app is ready, and again from the tray menu any time the
// window's been closed. Safe to call repeatedly: closing this window no
// longer quits the app (see main.js's own window-all-closed handler), so
// this is the only way back to it afterward.
function showWindow() {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return win;
  }
  win = createWindow();
  win.on('closed', () => {
    win = null;
  });
  return win;
}

// Same idea as showWindow(), but for the app menu's "About Palimpsest" --
// makes sure the window exists and is focused, then navigates it to the
// About page specifically rather than whatever it would normally open to.
function showAboutPage() {
  const window = showWindow();
  window.loadFile(path.join(__dirname, 'about.html'));
  return window;
}

// Path of the most recently saved report, so the "copy to clipboard"
// button knows what to read without the renderer having to pass a
// filesystem path back in.
let lastReportPath = null;

// All of this window's IPC handlers -- registered once, by main.js,
// regardless of how many times the window itself gets closed and
// reopened via showWindow() above (ipcMain.handle would throw on a
// second registration of the same channel name).
let ipcHandlersRegistered = false;
function registerIpcHandlers() {
  if (ipcHandlersRegistered) return;
  ipcHandlersRegistered = true;

  ipcMain.handle('harness:get-defaults', () => {
    const freshConfig = getFreshConfig();
    return {
      chromeProfileDir: freshConfig.chromeProfileDir === 'REPLACE_ME' ? '' : freshConfig.chromeProfileDir,
      chromeProfileDirectoryName: freshConfig.chromeProfileDirectoryName || 'Default',
      defaultUrlCount: Array.isArray(freshConfig.productUrls) ? freshConfig.productUrls.length : 0,
    };
  });

  ipcMain.handle('setup:save', (_event, values) => {
    const chromeProfileDir = expandHome((values.chromeProfileDir || '').trim());
    if (!chromeProfileDir) {
      return { ok: false, error: 'Chrome profile folder is required.' };
    }
    saveLocalProfileConfig(chromeProfileDir, (values.chromeProfileDirectoryName || '').trim() || 'Default');
    return { ok: true };
  });

  // Auto-detect a Chrome profile folder (native, Flatpak, Snap) so the
  // setup page can offer a one-click default.
  ipcMain.handle('setup:detect', () => {
    const detected = detectChromeProfileDir();
    return { detected };
  });

  // Same two checks harness:run already needed before it could start --
  // pulled out so harness:precheck (below) can run them instantly, on
  // the page the operator is still looking at, before it ever navigates
  // away and loses the chance to show an error there.
  function getRunValidationError() {
    if (isChromeRunning()) {
      return 'Chrome is running. Quit it completely (Cmd+Q on Mac, not just closing the window) and try again.';
    }
    const freshConfig = getFreshConfig();
    if (!freshConfig.chromeProfileDir || freshConfig.chromeProfileDir === 'REPLACE_ME') {
      return 'Chrome profile folder isn\'t set up yet — use the Edit link to set it up first.';
    }
    return null;
  }

  // baseline.js/spy.js await this, and only navigate to index.html (and
  // fire harness:run) once it comes back ok -- otherwise Chrome-running
  // or no-profile-configured shows up as a stuck spinner instead of the
  // error message. See the comment on harness:run below for why that
  // race exists: harness:run's own broadcast of the same error arrives
  // too fast for a page that has already navigated away to catch it.
  ipcMain.handle('harness:precheck', () => {
    const error = getRunValidationError();
    return error ? { ok: false, error } : { ok: true };
  });

  // Set while a scan (baseline or Catch AI Pricers -- both go through
  // harness:run) is in progress, so harness:cancel has something to flip.
  // Its own flag, separate from persona/confuser's cancelRequested above
  // -- a scan and a persona/Confuser run can't overlap either (the window
  // disables every other button while one's active), but there's no
  // reason to tie two otherwise-unrelated cancel switches to the same
  // variable.
  let scanCancelRequested = false;

  ipcMain.handle('harness:cancel', () => {
    scanCancelRequested = true;
    return { ok: true };
  });

  ipcMain.handle('harness:run', async (event, formValues) => {
    // The page that clicked "Scan now" (baseline.html) has
    // already run harness:precheck before calling this, so in practice
    // this fails here only in the narrow window between that check and
    // this one (e.g. Chrome launched in between) -- worth keeping as a
    // safety net, but no longer the primary way an operator finds out
    // Chrome needs to be closed. This page navigates back to index.html
    // right away rather than waiting here -- by the time this resolves,
    // that page is usually already gone. So every exit path also
    // broadcasts its result as its own event, and whatever page is
    // currently loaded (index.html, once it's back) picks it up via
    // harnessAPI.onDone -- the same way harness:log and harness:progress
    // already work regardless of who asked for the run.
    const finish = (result) => {
      event.sender.send('harness:done', result);
      return result;
    };

    const validationError = getRunValidationError();
    if (validationError) {
      return finish({ ok: false, error: validationError });
    }

    scanCancelRequested = false;
    const freshConfig = getFreshConfig();
    const effectiveConfig = {
      ...freshConfig,
      productUrls: formValues.useDefaultUrls ? freshConfig.productUrls : formValues.customUrls,
    };
    const captureOptions = {
      saveReport: formValues.saveReport !== false,
      onProgress: (current, total) => event.sender.send('harness:progress', { current, total }),
      // A Catch AI Pricers run should only visit what the operator typed
      // in -- the built-in travel searches are part of the baseline
      // product list, not something a custom-URL run should add on top.
      includeTravelSearches: formValues.useDefaultUrls,
      shouldCancel: () => scanCancelRequested,
    };

    try {
      const { outPath, cancelled } = await withCapturedConsole(
        (line) => event.sender.send('harness:log', line),
        () => runCapture(effectiveConfig, captureOptions)
      );
      lastReportPath = outPath;
      return finish({ ok: true, outPath, cancelled });
    } catch (err) {
      return finish({ ok: false, error: err.message });
    }
  });

  ipcMain.handle('harness:copy-report', () => {
    if (!lastReportPath) {
      return {
        ok: false,
        error: 'No saved report to copy yet — run the harness with "Save results" turned on first.',
      };
    }
    try {
      clipboard.writeText(fs.readFileSync(lastReportPath, 'utf8'));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('confuser:get-status', () => confuserStatus());

  ipcMain.handle('stats:get-baseline', () => {
    const stats = loadBaselineStats();
    return {
      sitesScannedAllTime: stats.sitesScannedAllTime,
      scanRunsAllTime: stats.scanRunsAllTime,
      streak: computeBaselineStreak(stats.activityDates),
    };
  });

  ipcMain.handle('stats:get-persona', () => {
    const stats = loadPersonaStats();
    return {
      pagesVisitedAllTime: stats.pagesVisitedAllTime,
      activatedPersonas: stats.activatedPersonas,
      personaRunCounts: stats.personaRunCounts,
      totalPersonas: CONFUSER_PERSONAS.length,
      streak: computePersonaStreak(stats.activityDates),
    };
  });

  // How many of each persona's URLs have been auto-removed by
  // persona-smoke-test since the operator last added one back -- the
  // "Add a URL" control on that persona's roster entry only shows up
  // once this reaches ADD_URL_THRESHOLD.
  const ADD_URL_THRESHOLD = 2;

  ipcMain.handle('persona:get-url-status', () => {
    const removedCounts = loadRemovedCounts();
    const status = {};
    for (const persona of CONFUSER_PERSONAS) {
      const removed = removedCounts[persona.file] || 0;
      status[persona.name] = { removed, needsUrl: removed >= ADD_URL_THRESHOLD };
    }
    return status;
  });

  ipcMain.handle('persona:add-url', (_event, personaName, url) => {
    const entry = CONFUSER_PERSONAS.find((persona) => persona.name === personaName);
    if (!entry) return { ok: false, error: 'Unknown persona.' };

    const trimmed = (url || '').trim();
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (err) {
      return { ok: false, error: 'That doesn\'t look like a valid URL.' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'URL must start with http:// or https://.' };
    }

    // entry.urls is the same array REAL_URLS/ACTIVE_URLS already point
    // to, so pushing onto it here (inside addOverrideUrl) takes effect
    // immediately, without needing to restart the app.
    const evicted = addOverrideUrl(entry.file, trimmed, entry.urls);
    if (evicted === null) {
      return { ok: false, error: 'That URL is already in this persona\'s list.' };
    }

    clearRemovedCount(entry.file);
    return { ok: true };
  });

  // Shared by persona:run and confuser:run below -- only one of either
  // can ever be running at once (the window disables every other
  // button for the duration), so one flag is enough to let the
  // operator stop whichever one is actually in progress.
  let cancelRequested = false;

  ipcMain.handle('persona:cancel', () => {
    cancelRequested = true;
    return { ok: true };
  });

  ipcMain.handle('confuser:cancel', () => {
    cancelRequested = true;
    return { ok: true };
  });

  ipcMain.handle('persona:run', async (event, personaName) => {
    if (isPaused()) return { ok: false, error: 'Everything is paused. Resume from the tray or the Pause button.' };
    const entry = CONFUSER_PERSONAS.find((persona) => persona.name === personaName);
    if (!entry) return { ok: false, error: 'Unknown persona.' };

    saveSessionsToday(loadSessionsToday() + 1);

    cancelRequested = false;
    let pagesVisited = 0;

    // Visits the persona's ENTIRE list (not a 5-8 subset), then reshuffles
    // and goes again, looping until the operator stops it. Each pass is a
    // fresh weighted shuffle of entry.urls, so which pages run and in what
    // order keeps changing; a URL that fails 3 times in a row is spliced
    // out of entry.urls (see below) and simply won't appear next pass.
    const priorityDomains = loadPriorityDomains();
    const observations = loadObservations();
    const totalPages = entry.urls.length;
    const sendProgress = () => event.sender.send('persona:progress', { current: pagesVisited, total: totalPages });

    try {
      const context = await openPersonaContext(entry.profileDir, entry.device, entry.file);
      try {
        while (!cancelRequested) {
          const urlsToVisit = weightedShuffle([...entry.urls], (url) =>
            urlWeight(entry.file, url, { priorityDomains, observations })
          );
          if (urlsToVisit.length === 0) break;

          for (let i = 0; i < urlsToVisit.length; i++) {
            if (cancelRequested) break;
            const url = urlsToVisit[i];

            try {
              await visitOneSite(context, url, entry.file);
              recordUrlOutcome(entry.file, url, true);
              pagesVisited += 1;
              recordPersonaActivity(entry.name, 1);
            } catch (err) {
              console.error(`[${entry.name}] Failed on ${url}: ${err.message}`);
              if (recordUrlOutcome(entry.file, url, false)) {
                const index = entry.urls.indexOf(url);
                if (index !== -1) entry.urls.splice(index, 1);
              }
            }
            sendProgress();

            const isLastEntry = i === urlsToVisit.length - 1;
            if (!isLastEntry && !cancelRequested) {
              const gap = MIN_VISIT_GAP_MS + Math.random() * (MAX_VISIT_GAP_MS - MIN_VISIT_GAP_MS);
              await sleep(gap);
            }
          }

          // Finished a full pass through the list. Bulk-discover a batch of
          // new URLs (so the list keeps growing over a 24/7 run), then loop
          // and reshuffle for another pass unless the operator stopped it.
          if (!cancelRequested && entry.urls.length > 0) {
            await discoverNewUrls(context, entry.urls, entry.file, 25);
            const gap = MIN_VISIT_GAP_MS + Math.random() * (MAX_VISIT_GAP_MS - MIN_VISIT_GAP_MS);
            await sleep(gap);
          }
        }
      } finally {
        await context.close();
      }
    } catch (err) {
      return { ok: false, error: err.message, pagesVisited, totalPages };
    }

    // Counts as a run once it actually visited at least one page -- a
    // session that failed before ever opening a page (the catch above)
    // never reaches here at all, and one cancelled after the first page
    // still counts, same as activatedPersonas already treats it.
    if (pagesVisited > 0) recordPersonaRun(entry.name);

    return { ok: true, cancelled: cancelRequested, pagesVisited, totalPages };
  });

  ipcMain.handle('confuser:run', async (event) => {
    if (isPaused()) {
      return { cancelled: true, pagesVisited: 0, totalPages: 0, personasTouched: [], totalPersonas: CONFUSER_PERSONAS.length, status: confuserStatus() };
    }
    const send = (line: string) => event.sender.send('confuser:log', line);
    const queue = buildConfuserQueue();
    const personasTouched = new Set<string>();
    let pagesVisited = 0;
    let currentPersona = '';
    const sendProgress = (current) => event.sender.send('confuser:progress', { current, total: queue.length, persona: currentPersona });

    cancelRequested = false;
    send(`Mixed ${queue.length} pages from ${CONFUSER_PERSONAS.length} personas into one shuffled run.`);
    sendProgress(0);

    for (let i = 0; i < queue.length; i++) {
      if (cancelRequested) {
        send(`Stopped after ${pagesVisited} page(s) across ${personasTouched.size} persona(s).`);
        break;
      }
      const { personaName, profileDir, device, file, url } = queue[i];
      currentPersona = personaName;

      // No daily cap -- every persona in the shuffle runs. We still track
      // which personas have been touched this run (for the summary).
      if (!personasTouched.has(personaName)) {
        saveSessionsToday(loadSessionsToday() + 1);
        personasTouched.add(personaName);
      }

      send(`[${personaName}] Opening profile...`);
      try {
        const context = await openPersonaContext(profileDir, device, file);
        try {
          await withCapturedConsole(send, () => visitOneSite(context, url, file));
        } finally {
          await context.close();
        }
        recordUrlOutcome(file, url, true);
        pagesVisited += 1;
        // Recorded per page, right after it succeeds, not batched at the
        // end — a run that stops early (daily cap) or crashes partway
        // still gets credit for whatever it actually visited, and the
        // window's lifetime bar can tick up live as this loop runs.
        recordPersonaActivity(personaName, 1);
      } catch (err) {
        send(`[${personaName}] Failed on ${url}: ${err.message}`);
        if (recordUrlOutcome(file, url, false)) {
          const entry = CONFUSER_PERSONAS.find((persona) => persona.name === personaName);
          const index = entry ? entry.urls.indexOf(url) : -1;
          if (index !== -1) entry.urls.splice(index, 1);
          send(`[${personaName}] ${url} failed 3 checks in a row — removed from its URL list.`);
        }
      }

      sendProgress(i + 1);

      const isLastEntry = i === queue.length - 1;
      if (!isLastEntry && !cancelRequested) {
        const gap = MIN_VISIT_GAP_MS + Math.random() * (MAX_VISIT_GAP_MS - MIN_VISIT_GAP_MS);
        send(`Pausing ${Math.round(gap / 1000)}s before the next page...`);
        await sleep(gap);
      }
    }

    // Once per persona actually touched this run, not once per page --
    // same "how many times has this persona run" count a direct "Put on
    // a persona" run increments, so a Confuser session that happens to
    // shuffle in a persona's pages counts as a run for it too.
    for (const name of personasTouched) recordPersonaRun(name);

    return {
      pagesVisited,
      cancelled: cancelRequested,
      totalPages: queue.length,
      personasTouched: [...personasTouched],
      totalPersonas: CONFUSER_PERSONAS.length,
      status: confuserStatus(),
    };
  });

  // Background Mode's two settings (on/off, and 2/5/10/98 runs a day)
  // live in lib/autorun-settings.js, the same file the background engine
  // reads -- that shared file is what lets a choice made on the Settings
  // page actually change what the engine does. Each handler answers with
  // the settings as they now stand on disk.
  ipcMain.handle('autorun:get-status', () => loadAutorunSettings());

  ipcMain.handle('autorun:set-enabled', (_event, enabled) => {
    saveAutorunEnabled(enabled === true);
    return loadAutorunSettings();
  });

  ipcMain.handle('autorun:set-runs-per-day', (_event, runsPerDay) => {
    saveRunsPerDay(runsPerDay);
    return loadAutorunSettings();
  });

  // Behavior settings (rest cycles / circuit breaker / rate limit / opt-in
  // ad-click). Only ad-click is operator-tunable from the UI; the rest
  // default on and are read from disk by the engine.
  ipcMain.handle('behavior:get-status', () => loadBehaviorSettings());

  ipcMain.handle('behavior:set-ad-click', (_event, enabled, intensity) => {
    return saveAdClick(enabled === true, typeof intensity === 'number' ? intensity : undefined);
  });

  // Global pause / kill switch -- stops background mode AND any manual run.
  ipcMain.handle('run:get-paused', () => isPaused());
  ipcMain.handle('run:set-paused', (_event, paused) => {
    setPaused(paused === true);
    return isPaused();
  });

  // Local data export (JSON + CSV) of the operator's own findings.
  ipcMain.handle('data:export', () => {
    try {
      return { ok: true, ...exportData() };
    } catch (err: any) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('analyze:run', () => analyzeBaseline());

  ipcMain.handle('analyze-trackers:run', () => {
    const result = analyzeTrackers();

    // analyzeTrackers() just saved a fresh harness/priority-trackers.json
    // (see harness/analyze.js) -- read it back right away, alongside
    // whatever persona observations exist, so the Trackers tab can show
    // exactly what today's weighting looks like, not last time's.
    const priorityDomains = loadPriorityDomains();
    const observations = loadObservations();
    const personaWeights = CONFUSER_PERSONAS.map((persona) => ({
      name: persona.name,
      ...personaPriorityDetail(persona.file, { priorityDomains, observations }),
    })).sort((a, b) => b.weight - a.weight);

    return { ...result, personaWeights };
  });

  // Opens one saved baseline report in the OS's default text editor, so a
  // highlight on the analysis page can link straight to the run it came
  // from instead of just describing a number. outPath comes from the
  // renderer (a path analyzeBaseline() itself read out of /baseline), so
  // it's checked against BASELINE_DIR before ever reaching the OS rather
  // than trusted outright.
  ipcMain.handle('analyze:open-report', (_event, outPath) => {
    const resolved = path.resolve(String(outPath || ''));
    if (path.relative(BASELINE_DIR, resolved).startsWith('..')) {
      return { ok: false, error: 'Not a baseline report.' };
    }
    if (!fs.existsSync(resolved)) {
      return { ok: false, error: 'That report no longer exists.' };
    }
    shell.openPath(resolved);
    return { ok: true };
  });
}

export { showWindow, showAboutPage, registerIpcHandlers };
