// node tools/record-hours.mjs 4     two hours at each pace (2, 4, 6 or 12 on screen)
// node tools/record-hours.mjs 4 1   one minute at each pace
import assert from 'node:assert/strict';
import { watchRecords } from './lib/watch-records.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const watch = watchRecords(new URL('../', import.meta.url));
const { live } = await import('./lib/live.mjs');
const { doing } = await import('../engine/records.js');
const { ACTIVITY } = await import('../engine/activity.js');
const { goHome, comeOut } = await import('../engine/acts.js');
const count = Number(process.argv[2]), minutes = Number(process.argv[3] ?? 120);
assert.ok([2, 4, 6, 12].includes(count));
const levels = Object.keys(ACTIVITY);
const ids = ['clawd', 'chrome', 'bit', 'terminal', 'red-panda', 'panda', 'spark', 'lag', 'baku', 'clock', 'santa', 'krampus'].slice(0, count);
const random = randomFrom(seedOf('interrupt ' + count)), pick = list => list[Math.floor(random() * list.length)];
const wall = Date.now, heap = [];
let frames = 0, time = 0, worlds = 0;
const actions = { held: 0, home: 0, closed: 0, moved: 0, shown: 0, level: 0, covered: 0 };
function desk(x, closed = false, full = false) {
  const window = full ? { id: 'editor', z: 1, l: 0, t: 0, r: 1600, b: 900 } : { id: 'editor', z: 1, l: x, r: x + 880, t: 240, b: 670 };
  return { viewport: { width: 1600, height: 900, dpr: 1 }, layered: true, keepFree: true,
    home: { x: 1300, doorX: 1400, scale: 3 }, floor: { x1: 0, x2: 1600, y: 880, z: 90 },
    occluders: closed ? [] : [window], surfaces: closed || full ? [] : [
      { id: 'editor:top', ownerId: 'editor', kind: 'edge', x1: x + 4, x2: x + 876, y: 240 },
      { id: 'editor:line', ownerId: 'editor', kind: 'text', x1: x + 30, x2: x + 620, y: 475, room: 125, s: 3 },
    ] };
}

async function part(level, duration) {
  let screen = desk(120);
  const w = await live(ids, { alive: true, size: 3, start: 100000 + time, seed: 'records ' + ++worlds,
    options: { activity: level, gatherings: 'often' }, host: { world: { snapshot: () => screen } } });
  const { commands, inspect, showMe } = w.runtime, { cast, props } = inspect;
  const seen = new WeakSet(), before = new WeakMap();
  Date.now = () => 1800000000000 + w.now;
  let next = 15000, release = Infinity, until = Infinity, low = Infinity;
  try {
    for (let ms = 0; ms < duration; ms += 100) {
      if (ms >= release) { w.send({ type: 'up', pointerId: 1 }); release = Infinity; }
      if (ms >= until) { screen = desk(50); until = Infinity; }
      if (ms === 2000) { screen = desk(0, false, true); until = ms + 10000; actions.covered++; }
      if (ms >= next) {
        next += 3000 + Math.floor(19000 * random());
        const id = pick(ids), me = w.me(id);
        switch (Math.floor(random() * 8)) {
          case 0:
            if (commands.hold(id, { x: 700, y: 200, pointerId: 1 })) { actions.held++; release = ms + 600; }
            break;
          case 1: commands.run(me, me.atHome ? comeOut : goHome); actions.home++; break;
          case 2: screen = desk(0, true); actions.closed++; break;
          case 3: screen = desk(Math.floor(600 * random())); actions.moved++; break;
          case 4: showMe.play(id, pick(showMe.list(id)).key); actions.shown++; break;
          case 5: w.runtime.setOptions({ activity: pick(levels) }); actions.level++; break;
          case 6: w.send({ type: 'idle', ms: 65000, worked: 65000 }); break;
          case 7: w.touch(); break;
        }
      }
      await w.frame(Math.min(100, duration - ms)); frames++;
      if (w.errors.length) throw w.errors[0];
      for (const r of watch.live) {
        assert.ok(!r.over && r.runs.size && r.id && r.by, 'open action ' + r.id);
        if (r.turn) assert.ok(watch.live.has(r.turn.owner) && r.turn.owner.turn === r.turn, r.id + ' has a live turn');
        for (const [me, n] of r.runs) {
          assert.ok(cast.includes(me) && me.gen === n, r.id + ' outlived its run');
          let here = doing(me);
          while (here && here !== r) here = here.outer;
          assert.ok(here, r.id + ' hidden after its child finished');
        }
      }
      const newThings = new Set();
      for (const p of props) if (!seen.has(p)) { seen.add(p); if (p.owner) newThings.add(p.owner); }
      for (const me of cast) {
        const r = doing(me), last = before.get(me);
        const moving = last && (last.x !== me.x || last.y !== me.y || last.jump !== me.jump || last.rot !== me.rot);
        const shows = newThings.has(me) || last && (last.hold !== me.pose.hold || last.variant !== me.pose.variant || last.alpha !== me.alpha);
        const why = me.design.id + ' at ' + w.now;
        if (!r) {
          assert.ok(me.idle && !me.moving && me.atIt !== me.gen, why + ' busy without a record');
          assert.ok(!(moving || shows) || last?.active || watch.changed.has(me) || watch.reasons.has(me), why + ' changed without an action');
        } else if (me.idle && me.atIt !== me.gen && !me.moving) {
          assert.ok(['look', 'sunglasses'].includes(r.id), why + ' rests with ' + r.id);
        }
        before.set(me, { x: me.x, y: me.y, jump: me.jump, rot: me.rot, alpha: me.alpha, hold: me.pose.hold, variant: me.pose.variant, active: !!r });
        watch.changed.delete(me); watch.reasons.delete(me);
      }
      if (frames % 100 === 0) low = Math.min(low, process.memoryUsage().heapUsed);
    }
    assert.equal(cast.length, count);
    if (Number.isFinite(low)) heap.push(Math.round(low / 1048576));
  } finally {
    await w.close();
    Date.now = wall;
  }
  assert.equal(watch.live.size, 0, 'all records ended at teardown');
  for (const id of ids) assert.equal(doing(w.me(id)), null);
  time += duration;
}
for (const level of levels) {
  let left = minutes * 60000;
  while (left > 0) {
    const duration = Math.min(left, 480000 + Math.floor(random() * 480000));
    await part(level, duration);
    left -= duration;
  }
  console.log(level, count, frames, watch.counts());
}
const { opened, ended } = watch.counts();
assert.ok(opened > 0 && opened === ended);
if (minutes === 120) {
  for (const n of Object.values(actions)) assert.ok(n > 0);
  for (const id of ['hide', 'return', 'pickUp', 'scene']) assert.ok(watch.starts.has(id), id);
  const min = list => Math.min(...list);
  assert.ok(min(heap.slice(-5)) <= min(heap.slice(3, 8)) + 16, 'heap in MiB: ' + heap);
}
console.log({ count, hours: time / 3600000, worlds, actions, heap, ...watch.counts() });
