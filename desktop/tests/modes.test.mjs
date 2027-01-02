// The modes in the app: the settings window and two overlays, the real pages with one store, against an app that answers as
// src-tauri does (fake-app.mjs). The weather is a stand-in, so nothing falls. A headless Chrome with a disposable profile; nothing of
// this computer is touched.   node --test desktop/tests/modes.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { writeMade } from '../../engine/made-file.js';
import { designOf, small } from '../../tools/lib/drawn-skins.mjs';
import { servePages, startApp } from './fake-app.mjs';

const standIn = fs.readFileSync(new URL('../../tools/lib/stand-in-weather.mjs', import.meta.url), 'utf8');
const server = await servePages({ instead: { 'engine/weather/index.js': standIn } }), browser = await launchBrowser();
// The same pages where what is saved for the modes is in force.
const savedModes = fs.readFileSync(new URL('../../engine/saved-modes.js', import.meta.url), 'utf8');
const inForce = await servePages({ instead: { 'engine/weather/index.js': standIn, 'engine/saved-modes.js': savedModes.replace(/^(export const MODES_IN_FORCE = )\w+;$/m, '$1true;') } });
test.after(async () => { await browser.close(); server.close(); inForce.close(); });

const MINE = 'my-000000000001', LIMIT = { timeout: 120000 };
const made = () => { const source = small(); return new Map([[MINE, writeMade({ design: { ...designOf(source, 'Pebble'), id: MINE }, source })]]); };

// The app, before any of its pages. Nobody moves by themselves.
async function begin(t, { store = {}, cast = ['bit', 'clippy'], files = new Map(), modes = true, from = server } = {}) {
  const kept = { files, store: { language: 'en', ...store }, cast }, app = await startApp({ browser, server: from, kept, frozen: true, modes });
  t.after(() => app.close());
  return { app, kept };
}
async function start(t, how) {
  const its = await begin(t, how), { app } = its;
  const overlays = [await app.openOverlay(0), await app.openOverlay(1)], settings = await app.openSettings();
  return { ...its, overlays, settings, pages: [...overlays, settings] };
}
const runtime = '__companions.runtime', now = win => win.evaluate('__companions.modes.now()');
const ask = (win, call, ...given) => win.evaluate(`__companions.modes.${call}(${given.map(one => JSON.stringify(one)).join()})`);
const everywhere = async (pages, mode) => { for (const win of pages) await win.until(`${runtime}.inspect.mode === '${mode}'`, `${win.label} is ${mode}`); };
// How somebody is on a page: [its activity, its own mode, what the page would give it when it came].
const how = (win, id) => win.evaluate(`(({ all, modeOf }) => [all['${id}'].activity, all['${id}'].mode, modeOf('${id}')])(${runtime}.inspect)`);
const is = (win, id, wanted) => win.until(`(({ all, modeOf }) => JSON.stringify([all['${id}']?.activity, all['${id}']?.mode, modeOf('${id}')]))(${runtime}.inspect) === '${JSON.stringify(wanted)}'`, `${id} on ${win.label}: ${wanted}`);
const listen = win => win.evaluate(`(() => {
  const { commands } = ${runtime}, { setMode } = commands;
  globalThis.told = [];
  commands.setMode = (mode, how) => { told.push([mode, how.gently, how.chosen]); return setMode(mode, how); };
})()`);

