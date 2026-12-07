const scanStreakBadge = document.getElementById('scanStreakBadge');
const damageSummaryDiv = document.getElementById('aiPricersSummary');
const exportDataButton = document.getElementById('exportDataButton');
const exportStatusDiv = document.getElementById('exportStatus');
const latestGapsSummaryDiv = document.getElementById('latestGapsSummary');

function setStatusText(div, text, kind) {
  div.textContent = text;
  div.className = kind || '';
}

function streakText(streak) {
  if (streak <= 0) return 'no streak yet';
  if (streak === 1) return '1 day streak';
  return `${streak} day streak`;
}

function renderStreakBadge(badgeEl, streak) {
  badgeEl.textContent = streakText(streak);
  badgeEl.classList.toggle('active', streak > 0);
}

function renderDamageSummary(baselineStats, personaStats) {
  const sites = baselineStats.sitesScannedAllTime || 0;
  const pages = personaStats.pagesVisitedAllTime || 0;
  damageSummaryDiv.textContent = `${sites} site(s) scanned · ${pages} persona page(s) visited all-time.`;
}

async function renderLatestGaps() {
  if (!latestGapsSummaryDiv || !window.analyzeAPI) return;
  try {
    const report = await window.analyzeAPI.run();
    latestGapsSummaryDiv.textContent = '';
    const highlights = (report && report.highlights) || [];
    if (highlights.length === 0) {
      latestGapsSummaryDiv.textContent = 'No significant price gaps found in saved scans yet.';
      return;
    }
    const line = document.createElement('div');
    line.className = 'trend-line';
    const top = highlights.slice(0, 5).map((h) => {
      const gap = h.cheapestGap != null ? h.cheapestGap : h.highestGap;
      const sign = gap > 0 ? '+' : '';
      return `${h.label} (${sign}$${Math.abs(gap).toFixed(2)})`;
    });
    line.textContent = `${highlights.length} product(s) with a real-vs-fresh gap: ${top.join(', ')}.`;
    latestGapsSummaryDiv.appendChild(line);
  } catch (err) {
    latestGapsSummaryDiv.textContent = '';
  }
}

async function render() {
  const [baselineStats, personaStats] = await Promise.all([
    window.statsAPI.getBaseline(),
    window.statsAPI.getPersona(),
  ]);

  renderStreakBadge(scanStreakBadge, baselineStats.streak);
  renderDamageSummary(baselineStats, personaStats);
  renderLatestGaps();
}

exportDataButton.addEventListener('click', async () => {
  exportDataButton.disabled = true;
  setStatusText(exportStatusDiv, 'Exporting...');
  const result = await window.dataAPI.export();
  exportDataButton.disabled = false;
  if (result.ok) {
    setStatusText(exportStatusDiv, `Saved to:\n${result.jsonPath}\n${result.csvPath}`, 'ok');
  } else {
    setStatusText(exportStatusDiv, `Error: ${result.error}`, 'error');
  }
});

render();