import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { live, WINDOW } from './lib/live.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { hooks } from '../engine/hooks.js';
import * as snow from '../engine/weather/index.js';
import { SNOW_TIMES } from '../engine/weather/snow-times.js';
import { nextSnow, snowsUntil } from '../engine/weather/showers.js';

const minute = 60000, noon = Date.UTC(2026, 0, 5, 12);
const next = (wall, often) => nextSnow(wall, wall + 1000 * minute * 60, often, 0);
const first = next(noon, 'rarely');
const dry = snowsUntil(first, 'rarely', 0) + minute;

async function screen(t, { mode = 'lively', snowByMode = true, saved = {}, weather = async () => snow, wall = dry } = {}) {
  const writes = [], store = new Map(Object.entries(saved));
  const storage = {
    get: name => store.get(name),
    set(name, value) { store.set(name, value); if (name.startsWith('weather')) writes.push([name, value]); },
  };
  t.mock.method(Date, 'now', () => wall);
  const w = await live(['bit'], { storage, weather, options: { mode, snowByMode }, surfaces: [{ ...WINDOW, ownerId: 'desk' }],
    occluders: [{ id: 'desk', l: WINDOW.x1, r: WINDOW.x2, t: WINDOW.y, b: 850, z: 1 }] });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  const { runtime: rt } = w;
  return {
    w, rt, writes, store, at: time => { wall = time; }, ...rt.commands,
    saved: () => rt.getOptions().weather, now: rt.inspect.inForce,
    edit: weather => rt.setOptions({ weather }),
    receive(change) {
      for (const [name, value] of Object.entries(change)) store.set(name, value);
      rt.readWeather(Object.fromEntries([...store].filter(([name]) => name.startsWith('weather'))
        .map(([name, value]) => [name === 'weather' ? 'kind' : name.slice(8), value])));
    },
  };
}

for (const options of [{ mode: null }, { snowByMode: false }]) test('no automatic snow with ' + JSON.stringify(options), async t => {
  const d = await screen(t, { ...options, saved: { 'weather.calm': 'snow' } });
  d.setMode('ambient');
  await d.w.play(200);
  assert.deepEqual(d.now(), d.saved());
  assert.equal(d.now().kind, 'off');
  assert.equal(hooks.weather, undefined);
  d.edit({ kind: 'snow' });
  await d.w.until(() => hooks.weather?.snows(), 1000);
  assert.equal(d.saved().started, dry);
});

test('only the active switch can start snow, and commands follow it', async t => {
  const d = await screen(t);
  const initial = d.saved();
  assert.equal(initial.kind, 'off');
  assert.equal(initial.often, 'sometimes');
  for (const mode of ['relaxed', 'wild', 'lively']) {
    assert.ok(d.setMode(mode));
    assert.deepEqual(d.now(), { ...initial, kind: 'snow', often: 'rarely' });
  }
  assert.deepEqual(d.saved(), initial);
  assert.deepEqual(d.writes, []);
  d.edit({ kind: 'off' });
  d.setMode('ambient');
  d.edit({ calm: 'snow', bottom: true });
  assert.deepEqual(d.writes.splice(0), [
    ['weather', 'off'], ['weather.started', String(dry)], ['weather.bottom', 'true'], ['weather.calm', 'snow'],
  ]);
  assert.equal(d.saved().kind, 'off');
  assert.equal(d.saved().calm, 'snow');
  assert.equal(d.moreSnow(), true);
  assert.equal(d.now().more, 1);
  d.at(dry + 500);
  assert.equal(d.stopSnow(), true);
  d.at(dry + 2000);
  d.startShower();
  assert.equal(d.store.get('weather.started'), [dry + 2000, dry + 500].join(':'));
  d.writes.length = 0;
  d.setMode('wild');
  assert.equal(d.now().kind, 'off');
  assert.equal(d.moreSnow(), false);
  assert.equal(d.stopSnow(), false);
  d.startShower();
  assert.deepEqual(d.writes, []);
  d.edit({ calm: 'off' });
  assert.deepEqual(d.writes, [['weather.calm', 'off']]);
  assert.ok(d.now().bottom);
});