// ---------- the screen's ----------
test('a mode chosen in the window or in the tray counts on every monitor, and Wild’s end lets everybody finish', LIMIT, async t => {
  const { app, kept, overlays, settings, pages } = await start(t);
  await everywhere(pages, 'lively');
  assert.deepEqual(await now(settings), { mode: 'lively', until: null, back: null, chosen: false });
  for (const win of pages) await listen(win);
  await settings.evaluate('globalThis.heard = 0; __companions.modes.on(() => { heard++; }); null');

  assert.equal(await ask(settings, 'set', 'ambient'), true);
  assert.deepEqual(await now(settings), { mode: 'ambient', until: null, back: null, chosen: true });
  await everywhere(pages, 'ambient');
  assert.deepEqual(JSON.parse(kept.store.mode), { mode: 'ambient' });

  app.chooseMode('wild');
  await everywhere(pages, 'wild');
  const wild = await now(settings);
  assert.deepEqual([wild.back, wild.chosen], ['ambient', true]);
  assert.ok(Math.abs(wild.until - Date.now() - 30 * 60000) < 60000);
  assert.equal(await ask(settings, 'stay', true), true);
  assert.deepEqual(await now(settings), { ...wild, until: null });
  assert.equal(await ask(settings, 'stay', false), true);
  assert.ok((await now(settings)).until >= wild.until);

  app.wildIsOver();
  await everywhere(pages, 'ambient');
  await settings.until('heard === 5', 'whoever listens in the window hears of each change once');
  for (const win of pages) assert.deepEqual(await win.evaluate('told'), [['ambient', false, true], ['wild', false, true], ['wild', false, true], ['wild', false, true], ['ambient', true, true]], win.label);
  // One of the pages comes anew.
  await overlays[1].close();
  await everywhere([await app.openOverlay(1)], 'ambient');
  assert.deepEqual(app.errors, []);
});

test('a page misses no change while it starts, and an older one does not count any more', LIMIT, async t => {
  const { app } = await begin(t), chosen = { 'overlay-0': 'ambient', 'overlay-1': 'relaxed', settings: 'wild' }, pages = [];
  // (Between what the page is told at its start and its first event. The page gets the event before the answer.)
  app.attached = label => { app.chooseMode(chosen[label]); };
  for (const open of [() => app.openOverlay(0), () => app.openOverlay(1), () => app.openSettings()]) {
    const win = await open();
    pages.push(win);
    await everywhere(pages, chosen[win.label]);
  }
  for (const win of pages) win.send({ type: 'mode', mode: 'ambient', until: null, back: null, chosen: true, rev: 2, gently: false });
  await sleep(200);
  await everywhere(pages, 'wild');
  assert.equal((await now(pages[2])).mode, 'wild');
  assert.equal(app.modeRev, 3);
  assert.deepEqual(app.errors, []);
});

test('a mode that is not saved counts nowhere, and nothing stays in Wild while there is none', LIMIT, async t => {
  const { app, kept, settings, pages } = await start(t), before = await now(settings);
  app.fail.set_mode = 1;
  assert.equal(await ask(settings, 'set', 'wild'), false);
  assert.equal(await ask(settings, 'stay', true), false);
  await sleep(100);
  await everywhere(pages, 'lively');
  assert.deepEqual([await now(settings), kept.store.mode], [before, undefined]);
  assert.equal(await ask(settings, 'set', 'relaxed'), true);
  await everywhere(pages, 'relaxed');
});

test('who asks for less motion has them at Still until a mode is chosen, also when it is the one there is', LIMIT, async t => {
  const { app, kept } = await begin(t, { store: { 'mode.clippy': 'relaxed' } });
  app.reducedMotion = true;
  const overlay = await app.openOverlay(0), settings = await app.openSettings();
  assert.deepEqual([await how(overlay, 'bit'), await how(overlay, 'clippy')], [['still', null, null], [null, 'relaxed', 'relaxed']]);
  await overlay.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await is(overlay, 'bit', [null, null, null]);
  await overlay.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await is(overlay, 'bit', ['still', null, null]);
  assert.equal(await ask(settings, 'set', 'lively'), true);
  await is(overlay, 'bit', [null, null, null]);
  assert.deepEqual(JSON.parse(kept.store.mode), { mode: 'lively' });
  await overlay.close();
  const again = await app.openOverlay(0);
  assert.deepEqual([await how(again, 'bit'), await how(again, 'clippy')], [[null, null, null], [null, 'relaxed', 'relaxed']]);
  assert.deepEqual(app.errors, []);
});

