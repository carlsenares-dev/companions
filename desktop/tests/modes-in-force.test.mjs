// What a person changed about the modes, all the way: the texts as they are saved, the desktop's own store, the runtime, and what the
// companions on that screen do then. And the same where it doesn't count, or doesn't any more: then the settings from before do.
import assert from 'node:assert/strict';
import test from 'node:test';
import { live, WINDOW } from '../../tools/lib/live.mjs';
import { createStore } from '../app/store.js';
import * as snow from '../../engine/weather/index.js';
import { can } from '../../engine/catalog.js';
import { hooks } from '../../engine/hooks.js';
import { order } from '../../engine/modes.js';
import { doing } from '../../engine/records.js';
import { nextSnow, snowsUntil } from '../../engine/weather/showers.js';

const minute = 60000, noon = Date.UTC(2026, 0, 5, 12), TAKEN = { 'modes.taken': '1' };
const first = nextSnow(noon, noon + 60000 * minute, 'rarely', 0), dry = snowsUntil(first, 'rarely', 0) + minute, falls = first + 10000;
const on = (mode, what, is) => ({ [`modes.${mode}`]: JSON.stringify({ on: { [what]: is } }) });

// The screen of one page. saved: what there was when it was opened. change(is): another page has changed it, and this is all of it now.
async function screen(t, { saved = TAKEN, settings = {}, inForce = true, ids = ['clawd', 'ares'], wall = dry, ...options } = {}) {
  const problems = [], store = createStore({ values: settings, savedModes: { is: saved, rev: 1 }, modesInForce: inForce, send: async () => {}, report: e => { problems.push(String(e)); } });
  t.mock.method(Date, 'now', () => wall);
  const world = await live(ids, {
    storage: store.storage, weather: async () => snow, host: { bind: store.bind }, surfaces: [{ ...WINDOW, ownerId: 'desk' }],
    occluders: [{ id: 'desk', l: WINDOW.x1, r: WINDOW.x2, t: WINDOW.y, b: 850, z: 1 }], ...options, options: { mode: 'lively', snowByMode: true, ...options.options },
  });
  let rev = 1;
  t.after(async () => { await world.close(); assert.deepEqual([world.errors.map(String), problems], [[], []]); });
  return {
    world, runtime: world.runtime, store, me: world.me, at(time) { wall = time; },
    change: is => store.hearModes({ is, rev: ++rev }),
    clocks: () => world.runtime.inspect.clocks.map(timer => timer.kind), snows: () => world.runtime.inspect.inForce().kind === 'snow',
  };
}

test('Fights saved as off in Lively are off there, and as before once what is saved doesn’t count any more', async t => {
  const it = await screen(t, { saved: { ...TAKEN, ...on('lively', 'fights', false) } });
  const fights = () => [it.clocks().includes('duel'), can(it.me('clawd'), 'fight.duel'), can(it.me('ares'), 'fight.duel')];
  assert.deepEqual([fights(), it.clocks().includes('party')], [[false, false, false], true]);
  it.runtime.commands.setMode('wild');
  assert.deepEqual(fights(), [true, true, true], 'another mode has a switch of its own');
  it.runtime.commands.setMode('lively');
  assert.deepEqual(fights(), [false, false, false]);
  it.change(on('lively', 'fights', false));
  assert.deepEqual(fights(), [true, true, true], 'without the mark');
  it.change({ ...TAKEN, ...on('lively', 'fights', false) });
  assert.deepEqual(fights(), [false, false, false]);
  it.change(TAKEN);
  assert.deepEqual(fights(), [true, true, true], 'Reset');
});

test('a companion’s own tick counts in that mode alone, for it alone', async t => {
  const it = await screen(t, { saved: { ...TAKEN, 'modes.of.clawd': '{"lively":{"does:fight.duel":false,"does:think":false}}', 'modes.all': '{"wild":{"does:think":false}}' } });
  const says = id => ['fight.duel', 'think'].map(what => can(it.me(id), what));
  assert.deepEqual([says('clawd'), says('ares')], [[false, false], [true, true]]);
  it.runtime.commands.setMode('wild');
  assert.deepEqual([says('clawd'), says('ares')], [[true, false], [true, false]]);
});

