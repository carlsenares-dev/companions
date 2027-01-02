// Every page's view of the settings store (app/store.js): the size it starts at, whose click opens
// the settings window, "Also in full screen", and where companions go.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, CLICK_OPENS, KEYS, DEFAULT_SIZE, PLACES, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN } from '../app/store.js';
import { lessFlashing } from '../../engine/less-flashing.js';
import { createStorage } from '../../runtime/storage.js';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function store(values = {}) {
  const sent = [];
  const s = createStore({ values, send: async (key, value) => { sent.push([key, value]); }, clickOpensByDefault: ['clawd'] });
  return { s, sent };
}

test('the size is 3 until one is chosen, and a saved size stays', () => {
  assert.equal(DEFAULT_SIZE, 3);
  assert.equal(store().s.saved().size, 3);
  assert.equal(store({ [KEYS.size]: '5' }).s.saved().size, 5, 'a saved size wins');
  assert.equal(store({ [KEYS.size]: 'big' }).s.saved().size, 3, 'a broken one falls back');
});

test('window choices are independent of old contents choices, including for apps no longer seen', async () => {
  const off = 'desktop.apps.windowsOff', master = 'desktop.places.windows';
  const { s, sent } = store({ [APPS_OFF]: '["mail"]', [off]: '[null, " Notes ", 7, ""]', [master]: 'no' });
  assert.equal(PLACES.windows, master);
  assert.equal(s.placeOn('windows'), true);
  assert.deepEqual(s.apps().map(a => [a.app, a.window, a.on]), [['mail', true, false], ['notes', false, true]]);
  assert.equal(store({ [off]: '{bad' }).s.windowOn('Notes'), true);
  assert.equal(store().s.windowOn('New'), true);
  await s.allSent();
  assert.deepEqual(sent, []);
  s.setWindowOn(' MAIL ', false);
  s.setPlace('windows', false);
  await s.allSent();
  assert.deepEqual(sent, [[off, '["notes","mail"]'], [master, 'false']]);
  s.setWindowOn('NOTES', true);
  assert.deepEqual([s.windowOn('notes'), s.windowOn('Mail'), s.placeOn('windows'), s.appOn('mail')], [true, false, false, false]);
});

test('somebody who had paused everyone: with a menu that has no button for that they are alive, and what was saved stays', async () => {
  const PAUSED = { 'desktop.alive': 'false' };
  // A page as it is with this menu: its runtime with what it can be told, which hears everything that is changed.
  function page(values, more) {
    const sent = [], told = [], hears = [], s = createStore({ values, send: async (key, value) => { sent.push([key, value]); }, ...more });
    let now = s.saved();
    const runtime = { getOptions: () => now, getCompanions: () => [], on: (type, hear) => { hears.push(hear); return () => {}; },
      setOptions(next) { told.push(next); now = { ...now, ...next }; for (const hear of hears) hear({ type: 'options' }); } };
    s.bind(runtime);
    return { s, sent, told, runtime };
  }
  const now = page(PAUSED, {});
  assert.equal(now.s.saved().alive, true);
  now.s.apply('desktop.alive', 'true'); now.s.apply('desktop.alive', 'false');  // (from another page: nothing to hear)
  now.runtime.setOptions({ alive: false }); now.runtime.setOptions({ alive: true });
  now.runtime.setOptions({ size: 5 });
  await settle();
  assert.deepEqual([now.told, now.sent, now.s.get('desktop.alive')], [[{ alive: false }, { alive: true }, { size: 5 }], [[KEYS.size, '5']], 'false'], 'it is neither told nor written');
  assert.equal(createStore({ values: { 'desktop.alive': 'true' }, send: async () => {}, frozen: true }).saved().alive, false);
});

test('until switched, a click opens the settings only for the companions of the first start', () => {
  const { s } = store();
  assert.equal(s.opensSettings('clawd'), true);
  assert.equal(s.opensSettings('chrome'), false);
  assert.equal(s.opensSettings('__proto__'), false);
  assert.equal(createStore({ send: async () => {} }).opensSettings('clawd'), false, 'no default list: off for everyone');
});

test("switching it is saved under the companion's own key and sent once", async () => {
  const { s, sent } = store();
  s.setOpensSettings('chrome', true);
  s.setOpensSettings('clawd', false);
  s.setOpensSettings('clawd', false);
  assert.equal(s.opensSettings('chrome'), true);
  assert.equal(s.opensSettings('clawd'), false);
  await settle();
  assert.deepEqual(sent, [[CLICK_OPENS + 'chrome', 'true'], [CLICK_OPENS + 'clawd', 'false']]);
});

test('a closing window knows when every change has gone, the waiting ones too', async () => {
  const sent = [], answers = [], problems = [];
  const s = createStore({ report: e => problems.push(e.message),
    send: (key, value) => { sent.push([key, value]); return new Promise((ok, fail) => answers.push({ ok, fail })); } });
  let gone = false;
  await s.allSent();                                       // nothing on its way: at once
  s.set('activity', 'calm');
  s.set('activity', 'lively');                             // waits for the one before it
  s.set('activity', 'still');                              // (only the latest does)
  s.set('language', 'de');
  s.allSent().then(() => { gone = true; });
  await settle();
  assert.deepEqual(sent, [['activity', 'calm'], ['language', 'de']]);
  answers[1].fail(new Error('refused'));                   // a refused one is over too
  answers[0].ok();
  await settle();
  assert.deepEqual(sent.at(-1), ['activity', 'still']);
  assert.equal(gone, false, 'the last one is still on its way');
  answers[2].ok();
  await settle();
  assert.equal(gone, true);
  assert.deepEqual(problems, ['refused']);
  await s.allSent();
});

