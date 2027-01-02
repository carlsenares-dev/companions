// Somewhere far in Ambient, in steps (engine/mode-steps.js), in the real runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, ids } from './lib/live.mjs';
import { order } from '../engine/modes.js';
import { row } from '../engine/mode-rules.js';
import { trips } from '../engine/mode-trips.js';
import { setOut, smallWay, step, taken, underway } from '../engine/mode-steps.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { ownTravel } from '../engine/catalog.js';
import { travelTo } from '../engine/travel.js';
import { baseOf } from '../engine/companion.js';
import { doing } from '../engine/records.js';
import { props } from '../engine/stage.js';

const LOW = { id: 'low', kind: 'edge', x1: 300, x2: 800, y: 700 }, MIDDLE = { id: 'middle', kind: 'edge', x1: 620, x2: 1100, y: 520 }, HIGH = { id: 'high', kind: 'edge', x1: 1000, x2: 1500, y: 350 };
const ledge = id => (id === 'floor' ? FLOOR : discoverLedges().find(l => l.id === id));
const at = (id, x) => ({ ledge: ledge(id), dx: x - ledge(id).geom().x1, rest: 'stand' });

async function desk(t, ids = ['bit'], { surfaces = [LOW, MIDDLE, HIGH], mode = 'ambient', alive = false, seed = 'steps' } = {}) {
  const w = await live(ids, { options: { mode }, surfaces, alive, seed, size: 3 });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => ids.every(id => w.me(id).anchor && !w.me(id).moving));
  return { w, people: ids.map(w.me), ...w.runtime.commands };
}
// Its steps, one after the other, as its life takes them. What each was: [surface, way, points, near].
async function goThere({ w, run }, me, spot, between) {
  const seen = []; let last;
  const act = async fn => { let over = false, answer; run(me, async g => { try { answer = await fn(g); } finally { over = true; } }); await w.until(() => { const t = doing(me)?.trip; if (t && t !== last) { last = t; seen.push(t); } return over; }); return answer; };
  let answer = await act(g => setOut(g, spot));
  for (let n = 0; n < 20 && underway(me); n++) { await between?.(n); if (!underway(me)) break; answer = await act(step); }
  return { seen, answer };
}

