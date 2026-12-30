// A companion made of an app's icon in the settings window (ui/app-icons.js, maker/app-icon/, app/installed.js): from the list of
// apps to one on the screen, and what becomes of it when the window closes. The page is the real one, in a headless Chrome with a
// disposable profile and under the app's own rules for its pages, against an app that answers as src-tauri does (fake-app.mjs).
// The apps and their icons are made up.   node --test desktop/tests/app-icons.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

// A tile with a sign on it, `size` pixels a side, as the app gives it: four bytes for each.
const icon = (back, isSign) => size => Array.from({ length: size * size }, (_, i) => {
  const x = (i % size + 0.5) / size, y = (Math.floor(i / size) + 0.5) / size;
  return Math.min(x, y) < 0.08 || Math.max(x, y) > 0.92 ? [0, 0, 0, 0] : isSign(x, y) ? [250, 250, 250, 255] : [...back, 255];
}).flat();
const far = (x, y) => Math.hypot(x - 0.5, y - 0.5);
const APPS = [
  { id: 'app-of-barrow', name: 'Barrow', category: null, files: ['Barrow.app'], icon: null },
  { id: 'app-of-lantern', name: 'Lantern', category: 'public.app-category.music', files: ['Lantern.app'], icon: icon([30, 110, 240], (x, y) => far(x, y) < 0.27) },
  { id: 'app-of-pebble', name: 'Pebble', category: null, files: ['Pebble.app', 'Pebble.lnk'], icon: icon([40, 170, 90], (x, y) => Math.abs(x - 0.5) < 0.1 && Math.abs(y - 0.5) < 0.27) },
];
const HANDS = `(() => {
  const all = selector => [...document.querySelectorAll(selector)], on = key => all('[data-focus="' + CSS.escape(key) + '"]').find(node => node.getClientRects().length) ?? null;
  window.hands = { all, on, isReady: key => !!on(key) && !on(key).hasAttribute('aria-disabled'), click(key) { const button = on(key); if (!button) throw new Error('nothing called ' + key); button.focus(); button.click(); },
    words: () => all('.notice p').map(p => p.textContent) };
})()`;

// The app with a settings window and an overlay, and what a person does in the window.
async function start(t, more) {
  const server = await servePages(more), browser = await launchBrowser(), kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'], apps: APPS };
  const app = await startApp({ browser, server, kept });
  t.after(async () => { await app.close(); await browser.close(); server.close(); });
  const m = {
    app, kept,
    async open() { m.settings = app.windows.settings ?? await app.openSettings(); await m.settings.evaluate(HANDS); },
    does: code => m.settings.evaluate(`(() => { ${code} })()`),
    until: (done, what, ms) => m.settings.until(done, what, ms),
    // From the list of companions to the three that come of an app's icon.
    async pick(id) {
      await m.does(`hands.click('makeentry')`);
      await m.until(`hands.on('make:companion')`, 'Make your own');
      await m.does(`hands.click('make:companion')`);
      await m.until(`hands.on('made:app')`, 'the way to the apps');
      await m.does(`hands.click('made:app')`);
      await m.until(`hands.on('apps:app:${id}')`, 'the apps');
      await m.does(`hands.click('apps:app:${id}')`);
      await m.until(`hands.isReady('apps:use')`, 'its characters', 20000);
    },
    names: () => [...kept.files.values()].map(text => JSON.parse(text).design.name),
  };
  await m.open();
  return m;
}
const errorsOf = ({ app, settings }) => [...app.errors, ...settings.page.logs.filter(({ level }) => level === 'error').map(({ text }) => text)];

