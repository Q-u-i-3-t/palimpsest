// Plain JS, no framework — this only ever talks to the main process
// through the harnessAPI the preload script exposes.

const scanTiles = document.querySelectorAll('.scan-tile');
const baselineTileIcon = document.getElementById('baselineTileIcon');
const scanResultStatusDiv = document.getElementById('scanResultStatus');
const scanCopyReportButton = document.getElementById('scanCopyReportButton');
const scanStopButton = document.getElementById('scanStopButton');
const pauseAllButton = document.getElementById('pauseAllButton');

const confuserButton = document.getElementById('confuserButton');
const confuserStatusDiv = document.getElementById('confuserStatus');
const confuserCardIcon = document.getElementById('confuserCardIcon');
const confuserCard = document.querySelector('.card-confuser');
const personaRunStatusDiv = document.getElementById('personaRunStatus');
const personaCardIcon = document.getElementById('personaCardIcon');

const topMenuButton = document.getElementById('topMenuButton');
const topMenuDropdown = document.getElementById('topMenuDropdown');

// The hero's photo is replaced by this live log, in the same slot,
// whenever a scan or The Confuser is actively running -- see
// setHeroActive below.
const heroSection = document.querySelector('.hero');
const heroActivityLog = document.getElementById('heroActivityLog');
function setHeroActive(active) {
  heroSection.classList.toggle('active', active);
}

function appendLine(div, line) {
  div.textContent += `${line}\n`;
  div.scrollTop = div.scrollHeight;
}

function setStatusText(div, text, kind) {
  div.textContent = text;
  div.className = kind || '';
}

topMenuButton.addEventListener('click', () => {
  const isOpen = topMenuDropdown.classList.toggle('open');
  topMenuButton.setAttribute('aria-expanded', String(isOpen));
});
document.addEventListener('click', (event) => {
  if (topMenuButton.contains(event.target) || topMenuDropdown.contains(event.target)) return;
  topMenuDropdown.classList.remove('open');
  topMenuButton.setAttribute('aria-expanded', 'false');
});