test('a relay and the rollback of a first edit never echo or invent a shower', async t => {
  const d = await screen(t, { mode: 'ambient' });
  d.edit({ calm: 'snow' });
  assert.deepEqual(d.writes.splice(0), [['weather.started', String(dry)], ['weather.calm', 'snow']]);
  d.receive({ 'weather.started': '0', 'weather.calm': '' });
  assert.equal(d.saved().calm, undefined);
  assert.equal(d.now().kind, 'off');
  d.receive({ weather: 'snow', 'weather.calm': 'mist' });
  assert.equal(d.rt.inspect.weatherChoice().calm, 'mist');
  assert.equal(d.now().kind, 'off');
  assert.equal(d.saved().started, 0);
  d.receive({ 'weather.started': String(dry), 'weather.more': dry + ':2' });
  assert.equal(d.now().more, 2);
  d.receive({ 'weather.started': dry + ':' + dry, weather: 'off' });
  assert.equal(d.now().more, 0);
  d.receive({ 'weather.calm': 'snow', 'weather.started': '0' });
  assert.equal(d.now().kind, 'snow');
  assert.equal(d.now().ended, 0);
  assert.equal(d.now().started, 0);
  d.setMode('lively');
  assert.equal(d.now().kind, 'off');
  d.receive({ weather: 'rain', 'weather.often': 'daily' });
  assert.equal(d.rt.inspect.weatherChoice().kind, 'rain');
  assert.equal(d.now().kind, 'off');
  assert.equal(d.now().often, 'sometimes');
  assert.deepEqual(d.writes, []);
});

test('a change to the other switch cannot start a shower here', async t => {
  const d = await screen(t, { mode: 'ambient' });
  d.edit({ kind: 'snow' });
  assert.deepEqual(d.writes.splice(0), [['weather', 'snow']]);
  assert.equal(d.now().kind, 'off');
  d.setMode('lively');
  d.edit({ calm: 'snow' });
  assert.deepEqual(d.writes.splice(0), [['weather.calm', 'snow']]);
  d.startShower();
  await d.w.until(() => hooks.weather?.snows(), 2000);
  d.writes.length = 0;
  d.setMode('ambient');
  await d.w.play(200);
  assert.ok(hooks.weather.snows());
  assert.equal(d.now().started, dry);
  d.edit({ kind: 'off' });
  assert.equal(d.now().kind, 'snow');
  d.setMode('lively');
  assert.equal(d.now().kind, 'off');
  assert.deepEqual(d.writes, [['weather', 'off']]);
});

test('snow for once counts in the mode it was wanted in, for its shower alone', async t => {
  const d = await screen(t, { mode: 'ambient', saved: { weather: 'off' } });
  const once = (started, mode = 'ambient') => JSON.stringify({ started, mode });
  const comes = () => { const { often, started, ended } = d.now(); return nextSnow(dry + 10 * minute, dry + 6000 * minute, often, started, ended); };
  d.receive({ 'weather.once': once(dry) });
  assert.equal(d.now().kind, 'off', 'its time is not here yet');
  d.receive({ 'weather.started': String(dry) });
  assert.deepEqual([d.now().kind, d.now().started, d.saved().kind, d.saved().calm], ['snow', dry, 'off', undefined]);
  await d.w.until(() => hooks.weather?.snows(), 2000);
  assert.equal(comes(), dry + 6000 * minute, 'none comes by itself');
  assert.equal(d.moreSnow(), true);
  assert.deepEqual([d.now().kind, d.now().more], ['snow', 1], 'more of the same shower');
  assert.deepEqual(d.writes.splice(0), [['weather.more', dry + ':1']]);
  for (const text of [once(dry, 'lively'), once(dry + 1), once(String(dry)), '{ half a fi', 'null', '[]', '']) {
    d.receive({ 'weather.once': text });
    assert.equal(d.now().kind, 'off', text);
  }
  d.receive({ 'weather.once': once(dry) });
  d.setMode('lively');
  assert.equal(d.now().kind, 'off', 'another mode goes by its own switch');
  d.setMode('ambient');
  assert.equal(d.now().kind, 'snow', 'as long as the host leaves it there');
  // Switched on by hand, it snows as somebody chose.
  d.receive({ 'weather.calm': 'snow' });
  assert.deepEqual([d.now().kind, d.now().often], ['snow', d.saved().often]);
  d.receive({ 'weather.calm': 'off', 'weather.once': '' });
  assert.equal(d.now().kind, 'off');
  assert.deepEqual(d.writes, []);
});

