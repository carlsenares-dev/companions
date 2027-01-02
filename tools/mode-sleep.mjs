// node tools/mode-sleep.mjs ambient 12 [nights]
// Watch the actual transitions, including a sleep that lasts less than
// one frame when the signal arrived while the companion was lying down.
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { nap } from '../engine/acts.js';
import { clockNow } from '../engine/clock.js';
import { row } from '../engine/mode-rules.js';

const [mode, count, nights = '60'] = process.argv.slice(2);
const n = Number(count), span = row(mode).clocks.naps.wake;
assert.ok(span && [2, 6, 12].includes(n) && Number(nights) > 0);
const ids = 'clawd chrome explorer terminal fox panda bit dog red-panda pig duo ares'.split(' ').slice(0, n);
const w = await live(ids, { seed: mode + count, surfaces: [], size: 2, options: { mode } });
const { inspect, commands } = w.runtime, { cast } = inspect;
const times = new Map(), frame = 100;
let early = 0, full = 0, interrupted = 0, movement = 0, total = 0;
const start = clockNow();
try {
  await w.until(() => cast.every(me => me.idle));
  assert.equal(cast.length, n);
  for (const me of cast) {
    let asleep = me.sleeping;
    Object.defineProperty(me, 'sleeping', {
      get() { return asleep; },
      set(value) {
        if (!!value !== !!asleep) times.get(me)[value ? 'down' : 'up'].push(clockNow());
        asleep = value;
      },
    });
  }
  for (let i = 0; i < Number(nights); i++) {
    for (const [k, me] of cast.entries()) {
      w.place(me.design.id, 'floor', 80 + k * 120);
      times.set(me, { down: [], up: [] });
      commands.run(me, g => nap(g, inspect.state, { bed: false }));
    }
    await w.frame(frame);
    if (i % 2) await w.until(() => cast.every(me => me.sleeping), 20000);
    else assert.ok(cast.every(me => me.napState && !me.sleeping));
    const signal = clockNow(), key = () => w.send({ type: 'key' });
    if (i % 3) key();
    else {
      w.send({ type: 'out' });
      for (const x of [100, 150, 810]) w.send({ type: 'move', x, y: 120 });
      movement++;
    }
    const planned = new Set();
    for (const me of cast) {
      const row = times.get(me);
      row.at = me.napState.wakeAt;
      assert.ok(row.at >= signal && row.at <= signal + span * 1000, 'outside wake span');
      const second = Math.floor(row.at / 1000);
      row.full = planned.size === span;
      if (row.full) full++;
      else assert.ok(!planned.has(second), 'two deadlines in one second with room');
      planned.add(second);
    }
    if (i % 4 === 0) {
      w.runtime.pause();
      w.pass(90000);
      w.runtime.resume();
      assert.equal(clockNow(), signal);
      interrupted++;
    }
    do {
      await w.frame(frame);
      if (i % 3 === 1) key();                      // held through the last wake
      for (const me of cast) if (me.napState) assert.equal(me.napState.wakeAt, times.get(me).at, 'redrawn');
      assert.ok(clockNow() - signal < (span + 30) * 1000, 'never woke');
    } while (!cast.every(me => me.idle));
    const starts = new Set();
    for (const me of cast) {
      const { at, down, up, full } = times.get(me);
      assert.equal(down.length, 1, 'missed sleep');
      assert.equal(up.length, 1, 'missed or repeated wake');
      assert.equal(up[0], Math.max(at, down[0]), 'wrong frame at start of waking');
      assert.ok(!me.napState);
      // A missed deadline must take the very frame of lying down.
      if (down[0] > at) early++;
      else if (!full) {
        const second = Math.floor(up[0] / 1000);
        assert.ok(!starts.has(second), 'two wakes in one free second');
        starts.add(second);
      }
      total++;
    }
    assert.deepEqual(w.errors, []);
  }
  console.log({ mode, n, hours: (clockNow() - start) / 3600000, total, early, full, interrupted, movement });
} finally { await w.close(); }
assert.deepEqual(w.errors, []);
