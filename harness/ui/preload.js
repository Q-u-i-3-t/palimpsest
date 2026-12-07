// Runs in a privileged context before the window's page loads. Exposes
// only these specific functions to the page — not all of Node or
// Electron — so the page itself can't reach the filesystem or run
// commands directly.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('harnessAPI', {
  getDefaults: () => ipcRenderer.invoke('harness:get-defaults'),
  precheck: () => ipcRenderer.invoke('harness:precheck'),
  run: (formValues) => ipcRenderer.invoke('harness:run', formValues),
  cancel: () => ipcRenderer.invoke('harness:cancel'),
  onLog: (callback) => ipcRenderer.on('harness:log', (event, line) => callback(line)),
  onProgress: (callback) => ipcRenderer.on('harness:progress', (event, progress) => callback(progress)),
  onDone: (callback) => ipcRenderer.on('harness:done', (event, result) => callback(result)),
  copyReport: () => ipcRenderer.invoke('harness:copy-report'),
});

contextBridge.exposeInMainWorld('confuserAPI', {
  getStatus: () => ipcRenderer.invoke('confuser:get-status'),
  run: () => ipcRenderer.invoke('confuser:run'),
  cancel: () => ipcRenderer.invoke('confuser:cancel'),
  onLog: (callback) => ipcRenderer.on('confuser:log', (event, line) => callback(line)),
  onProgress: (callback) => ipcRenderer.on('confuser:progress', (event, progress) => callback(progress)),
});

contextBridge.exposeInMainWorld('personaAPI', {
  run: (personaName) => ipcRenderer.invoke('persona:run', personaName),
  cancel: () => ipcRenderer.invoke('persona:cancel'),
  onProgress: (callback) => ipcRenderer.on('persona:progress', (event, progress) => callback(progress)),
  getUrlStatus: () => ipcRenderer.invoke('persona:get-url-status'),
  addUrl: (personaName, url) => ipcRenderer.invoke('persona:add-url', personaName, url),
});

contextBridge.exposeInMainWorld('autorunAPI', {
  getStatus: () => ipcRenderer.invoke('autorun:get-status'),
  setEnabled: (enabled) => ipcRenderer.invoke('autorun:set-enabled', enabled),
  setRunsPerDay: (runsPerDay) => ipcRenderer.invoke('autorun:set-runs-per-day', runsPerDay),
});

contextBridge.exposeInMainWorld('behaviorAPI', {
  getStatus: () => ipcRenderer.invoke('behavior:get-status'),
  setAdClick: (enabled, intensity) => ipcRenderer.invoke('behavior:set-ad-click', enabled, intensity),
});

contextBridge.exposeInMainWorld('runAPI', {
  getPaused: () => ipcRenderer.invoke('run:get-paused'),
  setPaused: (paused) => ipcRenderer.invoke('run:set-paused', paused),
});

contextBridge.exposeInMainWorld('dataAPI', {
  export: () => ipcRenderer.invoke('data:export'),
});

contextBridge.exposeInMainWorld('analyzeAPI', {
  run: () => ipcRenderer.invoke('analyze:run'),
  runTrackers: () => ipcRenderer.invoke('analyze-trackers:run'),
  openReport: (outPath) => ipcRenderer.invoke('analyze:open-report', outPath),
});

contextBridge.exposeInMainWorld('statsAPI', {
  getBaseline: () => ipcRenderer.invoke('stats:get-baseline'),
  getPersona: () => ipcRenderer.invoke('stats:get-persona'),
});

contextBridge.exposeInMainWorld('setupAPI', {
  getDefaults: () => ipcRenderer.invoke('harness:get-defaults'),
  save: (values) => ipcRenderer.invoke('setup:save', values),
  detect: () => ipcRenderer.invoke('setup:detect'),
});