test('with a mode the levels saved before there were any count for nothing; without one they do', LIMIT, async t => {
  const store = { activity: 'background', together: 'never', 'companion.bit': '{"activity":"still"}', mode: '{"mode":"wild"}' };
  const paces = win => win.evaluate(`import('/engine/activity.js').then(({ activity, activityOf, gatherings, keepsStill }) => {
    const { bit, clippy } = ${runtime}.inspect.all;
    return { screen: activity().rest, clippy: activityOf(clippy).rest, together: gatherings().wait === Infinity ? 'never' : gatherings().wait, still: keepsStill(bit) };
  })`);
  const { app, kept } = await begin(t, { store }), overlay = await app.openOverlay(0);
  assert.deepEqual(await paces(overlay), { screen: 1, clippy: .55, together: .5, still: false });
  // (Changed by another page, one from before the modes say.)
  for (const [key, value] of [['activity', 'calm'], ['together', 'rarely'], ['together', 'never']]) overlay.send({ type: 'stored', key, value });
  await overlay.until(`__companions.store.get('activity') === 'calm' && __companions.store.get('together') === 'never'`);
  assert.deepEqual(await paces(overlay), { screen: 1, clippy: .55, together: .5, still: false });
  for (const [key, text] of Object.entries(store)) assert.equal(kept.store[key], text, key);
  const { app: before } = await begin(t, { store, modes: false }), old = await before.openOverlay(0), its = await paces(old);
  assert.ok(its.screen > 1 && its.clippy === its.screen && its.together === 'never' && its.still);
});

// ---------- a companion's own ----------
test('a mode of its own counts wherever the companion is, or once it comes, and one that is not saved goes back', LIMIT, async t => {
  const { app, kept, overlays: [here, there], settings } = await start(t, { store: { 'mode.clippy': 'wild', 'mode.bit': 'ambient' } });
  assert.deepEqual([await how(here, 'bit'), await how(here, 'clippy')], [[null, 'ambient', 'ambient'], [null, null, null]]);
  assert.deepEqual([await ask(settings, 'of', 'bit'), await ask(settings, 'of', 'clippy')], ['ambient', null]);
  assert.equal(await ask(settings, 'setOf', 'clippy', 'still'), true);
  await is(here, 'clippy', ['still', null, 'still']);
  assert.equal(await ask(settings, 'setOf', 'clippy', null), true);
  await is(here, 'clippy', [null, null, null]);
  assert.equal(kept.store['mode.clippy'], '');
  // Neither overlay has Mallow yet.
  assert.equal(await ask(settings, 'setOf', 'ghost', 'relaxed'), true);
  await there.until(`${runtime}.inspect.modeOf('ghost') === 'relaxed'`, 'the overlay has heard of it');
  assert.equal(await there.evaluate(`'ghost' in ${runtime}.inspect.all`), false);
  there.send({ type: 'appear', id: 'ghost' });
  await is(there, 'ghost', [null, 'relaxed', 'relaxed']);

  await settings.evaluate('globalThis.heard = 0; __companions.modes.on(() => { heard++; }); null');
  app.fail.store_set = true;
  assert.equal(await ask(settings, 'setOf', 'bit', 'still'), false);
  app.fail.store_set = 0;
  assert.deepEqual([await ask(settings, 'of', 'bit'), await settings.evaluate('heard'), kept.store['mode.bit']], ['ambient', 2, 'ambient']);
  assert.deepEqual([await how(settings, 'bit'), await how(here, 'bit')], Array(2).fill([null, 'ambient', 'ambient']));
  assert.equal(await ask(settings, 'setOf', 'bit', 'still'), true);
  await is(here, 'bit', ['still', null, 'still']);
});