test("what another page saved meanwhile isn't undone by a change that still waited here", async () => {
  const sent = [], answers = [];
  const s = createStore({ send: (key, value) => { sent.push([key, value]); return new Promise(ok => answers.push(ok)); } });
  s.set('activity', 'calm');
  s.set('activity', 'lively');                             // waits for the one before it
  await settle();
  s.apply('activity', 'still');
  let gone = false;
  s.allSent().then(() => { gone = true; });
  answers[0]();
  await settle();
  assert.deepEqual([sent, s.get('activity'), gone], [[['activity', 'calm']], 'still', true]);
  s.set('activity', 'lively');
  await settle();
  assert.deepEqual(sent.at(-1), ['activity', 'lively'], 'a later one goes');
});

test('it knows which settings the app did not take, until their next change goes through', async () => {
  let works = false;
  const s = createStore({ report() {}, send: async () => { if (!works) throw new Error('refused'); } });
  s.set('activity', 'calm');
  s.set('language', 'de');
  assert.deepEqual((await s.allSent()).sort(), ['activity', 'language']);
  assert.deepEqual((await s.allSent()).sort(), ['activity', 'language'], 'asked again, with nothing on its way');
  works = true;
  s.set('activity', 'still');
  assert.deepEqual(await s.allSent(), ['language']);
  s.set('language', 'fr');
  assert.deepEqual(await s.allSent(), []);
});

// The app with two pages: it keeps what it takes and tells the other page, if that is something new (src-tauri/src/settings.rs).
// `refuses(key, value)` says what it doesn't take.
function app() {
  const kept = new Map(), sent = [], heard = [[], []], it = { kept, sent, heard, refuses: () => false };
  it.pages = [0, 1].map(which => createStore({ report() {}, send: async (key, value) => {
    sent.push([which, key, value]);
    await settle();
    if (it.refuses(key, value)) throw new Error('refused');
    if (kept.get(key) === value) return;
    kept.set(key, value);
    heard[1 - which].push([key, value]);
    it.pages[1 - which].apply(key, value);
  } }));
  return it;
}
const FOX = 'companion.fox', CAT = 'companion.cat';

test('the runtime hears which choice was not saved, once it was answered', async () => {
  const it = app(), [page] = it.pages, storage = createStorage(page.storage);   // (what the runtime asks: isSaved)
  assert.deepEqual(await storage.unsaved(), []);
  it.refuses = key => key === FOX;
  storage.set(FOX, 'red');
  storage.set(CAT, 'blue');
  assert.deepEqual(await storage.unsaved(), [FOX], 'one refused, another saved');
  assert.deepEqual([storage.get(FOX), storage.get(CAT)], ['red', 'blue'], 'both are on screen');
  assert.deepEqual([[...it.kept], it.heard], [[[CAT, 'blue']], [[], [[CAT, 'blue']]]], 'the other window hears only of what was saved');
  assert.deepEqual(await it.pages[1].storage.unsaved(), [], 'and has nothing that is not');
});

test('the same choice once more is sent again after the app did not take it, and only then', async () => {
  const it = app(), [page] = it.pages;
  it.refuses = () => true;
  page.set(FOX, 'red');
  page.set(FOX, 'red');
  assert.deepEqual([await page.storage.unsaved(), it.sent.length], [[FOX], 1], 'not while the first one is on its way');
  page.set(FOX, 'red');
  assert.deepEqual([await page.storage.unsaved(), it.sent.length], [[FOX], 2], 'refused again');
  it.refuses = () => false;
  page.set(FOX, 'red');
  page.set(FOX, 'red');
  assert.deepEqual([await page.storage.unsaved(), it.sent.length, it.heard[1]], [[], 3, [[FOX, 'red']]]);
  page.set(FOX, 'red');
  assert.deepEqual([await page.storage.unsaved(), it.sent.length], [[], 3], 'it is saved');
});

test('taken back after it was refused, and refused after something else was chosen: the last one counts', async () => {
  const it = app(), [page] = it.pages;
  page.set(FOX, 'grey');
  await page.allSent();
  it.refuses = (key, value) => value === 'red';
  page.set(FOX, 'red');
  assert.deepEqual(await page.storage.unsaved(), [FOX]);
  page.set(FOX, 'grey');                                    // (as the app has it already)
  assert.deepEqual([await page.storage.unsaved(), it.kept.get(FOX)], [[], 'grey']);
  page.set(FOX, 'red');
  page.set(FOX, 'blue');                                    // before the answer to the red one
  assert.deepEqual([await page.storage.unsaved(), it.kept.get(FOX)], [[], 'blue']);
  // The same with the one that was refused chosen again behind it.
  page.set(FOX, 'red');
  page.set(FOX, 'green');
  page.set(FOX, 'red');
  assert.deepEqual([await page.storage.unsaved(), it.kept.get(FOX), page.get(FOX)], [[FOX], 'blue', 'red']);
});

