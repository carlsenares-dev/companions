// The settings window's row for the pictures on a Mac's desktop (app/pictures.js): what it says and what its button does
// before macOS was asked, while it asks, allowed, refused, and when that changes in System Settings; and in the real page
// (fake-app.mjs) when it shows at all.   node --test desktop/tests/pictures.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { LANGUAGES } from '../../engine/i18n.js';
import { STRINGS } from '../../ui/strings.js';
import { mountPictures, view } from '../app/pictures.js';
import { PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

test('what the row says for what the app knows', () => {
  assert.deepEqual(view('unasked'), { on: false, text: 'ask', button: 'allow', quiet: false, open: false });
  assert.deepEqual(view('asking'), { on: false, text: 'asking', button: null, quiet: false, open: false });
  assert.deepEqual(view('allowed'), { on: true, text: null, button: 'change', quiet: true, open: true });
  assert.deepEqual(view('refused'), { on: false, text: 'refused', button: 'open', quiet: false, open: true });
  for (const key of ['title', 'ask', 'asking', 'refused']) assert.ok(STRINGS['pictures.' + key], `the menu's strings have its ${key} text`);
});

test('before the button, the text says what macOS will ask to allow whom, and that nothing leaves the Mac; macOS says what is read', async () => {
  assert.match(STRINGS['pictures.ask'], /macOS asks if Companions may see all files on your desktop\. Nothing leaves your Mac\.$/);
  for (const code of Object.keys(LANGUAGES).filter(code => code !== 'en')) {
    const ask = JSON.parse(await readFile(new URL(`../../i18n/${code}.json`, import.meta.url), 'utf8'))['menu.pictures.ask'];
    assert.match(ask, /macOS.*Companions|Companions.*macOS/, `${code}: who asks, and for whom`);
  }
  const plist = await readFile(new URL('../src-tauri/Info.plist', import.meta.url), 'utf8');
  assert.match(plist, /<key>NSDesktopFolderUsageDescription<\/key>\s*<string>[^<]*how wide and high[^<]*<\/string>/, "the reason in macOS's own question");
});

// The row in a page with only what it uses. `macos`: what the app answers, or a promise of it.
function open(t, access, { showing = () => true } = {}) {
  const parts = new Map(), asks = [];
  const part = name => parts.get(name) ?? parts.set(name, { classList: { toggle() {} }, addEventListener(type, f) { this[type] = f; } }).get(name);
  const root = { querySelector: selector => part(selector.match(/data-ui="(\w+)"/)?.[1] ?? 'row') };
  const kept = { setInterval: globalThis.setInterval, addEventListener: globalThis.addEventListener };
  const app = { access, answer: null, looks: 0 }; let check;
  Object.assign(globalThis, { setInterval: f => { check = f; }, addEventListener() {} });
  t.after(() => Object.assign(globalThis, kept));
  mountPictures(root, { access, state: async () => { app.looks++; return app.access; }, ask: open => { asks.push(open); return Promise.resolve(app.answer ?? app.access); },
    text: key => key, sign: '', showing, report: e => { throw e; } });
  const settle = () => new Promise(done => setImmediate(done));
  return { app, asks, says: () => [part('text').hidden ? null : part('text').textContent, part('button').hidden ? null : part('button').textContent],
    press: async () => { part('button').click(); await settle(); }, tick: async () => { check(); await settle(); },
    turns: async now => { app.access = now; check(); await settle(); } };
}

test('allowed: macOS is asked once, and the row says so for as long as it asks', async t => {
  const row = open(t, 'unasked');
  assert.deepEqual([row.says(), row.asks], [['ask', 'allow'], []], 'nobody is asked before the button is pressed');
  await row.tick();
  assert.deepEqual([row.says(), row.asks], [['ask', 'allow'], []]);
  let answers;
  row.app.answer = new Promise(resolve => { answers = resolve; });
  await row.press();
  assert.deepEqual([row.says(), row.asks], [['asking', null], [false]]);
  await row.turns('asking');
  assert.deepEqual(row.says(), ['asking', null]);
  row.app.access = 'allowed';
  answers('allowed');
  await row.tick();
  assert.deepEqual(row.says(), [null, 'change']);
  await row.press();
  assert.deepEqual(row.asks, [false, true], 'from then on its button opens System Settings');
});

test('refused, allowed in System Settings later, and taken back', async t => {
  const row = open(t, 'unasked');
  row.app.answer = 'refused';
  await row.press();
  assert.deepEqual(row.says(), ['refused', 'open']);
  await row.press();
  assert.deepEqual(row.asks, [false, true]);
  await row.turns('allowed');
  assert.deepEqual(row.says(), [null, 'change']);
  await row.turns('refused');
  assert.deepEqual(row.says(), ['refused', 'open']);
  // Another copy of the app, signed otherwise: nobody asked that one.
  await row.turns('unasked');
  assert.deepEqual(row.says(), ['ask', 'allow']);
});

test('an answer from before the press does not take back what the row says', async t => {
  const row = open(t, 'unasked');
  let old;
  const state = new Promise(resolve => { old = resolve; });
  row.app.access = state;
  await row.tick();
  row.app.answer = new Promise(() => {});
  await row.press();
  old('unasked');
  await new Promise(done => setImmediate(done));
  assert.deepEqual(row.says(), ['asking', null]);
});

test('nobody is asked about it while the row is not in the window', async t => {
  let there = false;
  const row = open(t, 'allowed', { showing: () => there });
  await row.tick();
  assert.equal(row.app.looks, 0);
  there = true;
  await row.tick();
  assert.equal(row.app.looks, 1);
});

test('the row shows only on a Mac, with the permission above it and the switch for icons', { timeout: 120000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] }, app = await startApp({ browser, server, kept });
  const rows = () => app.windows.settings.evaluate(`[...document.querySelectorAll('.access [data-ui="title"]')].map(e => e.textContent)`);
  const says = () => app.windows.settings.evaluate(`(e => [e.querySelector('[data-ui="text"]').textContent, e.querySelector('button').checkVisibility() && e.querySelector('button').textContent])([...document.querySelectorAll('.access')].at(-1))`);
  const openWith = async config => {
    if (app.windows.settings) await app.closeSettings();
    app.config = { places: true, dock: true, pagesOn: ['chromium', 'webkit'], ...config };
    await (await app.openSettings()).evaluate(`__companions.panel.openApp('places') && 0`);
    return rows();
  };
  const both = [STRINGS['access.title'], STRINGS['pictures.title']], first = both.slice(0, 1);
  assert.deepEqual(await openWith({ dock: false, accessibility: null, desktopPictures: null }), []);
  assert.deepEqual(await openWith({ accessibility: false, desktopPictures: 'unasked' }), first);
  assert.deepEqual(await openWith({ accessibility: true, desktopPictures: 'unasked' }), both);
  assert.deepEqual(await says(), [STRINGS['pictures.ask'], STRINGS['access.allow']]);
  assert.deepEqual(await app.windows.settings.evaluate(`[...document.querySelectorAll('.access-state')].map(one => [one.textContent.trim(), one.querySelector('svg').checkVisibility()])`), [[STRINGS['access.on'], true], [STRINGS['access.off'], false]]);
  const click = selector => app.windows.settings.evaluate(`document.querySelector('${selector}').click()`);
  await click('[data-focus="place:icons"]');
  assert.deepEqual([await rows(), kept.store[PLACES.icons]], [first, 'false'], 'of no use without the icons');
  await click('[data-focus="place:icons"]');
  assert.deepEqual(await rows(), both);
  // Pressed: macOS asks. The answer comes through the state the page asks for.
  app.config.desktopPictures = 'asking';
  await app.windows.settings.evaluate(`[...document.querySelectorAll('.access button')].at(-1).click()`);
  await sleep(100);
  assert.deepEqual([await says(), app.picturesAsked], [[STRINGS['pictures.asking'], false], [false]]);
  app.config.desktopPictures = 'allowed';
  await app.windows.settings.until(`[...document.querySelectorAll('.access [data-ui="is"]')].at(-1).textContent === ${JSON.stringify(STRINGS['access.on'])}`, 'the row says that it is allowed');
  const seen = part => app.windows.settings.evaluate(`[...document.querySelectorAll('.access ${part}')].map(one => one.checkVisibility())`);
  assert.deepEqual([await seen('.access-state svg'), await seen('.hint')], [[true, true], [false, false]], 'with the check mark, and without a sentence');
  // Without the permission above it is of no use any more, whatever macOS says of the files.
  app.config.accessibility = false;
  await app.windows.settings.until(`document.querySelectorAll('.access').length === 1`, 'the row goes with the permission');
});
