// The settings window's section for where companions go: which switches show with and without the
// Accessibility permission on a Mac, their names there, and an app's web pages by what draws them. The page is the
// real one, in a headless Chrome (fake-app.mjs).   node --test desktop/tests/places.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

const SHOWN = `[...document.querySelectorAll('.place .sw, .app .sw')].filter(sw => /^(place|app|pages):/.test(sw.dataset.focus))
  .map(sw => [sw.closest('label').querySelector('.labeled-text').lastChild.textContent, sw.getAttribute('aria-checked') === 'true'])`;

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
    return window.evaluate(SHOWN);
  };
  const mac = { dock: true, pagesOn: ['webkit'] };
  assert.deepEqual(await open({ ...mac, accessibility: false }), [[STRINGS.placeIconsMac, true]], 'the widgets need no permission');
  assert.deepEqual(await open({ dock: false, accessibility: null, pagesOn: [] }), [
    [STRINGS.placeIcons, true], [STRINGS.placeTaskbar, true], [STRINGS.placeApps, true], [STRINGS.placeByHand, true],
    ['Mail', true], [STRINGS.itsPages, false], ['Chat', false],
  ]);
  assert.deepEqual(await open({ ...mac, accessibility: true }), [
    [STRINGS.placeIconsMac, true], [STRINGS.placeDock, true], [STRINGS.placeApps, true], [STRINGS.placeByHand, true],
    ['Mail', true], [STRINGS.itsPages, true], ['Chat', false],
  ]);
  await sleep(1300);                                           // (it has asked for the permission once more)
  for (const key of ['pages:com.example.mail', 'app:com.example.chat', 'place:byHand']) await click(key);
  await sleep(300);
  assert.deepEqual([kept.store[APPS_PAGES_OFF], kept.store[APPS_PAGES], kept.store[PLACES.byHand]], ['["com.example.mail"]', '["com.example.chat"]', 'false']);
  assert.deepEqual((await app.windows.settings.evaluate(SHOWN)).slice(3).map(([, on]) => on), [false, true, false, true]);
});
