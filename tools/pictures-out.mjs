// The app's settings window in pictures, light and dark, at its usual size and a small one, written to the output as text.
import { launchBrowser, sleep } from '../web/test/harness.mjs';
import { servePages, startApp } from '../desktop/tests/fake-app.mjs';
import { handsOn } from '../desktop/tests/window-hands.mjs';
import { designOf, small } from './lib/drawn-skins.mjs';
import { writeMade } from '../engine/made-file.js';
const SEEN = [{ app: 'com.example.notes', name: 'Notes' }, { app: 'com.example.fox', name: 'Fox', web: 'browser', engine: 'webkit' }, { app: 'com.example.chat', name: 'Chat', web: 'page', engine: 'webkit' }];
const MINE = 'my-000000000001', source = small(), server = await servePages(), browser = await launchBrowser();
try {
  for (const theme of ['light', 'dark']) for (const [width, height] of [[1040, 752], [760, 532]]) {
    const app = await startApp({ browser, server, frozen: true, kept: { files: new Map([[MINE, writeMade({ design: { ...designOf(source, 'W'.repeat(24)), id: MINE }, source })]]),
      store: { language: 'en', 'panel.theme': theme, 'desktop.apps.seen': JSON.stringify(SEEN) }, cast: ['bit', 'clawd', 'chromie'] } });
    app.config = { dock: true, places: true, overFullScreenDefault: true, accessibility: true, desktopPictures: 'allowed', fineScreen: true, pagesOn: ['chromium', 'webkit'] };
    const win = await app.openSettings(), me = await handsOn(win), { page } = win;
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
    const shot = async name => {
      await sleep(1500);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      console.log(`PICTURE ${name}-${width}-${theme}.png`);
      for (const line of data.match(/.{1,2000}/g)) console.log(`P:${line}`);
    };
    const steps = [['everyone', () => me.sees('appentry')], ['settings', async () => { await me.press('appentry'); await me.sees('place:apps'); }], ['apps', () => me.press('apps')],
      ['clicks', async () => { await me.press('apps', 'clicks'); await me.sees('allOff'); }], ['hidden', async () => { await me.press('everyone', 'hide'); await me.reads('hide', 'Show everyone'); }],
      ['long-name', async () => { await me.press('hide'); await win.evaluate(`document.querySelector('[data-focus="roster:${MINE}"], [data-focus="tile:${MINE}"]')?.scrollIntoView({ block: 'center' })`); await me.press(`roster:${MINE}`); }]];
    for (const [name, go] of steps) {
      try { await go(); } catch (error) { console.log(`${name} ${width} ${theme}: ${error.message}`); process.exitCode = 1; }
      await shot(name);
    }
    await app.close();
    console.log(theme, width, app.errors.length ? app.errors : 'fine');
  }
} finally { await browser.close(); server.close(); }
