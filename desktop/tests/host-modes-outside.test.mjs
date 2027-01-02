// What the pages keep and tell while app replies and events are on their way.
//   node --test --test-timeout=50000 desktop/tests/host-modes-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTick } from '../../engine/saved-modes.js';
import { createModes } from '../app/modes.js';
import { createStore } from '../app/store.js';

const ALL = 'modes.all', BIT = 'modes.of.bit', FUTURE = 'modes.own-morgen', TAKEN = 'modes.taken';
const WAVE = 'idle:wave', JUGGLE = 'idle:juggle', FIGHTS = 'does:fight.duel';
const wave = '{"wild":{"idle:wave":true}}', juggle = '{"wild":{"idle:juggle":false}}';
const earlier = { is: { [TAKEN]: '1', [ALL]: wave, [FUTURE]: '{ "future": [3] }' }, rev: 8 };
const turn = () => new Promise(done => setImmediate(done));
const reply = (state, why = null) => ({ ok: why === null || why === 'readonly', why, ...state });
const edit = (was, now, rev = null) => ({ of: 'wild', was, now, rev });

// The transport only brings us the answers and events specified by each test. It has no settings of its own.
function page(savedModes = earlier, { values, modesInForce = true, bind = true } = {}) {
  const asked = [], told = [], weather = [], sent = [], heard = [];
  const report = () => {};
  const store = createStore({ savedModes: structuredClone(savedModes), values, modesInForce, report,
    send: async (key, value) => { sent.push([key, value]); } });
  const runtime = {
    getOptions: () => ({}), getCompanions: () => [], on() {},
    setModes: modes => told.push(structuredClone(modes)),
    readWeather: ({ once, started }) => weather.push([once, started]),
  };
  const host = createModes({ store, runtime, report, invoke: (command, args) => new Promise((ok, no) => {
    asked.push({ command, args: structuredClone(args), ok: value => ok(structuredClone(value)), no: () => no(new Error('write failed')) });
  }) });
  const modes = host.calls;
  modes.on(() => heard.push(modes.saved()));
  if (bind) store.bind(runtime);
  return { modes, store, asked, told, weather, sent, heard, settled: host.settled,
    bind: () => store.bind(runtime), hear: state => host.hearSaved({ type: 'modes', ...structuredClone(state) }) };
}

test('two windows change different keys while replies and events overtake each other', async () => {
  const a = page(), b = page(), overlay = page();
  const one = edit({ [BIT]: null }, { [BIT]: juggle });
  const two = edit({ [ALL]: wave }, { [ALL]: null });
  const first = a.modes.change(one), second = b.modes.change(two);
  await turn();
  for (const [win, args] of [[a, one], [b, two]]) {
    assert.deepEqual(win.asked.map(ask => [ask.command, ask.args]), [['change_modes', args]]);
    assert.deepEqual(win.modes.saved(), earlier, 'a pending edit is never shown as saved');
  }

  const afterOne = { is: { ...earlier.is, [BIT]: juggle }, rev: 9 };
  const afterTwo = { is: { [TAKEN]: '1', [BIT]: juggle, [FUTURE]: earlier.is[FUTURE] }, rev: 10 };
  b.asked[0].ok(reply(afterTwo));
  assert.deepEqual(await second, reply(afterTwo));
  for (const win of [a, b, overlay]) win.hear(afterTwo);
  a.asked[0].ok(reply(afterOne));
  assert.deepEqual(await first, reply(afterOne), 'the earlier answer still describes its own commit');
  for (const win of [a, b, overlay]) {
    win.hear(afterOne);
    assert.deepEqual(win.modes.saved(), afterTwo);
    assert.deepEqual(win.heard, [afterTwo]);
    assert.equal(win.told.length, 2, 'one runtime update beyond attach');
    assert.deepEqual(win.told.at(-1), { all: {}, of: { bit: { wild: { [JUGGLE]: false } } }, 'own-morgen': { future: [3] }, taken: true });
  }
});