test('snow for once that is saved at the start counts from there on', async t => {
  const saved = { weather: 'off', 'weather.started': String(dry - minute), 'weather.once': JSON.stringify({ started: dry - minute, mode: 'ambient' }) };
  const d = await screen(t, { mode: 'ambient', saved });
  assert.deepEqual([d.now().kind, d.now().started], ['snow', dry - minute]);
  await d.w.until(() => hooks.weather?.snows(), 2000);
  // A stop ends it, and the host has nothing to take away first.
  assert.equal(d.stopSnow(), true);
  assert.deepEqual(d.writes, [['weather.started', (dry - minute) + ':' + dry]]);
  assert.equal(d.now().kind, 'off');
  assert.equal(d.stopSnow(), false);
  // Asked for once more.
  d.at(dry + minute);
  d.receive({ 'weather.once': JSON.stringify({ started: dry + minute, mode: 'ambient' }), 'weather.started': [dry + minute, dry].join(':') });
  assert.deepEqual([d.now().kind, d.now().started, d.now().ended], ['snow', dry + minute, dry]);
});

test('a relay cannot revive an interrupted request, but More can start another', async t => {
  const d = await screen(t, { saved: { 'weather.started': String(dry - minute), 'weather.more': (dry - minute) + ':3' } });
  await d.w.until(() => hooks.weather?.snows(), 2000);
  d.setMode('ambient');
  d.setMode('lively');
  d.receive({ 'weather.piles': 'fast' });
  assert.equal(d.now().more, 0);
  assert.equal(d.stopSnow(), false);
  assert.ok(d.moreSnow());
  assert.deepEqual(d.writes, [['weather.started', String(dry)], ['weather.more', dry + ':1']]);
  await d.w.until(() => hooks.weather?.snows(), 2000);
});

test('changing only the frequency cannot bring back a cut request', async t => {
  const started = dry - 30000;
  const d = await screen(t, { saved: { 'weather.started': String(started) } });
  await d.w.until(() => hooks.weather?.snows(), 2000);
  d.setMode('ambient');
  d.at(dry + 20000);
  d.setMode('lively');
  await d.w.play(200);
  assert.ok(!hooks.weather.snows());
  d.edit({ often: 'often' });
  await d.w.play(200);
  assert.equal(d.saved().started, started);
  assert.equal(d.now().started, 0);
  assert.ok(!hooks.weather.snows());
  assert.deepEqual(d.writes, [['weather.often', 'often']]);
  d.at(next(Date.now(), 'often') + minute);
  await d.w.until(() => hooks.weather.snows(), 2000);
});

