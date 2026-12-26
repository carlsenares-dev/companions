// How long the pointer has rested (engine/pointer.js, runtime/index.js). A page hears where it is more than once: a browser says it
// again when somebody walks past under it, a host after its window took the mouse. Only what the person does counts.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { design, startLive } from './live-runtime.mjs';      // (first: it brings the page)
import { pointerAt, pointerInput, pressBegan, resetPointer, restingFor, sincePress, travelled, working } from '../engine/pointer.js';
import * as weather from './lib/stand-in-weather.mjs';

let live = null;
afterEach(async () => {
  resetPointer();
  await live?.stop();
  live = null;
  delete weather.plan.createWeather;
});
const move = (x, y, at, more) => pointerInput({ type: 'move', x, y, ...more }, at);

test('told once more where it is, it rests on', () => {
  move(100, 200, 1000);
  assert.equal(move(100, 200, 5000), false);
  assert.equal(move(100.4, 199.6, 6000), false, 'rounded another way');
  assert.equal(restingFor(9000), 8000);
  assert.equal(travelled(1000, 6000), 0);
  // Gone for a moment, as a browser has it whose window lets go of the mouse, and there again.
  pointerInput({ type: 'out' }, 9000);
  assert.equal(restingFor(9010), 0);
  assert.equal(move(100, 200, 9010), false);
  assert.deepEqual([restingFor(9010), pointerAt()], [8010, { x: 100, y: 200, hover: true }]);
});

test('a hand counts, however slow, and so does a click without a move', () => {
  move(100, 200, 1000);
  assert.equal(move(101, 200, 2000), true);
  assert.equal(restingFor(2000), 0);
  for (let i = 1; i <= 4; i++) move(101 + i * 0.3, 200, 2000 + i * 100);
  assert.equal(restingFor(2400), 0, 'the fourth of them is more than a pixel away');
  assert.equal(move(102.2, 200, 9000, { pressed: true }), true);
  assert.deepEqual([restingFor(9000), working(9000)], [0, true]);
  assert.equal(move(102.2, 200, 9100, { pressed: false }), true);
  assert.equal(restingFor(9100), 0);
});

test('a move with the button down starts a press only on the first move of the hold', () => {
  move(100, 200, 1000, { pressed: true });
  assert.deepEqual([pressBegan(), sincePress(1000)], [1000, 0]);
  move(110, 200, 1100, { pressed: true });
  assert.deepEqual([pressBegan(), sincePress(1100)], [1000, 0]);
  pointerInput({ type: 'up' }, 1200);
  assert.deepEqual([pressBegan(), sincePress(1300)], [1000, 100]);
  pointerInput({ type: 'down' }, 1400);
  move(120, 200, 1500, { pressed: true });
  assert.deepEqual([pressBegan(), sincePress(1500)], [1400, 0]);
});

test('for the runtime nobody is back by that', async () => {
  let host;
  weather.plan.createWeather = given => { host = given; };
  live = await startLive({ designs: { bit: design('bit') }, weather: async () => weather, options: { companions: ['bit'], alive: false } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(30);
  const there = { type: 'move', x: 5, y: 5, pointerId: 'native', pressed: false };
  live.input(there);
  assert.equal(host.idle(), 0);
  live.input({ type: 'idle', ms: 40000 });
  live.input(there);
  assert.equal(host.idle(), 40000);
  live.input({ ...there, x: 9 });
  assert.equal(host.idle(), 0);
});