test('what another window saves takes the place of what was refused here: then nothing is unsaved', async () => {
  for (const theirs of ['blue', 'red']) {
    const it = app(), [page, other] = it.pages;
    it.refuses = () => true;
    page.set(FOX, 'red');
    assert.deepEqual(await page.storage.unsaved(), [FOX]);
    it.refuses = () => false;
    other.set(FOX, theirs);
    await other.allSent();
    assert.deepEqual([page.get(FOX), await page.storage.unsaved(), it.sent.length], [theirs, [], 2], theirs);
  }
  // It comes while the answer is still on its way.
  const it = app(), [page] = it.pages;
  it.refuses = () => true;
  page.set(FOX, 'red');
  page.apply(FOX, 'blue');
  assert.deepEqual([page.get(FOX), await page.storage.unsaved(), it.sent.length], ['blue', [], 1]);
});

test('a choice that was refused and taken back is what the app has, also when it has it in other words or not at all: nothing is unsaved', async () => {
  for (const before of [undefined, '{"skin":"grey"}', '{"skin":"grey","plays":{}}']) {
    const sent = [], page = createStore({ values: before ? { [FOX]: before } : {}, report() {}, send: async (key, value) => { sent.push(value); throw new Error('refused'); } });
    // The runtime knows how it would write these settings now.
    let skin = 'grey', heard;
    const choose = to => { skin = to; page.set(FOX, JSON.stringify({ skin, plays: {} })); };
    page.bind({ getOptions: () => ({}), getCompanions: () => ['fox', 'cat'], isReady: id => id === 'fox', companionText: () => JSON.stringify({ skin, plays: {} }), on(what, fn) { heard = fn; } });
    choose('red');
    assert.deepEqual([page.underWay(), page.refused()], [[FOX], []], 'on its way');
    assert.deepEqual(await page.storage.unsaved(), [FOX], 'whoever chose it hears that it was refused');
    assert.deepEqual([page.underWay(), page.refused()], [[], [FOX]]);
    choose('grey');
    assert.deepEqual([await page.storage.unsaved(), sent.length], [[], 2], String(before));
    // While one is refused, another companion comes: that says nothing of this one.
    choose('red');
    heard({ type: 'designs', how: 'added', id: 'fox' });
    assert.deepEqual(await page.storage.unsaved(), [FOX]);
  }
});

test('a page knows right now what is on its way: each change once, also one that waits for the one before it', async () => {
  const s = createStore({ report() {}, send: () => new Promise(() => {}) });
  s.set(FOX, 'red');
  s.set(FOX, 'blue');
  s.set(FOX, 'green');
  s.set('activity', 'calm');
  assert.deepEqual(s.underWay().sort(), ['activity', FOX, FOX]);
});

test("the weather's settings go to the app one after the other, the kind last", async () => {
  const sent = [], answers = [], problems = [];
  const s = createStore({ report: e => problems.push(e.message),
    send: (key, value) => { sent.push([key, value]); return new Promise((ok, fail) => answers.push({ ok, fail })); } });
  const next = async (how = 'ok') => { answers.shift()[how](new Error('refused')); await settle(); return sent.splice(0); };
  s.set('weather.started', '1'); s.set('weather', 'snow');
  s.set('activity', 'calm');
  await settle();
  assert.deepEqual(sent.splice(0), [['weather.started', '1'], ['activity', 'calm']], 'the others do not wait for it');
  s.set('weather', 'off');
  s.set('weather', 'snow'); s.set('weather.calm', 'snow'); s.set('weather.overFull', 'true'); s.set('weather.bottom', 'true'); s.set('weather.balls', 'false'); s.set('weather.piles', 'fast'); s.set('weather.often', 'often'); s.set('weather.started', '2');   // off and on again meanwhile
  let gone = false;
  s.allSent().then(() => { gone = true; });
  assert.deepEqual(await next(), [['weather.started', '2']]);
  assert.deepEqual(await next(), [], "(that was the activity's answer)");
  assert.deepEqual(await next('fail'), [['weather.often', 'often']], 'one the app refuses holds up nobody');
  assert.deepEqual(await next(), [['weather.piles', 'fast']]);
  assert.deepEqual(await next(), [['weather.balls', 'false']]);
  assert.deepEqual(await next(), [['weather.bottom', 'true']]);
  assert.deepEqual(await next(), [['weather.overFull', 'true']]);
  assert.deepEqual(await next(), [['weather.calm', 'snow']]);
  assert.deepEqual(await next(), [['weather', 'snow']]);
  assert.equal(gone, false);
  await next();
  assert.equal(gone, true);
  assert.deepEqual(problems, ['refused']);
});

test('the same value again is sent only when the app did not take it', async () => {
  let refuse = true;
  const sent = [], s = createStore({ report() {}, send: async (key, value) => { sent.push([key, value]); if (refuse) throw new Error('refused'); } });
  const thrown = async () => { s.storage.set('weather.hinted', 'true'); s.storage.set('weather.hinted', 'true'); await settle(); return sent.splice(0).length; };
  assert.equal(await thrown(), 1);
  assert.equal(s.get('weather.hinted'), 'true', 'kept here');
  refuse = false;
  assert.equal(await thrown(), 1);
  assert.equal(await thrown(), 0);
  assert.deepEqual(await s.allSent(), []);
});