test('an app of the list becomes a companion on the screen, whichever way the window goes', { timeout: 120000 }, async t => {
  const m = await start(t), { app, kept } = m;
  await app.openOverlay(0);
  await m.pick('app-of-lantern');
  assert.deepEqual(await m.does(`return hands.all('.app-list .tile-name').map(one => one.textContent)`), ['Barrow', 'Lantern', 'Pebble']);
  assert.ok(await m.does(`const own = hands.all('[role="radio"] canvas'); return own.length >= 1 && own.length <= 3`));
  await m.does(`hands.click('apps:use')`);
  await m.until(`document.activeElement.dataset.focus?.startsWith('onscreen:my-') && hands.all('.page h1')[0].textContent === 'Lantern'`, 'its page, with the keyboard on its switch');
  const [[id, text]] = kept.files, { design, source } = JSON.parse(text);
  assert.deepEqual([design.name, source.icon, kept.cast.includes(id)], ['Lantern', true, true]);
  await app.windows['overlay-0'].until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is on the overlay');
  await m.does(`hands.click('kind:made')`);
  await m.until(`!!hands.on('made:delete')`, 'its card');
  assert.deepEqual([await m.does(`return !!hands.on('made:save')`), await m.does(`return document.querySelector('.page').textContent.includes(${JSON.stringify(STRINGS['made.saveIcon'])})`)], [false, false]);   // (nothing is said about a file: the app offers none)

  // Once more, and the window closes while it's on its way: it's made, under a name of its own.
  await m.pick('app-of-lantern');
  app.gates.made_save = sleep(350);
  await m.does(`hands.click('apps:use')`);
  await m.until(`hands.on('apps:use').getAttribute('aria-busy') === 'true'`, 'a busy button');
  assert.equal(await app.closeSettings(), true);
  assert.deepEqual([m.names(), app.timeWasUp], [['Lantern', 'Lantern 2'], undefined]);
  delete app.gates.made_save;

  // One the app refuses keeps the window open, which says why and whose, and the characters are still there for another try.
  await m.open();
  await m.pick('app-of-pebble');
  app.gates.made_save = sleep(200);
  app.fail.made_save = true;
  await m.does(`hands.click('apps:use')`);
  assert.equal(await app.closeSettings(), false);
  await m.until(`hands.words().length`, 'why');
  const words = await m.does(`return hands.words()`);
  assert.deepEqual([words.length, words[0].includes(`Pebble: ${STRINGS['made.no.write-failed']}`)], [1, true], JSON.stringify(words));
  app.fail.made_save = 0;
  await m.until(`hands.isReady('apps:use')`, 'another try');
  await m.does(`hands.click('apps:use')`);
  await m.until(`hands.all('.page h1')[0].textContent === 'Pebble' && !hands.on('apps:use')`, 'its page');
  assert.deepEqual(m.names(), ['Lantern', 'Lantern 2', 'Pebble']);
  // (What the app refuses is logged, as { code, message }: for the page's log an Object.)
  assert.deepEqual(errorsOf(m).filter(line => !line.includes('write-failed') && line !== 'Object'), []);
});

test('a dropped app comes right away; an icon that can not be had is said; and nothing about the apps is kept or written down', { timeout: 120000 }, async t => {
  const m = await start(t), { app, kept } = m;
  await m.does(`__companions.panel.takeFiles([new File([new Uint8Array([76, 0, 0, 0, 1])], 'Pebble.lnk')])`);
  await m.until(`hands.isReady('apps:use')`, 'its characters', 20000);
  assert.equal(await m.does(`return document.querySelector('.app-head h1').textContent`), 'Pebble');
  await m.does(`hands.click('apps:other')`);
  await m.until(`hands.on('apps:app:app-of-pebble') === document.activeElement`, 'the list, with the keyboard on it');
  await m.until(`hands.on('apps:app:app-of-barrow').textContent.includes(${JSON.stringify(STRINGS['apps.noIcon'])})`, '“No icon”');
  assert.ok(await m.does(`return !!hands.on('apps:app:app-of-lantern').querySelector('canvas')`));
  // Every icon was asked for at a size the app has.
  const asked = app.asked.filter(({ command }) => command === 'installed_app_icon').map(({ args }) => args.size);
  assert.ok(asked.includes(256) && asked.includes(36) && asked.every(size => size >= 16 && size <= 256), String(asked));
  assert.equal(await app.closeSettings(), true);
  const { 'panel.known': everyone, ...store } = kept.store;      // (all companions there are by their ids, a jack-o’-lantern among them)
  assert.ok(![store, app.logged, app.errors].some(what => /barrow|lantern|pebble/i.test(JSON.stringify(what))));
  assert.deepEqual([kept.files.size, kept.drafts.size], [0, 0], 'looked at is not made');
});

test('where the page can have no worker it makes them itself', { timeout: 120000 }, async t => {
  const m = await start(t, { instead: { 'maker/app-icon/worker.js': 'throw new Error("no worker today");' } });
  await m.pick('app-of-lantern');
  await m.does(`hands.click('apps:use')`);
  await m.until(`hands.all('.page h1')[0].textContent === 'Lantern' && !hands.on('apps:use')`, 'its page');
  assert.deepEqual(m.names(), ['Lantern']);
});
