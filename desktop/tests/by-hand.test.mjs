// What the live test does in the settings window (app/by-hand.js), on the real pages in a headless Chrome against an
// app that answers as src-tauri does (fake-app.mjs): it does what a person's hand does, and nothing a person couldn't.
import assert from 'node:assert/strict';
import { onPages } from '../../tools/lib/files-from-others.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { MADE_DEFAULTS } from '../../engine/made-moves.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';
import { allDesigns, madeIn, writeSkin } from './live/cast.mjs';
import { PICK } from './live/checks.mjs';
import { dayOf } from './live/day.mjs';
import { notAsDrawn, notPlayed, settled, showMeResult } from './live/log.mjs';

const server = await servePages({ instead: onPages }), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

// The first of the pages' log lines from `from` on that is `ok`.
async function line(app, ok, from = 0) {
  for (const end = Date.now() + 12000; Date.now() < end; await sleep(20)) { const found = app.logged.slice(from).find(ok); if (found) return found; }
  throw new Error(`no such line: ${JSON.stringify(app.logged.slice(-4))}`);
}
async function byHand(app, hand) {
  const from = app.logged.length;
  app.windows.settings.send({ type: 'byHand', ...hand });
  return line(app, e => e.kind === 'settings_did', from);
}

test('a skin is dropped, its companion is renamed, deleted and brought back, and the log says what came of it', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'by-hand-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), skin = await writeSkin(folder);
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  const settings = await app.openSettings();
  assert.deepEqual(await byHand(app, { does: 'look' }), { overlay: 'settings', kind: 'settings_did', does: 'look', done: true, title: STRINGS.everyone, notices: [], notes: [], said: '', lists: [STRINGS.onScreen], hidden: false });

  const dropped = await byHand(app, { does: 'drop', name: 'Nova.png', bytes: [...fs.readFileSync(skin.file)] });
  assert.deepEqual([dropped.done, dropped.on], [true, 'Nova.png'], dropped.why);
  await settings.until(`document.querySelector('.page h1').textContent === 'Nova'`, 'its page');
  const [id] = app.kept.files.keys();
  async function onScreen(name, from) {
    const { overlay } = await line(app, e => e.kind === 'where' && !notAsDrawn(e.companions.find(c => c.id === id), skin), from);
    await app.windows[overlay].until(`__companions.runtime.inspect.all['${id}']?.design.name === ${JSON.stringify(name)}`, 'the name on the overlay');
  }
  await onScreen(skin.name);

  // What can't be clicked: nothing by that name, and what something else covers. (Its name and Delete are on its card.)
  assert.equal((await byHand(app, { does: 'press', on: 'kind:made' })).done, true);
  assert.deepEqual((({ done, why }) => [done, why])(await byHand(app, { does: 'press', on: 'made:nothing' })), [false, 'there is no made:nothing']);
  await settings.evaluate(`document.body.append(Object.assign(document.createElement('div'), { id: 'cover', style: 'position:fixed;inset:0;z-index:99999' }))`);
  assert.match((await byHand(app, { does: 'press', on: 'made:delete' })).why, /out of reach/);
  await settings.evaluate(`document.getElementById('cover').remove()`);
  assert.ok(app.kept.files.has(id), 'nothing was deleted');

  // Typed, and not kept before the person leaves the field: here the window closes.
  assert.equal((await byHand(app, { does: 'type', into: 'made:name', text: 'Ada' })).done, true);
  await sleep(100);
  assert.match(app.kept.files.get(id), /"name":"Nova"/);
  assert.equal(await app.closeSettings(), true);
  assert.match(app.kept.files.get(id), /"name":"Ada"/);
  await onScreen('Ada');

  await app.openSettings();
  app.windows.settings.send({ type: 'paused', on: true });
  assert.deepEqual((await byHand(app, { does: 'look' })).lists, [STRINGS.motionHidden], 'over their names it says that they are hidden');
  app.windows.settings.send({ type: 'paused', on: false });
  assert.deepEqual((await byHand(app, { does: 'look' })).lists, [STRINGS.onScreen]);

  // Pressed on the editor's grid, a part of Bit is colored: unfinished, and kept when the window closes right away.
  for (const on of ['roster:bit', 'skins:make', 'color:#ffd34e', 'grid']) assert.equal((await byHand(app, { does: 'press', on })).why, undefined);
  assert.equal(await app.closeSettings(), true);
  assert.match([...app.kept.drafts.values()][0] ?? '', /#ffd34e/);
  await app.openSettings();

  const from = app.logged.length;
  for (const on of [`roster:${id}`, 'kind:made', 'made:delete']) { const did = await byHand(app, { does: 'press', on }); assert.equal(did.done, true, did.why); }
  await app.windows.settings.until(`!!document.querySelector('[data-focus="undo:${id}"]')`, 'its Undo');
  assert.equal(app.kept.files.size, 0);
  await line(app, e => e.kind === 'where' && e.overlay === 'overlay-0' && !e.companions.some(c => c.id === id), from);
  const undone = await byHand(app, { does: 'press', on: `undo:${id}` });
  assert.equal(undone.done, true, undone.why);
  await onScreen('Ada', app.logged.length);
  assert.ok(app.kept.files.has(id));
  assert.deepEqual(app.errors, []);
  await app.close();
});

