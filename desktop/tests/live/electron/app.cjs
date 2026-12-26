// A window with a few buttons and lines, made with Electron. Every second it writes what Electron says about a screen
// reader, and at once when Electron tells of a change: a line of JSON each, into the file COMPANIONS_ELECTRON_SAYS names.
// `on` is app.accessibilitySupportEnabled, `modes` what Chromium has switched on for it. electron.mjs starts it and ends it.
// With COMPANIONS_ELECTRON_HIDDEN=1 its window never shows and nothing comes to the front.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const hidden = process.env.COMPANIONS_ELECTRON_HIDDEN === '1';
const say = what => fs.appendFileSync(process.env.COMPANIONS_ELECTRON_SAYS, `${JSON.stringify({ t: Date.now(), ...what })}\n`);

if (hidden) app.setActivationPolicy?.('prohibited');
app.on('accessibility-support-changed', (_event, on) => say({ event: on }));
app.on('window-all-closed', () => app.quit());
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 900, height: 700, show: false });
  await window.loadFile(path.join(__dirname, 'page.html'));
  if (!hidden) {
    window.show();
    app.focus({ steal: true });
  }
  say({ pid: process.pid, electron: process.versions.electron, chromium: process.versions.chrome });
  const look = () => say({ on: app.accessibilitySupportEnabled, modes: app.getAccessibilitySupportFeatures(), front: window.isFocused() });
  look();
  setInterval(look, 1000);
}).catch(e => { say({ broke: String(e.stack || e) }); app.exit(1); });