test('two windows edit one value and a queued retry starts from the newest confirmed text', async () => {
  const a = page(), b = page();
  const aText = withTick(wave, 'wild', JUGGLE, true);
  const bText = withTick(wave, 'wild', FIGHTS, false);
  const one = a.modes.change(edit({ [ALL]: wave }, { [ALL]: aText }));
  const two = b.modes.change(edit({ [ALL]: wave }, { [ALL]: bText }));
  const retryBases = [];
  const retry = b.modes.change(state => {
    retryBases.push(state);
    return edit({ [ALL]: state.is[ALL] }, { [ALL]: withTick(state.is[ALL], 'wild', FIGHTS, false) }, state.rev);
  });
  await turn();
  assert.equal(a.asked.length, 1);
  assert.equal(b.asked.length, 1);
  assert.deepEqual(retryBases, []);
  assert.deepEqual(b.asked[0].args, edit({ [ALL]: wave }, { [ALL]: bText }));

  const won = { is: { ...earlier.is, [ALL]: aText }, rev: 9 };
  const laterText = withTick(aText, 'own-morgen', 'does:雪', true);
  const later = { is: { ...won.is, [ALL]: laterText }, rev: 10 };
  a.asked[0].ok(reply(won));
  assert.deepEqual(await one, reply(won));
  b.hear(later);
  b.asked[0].ok(reply(won, 'conflict'));
  assert.deepEqual(await two, reply(won, 'conflict'), 'the refusal says what the app decided it on');
  await turn();
  assert.deepEqual(retryBases, [later]);
  const next = b.asked[1];
  assert.deepEqual(next.args.was, { [ALL]: laterText });
  assert.equal(next.args.rev, 10);
  assert.deepEqual(JSON.parse(next.args.now[ALL]), {
    wild: { [WAVE]: true, [JUGGLE]: true, [FIGHTS]: false }, 'own-morgen': { 'does:雪': true },
  });
  const together = { is: { ...later.is, ...next.args.now }, rev: 11 };
  next.ok(reply(together));
  assert.deepEqual(await retry, reply(together));
  a.hear(together);
  assert.deepEqual([a.modes.saved(), b.modes.saved()], [together, together]);
});

test('a stale reset sends its old revision even though every value it saw still matches', async () => {
  const win = page();
  const reset = edit({ [ALL]: wave }, { [ALL]: null }, 8);
  const newName = { is: { ...earlier.is, 'modes.of.future-companion': '{ unfinished' }, rev: 9 };
  win.hear(newName);
  const refused = win.modes.change(reset);
  await turn();
  assert.deepEqual(win.asked[0].args, reset);
  win.asked[0].ok(reply(newName, 'conflict'));
  assert.deepEqual(await refused, reply(newName, 'conflict'));
  assert.deepEqual(win.modes.saved(), newName);
  assert.deepEqual(win.heard, [newName]);
});

test('a takeover sends its compared old keys and keeps the full read-only state for this run', async () => {
  const before = { is: { [FUTURE]: '{ half a future value' }, rev: 3 };
  const win = page(before), other = page(before);
  const takeover = { of: null, rev: 3, was: { weather: 'off', 'weather.calm': null, [TAKEN]: null, [BIT]: null }, now: { [TAKEN]: '1', [BIT]: wave } };
  const changed = win.modes.change(takeover);
  await turn();
  assert.deepEqual(win.asked[0].args, takeover);
  const forThisRun = { is: { ...before.is, ...takeover.now }, rev: 4 };
  other.hear(forThisRun);
  win.asked[0].ok(reply(forThisRun, 'readonly'));
  assert.deepEqual(await changed, reply(forThisRun, 'readonly'));
  assert.deepEqual([win.modes.saved(), other.modes.saved()], [forThisRun, forThisRun]);
});

test('a batch that cannot be worked out sends nothing, even when its first edit was readable', async () => {
  const before = { is: { ...earlier.is, [BIT]: '{"wild":' }, rev: 8 };
  const win = page(before);
  let firstText;
  const result = await win.modes.change(({ is, rev }) => {
    firstText = withTick(is[ALL], 'wild', WAVE, null);
    return edit({ [ALL]: is[ALL], [BIT]: is[BIT] }, { [ALL]: firstText, [BIT]: withTick(is[BIT], 'wild', WAVE, null) }, rev);
  });
  assert.equal(firstText, null, 'the first edit would have removed a whole key');
  assert.deepEqual(result, reply(before, 'failed'));
  assert.deepEqual([win.asked, win.heard, win.sent], [[], [], []]);
  assert.deepEqual(win.modes.saved(), before);
  assert.equal(win.told.length, 1);
});