test('weather from another page reaches the runtime as stored, always with its time, and is never sent back', async () => {
  const { s, sent } = store({ 'weather.often': 'rarely' });
  const told = [];
  s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, readWeather: next => told.push(next) });
  s.apply('weather', 'snow');
  s.apply('weather.started', '1234');
  s.apply('weather.started', '1234');
  s.apply('weather.more', '1234:2');
  s.apply('weather.often', 'often');
  s.apply('weather.piles', 'fast');
  s.apply('weather.balls', 'false');
  s.apply('weather.atYou', 'small');
  s.apply('weather.bottom', 'true');
  s.apply('weather.overFull', 'true');
  s.apply('weather.started', '1234:2345');
  s.apply('weather', 'off');
  s.apply('weather.calm', 'snow');
  s.apply('weather.calm', '');
  assert.deepEqual(told, [
    { kind: 'snow', often: 'rarely', started: '0', more: undefined, piles: undefined, balls: undefined, atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'rarely', started: '1234', more: undefined, piles: undefined, balls: undefined, atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'rarely', started: '1234', more: '1234:2', piles: undefined, balls: undefined, atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: undefined, balls: undefined, atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: 'fast', balls: undefined, atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: 'fast', balls: 'false', atYou: undefined, bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: undefined, overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: undefined, calm: '' },
    { kind: 'snow', often: 'often', started: '1234', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: 'true', calm: '' },
    { kind: 'snow', often: 'often', started: '1234:2345', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: 'true', calm: '' },
    { kind: 'off', often: 'often', started: '1234:2345', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: 'true', calm: '' },
    { kind: 'off', often: 'often', started: '1234:2345', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: 'true', calm: 'snow' },
    { kind: 'off', often: 'often', started: '1234:2345', more: '1234:2', piles: 'fast', balls: 'false', atYou: 'small', bottom: 'true', overFull: 'true', calm: '' },
  ]);
  await settle();
  assert.deepEqual(sent, []);
});

test('snow for once comes from the app alone, and the runtime has it before the time of its shower', async () => {
  const text = JSON.stringify({ started: 1234, mode: 'ambient' }), next = JSON.stringify({ started: 2345, mode: 'relaxed' });
  for (const modesInForce of [true, false]) {
    const sent = [], told = [], values = { 'weather.once': text, 'weather.started': '1234' };
    const s = createStore({ values, send: async (...one) => { sent.push(one); }, modesInForce });
    assert.equal(s.storage.get('weather.once'), modesInForce ? text : null, 'at the start, as the runtime asks for it');
    s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, readWeather: given => told.push(['once' in given ? given.once : 'none', given.started]) });
    s.apply('weather.once', next);
    s.apply('weather.started', '2345');
    s.apply('weather.once', '');
    // Not in force, a later version can have left it: no page reads it, and nothing is done to it.
    assert.deepEqual(told, modesInForce ? [[next, '1234'], [next, '2345'], ['', '2345']] : [['none', '2345']]);
    await settle();
    assert.deepEqual(sent, []);
  }
});

test('until somebody chose, a refused change of the snow or of the play with the pointer goes back to no choice', async () => {
  const told = [], s = createStore({ report() {}, send: async () => { throw new Error('refused'); } });
  s.bind({ getOptions: () => ({ weather: { kind: 'off', often: 'sometimes' } }), getCompanions: () => [], on() {}, readWeather: ({ kind, often, calm }) => told.push({ kind, often, calm }), readPointer: next => told.push(next) });
  for (const [key, value, back] of [['weather', 'snow', { kind: '', often: undefined, calm: '' }], ['weather.often', 'often', { kind: '', often: '', calm: '' }],
    ['weather.calm', 'snow', { kind: '', often: '', calm: '' }], ['pointer.calm', 'on', { calm: '' }]]) {
    assert.equal(await s.confirm(() => s.set(key, value)), false);
    assert.deepEqual([s.get(key), told.splice(0), s.refused()], ['', [back], []], key);
  }
  // (What was saved before is what it goes back to, also a word nobody here knows.)
  const later = createStore({ values: { 'weather.calm': 'mist' }, report() {}, send: async () => { throw new Error('refused'); } });
  later.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, readWeather: ({ calm }) => told.push(calm) });
  await later.confirm(() => later.set('weather.calm', 'off'));
  assert.deepEqual([later.get('weather.calm'), told], ['mist', ['mist']]);
});

test('the play with the pointer in Ambient, chosen on another page, reaches the runtime, and is never sent back', async () => {
  const { s, sent } = store(), told = [];
  s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, readPointer: next => { told.push(next); s.set('pointer.calm', next.calm); } });
  for (const value of ['on', 'on', 'off', '']) s.apply('pointer.calm', value);
  assert.deepEqual(told, [{ calm: 'on' }, { calm: 'off' }, { calm: '' }]);
  await settle();
  assert.deepEqual(sent, []);
  // (A runtime without a mode has no such choice.)
  const plain = store().s;
  plain.bind({ getOptions: () => ({}), getCompanions: () => [], on() {} });
  plain.apply('pointer.calm', 'on');
  assert.equal(plain.get('pointer.calm'), 'on');
});

// ---------- a companion's own mode ----------
const MODE = { 'mode.fox': 'ambient', 'mode.cat': 'still', 'mode.owl': '', 'mode.bat': 'wild', 'mode.ant': 'dreamy', mode: '{"mode":"wild"}' };
// (What the runtime is told of them, and who has asked to hear.)
function modesTold(s) {
  const told = [], heard = [];
  s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, commands: { setModeOf: (id, mode) => { told.push([id, mode]); return true; } } });
  const stop = s.onOwnMode(id => heard.push(id));
  return { told, heard, stop };
}

