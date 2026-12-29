// node tools/record-hours.mjs 4     two hours at each pace (2, 4, 6 or 12 on screen)
// node tools/record-hours.mjs 4 1   one minute at each pace
import assert from 'node:assert/strict';
import { watchRecords } from './lib/watch-records.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// Report every distinct incident. A missing record can last for thousands of
// frames, so count those together until it ends or the run or symptom changes.
const recent = new WeakMap(), writers = new WeakMap(), incidents = new Map();
let place = '', failures = 0;
const origin = () => new Error().stack.split('\n').filter(line => /\/(engine|runtime)\//.test(line) && !line.includes('/records.js'))
  .slice(0, 3).map(line => line.trim().replace(/file:.*?\/(engine|runtime)\//, '$1/')).join(' <- ');
function failed(problem, me, changes = '') {
  const who = me?.design.id, key = [problem, who, me?.gen, worlds].join(' ');
  const was = incidents.get(key);
  failures++;
  if (!was || was.frame + 1 < frames) {
    console.log('Record error', place, key, recent.get(me), changes, writers.get(me));
  }
  incidents.set(key, { frame: frames, count: (was?.count ?? 0) + 1 });
}
const watch = watchRecords(new URL('../', import.meta.url), r => {
  const site = origin();
  for (const [me, n] of r.runs) recent.set(me, { action: r.id, from: r.outer?.id, run: n, site });
}, failed);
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

const fields = ['x', 'y', 'jump', 'rot', 'alpha', 'hold', 'variant'];
const stateOf = me => [me.x, me.y, me.jump, me.rot, me.alpha, me.pose.hold, me.pose.variant];
function observe(me, object, field) {
  const description = Object.getOwnPropertyDescriptor(object, field);
  if (!description?.writable || !description.configurable) return;
  let value = object[field];
  Object.defineProperty(object, field, {
    configurable: true, enumerable: description.enumerable, get: () => value,
    set(next) {
      if (value !== next && !doing(me)) writers.set(me, field + ' by ' + origin());
      value = next;
    },
  });
}

async function part(level, duration) {
  let screen = desk(120);
  const w = await live(ids, { alive: true, size: 3, start: 100000 + time, seed: 'records ' + ++worlds,
    options: { activity: level, gatherings: 'often' }, host: { world: { snapshot: () => screen } } });
  const { commands, inspect, showMe } = w.runtime, { cast, props } = inspect;
  const seen = new WeakSet(), before = new WeakMap(), people = [...cast];
  for (const me of people) {
    for (const key of [...fields.slice(0, 5), 'idle', 'moving', 'atIt']) observe(me, me, key);
    for (const key of fields.slice(5)) observe(me, me.pose, key);
  }
  const add = props.add;
  props.add = function (prop) {
    if (prop.owner && !doing(prop.owner)) writers.set(prop.owner, prop.kind + ' by ' + origin());
    return add.call(this, prop);
  };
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
      place = level + ' at ' + w.now + ' ms, problem / companion / run / world:';
      for (const error of w.errors.splice(0)) failed(String(error.stack ?? error));
      for (const r of watch.live) {
        if (r.over || !r.runs.size || !r.id || !r.by) failed('bad open action ' + r.id, r.asker);
        if (r.turn && (!watch.live.has(r.turn.owner) || r.turn.owner.turn !== r.turn)) failed('lost turn ' + r.id, r.asker);
        for (const [me, n] of r.runs) {
          if (!cast.includes(me) || me.gen !== n) failed(r.id + ' outlived run ' + n, me);
          let here = doing(me);
          while (here && here !== r) here = here.outer;
          if (!here) failed(r.id + ' hidden after its child finished', me);
        }
      }
      const newThings = new Map();
      for (const p of props) if (!seen.has(p)) { seen.add(p); if (p.owner) newThings.set(p.owner, p.kind); }
      for (const me of cast) {
        const r = doing(me), last = before.get(me), values = stateOf(me);
        const busy = !me.idle || me.moving || me.atIt === me.gen;
        if (!r) {
          const delta = [];
          if (last) for (let i = 0; i < fields.length; i++) {
            if (last.values[i] !== values[i]) delta.push(fields[i] + ' ' + last.values[i] + ' -> ' + values[i]);
          }
          if (newThings.has(me)) delta.push('prop ' + newThings.get(me));
          if (busy) failed('busy without a record', me, { idle: me.idle, moving: me.moving, atIt: me.atIt, delta });
          if (delta.length && !last?.active && !watch.changed.has(me) && !watch.reasons.has(me)) {
            failed('changed without an action ' + delta.map(d => d.split(' ')[0]), me, delta);
          }
        } else if (!busy && !['look', 'sunglasses'].includes(r.id)) failed('rests with ' + r.id, me);
        before.set(me, { values, active: !!r });
        watch.changed.delete(me); watch.reasons.delete(me);
      }
      if (frames % 100 === 0) low = Math.min(low, process.memoryUsage().heapUsed);
    }
    if (cast.length !== count) failed('missing companion');
    if (Number.isFinite(low)) heap.push(Math.round(low / 1048576));
  } finally {
    delete props.add;
    await w.close();
    Date.now = wall;
  }
  for (const r of watch.live) failed('still open at teardown ' + r.id, r.asker);
  for (const me of people) if (doing(me)) failed('action after teardown', me);
  watch.live.clear();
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
console.log({ count, hours: time / 3600000, worlds, actions, heap, ...watch.counts(), failures });
assert.equal(failures, 0, 'record violations over all frames');
assert.ok(opened > 0 && opened === ended);
if (minutes === 120) {
  for (const n of Object.values(actions)) assert.ok(n > 0);
  for (const id of ['hide', 'return', 'pickUp', 'scene']) assert.ok(watch.starts.has(id), id);
  const min = list => Math.min(...list);
  assert.ok(min(heap.slice(-5)) <= min(heap.slice(3, 8)) + 16, 'heap in MiB: ' + heap);
}
