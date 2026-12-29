// The settings window as somebody uses it: every one of the app's own parts in the menu is clicked where it's drawn, and what counts is
// what the companions on the overlays and the app do then. Hide everyone, Check for updates, whose click opens the window, the rows of
// This computer and Where companions go, and Extra sharp. And what the system asks for: less motion, a small screen, a few colors. The real pages against an app that answers as src-tauri does (fake-app.mjs), in a
// headless Chrome. (What the page hands the menu, row by row, is settings-rows.test.mjs.)   node --test desktop/tests/menu-host.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { decodePng } from '../../web/test/png.mjs';
import { writeMade } from '../../engine/made-file.js';
import { designOf, small } from '../../tools/lib/drawn-skins.mjs';
import { COLORS } from '../../ui/menu/css/look.js';
import { STRINGS } from '../../ui/strings.js';
import { WINDOWS_OFF, APPS_OFF, APPS_PAGES_OFF, APPS_SEEN, CLICK_OPENS, CLICK_RULE, KEYS, PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';
import { clickOn, handsOn } from './window-hands.mjs';

const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

// The window, with a hand at it, and an overlay with two companions that stay where they are.
async function start(t, { store = {}, config = {}, cast = ['bit', 'clippy'], files = new Map(), ...how } = {}) {
  const kept = { files, store: { language: 'en', ...store }, cast }, app = await startApp({ browser, server, kept, frozen: true, ...how });
  t.after(() => app.close());
  app.config = config;
  const overlay = await app.openOverlay(0), settings = await app.openSettings();
  return { app, kept, overlay, settings, hand: await handsOn(settings), asked: command => app.asked.filter(one => one.command === command).map(one => one.args) };
}
const isAway = `getComputedStyle(document.getElementById('stage')).visibility === 'hidden'`;
const gone = overlay => overlay.until(isAway, 'nobody is to be seen'), back = overlay => overlay.until(`!(${isAway})`, 'they are to be seen');
const drawn = overlay => overlay.evaluate(`new Promise(done => { let n = 0; const off = __companions.runtime.on('drawn', () => { n++; }); setTimeout(() => { off(); done(n); }, 1500); })`);
const FAILED = STRINGS['made.no.failed'];
// What the app has saved about whose click it is.
const aboutClicks = ({ store }) => Object.fromEntries(Object.entries(store).filter(([key, value]) => (key === CLICK_RULE || key.startsWith(CLICK_OPENS)) && value !== ''));
async function soon(fits, what) {
  for (const end = Date.now() + 8000; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}

// ---------- the first start ----------
test('a replacement overlay displays both first-start messages if the old page never drew them', { timeout: 120000 }, async t => {
  const kept = { files: new Map(), store: { language: 'en' }, cast: ['bit'] };
  const app = await startApp({ browser, server, kept, frozen: true, hint: { click: 'Click me', tray: 'Look there' } });
  t.after(() => app.close());
  app.offer = { text: 'Click for icons', afterMs: 1000, part: 'accessibility' };
  const first = await app.openOverlay(0);
  await first.evaluate(`(() => {
    const commands = __companions.runtime.commands, { run } = commands;
    commands.run = me => run(me, async () => {});
  })()`);
  const messages = shown => app.asked.filter(({ command, args }) => command === 'first_start' && args.shown === shown).map(({ args }) => args.kind);
  await soon(() => app.logged.some(e => e.kind === 'offer'), 'the offer');
  assert.equal(kept.store['desktop.hinted'], undefined);
  assert.equal(app.offerShown, undefined);
  assert.deepEqual(messages(false), ['hint', 'accessibility']);
  assert.deepEqual(messages(true), []);
  await first.close();
  const replacement = await app.openOverlay(0);
  await replacement.evaluate(`window.stageCanvas = document.getElementById('stage'); stageCanvas.dispatchEvent(new Event('contextlost'))`);
  await replacement.until(`[...__companions.runtime.inspect.props].some(p => p.kind === 'speech')`, 'the replacement starts its first bubble');
  await replacement.evaluate(`new Promise(resolve => { const off = __companions.runtime.on('frame', () => { off(); resolve(true); }); })`);
  assert.deepEqual(messages(true), [], 'a bubble on a lost stage has not been shown');
  await replacement.evaluate(`stageCanvas.dispatchEvent(new Event('contextrestored'))`);
  for (const end = Date.now() + 20000; !app.offerShown && Date.now() < end;) await sleep(100);
  assert.equal(kept.store['desktop.hinted'], '1');
  assert.equal(app.offerShown, true);
  assert.deepEqual(messages(true), ['hint', 'accessibility']);
});

// ---------- hide everyone ----------
test('Hide everyone takes all of them off the screen, and Show everyone brings them back', { timeout: 120000 }, async t => {
  const { app, overlay, hand } = await start(t, { frozen: false });
  assert.ok(await drawn(overlay) > 0, 'they are there, and drawn');
  await hand.press('hide');
  await gone(overlay);
  assert.deepEqual([app.hidden, await drawn(overlay)], [true, 0], 'nothing is drawn either');
  assert.equal(await hand.text('hide'), STRINGS['frame.show']);
  assert.equal(await hand.text('.list h2'), STRINGS.motionHidden, 'where their names stand it says so');
  await hand.press('hide');
  await back(overlay);
  assert.equal(await hand.text('hide'), STRINGS['frame.hide']);
  // There's a second button over the big picture, where somebody looks for them.
  await hand.press('hide');
  await gone(overlay);
  await hand.press('show');
  await back(overlay);
  assert.ok(await drawn(overlay) > 0);
  assert.deepEqual([app.hidden, app.errors], [false, []]);
});

test('Undo and Redo hide and show everyone, too', { timeout: 120000 }, async t => {
  const { overlay, hand } = await start(t);
  await hand.press('hide');
  await gone(overlay);
  await hand.reads('hide', STRINGS['frame.show']);
  await hand.undo();
  await back(overlay);
  await hand.redo();
  await gone(overlay);
});

test('hidden or shown from the tray, the menu says so, and one that opens then knows it', { timeout: 120000 }, async t => {
  const { app, overlay, hand } = await start(t);
  app.hide(true);
  await hand.reads('hide', STRINGS['frame.show']);
  await gone(overlay);
  app.hide(false);
  await hand.reads('hide', STRINGS['frame.hide']);
  app.hide(true);
  await app.closeSettings();
  const later = await handsOn(await app.openSettings());
  assert.equal(await later.text('hide'), STRINGS['frame.show']);
  await later.press('hide');
  await back(overlay);
});

test('an app that can’t hide them: they stay, and the menu says that it didn’t work', { timeout: 120000 }, async t => {
  const { app, overlay, hand } = await start(t);
  app.fail.set_hidden = 1;
  await hand.press('hide');
  await hand.hears(FAILED);
  assert.deepEqual([await hand.text('hide'), app.hidden, await overlay.evaluate(isAway)], [STRINGS['frame.hide'], false, false]);
});

test('somebody who had them paused in an older version gets companions that move, and what was saved stays', { timeout: 120000 }, async t => {
  const { app, kept, overlay, settings, hand } = await start(t, { store: { 'desktop.alive': 'false' }, frozen: false });
  for (const page of [overlay, settings]) assert.equal(await page.evaluate('__companions.runtime.getOptions().alive'), true, page.label);
  assert.ok(await drawn(overlay) > 0);
  await hand.press('hide');
  await gone(overlay);
  await hand.press('hide');
  await back(overlay);
  assert.equal(await overlay.evaluate('__companions.runtime.getOptions().alive'), true);
  assert.deepEqual([kept.store['desktop.alive'], app.asked.filter(({ args }) => args.key === 'desktop.alive')], ['false', []], 'nobody writes it');
});

// ---------- who opens the window ----------
// Whom somebody clicks on the overlay, once that has heard of it.
async function opens(app, overlay, want) {
  for (const [id, is] of Object.entries(want)) {
    await overlay.until(`__companions.store.opensSettings('${id}') === ${is}`, `${id}: ${is ? 'opens' : 'leaves'} the menu`);
    assert.equal(await clickOn(app, 0, id), is, `${id}, clicked`);
  }
}

test('who opens the menu when clicked: one by one, all of them, none, and each taken back', { timeout: 180000 }, async t => {
  const { app, kept, overlay, hand } = await start(t), nobody = STRINGS['editor.noneOf'];
  await opens(app, overlay, { bit: true, clippy: false });     // (as the app has it by itself)
  await hand.press('appentry');
  assert.match(await hand.text('clicks'), /Bit$/, 'Settings says who');
  await hand.press('clicks');
  assert.equal(await hand.title(), STRINGS['clicks.title']);
  await hand.press('clicks:clippy');
  await hand.turned('clicks:clippy', true);
  await opens(app, overlay, { clippy: true, bit: true });
  await hand.press('clicks:bit');
  await opens(app, overlay, { bit: false, clippy: true });
  await hand.press('allOff');
  await hand.turned('clicks:clippy', false);
  await opens(app, overlay, { bit: false, clippy: false });
  await hand.press('back');
  assert.ok((await hand.text('clicks')).endsWith(nobody));
  await hand.press('clicks', 'allOn');
  await hand.turned('clicks:bit', true);
  await opens(app, overlay, { bit: true, clippy: true });
  // Also for somebody who comes later.
  await hand.press('add', 'put:zeus');
  await overlay.until(`__companions.runtime.inspect.cast.some(me => me.design.id === 'zeus' && !me.moving && me.anchor)`, 'one more');
  assert.equal(await overlay.evaluate(`__companions.store.opensSettings('zeus')`), true);
  // Back, one after the other: that one, All on, All off, Bit's switch and Clippy's.
  const heard = async (want, what) => { await hand.undo(); await hand.hears(STRINGS['frame.undone'].replace('{what}', what)); await opens(app, overlay, want); };
  await hand.rests();
  await hand.undo();
  await overlay.until(`!__companions.runtime.inspect.cast.some(me => me.design.id === 'zeus')`, 'the last one goes');
  await heard({ bit: false, clippy: false }, STRINGS.allOn);
  await heard({ bit: false, clippy: true }, STRINGS.allOff);
  await heard({ bit: true, clippy: true }, 'Bit');
  await heard({ bit: true, clippy: false }, 'Clippy');
  assert.deepEqual([kept.store[CLICK_RULE], app.errors], ['', []]);
});

test('an app that doesn’t take All off: a click does what it did, the menu says it, and every switch stands as before', { timeout: 120000 }, async t => {
  const { app, kept, overlay, hand } = await start(t, { store: { [CLICK_OPENS + 'clippy']: 'true' } }), was = aboutClicks(kept);
  await hand.press('appentry', 'clicks');
  app.fail.store_set = 1;
  await hand.press('allOff');
  await hand.hears(FAILED);
  for (const id of ['bit', 'clippy']) assert.equal(await hand.isOn(`clicks:${id}`), true, id);
  await opens(app, overlay, { bit: true, clippy: true });
  assert.deepEqual(aboutClicks(kept), was, 'the app has what it had');
  await hand.undo();
  await hand.hears(STRINGS['frame.nothingToUndo']);
});

test('all of them switched while one is deleted: that taken back and the companion brought back, its click does what it did', { timeout: 120000 }, async t => {
  const mine = 'my-000000000001', source = small(), files = new Map([[mine, writeMade({ design: { ...designOf(source, 'Pebble'), id: mine }, source })]]);
  const { app, kept, overlay, hand } = await start(t, { files, cast: ['bit', mine], store: { [CLICK_OPENS + mine]: 'true' } }), was = aboutClicks(kept);
  await opens(app, overlay, { [mine]: true });
  await hand.press(`roster:${mine}`, 'kind:made', 'made:delete');
  await overlay.until(`!__companions.runtime.inspect.cast.some(me => me.design.id === '${mine}')`, 'it goes');
  await hand.press('appentry', 'clicks', 'allOff');
  await hand.turned('clicks:bit', false);
  await opens(app, overlay, { bit: false });
  await hand.undo();
  await hand.hears(STRINGS['frame.undone'].replace('{what}', STRINGS.allOff));
  await opens(app, overlay, { bit: true });
  await hand.press('makeentry', 'made:bin');
  await hand.sees(`back:${mine}`);
  await hand.press(`back:${mine}`);
  await overlay.until(`__companions.runtime.inspect.cast.some(me => me.design.id === '${mine}' && !me.moving && me.anchor)`, 'it is back');
  await opens(app, overlay, { [mine]: true });
  await hand.press('appentry', 'clicks');
  assert.equal(await hand.isOn(`clicks:${mine}`), true);
  assert.deepEqual([aboutClicks(kept), app.errors], [was, []]);
});

// ---------- a newer version ----------
test('Check for updates asks the app, one question at a time, and says each of its answers', { timeout: 120000 }, async t => {
  const { app, asked, hand } = await start(t), status = '[data-section="version"] [role="status"]', questions = () => asked('check_for_updates').length;
  await hand.press('appentry');
  assert.match(await hand.text('[data-section="version"]'), /0\.9\.0/, 'the version the app has');
  assert.deepEqual([questions(), await hand.text(status)], [0, ''], 'nobody asks by themselves');
  const answers = { newest: 'settings.newest', newer: 'settings.newer', system: 'settings.newerSystem', computer: 'settings.newerComputer', unknown: 'settings.unknown' };
  for (const [i, [answer, text]] of Object.entries(answers).entries()) {
    let release;
    app.newer = answer;
    app.gates.check_for_updates = new Promise(resolve => { release = resolve; });
    await hand.press('version');
    await hand.reads(status, STRINGS['settings.looking']);
    await hand.press('version', 'version');
    await sleep(150);
    assert.equal(questions(), i + 1, 'while it looks a click asks nothing more');
    release();
    await hand.reads(status, STRINGS[text]);
    assert.equal(questions(), i + 1);
  }
  // No answer at all: it couldn't look. The next one counts again.
  delete app.gates.check_for_updates;
  app.newer = 'newest';
  await hand.press('version');
  await hand.reads(status, STRINGS['settings.newest']);
  app.fail.check_for_updates = 1;
  await hand.press('version');
  await hand.reads(status, STRINGS['settings.unknown']);
  await hand.press('version');
  await hand.reads(status, STRINGS['settings.newest']);
  assert.equal(await hand.isOn('start'), false, 'and nothing else was touched');
});

// ---------- this computer ----------
const MAC = { dock: true, places: true, accessibility: true, desktopPictures: 'unasked', overFullScreenDefault: true, pagesOn: ['chromium', 'webkit'] };

test('This computer: starting with it, and the big attacks over windows', { timeout: 120000 }, async t => {
  const { app, kept, hand } = await start(t, { config: MAC });
  await hand.press('appentry');
  const rows = await app.windows.settings.evaluate(`[...document.querySelectorAll('[data-section="system"] [data-section]')].map(one => one.dataset.section)`);
  assert.deepEqual(rows, ['start', 'bigAttacks'], 'these two, and each is clicked here');
  assert.deepEqual([await hand.isOn('start'), app.starts], [false, false]);
  await hand.press('start');
  await hand.turned('start', true);
  assert.equal(app.starts, true);
  // The computer doesn't let it: the switch says what is so.
  app.fail.set_start_with_windows = 1;
  await hand.press('start');
  await hand.hears(FAILED);
  assert.deepEqual([await hand.isOn('start'), app.starts, app.errors], [true, true, ['settings: write-failed']]);
  await hand.undo();
  await hand.turned('start', false);
  assert.equal(app.starts, false);
  assert.equal(await hand.isOn('bigAttacks'), true, 'on until somebody switches it off');
  await hand.press('bigAttacks');
  await hand.turned('bigAttacks', false);
  await soon(() => kept.store[KEYS.bigAttacksOver] === 'false', 'the app has it');
  await hand.undo();
  await hand.turned('bigAttacks', true);
  await soon(() => kept.store[KEYS.bigAttacksOver] !== 'false', 'and back');
});

// ---------- where companions go ----------
const NOTES = 'com.example.notes', FOX = 'com.example.fox', CHAT = 'com.example.chat';
const SEEN = JSON.stringify([{ app: NOTES, name: 'Notes' }, { app: FOX, name: 'Fox', web: 'browser', engine: 'webkit' }, { app: CHAT, name: 'Chat', web: 'page', engine: 'webkit' }]);
const listed = (kept, key) => JSON.parse(kept.store[key] || '[]');
// An app's row and its choice, by the order they are offered in.
const EVERYWHERE = 1, ONLY_WINDOWS = 2, NEVER = 3, NAMES = [null, STRINGS.appEverywhere, STRINGS.appWindows, STRINGS.appNever];
const pick = async (hand, app, which) => { await hand.press(`window:${app}`, `.pop button:nth-of-type(${which})`); await hand.reads(`window:${app}`, NAMES[which]); };

test('Where companions go: full screen, each place, Choose apps, an app and its pages go to the app as they are chosen', { timeout: 120000 }, async t => {
  const { app, kept, hand, settings } = await start(t, { store: { [APPS_SEEN]: SEEN }, config: MAC });
  await hand.press('appentry');
  assert.equal(await hand.isOn('fullscreen'), true, 'as the app has it by itself');
  await hand.press('fullscreen');
  await hand.turned('fullscreen', false);
  await soon(() => kept.store[KEYS.overFullScreen] === 'false', 'the app has it');
  await hand.undo();
  await hand.turned('fullscreen', true);
  await soon(() => kept.store[KEYS.overFullScreen] !== 'false', 'and back');
  for (const which of ['icons', 'taskbar', 'windows', 'apps']) {
    const key = `place:${which}`;
    assert.equal(await hand.isOn(key), true, which);
    await hand.press(key);
    await hand.turned(key, false);
    await soon(() => kept.store[PLACES[which]] === 'false', `${which}: off in the app`);
    if (which === 'apps') assert.equal(await hand.has('apps'), true, 'windows still have their choices');
    if (which === 'windows') assert.deepEqual([await hand.has('apps'), await hand.has('place:apps')], [true, false], 'never counts in full screen without windows, too');
    await hand.press(key);
    await hand.turned(key, true);
    await soon(() => kept.store[PLACES[which]] !== 'false', `${which}: on again`);
  }
  assert.equal(await hand.isOn('keepFree'), false, 'off until somebody switches it on');
  await hand.press('keepFree');
  await hand.turned('keepFree', true);
  await soon(() => kept.store[KEYS.keepFree] === 'true', 'on in the app');
  await hand.undo();
  await hand.turned('keepFree', false);
  await soon(() => kept.store[KEYS.keepFree] !== 'true', 'and off again');
  assert.ok((await hand.text('apps')).endsWith(STRINGS.all), 'all of them, it says');
  await hand.press('apps');
  await pick(hand, NOTES, ONLY_WINDOWS);
  await soon(() => listed(kept, APPS_OFF).join() === NOTES, 'not inside that one');
  await hand.press(`pages:${FOX}`);
  await hand.turned(`pages:${FOX}`, false);
  await soon(() => listed(kept, APPS_PAGES_OFF).join() === FOX, 'not on the pages of that one');
  assert.equal(await hand.text(`window:${FOX}`), STRINGS.appEverywhere, 'but in it');
  // What reading the page of an app that is only one costs stands beside that choice and nowhere else.
  await hand.press(`window:${CHAT}`);
  assert.deepEqual(await app.windows.settings.evaluate(`[...document.querySelectorAll('.pop button')].map(one => [...one.children].slice(1).map(part => part.textContent))`), [[STRINGS.appEverywhere, STRINGS.costPage], [STRINGS.appWindows], [STRINGS.appNever]]);
  await hand.press('.pop button:nth-of-type(3)');
  await soon(() => listed(kept, WINDOWS_OFF).join() === CHAT, 'never there');
  assert.equal(await hand.has(`pages:${FOX}`), true);
  await hand.press('apps');
  assert.ok((await hand.text('apps')).endsWith('3 changed'), 'closed it says for how many something else is chosen: one of them for its pages');
  await hand.undo();
  await soon(() => listed(kept, WINDOWS_OFF).join() === '', 'the last one back');
  // By the keyboard: the menu opens at what is chosen, and Enter takes the one below.
  await hand.press('apps');
  await settings.evaluate(`document.querySelector('[data-focus="window:${FOX}"]').focus()`);
  await hand.key('ArrowDown');
  await settings.until(`document.activeElement?.getAttribute('role') === 'menuitemradio' && document.activeElement.getAttribute('aria-checked') === 'true'`, 'at Everywhere');
  await hand.key('ArrowDown');
  await settings.until(`document.activeElement?.textContent === ${JSON.stringify(STRINGS.appWindows)}`, 'at the next one');
  await hand.key('Enter');
  await soon(() => listed(kept, APPS_OFF).includes(FOX), 'only its windows');
  await settings.until(`!document.querySelector('[data-focus="pages:${FOX}"]')`, 'without the switch for its pages');
  assert.deepEqual([await settings.evaluate(`document.activeElement?.dataset.focus`), app.errors], [`window:${FOX}`, []], 'and the row has the focus again');
});

test('Windows, Inside apps, an app and its pages have separate Undo steps, and a refused change goes back whole', { timeout: 120000 }, async t => {
  const { app, kept, hand, settings } = await start(t, { store: { [APPS_SEEN]: SEEN, [WINDOWS_OFF]: '["gone"]' }, config: { places: true, pagesOn: ['webkit'] } });
  await hand.press('appentry', 'apps');
  const appRow = `window:${FOX}`, pages = `pages:${FOX}`;
  for (const name of ['place:windows', 'place:apps', pages]) {
    app.fail.store_set = 1;
    await hand.press(name);
    await hand.hears(FAILED);
    await hand.turned(name, true);
    await hand.undo();
    await hand.hears(STRINGS['frame.nothingToUndo']);
  }
  for (const which of [2, 3]) {
    app.fail.store_set = 1;
    await hand.press(appRow, `.pop button:nth-of-type(${which})`);
    await hand.hears(FAILED);
    await hand.reads(appRow, STRINGS.appEverywhere);
    await hand.undo();
    await hand.hears(STRINGS['frame.nothingToUndo']);
  }
  assert.deepEqual(app.errors, Array(5).fill('settings: write-failed'));
  // One that is in no list of those seen keeps its row, whatever is chosen for it.
  await hand.reads('window:gone', STRINGS.appNever);
  await pick(hand, 'gone', EVERYWHERE);
  await hand.undo();
  await hand.reads('window:gone', STRINGS.appNever);
  await hand.press(pages);
  await hand.turned(pages, false);
  await pick(hand, FOX, ONLY_WINDOWS);
  await pick(hand, FOX, NEVER);
  assert.equal(await hand.has(pages), false);
  await hand.press('apps');
  assert.match(await hand.text('apps'), /2 changed$/);
  await hand.press('place:apps', 'place:windows');
  await hand.turned('place:windows', false);
  await hand.undo();
  await hand.turned('place:windows', true);
  assert.equal(await hand.isOn('place:apps'), false);
  await hand.undo();
  await hand.turned('place:apps', true);
  await hand.press('apps');
  for (const was of [STRINGS.appWindows, STRINGS.appEverywhere]) {
    await hand.undo();
    await hand.reads(appRow, was);
  }
  await hand.turned(pages, false);
  await hand.undo();
  await hand.turned(pages, true);
  assert.deepEqual([listed(kept, WINDOWS_OFF), listed(kept, APPS_OFF)], [['gone'], []]);
  settings.send({ type: 'stored', key: WINDOWS_OFF, value: JSON.stringify([FOX]) });
  await hand.reads(appRow, STRINGS.appNever);
  assert.equal(await hand.has(pages), false);
});

test('the Accessibility row asks the Mac, and the places are there as soon as it lets them', { timeout: 120000 }, async t => {
  const { app, asked, hand, settings } = await start(t, { store: { [APPS_SEEN]: SEEN }, config: { ...MAC, accessibility: false, dialog: true } });
  const button = '[data-section="accessibility"] button', rows = () => settings.evaluate(`[...document.querySelectorAll('[data-section="places"] [data-section]')].map(one => one.dataset.section)`);
  await hand.press('appentry');
  assert.deepEqual(await rows(), ['fullscreen', 'place:icons', 'place:windows', 'apps', 'keepFree', 'accessibility'], 'windows and widgets without permission');
  assert.equal(await hand.text(button), STRINGS['access.allow']);
  await hand.press(button);
  await hand.reads('[data-section="accessibility"]', STRINGS['access.asked']);
  assert.deepEqual(asked('ask_accessibility'), [{ open: false }], 'the Mac asks');
  await hand.press(button);
  await soon(() => asked('ask_accessibility').length === 2, 'the second time System Settings opens');
  assert.deepEqual(asked('ask_accessibility')[1], { open: true });
  app.config.accessibility = true;
  await hand.sees('place:taskbar');
  assert.deepEqual(await rows(), ['fullscreen', 'place:icons', 'place:taskbar', 'place:windows', 'place:apps', 'apps', 'keepFree', 'accessibility', 'pictures']);
  assert.ok((await hand.text('[data-section="accessibility"]')).includes(STRINGS['access.on']));
  // The pictures on the desktop have a row like it, for as long as companions go there.
  await hand.press('[data-section="pictures"] button');
  await soon(() => app.picturesAsked?.join() === 'false', 'the Mac asks about those');
  await hand.press('place:icons');
  await settings.until(`!document.querySelector('[data-section="pictures"]')`, 'its row is of no use now');
  // Taken away again in System Settings.
  app.config.accessibility = false;
  await settings.until(`!document.querySelector('[data-focus="place:taskbar"]')`, 'the places go');
  assert.deepEqual([await rows(), app.errors], [['fullscreen', 'place:icons', 'place:windows', 'apps', 'keepFree', 'accessibility'], []]);
});

// ---------- the window around it ----------
test('the window around the menu has the look somebody chose before, and takes each one that is chosen, or taken back', { timeout: 120000 }, async t => {
  const { app, hand, asked } = await start(t, { store: { 'panel.theme': 'dark', 'panel.color': 'peach' } }), look = (theme, color) => ({ theme, light: COLORS[color].light.ground, dark: COLORS[color].dark.ground });
  const takes = (n, is, what) => soon(() => asked('settings_look').length === n, what).then(() => assert.deepEqual(asked('settings_look').at(-1), is, what));
  await takes(1, look('dark', 'peach'), 'as it opens');
  await hand.press('appentry', 'look:color', '.pop button:nth-of-type(3)');
  await takes(2, look('dark', 'mint'), 'another color');
  await hand.press('look:theme', '.pop button:nth-of-type(1)');
  await takes(3, look(null, 'mint'), 'light or dark as the computer is');
  await hand.press('look:density');
  await hand.turned('look:density', true);
  await hand.undo();
  await hand.turned('look:density', false);
  await hand.undo();
  await takes(4, look('dark', 'mint'), 'taken back; nothing was asked for the list');
  assert.deepEqual(app.errors, []);
});

// ---------- what the system asks for ----------
test('only activity nobody chose follows reduced motion at startup and when it changes, and the menu lets them move', { timeout: 120000 }, async t => {
  const kept = { files: new Map(), store: { language: 'en', 'companion.clippy': '{"activity":"calm"}' }, cast: ['bit', 'clippy'] };
  const app = await startApp({ browser, server, kept });
  t.after(() => app.close());
  app.reducedMotion = true;
  const overlay = await app.openOverlay(0), levels = `['bit', 'clippy'].map(id => __companions.runtime.inspect.all[id].activity)`;
  const motion = value => overlay.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  assert.deepEqual(await overlay.evaluate(levels), ['still', 'calm']);
  await motion('no-preference');
  await overlay.until(`${levels}[0] === null`, 'Bit follows the new system setting');
  assert.deepEqual(await overlay.evaluate(levels), [null, 'calm']);
  await motion('reduce');
  await overlay.until(`${levels}[0] === 'still'`, 'Bit follows reduced motion again');
  assert.deepEqual(kept.store, { language: 'en', 'companion.clippy': '{"activity":"calm"}' });
  const hand = await handsOn(await app.openSettings());
  await hand.press('everyone');
  assert.equal(await hand.text('level'), 'Still');
  await hand.turned('letMove', false);
  await hand.press('letMove');
  await overlay.until(`${levels}[0] === null`, 'they move, though the system asks for less motion');
  assert.equal(kept.store.activity, 'normal');
  await hand.reads('level', 'Normal');
  await hand.undo();
  await overlay.until(`${levels}[0] === 'still'`, 'taken back, nobody has chosen anything');
  assert.equal(kept.store.activity, '');
  await hand.press('level', '.pop button:nth-of-type(2)');
  await overlay.until(`${levels}[0] === null`, 'Normal can be chosen, too');
  assert.equal(kept.store.activity, 'normal');
  await overlay.close();
  const reopened = await app.openOverlay(0);
  assert.deepEqual(await reopened.evaluate(levels), [null, 'calm']);
});

test('on a very small screen everything in the window is reached, and the side bar by Back', { timeout: 120000 }, async t => {
  const { settings, hand } = await start(t, { config: MAC });
  await hand.press('appentry');
  await settings.page.send('Emulation.setDeviceMetricsOverride', { width: 608, height: 280, deviceScaleFactor: 2, mobile: false });
  await settings.until(`document.querySelector('.companions-menu .back')?.getClientRects().length > 0`, 'the narrow layout, with Back');
  // (Something that is cut off can be scrolled into sight here, but by nobody else: only what has a scroll bar may have moved.)
  const pushed = () => settings.evaluate(`[...document.querySelectorAll('*')].filter(node => node.scrollTop > 0 && !['auto', 'scroll'].includes(getComputedStyle(node).overflowY)).map(node => node.className || node.localName)`);
  for (const row of ['start', 'place:icons', 'keepFree']) await hand.middleOf(row);
  await hand.press('keepFree');
  await hand.turned('keepFree', true);
  await hand.press('back');
  await settings.until(`document.querySelector('.companions-menu').dataset.pane === 'list'`, 'the side bar');
  for (const one of ['everyone', 'add', 'roster:bit', 'roster:clippy', 'makeentry', 'appentry', 'hide']) await hand.middleOf(one);
  assert.deepEqual(await pushed(), []);
  await hand.press('roster:clippy');
  assert.match(await hand.title(), /Clippy/);
  assert.deepEqual(await pushed(), []);
});

// How much one color of a picture stands out from another, as WCAG counts it: 1 to 21.
function standsOut(a, b) {
  const light = color => color.map(part => part / 255).map(part => (part <= .04045 ? part / 12.92 : ((part + .055) / 1.055) ** 2.4)).reduce((sum, part, i) => sum + part * [.2126, .7152, .0722][i], 0);
  const [one, other] = [light(a), light(b)];
  return (Math.max(one, other) + .05) / (Math.min(one, other) + .05);
}

test('where the system has only a few colors, a switch shows its edge, its knob, whether it is on, and that the keyboard is there', { timeout: 120000 }, async t => {
  const { settings, hand } = await start(t, { config: { places: true } }), key = 'place:taskbar', ROOM = 8;
  await hand.press('appentry');
  // What is drawn there, once nothing in it changes any more.
  async function seen() {
    const { x, y, width, height } = await settings.evaluate(`(async () => {
      const node = document.querySelector('[data-focus="${key}"]'), frame = () => new Promise(done => requestAnimationFrame(done));
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
      await frame(); await frame();
      await Promise.all(node.getAnimations({ subtree: true }).map(one => one.finished.catch(() => {})));
      await frame();
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    })()`);
    const left = Math.floor(x) - ROOM, top = Math.floor(y) - ROOM;
    const { data } = await settings.page.send('Page.captureScreenshot', { format: 'png', clip: { x: left, y: top, width: Math.ceil(width) + 2 * ROOM, height: Math.ceil(height) + 2 * ROOM, scale: 1 } });
    const picture = decodePng(Buffer.from(data, 'base64'));
    const at = (right, down) => { const i = 4 * (Math.floor(y - top + down) * picture.width + Math.floor(x - left + right)); return [...picture.data.subarray(i, i + 3)]; };
    // Beside it, its upper edge, its middle, and the two places the knob has: a quarter from either end, about.
    const around = at(-6, height / 2), edge = at(width / 2, 1), middle = at(width / 2, height / 2), [atLeft, atRight] = [.29, .71].map(part => standsOut(at(width * part, height / 2), middle));
    assert.ok(Math.max(atLeft, atRight) >= 3, `the knob stands out (${atLeft}, ${atRight})`);
    assert.ok(Math.min(atLeft, atRight) < 1.1, 'and is at one side');
    assert.ok(standsOut(edge, around) >= 3, `the edge stands out: ${edge} on ${around}`);
    return { isRight: atRight > atLeft, isFilled: standsOut(middle, around) >= 3, hasRing: standsOut(at(-3, height / 2), around) >= 3 };
  }
  for (const scheme of ['light', 'dark']) {
    await settings.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: scheme }] });
    await settings.until(`matchMedia('(forced-colors: active) and (prefers-color-scheme: ${scheme})').matches`);
    await settings.evaluate('document.activeElement?.blur()');
    let isOn = await hand.isOn(key);
    assert.deepEqual(await seen(), { isRight: isOn, isFilled: isOn, hasRing: false }, scheme);
    // By the keyboard: to the next one, back to it, and pressed.
    await settings.evaluate(`document.querySelector('[data-focus="${key}"]').focus()`);
    await hand.key('Tab');
    await hand.key('Tab', 'shift');
    await settings.until(`document.activeElement?.dataset.focus === '${key}'`, 'the keyboard is there');
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(await seen(), { isRight: isOn, isFilled: isOn, hasRing: true }, `${scheme}, with the keyboard`);
      for (const type of ['keyDown', 'keyUp']) await settings.page.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
      isOn = !isOn;
      await hand.turned(key, isOn);
    }
  }
});

// ---------- how sharp they are ----------
test('Extra sharp stands under Size, and draws everybody with all of the screen’s pixels', { timeout: 120000 }, async t => {
  const { app, kept, overlay, hand, settings } = await start(t, { pixels: [2, 1] }), wide = `document.getElementById('stage').width`;
  assert.equal(await settings.evaluate(`document.querySelector('[data-section="extraSharp"]').previousElementSibling.contains(document.querySelector('[data-focus="size"]'))`), true);
  assert.deepEqual([await overlay.evaluate(wide), await hand.isOn('extraSharp')], [1200, false]);
  await hand.press('extraSharp');
  await overlay.until(`${wide} === 2400`, 'four pixels in the place of one');
  await hand.turned('extraSharp', true);
  assert.equal(kept.store[KEYS.extraSharp], 'true');
  await hand.undo();
  await overlay.until(`${wide} === 1200`, 'as before');
  assert.deepEqual(app.errors, []);
});