test('the own modes there are: any other word counts as none, Wild too, and stays saved', () => {
  const { s } = store(MODE);
  assert.deepEqual(['fox', 'cat', 'owl', 'bat', 'ant', 'nobody'].map(s.ownMode), ['ambient', 'still', null, null, null, null]);
  assert.deepEqual(s.looks(), { fox: { mode: 'ambient' }, cat: { mode: 'still' } });
  assert.deepEqual([s.get('mode.bat'), s.get('mode.ant')], ['wild', 'dreamy']);
  assert.deepEqual(store().s.looks(), {});
});

test('an own mode is saved under its key, "" for the screen’s, and the runtime hears of each change once', async () => {
  const { s, sent } = store(MODE), { told, heard, stop } = modesTold(s);
  s.setOwnMode('fox', 'relaxed');
  s.setOwnMode('fox', 'relaxed');
  s.setOwnMode('cat', null);
  s.setOwnMode('bat', null);                                   // (it had none that counts)
  s.setOwnMode('my-000000000001', 'still');
  await s.allSent();
  assert.deepEqual(sent, [['mode.fox', 'relaxed'], ['mode.cat', ''], ['mode.bat', ''], ['mode.my-000000000001', 'still']]);
  assert.deepEqual([told, heard], [[['fox', 'relaxed'], ['cat', null], ['my-000000000001', 'still']], ['fox', 'cat', 'my-000000000001']]);
  for (const bad of ['wild', 'dreamy', '', undefined]) assert.throws(() => s.setOwnMode('fox', bad), /no mode/, String(bad));
  assert.equal(s.ownMode('fox'), 'relaxed');
  stop();
  s.setOwnMode('fox', null);
  assert.equal(heard.length, 3);
});

test('an own mode from another page counts here, and is never sent back', async () => {
  const { s, sent } = store(MODE), { told, heard } = modesTold(s);
  for (const [id, mode] of [['fox', 'lively'], ['fox', 'lively'], ['cat', 'wild'], ['ant', '']]) s.apply(`mode.${id}`, mode);
  assert.deepEqual(told, [['fox', 'lively'], ['cat', null], ['ant', null]]);
  assert.deepEqual(heard, ['fox', 'cat', 'ant']);
  await settle();
  assert.deepEqual(sent, []);
});

test('an own mode the app does not take goes back to what it was', async () => {
  const s = createStore({ values: MODE, report() {}, send: async () => { throw new Error('refused'); } }), { told } = modesTold(s);
  for (const [id, was] of [['fox', 'ambient'], ['nobody', null], ['bat', null]]) {
    assert.equal(await s.confirm(() => s.setOwnMode(id, 'relaxed')), false, id);
    assert.equal(s.ownMode(id), was, id);
    assert.deepEqual(told.splice(0), [[id, 'relaxed'], [id, was]], id);
  }
  assert.equal(s.get('mode.bat'), 'wild');
  assert.deepEqual(s.refused(), []);
});

test('what is saved for the modes reaches the runtime in one place, at the start and with each newer number, and only while it counts', async () => {
  const taken = { 'modes.taken': '1' }, ambient = { ...taken, 'modes.ambient': '{"on":{"snow":true}}', 'modes.of.bit': '{"wild":{"idle:juggle":true}}', 'modes.wild': '{ half a fi' };
  function page(more) {
    const sent = [], got = [], s = createStore({ send: async (key, value) => { sent.push([key, value]); }, ...more });
    const runtime = { getOptions: () => ({}), getCompanions: () => [], on: () => () => {}, setModes: saved => { got.push(saved); } };
    s.bind(runtime);
    return { s, sent, got };
  }
  const page1 = page({ savedModes: { is: ambient, rev: 4 }, modesInForce: true });
  assert.deepEqual(page1.got, [{ ambient: { on: { snow: true } }, all: {}, of: { bit: { wild: { 'idle:juggle': true } } } }]);
  assert.deepEqual(page1.s.savedModes(), { is: ambient, rev: 4 }, 'what cannot be read is kept all the same');
  for (const rev of [0, 3, 4, undefined]) assert.equal(page1.s.hearModes({ is: {}, rev }), false, `${rev}`);
  assert.deepEqual([page1.got.length, page1.s.savedModes().rev], [1, 4]);
  assert.equal(page1.s.hearModes({ is: taken, rev: 6 }), true);
  assert.deepEqual([page1.got.at(-1), page1.s.savedModes()], [{ all: {}, of: {} }, { is: taken, rev: 6 }]);
  // Before the settings from before are taken over, or where it isn't in force: kept, and nobody goes by it.
  const before = page({ savedModes: { is: { 'modes.wild': '{}' }, rev: 0 }, modesInForce: true }), off = page({ savedModes: { is: ambient, rev: 0 }, modesInForce: false });
  assert.deepEqual([before.got, off.got, off.s.savedModes().is], [[], [], ambient]);
  before.s.hearModes({ is: ambient, rev: 1 });
  off.s.hearModes({ is: taken, rev: 1 });
  assert.deepEqual([before.got.length, off.got.length, off.s.savedModes().rev], [1, 0, 1]);
  // A runtime that knows nothing of them, and an app that says nothing: as ever.
  const plain = createStore({ send: async () => {}, modesInForce: true, savedModes: { is: ambient, rev: 1 } });
  plain.bind({ getOptions: () => ({}), getCompanions: () => [], on: () => () => {} });
  assert.deepEqual(createStore({ send: async () => {} }).savedModes(), { is: {}, rev: 0 });
  // They are no settings of their own, whoever says so.
  page1.s.apply('modes.wild', '{}');
  assert.deepEqual([page1.s.get('modes.wild'), page1.got.length], [null, 2]);
  await page1.s.allSent();
  assert.deepEqual([page1.sent, off.sent], [[], []], 'and nothing is ever sent from here');
});