// What the part `files` of the live test presses and reads (live/saving.mjs, live/checks.mjs). The system's window is open here
// for as long as the app's answer waits.
test('two unfinished skins, one with a new name and one with a new color, are both named when the app keeps nothing, for closing and for Quit', { timeout: 60000 }, async () => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), NAMES = ['Sunset', 'Waves'];
  const press = async (...list) => { for (const on of list) { const did = await byHand(app, { does: 'press', on }); assert.equal(did.done, true, did.why); } };
  const type = async text => assert.equal((await byHand(app, { does: 'type', into: 'name', text })).done, true);
  const drafts = () => [...app.kept.drafts.values()].map(text => ({ text, name: JSON.parse(text).name, id: JSON.parse(text).source.id }));
  const until = async (ok, what) => { for (const end = Date.now() + 8000; !ok(); await sleep(20)) if (Date.now() > end) assert.fail(`${what}: ${JSON.stringify(drafts().map(d => d.name))}`); };
  await app.openSettings();
  await press('roster:bit');
  for (const name of NAMES) {
    await press('skins:make', 'grid');
    await type(name);
    await press('back');
    await until(() => drafts().some(d => d.name === name), `${name} is kept`);
  }
  const [named, colored] = NAMES.map(name => drafts().find(d => d.name === name).id);
  for (const [quits, name, color, last] of [[false, 'Sunrise', '#ffd34e', 'closing.again'], [true, 'Sundown', '#e5484d', 'closing.quitAgain']]) {
    let keeps;
    app.gates.draft_save = new Promise(done => { keeps = done; });
    if (quits) { await app.openSettings(); await press('roster:bit'); }
    await press(`skin:continue:bit:${named}`);
    await type(name);
    await press('back', `skin:continue:bit:${colored}`, `color:${color}`, 'grid');
    assert.equal(await app.closeSettings({ quits }), false);
    assert.deepEqual((await byHand(app, { does: 'look' })).notices, [`${name}: ${STRINGS['closing.notYet']} Waves: ${STRINGS['closing.notYet']} ${STRINGS[last]}`]);
    assert.equal(await app.closeSettings({ quits }), true);
    keeps();
    delete app.gates.draft_save;
    await until(() => drafts().find(d => d.id === named).name === name && drafts().find(d => d.id === colored).text.includes(color), 'both are kept');
  }
  assert.equal(app.timeWasUp, undefined);
  await app.close();
});

