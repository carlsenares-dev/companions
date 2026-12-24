// How long ago the person last worked (runtime/work.js), as the weather asks for it (resting() in README.md: Weather): what
// counts, and that a press on a thing of ours doesn't.   node --test tools/work.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import * as weather from './lib/stand-in-weather.mjs';
import { standInThing, square } from './lib/stand-in-thing.mjs';
import { createWork } from '../runtime/work.js';

const PRESS = [{ type: 'activity' }, { type: 'down', pointerId: 1 }];   // (a page says both)
const BALL = { thing: 'ball' };
// Signals 1000 ms apart from 1000 on ([signal, what a `down` was answered with]); when the person last worked by then, 0: never.
function after(...signals) {
  const work = createWork(0);
  let now = 0;
  for (const [e, took] of signals.map(s => (Array.isArray(s) ? s : [s]))) {
    if (e.type !== 'down') now += 1000;                        // (the `activity` of a press comes with it)
    work.heard(e, now, took);
  }
  return work.at();
}

test('a key, the wheel, a press and its end, and a drag are work', () => {
  assert.equal(after({ type: 'key' }), 1000);
  assert.equal(after({ type: 'activity' }), 1000);
  for (const took of ['bit', false]) assert.equal(after(PRESS[0], [PRESS[1], took]), 1000);
  assert.equal(after({ type: 'up', pointerId: 1 }), 1000);
  assert.equal(after({ type: 'move', pressed: true, pointerId: 'native' }), 1000);
});

test('moving the pointer is none, nor one that leaves, nor a key the host only guesses', () => {
  assert.equal(after({ type: 'move', pressed: false, pointerId: 1 }, { type: 'move', pointerId: 1 }, { type: 'out' }, { type: 'key', guess: true }), 0);
});

test('a press on a thing is none, from the button down to the button up', () => {
  const drag = { type: 'move', pressed: true, pointerId: 1 };
  assert.equal(after(PRESS[0], [PRESS[1], BALL]), 0);
  assert.equal(after({ type: 'key' }, PRESS[0], [PRESS[1], BALL]), 1000, 'what was before it stays');
  assert.equal(after([PRESS[1], BALL], drag, { type: 'up', pointerId: 1 }), 0);
  assert.equal(after([PRESS[1], BALL], drag, { type: 'cancel', pointerId: 1 }, drag, { type: 'up', pointerId: 1 }), 0, 'taken out of the hand on the way');
  assert.equal(after({ type: 'activity' }, { type: 'move', pointerId: 1 }, [PRESS[1], BALL]), 1000, 'the wheel before it was no part of it');
});

test('while a thing is in the hand everything else counts, and so does the next press', () => {
  const hold = [PRESS[0], [PRESS[1], BALL]];
  assert.equal(after(...hold, { type: 'key' }), 2000);
  assert.equal(after(...hold, { type: 'move', pressed: true, pointerId: 'native' }), 2000);
  assert.equal(after(...hold, { type: 'up', pointerId: 1 }, { type: 'move', pressed: true, pointerId: 1 }), 3000);
  assert.equal(after(...hold, { type: 'move', pressed: false, pointerId: 1 }, { type: 'move', pressed: true, pointerId: 1 }), 3000);
  assert.equal(after(...hold, { type: 'cancel', pointerId: 1 }, ...PRESS.map(e => [e, 'bit']), { type: 'move', pressed: true, pointerId: 1 }), 4000);
});

test('one release is told more than once: what comes after the first is no work', () => {
  const hold = [PRESS[0], [PRESS[1], BALL]], up = { type: 'up', pointerId: 1 }, gone = { type: 'cancel', pointerId: 1 };
  assert.equal(after(...hold, up, gone), 0, 'its capture ends after it');
  assert.equal(after(...hold, up, up, gone), 0, 'the app told of it, then the page heard it');
  assert.equal(after(...hold, { type: 'move', pressed: false, pointerId: 1 }, gone), 0, 'a move without a button was the first to tell');
  assert.equal(after(...PRESS.map(e => [e, 'bit']), up, gone), 2000, "a companion's release is work, once");
  assert.equal(after(...hold, up, gone, ...PRESS.map(e => [e, 'bit']), up, gone), 5000, 'and so is the next one');
});