test('what another page switched for everyone reaches the runtime whole, and is never sent back', async () => {
  const { s, sent } = store(), told = [];
  s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, readEvents: text => told.push(text) });
  s.apply('events', '{"parties":false,"evil":true}');
  s.apply('events', '{"parties":false,"evil":true}');
  s.apply('events', '{}');
  assert.deepEqual(told, ['{"parties":false,"evil":true}', '{}']);
  await settle();
  assert.deepEqual(sent, []);
});

test('how often they get together, chosen on another page, reaches the runtime under its own name, and is never sent back', async () => {
  const { s, sent } = store(), told = [];
  // (The runtime saves what it is given, as in runtime/index.js.)
  s.bind({ getOptions: () => ({}), getCompanions: () => [], on() {}, setOptions: next => { told.push(next); s.set('together', next.gatherings); } });
  s.apply('together', 'rarely');
  s.apply('together', 'rarely');
  s.apply('gatherings', 'often');                              // (of an old version)
  assert.deepEqual(told, [{ gatherings: 'rarely' }]);
  await settle();
  assert.deepEqual(sent, []);
});

test('saved values win over the default, and a change from another page applies at once', async () => {
  const { s, sent } = store({ [CLICK_OPENS + 'clawd']: 'false', [CLICK_OPENS + 'zeus']: 'true' });
  assert.equal(s.opensSettings('clawd'), false);
  assert.equal(s.opensSettings('zeus'), true);
  s.apply(CLICK_OPENS + 'chrome', 'true');
  s.apply(CLICK_OPENS + 'zeus', 'false');
  assert.equal(s.opensSettings('chrome'), true);
  assert.equal(s.opensSettings('zeus'), false);
  await settle();
  assert.deepEqual(sent, [], 'what another page changed is never sent back');
});

test('"Also in full screen" follows the system\'s default until switched, then the saved value', async () => {
  const sent = [];
  const send = async (key, value) => { sent.push([key, value]); };
  assert.equal(createStore({ send, overFullScreenDefault: true }).overFullScreen(), true, 'macOS: on until switched');
  assert.equal(createStore({ send }).overFullScreen(), false, 'no default: off');
  const s = createStore({ values: { [KEYS.overFullScreen]: 'false' }, send, overFullScreenDefault: true });
  assert.equal(s.overFullScreen(), false, 'the saved value wins');
  s.setOverFullScreen(true);
  assert.equal(s.overFullScreen(), true);
  s.apply(KEYS.overFullScreen, 'false');
  assert.equal(s.overFullScreen(), false);
  await settle();
  assert.deepEqual(sent, [[KEYS.overFullScreen, 'true']]);
});

test('"Extra sharp" is off until somebody switches it on, whatever else is in the file', async () => {
  for (const values of [{}, { [KEYS.extraSharp]: 'false' }, { [KEYS.extraSharp]: 'yes' }, { [KEYS.extraSharp]: '1' }, { [KEYS.extraSharp]: '' }, { [KEYS.extraSharp]: 'True' }]) {
    assert.equal(store(values).s.extraSharp(), false, JSON.stringify(values));
  }
  const { s, sent } = store({ [KEYS.extraSharp]: 'true' });
  assert.equal(s.extraSharp(), true, 'the saved value wins');
  s.apply(KEYS.extraSharp, 'false');
  assert.equal(s.extraSharp(), false, 'switched on another page');
  s.setExtraSharp(true);
  assert.equal(s.extraSharp(), true);
  await settle();
  assert.deepEqual(sent, [['desktop.extraSharp', 'true']], 'only what was switched here is sent');
});

test('big attacks are in front of windows until somebody switches that off, whatever else is in the file', async () => {
  for (const value of [undefined, 'true', 'no', '0', '', 'False']) assert.equal(store(value === undefined ? {} : { [KEYS.bigAttacksOver]: value }).s.bigAttacksOver(), true, String(value));
  const { s, sent } = store({ [KEYS.bigAttacksOver]: 'false' });
  assert.equal(s.bigAttacksOver(), false, 'the saved value wins');
  s.apply(KEYS.bigAttacksOver, 'true');
  assert.equal(s.bigAttacksOver(), true, 'switched on another page');
  s.setBigAttacksOver(false);
  assert.equal(s.bigAttacksOver(), false);
  await settle();
  assert.deepEqual(sent, [['desktop.bigAttacksOver', 'false']], 'only what was switched here is sent');
});

