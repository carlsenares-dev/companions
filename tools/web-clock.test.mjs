// What the website script does about frames that fail (web/clock.js, guardFrames): the page gets its clicks back at once, a
// few bad frames are got over, and a fault that stays or keeps coming back ends it. On a pretend clock, with the runtime's
// own scheduler. (The same with a real page, its button and the console: web/check.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../runtime/clock.js';
import { guardFrames } from '../web/clock.js';

// Plays frames as the host and the runtime do. `faults(i)`: what goes wrong in frame i: 'look' (before anything is drawn),
// 'host' (in the host's own part), 'act' (in an action, while the frame is drawn all the same), or nothing.
function play(frames, faults, { pauseAt = -1 } = {}) {
  const seen = { missed: [], over: [], said: [] }, log = console.error;
  let next = null, i = 0;
  const watched = guardFrames({ now: () => i * 33, requestFrame: cb => { next = cb; return 1; }, cancelFrame: () => { next = null; } },
    { missed: () => seen.missed.push(i), over: e => { seen.over.push([i, e.message]); clock.pause(); } });
  const clock = createClock(watched.clock);
  const fault = kind => { if (faults(i) === kind) throw new Error(`${kind} ${i}`); };
  const loop = () => { clock.frame(loop); fault('look'); watched.drawn(() => fault('host')); };
  const act = () => { clock.frame(act); fault('act'); };
  console.error = e => seen.said.push(e.message);
  try {
    clock.frame(act); clock.frame(loop); clock.resume();
    for (; i < frames && next; i++) {
      if (i === pauseAt) { clock.pause(); clock.resume(); }
      const cb = next; next = null; cb(i * 33);
    }
  } finally { console.error = log; }
  return { ...seen, frames: i };
}

test('a frame that fails is missed at once, and got over: its error is said once', () => {
  for (const kind of ['look', 'host']) {
    const { missed, over, said, frames } = play(200, i => i === 5 && kind);
    assert.deepEqual([missed, over, said, frames], [[5], [], [`${kind} 5`], 200], kind);
  }
  const { missed, over, said } = play(200, i => i >= 5 && i < 20 && 'look');
  assert.deepEqual([missed.length, over.length, said], [15, 0, ['look 5']], 'fifteen in a row are got over, too');
});

test('a fault that stays ends it after about a second, with its first error', () => {
  const { missed, over, said } = play(200, i => i >= 10 && 'look');
  assert.deepEqual([missed.length, over, said], [30, [[39, 'look 10']], []]);
  assert.deepEqual(play(200, i => i >= 10 && 'look', { pauseAt: 25 }).over, over, 'a pause in between changes nothing');
});

test('a fault that comes back every few frames ends it, one every few seconds does not', () => {
  const often = play(400, i => i % 4 === 0 && 'look');
  assert.deepEqual(often.over, [[116, 'look 0']]);
  const rare = play(1000, i => i % 90 === 0 && 'look');
  assert.deepEqual([rare.over, rare.missed.length], [[], 12]);
});

test("an action's error in a frame that is drawn is said as always, and nothing is missed", () => {
  const { missed, over, said } = play(60, i => i % 2 === 0 && 'act');
  assert.deepEqual([missed, over, said.length], [[], [], 30]);
});
