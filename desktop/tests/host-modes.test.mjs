// What the settings window knows and asks about the modes (app/modes.js): the app's answers and events in any order, what it refuses,
// and a companion's own mode, which is a setting in the store. In the real pages: modes.test.mjs.
//   node --test desktop/tests/host-modes.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModes } from '../app/modes.js';
import { createStore } from '../app/store.js';

const NOON = 1_800_000_000_000, plain = (mode, rev, chosen = true) => ({ mode, until: null, back: null, chosen, rev });
const wild = (rev, until = NOON, back = 'lively') => ({ mode: 'wild', until, back, chosen: true, rev });
const shown = ({ rev, gently, type, ...state }) => state;

// asked: what the app was asked for, each with ok() and no() for its answer. told: what the runtime heard. heard(): how often the
// listener was called since it was last asked.
function host({ mode, values = {}, takes = () => true } = {}) {
  const asked = [], told = [], problems = [], report = e => { problems.push(e.message); };
  const store = createStore({ values, report, send: async (key, value) => { if (!takes(key, value)) throw new Error('refused'); } });
  const runtime = { getOptions: () => ({}), getCompanions: () => [], on() {},
    commands: { setMode: (mode, how) => { told.push([mode, how]); return true; }, setModeOf: (id, mode) => { told.push([id, mode]); return true; } } };
  store.bind(runtime);
  const modes = createModes({ mode, store, runtime, report, invoke: (command, args) => new Promise((ok, no) => asked.push({ command, args, ok, no: () => no(new Error('refused')) })) });
  let calls = 0;
  const off = modes.calls.on(() => { calls++; });
  return { ...modes.calls, hear: modes.hear, settled: modes.settled, off, store, asked, told, problems, heard: () => { const n = calls; calls = 0; return n; } };
}

test('the mode of the start is known at once, and one that is chosen once the app says so', async () => {
  const it = host({ mode: plain('lively', 4, false) });
  assert.deepEqual(it.now(), { mode: 'lively', until: null, back: null, chosen: false });
  const chosen = it.set('wild'), [ask] = it.asked;
  assert.deepEqual([ask.command, ask.args], ['set_mode', { mode: 'wild' }]);
  assert.deepEqual([it.now().mode, it.heard()], ['lively', 0], 'not before the answer');
  ask.ok(wild(5));
  assert.equal(await chosen, true);
  assert.deepEqual([it.now(), it.heard()], [shown(wild(5)), 1]);
  it.hear({ type: 'mode', ...wild(5), gently: false });
  assert.deepEqual([it.heard(), it.told], [0, [['wild', { gently: false, chosen: true }]]], 'the event of the same change says nothing new');
});

test('an answer that comes after a newer event changes nothing any more, nor does an event from before', async () => {
  const it = host({ mode: plain('lively', 0, false) }), first = it.set('ambient');
  it.hear({ type: 'mode', ...plain('ambient', 1), gently: false });
  it.hear({ type: 'mode', ...wild(2, NOON, 'ambient'), gently: false });       // (chosen in the tray meanwhile)
  it.asked[0].ok(plain('ambient', 1));
  assert.equal(await first, true);
  assert.equal(it.now().mode, 'wild');
  it.hear({ type: 'mode', ...plain('relaxed', 2), gently: false });
  assert.equal(it.now().mode, 'wild');
  it.hear({ type: 'mode', ...plain('ambient', 3), gently: true });
  assert.deepEqual([it.now().mode, it.told.at(-1), it.heard()], ['ambient', ['ambient', { gently: true, chosen: true }], 3]);
});

test('refused, everything is as it was, and the next one counts again', async () => {
  const it = host({ mode: plain('relaxed', 0) }), first = it.set('wild'), stays = it.stay(true);
  for (const { no } of it.asked.splice(0)) no();
  assert.deepEqual([await first, await stays], [false, false]);
  assert.deepEqual([it.now(), it.heard(), it.told, it.problems], [shown(plain('relaxed', 0)), 0, [], ['refused', 'refused']]);
  const next = it.set('wild');
  it.asked[0].ok(wild(1, NOON, 'relaxed'));
  assert.equal(await next, true);
  assert.equal(it.now().back, 'relaxed');
});

test('whoever listens hears also that Wild stays, and that the mode there is was chosen', async () => {
  const it = host({ mode: wild(1) }), stays = it.stay(1);
  assert.deepEqual([it.asked[0].command, it.asked[0].args], ['stay_in_wild', { on: true }]);
  it.asked[0].ok(wild(2, null));
  assert.equal(await stays, true);
  assert.deepEqual([it.now().until, it.heard()], [null, 1]);
  const other = host({ mode: plain('lively', 0, false) }), chosen = other.set('lively');
  other.asked[0].ok(plain('lively', 1));
  await chosen;
  assert.deepEqual([other.now().chosen, other.heard(), other.told], [true, 1, [['lively', { gently: false, chosen: true }]]]);
});

test('a window that closes waits for what the app was asked, taken or refused', async () => {
  const it = host({ mode: plain('lively', 0) });
  let settled = 0;
  const wait = () => { settled = 0; it.settled().then(() => { settled = 1; }); return new Promise(done => setImmediate(done)); };
  await wait();
  assert.equal(settled, 1, 'nothing is on its way');
  it.set('wild');
  it.stay(true);
  await wait();
  it.asked[0].ok(wild(1));
  await new Promise(done => setImmediate(done));
  assert.equal(settled, 0);
  it.asked[1].no();
  await new Promise(done => setImmediate(done));
  assert.equal(settled, 1);
});

test("a companion's own mode counts at once, and goes back when it is not saved", async () => {
  let takes = true;
  const it = host({ mode: plain('lively', 0), values: { 'mode.fox': 'ambient', 'mode.bat': 'wild' }, takes: () => takes });
  assert.deepEqual(['fox', 'bat', 'cat'].map(it.of), ['ambient', null, null]);
  const saved = it.setOf('cat', 'still');
  assert.deepEqual([it.of('cat'), it.heard()], ['still', 1]);
  assert.equal(await saved, true);
  assert.equal(await it.setOf('cat', 'still'), true, 'the same again');
  assert.equal(it.heard(), 0);
  takes = false;
  const refused = it.setOf('cat', null);
  assert.equal(it.of('cat'), null);
  assert.equal(await refused, false);
  assert.deepEqual([it.of('cat'), it.heard(), it.store.get('mode.cat')], ['still', 2, 'still']);
  for (const word of ['wild', 'dreamy', '']) assert.equal(await it.setOf('cat', word), false, word);
  assert.deepEqual([it.of('cat'), it.heard()], ['still', 0]);
  it.store.apply('mode.fox', 'lively');                        // (from another page)
  assert.deepEqual([it.of('fox'), it.heard()], ['lively', 1]);
});

test('a listener that goes hears nothing more, and one that fails keeps nobody from hearing', () => {
  const it = host({ mode: plain('lively', 0) }), { problems } = it;
  it.off();
  it.on(() => { throw new Error('oops'); });
  let heard = 0;
  it.on(() => { heard++; });
  it.hear({ type: 'mode', ...plain('ambient', 1), gently: false });
  assert.deepEqual([it.heard(), heard, problems], [0, 1, ['oops']]);
});

test('from an app without modes there is none, until it tells of one', () => {
  const it = host();
  assert.deepEqual(it.now(), { mode: null, until: null, back: null, chosen: false });
  it.hear({ type: 'mode', ...plain('relaxed', 1), gently: false });
  assert.equal(it.now().mode, 'relaxed');
});