test('the app looks for updates by itself until somebody switches that off, whatever else is in the file', async () => {
  for (const value of [undefined, 'true', 'no', '0', '', 'False']) assert.equal(store(value === undefined ? {} : { [KEYS.updatesByItself]: value }).s.updatesByItself(), true, String(value));
  const { s, sent } = store({ [KEYS.updatesByItself]: 'false' });
  assert.equal(s.updatesByItself(), false, 'the saved value wins');
  s.apply(KEYS.updatesByItself, 'true');
  assert.equal(s.updatesByItself(), true, 'switched on another page');
  s.setUpdatesByItself(false);
  assert.equal(s.updatesByItself(), false);
  await settle();
  assert.deepEqual(sent, [['desktop.updatesByItself', 'false']], 'only what was switched here is sent');
});

test('less flashing is off until somebody switches it on, and the engine has it at once: as it was saved, switched here, and on another page', async () => {
  for (const value of [undefined, 'false', 'yes', '1', '', 'True']) assert.deepEqual([store(value === undefined ? {} : { [KEYS.lessFlashing]: value }).s.lessFlashing(), lessFlashing()], [false, false], String(value));
  const { s, sent } = store({ [KEYS.lessFlashing]: 'true' });
  assert.deepEqual([s.lessFlashing(), lessFlashing()], [true, true], 'after a restart, before there is anybody');
  s.apply(KEYS.lessFlashing, 'false');
  assert.deepEqual([s.lessFlashing(), lessFlashing()], [false, false], 'switched off on another page');
  s.setLessFlashing(true);
  assert.deepEqual([s.lessFlashing(), lessFlashing()], [true, true]);
  await settle();
  assert.deepEqual(sent, [['desktop.lessFlashing', 'true']], 'only what was switched here is sent');
  s.setLessFlashing(false);
  assert.equal(lessFlashing(), false);
});

test('text is kept free once somebody switches that on, and not before, whatever is in the file', async () => {
  for (const value of [undefined, 'false', 'yes', '1', '', 'True']) assert.equal(store(value === undefined ? {} : { [KEYS.keepFree]: value }).s.keepFree(), false, String(value));
  for (const value of ['true', 'false']) assert.equal(store({ 'desktop.places.byHand': value }).s.keepFree(), false, 'nor does an earlier choice about places by hand say it');
  const { s, sent } = store({ [KEYS.keepFree]: 'true' });
  assert.equal(s.keepFree(), true, 'the saved value wins');
  s.apply(KEYS.keepFree, 'false');
  assert.equal(s.keepFree(), false, 'switched off on another page');
  s.setKeepFree(true);
  assert.equal(s.keepFree(), true);
  await settle();
  assert.deepEqual(sent, [['desktop.places.keepFree', 'true']], 'only what was switched here is sent');
});

test('desktop icons, the taskbar search box and inside apps are on until switched off', async () => {
  const { s, sent } = store({ [PLACES.taskbar]: 'false', [PLACES.apps]: 'yes' });
  assert.equal(s.placeOn('icons'), true);
  assert.equal(s.placeOn('taskbar'), false);
  assert.equal(s.placeOn('apps'), true, "only 'false' switches it off");
  s.setPlace('icons', false);
  s.setPlace('taskbar', true);
  s.setPlace('taskbar', true);
  assert.equal(s.placeOn('icons'), false);
  assert.throws(() => s.placeOn('byHand'));
  assert.throws(() => s.placeOn('constructor'));
  assert.throws(() => s.setPlace('lines', false));
  await settle();
  assert.deepEqual(sent, [[PLACES.icons, 'false'], [PLACES.taskbar, 'true']]);
});

test('apps are switched off one by one under one key, compared without case', async () => {
  const { s, sent } = store();
  assert.equal(s.appOn('notepad.exe'), true);
  s.setAppOn('Notepad.exe', false);
  s.setAppOn('chrome.exe', false);
  s.setAppOn('NOTEPAD.EXE', false);
  assert.equal(s.appOn('notepad.EXE'), false);
  s.setAppOn('chrome.exe', true);
  assert.equal(s.appOn('chrome.exe'), true);
  await s.allSent();
  // One after the other, each with the one app it is about.
  assert.deepEqual(sent, [[APPS_OFF, '["notepad.exe"]'], [APPS_OFF, '["notepad.exe","chrome.exe"]'], [APPS_OFF, '["notepad.exe"]']]);
  // A list that can't be read switches nothing off.
  assert.equal(store({ [APPS_OFF]: 'notepad.exe' }).s.appOn('notepad.exe'), true);
  assert.equal(store({ [APPS_OFF]: '["notepad.exe", 3, null]' }).s.appOn('notepad.exe'), false);
});

test('the list shows the apps seen, most recent first, then any switched off it no longer has', () => {
  const seen = JSON.stringify([
    { app: 'chrome.exe', name: 'Google Chrome', file: 'C:\\Apps\\chrome.exe' },
    { app: 'Notepad.exe', name: ' Notepad ' },
    { app: 'notepad.exe', name: 'twice' },
    { app: 'odd.exe' },
    { name: 'no app' },
    7,
  ]);
  const { s } = store({ [APPS_SEEN]: seen, [APPS_OFF]: '["notepad.exe", "gone.exe"]' });
  const plain = { window: true, web: null, page: false, pageByItself: false };
  assert.deepEqual(s.apps(), [
    { app: 'chrome.exe', name: 'Google Chrome', on: true, ...plain },
    { app: 'Notepad.exe', name: 'Notepad', on: false, ...plain },
    { app: 'odd.exe', name: 'odd.exe', on: true, ...plain },
    { app: 'gone.exe', name: 'gone.exe', on: false, ...plain },
  ]);
  // The app's update of the list arrives like any other change.
  s.apply(APPS_SEEN, JSON.stringify([{ app: 'explorer.exe', name: 'Windows Explorer' }]));
  assert.deepEqual(s.apps().map(a => a.app), ['explorer.exe', 'notepad.exe', 'gone.exe']);
  assert.deepEqual(store({ [APPS_SEEN]: '{bad' }).s.apps(), []);
});

