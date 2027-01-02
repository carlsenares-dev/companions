// node tools/mode-changes.mjs wild ambient 1 10 --pointer
// node tools/mode-changes.mjs opening 4 1 25
// node tools/mode-changes.mjs gently relaxed 1 4
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

let painted = new Set(), sounds = 0;
globalThis.modePaint = it => painted.add(it);
globalThis.Audio = class {
  play() { sounds++; return Promise.resolve(); }
  pause() {}
};
registerHooks({ load(url, context, next) {
  const r = next(url, context);
  if (!/\/engine\/(stage|companion|particles)\.js$/.test(url)) return r;
  const source = r.source.toString()
    .replace(/function (drawBack|drawInFront|paint)\(p,[^{]+\{/g, '$& globalThis.modePaint(p);')
    .replace(/function drawCompanion\(me, now[^{]*\) \{/, '$& globalThis.modePaint(me);');
  return { ...r, source };
} });
const { live } = await import('./lib/live.mjs');
const { ownIdle } = await import('../engine/catalog.js');
const { doing } = await import('../engine/records.js');
const { screenMode } = await import('../engine/modes.js');
const { row, louder } = await import('../engine/mode-rules.js');
const { wait } = await import('../engine/core.js');
const { duelOn } = await import('../engine/duel.js');

const [task, target, first, last] = process.argv.slice(2);
const roster = 'clawd bit explorer cat ares fox clock terminal baku pig panda recycle-bin'.split(' ');
const active = () => [...screenMode.events.active];
function chain(me) {
  const all = [];
  for (let r = doing(me); r; r = r.outer) all.unshift(r);
  return all;
}

async function opening(w, n) {
  const { cast, props, mode } = w.runtime.inspect;
  if (n < 6) {
    w.send({ type: 'idle', ms: 600000 });
    await w.until(() => cast.every(me => me.sleeping && me.napState), 45000);
  }
  const now = w.now;
  if (mode !== 'wild') assert.ok(w.runtime.commands.setMode('wild'));
  for (const me of cast) if (me.napState) assert.ok(me.napState.wakeAt <= now + 5000);
  while (w.now - now < 30000) {
    painted.clear();
    await w.frame(50);
    if (w.now - now > 5050) assert.ok(!cast.some(me => me.sleeping), 'asleep after five seconds');
    const seen = [...props].find(p => painted.has(p) && (p.kind === 'speaker' && p.reveal || p.kind === 'pest'));
    const duel = duelOn();
    if (seen) return [seen.kind, w.now - now];
    if (duel && duel.fighters.every(me => painted.has(me))) return ['duel', w.now - now];
    // A companion can begin a big move while a host is still walking.
    for (const me of cast) if (painted.has(me) && me.alpha > .5) {
      const move = chain(me).find(r => !r.event && r.size === 'big' && r.since < w.now && ownIdle(me.design).includes(r.id));
      if (move) return [move.id, w.now - now];
    }
  }
  assert.fail('no visible opening');
}

async function gentle(w, seed) {
  const { clocks, cast } = w.runtime.inspect;
  screenMode.events.opening = null;
  const timer = clocks[(seed - 1) % clocks.length];
  timer.elapsed = timer.interval;
  const current = () => active().find(h => h.kind === timer.kind && h.visible);
  await w.until(current, 60000);
  const h = current();
  await w.play(400);
  assert.ok(!h.over);
  const old = cast.map(me => me.gen);
  assert.ok(w.runtime.commands.setMode(target, { gently: true }));
  assert.deepEqual(cast.map(me => me.gen), old);
  assert.ok(!h.over);
  await w.play(180000, 100);
  assert.ok(h.over && !cast.some(me => me.evil));
  for (const me of cast) for (const r of chain(me))
    assert.ok(!louder(r.size, row(target).may.largest), r.id);
  return [timer.kind, h.ended];
}

async function change(w, seed, key) {
  const { cast } = w.runtime.inspect, { may, travel } = row(target);
  const random = randomFrom(seedOf('instant ' + key));
  await w.play(1000 + random() * 85000, 50);
  await w.until(() => cast.some(me => chain(me).some(r => r.size || r.trip)), 90000);
  if (seed % 2 === 0) {
    const free = cast.find(me => me.idle && !doing(me));
    if (free) w.runtime.commands.run(free, g => wait(5000, g));
  }
  const requested = cast.filter(me => doing(me)?.asked).map(me => [me, me.gen]);
  const all = active().filter(h => !h.asked && !h.hunt && !may[h.kind]);
  const before = cast.map(me => [me, me.gen, chain(me)]);
  const gone = new Set(all.flatMap(h => [...h.things]));
  assert.ok(w.runtime.commands.setMode(target));
  for (const [me, n] of requested) assert.equal(me.gen, n, 'request cut');
  for (const h of all) assert.ok(h.over && !h.record?.turn?.owner, h.kind);
  const cut = before.filter(([me, n]) => me.gen !== n);
  for (const [me, n, records] of before) {
    if (me.napState || records.some(r => r.event || r.asked || r.trip?.rescue || ['fall', 'moveOn'].includes(r.id))) continue;
    if (records.some(r => louder(r.size, may.largest) || r.id === 'pointer' && !may.pointer ||
        r.trip && (louder(r.trip.size, travel.limit) || !r.trip.near && !travel.far)))
      assert.notEqual(me.gen, n, records.map(r => r.id).join('/'));
  }
  for (const [, , records] of cut) for (const r of records) {
    if (r.things) for (const p of r.things) gone.add(p);
    if (r.turn?.owner === r) assert.ok(!r.over);
  }
  await w.play(950, 50);
  sounds = 0;
  painted.clear();
  await w.play(2050, 50);
  for (const p of gone) assert.ok(!painted.has(p) && !w.runtime.inspect.props.has(p), p.kind);
  if (target === 'ambient' && !requested.length) assert.equal(sounds, 0);
  for (const [me, n] of cut) {
    assert.ok(painted.has(me) && !me.held && !me.evil);
    if (!doing(me)) assert.ok(me.anchor && !me.carrier && !me.moving && !me.tint && !me.pose.hold && me.alpha === 1, me.design.id);
    for (const r of chain(me)) assert.notEqual(r.runs.get(me), n);
  }
  return [cut.length, all.map(h => h.kind).join(','), requested.length];
}

async function sample(n, seed, key) {
  const mode = task === 'opening' ? n === 6 && seed % 2 ? 'wild' : 'ambient' : task === 'gently' ? 'wild' : task;
  const w = await live(roster.slice(0, n), { seed: key, start: 1000000 * seed, alive: true,
    size: 3, surfaces: task === 'opening' ? [] : undefined, options: { mode }, restingPointer: process.argv.includes('--pointer') });
  let values;
  try {
    values = task === 'opening' ? await opening(w, n) : task === 'gently' ? await gentle(w, seed) : await change(w, seed, key);
  } finally { painted.clear(); await w.close(); }
  assert.deepEqual(w.errors.map(String), [], key);
  console.log(key, ...values);
}
const failures = [];
for (let seed = +first; seed <= +last; seed++) {
  for (const n of task === 'opening' ? [+target] : task === 'gently' ? [6] : [2, 4, 6, 12]) {
    const key = [task, target, n, seed].join('/');
    try { await sample(n, seed, key); }
    catch (error) {
      console.error('FAILED', key, error);
      failures.push(key);
    }
  }
}
if (failures.length) {
  console.error('Failed samples', failures.join(', '));
  process.exitCode = 1;
}