test('in Ambient nobody goes to the other monitor, except to make room, and then quietly', LIMIT, async t => {
  const { app, overlays } = await start(t, { store: { mode: '{"mode":"ambient"}' } }), [here, there] = overlays;
  await everywhere(overlays, 'ambient');
  const shows = id => `${runtime}.inspect.cast.some(c => c.design.id === '${id}')`;
  await here.until(`${runtime}.inspect.all.bit.idle`, 'it rests');
  const answers = () => app.asked.filter(a => a.command === 'wandered').map(a => a.args.gone);
  const answer = async many => { for (const end = Date.now() + 20000; answers().length < many; await sleep(20)) if (Date.now() > end) assert.fail('no answer'); return answers().at(-1); };
  app.wander('bit');
  assert.equal(await answer(1), false);
  assert.equal(await here.evaluate(shows('bit')), true);
  app.wander('bit', true);
  assert.equal(await answer(2), true);
  await there.until(shows('bit'), 'it comes in there');
  assert.equal(await here.evaluate(shows('bit')), false);
  await there.until(`${runtime}.inspect.all.bit.idle && ${runtime}.inspect.all.bit.anchor`, 'it stands there');
  assert.deepEqual(await app.where(), [['clippy'], ['bit']]);
});

test('one that somebody made has its own mode from the start, and again when it is brought back', LIMIT, async t => {
  const { app, kept, overlays: [overlay], settings } = await start(t, { store: { [`mode.${MINE}`]: 'ambient' }, cast: ['bit', MINE], files: made() });
  await is(overlay, MINE, [null, 'ambient', 'ambient']);
  await is(settings, MINE, [null, 'ambient', 'ambient']);
  const { rev } = await settings.evaluate(`__companions.made.remove('${MINE}')`);
  await overlay.until(`!${runtime}.inspect.all['${MINE}']`, 'it is gone');
  assert.equal(await ask(settings, 'of', MINE), 'ambient');
  await settings.evaluate(`__companions.made.restore('${MINE}', ${rev})`);
  await is(overlay, MINE, [null, 'ambient', 'ambient']);
  await is(settings, MINE, [null, 'ambient', 'ambient']);
  assert.equal(kept.store[`mode.${MINE}`], 'ambient');
  assert.deepEqual(app.errors, []);
});

// ---------- snow, and the pointer ----------
test('snow and the play with the pointer in Ambient are choices of their own, on every monitor', LIMIT, async t => {
  const { app, kept, pages, settings } = await start(t, { store: { mode: '{"mode":"ambient"}', weather: 'off' } });
  const inForce = win => win.evaluate(`${runtime}.inspect.inForce().kind`);
  for (const win of pages) assert.equal(await inForce(win), 'off');
  await settings.evaluate(`${runtime}.setOptions({ weather: { calm: 'snow' }, pointer: { calm: 'on' } }); null`);
  for (const win of pages) await win.until(`${runtime}.getOptions().weather.calm === 'snow' && ${runtime}.getOptions().pointer.calm === 'on'`, `${win.label} has both`);
  for (const win of pages) assert.equal(await inForce(win), 'snow');
  assert.deepEqual([kept.store.weather, kept.store['weather.calm'], kept.store['pointer.calm']], ['off', 'snow', 'on']);
  app.chooseMode('lively');
  await everywhere(pages, 'lively');
  for (const win of pages) assert.equal(await inForce(win), 'off');
  assert.deepEqual(app.errors, []);
});

