// When a page tells the app where it takes clicks (app/lease.js): at once when that changes, and again within a second for as
// long as there is anything, whatever its frames do.   node --test desktop/tests/lease.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLease } from '../app/lease.js';

const BOX = { id: 'bit', x: 10, y: 20, width: 30, height: 40 }, OTHER = { ...BOX, x: 11 };
// A lease of the page 7, with a pretend clock: after(ms) lets time go by. `sent`: every message, with when it went out.
function start(stretch = 0) {
  let now = 0, timers = [];
  const sent = [];
  const lease = createLease({ page: 7, send: list => sent.push({ at: now, ...list }),
    set: (fn, ms) => { const timer = { fn, at: now + ms }; timers.push(timer); return timer; }, clear: timer => { timers = timers.filter(t => t !== timer); } });
  const after = ms => {
    for (const end = now + ms; ; ) {
      const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) { now = end; return; }
      now = next.at; timers = timers.filter(t => t !== next); next.fn();
    }
  };
  if (stretch !== null) lease.begin(stretch);
  return { lease, sent, after, waiting: () => timers.length };
}

test('the whole list at once when it changes, never twice the same, and the last one empty', () => {
  const { lease, sent } = start();
  lease.give([]);
  assert.deepEqual(sent, [], 'the app has none to begin with');
  lease.give([BOX]); lease.give([{ ...BOX }]); lease.give([BOX, OTHER]); lease.give([]); lease.give([]);
  assert.deepEqual(sent.map(({ page, stretch, seq, regions }) => [page, stretch, seq, regions]),
    [[7, 0, 1, [BOX]], [7, 0, 2, [BOX, OTHER]], [7, 0, 3, []]]);
});

test('at rest, with no frame at all, it is said again at least once a second, until there is nothing', () => {
  const { lease, sent, after, waiting } = start();
  lease.give([BOX]);
  after(10000);
  assert.ok(sent.length > 10 && sent.every(({ at, seq, regions }, i) => seq === i + 1 && regions[0] === sent[0].regions[0] && (!i || at - sent[i - 1].at <= 1000)), `${sent.length} in ten seconds`);
  lease.give([]);
  const { length } = sent;
  after(10000);
  assert.deepEqual([sent.length, waiting()], [length, 0], 'without any there is no message and no timer');
});

test('a change starts the wait anew: a page with a frame every 300 ms says no more than it has to', () => {
  const { lease, sent, after } = start();
  for (let i = 0; i < 20; i++) { lease.give([{ ...BOX, x: i }]); after(300); }
  assert.equal(sent.length, 20);
});

test('paused it is silent, whatever it is given; afterwards the first list goes out, also the one from before', () => {
  const { lease, sent, after, waiting } = start(4);
  lease.give([BOX]);
  lease.pause();
  lease.give([OTHER]);
  after(5000);
  assert.deepEqual([sent.length, waiting()], [1, 0]);
  lease.begin(5);
  after(5000);
  assert.equal(sent.length, 1, 'nothing is known yet');
  lease.give([BOX]);
  assert.deepEqual(sent.map(({ stretch, seq }) => [stretch, seq]), [[4, 1], [5, 2]]);
});

test('a page that starts paused says nothing', () => {
  const { lease, sent } = start(null);
  lease.give([BOX]);
  assert.deepEqual(sent, []);
});