// The settings from before say the opposite of what is saved for the modes.
const before = { events: '{"fights":false}', 'companion.clawd': '{"does":{"think":false}}', weather: 'off' };
const opposite = { ...TAKEN, ...on('lively', 'parties', false), 'modes.of.clawd': '{"lively":{"does:think":true,"does:shuffle":false}}', 'modes.ambient': '{"on":{"snow":true,"fights":true}}' };
for (const [name, saved, inForce] of [['that isn’t in force', opposite, false], ['without the mark', { ...opposite, 'modes.taken': undefined }, true]]) {
  test(`what is saved for the modes ${name} changes nothing, not one step of anybody`, async t => {
    const steps = [];
    for (const is of [{}, saved]) await t.test(String(is === saved), async t => {
      const kept = Object.fromEntries(Object.entries(is).filter(([, text]) => text));
      const it = await screen(t, { saved: kept, settings: before, inForce, alive: true, ids: ['clawd', 'ares', 'bee'], options: { mode: 'lively' } }), seen = [];
      for (let k = 0; k < 90; k++) {
        if (k === 30) it.change({ ...kept, ...(is === saved && on('lively', 'naps', false)) });
        if (k === 60) it.runtime.commands.setMode('ambient');
        await it.world.play(1000, 40);
        seen.push(['clawd', 'ares', 'bee'].map(id => { const { x, y, gen, idle } = it.me(id); return [x, y, gen, idle, doing(it.me(id))?.id]; }), it.clocks(), it.snows(), Math.random());
      }
      assert.deepEqual([can(it.me('ares'), 'fight.duel'), can(it.me('clawd'), 'think'), it.snows()], [false, false, false]);
      steps.push(seen);
    });
    assert.deepEqual(steps[1], steps[0]);
  });
}

// ---------- snow ----------
const flakes = () => !!hooks.weather?.snows();
for (const mode of ['ambient', 'lively']) test(`in the middle of a shower Snow is switched off in ${mode}, and on again`, async t => {
  const other = mode === 'ambient' ? 'lively' : 'ambient', snows = { ...TAKEN, ...on(mode, 'snow', true) };
  const it = await screen(t, { wall: falls, options: { mode }, saved: snows }), { world } = it, [clawd, ares] = [it.me('clawd'), it.me('ares')];
  await world.until(flakes, 3000);
  it.change({ ...snows, ...on(other, 'snow', other === 'ambient') });
  await world.play(500);
  assert.ok(flakes() && it.snows(), 'the switch of another mode');
  it.change({ ...TAKEN, ...on(mode, 'snow', false) });
  assert.ok(!it.snows() && !can(clawd, 'weather') && !can(ares, 'weather'));
  await world.play(3000);
  assert.ok(!flakes(), 'no new flake');
  // On again: the shower that was ended doesn't come back, the next one comes.
  it.change(snows);
  assert.ok(it.snows() && can(clawd, 'weather'));
  await world.play(1000);
  assert.ok(!flakes(), 'the shower that was ended');
  it.at(nextSnow(dry, dry + 60000 * minute, 'rarely', 0) + 5000);
  await world.until(flakes, 90000);
});

test('Snow switched off and on while nobody is on the screen: what was to be seen there goes, and the next shower comes', async t => {
  const it = await screen(t, { wall: falls, ids: ['clawd'], saved: TAKEN }), { world, runtime } = it, { weatherNeeds, weatherSeen } = runtime.inspect;
  await world.until(() => flakes() && weatherSeen(), 20000);
  runtime.stop();
  it.change({ ...TAKEN, ...on('lively', 'snow', false) });
  assert.equal(weatherNeeds(), 'frames', 'the picture of it has to go');
  runtime.start();
  for (let wall = falls; weatherNeeds(); wall += 5000) { assert.ok(wall < falls + 60 * minute, 'it never goes'); it.at(wall); await world.play(200); }
  assert.ok(!weatherSeen());
  runtime.stop();
  it.change(TAKEN);
  const next = nextSnow(dry, dry + 60000 * minute, 'rarely', 0) + 5000;
  it.at(next);
  assert.equal(weatherNeeds(), 'frames');
  runtime.start();
  await world.until(flakes, 20000);
});

test('“Snow now” in a mode without snow: they play in it, and it ends with the shower or with the mode, also for one that has snow', async t => {
  const it = await screen(t, { wall: dry, options: { mode: 'ambient' }, saved: { ...TAKEN, ...on('ambient', 'snow', false) } }), { world, store } = it, clawd = it.me('clawd');
  const snowNow = () => { store.apply('weather.started', String(dry)); store.apply('weather.once', JSON.stringify({ mode: 'ambient', started: dry })); };
  assert.ok(!can(clawd, 'weather'));
  snowNow();
  await world.until(flakes, 5000);
  assert.ok(can(clawd, 'weather'));
  it.change({ ...TAKEN, ...on('ambient', 'snow', false), 'modes.of.clawd': '{"ambient":{"does:weather":false}}' });
  assert.deepEqual([flakes(), can(clawd, 'weather'), can(it.me('ares'), 'weather')], [true, false, true], 'who doesn’t play in snow doesn’t then');
  it.runtime.commands.setMode('lively');
  await world.play(3000);
  assert.ok(it.snows() && !flakes(), 'another mode, which has snow of its own');
});

test('how often it snows is “rarely” in all four as long as nobody chose, and then what was chosen', async t => {
  const all = Object.assign({ ...TAKEN }, ...order.map(mode => on(mode, 'snow', true))), it = await screen(t, { saved: all }), now = () => it.runtime.inspect.inForce();
  for (const often of ['rarely', 'often']) {
    if (often === 'often') it.store.apply('weather.often', 'often');
    for (const mode of order) { it.runtime.commands.setMode(mode); assert.deepEqual([now().kind, now().often], ['snow', often], mode); }
  }
});