test('until somebody chose, it is the mode that says whether it snows, also after a choice that was not saved', LIMIT, async t => {
  const { app, kept, pages, settings } = await start(t);
  const inForce = win => win.evaluate(`(({ kind, often }) => [kind, often])(${runtime}.inspect.inForce())`);
  for (const win of pages) assert.deepEqual(await inForce(win), ['snow', 'rarely']);
  for (const choice of [{ weather: { kind: 'off' } }, { weather: { often: 'often' } }, { weather: { calm: 'snow' } }, { pointer: { calm: 'on' } }]) {
    app.fail.store_set = true;
    assert.equal(await settings.evaluate(`__companions.store.confirm(() => ${runtime}.setOptions(${JSON.stringify(choice)}))`), false);
    app.fail.store_set = 0;
    assert.deepEqual(await inForce(settings), ['snow', 'rarely'], JSON.stringify(choice));
    assert.deepEqual(await settings.evaluate(`[${runtime}.getOptions().weather.calm ?? '', ${runtime}.getOptions().pointer.calm]`), ['', '']);
  }
  for (const key of ['weather', 'weather.often', 'weather.calm', 'pointer.calm']) assert.equal(kept.store[key], undefined, key);
  assert.notEqual(await settings.evaluate(`__companions.store.confirm(() => ${runtime}.setOptions({ weather: { kind: 'off' } }))`), false);
  for (const win of pages) await win.until(`${runtime}.inspect.inForce().kind === 'off'`, `off on ${win.label}`);
});

// ---------- what is saved for the modes ----------
const savedOn = win => win.evaluate('__companions.store.savedModes()');
const hasSaved = async (pages, saved) => { for (const win of pages) await win.until(`JSON.stringify(__companions.store.savedModes()) === ${JSON.stringify(JSON.stringify(saved))}`, `${win.label} has ${JSON.stringify(saved)}`); };
const WILD = '{"on":{"fights":false},"later":5}', BIT = '{"wild":{"idle:wave":true}}';

test('what is saved for the modes is on every page from its start, and each change of it at once', LIMIT, async t => {
  const { app, kept, overlays, settings, pages } = await start(t, { store: { 'modes.wild': WILD, 'modes.dreamy': '{ half a fi' } });
  const before = { 'modes.wild': WILD, 'modes.dreamy': '{ half a fi' };
  await hasSaved(pages, { is: before, rev: 0 });
  await settings.evaluate('globalThis.heard = 0; __companions.modes.on(() => { heard++; }); null');
  const after = { ...before, 'modes.of.bit': BIT }, change = { of: 'wild', was: { 'modes.of.bit': null }, now: { 'modes.of.bit': BIT }, rev: 0 };
  assert.deepEqual(await ask(settings, 'change', change), { ok: true, why: null, is: after, rev: 1 });
  await hasSaved(pages, { is: after, rev: 1 });
  assert.deepEqual([await ask(settings, 'saved'), await settings.evaluate('heard'), kept.store['modes.of.bit']], [{ is: after, rev: 1 }, 1, BIT]);
  // Worked out from something else than what is saved: nothing changes, and the page sees what there is.
  for (const late of [change, { was: { 'modes.of.bit': '{}' }, now: { 'modes.of.bit': null } }]) {
    assert.deepEqual(await ask(settings, 'change', late), { ok: false, why: 'conflict', is: after, rev: 1 });
  }
  // Another start of the app, and a page that comes anew in this one.
  await overlays[1].close();
  await hasSaved([await app.openOverlay(1)], { is: after, rev: 1 });
  await app.close();
  const again = await startApp({ browser, server, kept, frozen: true, modes: true });
  t.after(() => again.close());
  await hasSaved([await again.openOverlay(0), await again.openSettings()], { is: after, rev: 0 });
  assert.deepEqual([...app.errors, ...again.errors], []);
});

test('a page misses no change of what is saved for the modes while it starts, whichever comes first, and an older one counts no more', LIMIT, async t => {
  const { app } = await begin(t), pages = [];
  let n = 0;
  app.attached = () => { app.changeModes({ was: { 'modes.all': n ? `{"n":${n}}` : null }, now: { 'modes.all': `{"n":${++n}}` } }); };
  for (const open of [() => app.openOverlay(0), () => app.openOverlay(1), () => app.openSettings()]) {
    pages.push(await open());
    await hasSaved(pages, { is: { 'modes.all': `{"n":${n}}` }, rev: n });
  }
  for (const win of pages) win.send({ type: 'modes', is: {}, rev: 2 });
  app.eventsLate = true;
  assert.equal((await ask(pages[2], 'change', { was: { 'modes.all': '{"n":3}' }, now: { 'modes.all': null } })).rev, 4);
  await hasSaved(pages, { is: {}, rev: 4 });
  assert.deepEqual(app.errors, []);
});

