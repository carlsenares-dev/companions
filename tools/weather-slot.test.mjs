// The weather's place in the runtime (runtime/weather.js, README.md: Weather): when the host's module is asked for, what of
// it is called and in which order, what is saved, and that nothing going wrong in there touches the companions. The
// weather itself is a stand-in that keeps what it's asked.   node --test tools/weather-slot.test.mjs
import test, { afterEach, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { startLive, design } from './live-runtime.mjs';
import * as standIn from './lib/stand-in-weather.mjs';

const { hooks } = await import('../engine/hooks.js');
const stage = await import('../engine/stage.js');
const { discoverLedges } = await import('../engine/world.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js');
const { nextSnow, snowsUntil } = await import('../engine/weather/showers.js');
const { SHOWER_AGO, WEATHER_KINDS, WEATHER_OFTEN, WEATHER_PILES, helpingsOf, oneMore } = await import('../engine/weather-options.js');
const fx = await import('../engine/particles.js');
const { tick } = await import('../engine/core.js');
const { props, drawStage } = stage;

const { calls, plan } = standIn;
const NOON = Date.UTC(2026, 0, 5, 12), LAYERS = ['drawBehind', 'drawFeet', 'drawFront'], FRAME = ['step', ...LAYERS];
const BIT = design('bit').body.palette.B;

let wall = NOON, live = null, loads = 0;
beforeEach(() => {
  mock.method(Date, 'now', () => wall);
  wall = NOON; loads = 0;
  // It takes its place among the hooks, as the weather does, and gives it back.
  Object.assign(plan, { createWeather: () => { hooks.weather = { falling: () => true }; }, destroy: () => { delete hooks.weather; } });
});
afterEach(async () => {
  await live?.stop(); live = null;
  mock.restoreAll();
  const left = hooks.weather;
  delete hooks.weather; calls.length = 0;
  for (const name of Object.keys(plan)) delete plan[name];
  assert.equal(left, undefined, 'nothing of it stays among the hooks');
});

const load = async () => { loads++; return standIn; };
// These companions, resting, with weather to be had. `saved`: what the storage holds. `sets`: what is saved from then on, in order.
async function screen({ ids = ['bit'], weather = load, options = {}, ...rest } = {}) {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), weather, options: { companions: ids, alive: false, gatherings: 'never', ...options }, ...rest });
  const { saved } = live, set = saved.set.bind(saved);
  live.sets = []; live.ended = [];
  live.runtime.on('change', change => { if (change.type === 'weather-failed') live.ended.push(change.text); });
  saved.set = (key, value) => { live.sets.push([key, value]); return set(key, value); };
  await live.step(60);
  return live.runtime;
}
const choose = weather => live.runtime.setOptions({ weather });
const chosen = () => live.runtime.getOptions().weather;
// The names of what it was asked since the last look.
const asked = () => calls.splice(0).map(([name]) => name);
const quiet = async (why, frames = 5) => { calls.length = 0; await live.step(frames); assert.deepEqual(asked(), [], why); };
// Snowing, with all of the start behind it.
async function snowing(setup) {
  const runtime = await screen(setup);
  calls.length = 0;
  choose({ kind: 'snow' });
  await live.step(4);
  assert.deepEqual(asked().slice(0, 6), ['createWeather', 'set', ...FRAME]);
  return runtime;
}

test('the names of the choices', () => {
  assert.deepEqual(WEATHER_KINDS, ['off', 'snow']);
  assert.deepEqual(WEATHER_OFTEN, ['rarely', 'sometimes', 'often']);
  assert.deepEqual(WEATHER_PILES, ['slowly', 'fast']);
  assert.deepEqual(Object.keys(SNOW_WEATHER.piles), WEATHER_PILES, 'the snow has a number for each');
});

test('how many helpings of snow a saved word means: those of that very shower, however many, and none for whatever else is saved there', () => {
  for (const [saved, n] of [['1234:0', 0], ['1234:1', 1], ['1234:8', 8], ['1234:9', 9], ['1234:5000', 5000]]) assert.equal(helpingsOf(saved, 1234), n, saved);
  // (Nobody pressed as often as that: whatever number is made of it, one can be added to it.)
  for (const digits of [7, 16, 30, 400]) { const n = helpingsOf(`1234:${'9'.repeat(digits)}`, 1234); assert.ok(n >= 1e5 && Number.isSafeInteger(n + 1), `${digits} digits: ${n}`); }
  for (const other of [undefined, null, '', ':', '1234', '1234:', ':3', '1235:3', '1234:-1', '1234:2.5', '1234:3:3', ' 1234:3', '1234:3 ', '1234:three', '1234:0x3', '1e3:3', 'NaN:3', 3, 1234, {}, [], true]) assert.equal(helpingsOf(other, 1234), 0, JSON.stringify(other));
  for (const started of [0, NaN, -1234, undefined]) assert.equal(helpingsOf(`${started}:3`, started), 0, `none was asked for: ${started}`);
  assert.equal(helpingsOf('1234.5:3', 1234.5), 3, "a time of a host's that is no whole number");
});

test('one more of them is for the shower that was asked for last while a minute or more of it is left, else for a new one', () => {
  assert.equal(SNOW_WEATHER.showers.asked - SHOWER_AGO, 60000);
  for (const [started, more, next] of [
    [NOON, 0, { more: `${NOON}:1` }], [NOON - SHOWER_AGO, 0, { more: `${NOON - SHOWER_AGO}:1` }], [NOON - 1000, 3, { more: `${NOON - 1000}:4` }], [NOON - 1000, 7, { more: `${NOON - 1000}:8` }], [NOON - 1000, 8, { more: `${NOON - 1000}:9` }], [NOON - SHOWER_AGO, 4000, { more: `${NOON - SHOWER_AGO}:4001` }],
    [NOON - SHOWER_AGO - 1, 3, { started: NOON, more: `${NOON}:1` }], [NOON - SHOWER_AGO - 1, 8, { started: NOON, more: `${NOON}:1` }], [0, 0, { started: NOON, more: `${NOON}:1` }], [NOON + 1000, 2, { started: NOON, more: `${NOON}:1` }],
  ]) assert.deepEqual(oneMore({ started, more }, NOON), next, `${more} for the one ${(NOON - started) / 1000} s ago`);
});