test('a refused batch publishes none of its changes and closing waits for the next one too', async () => {
  const win = page(), overlay = page();
  const batch = edit({ [ALL]: wave, [BIT]: null }, { [ALL]: null, [BIT]: juggle }, 8);
  const pending = [win.modes.change(batch), win.modes.change(batch), win.modes.change(batch)];
  let closed = false;
  const closedAfter = win.settled().then(() => { closed = true; });
  for (const [index, why] of ['full', 'failed', 'failed'].entries()) {
    await turn();
    assert.equal(closed, false);
    assert.equal(win.asked.length, index + 1);
    assert.deepEqual(win.asked[index].args, batch);
    if (index === 2) win.asked[index].no();
    else win.asked[index].ok(reply(earlier, why));
    assert.deepEqual(await pending[index], reply(earlier, why));
    for (const page of [win, overlay]) {
      assert.deepEqual(page.modes.saved(), earlier);
      assert.deepEqual(page.heard, []);
      assert.equal(page.told.length, 1);
    }
  }
  await closedAfter;
  assert.equal(closed, true);
});

test('a no-op keeps the revision, the exact texts and the runtime that already heard them', async () => {
  const before = { is: { ...earlier.is, [ALL]: '{ "wild": { "idle:wave": true } }' }, rev: 8 };
  const win = page(before);
  assert.deepEqual(await win.modes.change(() => null), reply(before));
  assert.deepEqual(win.asked, []);
  const same = win.modes.change(({ is, rev }) => edit({ [ALL]: is[ALL] }, { [ALL]: withTick(is[ALL], 'wild', WAVE, true) }, rev));
  await turn();
  assert.deepEqual(win.asked[0].args, edit({ [ALL]: before.is[ALL] }, { [ALL]: before.is[ALL] }, 8));
  win.asked[0].ok(reply(before));
  assert.deepEqual(await same, reply(before));
  assert.deepEqual([win.modes.saved(), win.heard, win.told.length], [before, [], 1]);
});

test('a newer event before the runtime binds wins whole, including deletions, with the feature on or off', () => {
  const fresh = { is: { [TAKEN]: '1', [BIT]: juggle, [FUTURE]: '{broken' }, rev: 11 };
  for (const modesInForce of [true, false]) {
    const overlay = page(earlier, { bind: false, modesInForce });
    overlay.hear(fresh);
    overlay.bind();
    overlay.hear(earlier);
    assert.deepEqual(overlay.modes.saved(), fresh);
    assert.deepEqual(overlay.told, modesInForce ? [{ all: {}, of: { bit: { wild: { [JUGGLE]: false } } }, taken: true }] : []);
  }
});

test('mutating a returned snapshot cannot drop a saved key', async () => {
  const win = page();
  const after = { is: { ...earlier.is, [BIT]: juggle, [FUTURE]: '{ unreadable' }, rev: 9 };
  const pending = win.modes.change(edit({ [BIT]: null }, { [BIT]: juggle }));
  await turn();
  win.asked[0].ok(reply(after));
  const answer = await pending, snapshot = win.modes.saved();
  for (const copy of [answer, snapshot]) Reflect.deleteProperty(copy.is, FUTURE);
  assert.deepEqual(win.modes.saved(), after);
});

test('snow once reaches two runtimes before its start, and removing it keeps the shower times', async () => {
  const values = { weather: 'off', 'weather.started': '1000:1500' };
  const win = page(earlier, { values }), overlay = page(earlier, { values });
  const snow = win.modes.snowNow();
  await turn();
  assert.deepEqual(win.asked.map(ask => ask.command), ['snow_now']);
  const once = '{"started":2000,"mode":"ambient"}';
  for (const page of [win, overlay]) {
    assert.deepEqual(page.weather, []);
    for (const [key, value] of [['weather.once', once], ['weather.started', '2000']]) page.store.apply(key, value);
  }
  win.asked[0].ok(true);
  assert.equal(await snow, true);
  const late = page(earlier, { values: { ...values, 'weather.once': once, 'weather.started': '2000' } });
  assert.deepEqual([late.store.storage.get('weather.once'), late.store.storage.get('weather.started')], [once, '2000']);
  for (const page of [win, overlay]) {
    page.store.apply('weather.once', '');
    page.store.apply('weather.started', '2000:2500');
    assert.deepEqual(page.weather, [[once, '1000:1500'], [once, '2000'], ['', '2000'], ['', '2000:2500']]);
    assert.equal(page.store.storage.get('weather'), 'off');
    await page.store.allSent();
    assert.deepEqual(page.sent, []);
  }
  const refused = win.modes.snowNow();
  await turn();
  win.asked[1].no();
  assert.equal(await refused, false);
});
