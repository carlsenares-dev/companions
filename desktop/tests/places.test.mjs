// The settings window's section for where companions go: which switches show with and without the
// Accessibility permission on a Mac, their names there, and an app's web pages by what draws them. The page is the
// real one, in a headless Chrome (fake-app.mjs).   node --test desktop/tests/places.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, KEYS } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

// Each switch there with how it stands, and each app with what is chosen for it.
const SHOWN = `[...document.querySelectorAll('[data-section="places"] :is([aria-checked], .value)')].map(one => (one.matches('.value') ? one.getAttribute('aria-label').split(': ') : [one.getAttribute('aria-label'), one.getAttribute('aria-checked') === 'true']))`;

test('where companions go, with and without the permission', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const seen = JSON.stringify([{ app: 'com.example.mail', name: 'Mail', web: 'browser', engine: 'webkit' }, { app: 'com.example.chat', name: 'Chat', web: 'page' }]);
  const kept = { files: new Map(), store: { language: 'en', [APPS_SEEN]: seen }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  const click = key => app.windows.settings.evaluate(`document.querySelector('[data-focus="${key}"]').click()`);
  const pick = async (app, name) => { await click(`window:com.example.${app}`); await run(`[...document.querySelectorAll('.pop button')].find(one => one.querySelector('b').textContent === ${JSON.stringify(name)}).click()`); };
  const run = text => app.windows.settings.evaluate(text);
  const { appEverywhere: EVERYWHERE, appWindows: ONLY, appItsWindows: WINDOWS, appNever: NEVER } = STRINGS;
  const open = async config => {
    if (app.windows.settings) await app.closeSettings();
    app.config = { places: true, ...config };
    const window = await app.openSettings();
    await window.evaluate(`__companions.panel.openApp('places') && 0`);
    await window.evaluate(`document.querySelector('[data-focus="apps"]')?.click()`);      // (Choose apps, where there is something to choose)
    return window.evaluate(SHOWN);
  };
  const pagesOn = ['chromium', 'webkit'], mac = { dock: true, pagesOn };
  assert.deepEqual(await open({ ...mac, accessibility: false }), [[STRINGS.placeIconsMac, true], [STRINGS.placeWindows, true], ['Mail', WINDOWS], ['Chat', WINDOWS], [STRINGS.keepFree, false]], 'windows and widgets need no permission, nor does keeping text free');
  // The permission's row: given before and lost, it says so when the window opens; else once macOS showed no dialog.
  const row = () => app.windows.settings.evaluate(`document.querySelector('.access [data-ui="text"]').textContent`);
  assert.equal(await row(), STRINGS['access.ask']);
  kept.store['desktop.axGiven'] = 'true';
  await open({ ...mac, accessibility: false });
  assert.equal(await row(), STRINGS['access.again']);
  delete kept.store['desktop.axGiven'];
  await open({ ...mac, accessibility: false, dialog: false });
  await app.windows.settings.evaluate(`document.querySelector('.access button').click()`);
  await sleep(300);
  assert.equal(await row(), STRINGS['access.again']);
  assert.deepEqual(await open({ dock: false, accessibility: null, pagesOn }), [
    [STRINGS.placeIcons, true], [STRINGS.placeTaskbar, true], [STRINGS.placeWindows, true], [STRINGS.placeApps, true],
    ['Mail', EVERYWHERE], [STRINGS.itsPages, true], ['Chat', EVERYWHERE], [STRINGS.keepFree, false],
  ]);
  assert.deepEqual(await open({ ...mac, accessibility: true }), [
    [STRINGS.placeIconsMac, true], [STRINGS.placeDock, true], [STRINGS.placeWindows, true], [STRINGS.placeApps, true],
    ['Mail', EVERYWHERE], [STRINGS.itsPages, true], ['Chat', EVERYWHERE], [STRINGS.keepFree, false],
  ]);
  await sleep(1300);                                           // (it has asked for the permission once more)
  for (const key of ['pages:com.example.mail', 'keepFree']) await click(key);
  await pick('chat', ONLY);
  await sleep(300);
  const saved = () => [WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF].map(key => kept.store[key] ?? null), CHAT = '["com.example.chat"]', MAIL = '["com.example.mail"]';
  assert.deepEqual([saved(), kept.store[KEYS.keepFree]], [[null, CHAT, null, MAIL], 'true']);
  const now = [['Mail', EVERYWHERE], [STRINGS.itsPages, false], ['Chat', ONLY], [STRINGS.keepFree, true]];
  assert.deepEqual((await run(SHOWN)).slice(4), now);
  // What is chosen stays when the window opens again, and is saved by the app's name.
  assert.deepEqual((await open({ ...mac, accessibility: true })).slice(4), now);
  await pick('chat', NEVER);
  await run('__companions.store.allSent()');
  assert.deepEqual(saved(), [CHAT, CHAT, null, MAIL]);
  assert.deepEqual((await open({ ...mac, accessibility: false })).at(-2), ['Chat', NEVER]);
  await pick('chat', WINDOWS);
  await run('__companions.store.allSent()');
  assert.deepEqual((await open({ ...mac, accessibility: true })).slice(-2), [['Chat', ONLY], [STRINGS.keepFree, true]]);
  await pick('chat', EVERYWHERE);
  await run('__companions.store.allSent()');
  assert.deepEqual(saved(), ['[]', '[]', CHAT, MAIL], 'everywhere, with its page');

  // In the smallest window no name lies under its button, whatever its words are, and the button keeps to one line.
  const names = ['Festplattendienstprogramm', 'Several Words', 'Short'].map((name, i) => ({ app: `long${i}`, name }));
  Object.assign(kept.store, { [APPS_SEEN]: JSON.stringify(names), [APPS_OFF]: JSON.stringify(names.map(one => one.app)) });
  await open({ ...mac, accessibility: true });
  await app.windows.settings.page.send('Emulation.setDeviceMetricsOverride', { width: 760, height: 800, deviceScaleFactor: 1, mobile: false });
  const rows = await run(`(async () => { await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); return ['long0', 'long1', 'long2'].map(key => {
    const button = document.querySelector('[data-focus="window:' + key + '"]').getBoundingClientRect(), words = document.createRange(), row = document.querySelector('[data-section="window:' + key + '"]');
    words.selectNodeContents(row.querySelector('.name > :last-child'));
    const all = [...words.getClientRects()], out = row.getBoundingClientRect();
    return [all.some(one => one.right > button.left && one.left < button.right && one.bottom > button.top && one.top < button.bottom), button.height < 40, button.right <= out.right + 1 && all.every(one => one.right <= out.right + 1)];
  }); })()`);
  assert.deepEqual(rows, Array(3).fill([false, true, true]), 'covered, in one line, inside its row');
});