// depthAt is for playing in the snow and reads zero as soon as play
// stops. Measure what remains in the heaps used by the drawing.
test('trying modes during a thaw keeps the same melt on the ground and on Bit', async t => {
  const tap = registerHooks({ load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith('weather/index.js?thaw')) return result;
    return { ...result, source: result.source.toString().replace('const counts = () => ({', `$&
      depth: field && [...field.heaps.values()].reduce((sum, heap) => sum + heap.h.reduce((a, b) => a + b, 0), 0),`) };
  } });
  const measured = await import('../engine/weather/index.js?thaw').finally(() => tap.deregister());
  const reference = [];
  async function melt(t, mode, returns) {
    const wall = first + 4 * minute;
    const d = await screen(t, { wall: wall - minute, weather: async () => measured,
      saved: { 'weather.started': String(first), 'weather.bottom': 'true' } });
    const bit = d.w.me('bit');
    await d.w.until(() => bit.idle && hooks.weather?.snows(), 8000);
    d.w.place('bit', WINDOW.id, 600);
    await d.w.play(200);
    d.at(wall);
    await d.w.frame(40);
    const sample = () => [d.rt.inspect.weatherCounts()?.depth ?? 0, hooks.weather?.cap(bit).length ?? 0];
    const before = sample();
    assert.ok(before[0] > 0 && before[1] > 3);
    d.setMode('ambient');
    for (let ms = 40; ms <= 10000; ms += 40) {
      d.at(wall + ms);
      if (returns.includes(ms)) d.setMode(mode);
      if (returns.length > 1 && ms === 3000) d.setMode('ambient');
      await d.w.frame(40);
      const now = sample();
      if (!mode) reference.push(now);
      else assert.deepEqual(now, reference[ms / 40 - 1], mode + ' at ' + ms);
      if (ms === 40) assert.ok(now[0] > 0 && now[1] === before[1]);
      if (ms === 10000) assert.deepEqual(now, [0, 0]);
    }
    assert.deepEqual(d.writes, []);
  }
  await t.test('uninterrupted', t => melt(t, null, []));
  assert.ok(reference.some(([, cap]) => cap > 0 && cap < reference[0][1]), 'the cap melts a little at a time');
  for (const mode of ['lively', 'relaxed', 'wild']) {
    for (const times of [[1000], [3000], [5000], [9000], [1000, 5000]]) {
      await t.test(mode + ' after ' + times.join(' and '), t => melt(t, mode, times));
    }
  }
});

for (const often of ['rarely', '10/6']) for (const overlap of [false, true]) {
  test(often + ' retires the whole ' + (overlap ? 'overlap' : 'natural shower') + ' through pause and resize', async t => {
    const start = next(noon, often), wall = start + minute;
    const request = overlap ? start - minute : 0;
    const saved = { 'weather.often': often, 'weather.started': String(request), 'weather.more': request + ':3' };
    const d = await screen(t, { saved, wall });
    const { w } = d, counts = d.rt.inspect.weatherCounts;
    await w.until(() => counts()?.flakes && counts().heaps, 2000);
    await w.until(() => w.me('bit').idle, 8000);
    w.place('bit', WINDOW.id, 600);
    const { ledge } = w.me('bit').anchor;
    const depth = () => {
      let sum = 0;
      for (let x = WINDOW.x1 + 2; x < WINDOW.x2; x += 4) sum += hooks.weather.depthAt(ledge, x);
      return sum;
    };
    assert.ok(depth() > 0);
    const before = d.saved();
    d.rt.pause();
    d.setMode('ambient');
    d.setMode('lively');
    assert.equal(d.stopSnow(), false);
    d.at(wall + 15000);
    d.rt.resume();
    await w.play(200);
    assert.equal(hooks.weather?.snows(), false);
    assert.equal(counts().heaps, 0);
    assert.equal(depth(), 0);
    w.screen.width += 200;
    const end = snowsUntil(wall, often, request);
    d.at(end - 1);
    await w.play(200);
    assert.equal(counts().flakes + counts().heaps, 0);
    assert.equal(depth(), 0);
    assert.equal(d.now().more, 0);
    d.at(next(end, often) + minute);
    await w.until(() => counts()?.flakes && counts().heaps, 2000);
    assert.ok(hooks.weather.snows());
    assert.deepEqual(d.saved(), before);
    assert.deepEqual(d.writes, []);
  });
}

