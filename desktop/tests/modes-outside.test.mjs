// What the app's pages promise about the modes: whoever chooses one, wherever and however late the others hear of it, both monitors and
// the settings window have the same in the end; a companion's own mode; and snow and the play with the pointer in Ambient. The real pages
// against an app that answers as src-tauri does (fake-app.mjs), in a headless Chrome.   node --test desktop/tests/modes-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { writeMade } from '../../engine/made-file.js';
import { designOf, small } from '../../tools/lib/drawn-skins.mjs';
import { servePages, startApp } from './fake-app.mjs';

const server = await servePages(), browser = await launchBrowser(), json = JSON.stringify;
test.after(async () => { await browser.close(); server.close(); });
const LONG = { timeout: 120000 };
const AMBIENT = json({ mode: 'ambient' }), RELAXED = json({ mode: 'relaxed' });

// The app with Bit on one monitor and Clippy on the other, who do nothing by themselves, and its settings window.
// store: what was saved. lessMotion: the system asks for that. first: what is done with the app before its first page opens.
async function start(t, { store = {}, kept = { files: new Map(), store: { language: 'en', weather: 'off', ...store }, cast: ['bit', 'clippy'] }, lessMotion = false, first } = {}) {
  const app = await startApp({ browser, server, kept, frozen: true, modes: true });
  t.after(() => app.close());
  app.reducedMotion = lessMotion;
  app.cast.find(one => one.id === 'clippy').monitor = 1;
  first?.(app);
  const overlays = [await app.openOverlay(0), await app.openOverlay(1)], settings = await app.openSettings();
  return { app, kept, overlays, settings, pages: [...overlays, settings] };
}
async function soon(fits, what) {
  for (const end = Date.now() + 10000; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}
const clean = app => assert.deepEqual(app.errors, []);

// ---------- the screen's mode ----------
const four = ({ mode, until, back, chosen }) => ({ mode, until: until ?? null, back: back ?? null, chosen });
// What the app has.
const has = ({ kept: { store } }) => four({ ...JSON.parse(store.mode ?? '{"mode":"lively"}'), chosen: store.mode !== undefined });
const menu = (win, name, ...given) => win.evaluate(`__companions.modes.${name}(${given.map(one => json(one)).join(', ')})`);
const now = async win => four(await menu(win, 'now'));
const modeIn = win => win.evaluate('__companions.runtime.inspect.mode');
// Every page has what the app has.
async function agree({ app, pages, settings }, what = 'all pages agree') {
  const wanted = has(app);
  for (const win of pages) await win.until(`__companions.runtime.inspect.mode === '${wanted.mode}'`, `${what}: ${wanted.mode} in ${win.label}`);
  await soon(async () => json(await now(settings)) === json(wanted), `${what}: the menu says ${json(wanted)}`);
}
// Who asked to hear of changes: how often, and what the menu can read right then.
const listen = win => win.evaluate(`void (() => { globalThis.heard = []; globalThis.off = __companions.modes.on((...given) => heard.push([given.length, __companions.modes.now()])); })()`);
const heard = async win => (await win.evaluate('heard.splice(0)')).map(([given, state]) => [given, four(state)]);

// The page's answers wait until `release()`.
const HOLD_ANSWERS = `void (() => { const { answer } = bridge, held = []; bridge.answer = (...given) => { held.push(given); };
  globalThis.release = () => { bridge.answer = answer; for (const given of held) answer(...given); }; })()`;
// The events about the mode wait until `deliver(order)`, which lets those with these places come, in this order.
const HOLD_EVENTS = `void (() => { const { send } = bridge; globalThis.held = []; bridge.send = event => { if (event.type === 'mode') held.push(event); else send(event); };
  globalThis.deliver = order => { bridge.send = send; for (const place of order) send(held[place]); }; })()`;
// How many events about the mode have come.
const COUNT = `void (() => { const { send } = bridge; globalThis.came = 0; bridge.send = event => { send(event); if (event.type === 'mode') came++; }; })()`;

for (const [what, saved, wanted] of [
  ['nothing', undefined, { mode: 'lively', until: null, back: null, chosen: false }],
  ['Relaxed', RELAXED, { mode: 'relaxed', until: null, back: null, chosen: true }],
  ['Wild that stays', json({ mode: 'wild', back: 'ambient' }), { mode: 'wild', until: null, back: 'ambient', chosen: true }],
]) test(`with ${what} saved every page starts in the mode that counts`, LONG, async t => {
  const { app, pages, settings } = await start(t, { store: saved === undefined ? {} : { mode: saved } });
  assert.deepEqual(await Promise.all(pages.map(modeIn)), pages.map(() => wanted.mode));
  assert.deepEqual(await now(settings), wanted);
  assert.deepEqual(app.asked.filter(one => ['set_mode', 'stay_in_wild'].includes(one.command)), [], 'nobody chooses anything by itself');
  clean(app);
});

test('a choice in the window or the tray, staying in Wild and its end reach every page, and the menu hears of each once', LONG, async t => {
  const all = await start(t), { app, settings } = all;
  await listen(settings);
  const changes = async (does, what) => {
    await does();
    await agree(all, what);
    assert.deepEqual(await heard(settings), [[0, has(app)]], what);
  };
  await changes(async () => assert.equal(await menu(settings, 'set', 'ambient'), true), 'Ambient in the window');
  await changes(() => app.chooseMode('wild'), 'Wild in the tray');
  assert.equal(has(app).back, 'ambient');
  // Here only the end changes, or goes.
  await changes(async () => assert.equal(await menu(settings, 'stay', true), true), 'it stays');
  assert.equal(has(app).until, null);
  await changes(async () => assert.equal(await menu(settings, 'stay', false), true), 'it does not stay');
  assert.equal(typeof has(app).until, 'number');
  await changes(() => app.wildIsOver(), 'the end');
  assert.equal(has(app).mode, 'ambient');
  // The one that counts already: that is no change, and not refused either.
  assert.equal(await menu(settings, 'set', 'ambient'), true);
  assert.deepEqual(await heard(settings), []);
  // Nobody hears any more who doesn't want to.
  await settings.evaluate('void off()');
  app.chooseMode('relaxed');
  await agree(all, 'Relaxed in the tray');
  assert.deepEqual(await heard(settings), []);
  clean(app);
});

test('while nobody has chosen, less motion keeps them still, and Lively chosen ends that though the mode is the same', LONG, async t => {
  for (const chooses of ['tray', 'window']) {
    const all = await start(t, { lessMotion: true }), { app, overlays: [one, other], settings } = all;
    assert.deepEqual([await goesBy(one, 'bit'), await goesBy(other, 'clippy')], ['still', 'still']);
    assert.equal((await now(settings)).chosen, false);
    await listen(settings);
    if (chooses === 'tray') app.chooseMode('lively'); else assert.equal(await menu(settings, 'set', 'lively'), true);
    await goes(one, 'bit', 'lively');
    await goes(other, 'clippy', 'lively');
    await agree(all);
    assert.deepEqual(await heard(settings), [[0, { mode: 'lively', until: null, back: null, chosen: true }]], 'only that somebody has chosen is new');
    // A page that opens later knows it from the start.
    await one.close();
    assert.equal(await goesBy(await app.openOverlay(0), 'bit'), 'lively');
    clean(app);
  }
});

test('an answer that comes after a newer event does not bring the older mode back', LONG, async t => {
  const all = await start(t), { app, settings } = all;
  await settings.evaluate(HOLD_ANSWERS);
  await settings.evaluate(`void (globalThis.asked = __companions.modes.set('ambient'))`);
  await soon(() => has(app).mode === 'ambient', 'the app has taken it');
  app.chooseMode('relaxed');
  await settings.until(`__companions.modes.now().mode === 'relaxed'`, 'the newer event');
  await settings.evaluate('release()');
  assert.equal(await settings.evaluate('asked'), true, 'it was not refused');
  assert.equal((await now(settings)).mode, 'relaxed');
  await agree(all);
  clean(app);
});

test('an event that comes after a newer answer, and events in the wrong order, change nothing that is newer', LONG, async t => {
  const all = await start(t), { app, pages, settings } = all;
  for (const win of pages) await win.evaluate(HOLD_EVENTS);
  assert.equal(await menu(settings, 'set', 'ambient'), true);
  assert.equal((await now(settings)).mode, 'ambient', 'the answer is enough');
  app.chooseMode('relaxed');
  assert.equal(await menu(settings, 'set', 'wild'), true);
  assert.equal((await now(settings)).back, 'relaxed');
  for (const win of pages) {
    await win.until('held.length === 3', `the three events for ${win.label}`);
    await win.evaluate('deliver([2, 0, 1, 0])');
    assert.equal(await modeIn(win), 'wild', win.label);
  }
  await agree(all);
  clean(app);
});

test('a change between what a page starts with and its first event is not missed', LONG, async t => {
  // While each of the three pages is on its way to be there, another mode is chosen.
  const chosen = { 'overlay-0': 'ambient', 'overlay-1': 'relaxed', settings: 'wild' };
  const all = await start(t, { first: app => { app.attached = label => app.chooseMode(chosen[label]); } });
  assert.equal(has(all.app).mode, 'wild');
  await agree(all);
  clean(all.app);
});

test('a first choice of Lively between what a page starts with and its first event is not missed either', LONG, async t => {
  const { app, overlays: [one] } = await start(t, { lessMotion: true, first: app => { app.attached = () => { app.attached = null; app.chooseMode('lively'); }; } });
  await goes(one, 'bit', 'lively');
  clean(app);
});

test('a refused choice changes nothing on any page, and says so', LONG, async t => {
  const all = await start(t), { app, pages, settings } = all;
  await listen(settings);
  const refused = async (command, name, that) => {
    const before = has(app);
    if (command) app.fail[command] = 1;
    assert.equal(await menu(settings, name, that), false, `${name} ${that}`);
    assert.deepEqual(has(app), before);
    assert.deepEqual(await now(settings), before);
    assert.deepEqual(await Promise.all(pages.map(modeIn)), pages.map(() => before.mode));
    assert.deepEqual(await heard(settings), []);
  };
  await refused('set_mode', 'set', 'lively');               // nobody has chosen, still
  await refused('set_mode', 'set', 'wild');
  await refused(null, 'set', 'dreamy');
  await refused(null, 'stay', true);
  assert.equal(await menu(settings, 'set', 'wild'), true, 'the next one works');
  await agree(all);
  await heard(settings);
  await refused('stay_in_wild', 'stay', true);
  await refused('set_mode', 'set', 'ambient');
});

for (const late of [false, true]) test(`chosen in the tray and in the window at the same moment${late ? ', with events that come after the answers' : ''}: all agree in the end`, LONG, async t => {
  const all = await start(t), { app, pages, settings } = all, before = app.modeRev;
  app.eventsLate = late;
  for (const win of pages) await win.evaluate(COUNT);
  await settings.evaluate(`void (globalThis.answers = Promise.all([['set', 'wild'], ['stay', true], ['set', 'ambient'], ['set', 'wild'], ['set', 'relaxed'], ['set', 'wild']].map(([name, that]) => __companions.modes[name](that))))`);
  for (const mode of ['lively', 'wild', 'ambient', 'wild']) { app.chooseMode(mode); await sleep(0); }
  assert.ok((await settings.evaluate('answers')).every(answer => typeof answer === 'boolean'));
  for (const win of pages) await win.until(`came === ${app.modeRev - before}`, `every event has come to ${win.label}`);
  await agree(all);
  clean(app);
});

test('chosen while everybody is hidden, it counts when they are shown again', LONG, async t => {
  const all = await start(t), { app } = all;
  app.hide(true);
  app.chooseMode('ambient');
  app.chooseMode('relaxed');
  app.hide(false);
  await agree(all);
  clean(app);
});

// How the page tells its companions of another mode. (What becomes of what they are at then: tools/chosen-modes-outside.test.mjs.)
const TOLD = `void (() => { const { commands } = __companions.runtime, { setMode } = commands; globalThis.told = [];
  commands.setMode = (mode, how) => { told.push([mode, !!how?.gently]); return setMode(mode, how); }; })()`;
test('when Wild runs out by itself everybody may finish what they are at, and when a person chooses nobody may', LONG, async t => {
  const all = await start(t, { store: { mode: AMBIENT } }), { app, overlays } = all;
  for (const win of overlays) await win.evaluate(TOLD);
  for (const ends of [() => app.wildIsOver(), () => app.chooseMode('ambient')]) {
    app.chooseMode('wild');
    await agree(all);
    ends();
    await agree(all);
  }
  for (const win of overlays) assert.deepEqual(await win.evaluate('told'), [['wild', false], ['ambient', true], ['wild', false], ['ambient', false]], win.label);
  clean(app);
});

test('the levels from before count for nothing, Still and Background neither, for the screen or for one of them', LONG, async t => {
  const store = { mode: json({ mode: 'wild', back: 'lively' }), activity: 'background', 'companion.bit': json({ activity: 'still' }), 'companion.clippy': json({ activity: 'background' }) };
  const { app, kept, overlays: [one, other] } = await start(t, { store });
  assert.deepEqual([await goesBy(one, 'bit'), await goesBy(other, 'clippy')], ['wild', 'wild']);
  assert.deepEqual([kept.store.activity, kept.store['companion.bit']], [store.activity, store['companion.bit']], 'they stay saved');
  clean(app);
});

// ---------- a companion's own mode ----------
// What one goes by on that page: 'still' or a mode.
const goesBy = (win, id) => win.evaluate(`Promise.all([import('/engine/modes.js'), import('/engine/activity.js')]).then(([{ modeOf }, { keepsStill }]) => {
  const me = __companions.runtime.inspect.all[${json(id)}];
  return me ? (keepsStill(me) ? 'still' : modeOf(me)) : null;
})`);
const goes = (win, id, wanted) => soon(async () => await goesBy(win, id) === wanted, `${id} goes by ${wanted} in ${win.label}`);
const ownIn = (win, id) => win.evaluate(`__companions.runtime.inspect.modeOf(${json(id)})`);
const isOn = (win, id) => win.until(`__companions.runtime.inspect.cast.some(me => me.design.id === ${json(id)} && me.bbox)`, `${id} is on ${win.label}`);
// The app is asked for something by its settings window.
const ask = (win, command, args) => win.evaluate(`__TAURI__.core.invoke(${json(command)}, ${json(args)}).then(() => null)`);
const sent = (app, key) => app.asked.filter(one => one.command === 'store_set' && one.args.key === key).map(({ from, args }) => [from, args.value]);

test("a companion's own mode counts at once on every page, is saved, and goes back to everyone's", LONG, async t => {
  const { app, kept, overlays: [one, other], settings, pages } = await start(t, { store: { mode: RELAXED } });
  await listen(settings);
  assert.equal(await menu(settings, 'of', 'bit'), null);
  for (const that of ['ambient', 'relaxed', 'lively', 'still', null, 'ambient']) {
    assert.equal(await menu(settings, 'setOf', 'bit', that), true, String(that));
    assert.equal(await menu(settings, 'of', 'bit'), that);
    assert.equal(kept.store['mode.bit'], that ?? '', "'' is none: a page can take no key away");
    await goes(one, 'bit', that ?? 'relaxed');
    // Also on the monitor where it isn't: it can come over.
    for (const win of pages) await soon(async () => await ownIn(win, 'bit') === that, `${win.label} knows ${that}`);
    assert.ok((await heard(settings)).length > 0, `the menu hears of ${that}`);
  }
  assert.equal(await goesBy(other, 'clippy'), 'relaxed', 'the others go on as they were');
  // It holds when everyone gets another one, and Wild isn't louder than it.
  app.chooseMode('wild');
  await goes(other, 'clippy', 'wild');
  assert.equal(await goesBy(one, 'bit'), 'ambient');
  assert.deepEqual(sent(app, 'mode.bit').map(([from]) => from), Array(6).fill('settings'), 'nobody who hears of it saves it again');
  clean(app);
});

test("a companion's own mode that is refused goes back to what it was, on every page", LONG, async t => {
  const { app, kept, overlays: [one, other], settings, pages } = await start(t, { store: { mode: RELAXED, 'mode.clippy': 'ambient' } });
  app.fail.store_set = true;
  for (const [id, that, was] of [['bit', 'still', null], ['clippy', 'lively', 'ambient'], ['clippy', null, 'ambient'], ['zeus', 'ambient', null]]) {
    assert.equal(await menu(settings, 'setOf', id, that), false, `${id}: ${that}`);
    assert.equal(await menu(settings, 'of', id), was, id);
    assert.deepEqual(await Promise.all(pages.map(win => ownIn(win, id))), pages.map(() => was), id);
  }
  assert.deepEqual([await goesBy(one, 'bit'), await goesBy(other, 'clippy')], ['relaxed', 'ambient']);
  assert.deepEqual([kept.store['mode.bit'], kept.store['mode.clippy'], kept.store['mode.zeus']], [undefined, 'ambient', undefined]);
  app.fail.store_set = 0;
  assert.equal(await menu(settings, 'setOf', 'bit', 'still'), true, 'the next one works');
  await goes(one, 'bit', 'still');
});

test("Wild and words nobody knows are no companion's own mode", LONG, async t => {
  const { app, kept, settings, pages } = await start(t, { store: { mode: RELAXED, 'mode.bit': 'ambient' } });
  for (const that of ['wild', 'dreamy', 'normal']) {
    assert.equal(await menu(settings, 'setOf', 'bit', that), false, that);
    assert.equal(await menu(settings, 'of', 'bit'), 'ambient');
  }
  assert.deepEqual(await Promise.all(pages.map(win => ownIn(win, 'bit'))), pages.map(() => 'ambient'));
  assert.deepEqual([kept.store['mode.bit'], sent(app, 'mode.bit')], ['ambient', []]);
  assert.equal(app.errors.length, 3, 'the page says each of them in its log, and nothing else');
});

test('Wild or an unknown word that is saved for one counts as none, and stays saved', LONG, async t => {
  const { app, kept, overlays: [one, other], settings, pages } = await start(t, { store: { mode: AMBIENT, 'mode.bit': 'wild', 'mode.clippy': 'dreamy' } });
  for (const id of ['bit', 'clippy']) {
    assert.equal(await menu(settings, 'of', id), null, id);
    assert.deepEqual(await Promise.all(pages.map(win => ownIn(win, id))), [null, null, null], id);
  }
  assert.deepEqual([await goesBy(one, 'bit'), await goesBy(other, 'clippy')], ['ambient', 'ambient']);
  assert.deepEqual([kept.store['mode.bit'], kept.store['mode.clippy']], ['wild', 'dreamy']);
  // The same when a page hears of such a word later: what was there before is over.
  assert.equal(await menu(settings, 'setOf', 'bit', 'still'), true);
  await goes(one, 'bit', 'still');
  one.send({ type: 'stored', key: 'mode.bit', value: 'wild' });
  await goes(one, 'bit', 'ambient');
  assert.equal(await ownIn(one, 'bit'), null);
  clean(app);
});

test("one that isn't here yet comes with its own mode, chosen now or the last time", LONG, async t => {
  const { app, overlays: [win], settings } = await start(t, { store: { mode: RELAXED, 'mode.ghost': 'still' } });
  assert.equal(await menu(settings, 'setOf', 'zeus', 'ambient'), true);
  assert.deepEqual([await menu(settings, 'of', 'zeus'), await menu(settings, 'of', 'ghost')], ['ambient', 'still']);
  for (const [id, own] of [['zeus', 'ambient'], ['ghost', 'still'], ['chrome', null]]) {
    await ask(settings, 'set_on_screen', { id, on: true });
    await isOn(win, id);
    assert.deepEqual([await ownIn(win, id), await goesBy(win, id)], [own, own ?? 'relaxed'], id);
  }
  clean(app);
});

const MINE = 'my-000000000001', source = small(), PEBBLE = writeMade({ design: { ...designOf(source, 'Pebble'), id: MINE }, source });
test('one that somebody made has its own mode after a start, and when it was deleted and is brought back', LONG, async t => {
  const kept = { files: new Map([[MINE, PEBBLE]]), store: { language: 'en', weather: 'off', mode: RELAXED }, cast: ['bit', 'clippy', MINE] };
  {
    const { app, overlays: [win], settings } = await start(t, { kept });
    await isOn(win, MINE);
    assert.equal(await menu(settings, 'setOf', MINE, 'ambient'), true);
    await goes(win, MINE, 'ambient');
    clean(app);
    await app.close();
  }
  const { app, overlays: [win], settings, pages } = await start(t, { kept });
  await isOn(win, MINE);
  assert.equal(await goesBy(win, MINE), 'ambient', 'from the start');
  await ask(settings, 'made_delete', { id: MINE, on: app.revs.get(MINE) });
  for (const one of pages) await one.until(`!__companions.runtime.inspect.all[${json(MINE)}]`, `it is gone from ${one.label}`);
  assert.equal(kept.store[`mode.${MINE}`], 'ambient', 'it stays saved');
  app.chooseMode('lively');
  await ask(settings, 'made_restore', { id: MINE, on: app.revs.get(MINE) });
  await isOn(win, MINE);
  assert.deepEqual([await goesBy(win, MINE), await goesBy(win, 'bit'), await menu(settings, 'of', MINE)], ['ambient', 'lively', 'ambient']);
  clean(app);
});

// ---------- snow, and the play with the pointer, in Ambient ----------
const weatherIn = win => win.evaluate('__companions.runtime.getOptions().weather'), inForce = win => win.evaluate('__companions.runtime.inspect.inForce()');
const pointerIn = win => win.evaluate('__companions.runtime.getOptions().pointer.calm');
// As the menu chooses something: false when the app doesn't take it.
const choose = (win, options) => win.evaluate(`Promise.resolve(__companions.store.confirm(() => { __companions.runtime.setOptions(${json(options)}); })).then(done => done !== false)`);
// (Nobody has ever chosen whether it snows.)
const noChoice = mode => ({ files: new Map(), store: { language: 'en', mode }, cast: ['bit', 'clippy'] });

test('snow in Ambient is a choice of its own: it reaches every page with its time, and the other modes keep theirs', LONG, async t => {
  const all = await start(t, { kept: noChoice(AMBIENT) }), { app, kept, pages, settings } = all;
  const everywhere = async (kind, what) => { for (const win of pages) await soon(async () => (await inForce(win)).kind === kind, `${what}: ${kind} in ${win.label}`); };
  await everywhere('off', 'until somebody chooses');
  assert.equal(await choose(settings, { weather: { calm: 'snow' } }), true);
  await everywhere('snow', 'chosen');
  const { started, calm } = await weatherIn(settings);
  assert.equal(calm, 'snow');
  for (const win of pages) assert.equal((await inForce(win)).started, started, `one time for ${win.label}`);
  assert.deepEqual([kept.store['weather.calm'], kept.store.weather], ['snow', undefined], 'the switch of the other modes is as it was');
  assert.equal(await choose(settings, { weather: { calm: 'off' } }), true);
  await everywhere('off', 'switched off');
  app.chooseMode('lively');
  await agree(all);
  await everywhere('snow', 'in Lively it snows by itself');
  assert.deepEqual(app.asked.filter(one => one.command === 'store_set' && one.args.key.startsWith('weather') && one.from !== 'settings'), [], 'who hears of it saves nothing');
  clean(app);
});

test('a refused choice of snow goes back to no choice, and not to a snow that is switched off', LONG, async t => {
  for (const [mode, changes] of [[AMBIENT, [{ calm: 'snow' }]], [json({ mode: 'lively' }), [{ kind: 'off' }, { often: 'often' }, { calm: 'snow' }]]]) {
    const { app, kept, pages, settings } = await start(t, { kept: noChoice(mode) });
    const state = () => Promise.all(pages.map(async win => [await weatherIn(win), await inForce(win)])), before = await state();
    assert.equal(before[2][1].kind, mode === AMBIENT ? 'off' : 'snow');
    app.fail.store_set = true;
    for (const weather of changes) {
      assert.equal(await choose(settings, { weather }), false, json(weather));
      assert.deepEqual(await state(), before, `refused: ${json(weather)}`);
    }
    assert.deepEqual(Object.keys(kept.store).filter(key => key.startsWith('weather')), []);
  }
});

test('a refused change of the snow in Ambient goes back to what was saved', LONG, async t => {
  const kept = noChoice(AMBIENT);
  Object.assign(kept.store, { 'weather.calm': 'snow', 'weather.started': '1234' });
  const { app, pages, settings } = await start(t, { kept });
  const state = () => Promise.all(pages.map(async win => { const { kind, started } = await inForce(win); return [kind, started, (await weatherIn(win)).calm]; })), before = await state();
  assert.deepEqual(before, pages.map(() => ['snow', 1234, 'snow']), 'as it was the last time');
  app.fail.store_set = true;
  assert.equal(await choose(settings, { weather: { calm: 'off' } }), false);
  assert.deepEqual(await state(), before);
  assert.deepEqual([kept.store['weather.calm'], kept.store['weather.started']], ['snow', '1234']);
});

test('the play with the pointer in Ambient, chosen in the window or heard from another page, is the same everywhere and saved once', LONG, async t => {
  const { app, kept, overlays: [one], settings, pages } = await start(t, { store: { mode: AMBIENT } });
  const everywhere = async wanted => { for (const win of pages) await soon(async () => await pointerIn(win) === wanted, `'${wanted}' in ${win.label}`); };
  await everywhere('');
  assert.equal(await choose(settings, { pointer: { calm: 'on' } }), true);
  await everywhere('on');
  assert.equal(await choose(one, { pointer: { calm: 'off' } }), true);
  await everywhere('off');
  assert.equal(await choose(settings, { pointer: { calm: '' } }), true);
  await everywhere('');
  assert.equal(kept.store['pointer.calm'], '');
  assert.deepEqual(sent(app, 'pointer.calm'), [['settings', 'on'], ['overlay-0', 'off'], ['settings', '']]);
  clean(app);
});

test('a refused choice of the play with the pointer goes back to no choice, or to what was saved', LONG, async t => {
  for (const was of ['', 'on']) {
    const { app, kept, settings, pages } = await start(t, { store: { mode: AMBIENT, ...(was && { 'pointer.calm': was }) } });
    app.fail.store_set = true;
    for (const calm of ['on', 'off', ''].filter(one => one !== was)) {
      assert.equal(await choose(settings, { pointer: { calm } }), false, `'${calm}'`);
      assert.deepEqual(await Promise.all(pages.map(pointerIn)), pages.map(() => was), `refused: '${calm}'`);
    }
    assert.equal(kept.store['pointer.calm'], was || undefined);
  }
});