test('"Save as a file": one press at a time counts, the page says what came of it, and a deleted one is brought back from the list', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'by-hand-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), skin = await writeSkin(folder);
  await app.openOverlay(0);
  const settings = await app.openSettings(), look = () => byHand(app, { does: 'look' });
  const press = async on => {
    await settings.until(`!!document.querySelector('[data-focus="${on}"]')`, on);
    const did = await byHand(app, { does: 'press', on });
    assert.equal(did.done, true, did.why);
  };
  await byHand(app, { does: 'drop', name: 'Nova.png', bytes: [...fs.readFileSync(skin.file)] });
  await settings.until(`document.querySelector('.page h1').textContent === 'Nova'`, 'its page');
  // (One that nobody changed has no file to save.)
  const [id] = app.kept.files.keys(), before = app.kept.files.get(id);
  await press('kind:made');
  await press('made:arms:wide');
  for (const end = Date.now() + 5000; app.kept.files.get(id) === before; await sleep(20)) if (Date.now() > end) assert.fail('its arms were never kept');
  const text = app.kept.files.get(id);

  let answer;
  app.gates.save_as_file = new Promise(resolve => { answer = resolve; });
  await press('made:save');
  await press('made:save');
  assert.notEqual((await look()).said, STRINGS['made.fileSaved']);
  answer();
  delete app.gates.save_as_file;
  await settings.until(`document.querySelector('.said').textContent === ${JSON.stringify(STRINGS['made.fileSaved'])}`, 'that it is saved');
  assert.deepEqual((({ title, notes, said }) => [title, notes, said])(await look()), ['Nova', [], STRINGS['made.fileSaved']]);
  assert.deepEqual(app.savedAs, [text]);

  Object.assign(app, { fail: { save_as_file: 1 }, code: 'no-rights' });
  await press('made:save');
  await settings.until(`!!document.querySelector('.page .note p')`, 'why not');
  assert.deepEqual((await look()).notes, [STRINGS['made.save.no.no-rights']]);
  await press(`roster:${id}`);
  await press('roster:bit');
  assert.deepEqual((await look()).notes, []);

  // (The app itself also says which deletion of this id it is, and then that comes after the id: focusOf in ui/made-deleted.js.)
  for (const on of [`roster:${id}`, 'kind:made', 'made:delete', 'makeentry', 'made:bin', `back:${id}`]) await press(on);
  await settings.until(`document.querySelector('.page h1').textContent === 'Nova'`, 'its page again');
  assert.equal(app.kept.files.get(id), text);
  assert.deepEqual(app.errors, []);
  await app.close();
});

test('in the editor the animations to pick have their pictures, and nothing of it is kept', { timeout: 60000 }, async () => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  await app.openOverlay(0);
  const settings = await app.openSettings();
  for (const on of ['makeentry', 'make:companion', 'made:color', 'start:templates', 'start:shape:block', 'tab:moves', 'moment:sleep']) {
    await settings.until(`!!document.querySelector('[data-focus="${on}"]')`, on);
    const did = await byHand(app, { does: 'press', on });
    assert.equal(did.done, true, did.why);
  }
  await settings.until(`!!document.querySelector('.ed-tile') && !document.querySelector('.ed-tile canvas:not(.ed-drawn)')`, 'their pictures');
  const { tiles, pictures } = await byHand(app, { does: 'look' });
  assert.ok(tiles > 3); assert.equal(pictures, tiles);
  assert.equal((await byHand(app, { does: 'press', on: 'back' })).done, true);
  assert.equal('tiles' in await byHand(app, { does: 'look' }), false);
  assert.deepEqual([app.kept.files.size, app.kept.drafts.size, app.errors], [0, 0, []]);
  await app.close();
});