test('what is not saved for the modes counts nowhere, and a window that closes waits for what is on its way', LIMIT, async t => {
  const { app, kept, settings, pages } = await start(t, { store: { 'modes.wild': WILD } }), nothing = { is: { 'modes.wild': WILD }, rev: 0 };
  const change = { was: { 'modes.wild': WILD }, now: { 'modes.wild': '{}', 'modes.all': '{}' } }, whole = { was: { ...change.was, 'modes.all': null }, now: change.now };
  for (const why of ['full', 'failed']) {
    app.refuses = why;
    assert.deepEqual(await ask(settings, 'change', whole), { ok: false, why, ...nothing });
  }
  app.refuses = null;
  assert.deepEqual(await ask(settings, 'change', change), { ok: false, why: 'failed', ...nothing }, 'one without what it was is no change at all');
  await sleep(100);
  await hasSaved(pages, nothing);
  assert.deepEqual([kept.store['modes.wild'], kept.store['modes.all']], [WILD, undefined]);
  let goesOn;
  app.gates.change_modes = new Promise(done => { goesOn = done; });
  await settings.evaluate(`void __companions.modes.change(${JSON.stringify(whole)})`);
  const gone = app.closeSettings();
  await sleep(150);
  assert.ok(app.windows.settings, 'it waits');
  goesOn();
  assert.equal(await gone, true);
  assert.deepEqual([kept.store['modes.wild'], kept.store['modes.all']], ['{}', '{}']);
  await hasSaved(pages.slice(0, 2), { is: { 'modes.wild': '{}', 'modes.all': '{}' }, rev: 1 });
});

test('a change of what Wild does while it runs starts its half an hour anew on every page', LIMIT, async t => {
  const soon = Date.now() + 60000, { settings, pages } = await start(t, { store: { mode: JSON.stringify({ mode: 'wild', until: soon, back: 'relaxed' }) } });
  for (const win of pages) await listen(win);
  const change = (of, text, was) => ask(settings, 'change', { of, was: { 'modes.wild': was }, now: { 'modes.wild': text } });
  assert.ok((await change(null, '{}', null)).ok && (await change('ambient', WILD, '{}')).ok);
  assert.equal((await now(settings)).until, soon);
  assert.ok((await change('wild', '{}', WILD)).ok);
  await settings.until(`__companions.modes.now().until > ${soon + 25 * 60000}`);
  for (const win of pages) await win.until(`JSON.stringify(told) === '[["wild",false,true]]'`, `${win.label} hears of it once`);
});

test('snow asked for while Snow is off is there for once on every monitor, and goes with its mode', LIMIT, async t => {
  const snows = (win, wanted) => win.until(`JSON.stringify((({ kind, started }) => [kind, started])(${runtime}.inspect.inForce())) === '${JSON.stringify(wanted)}'`, `${win.label}: ${wanted}`);
  const { app, kept, settings, pages } = await start(t, { store: { mode: '{"mode":"ambient"}', weather: 'off' }, from: inForce });
  assert.equal(await ask(settings, 'snowNow'), false, 'not as long as the settings from before count');
  assert.deepEqual([kept.store['weather.once'], kept.store['weather.started']], [undefined, undefined]);
  await ask(settings, 'change', { was: { 'modes.taken': null }, now: { 'modes.taken': '1' } });
  assert.equal(await ask(settings, 'snowNow'), true);
  const started = Number(kept.store['weather.started']);
  assert.deepEqual(JSON.parse(kept.store['weather.once']), { started, mode: 'ambient' });
  for (const win of pages) await snows(win, ['snow', started]);
  assert.deepEqual([kept.store.weather, kept.store['weather.calm']], ['off', undefined], 'no switch is another');
  // A page that comes meanwhile has it, too.
  await pages[1].close();
  pages[1] = await app.openOverlay(1);
  await snows(pages[1], ['snow', started]);
  app.chooseMode('relaxed');
  for (const win of pages) await snows(win, ['off', started]);
  app.chooseMode('ambient');
  await everywhere(pages, 'ambient');
  await sleep(100);
  for (const win of pages) await snows(win, ['off', started]);
  assert.equal(kept.store['weather.once'], undefined);
  // And somebody stops it.
  assert.equal(await ask(settings, 'snowNow'), true);
  const again = Number(kept.store['weather.started']);
  for (const win of pages) await snows(win, ['snow', again]);
  assert.equal(await settings.evaluate(`${runtime}.commands.stopSnow()`), true);
  for (const win of pages) await win.until(`${runtime}.inspect.inForce().kind === 'off'`, `${win.label}: stopped`);
  assert.deepEqual(app.errors, []);
});

