// Snow on a monitor with nobody on it, while somebody is on another one (desktop/app/running.js, runtime/weather.js): when it snows there, what
// lies there and for how long, and that the page draws only while any of it changes. The real runtime and the real snow on a pretend
// clock.   node --test desktop/tests/empty-monitor.test.mjs
import test, { afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from '../../tools/live-runtime.mjs';
import { createRunning } from '../app/running.js';
import { createPacer } from '../app/pacing.js';
import { discoverLedges } from '../../engine/world.js';
import { nextSnow, showerAt } from '../../engine/weather/showers.js';
import { SNOW_TIMES } from '../../engine/weather/snow-times.js';

const { hooks } = await import('../../engine/hooks.js');
const snowfall = await import('../../engine/weather/index.js');
const SECOND = 1000, MINUTE = 60 * SECOND, NOON = Date.UTC(2031, 0, 5, 12), { lies, melts } = SNOW_TIMES.melting, asked = SNOW_TIMES.showers.asked;
const window = (x1, x2, y) => ({ surfaces: [{ id: 'w:top', ownerId: 'w', kind: 'edge', x1, x2, y }], occluders: [{ id: 'w', l: x1, r: x2, t: y, b: y + 200 }] });

let wall = NOON, live = null, loads = 0;
afterEach(async () => { await live?.stop(); live = null; mock.restoreAll(); });

// A monitor with these on it, each at its place on the floor. `others`: whether somebody is on another one. `snow`: what is chosen.
async function monitor({ ids = [], others = true, snow = {}, at = NOON, options = {}, world = window(300, 900, 500), saving = false } = {}) {
  await live?.stop();
  mock.restoreAll(); mock.method(Date, 'now', () => wall);
  wall = at; loads = 0;
  const its = { others, saving };
  live = await startLive({
    designs: { bit: design('bit') }, ...world, elsewhere: () => its.others, saving: () => its.saving,
    weather: async () => { loads++; return snowfall; },
    saved: { weather: 'snow', 'weather.often': 'rarely', 'weather.bottom': 'true', ...Object.fromEntries(Object.entries(snow).map(([field, value]) => [`weather.${field}`, String(value)])) },
    options: { companions: ids, alive: false, gatherings: 'never', ...options },
  });
  const { runtime, step } = live;
  return Object.assign(its, {
    runtime, screen: live.screen, errors: live.errors, needs: () => runtime.inspect.weatherNeeds(),
    async play(ms, each = 100) { for (let left = ms; left > 0; left -= each) { wall += Math.min(left, each); await step(1, Math.min(left, each)); } },
    pass(ms) { wall += ms; },
    // How high it lies there, at some places of the window.
    snow: () => { const top = discoverLedges().find(l => l.id === 'w:top'); return [360, 470, 600, 730, 840].map(x => hooks.weather?.depthAt?.(top, x) ?? 0); },
  });
}
const sum = list => list.reduce((a, b) => a + b, 0);

test('a monitor with nobody has the snow of one with somebody on it, all the while', async () => {
  const seen = [];
  for (const ids of [['bit'], []]) {
    const m = await monitor({ ids, at: NOON - 10 * SECOND, snow: { started: NOON } }), all = [];
    for (const until of [30 * SECOND, 3 * MINUTE, asked + 2 * MINUTE, lies, asked + lies + melts / 2, asked + lies + melts + MINUTE]) {
      while (wall < NOON + until) await m.play(Math.min(20 * SECOND, NOON + until - wall), 200);
      all.push({ snow: m.snow(), on: hooks.weather?.snows?.() ?? false });
    }
    assert.deepEqual(m.errors, []);
    seen.push(all);
  }
  const [somebody, nobody] = seen;
  assert.deepEqual(nobody.map(s => s.on), [true, true, false, false, false, false]);
  for (const [i, { snow }] of somebody.entries()) for (const [k, units] of snow.entries()) assert.ok(Math.abs(units - nobody[i].snow[k]) < 0.5, `${i}: ${snow} with somebody, ${nobody[i].snow} with nobody`);
  const amounts = nobody.map(s => sum(s.snow));
  assert.ok(amounts[0] < amounts[1] && amounts[1] < amounts[2] && amounts[3] > 0 && amounts[4] < amounts[3] && amounts[5] === 0, String(amounts));
});

test('with nobody on any monitor there is no weather, and nothing is loaded for it', async () => {
  const m = await monitor({ others: false, snow: { started: NOON } });
  await m.play(5 * SECOND);
  assert.equal(loads, 0);
  assert.equal(m.needs(), null);
  assert.equal(m.runtime.inspect.weatherCounts(), null);
  assert.equal(m.runtime.commands.stopSnow(), false);
  // Somebody appears on another one: from now on it snows here too. And it is over with the last one there.
  m.others = true;
  await m.play(3 * SECOND);
  assert.ok(m.runtime.inspect.weatherCounts().flakes > 0);
  m.others = false;
  assert.equal(m.needs(), null);
  assert.equal(m.runtime.inspect.weatherLevel(), 'still');
});

test('what a monitor with nobody needs of frames is known from the clock, also while it is paused', async () => {
  const m = await monitor({ snow: { often: 'sometimes' } });
  const end = NOON + 48 * 60 * MINUTE;
  let n = 0;
  m.runtime.pause();
  for (let at = nextSnow(NOON, end, 'sometimes', 0, 0); at < end && n < 8; n++) {
    wall = at - SECOND;
    const before = m.needs();
    wall = at;
    assert.equal(m.needs(), 'frames', `shower ${n} begins`);
    assert.notEqual(before, 'frames');
    const over = showerAt(at, 'sometimes', 0, 0).end;
    wall = over + 1;
    at = nextSnow(over + lies + melts, end, 'sometimes', 0, 0);
  }
  assert.equal(n, 8);
  assert.equal(loads, 0, 'asking loads nothing');
});

test('nobody throws, builds or holds out anything there, and nothing there can be grabbed', async () => {
  const m = await monitor({ snow: { often: 'always', started: NOON - 30 * MINUTE, piles: 'fast' } });
  await m.play(SECOND);
  let boxes = 0;
  m.runtime.on('hitRegions', list => { boxes += list.length; });
  for (let i = 0; i < 20; i++) {
    await m.play(20 * SECOND, 200);
    assert.equal(hooks.weather.ball(), null);
    assert.deepEqual(hooks.weather.snowmen().men, []);
    const { throws, hits, busy } = hooks.weather.throws();
    assert.deepEqual([throws, hits, busy], [0, 0, false]);
    live.input({ type: 'move', pointerId: 1, x: 600, y: 490 }); live.input({ type: 'down', pointerId: 1, x: 600, y: 490 }); live.input({ type: 'up', pointerId: 1, x: 600, y: 490 });
    m.pass(5 * MINUTE);
  }
  assert.ok(sum(m.snow()) > 0);
  assert.equal(boxes, 0);
  assert.deepEqual(m.errors, []);
});

test('in every mode it snows there as often as that mode has it, and the change to another one counts there too', async () => {
  const m = await monitor({ snow: { started: NOON + MINUTE }, options: { mode: 'lively', snowByMode: true } }), { commands } = m.runtime;
  const falls = () => m.runtime.inspect.weatherCounts()?.flakes > 0;
  await m.play(70 * SECOND);
  assert.ok(falls() && m.needs() === 'frames');
  commands.setMode('ambient');
  await m.play(12 * SECOND);
  assert.ok(!falls(), 'none in Ambient without its switch');
  assert.equal(sum(m.snow()), 0);
  assert.equal(m.needs(), null);
  m.runtime.setOptions({ weather: { calm: 'snow' } });
  commands.startShower();
  await m.play(3 * SECOND);
  assert.ok(falls());
  for (const mode of ['relaxed', 'wild', 'lively', 'ambient']) { commands.setMode(mode); await m.play(2 * SECOND); }
  assert.deepEqual(m.errors, []);
});

// ---------- when the page runs ----------
// The page as desktop/app/overlay.js has it: it hears once a second from the app, and draws with the times of its pacer.
function page(m, more = {}) {
  const canvas = live.canvas, it = { frames: 0, clears: 0, paused: false };
  const running = createRunning({ runtime: m.runtime, someone: () => m.runtime.inspect.cast.length > 0, elsewhere: () => m.others, clear: () => { it.clears++; canvas.ctx.clearRect(); }, later: fn => { it.soon = fn; }, ...more });
  m.runtime.on('frame', () => { it.frames++; });
  canvas.ctx.marks = [];
  m.runtime.pause();
  running.update(false, true);
  return Object.assign(it, {
    running, update: look => running.update(it.paused, look),
    // So many frames were drawn in that time.
    async goes(ms, each = 100) {
      const from = it.frames;
      for (let left = ms; left > 0; left -= SECOND) {
        for (let k = 0; k < SECOND; k += each) { await m.play(each, each); const { soon } = it; it.soon = null; if (soon) { live.pass(5); soon(); } }   // (what comes after a frame comes some ms later)
        if (!running.on) running.update(it.paused);
      }
      return it.frames - from;
    },
    // Whether anything is to be seen on the canvas.
    shows: () => canvas.ctx.marks.length > 0,
  });
}

test('an empty page draws while it snows and while the snow melts, and nothing while it only lies or there is none', async () => {
  const m = await monitor({ snow: { started: NOON + MINUTE } }), p = page(m);
  await p.goes(3 * SECOND);
  assert.equal(await p.goes(30 * SECOND), 0, 'before it snows');
  assert.ok(!p.shows());
  await p.goes(28 * SECOND);                                   // (it begins)
  assert.ok(await p.goes(30 * SECOND) > 250, 'while it snows');
  assert.ok(p.running.alone && p.shows());
  await p.goes(asked + MINUTE);
  assert.ok(sum(m.snow()) > 0);
  assert.equal(await p.goes(20 * MINUTE, 500), 0, 'while it lies');
  assert.ok(p.shows(), 'and it stays in sight');
  // A window moves: what lies there goes along with it, within a moment.
  Object.assign(m.screen, window(400, 1000, 450));
  p.update(true);
  const some = await p.goes(10 * SECOND);
  assert.ok(some > 0 && some < 60, String(some));
  assert.ok(p.shows());
  assert.equal(await p.goes(MINUTE), 0);
  m.pass(lies - 15 * MINUTE);
  assert.ok(await p.goes(MINUTE) > 0, 'while it melts');
  m.pass(melts);
  await p.goes(5 * SECOND);
  assert.equal(await p.goes(5 * MINUTE, 500), 0, 'when all has melted');
  assert.ok(!p.shows() && !p.running.alone);
  assert.deepEqual(m.errors, []);
});

test('while it snows and nothing of that shows, an empty page draws nothing, until something does', async () => {
  // To save the battery no flakes are made, and there is no edge for any snow to lie on.
  const nothing = { surfaces: [], occluders: [] }, m = await monitor({ world: nothing, saving: true, snow: { often: 'always', started: NOON - MINUTE, bottom: false } }), p = page(m);
  await p.goes(3 * SECOND);
  const { flakes, heaps } = m.runtime.inspect.weatherCounts();
  assert.deepEqual([hooks.weather.snows(), flakes, heaps], [true, 0, 0]);
  assert.equal(await p.goes(5 * MINUTE, 500), 0, 'with nothing of it to be seen');
  // A window comes: from now on some comes to lie there.
  Object.assign(m.screen, window(300, 900, 500));
  p.update(true);
  assert.ok(await p.goes(MINUTE) > 500, 'while it comes to lie on the window');
  assert.ok(sum(m.snow()) > 0 && p.shows());
  // It goes again with its snow. And the battery needn't be saved any more.
  Object.assign(m.screen, nothing);
  p.update(true);
  await p.goes(20 * SECOND);
  assert.equal(await p.goes(MINUTE), 0, 'without the window');
  m.saving = false;
  await p.goes(3 * SECOND);
  assert.ok(await p.goes(10 * SECOND) > 80, 'with flakes');
  assert.ok(m.runtime.inspect.weatherCounts().flakes > 0);
  assert.deepEqual(m.errors, []);
});

test('drawn again on a new canvas, what lies there is on it at once, also while the page rests', async () => {
  const m = await monitor({ snow: { started: NOON } }), p = page(m), { ctx } = live.canvas;
  await p.goes(asked + 2 * MINUTE);
  assert.ok(sum(m.snow()) > 0 && !p.running.on);
  ctx.marks = [];
  m.runtime.commands.redraw();
  assert.ok(p.shows());
  // And with the last one gone from the other monitors there is none of it on a new one.
  m.others = false; p.update(true);
  m.runtime.commands.redraw();
  assert.ok(!p.shows());
  assert.deepEqual(m.errors, []);
});

test('the last one leaves, and what lies there stays; with the last one on the other monitors it goes', async () => {
  const m = await monitor({ ids: ['bit'], snow: { started: NOON - 4 * MINUTE } }), p = page(m);
  assert.ok(p.running.on && !p.running.alone);
  await p.goes(3 * MINUTE);
  const before = sum(m.snow());
  assert.ok(before > 0);
  m.runtime.commands.remove('bit'); p.update();
  await p.goes(2 * SECOND);
  assert.ok(Math.abs(sum(m.snow()) - before) < 1 && p.shows());
  assert.equal(p.running.alone, true);
  await p.goes(2 * MINUTE);
  assert.equal(await p.goes(MINUTE), 0);
  // Somebody comes, with the page running as ever.
  m.runtime.commands.enter('bit', { side: 'left' }); p.update();
  assert.ok(p.running.on && !p.running.alone);
  assert.ok(await p.goes(2 * SECOND) >= 20);
  m.runtime.commands.remove('bit'); p.update();
  await p.goes(5 * SECOND);
  assert.ok(!p.running.on && p.shows());
  m.others = false; p.update(true);
  assert.ok(!p.running.on && !p.shows() && !p.running.alone);
  assert.equal(await p.goes(10 * SECOND), 0);
});

test('paused nothing is drawn, and after that there is what fell meanwhile', async () => {
  const m = await monitor({ snow: { started: NOON + 2 * MINUTE } }), p = page(m);
  await p.goes(5 * SECOND);
  p.paused = true; p.update();
  assert.equal(await p.goes(4 * MINUTE, 500), 0);
  p.paused = false; p.update(true);
  await p.goes(3 * SECOND);
  assert.ok(sum(m.snow()) > 0 && p.shows());
  // And when it snowed and stopped meanwhile.
  await p.goes(4 * MINUTE);
  p.paused = true; p.update();
  m.runtime.setOptions({ weather: { started: wall + MINUTE } });
  m.pass(10 * MINUTE);
  p.paused = false; p.update(true);
  await p.goes(3 * SECOND);
  assert.ok(sum(m.snow()) > 0 && p.shows());
});

test('with nobody elsewhere an empty page rests after a moment, as with one monitor, whatever the weather', async () => {
  const m = await monitor({ ids: ['bit'], others: false, snow: { often: 'always', started: NOON - MINUTE } }), p = page(m);
  await p.goes(5 * SECOND);
  m.runtime.commands.remove('bit'); p.update();
  const last = await p.goes(3 * SECOND);
  assert.ok(last >= 9 && last <= 12, String(last));
  assert.equal(p.clears, 1);
  for (const look of [false, true]) { p.update(look); assert.equal(await p.goes(5 * SECOND), 0); }
  assert.ok(!p.shows());
});

// ---------- how often ----------
test('snow alone is never drawn more often than falling snow, whatever asks for more', async () => {
  for (const [mode, most] of [['mains', 15], ['battery', 10], ['saver', 5]]) {
    let at = 0, next = null;
    const timers = new Map(), ceiling = { is: 'drift' };
    const pacer = createPacer({ level: () => 'active', ceiling: () => ceiling.is, mode, now: () => at, setTimer: (cb, ms) => { timers.set(cb, at + ms); return cb; }, clearTimer: cb => timers.delete(cb), requestFrame: cb => { next = cb; return 1; }, cancelFrame: () => { next = null; } });
    const count = boosts => {
      let n = 0;
      const draw = () => { n++; pacer.requestFrame(draw); };
      pacer.requestFrame(draw);
      for (const end = at + 2000; at < end; at += 4) {
        if (boosts) pacer.boost(500);
        for (const [cb, due] of [...timers]) if (due <= at) { timers.delete(cb); cb(); }
        if (next) { const cb = next; next = null; cb(at); }
      }
      return n;
    };
    for (const boosts of [false, true]) {
      ceiling.is = 'drift';
      const alone = count(boosts);
      assert.ok(alone >= most * 2 - 3 && alone <= most * 2 + 2, `${mode}: ${alone} in two seconds`);
      ceiling.is = 'fast';
      assert.ok(count(boosts) > alone + 5);
    }
  }
});