test('off, as it is at first: the module is never asked for, and nothing is called', async () => {
  const runtime = await screen();
  assert.equal(runtime.hasWeather, true);
  assert.deepEqual(chosen(), { kind: 'off', often: 'sometimes', started: 0, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  choose({ often: 'often' });
  await quiet('off');
  assert.equal(runtime.inspect.weatherLevel(), 'still');
  assert.equal(runtime.inspect.weatherCounts(), null);
  assert.equal(loads, 0);
});

test('a host without the module: the choice is kept, and nothing comes of it', async () => {
  const runtime = await screen({ weather: null });
  assert.equal(runtime.hasWeather, false);
  choose({ kind: 'snow' });
  runtime.commands.startShower();
  await live.step(5);
  assert.deepEqual(chosen(), { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  assert.equal(live.saved.get('weather'), 'snow');
  assert.equal(runtime.inspect.weatherLevel(), 'still');
  assert.deepEqual(live.errors, []);
});

test('the module is asked for once weather is wanted, the runtime runs and somebody is on screen', async () => {
  const runtime = await screen();
  runtime.setOnScreen('bit', false);
  choose({ kind: 'snow' });
  await live.step(5);
  assert.equal(loads, 0, 'nobody on screen');
  runtime.pause();
  runtime.setOnScreen('bit', true);
  await live.step(5);
  assert.equal(loads, 0, 'paused');
  runtime.resume();
  await live.step(5);
  assert.equal(loads, 1);
  assert.deepEqual(asked().slice(0, 2), ['createWeather', 'set']);
  choose({ kind: 'off' }); await live.step(5);
  choose({ kind: 'snow' }); await live.step(5);
  assert.equal(loads, 1, 'it is here from then on');
});

test('snow saved from the last time begins by itself', async () => {
  await screen({ saved: { weather: 'snow', 'weather.often': 'rarely', 'weather.started': '1234' } });
  assert.deepEqual(calls[1], ['set', { kind: 'snow', often: 'rarely', started: 1234, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  assert.deepEqual(live.sets, [], 'nothing is saved again');
});

test('each call in its place in a frame, and in this order from the first to the last', async () => {
  const runtime = await screen();
  const seen = {}, THING = '#010203', FRONT = '#040506', EFFECT = '#070809';
  const paint = color => () => { live.canvas.ctx.fillStyle = color; live.canvas.ctx.fillRect(0, 0, 9, 9); };
  props.add({ kind: 'mine', owner: null, alpha: 1, draw: paint(THING), drawFront: paint(FRONT) });
  fx.emit({ kind: 'square', x: 50, y: 50, life: 1e9, color: EFFECT });
  for (const layer of LAYERS) plan[layer] = () => { seen[layer] = Object.entries({ thing: THING, bit: BIT, front: FRONT, effect: EFFECT }).filter(([, color]) => live.painted(color)).map(([name]) => name); };
  let frameAt = null;
  runtime.on('frame', now => { frameAt = now; });
  await live.step();
  choose({ kind: 'snow' });
  await live.step(2);
  assert.deepEqual(calls.map(([name]) => name), ['createWeather', 'set', ...FRAME]);
  assert.deepEqual(calls[1][1], { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  for (const [name, now] of calls.slice(2)) assert.equal(now, frameAt, `${name} gets the runtime's time`);
  assert.deepEqual(seen, { drawBehind: [], drawFeet: ['thing', 'bit'], drawFront: ['thing', 'bit', 'front', 'effect'] });
  asked();
  assert.equal(runtime.inspect.weatherLevel(), 'active');
  plan.level = () => 'fast';
  assert.equal(runtime.inspect.weatherLevel(), 'fast');
  assert.deepEqual(asked(), ['level', 'level']);
  assert.equal(runtime.inspect.weatherCounts(), null, "this one doesn't say");
  await live.step(2);
  assert.deepEqual(asked(), [...FRAME, ...FRAME], 'told what is chosen only when that changes');

  let melted = false;
  plan.over = () => melted;
  choose({ kind: 'off' });
  await live.step(2);
  assert.deepEqual(calls[0], ['set', { kind: 'off', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  assert.deepEqual(asked(), ['set', 'step', 'over', ...LAYERS, 'step', 'over', ...LAYERS], 'it melts');
  melted = true;
  await live.step();
  assert.deepEqual(asked(), ['step', 'over', 'destroy']);
  await quiet('gone');
  assert.equal(runtime.inspect.weatherLevel(), 'still');
  assert.deepEqual(live.errors, []);
  props.clear();
});

// What is drawn on the stage and by the weather in one frame, in order: things with these layers and no owner.
async function drawnWith(layers) {
  for (const layer of layers) props.add({ kind: 'mine', owner: null, alpha: 1, layer, draw: () => calls.push([layer]) });
  calls.length = 0;
  await live.step();
  props.clear();
  return asked().filter(name => name !== 'step');
}
test('the heaps come over the things with a negative layer and under all others, once a frame', async () => {
  await snowing();
  let drawing;
  plan.drawBehind = () => { ({ drawing } = stage); };
  assert.deepEqual(await drawnWith([undefined, -1, 2, 0, -2]), [-2, -1, 'drawBehind', undefined, 0, 2, 'drawFeet', 'drawFront']);
  assert.equal(drawing, null, 'it is no thing of the stage');
  assert.deepEqual(await drawnWith([]), LAYERS);
  assert.deepEqual(await drawnWith([-1, -1]), [-1, -1, ...LAYERS]);
  assert.deepEqual(await drawnWith([1]), ['drawBehind', 1, 'drawFeet', 'drawFront']);
});

test('the heaps come over the castle', async () => {
  let castle = null;
  plan.drawBehind = () => { castle = live.canvas.ctx.colors.size; };
  await snowing({ home: { x: 900, scale: 4, doorX: 940 } });
  assert.ok(castle > 0);
  await live.stop();
  await snowing();
  assert.equal(castle, 0, 'nothing else is there yet');
});

test('the stage without anything in between is drawn as ever', async () => {
  await screen();
  const drawn = [];
  for (const layer of [undefined, -1, 0]) props.add({ kind: 'mine', owner: null, alpha: 1, layer, draw: now => drawn.push([layer, now]) });
  drawStage(7);
  assert.deepEqual(drawn.splice(0), [[-1, 7], [undefined, 7], [0, 7]]);
  assert.equal(stage.drawing, null);
  drawStage(8, now => drawn.push(['between', now]));
  assert.deepEqual(drawn, [[-1, 8], ['between', 8], [undefined, 8], [0, 8]]);
  props.clear();
});

test('it steps after the world was read and before anybody moves with it', async () => {
  const surfaces = [{ id: 'shelf', kind: 'edge', x1: 100, x2: 700, y: 500 }];
  await snowing({ surfaces, options: { initialSpots: { bit: { surfaceId: 'shelf' } } } });
  let shelf, bit;
  plan.step = () => { shelf = discoverLedges().find(l => l.id === 'shelf').geom().y; bit = live.all.bit.y; };
  surfaces[0] = { ...surfaces[0], y: 480 };
  await live.step();
  assert.deepEqual([shelf, bit], [480, 500]);
  assert.equal(live.all.bit.y, 480);
});

test('what it is given: who is on screen, the time without input, and the wall clock', async () => {
  let host;
  const make = plan.createWeather;
  plan.createWeather = given => { host = given; make(); };
  await snowing({ ids: ['bit', 'duck'] });
  assert.deepEqual(host.cast().map(c => c.design.id), ['bit', 'duck']);
  live.runtime.setOnScreen('duck', false);
  assert.deepEqual(host.cast().map(c => c.design.id), ['bit']);
  live.input({ type: 'idle', ms: 40000 });
  assert.equal(host.idle(), 40000, "the computer's");
  await live.step();
  assert.equal(host.idle(), 40033);
  live.input({ type: 'key' });
  assert.equal(host.idle(), 0);
  wall += 5000;
  assert.equal(host.wallNow(), NOON + 5000);
  host.report(new Error('got over it'));
  assert.equal(live.errors.length, 1);
  asked();
  await live.step();
  assert.deepEqual(asked(), FRAME, 'and it goes on');
});

test('whether the computer saves power is asked of the host each time; without an answer it does not', async () => {
  let host, saves = false;
  const make = plan.createWeather;
  plan.createWeather = given => { host = given; make(); };
  await snowing({ saving: () => saves });
  assert.equal(host.saving(), false);
  saves = true;
  assert.equal(host.saving(), true);
  await live.stop();
  await snowing();
  assert.equal(host.saving(), false);
});

test('what the host says about the big snowballs reaches the weather as it is, and a host without it says nothing', async () => {
  let host;
  const make = plan.createWeather, bigSnow = { alone: () => true, covers() {} };
  plan.createWeather = given => { host = given; make(); };
  await snowing({ bigSnow });
  assert.equal(host.bigSnow, bigSnow);
  await live.stop();
  await snowing();
  assert.equal(host.bigSnow, null);
});

test('nothing is called with nobody on screen or paused; a change meanwhile is told first', async () => {
  const runtime = await snowing();
  runtime.setOnScreen('bit', false);
  await quiet('nobody on screen');
  assert.equal(runtime.inspect.weatherLevel(), 'still');
  assert.ok(!live.painted(BIT));
  runtime.setOnScreen('bit', true);
  await live.step();
  assert.deepEqual(asked(), FRAME, 'the same one goes on');
  runtime.pause();
  choose({ often: 'often' });
  await quiet('paused');
  assert.equal(runtime.inspect.weatherLevel(), 'still');
  assert.deepEqual(asked(), []);
  runtime.resume();
  await live.step();
  assert.deepEqual(asked(), ['set', ...FRAME]);
});

test('one that comes on screen in the middle of a frame: it is drawn from the next one on', async () => {
  const runtime = await snowing();
  runtime.setOnScreen('bit', false);
  await live.step(2);
  asked();
  let come = () => { come = () => {}; runtime.setOnScreen('bit', true); };
  // (Asked in every frame, after the weather's step.)
  const session = { get last() { come(); return null; }, set last(at) {} };
  Object.defineProperty(runtime.inspect.clocks, 'last', Object.getOwnPropertyDescriptor(session, 'last'));
  await live.step();
  assert.deepEqual(asked(), []);
  await live.step();
  assert.deepEqual(asked(), FRAME);
});

test('one that fails while everybody is drawn takes no weather along; the last one does', async () => {
  const runtime = await snowing({ ids: ['bit', 'duck'] });
  live.all.duck.pose.swap = () => { throw new Error('broken'); };
  await live.step();
  assert.deepEqual(asked(), ['step', 'drawBehind', ...LAYERS], 'the frame is drawn again');
  live.all.bit.pose.swap = () => { throw new Error('broken'); };
  await live.step();
  assert.deepEqual(asked(), ['step', 'drawBehind'], 'nobody is left to draw it for');
  assert.deepEqual(live.failed().map(c => c.id), ['duck', 'bit']);
  assert.equal(runtime.inspect.weatherLevel(), 'still');
});

// ---------- what goes wrong ----------

// In this frame everybody is drawn, and nothing of the weather any more. `last`: what it was asked last.
async function drawnWithout(what, last = [what, 'destroy'], text = 'broken') {
  const EFFECT = '#070809';
  fx.emit({ kind: 'square', x: 50, y: 50, life: 1e9, color: EFFECT });
  await live.step();
  assert.deepEqual(asked().slice(-last.length), last);
  assert.ok(live.painted(BIT), `${what}: Bit is drawn in the same frame`);
  assert.ok(live.painted(EFFECT), `${what}: the effects are drawn in the same frame`);
  assert.ok(!live.painted('#ABCDEF'), `${what}: nothing of the weather is`);
  assert.equal(live.canvas.ctx.saved, 0, `${what}: the canvas is as it should be`);
  assert.deepEqual(live.errors.map(e => e.message), [text], `${what}: reported once`);
  assert.deepEqual(live.ended, [text], `${what}: the host hears of it once`);
  assert.equal(hooks.weather, undefined, `${what}: gone from the hooks`);
  assert.equal(live.runtime.inspect.weatherLevel(), 'still');
  await quiet(`${what}: not asked again`, 20);
  assert.equal(live.errors.length, 1);
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(live.cast.map(c => c.design.id), ['bit']);
}
const broken = () => { throw new Error('broken'); };
// It comes back, from the module that is here already.
async function comesBack(change) {
  for (const name of ['set', 'step', ...LAYERS, 'level', 'over']) delete plan[name];
  Object.assign(plan, { createWeather: () => { hooks.weather = {}; }, destroy: () => { delete hooks.weather; } });
  change();
  await live.step(2);
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME, ...FRAME]);
  assert.equal(loads, 1);
}

for (const what of ['set', ...FRAME]) {
  for (const alsoAtTheEnd of [false, true]) {
    test(`an error in ${what}${alsoAtTheEnd ? ', and in destroy too' : ''}`, async () => {
      const runtime = await snowing();
      plan[what] = () => {
        const { ctx } = live.canvas;
        ctx.save(); ctx.fillStyle = '#ABCDEF';
        if (LAYERS.includes(what)) ctx.fillRect(0, 0, 9, 9); else ctx.restore();
        broken();
      };
      if (alsoAtTheEnd) plan.destroy = () => { throw new Error('broken at the end'); };
      choose({ often: 'often' });
      await drawnWithout(what);
      await comesBack(() => runtime.commands.startShower());
    });
  }
}

test('an error in drawBehind: the thing drawn right before it stays, and so does its owner', async () => {
  await snowing();
  const mine = { kind: 'mine', owner: live.all.bit, alpha: 1, layer: -1, draw() {} };
  props.add(mine);
  plan.drawBehind = broken;
  await drawnWithout('drawBehind');
  assert.ok(props.has(mine));
  props.clear();
});

test('an error in createWeather, after it had taken its place', async () => {
  await screen();
  plan.createWeather = () => { hooks.weather = {}; broken(); };
  choose({ kind: 'snow' });
  await live.step();
  await drawnWithout('createWeather', ['createWeather']);
  await comesBack(() => choose({ often: 'rarely' }));
});

test('an error in level: the next frame comes soon, without it', async () => {
  const runtime = await snowing();
  plan.level = broken;
  assert.equal(runtime.inspect.weatherLevel(), 'active');
  assert.deepEqual(asked(), ['level', 'destroy']);
  await drawnWithout('level', []);
  await comesBack(() => choose({ often: 'rarely' }));
});

test('an error in over', async () => {
  await snowing();
  plan.over = broken;
  choose({ kind: 'off' });
  await drawnWithout('over');
  await comesBack(() => choose({ kind: 'snow' }));
});

test('an error in destroy, once it has melted', async () => {
  await snowing();
  plan.destroy = () => { throw new Error('broken at the end'); };
  choose({ kind: 'off' });
  await drawnWithout('destroy', ['over', 'destroy'], 'broken at the end');
  await comesBack(() => choose({ kind: 'snow' }));
});

test('an error in destroy when the runtime goes', async () => {
  await snowing();
  plan.destroy = broken;
  const { errors } = live;
  await live.stop(); live = null;
  assert.deepEqual(errors.map(e => e.message), ['broken']);
  assert.equal(hooks.weather, undefined);
});

const NOT_LOADED = {
  'a module that can not be had': async () => { throw new Error('not found'); },
  'a loader that throws': () => { throw new Error('not found'); },
  'a module that is none': async () => undefined,
  'a module without createWeather': async () => ({}),
  'a loader that fails without a reason': async () => { throw undefined; },
};
for (const [what, failing] of Object.entries(NOT_LOADED)) {
  test(`${what}: reported once, and tried again when the choice changes`, async () => {
    let works = false;
    await screen({ weather: () => { loads++; return works ? standIn : failing(); } });
    choose({ kind: 'snow' });
    await live.step(30);
    assert.equal(loads, 1);
    assert.equal(live.errors.length, 1);
    assert.equal(live.ended.length, 1);
    assert.deepEqual(asked(), []);
    assert.ok(live.painted(BIT));
    assert.deepEqual(live.failed(), []);
    works = true;
    choose({ kind: 'off' }); await live.step(5);
    choose({ kind: 'snow' }); await live.step(5);
    assert.equal(loads, 2);
    assert.deepEqual(asked().slice(0, 2), ['createWeather', 'set']);
    assert.equal(live.errors.length, 1);
  });
}

// ---------- what happens while it loads ----------

// A loader whose module comes when the test says so.
function slowly() {
  const waiting = [];
  return { weather: () => { loads++; return new Promise((come, fail) => waiting.push({ come: () => come(standIn), fail: () => fail(new Error('not found')) })); }, waiting };
}
async function whileLoading(meanwhile) {
  const { weather, waiting } = slowly(), runtime = await screen({ weather });
  choose({ kind: 'snow' });
  await live.step(2);
  assert.equal(waiting.length, 1);
  await meanwhile(runtime);
  return { runtime, module: waiting[0], waiting };
}

test('switched off while it loads', async () => {
  const { module } = await whileLoading(async () => { choose({ kind: 'off' }); await live.step(2); });
  module.come();
  await quiet('off again');
  choose({ kind: 'snow' });
  await live.step();
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME]);
  assert.equal(loads, 1);
});

test('switched off and on again while it loads: one of it, with the latest choice', async () => {
  const { module } = await whileLoading(async () => {
    choose({ kind: 'off' }); await live.step(2);
    wall += 1000;
    choose({ kind: 'snow', often: 'often' }); await live.step(2);
  });
  module.come();
  await live.step(3);
  assert.deepEqual(calls[1], ['set', { kind: 'snow', often: 'often', started: NOON + 1000, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME, ...FRAME]);
  assert.equal(loads, 1);
});

test('switched off and on again while it loads, and that load fails: asked for once more, for the latest choice', async () => {
  const { module, waiting } = await whileLoading(async () => {
    choose({ kind: 'off' }); await live.step(2);
    wall += 1000;
    choose({ kind: 'snow', often: 'often' }); await live.step(2);
  });
  module.fail();
  await live.step(3);
  assert.equal(loads, 2);
  assert.deepEqual(live.ended, [], 'the choice that failed is not the one that counts');
  waiting[1].come();
  await live.step(3);
  assert.deepEqual(calls[1], ['set', { kind: 'snow', often: 'often', started: NOON + 1000, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME, ...FRAME]);
});

test('paused while it loads', async () => {
  const { runtime, module } = await whileLoading(async rt => { rt.pause(); });
  module.come();
  await quiet('paused');
  runtime.resume();
  await live.step();
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME]);
});

test('everybody leaves while it loads', async () => {
  const { runtime, module } = await whileLoading(async rt => { rt.setOnScreen('bit', false); });
  module.come();
  await quiet('nobody on screen');
  runtime.setOnScreen('bit', true);
  await live.step();
  assert.deepEqual(asked(), ['createWeather', 'set', ...FRAME]);
});

for (const how of ['come', 'fail']) {
  test(`destroyed while it loads, and the next runtime snows already when the module ${how === 'come' ? 'comes' : 'fails'}`, async () => {
    const { module } = await whileLoading(async () => {});
    const { errors } = live;
    await live.stop();
    await snowing();
    const { weather } = hooks;
    assert.ok(weather);
    asked();
    module[how]();
    await setImmediate();
    assert.equal(hooks.weather, weather, "the next one's stays");
    await live.step();
    assert.deepEqual(asked(), FRAME);
    assert.deepEqual([...errors, ...live.errors], []);
  });
}

test('destroyed while it snows: given back once, and the next runtime begins anew', async () => {
  await snowing();
  await live.stop();
  assert.deepEqual(asked(), ['destroy']);
  assert.equal(hooks.weather, undefined);
  await snowing();
  assert.equal(loads, 2);
});

// ---------- the choice ----------

test('switching it on begins a shower now, unless its time comes along', async () => {
  await screen();
  wall = NOON + 1; choose({ kind: 'snow' });
  assert.deepEqual(chosen(), { kind: 'snow', often: 'sometimes', started: NOON + 1, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  wall = NOON + 2; choose({ kind: 'snow' });
  assert.equal(chosen().started, NOON + 1, 'on already');
  wall = NOON + 3; choose({ often: 'often' });
  assert.deepEqual(chosen(), { kind: 'snow', often: 'often', started: NOON + 1, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  choose({ kind: 'off' });
  assert.deepEqual(chosen(), { kind: 'off', often: 'often', started: NOON + 1, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  choose({ kind: 'snow', started: 77 });
  assert.equal(chosen().started, 77);
  choose({ kind: 'off' }); choose({ kind: 'snow', started: 0 });
  assert.equal(chosen().started, 0, 'never is a time too');
  choose({ kind: 'off' }); choose({ kind: 'snow', started: undefined });
  assert.equal(chosen().started, NOON + 3);
});

test('"Let it snow now": a shower from now on, and nothing while it is off', async () => {
  const runtime = await screen();
  runtime.commands.startShower();
  assert.deepEqual(chosen(), { kind: 'off', often: 'sometimes', started: 0, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  assert.deepEqual(live.sets, []);
  choose({ kind: 'snow' });
  await live.step(3);
  wall += 60000; asked();
  runtime.commands.startShower();
  assert.equal(chosen().started, NOON + 60000);
  await live.step();
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON + 60000, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  assert.deepEqual(asked(), ['set', ...FRAME]);
});

test('"More snow now": saved as a number of helpings with the shower they are for, that first; and there always is one more', async () => {
  const runtime = await screen(), { moreSnow } = runtime.commands;
  assert.equal(moreSnow(), false); assert.deepEqual([live.sets, chosen().more], [[], 0], 'nothing while it is off');
  choose({ kind: 'snow', started: NOON - 1000 }); await live.step(3); live.sets.length = 0; asked();
  // The shower that is on gets one more with every press, and stays the one it is.
  for (let n = 1; n <= 20; n++) {
    assert.equal(moreSnow(), true);
    assert.deepEqual([live.sets.splice(0), chosen().more, chosen().started], [[['weather.more', `${NOON - 1000}:${n}`]], n, NOON - 1000]);
  }
  await live.step();
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON - 1000, ended: 0, more: 20, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  // Near its end, or after it, another one begins, with a first helping.
  wall = NOON - 1000 + SHOWER_AGO + 1; asked();
  assert.equal(moreSnow(), true);
  assert.deepEqual(live.sets.splice(0), [['weather.started', String(wall)], ['weather.more', `${wall}:1`]]);
  await live.step();
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: wall, ended: 0, more: 1, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  // Let it snow: another shower, without any.
  wall += 1000; runtime.commands.startShower(); assert.equal(chosen().more, 0);
});
test('helpings count only with the shower they are for, whichever of the two is there first, and whatever is saved', async () => {
  const later = NOON + 5000;
  await snowing({ saved: { 'weather.started': String(NOON), 'weather.more': `${NOON}:3` } });
  choose({ kind: 'snow', started: NOON }); assert.equal(chosen().more, 3);
  for (const order of [[{ started: later }, { more: `${later}:1` }], [{ more: `${later}:1` }, { started: later }]]) {
    choose({ started: NOON, more: `${NOON}:3` });
    choose(order[0]); assert.equal(chosen().more, 0, 'until both are here');
    choose(order[1]); assert.deepEqual([chosen().started, chosen().more], [later, 1]);
  }
  for (const other of ['a lot', '', '3', `${later}:-2`]) { choose({ more: other }); assert.equal(chosen().more, 0, other); assert.equal(live.saved.get('weather.more'), other, 'it stays'); }
  // As a host has it from getOptions().
  choose({ more: 2 }); assert.deepEqual([live.saved.get('weather.more'), chosen().more], [`${later}:2`, 2]);
  const all = chosen(); choose(all); assert.deepEqual(chosen(), all);
});

// Each time it was told of a choice: when the shower asked for began (so many ms ago), and whether its snow is to settle.
function hears() { const heard = []; plan.set = ({ started }, { settles }) => { heard.push([wall - started, settles]); }; return () => heard.splice(0); }

test('a shower as if it had begun a while ago: saved as one that began then, and only this once its snow is to be seen settling', async () => {
  const runtime = await screen(), heard = hears(), ago = 150000;
  runtime.commands.startShower({ ago });
  assert.deepEqual([chosen().started, live.sets], [0, []], 'nothing while it is off');
  // Right after it was switched on, in the same breath: the module is only asked for now.
  choose({ kind: 'snow' }); runtime.commands.startShower({ ago });
  assert.deepEqual([chosen().started, live.saved.get('weather.started')], [NOON - ago, String(NOON - ago)]);
  await live.step(4);
  assert.deepEqual(heard(), [[ago, true]]);
  // Whatever else is told of it from then on, also by the host for which this was its own word.
  choose({ often: 'often' }); await live.step(2);
  choose({ started: NOON - ago }); await live.step(2);
  assert.deepEqual(heard(), [[ago, false], [ago, false]]);
  // Some frames after it was switched on.
  choose({ kind: 'off' }); await live.step(3); heard();
  wall += 60000; choose({ kind: 'snow' }); await live.step(3);
  runtime.commands.startShower({ ago }); await live.step(3);
  assert.deepEqual(heard(), [[0, false], [ago, true]]);
});

test('without that, or with nothing one can count, a shower begins now; and it is never as old as a shower gets', async () => {
  const runtime = await screen({ saved: { weather: 'snow' } }), heard = hears(), MOST = SHOWER_AGO;
  await live.step(4); heard();
  assert.ok(MOST < SNOW_WEATHER.showers.asked);
  for (const [given, ago] of [[[], 0], [[{}], 0], [[{ ago: 0 }], 0], [[{ ago: -5000 }], 0], [[{ ago: 'long' }], 0], [[{ ago: null }], 0], [[{ ago: 3600000 }], MOST], [[{ ago: Infinity }], MOST], [[{ ago: '20000' }], 20000]]) {
    wall += 1000;
    runtime.commands.startShower(...given); await live.step();
    assert.deepEqual([wall - chosen().started, heard()], [ago, [[ago, ago > 0]]], JSON.stringify(given));
  }
});

test('one that began a while ago and comes from the host or the storage is never seen settling: at the start, from off to on, or asked for on another page', async () => {
  const heard = hears(), old = NOON - 150000;
  await screen({ saved: { weather: 'snow', 'weather.started': String(old) } }); await live.step(4);
  assert.deepEqual(heard(), [[150000, false]]);
  choose({ kind: 'off' }); await live.step(3); heard();
  choose({ kind: 'snow', started: old }); await live.step(3);
  choose({ started: old - 1000 }); await live.step(3);
  assert.deepEqual(heard(), [[150000, false], [151000, false]]);
  // One was to settle, and before anybody saw that another one was asked for.
  live.runtime.commands.startShower({ ago: 100000 }); choose({ started: old }); await live.step(3);
  choose({ started: NOON - 100000 }); await live.step(3);
  assert.deepEqual(heard(), [[150000, false], [100000, false]]);
});

// What the module was asked but for the frames, since the last look.
const told = () => calls.splice(0).filter(([name]) => ['createWeather', 'set', 'destroy'].includes(name)).map(([name, given]) => (name === 'set' ? given : name));

test('stopping saves one value, keeps the choice, and starts new helpings after the stop', async () => {
  const { commands } = await snowing();
  plan.over = () => false;
  assert.equal(commands.moreSnow(), true);
  assert.equal(commands.moreSnow(), true);
  live.sets.length = 0;
  assert.equal(commands.stopSnow(), true);
  assert.deepEqual(live.sets, [['weather.started', `${NOON}:${NOON}`]]);
  assert.deepEqual([chosen().kind, chosen().often, chosen().started, chosen().ended, chosen().more], ['snow', 'sometimes', NOON, NOON, 0]);
  assert.equal(commands.stopSnow(), false);
  assert.equal(live.sets.length, 1);
  await live.step();
  assert.deepEqual(told(), [{ ...chosen(), kind: 'off' }]);
  commands.moreSnow();
  assert.deepEqual([chosen().started, chosen().more, live.saved.get('weather.more')], [NOON + 1, 1, `${NOON + 1}:1`]);
  wall++;
  await live.step();
  assert.deepEqual(told(), [chosen()]);
  wall++;
  assert.equal(commands.stopSnow(), true);
  assert.equal(live.saved.get('weather.started'), `${NOON + 1}:${wall}`);
  assert.equal(chosen().more, 0);
});

// A page can hear of the stop before it had a frame with that shower: it was slow, or the module still loads.
for (const natural of [false, true]) test(`a page that hears of the stop before it began with a shower that ${natural ? 'came by itself' : 'was asked for'} never begins with it, and has the next one`, async () => {
  const { weather, waiting } = slowly(), { slot } = SNOW_WEATHER.showers;
  const { commands } = await screen({ weather });
  if (natural) wall = nextSnow(NOON, NOON + 200 * slot, 'often', 0) + 1000;
  choose({ kind: 'snow', often: 'often', started: natural ? 0 : wall - 1000 });
  await live.step();
  assert.equal(waiting.length, 1);
  assert.equal(commands.stopSnow(), true);
  const ended = wall;
  waiting[0].come();
  await quiet('nothing fell here, so nothing has to go');
  assert.equal(live.runtime.inspect.weatherLevel(), 'still');
  wall += 1000;
  commands.startShower();
  await live.step(3);
  assert.deepEqual(told(), ['createWeather', chosen()]);
  assert.deepEqual([chosen().started, chosen().ended], [wall, ended]);
});

test('a new shower before the next frame still lets the old one go first', async () => {
  const { commands } = await snowing();
  plan.over = () => false;
  wall += 500;
  assert.equal(commands.stopSnow(), true);
  commands.startShower({ ago: SHOWER_AGO });
  assert.equal(chosen().started, wall + 1);
  wall++;
  await live.step(2);
  assert.deepEqual(told().map(({ kind, ended }) => [kind, ended]), [['off', wall - 1], ['snow', wall - 1]]);
});

test('a stop that passed while the page was paused clears the old module before the next shower', async () => {
  const runtime = await snowing();
  const old = chosen().started;
  runtime.pause();
  wall += 500;
  assert.equal(runtime.commands.stopSnow(), true);
  const ended = wall;
  wall += SNOW_WEATHER.clearing.heaps + 1;
  runtime.commands.startShower();
  assert.deepEqual(told(), []);
  runtime.resume();
  await live.step(4);
  assert.deepEqual(told(), ['destroy', 'createWeather', chosen()]);
  assert.deepEqual([chosen().started > old, chosen().ended], [true, ended]);
});

test('a shower due by itself starts on time even after stopping another in its last second', async () => {
  const runtime = await snowing(), { slot } = SNOW_WEATHER.showers, to = NOON + 200 * slot, start = nextSnow(NOON + slot, to, 'often', 0);
  assert.ok(start < to);
  wall = start - 1000;
  choose({ often: 'often', started: wall - SNOW_WEATHER.showers.asked + 500 });
  await live.step(); told();
  plan.over = () => false;
  assert.equal(runtime.commands.stopSnow(), true);
  await live.step();
  assert.deepEqual(told(), [{ ...chosen(), kind: 'off' }]);
  wall = start;
  await live.step();
  assert.deepEqual(told(), [chosen()]);
});

test('the saved pair survives a reload, a change of frequency or piles, and bringing back an old start', async () => {
  const old = NOON - 1000, saved = `${old}:${NOON}`, runtime = await screen({ saved: { weather: 'snow', 'weather.started': saved, 'weather.more': `${old}:2` } });
  assert.equal(Number(saved) || 0, 0);
  assert.deepEqual([chosen().started, chosen().ended, chosen().more], [old, NOON, 0]);
  await quiet('nothing to load while a late page would still be clearing');
  choose({ kind: 'off', started: old });
  choose({ kind: 'snow', started: old, often: 'often', piles: 'fast', more: 5 });
  assert.deepEqual([chosen().ended, chosen().more, live.saved.get('weather.started'), live.saved.get('weather.more')], [NOON, 0, saved, `${old}:5`]);
  assert.equal(runtime.commands.stopSnow(), false);
  wall += SNOW_WEATHER.clearing.heaps;
  await live.step(4);
  assert.deepEqual(told(), ['createWeather', chosen()]);
  for (const bad of [`${old}:x`, ` ${old}:1`, `${old}:1:2`, '1e3:2', `${'9'.repeat(400)}:2`]) {
    choose({ started: bad });
    assert.deepEqual([chosen().started, chosen().ended], [0, 0], bad);
  }
  choose({ started: `${old}:${wall + 1001}` });
  assert.deepEqual([chosen().started, chosen().ended], [old, 0], 'the clock was set back');
});

for (const [why, setup, sent] of [['without a companion', {}, true], ['without weather to load', { weather: null }, false]]) {
  test(`there is nothing to stop ${why}`, async () => {
    const runtime = await screen(setup);
    if (sent) { await runtime.setOnScreen('bit', false); await live.step(4000); assert.deepEqual(runtime.getOptions().companions, []); }
    assert.equal(runtime.commands.stopSnow(), false);
    choose({ kind: 'snow' });
    live.sets.length = 0;
    assert.equal(runtime.commands.stopSnow(), false);
    assert.deepEqual(live.sets, []);
  });
}

// ---------- for a Show me ----------
// It plays for as long as a test wants.
function plays() { let on = true; plan.playInSnow = async g => { on = true; while (on) await tick(g); }; return () => { on = false; }; }
const asks = (id = 'bit') => { const it = { answer: null }; live.runtime.showMe.play(id, 'weather').then(answer => { it.answer = answer; }); return it; };
const FOR_SHOW = { kind: 'snow', often: 'rarely', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: false, atYou: 'all', bottom: false, overFull: false }, OFF = { kind: 'off', often: 'sometimes', started: 0, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false };

// (A fight or a snowman ends with the snow it needs: whoever stops the snow wants that gone, too. Its run then ends by itself.)
test('Stop snow takes nobody out of a Show me, and a later one brings its own shower', async () => {
  const ends = plays(), runtime = await snowing();
  plan.over = () => false;
  const first = asks();
  await live.step(4); told();
  assert.equal(runtime.commands.stopSnow(), true);
  await live.step();
  assert.deepEqual(told(), [{ ...chosen(), kind: 'off' }]);
  assert.equal(first.answer, null);
  ends(); await live.step(4);
  assert.deepEqual(first.answer, { played: true, reason: null });
  wall += 1000;
  asks(); await live.step(4);
  assert.deepEqual(told(), [{ ...chosen(), started: wall }]);
  assert.deepEqual([chosen().started, chosen().ended], [NOON, NOON]);
  ends(); await live.step(4);
});
test('what the module is asked to play: nothing more than ever where nothing was said, else with whom and what; and nothing has come of that until it says so', async () => {
  await screen({ ids: ['bit', 'clawd'] });
  const heard = [], play = async options => { let got = null; live.runtime.showMe.play('bit', 'weather', options).then(answer => { got = answer; }, error => { got = error.message; }); for (let n = 0; n < 400 && !got; n++) await live.step(); return got; };
  const PLAYED = { played: true, reason: null };
  let says = () => {};
  plan.playInSnow = async (g, falls, asked) => { heard.push(asked && [asked.friend?.design.id ?? null, asked.what]); await tick(g); says(asked); await tick(g); };
  for (const options of [undefined, {}, { with: null, what: null }]) assert.deepEqual(await play(options), PLAYED);
  assert.deepEqual(heard.splice(0), [undefined, undefined, undefined]);
  assert.deepEqual([await play({ with: 'clawd' }), await play({ what: 'fight' }), await play({ with: 'clawd', what: 'snowman' })], [PLAYED, { played: false, reason: 'nothing' }, { played: false, reason: 'nothing' }]);
  says = ({ tells }) => tells('room');
  assert.deepEqual([await play({ with: 'clawd' }), await play({ what: 'fight' })], [PLAYED, { played: false, reason: 'room' }]);
  says = ({ tells }) => tells(null);
  assert.deepEqual(await play({ with: 'clawd', what: 'fight' }), PLAYED);
  assert.deepEqual(heard.splice(0), [['clawd', null], [null, 'fight'], ['clawd', 'snowman'], ['clawd', null], [null, 'fight'], ['clawd', 'fight']]);
  assert.equal(await play({ what: 'dance' }), 'Unknown play for weather: dance');
  assert.deepEqual(heard, []);
});
test('a shower as if since a while ago that is asked for during a Show me with snow of its own settles once that is over, another one asked for meanwhile does not', async () => {
  for (const other of [false, true]) {
    const ends = plays(), heard = hears(), ago = 150000;
    wall = NOON;
    await screen();
    const it = asks(); await live.step(4);
    assert.deepEqual(heard(), [[0, false]]);
    choose({ kind: 'snow' }); live.runtime.commands.startShower({ ago }); await live.step(4);
    if (other) { choose({ started: NOON - 1000 }); await live.step(2); }
    assert.ok(heard().every(([since, settles]) => since === 0 && !settles), 'so long it snows as it did for that');
    ends(); await live.step(20);
    assert.ok(it.answer);
    assert.deepEqual(heard(), other ? [[1000, false]] : [[ago, true]]);
    choose({ often: 'often' }); await live.step(2);
    assert.deepEqual(heard(), other ? [[1000, false]] : [[ago, false]], 'only once');
    await live.stop(); live = null;
  }
});
test('with weather off it snows for a Show me, until that is over; nothing of it is saved or told', async () => {
  const ends = plays();
  await screen();
  const changes = []; live.runtime.on('change', change => { if (/weather|options/.test(change.type)) changes.push(change); });
  plan.over = () => false;
  const it = asks();
  await live.step(4);
  assert.deepEqual(told(), ['createWeather', FOR_SHOW]);
  assert.deepEqual([chosen(), live.sets, changes], [OFF, [], []]);
  await live.step(20);
  assert.deepEqual([told(), it.answer, loads], [[], null, 1]);
  ends();
  await live.step(4);
  assert.deepEqual([told(), it.answer], [[OFF], { played: true, reason: null }]);
  // It clears away, and is gone once that is done.
  await live.step(5);
  assert.deepEqual(told(), []);
  plan.over = () => true;
  await live.step(2);
  assert.deepEqual(told(), ['destroy']);
  await quiet('all is as before');
  assert.deepEqual([chosen(), live.sets, changes], [OFF, [], []]);
  // Not for one of anything else.
  let done = false;
  live.runtime.showMe.play('bit', 'near').then(({ played }) => { done = played; });
  await quiet('a trip', 8);
  for (let k = 0; k < 40 && !done; k++) await quiet('a trip', 10);
  assert.ok(done);
});
test('taken off, or the runtime gone, while the code for the Show me still loads: it never snows', async () => {
  for (const [why, goes, reason] of [['taken off', () => { live.runtime.setOnScreen('bit', false); }, 'replaced'], ['gone', async () => { await live.stop(); }, 'paused']]) {
    let comes = null; loads = 0;
    plays();
    await screen({ ids: ['bit', 'clawd'], weather: () => { loads++; return new Promise(resolve => { comes = () => resolve(standIn); }); } });
    const it = asks();
    await live.step(4);
    assert.deepEqual([loads, it.answer, told()], [1, null, []], why);
    await goes();
    comes(); await setImmediate(); await setImmediate();
    assert.deepEqual(it.answer, { played: false, reason }, why);
    if (reason === 'replaced') { await quiet(why, 20); await live.stop(); }
    assert.deepEqual([loads, told()], [1, []], why);
    live = null;
  }
});
test('it ends with whatever ends the Show me, once: somebody picked it up, everyone gone, paused, a newer one, the runtime gone', async () => {
  const over = {
    'picked up': () => { live.runtime.commands.run(live.runtime.inspect.cast[0], async () => {}); },
    'off the screen': () => { live.runtime.setOnScreen('bit', false); },
    'paused in between': async () => { live.runtime.pause?.(); live.runtime.stop?.(); await live.step(5); live.runtime.start(); live.runtime.commands.run(live.runtime.inspect.cast[0], async () => {}); },
  };
  for (const [why, ends] of Object.entries(over)) {
    plays();
    await screen({ ids: ['bit', 'clawd'] });
    calls.length = 0; plan.over = () => false;
    const it = asks();
    await live.step(4);
    assert.deepEqual(told(), ['createWeather', FOR_SHOW], why);
    await ends();
    await live.step(6);
    assert.ok(it.answer, why);
    assert.deepEqual(told(), [OFF], why);
    await live.step(10);
    assert.deepEqual(told(), [], why);
    plan.over = () => true;
    await live.stop(); live = null; loads = 0; wall = NOON;
    delete hooks.weather; calls.length = 0;
  }
  // The runtime goes: given back with all the rest, and nothing is asked of it any more.
  plays();
  await screen();
  const it = asks();
  await live.step(4);
  calls.length = 0;
  await live.stop(); live = null;
  await setImmediate();
  assert.deepEqual(told(), ['destroy']);
  assert.ok(it.answer);
});
test('two at once: it snows until both are over, and the first one ends nothing for the second', async () => {
  const ends = [], over = new Set();
  plan.playInSnow = async g => { const n = ends.push(() => { over.add(n); }); while (!over.has(n)) await tick(g); };
  await screen({ ids: ['bit', 'clawd'] });
  plan.over = () => false;
  asks('bit'); await live.step(4);
  wall += 5000;
  asks('clawd'); await live.step(4);
  assert.deepEqual(told(), ['createWeather', FOR_SHOW], 'the same shower');
  ends[0](); await live.step(10);
  assert.deepEqual(told(), []);
  ends[1](); await live.step(4);
  assert.deepEqual(told(), [OFF]);
  plan.over = () => true;
});
test('with weather on it snows for one only once that is in its place, and only where none lies and none falls, with what the person chose for the rest, and goes on as it was', async () => {
  const mine = { kind: 'snow', often: 'often', started: NOON - 600000, ended: 0, more: 2, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false };
  let there = null, on = true;                             // (there(): it has come to its place)
  plan.playInSnow = async (g, falls) => { there = () => falls(g.me); on = true; while (on) await tick(g); };
  await screen();
  choose(mine); await live.step(4); told();
  for (const [lies, snows] of [[true, false], [false, true], [false, false]]) {
    const about = [], what = `it lies there: ${lies}, it snows: ${snows}`;
    plan.lies = me => { about.push(me.design.id); return lies; };
    hooks.weather.snows = () => snows;
    asks(); await live.step(4);
    assert.deepEqual([told(), about], [[], []], `on its way, ${what}`);
    there(); await live.step(4);
    const falls = !lies && !snows;
    assert.deepEqual([told(), about], [falls ? [{ ...mine, started: NOON, more: 0 }] : [], ['bit']], what);
    there(); await live.step(4);
    assert.deepEqual(told(), [], 'once');
    on = false; await live.step(4);
    assert.deepEqual(told(), falls ? [mine] : [], `over, ${what}`);
    there(); await live.step(4);
    assert.deepEqual(told(), [], 'not when it is over');
  }
  assert.deepEqual(chosen(), mine);
});
test('with weather off and the last one taken off in the middle of a Show me, it is gone at once, and nothing of it is there for whoever comes', async () => {
  plays();
  await screen();
  plan.over = () => false;
  asks(); await live.step(4); told();
  live.runtime.setOnScreen('bit', false);
  await live.step(6);
  assert.deepEqual([told(), hooks.weather], [['destroy'], undefined]);
  wall += 5 * 60000;
  live.runtime.setOnScreen('bit', true);
  await live.step(6);
  assert.deepEqual(told(), []);
  plan.over = () => true;
});
test('chosen while a Show me has its snow: that goes on, and afterwards it is as it was chosen', async () => {
  const ends = plays();
  await screen();
  plan.over = () => false;
  asks(); await live.step(4); told();
  wall += 3000;
  choose({ kind: 'snow', often: 'often' }); await live.step(4);
  assert.deepEqual(told(), [{ kind: 'snow', often: 'often', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  choose({ kind: 'off' }); await live.step(4);
  assert.deepEqual(told(), [{ ...FOR_SHOW, often: 'rarely' }]);
  choose({ kind: 'snow' }); await live.step(4); told();
  ends(); await live.step(4);
  assert.deepEqual(told(), [chosen()]);
  assert.deepEqual(chosen(), { kind: 'snow', often: 'often', started: wall, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  plan.over = () => true;
});

test('switched off in the middle of a Show me that needed no snow of its own, since some lay there: it is off once that is over', async () => {
  let on = true, there = null;
  plan.playInSnow = async (g, falls) => { there = () => falls(g.me); while (on) await tick(g); };
  plan.lies = () => true; plan.over = () => false;
  await screen();
  choose({ kind: 'snow', often: 'often' }); await live.step(4);
  asks(); await live.step(4); there(); await live.step(4); told();
  choose({ kind: 'off' }); await live.step(4);
  assert.equal(told().at(-1).kind, 'snow', 'as long as it lasts');
  on = false; await live.step(4);
  assert.deepEqual(told(), [chosen()]);
  assert.equal(chosen().kind, 'off');
  plan.over = () => true;
});

test('what is saved: only what changed, the kind last; and each change is told', async () => {
  const runtime = await screen();
  const told = [];
  runtime.on('change', change => { told.push(change.type); });
  const saves = () => live.sets.splice(0);
  choose({ kind: 'snow' });
  assert.deepEqual(saves(), [['weather.started', String(NOON)], ['weather', 'snow']]);
  choose({ often: 'rarely' });
  assert.deepEqual(saves(), [['weather.often', 'rarely']]);
  runtime.commands.startShower();
  assert.deepEqual(saves(), [['weather.started', String(NOON)]]);
  choose({ kind: 'off' });
  assert.deepEqual(saves(), [['weather', 'off']]);
  choose({ kind: 'snow', often: 'often', started: 5 });
  assert.deepEqual(saves(), [['weather.started', '5'], ['weather.often', 'often'], ['weather', 'snow']]);
  assert.deepEqual(told, Array(5).fill('options'));
  runtime.setOptions({ size: 4 });
  assert.deepEqual(saves(), []);
});

test('a kind only a newer version knows stays saved and counts as off', async () => {
  await screen({ saved: { weather: 'frogs', 'weather.often': 'hourly', 'weather.started': 'soon' } });
  assert.deepEqual(chosen(), { kind: 'off', often: 'sometimes', started: 0, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  live.runtime.commands.startShower();
  choose({ often: 'often' });
  await live.step(5);
  assert.equal(loads, 0);
  assert.equal(live.saved.get('weather'), 'frogs');
  choose({ kind: 'snow' });
  assert.deepEqual(chosen(), { kind: 'snow', often: 'often', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
  assert.equal(live.saved.get('weather'), 'snow');
  await live.step(3);
  asked();
  choose({ kind: 'frogs' });
  await live.step();
  assert.equal(calls[0][1].kind, 'off', 'also when another page brings it');
  assert.equal(live.saved.get('weather'), 'frogs');
});

// ---------- without a break, and own times ----------
test('always and own times are kept as they are, in the choice and for the snow; a word nobody here knows stays saved and counts as sometimes', async () => {
  await screen({ saved: { weather: 'snow', 'weather.often': '30/5', 'weather.piles': 'in heaps' } });
  await live.step(3);
  assert.equal(chosen().often, '30/5');
  assert.equal(told().at(-1).often, '30/5');
  for (const often of ['always', '10/10', '720/719']) { choose({ often }); await live.step(); assert.deepEqual([chosen().often, told().at(-1).often, live.saved.get('weather.often')], [often, often, often]); }
  for (const often of ['blizzard', '9/5', '30/31', '30/5 ', '1000/5']) {
    choose({ often }); await live.step();
    assert.deepEqual([chosen().often, told().at(-1).often, live.saved.get('weather.often')], ['sometimes', 'sometimes', often]);
    // Whoever wants to put it back later reads it here.
    assert.deepEqual(live.runtime.inspect.weatherChoice(), { ...chosen(), often, piles: 'in heaps' });
  }
});

test('always, chosen while it is dry: it snows from that moment on, for every page; and chosen once more it goes on', async () => {
  await snowing();
  wall += 10 * 60000; live.sets.length = 0;
  while (snowsUntil(wall, 'sometimes', NOON) > wall) wall += 60000;
  choose({ often: 'always' });
  assert.deepEqual(live.sets.splice(0), [['weather.started', String(wall)], ['weather.often', 'always']]);
  const since = wall;
  wall += 3 * 3600000;
  choose({ often: 'always' }); choose({ often: '30/30' }); choose({ kind: 'snow', often: 'always' });
  assert.equal(chosen().started, since);
  // Off and on again it is another one.
  choose({ kind: 'off' }); wall += 1000; choose({ kind: 'snow' });
  assert.deepEqual([chosen().often, chosen().started], ['always', wall]);
});

test('always, chosen while it snows: it is that snowfall which goes on, with what was asked for in it', async () => {
  const { commands } = await snowing();
  wall += 60000; commands.moreSnow(); wall += 60000; live.sets.length = 0;
  choose({ often: 'always' });
  assert.deepEqual([chosen().started, chosen().more], [NOON, 1]);
  // One by itself: from when that began, which is after the last stop.
  const start = nextSnow(NOON + 86400000, NOON + 2 * 86400000, 'often', 0);
  wall = start + 90000;
  choose({ often: 'often', started: `${NOON}:${NOON + 5}` });
  choose({ often: 'always' });
  assert.deepEqual([chosen().started, chosen().ended, live.saved.get('weather.started')], [start, NOON + 5, `${start}:${NOON + 5}`]);
});

test('always: “Let it snow now” writes nothing and tells nobody, More snow is for the snowfall there is, and after a stop either one, or choosing how often, begins another', async () => {
  const runtime = await screen(), { commands } = runtime, heard = [];
  choose({ kind: 'snow', often: 'always' });
  await live.step(3);
  runtime.on('change', change => heard.push(change.type));
  wall += 2 * 86400000; live.sets.length = 0; told();
  for (const how of [undefined, { ago: SHOWER_AGO }]) commands.startShower(how);
  await live.step(3);
  assert.deepEqual([live.sets, heard, told()], [[], [], []]);
  for (const n of [1, 2]) { assert.equal(commands.moreSnow(), true); assert.deepEqual([live.sets.splice(0), chosen().more], [[['weather.more', `${NOON}:${n}`]], n]); }
  for (const again of [() => commands.startShower(), () => commands.moreSnow(), () => choose({ often: 'always' }), () => choose({ often: '45/45' }), () => commands.startShower({ ago: SHOWER_AGO })]) {
    wall += 1000; await live.step(3); told();
    assert.equal(commands.stopSnow(), true);
    const ended = wall;
    assert.deepEqual([chosen().ended, commands.stopSnow()], [ended, false]);
    await live.step(3);
    assert.deepEqual(told(), [{ ...chosen(), kind: 'off' }, 'destroy'], 'all of it goes at once');
    wall += 86400000;
    assert.equal(snowsUntil(wall, chosen().often, chosen().started, chosen().ended), wall, 'a day later it is still dry');
    await live.step(3);
    assert.deepEqual(told(), ['createWeather', chosen()], 'and the next one there knows of the stop');
    choose({ piles: 'fast', balls: false }); choose({ kind: 'snow' });
    assert.equal(chosen().ended, ended);
    assert.equal(snowsUntil(wall, chosen().often, chosen().started, chosen().ended), wall, 'whatever else is chosen');
    again();
    assert.ok(chosen().started > ended && chosen().started <= wall);
    assert.equal(snowsUntil(wall, chosen().often, chosen().started, chosen().ended), Infinity);
  }
});

test('always, and nobody said since when: More snow says it, and a shower as if it had begun before that can still be asked for', async () => {
  const { commands } = await screen({ saved: { weather: 'snow', 'weather.often': 'always' } });
  await live.step(3);
  commands.startShower();
  assert.deepEqual([chosen().started, live.sets], [0, []]);
  commands.moreSnow();
  assert.deepEqual([chosen().started, chosen().more], [NOON - 3600000, 1]);
  choose({ kind: 'off' }); choose({ kind: 'snow' }); commands.startShower({ ago: 150000 });
  assert.equal(chosen().started, NOON - 150000);
});

test('always, and more was asked for already: a shower as if it had begun before that takes none of it away', async () => {
  const { commands } = await screen();
  choose({ kind: 'snow', often: 'always' }); await live.step(3);
  wall += 60000; commands.moreSnow(); commands.moreSnow();
  const its = chosen();
  assert.equal(its.more, 2);
  commands.startShower({ ago: 150000 }); await live.step(3);
  assert.deepEqual(chosen(), its);
});

test('always, heard from another page or the storage with the start that is saved there: this page begins none of its own', async () => {
  await screen({ saved: { weather: 'snow', 'weather.often': 'always', 'weather.started': '1234' } });
  await live.step(3);
  assert.deepEqual([chosen().started, live.sets], [1234, []]);
  for (const started of ['0', '5678', `5678:${NOON - 1000}`]) {
    choose({ kind: 'off' });
    choose({ kind: 'snow', often: 'always', started });
    assert.equal(live.saved.get('weather.started'), started);
  }
  assert.deepEqual([chosen().started, chosen().ended], [5678, NOON - 1000], 'and a stop is one here, too');
  assert.equal(snowsUntil(wall, 'always', chosen().started, chosen().ended), wall);
});

test('own times: a stop takes the rest of that stretch, and the next one snows by itself; one that is asked for lasts as ever', async () => {
  const { commands } = await snowing({ saved: { 'weather.often': '60/20' } });
  wall = nextSnow(NOON + 3600000, NOON + 9 * 3600000, '60/20', 0) + 60000;
  choose({ started: 0 }); live.sets.length = 0;
  assert.equal(commands.stopSnow(), true);
  assert.deepEqual([snowsUntil(wall, '60/20', 0, chosen().ended), live.sets], [wall, [['weather.started', `0:${wall}`]]]);
  const next = nextSnow(wall, wall + 86400000, '60/20', 0, chosen().ended);
  assert.ok(next < (Math.floor(wall / 3600000) + 2) * 3600000 && Math.floor(next / 3600000) === Math.floor(wall / 3600000) + 1);
  wall += 60000; commands.startShower();
  assert.equal(chosen().started, wall);
  assert.ok(snowsUntil(wall, '60/20', wall, chosen().ended) >= wall + SNOW_WEATHER.showers.asked);
  choose({ often: '45/10' });
  assert.equal(chosen().started, wall, 'other times begin no shower');
});

// ---------- the snowballs, and the hint how to throw one ----------

test('balls: on until switched off, saved before the kind, and a value only a newer version knows stays and counts as on', async () => {
  await snowing();
  assert.equal(chosen().balls, true);
  live.sets.length = 0;
  choose({ balls: false });
  await live.step();
  assert.deepEqual(live.sets.splice(0), [['weather.balls', 'false']]);
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: false, atYou: 'all', bottom: false, overFull: false }]);
  choose({ kind: 'snow', balls: true });
  assert.deepEqual(live.sets, [['weather.balls', 'true'], ['weather', 'snow']]);
  assert.equal(chosen().balls, true);
  choose({ balls: 'few' });
  assert.equal(chosen().balls, true);
  assert.equal(live.saved.get('weather.balls'), 'few', 'also when another page brings it');
});
test('how fast it piles up: slowly until somebody chooses, saved before the kind; whatever else is saved there stays and counts as slowly', async () => {
  await snowing();
  assert.equal(chosen().piles, 'slowly');
  live.sets.length = 0;
  choose({ piles: 'fast' });
  await live.step();
  assert.deepEqual(live.sets.splice(0), [['weather.piles', 'fast']]);
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'fast', balls: true, atYou: 'all', bottom: false, overFull: false }]);
  choose({ kind: 'snow', piles: 'slowly' });
  assert.deepEqual(live.sets, [['weather.piles', 'slowly'], ['weather', 'snow']]);
  for (const other of ['at once', 'constructor', '', '3']) {
    choose({ piles: other });
    assert.equal(chosen().piles, 'slowly', other);
    assert.equal(live.saved.get('weather.piles'), other, 'also when another page brings it');
  }
});
test('snow at the bottom of the screen: off until switched on, saved before the kind; whatever else is saved there counts as off', async () => {
  await snowing();
  assert.equal(chosen().bottom, false);
  live.sets.length = 0;
  choose({ bottom: true });
  await live.step();
  assert.deepEqual(live.sets.splice(0), [['weather.bottom', 'true']]);
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: true, overFull: false }]);
  choose({ kind: 'snow', bottom: false });
  assert.deepEqual(live.sets, [['weather.bottom', 'false'], ['weather', 'snow']]);
  choose({ bottom: 'here and there' });
  assert.equal(chosen().bottom, false);
  assert.equal(live.saved.get('weather.bottom'), 'here and there', 'also when another page brings it');
});
test('snow over full-screen windows: off until switched on, saved before the kind; whatever else is saved there counts as off', async () => {
  await snowing();
  assert.equal(chosen().overFull, false);
  live.sets.length = 0;
  choose({ overFull: true });
  await live.step();
  assert.deepEqual(live.sets.splice(0), [['weather.overFull', 'true']]);
  assert.deepEqual(calls[0], ['set', { kind: 'snow', often: 'sometimes', started: NOON, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: true }]);
  choose({ kind: 'snow', overFull: false });
  assert.deepEqual(live.sets, [['weather.overFull', 'false'], ['weather', 'snow']]);
  choose({ overFull: 'only films' });
  assert.equal(chosen().overFull, false);
  assert.equal(live.saved.get('weather.overFull'), 'only films', 'also when another page brings it');
});
for (const [saved, on] of [['false', false], ['true', true], ['few', true]]) {
  test(`balls saved as '${saved}' from the last time: ${on ? 'on' : 'off'}`, async () => {
    await screen({ saved: { weather: 'snow', 'weather.balls': saved } });
    assert.equal(chosen().balls, on);
    assert.equal(calls[1][1].balls, on);
    choose({ often: 'often' });
    assert.equal(live.saved.get('weather.balls'), saved);
    assert.equal(live.sets.some(([key]) => key === 'weather.balls'), false);
  });
}

const hostOf = () => calls.find(([name]) => name === 'createWeather')[1];
test('the hint is due until the first throw, and not while the host has one of its own', async () => {
  let hinting = true;
  await screen({ saved: { weather: 'snow' }, hinting: () => hinting });
  const { hintDue, hintDone } = hostOf();
  assert.equal(hintDue(), false);
  hinting = false;
  assert.equal(hintDue(), true);
  hintDone();
  assert.equal(hintDue(), false);
  assert.deepEqual(live.sets, [['weather.hinted', 'true']]);
});
test('a host that says nothing of a hint has none', async () => {
  await screen({ saved: { weather: 'snow', 'weather.hinted': 'false' } });
  assert.equal(hostOf().hintDue(), true);
});
test('what a newer version saved about the hint means done, and stays; and so does what another page saves', async () => {
  await screen({ saved: { weather: 'snow', 'weather.hinted': 'twice' } });
  hostOf().hintDone();
  assert.equal(hostOf().hintDue(), false);
  assert.equal(live.saved.get('weather.hinted'), 'twice');
  await live.stop(); calls.length = 0;
  await screen({ saved: { weather: 'snow' } });
  assert.equal(hostOf().hintDue(), true);
  live.saved.set('weather.hinted', 'true');
  assert.equal(hostOf().hintDue(), false);
});
test('a hint that can not be saved: not due again here, and the next throw tries again', async () => {
  await screen({ saved: { weather: 'snow' } });
  const { hintDue, hintDone } = hostOf(), { set } = live.saved;
  let tried = 0;
  live.saved.set = () => { tried++; throw new Error('full'); };
  hintDone();
  assert.deepEqual([tried, hintDue()], [1, false]);
  live.saved.set = set;
  assert.equal(live.saved.has('weather.hinted'), false);
  hintDone();
  assert.equal(live.saved.get('weather.hinted'), 'true');
});

test('what a page has given every object is none of the weather\'s settings: nothing of it is asked for or saved', async () => {
  const { createWeatherSlot } = await import('../runtime/weather.js'), asked = [], kept = [];
  Object.prototype.each = function () {};
  try {
    const slot = createWeatherSlot({ load: () => new Promise(() => {}), store: { get: key => { asked.push(key); return null; }, set: key => kept.push(key) }, idle: () => false, resting: () => false, saving: () => false, things: () => ({}), hittable: () => false, strike: () => {} });
    slot.set({ kind: 'snow', bottom: true });
    slot.destroy();
  } finally { delete Object.prototype.each; }
  assert.ok(asked.includes('weather') && kept.includes('weather') && kept.includes('weather.bottom'));
  for (const key of [...asked, ...kept]) assert.match(String(key), /^weather(\.\w+)?$/);
});