test('the files load in any order', async () => {
  const { execFileSync } = await import('node:child_process');
  for (const first of ['mode-steps', 'mode-trips', 'mode-rules', 'travel', 'acts', 'abilities/highjump', 'abilities/scatter', 'abilities/warleap'])
    execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.window = { devicePixelRatio: 1 }; globalThis.document = { createElement: () => ({ style: {}, getContext: () => ({}) }) }; await import('./engine/${first}.js');`], { cwd: new URL('..', import.meta.url), timeout: 20000, stdio: 'pipe' });
});

test('only Ambient goes in steps, and one far trip stays refused there', () => {
  assert.deepEqual(order.filter(mode => row(mode).travel.steps), ['ambient']);
  assert.equal(row('ambient').travel.far, 0);
});

for (const id of ['bit', 'ares', 'clawd', 'duo', 'bee', 'frog', 'ghost', 'terminal']) test(id + ' gets to the high window over the two in between, each trip short and small', async t => {
  const d = await desk(t, [id]), [me] = d.people;
  d.w.place(id, 'floor', 120);
  const { seen } = await goThere(d, me, at('high', 1300));
  assert.equal(baseOf(me.anchor).id, 'high');
  assert.ok(Math.abs(me.x - 1300) <= 3, String(me.x));
  assert.ok(seen.every(q => q.size === 'small'), JSON.stringify(seen));
  assert.ok(seen.filter(q => q.name !== 'walk').every(q => q.distance <= 215), JSON.stringify(seen.map(q => [q.name, q.distance])));
  assert.ok(seen.length >= 3);
  assert.ok(!taken() && !me.moving && !me.jump && !me.rot && me.alpha === 1 && !me.dest);
});

test('down again, and up to the only window there is', async t => {
  const d = await desk(t, ['clawd']), [me] = d.people;
  d.w.place('clawd', 'high', 1300);
  await goThere(d, me, at('floor', 100));
  assert.equal(me.anchor.ledge, FLOOR);
  d.w.screen.surfaces.splice(0, 2);
  const { seen } = await goThere(d, me, at('high', 1200));
  assert.equal(baseOf(me.anchor).id, 'high');
  assert.ok(seen.some(q => q.name === 'hop' && q.distance > 300 && q.size === 'small' && !q.near));
});

test('one goal at a time, and it is over for somebody who was taken elsewhere', async t => {
  const d = await desk(t, ['clawd', 'bit']), [a, b] = d.people, { w, run } = d;
  w.place('clawd', 'floor', 120); w.place('bit', 'floor', 1500);
  let first, second;
  run(a, async g => { first = await setOut(g, at('high', 1300)); });
  await w.until(() => first !== undefined);
  run(b, async g => { second = await setOut(g, at('low', 400)); });
  await w.until(() => second !== undefined);
  assert.deepEqual([first, second], [true, false]);
  assert.ok(underway(a));
  const drop = w.pickUp('clawd');
  await w.play(300);
  assert.ok(!taken());
  drop();
  await w.until(() => a.anchor && !a.moving && !a.held);
  assert.ok(!underway(a));
});

test('a window on the way closes in the middle of a step, or between two; the goal itself goes away', async t => {
  for (const when of ['between', 'during', 'goal']) {
    const d = await desk(t, ['bit'], { seed: when }), [me] = d.people, { w, run } = d;
    w.place('bit', 'floor', 120);
    const drop = id => w.screen.surfaces.splice(w.screen.surfaces.findIndex(q => q.id === id), 1);
    if (when === 'during') {
      run(me, g => setOut(g, at('high', 1300)));
      await w.until(() => me.dest?.ledge.id === 'low' && me.alpha === 0 && me.y < 800);
      drop('low');
      await w.until(() => me.anchor && !me.moving && me.idle);
      assert.ok([FLOOR].includes(baseOf(me.anchor)));
      assert.ok(me.alpha === 1 && ![...props].some(p => p.kind === 'swirl'));
    } else {
      await goThere(d, me, at('high', 1300), n => { if (n === 0) drop(when === 'goal' ? 'high' : 'middle'); return w.play(50); });
      await w.until(() => me.anchor && !me.moving);
      assert.equal(baseOf(me.anchor).id === 'high', when === 'between');
    }
    assert.ok(!underway(me) || when === 'during');
    await w.close();
  }
});

test('cut off in any frame of a jump or a swirl it is whole and on its feet again', async t => {
  for (const id of ['bit', 'ares', 'clawd']) {
    const d = await desk(t, [id], { seed: id }), [me] = d.people, { w, run } = d;
    for (let frames = 4; frames < 190; frames += 9) {
      w.place(id, 'floor', 250);
      let over = false;
      run(me, async g => { try { await setOut(g, at('low', 420)); } finally { over = true; } });
      for (let i = 0; i < frames && !over; i++) await w.frame();
      run(me, async () => {});
      await w.until(() => me.anchor && !me.moving && !me.dest);
      assert.ok(me.alpha === 1 && !me.rot && !me.jump && me.rotAround === 'feet' && me.s === 3 && me.pose.tail === 0, id + ' ' + frames);
      assert.ok(![...props].some(p => p.kind === 'swirl'), id + ' ' + frames);
    }
    await w.close();
  }
});

test('a life in Ambient: it sets out now and then, rests a moment between the steps, and off the floor after 20 minutes', async t => {
  const { w, people: [me] } = await desk(t, ['clawd'], { alive: true, seed: 'life' });
  const before = row('ambient').travel.back; let minute = 0, ways = 0, last, high = 0, pauses = [], ended = null;
  for (const end = w.now + 120 * 60000; w.now < end;) {
    await w.frame(50);
    if (Math.floor(w.now / 60000) !== minute) { minute = Math.floor(w.now / 60000); w.send({ type: 'activity' }); }      // (somebody is there: it takes no nap)
    const trip = doing(me)?.trip;
    if (trip && trip !== last) { last = trip; if (trip.step) { ways++; if (ended) pauses.push(w.now - ended); } ended = null; }
    if (!trip && last && !me.moving) { ended ??= taken() ? w.now : null; }
    if (me.anchor && baseOf(me.anchor) !== FLOOR) high++;
  }
  assert.equal(before, 20);
  assert.ok(ways >= 8, 'steps: ' + ways);
  assert.ok(high > 0);
  const short = pauses.filter(ms => ms < 9000).length;
  assert.ok(short >= pauses.length * 0.6, JSON.stringify(pauses.map(Math.round)));
});

test('everybody goes up one step and down again, by a small way of its own or a jump', async t => {
  const wide = [{ id: 'low', kind: 'edge', x1: 60, x2: 1540, y: 700 }], ways = {};
  for (let i = 0; i < ids.length; i += 4) {
    const group = ids.slice(i, i + 4), w = await live(group, { options: { mode: 'ambient' }, surfaces: wide, size: 3, seed: 'all' });
    await w.until(() => group.every(id => w.me(id).idle));
    group.forEach((id, k) => w.place(id, 'floor', 220 + k * 380));
    for (const to of ['low', 'floor']) {
      const there = {};
      group.forEach((id, k) => w.runtime.commands.run(w.me(id), async g => { there[id] = await travelTo(at(to, 260 + k * 380), g, undefined, false, 'step'); }));
      await w.until(() => { for (const id of group) { const t = doing(w.me(id))?.trip; if (t) (ways[id] ??= {})[to] = t; } return group.every(id => there[id] !== undefined); }, 60000);
      for (const id of group) {
        const me = w.me(id), { name, size } = ways[id][to];
        assert.equal(there[id], 'there', id + ' to the ' + to);
        assert.equal(baseOf(me.anchor).id, to, id);
        assert.ok(size === 'small' && (['hop', 'route', 'parachute'].includes(name) || smallWay(name)), id + ' ' + name);
        assert.ok(me.alpha === 1 && !me.rot && !me.jump && me.s === 3, id);
      }
    }
    await w.close();
    assert.deepEqual(w.errors, [], group.join(' '));
  }
  const own = Object.values(ways).filter(q => smallWay(q.low.name)).length;
  assert.ok(own > 70, own + ' have a small way up of their own');
});

// Whether its next trip has begun, and that one.
const departed = (w, me, ready = t => t) => w.until(() => { const t = doing(me)?.trip; return t && ready(t); }).then(() => doing(me).trip);

test('up from the floor also with every way to travel switched off: it jumps', async t => {
  const { w, people: [me] } = await desk(t, ['clawd'], { surfaces: [{ ...LOW, y: 560 }] });
  me.does = { ...me.does, ...Object.fromEntries([...ownTravel(me.design), 'jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'].map(id => [id, false])) };
  w.place('clawd', 'floor', 700);
  assert.deepEqual(trips.compare(me, 'back').choices.map(c => [c.name, c.size]), [['hop', 'small']]);
  let over = false;
  w.runtime.commands.run(me, async g => { try { await trips.back(g); } finally { over = true; } });
  await w.until(() => over);
  assert.equal(baseOf(me.anchor).id, 'low');
});

test('another mode in the middle of a way ends it there', async t => {
  const d = await desk(t, ['clawd']), [me] = d.people, { w, run } = d;
  w.place('clawd', 'floor', 120);
  let over = false; const names = [];
  run(me, async g => { try { await setOut(g, at('high', 1300)); } finally { over = true; } });
  await departed(w, me);
  w.runtime.commands.setMode('lively');
  await w.until(() => { const q = doing(me)?.trip; if (q && !names.includes(q.name)) names.push(q.name); return over; });
  assert.deepEqual(names, ['walk']);
  assert.ok(!taken());
});

test('a way that is gone, or switched off, before it sets off is not taken', async t => {
  // (A route over a line between the two, which goes away while it stands up.)
  const a = { id: 'a', kind: 'edge', x1: 350, x2: 500, y: 700 }, b = { ...a, id: 'b', y: 646 }, line = { ...a, id: 'between', y: 673 };
  const d = await desk(t, ['clawd'], { surfaces: [a, b, line] }), [me] = d.people, { w, run } = d;
  w.place('clawd', 'a', 400); me.anchor.rest = 'sit'; me.pose.sit = true;
  run(me, g => travelTo(at('b', 401), g, undefined, false, 'step'));
  await w.frame();
  w.screen.surfaces.pop();
  const trip = await departed(w, me);
  assert.ok(trip.step && trip.size === 'small', JSON.stringify(trip));
  await w.until(() => me.anchor && !me.moving);
  await w.close();

  const e = await desk(t, ['ares']), [ares] = e.people;
  e.w.place('ares', 'floor', 250); ares.anchor.rest = 'sit'; ares.pose.sit = true;
  e.run(ares, g => travelTo(at('low', 420), g, undefined, false, 'step'));
  await e.w.until(() => ares.dest);
  e.w.runtime.setCompanion('ares', { does: { warleap: false } });
  assert.equal((await departed(e.w, ares)).name, 'hop');
  await e.w.until(() => ares.anchor && !ares.moving);
});

test('a goal whose window is gone keeps nobody else waiting, nor does one on the floor keep the next one there', async t => {
  const d = await desk(t, ['clawd', 'bit']), [a, b] = d.people, { w, run } = d;
  w.place('clawd', 'floor', 120); w.place('bit', 'floor', 1500);
  let first, second;
  run(a, async g => { first = await setOut(g, at('high', 1300)); });
  await w.until(() => first !== undefined);
  assert.ok(taken());
  w.screen.surfaces.pop();
  await w.frame();
  run(b, async g => { second = await setOut(g, at('middle', 900)); });
  await w.until(() => second !== undefined);
  assert.equal(second, true);
});

test('the oldest on the floor is on its way already: the next one may go up', async t => {
  const d = await desk(t, ['clawd', 'bit']), [a, b] = d.people, { w, run } = d;
  w.place('clawd', 'floor', 1500); w.place('bit', 'floor', 800);
  for (const me of [a, b]) me.living = me.gen;
  for (let n = 0; n < 21 * 60; n++) { await w.frame(1000); w.touch(); for (const me of [a, b]) { trips.floorTime(me, w.now); me.idle = true; me.living = me.gen; } }
  assert.ok(trips.due(a) || trips.due(b), 'one of them is due');
  // (A long walk first: after it, it rests on the floor, with its goal.)
  let first;
  run(a, async g => { first = await setOut(g, at('low', 320)); });
  await w.until(() => first !== undefined);
  assert.ok(underway(a) && a.anchor.ledge === FLOOR);
  for (const me of [a, b]) { trips.floorTime(me, w.now); me.idle = true; me.living = me.gen; }
  assert.ok(!trips.due(a) && trips.due(b));
});

test('where it can only land farther along, it walks there first instead of jumping far', async t => {
  const d = await desk(t, ['clawd']), [me] = d.people, { w } = d;
  Object.assign(w.screen, { keepFree: true, layered: true, over: [{ id: 'text', ownerId: 'low', z: 5, l: 290, t: 560, r: 535, b: 699 }] });
  await w.frame();
  w.place('clawd', 'floor', 250);
  const { seen } = await goThere(d, me, at('high', 1300));
  assert.equal(baseOf(me.anchor).id, 'high');
  assert.ok(seen.filter(q => q.name !== 'walk').every(q => q.distance <= 215), JSON.stringify(seen.map(q => [q.name, Math.round(q.distance)])));
});
