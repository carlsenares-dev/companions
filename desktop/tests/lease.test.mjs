// Where the page takes clicks, while it draws.   node --test desktop/tests/lease.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLease } from '../app/lease.js';
import { rateOf } from '../app/pacing.js';
import { startLive, design } from '../../tools/live-runtime.mjs';

const BOX = { id: 'bit', x: 10, y: 20, width: 30, height: 40 }, OTHER = { ...BOX, x: 11 };
// A lease of the page 7, with a pretend clock: after(ms) lets time go by. `sent`: every message, with when it went out.
function start(stretch = 0) {
  let now = 0;
  const sent = [];
  const lease = createLease({ page: 7, now: () => now, send: list => sent.push({ at: now, ...list }) });
  const frame = list => { lease.drawn(); lease.give(list); };
  if (stretch !== null) lease.begin(stretch);
  return { lease, frame, sent, after(ms) { now += ms; } };
}

test('the whole list at once when it changes, never twice the same, and the last one empty', () => {
  const { frame, sent } = start();
  frame([]);
  assert.deepEqual(sent, [], 'the app has none to begin with');
  frame([BOX]); frame([{ ...BOX }]); frame([BOX, OTHER]); frame([]); frame([]);
  assert.deepEqual(sent.map(({ page, stretch, seq, regions }) => [page, stretch, seq, regions]),
    [[7, 0, 1, [BOX]], [7, 0, 2, [BOX, OTHER]], [7, 0, 3, []]]);
});

test('even on battery saver the slowest resting frames keep the same boxes', () => {
  const { frame, sent, after } = start();
  for (let i = 0; i <= 20; i++) { frame([BOX]); after(1000 / rateOf('saver', 'still')); }
  assert.equal(sent.length, 11);
  assert.ok(sent.every(({ at, seq, regions }, i) => seq === i + 1 && regions[0] === BOX && at === i * 1000));
});

test('changes between frames cannot keep renewing boxes when frames stop', () => {
  const { lease, frame, sent, after } = start();
  frame([BOX]);
  after(100); lease.give([OTHER]);             // a thing gave way
  after(10000);
  assert.deepEqual(sent.map(s => s.regions), [[BOX], [OTHER]]);
  lease.give([BOX]); lease.give([OTHER]);
  assert.deepEqual(sent.at(-1).regions, []);
  frame([OTHER]);
  assert.deepEqual(sent.at(-1).regions, [OTHER]);
});

test('a change starts the wait anew: a page with a frame every 300 ms says no more than it has to', () => {
  const { frame, sent, after } = start();
  for (let i = 0; i < 20; i++) { frame([{ ...BOX, x: i }]); after(300); }
  assert.equal(sent.length, 20);
});

test('paused it is silent, whatever it is given; afterwards the first list goes out, also the one from before', () => {
  const { lease, frame, sent, after } = start(4);
  frame([BOX]);
  lease.pause();
  frame([OTHER]);
  after(5000);
  assert.equal(sent.length, 1);
  lease.begin(5);
  after(5000);
  assert.equal(sent.length, 1, 'nothing is known yet');
  frame([BOX]);
  assert.deepEqual(sent.map(({ stretch, seq }) => [stretch, seq]), [[4, 1], [5, 2]]);
});

test('a page that starts paused says nothing', () => {
  const { frame, sent } = start(null);
  frame([BOX]);
  assert.deepEqual(sent, []);
});

test('a silent loss or an exhausted drawing retry clears the stage until a successful picture', async t => {
  const live = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'], alive: false } });
  t.after(() => live.stop());
  const ctx = live.canvas.ctx, clear = ctx.clearRect, frames = [];
  let drew = false;
  live.runtime.on('drawn', () => { drew = true; });
  live.runtime.on('hitRegions', list => { frames.push([drew, list.length]); drew = false; });
  await live.step(60);
  assert.deepEqual(frames.at(-1), [true, 1]);
  ctx.isContextLost = () => true;
  await live.step();
  ctx.isContextLost = () => false;
  await live.step();
  ctx.clearRect = () => { throw new Error('stage unavailable'); };
  try { await live.step(); } finally { ctx.clearRect = clear; }
  await live.step();
  assert.deepEqual(frames.slice(-4), [[false, 0], [true, 1], [false, 0], [true, 1]]);
});