test('snow shown in Ambient stays on the ground when the show ends in Lively', async t => {
  let wall = first + 4 * minute;
  const d = await screen(t, { wall, saved: { 'weather.started': String(first), 'weather.bottom': 'true' } });
  const bit = d.w.me('bit'), heaps = () => d.rt.inspect.weatherCounts()?.heaps ?? 0;
  const pass = async ms => { for (const end = wall + ms; wall < end;) { d.at(wall += 40); await d.w.frame(40); } };
  await d.w.until(() => bit.idle && hooks.weather?.snows(), 8000);
  await pass(1000);
  assert.ok(heaps() > 0);
  d.setMode('ambient');
  await pass(400);
  let answer;
  d.rt.showMe.play('bit', 'weather').then(a => { answer = a; });
  await pass(400);
  d.setMode('lively');
  for (let ms = 0; !answer && ms < 2 * minute; ms += 40) await pass(40);
  assert.equal(answer?.played, true);
  const lay = heaps();
  assert.ok(lay > 0);
  for (let ms = 40; ms <= 2 * SNOW_TIMES.clearing.heaps; ms += 40) {
    await pass(40);
    assert.ok(heaps() > lay / 2, `${heaps()} of ${lay} heaps are left after ${ms} ms`);
  }
});

test('continuous snow starts again after a visible thaw', async t => {
  const d = await screen(t, { saved: { 'weather.often': 'always', 'weather.started': String(dry - 4 * minute) } });
  const heaps = () => d.rt.inspect.weatherCounts()?.heaps;
  await d.w.until(heaps, 2000);
  d.setMode('ambient');
  d.at(dry + 1000);
  await d.w.play(200);
  assert.ok(heaps());
  d.setMode('lively');
  await d.w.play(200);
  assert.ok(heaps());
  d.at(dry + 10000);
  await d.w.until(() => hooks.weather?.snows(), 2000);
});

for (const often of ['always', '30/30']) test(often + ' starts afresh and More publishes the matching time', async t => {
  const started = dry - minute;
  const d = await screen(t, { saved: { 'weather.often': often, 'weather.started': String(started), 'weather.more': started + ':5' } });
  await d.w.until(() => d.rt.inspect.weatherCounts()?.heaps, 2000);
  d.setMode('ambient');
  if (often === 'always') {
    d.at(dry + minute);
    await d.w.play(200);
  }
  d.setMode('relaxed');
  await d.w.play(200);
  const restart = Date.now();
  assert.equal(d.now().started, restart);
  assert.equal(d.now().more, 0);
  assert.equal(d.rt.inspect.weatherCounts().heaps, 0);
  assert.deepEqual(d.writes, []);
  d.at(restart + 500);
  assert.ok(d.moreSnow());
  assert.deepEqual(d.writes, [['weather.started', String(restart)], ['weather.more', restart + ':1']]);
  assert.ok(d.stopSnow());
  d.setMode('ambient');
  d.setMode('lively');
  await d.w.play(200);
  assert.ok(!hooks.weather?.snows());
});

test('a failed load is tried again at the next change to snow', async t => {
  let calls = 0;
  const d = await screen(t, { weather: async () => { if (!calls++) throw Error('offline'); return snow; } });
  await d.w.play(200);
  assert.equal(calls, 1);
  assert.match(String(d.w.errors.shift()), /offline/);
  d.setMode('ambient');
  await d.w.play(200);
  assert.equal(calls, 1);
  d.setMode('lively');
  await d.w.play(200);
  assert.equal(calls, 2);
  assert.ok(hooks.weather);
  assert.deepEqual(d.writes, []);
});

const random = randomFrom(721);
for (let i = 0; i < 20; i++) test('change during load ' + i, async t => {
  let finish, calls = 0;
  const d = await screen(t, { wall: first + 1000, weather: () => ++calls > 1 ? snow : new Promise((ok, no) => {
    finish = () => i % 2 ? ok(snow) : no(Error('late'));
  }) });
  await d.w.until(() => finish, 1000);
  d.at(first + Math.floor(1000 + random() * minute));
  await d.w.play(16 + random() * 300);
  d.setMode('ambient');
  finish();
  await d.w.play(1000);
  assert.equal(calls, 1);
  assert.equal(hooks.weather, undefined);
  d.setMode('lively');
  await d.w.play(3000, 50);
  assert.ok(!hooks.weather?.snows());
  d.at(next(snowsUntil(Date.now(), 'rarely', 0), 'rarely') + minute);
  await d.w.until(() => hooks.weather?.snows(), 2000);
  assert.deepEqual(d.writes, []);
});