function svgIcon(innerPaths, strokeWidth) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${innerPaths}</svg>`;
}

// Every persona is available from the start -- just render its icon and
// name. (The old points and lock tiers are gone.)
function renderPersonaIcons() {
  document.querySelectorAll('.persona-buttons button[data-persona]').forEach((button) => {
    const name = button.dataset.persona;
    const iconTile = button.querySelector('.persona-icon-tile');
    const nameSpan = button.querySelector('.persona-name');
    button.disabled = false;
    button.title = '';
    if (nameSpan) nameSpan.textContent = name;
    if (iconTile) {
      iconTile.classList.remove('locked');
      iconTile.innerHTML = svgIcon(PERSONA_ICONS[name] || '', '1.6');
    }
  });
}

// A run count instead of a checkmark, on purpose -- a checkmark reads as
// "done," which is the opposite of what a roster tile should say about a
// persona that's actually meant to be run again and again.
function describeRunCount(count) {
  return count === 1 ? '1 run' : `${count} runs`;
}

function updateRoster(runCounts) {
  document.querySelectorAll('.persona-buttons button[data-persona]').forEach((button) => {
    const name = button.dataset.persona;
    const count = runCounts[name] || 0;
    button.classList.toggle('persona-run-1', count === 1);
    button.classList.toggle('persona-run-2', count === 2);
    button.classList.toggle('persona-run-3-plus', count >= 3);
    const runCountSpan = button.querySelector('.persona-run-count');
    runCountSpan.textContent = count > 0 ? describeRunCount(count) : '';
  });
}

async function refreshPersonaStats() {
  const stats = await window.statsAPI.getPersona();
  updateRoster(stats.personaRunCounts);
}

// Baseline and Spy Back now run from their own pages (baseline.html,
// (baseline.html) -- clicking "Scan now" there fires the scan and navigates
// straight back here without waiting, so this page has to be able to
// pick the run back up mid-flight instead of having started it itself.
// The ?activity= query param is how the sub-page tells this page "a
// scan just started, show it as running immediately" without racing
// the first onProgress/onLog event.
let scanInProgress = false;
let confuserInProgress = false;

function setScanTilesDisabled(disabled) {
  scanTiles.forEach((tile) => tile.classList.toggle('disabled', disabled));
}

const activityParam = new URLSearchParams(window.location.search).get('activity');
if (activityParam === 'baseline') {
  scanInProgress = true;
  heroActivityLog.textContent = '';
  setHeroActive(true);
  setStatusText(scanResultStatusDiv, '');
  scanCopyReportButton.style.display = 'none';
  baselineTileIcon.classList.add('playing');
  setScanTilesDisabled(true);
  confuserButton.disabled = true;
  scanStopButton.disabled = false;
  scanStopButton.textContent = 'Stop scan';
  scanStopButton.style.display = '';
}

scanStopButton.addEventListener('click', async () => {
  scanStopButton.disabled = true;
  scanStopButton.textContent = 'Stopping...';
  await window.harnessAPI.cancel();
});

// Kill switch: pause / resume all automated activity (background + manual).
function reflectPaused(paused) {
  pauseAllButton.textContent = paused ? 'Resume everything' : 'Pause everything';
  pauseAllButton.classList.toggle('paused', paused);
}
window.runAPI.getPaused().then(reflectPaused);
pauseAllButton.addEventListener('click', async () => {
  const nowPaused = await window.runAPI.setPaused(pauseAllButton.textContent === 'Pause everything');
  reflectPaused(nowPaused);
});

window.harnessAPI.onLog((line) => appendLine(heroActivityLog, line));

// The main process already wrote this site's visit to disk (see
// baseline-stats.js) by the time this event arrives, so refetching is
// always accurate — no need to guess the new total client-side. A scan
// A scan is the only thing that changes the roster's run counts, so this
// is the only place that needs to redraw them.
window.harnessAPI.onProgress(async () => {
  await refreshPersonaStats();
  refreshConfuserStatus();
});

// Whatever page happens to be loaded when a scan (started here or from
// baseline.html) finishes picks this up -- see the comment on
// harness:run's handler in main.js for why a broadcast event, rather
// than this page's own await, is what carries the result home.
window.harnessAPI.onDone(async (result) => {
  if (result.ok && result.cancelled) {
    const savedNote = result.outPath
      ? `Saved: ${result.outPath}`
      : 'Report saving was turned off, so nothing was written to /baseline.';
    appendLine(heroActivityLog, `Stopped early. ${savedNote}`);
    setStatusText(scanResultStatusDiv, `Stopped early. ${savedNote}`, 'ok');
    if (result.outPath) {
      scanCopyReportButton.textContent = 'Copy report to clipboard';
      scanCopyReportButton.style.display = '';
    }
  } else if (result.ok && result.outPath) {
    appendLine(heroActivityLog, `Done. Saved: ${result.outPath}`);
    setStatusText(scanResultStatusDiv, `Done. Saved: ${result.outPath}`, 'ok');
    scanCopyReportButton.textContent = 'Copy report to clipboard';
    scanCopyReportButton.style.display = '';
  } else if (result.ok) {
    appendLine(heroActivityLog, 'Done. (Report saving was turned off, so nothing was written to /baseline.)');
    setStatusText(scanResultStatusDiv, 'Done. (Report saving was turned off, so nothing was written to /baseline.)', 'ok');
  } else {
    appendLine(heroActivityLog, `Error: ${result.error}`);
    setStatusText(scanResultStatusDiv, `Error: ${result.error}`, 'error');
  }

  baselineTileIcon.classList.remove('playing');
  scanInProgress = false;
  setScanTilesDisabled(false);
  scanStopButton.style.display = 'none';
  scanStopButton.disabled = false;
  scanStopButton.textContent = 'Stop scan';

  renderPersonaIcons();
  await refreshConfuserStatus();

  // Leave the finished log up for a moment so the last line is actually
  // readable before the hero flips back to the cat portrait.
  setTimeout(() => setHeroActive(false), 3000);
});

scanCopyReportButton.addEventListener('click', async () => {
  const result = await window.harnessAPI.copyReport();
  if (result.ok) {
    scanCopyReportButton.textContent = 'Copied!';
    setTimeout(() => {
      scanCopyReportButton.textContent = 'Copy report to clipboard';
    }, 2000);
  } else {
    setStatusText(scanResultStatusDiv, `Error: ${result.error}`, 'error');
  }
});

function describeConfuserStatus(status) {
  return `${status.sessionsToday} session(s) run today`;
}

async function refreshConfuserStatus() {
  const status = await window.confuserAPI.getStatus();

  confuserCard.classList.remove('locked');

  setStatusText(confuserStatusDiv, describeConfuserStatus(status));
  // A scan started from baseline.html shares the hero's
  // live-log slot with The Confuser, same as before -- scanInProgress
  // keeps this disabled until that scan's onDone fires.
  confuserButton.disabled = scanInProgress;
  if (scanInProgress) {
    confuserButton.title = 'A scan is currently running.';
  } else {
    confuserButton.removeAttribute('title');
  }
}

window.confuserAPI.onLog((line) => appendLine(heroActivityLog, line));
// Each page visit is already recorded to disk (see lib/persona-stats.js)
// before this event fires, including which persona it belongs to, so the
// persona roster can just refetch and redraw. Also surfaces which persona
// is currently running, right in the Confuser status line.
window.confuserAPI.onProgress(({ persona }) => {
  refreshPersonaStats();
  if (persona && confuserInProgress) {
    setStatusText(confuserStatusDiv, `Now running: ${persona}`);
  }
});
refreshPersonaStats();

async function initPersonaIcons() {
  renderPersonaIcons();
  await refreshConfuserStatus();
}
initPersonaIcons();

confuserButton.addEventListener('click', async () => {
  // While a run is in progress this same button is showing "Stop" --
  // clicking it then signals the main process to stop after the page
  // it's currently on, rather than starting a second run.
  if (confuserInProgress) {
    await window.confuserAPI.cancel();
    setStatusText(confuserStatusDiv, 'Stopping...');
    return;
  }
  if (scanInProgress) return;

  const confirmed = confirm('Run The Great Confuser now?\n\nThis opens real browser windows and runs every persona, in a shuffled order, one after another.');
  if (!confirmed) return;

  heroActivityLog.textContent = '';
  setHeroActive(true);
  setAllPersonaButtonsDisabled(true);
  confuserInProgress = true;
  confuserCardIcon.classList.add('playing');
  // Confuser and a scan share the hero's live-log slot -- disable the
  // tiles for the run's duration so a click can't navigate away and
  // orphan this run's own await below.
  setScanTilesDisabled(true);
  confuserButton.textContent = 'Stop';

  const result = await window.confuserAPI.run();

  confuserButton.textContent = 'POISON THE WELL';
  setHeroActive(false);
  confuserInProgress = false;
  confuserCardIcon.classList.remove('playing');
  setScanTilesDisabled(false);
  await refreshPersonaStats();
  renderPersonaIcons();
  // refreshConfuserStatus below sets confuserStatusDiv's text too (the
  // ongoing "X/Y sessions used" line) -- the actual result of this run
  // has to be set after it, or it'd get overwritten immediately.
  await refreshConfuserStatus();

  if (result.cancelled) {
    setStatusText(
      confuserStatusDiv,
      `Stopped after ${result.pagesVisited} of ${result.totalPages} shuffled page(s), across ${result.personasTouched.length} of ${result.totalPersonas} personas (${result.personasTouched.join(', ') || 'none'}). ${describeConfuserStatus(result.status)}`,
      'ok'
    );
  } else {
    setStatusText(
      confuserStatusDiv,
      `Visited ${result.pagesVisited} of ${result.totalPages} shuffled page(s), across ${result.personasTouched.length} of ${result.totalPersonas} personas (${result.personasTouched.join(', ') || 'none'}). ${describeConfuserStatus(result.status)}`,
      'ok'
    );
  }
});

// One persona at a time — running two at once would just be confusing to
// watch, so every button (including Confuser's) disables while any one
// persona is mid-run.
function setAllPersonaButtonsDisabled(disabled) {
  document.querySelectorAll('.persona-buttons button[data-persona]').forEach((button) => {
    button.disabled = disabled;
  });
}

// Tracks which persona (if any) is currently running, so the single
// onProgress listener registered below knows whose status line to
// update — same reasoning as harnessAPI/confuserAPI's onProgress:
// registered once for the page's lifetime rather than per click.
let currentRunningPersona = null;
window.personaAPI.onProgress(({ current, total }) => {
  if (currentRunningPersona) {
    setStatusText(personaRunStatusDiv, `Running ${currentRunningPersona}... (${current} page(s) visited)`);
  }
});

async function runPersona(personaName, button) {
  setAllPersonaButtonsDisabled(true);
  confuserButton.disabled = true;
  // Keep just this one button enabled, re-labeled as Stop, so clicking
  // it again can signal a cancel -- every other persona button and
  // Confuser's stay disabled for the run's duration, same as before.
  button.disabled = false;
  // Swap only the name span's text, not the whole button.
  const nameSpan = button.querySelector('.persona-name');
  const originalText = nameSpan.textContent;
  nameSpan.textContent = 'Stop';
  currentRunningPersona = personaName;
  personaCardIcon.classList.add('playing');
  setStatusText(personaRunStatusDiv, `Running ${personaName}...`);

  const result = await window.personaAPI.run(personaName);
  currentRunningPersona = null;
  personaCardIcon.classList.remove('playing');

  nameSpan.textContent = originalText;
  if (result.ok && result.cancelled) {
    setStatusText(personaRunStatusDiv, `${personaName}: stopped after ${result.pagesVisited} page(s).`, 'ok');
  } else if (result.ok) {
    setStatusText(personaRunStatusDiv, `${personaName}: visited ${result.pagesVisited} page(s).`, 'ok');
  } else {
    setStatusText(personaRunStatusDiv, `${personaName}: ${result.error}`, 'error');
  }

  await refreshPersonaStats();
  renderPersonaIcons();
  await refreshConfuserStatus();
}

// Clicking any persona opens this one shared modal -- repopulated per
// persona rather than building all twenty into the page up front. It's
// the deliberate "yes, actually do this" step that used to be a native
// confirm() dialog: Run persona (or Stop, if this is the one currently
// running) always shows; Add URL only shows once persona-smoke-test (or
// a real run -- see lib/persona-url-health.js) has pulled 2 of this
// persona's URLs for failing 3 checks in a row.
const personaModalOverlay = document.getElementById('personaModalOverlay');
const personaModalNameHeading = document.getElementById('personaModalName');
const personaModalRunButton = document.getElementById('personaModalRunButton');
const personaModalRunStatusDiv = document.getElementById('personaModalRunStatus');
const personaModalUrlSection = document.getElementById('personaModalUrlSection');
const personaModalUrlInput = document.getElementById('personaModalUrlInput');
const personaModalAddUrlButton = document.getElementById('personaModalAddUrlButton');
const personaModalUrlStatusDiv = document.getElementById('personaModalUrlStatus');
const personaModalCloseButton = document.getElementById('personaModalClose');

let modalPersonaName = null;
let modalPersonaButton = null;

function closePersonaModal() {
  personaModalOverlay.hidden = true;
  modalPersonaName = null;
  modalPersonaButton = null;
  personaModalUrlInput.value = '';
  setStatusText(personaModalRunStatusDiv, '');
  setStatusText(personaModalUrlStatusDiv, '');
}

async function openPersonaModal(personaName, button) {
  modalPersonaName = personaName;
  modalPersonaButton = button;
  personaModalNameHeading.textContent = personaName;
  personaModalRunButton.textContent = currentRunningPersona === personaName ? 'Stop' : 'Run persona';
  setStatusText(personaModalRunStatusDiv, '');
  setStatusText(personaModalUrlStatusDiv, '');
  personaModalUrlInput.value = '';

  const status = await window.personaAPI.getUrlStatus();
  const info = status[personaName];
  personaModalUrlSection.hidden = !info || !info.needsUrl;

  personaModalOverlay.hidden = false;
}

personaModalCloseButton.addEventListener('click', closePersonaModal);
// Clicking the dimmed backdrop closes it too, same as clicking outside
// any other dialog -- only when the click actually lands on the overlay
// itself, not something bubbling up from inside the modal box.
personaModalOverlay.addEventListener('click', (event) => {
  if (event.target === personaModalOverlay) closePersonaModal();
});

personaModalRunButton.addEventListener('click', () => {
  const personaName = modalPersonaName;
  const button = modalPersonaButton;
  closePersonaModal();

  // While this persona is running, the modal's own button is the Stop
  // control instead of starting a second run -- same as the roster
  // button's own label already shows while runPersona is in progress.
  if (currentRunningPersona === personaName) {
    window.personaAPI.cancel();
    setStatusText(personaRunStatusDiv, `Stopping ${currentRunningPersona}...`);
    return;
  }
  runPersona(personaName, button);
});

personaModalAddUrlButton.addEventListener('click', async () => {
  const personaName = modalPersonaName;
  const url = personaModalUrlInput.value.trim();

  if (!url) {
    setStatusText(personaModalUrlStatusDiv, 'Type a URL first.', 'error');
    return;
  }

  personaModalAddUrlButton.disabled = true;
  const result = await window.personaAPI.addUrl(personaName, url);
  personaModalAddUrlButton.disabled = false;

  if (result.ok) {
    personaModalUrlInput.value = '';
    setStatusText(personaModalUrlStatusDiv, 'Added!', 'ok');
    // Backend already cleared this persona's removed-since-add count --
    // wait a moment so "Added!" is actually visible before this section
    // (and that message with it) disappears along with it.
    setTimeout(() => {
      personaModalUrlSection.hidden = true;
    }, 1200);
  } else {
    setStatusText(personaModalUrlStatusDiv, result.error, 'error');
  }
});

document.querySelectorAll('.persona-buttons button[data-persona]').forEach((button) => {
  button.addEventListener('click', () => openPersonaModal(button.dataset.persona, button));
});
