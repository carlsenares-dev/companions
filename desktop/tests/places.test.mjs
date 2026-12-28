// The settings window's section for where companions go: which switches show with and without the
// Accessibility permission on a Mac, their names there, and an app's web pages by what draws them. The page is the
// real one, in a headless Chrome (fake-app.mjs).   node --test desktop/tests/places.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { WINDOWS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

const SHOWN = `[...document.querySelectorAll('[data-section="places"] [aria-checked]')].map(one => [one.getAttribute('aria-label'), one.getAttribute('aria-checked') === 'true'])`;

test('where companions go, with and without the permission', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const seen = JSON.stringify([{ app: 'com.example.mail', name: 'Mail', web: 'browser', engine: 'webkit' }, { app: 'com.example.chat', name: 'Chat', web: 'page' }]);
  const kept = { files: new Map(), store: { language: 'en', [APPS_SEEN]: seen }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  const click = key => app.windows.settings.evaluate(`document.querySelector('[data-focus="${key}"]').click()`);
  const open = async config => {
    if (app.windows.settings) await app.closeSettings();
    app.config = { places: true, ...config };
    const window = await app.openSettings();
    await window.evaluate(`__companions.panel.openApp('places') && 0`);
    await window.evaluate(`document.querySelector('[data-focus="apps"]')?.click()`);      // (Choose apps, where there is something to choose)
    return window.evaluate(SHOWN);
  };
  const pagesOn = ['chromium', 'webkit'], mac = { dock: true, pagesOn };
  assert.deepEqual(await open({ ...mac, accessibility: false }), [[STRINGS.placeIconsMac, true], [STRINGS.placeWindows, true], ['Mail', true], ['Chat', true]], 'windows and widgets need no permission');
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
    ['Mail', true], ['Inside Mail', true], [STRINGS.itsPages, true], ['Chat', true], ['Inside Chat', true], [STRINGS.placeByHand, true],
  ]);
  assert.deepEqual(await open({ ...mac, accessibility: true }), [
    [STRINGS.placeIconsMac, true], [STRINGS.placeDock, true], [STRINGS.placeWindows, true], [STRINGS.placeApps, true],
    ['Mail', true], ['Inside Mail', true], [STRINGS.itsPages, true], ['Chat', true], ['Inside Chat', true], [STRINGS.placeByHand, true],
  ]);
  await sleep(1300);                                           // (it has asked for the permission once more)
  for (const key of ['pages:com.example.mail', 'app:com.example.chat', 'place:byHand']) await click(key);
  await sleep(300);
  assert.deepEqual([kept.store[APPS_PAGES_OFF], kept.store[APPS_PAGES], kept.store[PLACES.byHand]], ['["com.example.mail","com.example.chat"]', undefined, 'false']);
  assert.deepEqual((await app.windows.settings.evaluate(SHOWN)).slice(4).map(([, on]) => on), [true, true, false, true, false, false]);
  // Off stays off when the window opens again; on again stays on, by name.
  assert.deepEqual((await open({ ...mac, accessibility: true })).slice(4).map(([, on]) => on), [true, true, false, true, false, false]);
  await click('window:com.example.chat');
  await app.windows.settings.until(`__companions.store.allSent().then(() => !document.querySelector('[data-focus="app:com.example.chat"]'))`);
  assert.equal(kept.store[WINDOWS_OFF], '["com.example.chat"]');
  assert.deepEqual((await open({ ...mac, accessibility: false })).at(-1), ['Chat', false]);
  await click('window:com.example.chat');
  await app.windows.settings.evaluate('__companions.store.allSent()');
  assert.deepEqual((await open({ ...mac, accessibility: true })).slice(-3), [['Chat', true], ['Inside Chat', false], [STRINGS.placeByHand, false]]);
  await click('app:com.example.chat');
  await sleep(300);
  assert.deepEqual([kept.store[APPS_PAGES_OFF], kept.store[APPS_PAGES]], ['["com.example.mail"]', '["com.example.chat"]']);
});