test("the host's own count is taken when it is newer, and only then", () => {
  assert.equal(after({ type: 'move', pointerId: 1 }, { type: 'idle', ms: 0, worked: 300 }), 1700);
  assert.equal(after({ type: 'key' }, { type: 'idle', ms: 0, worked: 1500 }), 1000);
  assert.equal(after({ type: 'key' }, { type: 'idle', ms: 0 }), 1000, 'a host that has none');
});

test('a press or a wheel that a thing gave way to is work: it was meant for what lies behind', () => {
  const work = createWork(0);
  work.heard(PRESS[0], 1000);
  work.heard(PRESS[1], 1000, { thing: 'ball', over: true }, true);
  assert.equal(work.at(), 1000);
  work.heard({ type: 'up', pointerId: 1 }, 2000);
  assert.equal(work.at(), 1000, 'its release is part of it');
  for (const e of PRESS) work.heard(e, 3000, BALL);
  assert.equal(work.at(), 1000);
  work.heard({ type: 'up', pointerId: 1 }, 4000, undefined, true);
  assert.equal(work.at(), 4000, 'when it gave way at the release');
});

let live = null;
afterEach(async () => {
  await live?.stop(); live = null;
  weather.calls.length = 0;
  delete weather.plan.createWeather;
});

test('the weather can ask for it, and a throw does not count', async () => {
  let host;
  weather.plan.createWeather = given => { host = given; };
  live = await startLive({ designs: { bit: design('bit') }, weather: async () => weather, options: { companions: ['bit'], alive: false } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(30);
  const ball = standInThing('ball', { at: square(100, 100) });
  host.things.add(ball);
  await live.step(6);
  const rested = host.resting();
  assert.ok(rested >= 36 * 33, String(rested));
  const press = at => { live.input({ type: 'move', ...at, pointerId: 1 }); live.input({ type: 'activity' }); return live.input({ type: 'down', ...at, pointerId: 1 }); };
  assert.deepEqual(press({ x: 110, y: 110 }), BALL);
  live.input({ type: 'move', x: 200, y: 110, pointerId: 1, pressed: true });
  live.input({ type: 'up', x: 200, y: 110, pointerId: 1 });
  live.input({ type: 'cancel', x: 200, y: 110, pointerId: 1 });
  assert.equal(host.resting(), rested);
  assert.equal(host.idle(), 0, 'though it was input');
  assert.equal(press({ x: 5, y: 5 }), false);
  assert.equal(host.resting(), 0);
  await live.step(3);
  assert.equal(host.resting(), 99);
  live.input({ type: 'idle', ms: 10, worked: 40 });
  assert.equal(host.resting(), 40);
});

test('the weather hears that what it gave way to was work, and so does whoever asks right then', async () => {
  let host;
  weather.plan.createWeather = given => { host = given; };
  live = await startLive({ designs: { bit: design('bit') }, weather: async () => weather, options: { companions: ['bit'], alive: false } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(30);
  const thing = standInThing('thing', { at: square(100, 100), plan: { up: () => host.things.lets(thing) } }), HERE = { x: 110, y: 110, pointerId: 1 };
  thing.lets = true;
  const press = button => { live.input({ type: 'activity' }); return live.input({ type: 'down', ...HERE, button }); };
  const again = async () => { live.input({ type: 'move', x: 5, y: 5, pointerId: 1 }); host.things.remove(thing); await live.step(); host.things.add(thing); await live.step(6); live.input({ type: 'move', ...HERE }); };
  await again();
  assert.deepEqual(press(2), { thing: 'thing', over: true });
  assert.equal(host.resting(), 0, 'another button');
  live.input({ type: 'up', ...HERE });
  await again();
  assert.deepEqual(press(0), { thing: 'thing' });
  const rested = host.resting();
  assert.ok(rested > 200, String(rested));
  live.input({ type: 'up', ...HERE });
  assert.equal(host.resting(), 0, 'a click');
  await again();
  live.input({ type: 'activity', wheel: true, ...HERE });
  assert.equal(host.resting(), 0, 'the wheel');
  await live.step(3);
  host.things.lets(thing);
  live.input({ type: 'move', ...HERE });
  assert.equal(host.resting(), 99, 'one that gave way by itself is nobody at work');
});