test('clicks in the menu reach both overlays and the store, and the menu follows the tray', LIMIT, async t => {
  const { app, kept, pages, settings } = await start(t, { cast: ['bit'], store: { weather: 'off' } });
  const control = name => `document.querySelector('[data-focus="${name}"]')`;
  const click = async name => {
    await settings.until('!!' + control(name));
    await settings.evaluate(control(name) + '.click()');
  };
  const marked = name => settings.until(control(name) + '?.getAttribute("aria-checked") === "true"', name + ' is on');
  await click('everyone');
  await marked('mode:lively');
  await click('mode:lively');
  await settings.until('__companions.modes.now().chosen');
  assert.equal(JSON.parse(kept.store.mode).mode, 'lively');
  await click('mode:ambient');
  await everywhere(pages, 'ambient');
  await marked('mode:ambient');
  await click('weather');
  await settings.evaluate(`[...document.querySelectorAll('.pop button')].find(button => button.textContent.includes('Often')).click()`);
  await settings.until('!!' + control('weather.fold'), 'every choice for snow');
  await click('event:pointer');
  for (const win of pages) await win.until(`${runtime}.inspect.inForce().kind === 'snow' && ${runtime}.getOptions().pointer.calm === 'on'`);
  assert.deepEqual([kept.store.weather, kept.store['weather.calm'], kept.store['weather.often'], kept.store['pointer.calm']], ['off', 'snow', 'often', 'on']);
  app.chooseMode('wild');
  await marked('mode:wild');
  await click('stay');
  await marked('stay');
  assert.equal(JSON.parse(kept.store.mode).until, undefined);
  await click('stay');
  await settings.until('!!document.querySelector("[data-line=countdown]")');
  app.wildIsOver();
  await marked('mode:ambient');
  await marked('event:pointer');
  await settings.until(control('weather') + '?.textContent.includes("Often")', 'the snow is as it was');
  await settings.evaluate('__companions.panel.choose("bit")');
  await click('tab:moves');
  await click('mode');
  await settings.evaluate(`[...document.querySelectorAll('.pop button')].find(button => button.querySelector('b').textContent === 'Still').click()`);
  for (const win of pages) await win.until(`${runtime}.inspect.modeOf("bit") === "still"`);
  assert.equal(kept.store['mode.bit'], 'still');
  assert.ok(await app.closeSettings());
  const again = await app.openSettings();
  await again.evaluate('__companions.panel.choose("bit")');
  await again.until('!!' + control('tab:moves'));
  await again.evaluate(control('tab:moves') + '.click()');
  await again.until(control('mode') + '?.textContent === "Still"');
  assert.deepEqual(app.errors, []);
});

test('with no screen mode in the app, the original settings are still offered', LIMIT, async t => {
  const { app } = await begin(t, { modes: false }), win = await app.openSettings();
  await win.evaluate('document.querySelector("[data-focus=everyone]").click()');
  await win.until('!!document.querySelector("[data-focus=level]") && !!document.querySelector("[data-focus=together]")');
  assert.equal(await win.evaluate('__companions.modes.now().mode'), null);
});