test('the list of apps says how many there are and which have their icon, one that is picked or dropped what came of it', { timeout: 60000 }, async t => {
  // (A white dot on a blue tile.)
  const icon = size => Array.from({ length: size * size }, (_, i) => (Math.hypot(i % size - size / 2, Math.floor(i / size) - size / 2) < size / 4 ? [250, 250, 250, 255] : [30, 110, 240, 255])).flat();
  const apps = [['barrow', 'Barrow', null], ['lantern', 'Lantern', icon]].map(([id, name, its]) => ({ id, name, category: null, files: [`${name}.app`], icon: its }));
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'], apps } });
  t.after(() => app.close());
  await app.openOverlay(0);
  const settings = await app.openSettings(), press = async on => { await settings.until(`!!document.querySelector('[data-focus="${on}"]:not([aria-disabled])')`, on); const did = await byHand(app, { does: 'press', on }); assert.ok(did.done, did.why); };
  const PICTURES = `document.querySelector('.app-one:not([hidden]) .app-ways canvas')`, seen = async () => { const { apps: all, icons, without, first, ways, line: says } = await byHand(app, { does: 'look' }); return { all, icons, without, first, ways, says }; };
  assert.deepEqual(await seen(), { all: undefined, icons: undefined, without: undefined, first: undefined, ways: undefined, says: undefined });
  for (const on of ['makeentry', 'make:companion', 'made:app']) await press(on);
  await settings.until(`!!document.querySelector('.tile-pick canvas') && !!document.querySelector('.tile-pick[aria-disabled]')`, 'both are known');
  assert.deepEqual(await seen(), { all: 2, icons: 1, without: 1, first: 'apps:app:lantern', ways: undefined, says: undefined });
  await press('apps:app:lantern');
  await settings.until(`!!${PICTURES}`, 'its companions');
  const { all, ways, says } = await seen();
  assert.equal(all, undefined, 'the list is out of sight');
  assert.ok(ways >= 1 && ways <= 3, `${ways}`);
  assert.ok([STRINGS['apps.whichOne'], STRINGS['apps.onlyOne']].includes(says), says);
  await press('makeentry');
  assert.equal((await seen()).ways, undefined);
  assert.equal((await byHand(app, { does: 'drop', name: 'Lantern.app', bytes: [] })).done, true);
  await settings.until(`!!${PICTURES}`, 'what comes of one that was dropped');
  await press('apps:use');
  await settings.until(`document.querySelector('.page h1')?.textContent === 'Lantern'`, 'its page');
  assert.equal(app.kept.files.size, 1);
  assert.deepEqual(app.errors, []);
});

// What the live test does with it (live/checks.mjs), on these pages: what it presses is there, and what it reads in the file
// and in the log is what comes of a picked animation.
test('an animation picked in the editor is in the file after "Use it", and the companion on the screen plays it to its end', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'by-hand-')), { as, move, least } = PICK;
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  await app.openOverlay(0);
  const settings = await app.openSettings(), there = on => settings.until(`!!document.querySelector('[data-focus="${on}"]')`, on);
  for (const on of ['makeentry', 'make:companion', 'made:color']) { await there(on); await byHand(app, { does: 'press', on }); }
  await there('start:empty');
  await byHand(app, { does: 'press', on: 'start:empty' });
  await there('use');
  const early = await byHand(app, { does: 'press', on: 'use' });
  assert.deepEqual([early.done, early.why.startsWith('use is switched off: ')], [false, true], 'nothing is colored yet');
  assert.equal((await byHand(app, { does: 'look' })).editor, true, 'it says that an editor is open');
  await byHand(app, { does: 'press', on: 'back' });         // (one page back: what to begin with)

  for (const on of ['start:templates', 'start:shape:block', 'tab:moves', `moment:${as}`, `move:${as}:${move}`]) {
    await there(on);
    const did = await byHand(app, { does: 'press', on });
    assert.equal(did.done, true, did.why);
  }
  await settings.until(`!document.querySelector('[data-focus="use"]').hasAttribute('aria-disabled')`, '"Use it"');
  assert.equal((await byHand(app, { does: 'press', on: 'use' })).done, true);
  await settings.until(`!!document.querySelector('[data-focus="kind:made"]')`, 'its page');
  const [[id, text]] = app.kept.files;
  fs.writeFileSync(path.join(folder, `${id}.json`), text);
  const [file] = madeIn(folder);
  for (const list of [file.moves, file.picks]) assert.deepEqual(list[as], [...MADE_DEFAULTS.legs[as], move]);
  await line(app, e => e.kind === 'where' && e.companions.some(c => c.id === id && settled(c) && !notAsDrawn(c, file)));

  const from = app.logged.length;
  app.showMe(id, move);
  await line(app, e => e.kind === 'shown' && e.id === id, from);
  await line(app, e => e.kind === 'shown' && e.ticket, from);
  const r = showMeResult(app.logged.slice(from), id, move);
  assert.equal(notPlayed(r, move, least), null, JSON.stringify(r));
  // One that was not picked: the companion can't play it, and the log says so.
  const then = app.logged.length;
  app.showMe(id, 'popup');
  await line(app, e => e.kind === 'shown' && e.id === id, then);
  await line(app, e => e.kind === 'shown' && e.ticket, then);
  assert.match(notPlayed(showMeResult(app.logged.slice(then), id, 'popup'), 'popup', least), /popup did not play: unknown/);
  assert.deepEqual(app.errors, []);
  await app.close();
});