test('where the web pages of an engine are on until somebody chooses, and both choices stay', async () => {
  const seen = JSON.stringify([
    { app: 'com.example.mail', name: 'Mail', web: 'browser', engine: 'webkit' },
    { app: 'com.example.chat', name: 'Chat', web: 'page' },
    { app: 'com.example.odd', name: 'Odd', web: 'page', engine: 'steam' },
  ]);
  const open = values => { const sent = []; return { sent, s: createStore({ values, send: async (key, value) => { sent.push([key, value]); }, pagesOn: ['webkit'] }) }; };
  const { s, sent } = open({ [APPS_SEEN]: seen });
  assert.deepEqual(s.apps().map(a => a.page), [true, false, false]);
  s.setPageOn('com.example.mail', false);
  s.setPageOn('com.example.chat', true);
  assert.deepEqual(s.apps().map(a => a.page), [false, true, false]);
  await settle();
  assert.deepEqual(sent, [[APPS_PAGES_OFF, '["com.example.mail"]'], [APPS_PAGES, '["com.example.chat"]']]);
  // On again: in the one list, out of the other.
  s.setPageOn('Com.Example.Mail', true);
  await settle();
  assert.deepEqual(sent.slice(2), [[APPS_PAGES, '["com.example.chat","com.example.mail"]'], [APPS_PAGES_OFF, '[]']]);
  // One the list no longer has still shows, so it can be switched on again.
  assert.deepEqual(open({ [APPS_PAGES_OFF]: '["gone"]' }).s.apps(), [{ app: 'gone', name: 'gone', window: true, on: true, web: 'page', page: false, pageByItself: false }]);
});

test("an app's web page that nobody chose is off where the app names no engine, and has a key of its own", async () => {
  const seen = JSON.stringify([
    { app: 'Discord.exe', name: 'Discord', web: 'page' },
    { app: 'chrome.exe', name: 'Google Chrome', web: 'browser' },
    { app: 'notepad.exe', name: 'Notepad' },
    { app: 'odd.exe', name: 'Odd', web: 'hologram' },
  ]);
  const { s, sent } = store({ [APPS_SEEN]: seen });
  assert.deepEqual(s.apps().map(a => [a.app, a.web, a.on, a.page]), [
    ['Discord.exe', 'page', true, false],
    ['chrome.exe', 'browser', true, false],
    ['notepad.exe', null, true, false],
    ['odd.exe', null, true, false],
  ]);
  s.setPageOn('DISCORD.EXE', true);
  s.setPageOn('chrome.exe', true);
  s.setPageOn('chrome.exe', false);
  s.setPageOn('chrome.exe', false);
  assert.equal(s.pageOn('discord.exe'), true);
  assert.equal(s.pageOn('chrome.exe'), false);
  // Its own key, apart from the apps switched off.
  assert.equal(s.appOn('chrome.exe'), true);
  await s.allSent();
  // What was switched off is kept as well: it stays off when what holds for the rest changes.
  assert.deepEqual(sent, [[APPS_PAGES, '["discord.exe"]'], [APPS_PAGES, '["discord.exe","chrome.exe"]'], [APPS_PAGES, '["discord.exe"]'], [APPS_PAGES_OFF, '["chrome.exe"]']]);
  // A page switched on that the list no longer has still shows, so it can be switched off.
  const left = store({ [APPS_PAGES]: '["slack.exe", 4]' }).s;
  assert.deepEqual(left.apps(), [{ app: 'slack.exe', name: 'slack.exe', window: true, on: true, web: 'page', page: true, pageByItself: false }]);
  // A list that can't be read switches no page on.
  assert.equal(store({ [APPS_PAGES]: 'discord.exe' }).s.pageOn('discord.exe'), false);
  // From another page (the settings window), applied without being sent back.
  s.apply(APPS_PAGES, '[]');
  assert.equal(s.pageOn('discord.exe'), false);
});

test("a language or a companion's Still chosen in the settings window reaches this page's runtime, and isn't sent back", async () => {
  const { s, sent } = store();
  const options = [], companions = [];
  const runtime = {
    getOptions: () => ({ size: 3, alive: true }),
    getCompanions: () => ['clawd'],
    isReady: () => true,
    companionText: () => '{}',
    setOptions: next => options.push(next),
    readCompanion: (id, text) => companions.push([id, text]),
    on: () => () => {},
  };
  s.bind(runtime);
  s.apply('language', 'de');
  s.apply('companion.clawd', JSON.stringify({ activity: 'still' }));
  assert.deepEqual(options, [{ language: 'de' }]);
  assert.deepEqual(companions, [['clawd', '{"activity":"still"}']]);
  assert.equal(s.get('language'), 'de');
  await settle();
  assert.deepEqual(sent, [], 'what another page changed is never sent back');
});