// A window nobody can see: the browser draws nothing in it and tells its page so, as the system does with a covered or
// a minimized one. (The headless Chrome minimizes its window too.)
test('what changes while nobody can see the window is in the first picture its page draws afterwards', { timeout: 60000 }, async () => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  const { page } = await app.openSettings(), { windowId } = await page.send('Browser.getWindowForTarget');
  const put = windowState => page.send('Browser.setWindowBounds', { windowId, bounds: { windowState } }), drawn = () => app.logged.filter(e => e.drawn);
  await byHand(app, { does: 'look', drawn: true });
  assert.equal(drawn().length, 1, 'a window that can be seen is drawn');
  await put('minimized');
  for (const end = Date.now() + 12000; !(await byHand(app, { does: 'look' })).hidden; await sleep(50)) assert.ok(Date.now() < end, 'the page is not hidden');

  app.windows.settings.send({ type: 'byHand', does: 'look', drawn: true });
  app.windows.settings.send({ type: 'paused', on: true });
  const { lists } = await byHand(app, { does: 'look' });
  assert.deepEqual(lists, [STRINGS.motionHidden], 'it is in the page at once');
  await sleep(300);
  assert.equal(drawn().length, 1, 'nothing is drawn, so nothing is said about it');
  await put('normal');
  const first = await line(app, e => e.drawn, app.logged.indexOf(drawn()[0]) + 1);
  assert.deepEqual([first.done, first.hidden, first.lists], [true, false, lists]);
  await app.close();
});

test('companions are switched off and others on in the list, as the long run does it (live/day.mjs)', { timeout: 60000 }, async () => {
  const { cast } = dayOf({ seed: 1, rounds: 1, designs: allDesigns(), work: { x: 0, y: 25, width: 1200, height: 755 } }), [first, second] = cast.regulars.slice(1);
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: cast.regulars } });
  await app.openOverlay(0);
  await app.openSettings();
  const there = ids => e => e.kind === 'where' && e.overlay === 'overlay-0' && e.companions.map(c => c.id).sort().join() === [...ids].sort().join();
  await line(app, there(cast.regulars));
  let now = cast.regulars;
  for (const [id, on] of [[first, false], [cast.visitors[0], true], [second, false], [cast.visitors[1], true], [cast.visitors[0], false], [cast.visitors[1], false], [first, true], [second, true]]) {
    const from = app.logged.length;
    for (const key of on ? ['add', `put:${id}`] : [`onscreen:${id}`]) { const did = await byHand(app, { does: 'press', on: key }); assert.equal(did.done, true, did.why); }
    now = on ? [...now, id] : now.filter(x => x !== id);
    await line(app, there(now), from);
  }
  assert.deepEqual(app.errors, []);
  await app.close();
});

test('how often it snows is chosen in its small menu, as the live run does it (live/snow.mjs), and a click on a skin is a change like any other', { timeout: 60000 }, async t => {
  const app = await startApp({ browser, server, frozen: true, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } }), overlay = await app.openOverlay(0);
  t.after(() => app.close());
  await app.openSettings();
  const press = async (...list) => { for (const on of list) { const did = await byHand(app, { does: 'press', on }); assert.equal(did.done, true, did.why); } }, weather = `__companions.runtime.getOptions().weather`;
  assert.match((await byHand(app, { does: 'press', on: 'weather/3' })).why, /^there is no weather/, 'not before it is open');
  await press('everyone', 'weather', 'weather/3');
  await overlay.until(`${weather}.kind === 'snow' && ${weather}.often === 'sometimes'`, 'it snows now and then');
  await press('weather', 'weather/1');
  await overlay.until(`${weather}.kind === 'off'`, 'it is over');
  await press('roster:bit', 'skin:gold');
  await overlay.until(`__companions.runtime.getCompanion('bit').skin === 'gold'`, 'Bit in gold');
  assert.equal(JSON.parse(app.kept.store['companion.bit']).skin, 'gold');
  assert.deepEqual(app.errors, []);
});
