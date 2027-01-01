// Ambient: everybody spread over the whole screen, by chance and without going on for ever, and nobody like a statue (engine/spread.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids, live } from './lib/live.mjs';
import { baseOf } from '../engine/companion.js';
import { ability } from '../engine/abilities.js';
import { can, ownTravel } from '../engine/catalog.js';
import { crowded, glance, noWayTo, roomier, stays, watch } from '../engine/spread.js';
import { trips } from '../engine/mode-trips.js';
import { doing } from '../engine/records.js';
import { discoverLedges, FLOOR } from '../engine/world.js';

const WINDOWS = [{ id: 'a', ownerId: 'a', kind: 'edge', x1: 60, x2: 760, y: 250 }, { id: 'b', ownerId: 'b', kind: 'edge', x1: 820, x2: 1450, y: 190 }];
const LINES = [{ id: 'line', kind: 'edge', x1: 120, x2: 520, y: 560 }, { id: 'icon', kind: 'edge', x1: 1180, x2: 1260, y: 600 }];
const FOUR = ['bit', 'ares', 'clawd', 'chrome'];

async function desk(t, who = FOUR, { mode = 'ambient', ...more } = {}) {
  const w = await live(who, { alive: true, size: 3, seed: 'spread', options: { mode }, surfaces: [...WINDOWS, ...LINES], ...more }), people = who.map(id => w.me(id));
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => people.every(me => me.anchor && !me.moving));
  who.forEach((id, i) => w.place(id, 'floor', 1600 * (i + 0.5) / who.length));
  await w.frame(50);
  // For so many minutes, with somebody at the computer.
  const minutes = async (n, each = () => {}) => {
    let sent = 0;
    for (const end = w.now + n * 60000; w.now < end;) { await w.frame(100); if (w.now >= sent) { sent = w.now + 15000; w.send({ type: 'activity' }); } each(); }
  };
  return { w, people, minutes };
}
const on = me => me.anchor && baseOf(me.anchor).id;
const places = people => people.map(({ x, y }) => ({ x, y }));
const all = list => list.reduce((sum, p) => sum + crowded(p.x, p.y, list.filter(q => q !== p)), 0);

test('how crowded it is counts the same from either side, and more on the same bar, however far along it', async t => {
  const { w } = await desk(t);
  const a = { x: 200, y: 880 }, b = { x: 620, y: 300 };
  assert.equal(w.screen.width, 1600);
  assert.ok(Math.abs(crowded(a.x, a.y, [b]) - crowded(b.x, b.y, [a])) < 1e-9);
  assert.ok(crowded(100, 880, [{ x: 1500, y: 880 }]) > 0.25);
  assert.equal(crowded(100, 880, [{ x: 1500, y: 200 }]), 0);
});

test('four in even distances along the bottom edge spread over what else is free, and then stay about as they are', async t => {
  const { people, minutes } = await desk(t);
  let first = null, n = 0, one = 0, far = 0, moving = 0; const seen = new WeakSet(), before = all(places(people));
  const look = () => {
    for (const me of people) { const trip = doing(me)?.trip; if (trip && !seen.has(trip)) { seen.add(trip); if (trip.step && trip.name !== 'walk') far++; } }
    if (!people.every(me => me.anchor && !me.moving)) { moving += 100; return; }
    n++;
    if (people.every(me => on(me) === 'floor')) one++; else first ??= n;
  };
  await minutes(12, look);
  assert.ok(first && one / n < 0.6, 'all on the bottom edge: ' + Math.round(one / n * 100) + ' %');
  assert.ok(new Set(people.map(on)).size >= 3, people.map(on).join());
  assert.ok(all(places(people)) < before * 0.6);
  n = one = far = moving = 0;
  await minutes(30, look);
  assert.ok(one / n < 0.05 && far <= 8 && moving < 3 * 60000, `together again ${one} of ${n}; in half an hour up or down ${far} times, on the move ${Math.round(moving / 1000)} s`);
});

test('nobody stands there like a statue: something about everybody changes within about three minutes', async t => {
  const { w, people, minutes } = await desk(t), last = new Map(), longest = new Map();
  let aside = 0, n = 0;
  await minutes(25, () => { for (const me of people) {
    const key = [Math.round(me.x / 12), Math.round(me.y / 12), me.pose.eyes, me.view, me.anchor?.rest].join(), was = last.get(me);
    if (was?.key !== key) last.set(me, { key, at: w.now }); else longest.set(me, Math.max(longest.get(me) ?? 0, w.now - was.at));
    if (!me.moving) { n++; if (me.pose.eyes !== 'center' || me.view === 'side') aside++; }
  } });
  for (const me of people) assert.ok(longest.get(me) < 200000, me.design.id + ' ' + Math.round(longest.get(me) / 1000) + ' s');
  assert.ok(aside / n > 0.45, 'looks somewhere else ' + Math.round(aside / n * 100) + ' % of the time');
});

test('one that opens starts nothing, nor one that comes and goes: what stays counts', async t => {
  const { w, people, minutes } = await desk(t, FOUR, { surfaces: [] }), toIt = new Set();
  await minutes(1);
  w.screen.surfaces = [WINDOWS[1]];
  await w.frame(50);
  for (const me of people) assert.equal(roomier(me), null, me.design.id);
  let open = true, next = w.now + 20000;
  await minutes(18, () => {
    if (w.now >= next) { open = !open; next = w.now + (open ? 20000 : 30000); w.screen.surfaces = open ? [WINDOWS[1]] : []; }
    for (const me of people) if (me.dest && baseOf(me.dest).id === 'b' && !doing(me)?.trip?.rescue) toIt.add(me.design.id);
  });
  assert.deepEqual([...toIt], []);
  w.screen.surfaces = [WINDOWS[1]];
  await minutes(14);
  assert.ok(people.some(me => on(me) === 'b'), 'and once it stays, somebody goes there');
});

test('a place keeps how long it has been there under another name and in pieces; one that was moved is a new one', async t => {
  const { w, minutes } = await desk(t, ['clawd']);
  await minutes(1);
  assert.ok(stays(300, 250) > 0.99);
  w.screen.surfaces = [{ ...WINDOWS[0], id: 'other', x2: 400 }, { ...WINDOWS[0], id: 'piece', x1: 400 }];
  await minutes(1);
  assert.ok(stays(300, 250) > 0.99 && stays(600, 250) > 0.99);
  w.screen.surfaces = [{ ...WINDOWS[0], y: 420 }];
  await minutes(0.5);
  assert.ok(stays(300, 420) < 0.3 && stays(300, 250) < 0.9 && stays(300, 250) > 0.6, [stays(300, 420), stays(300, 250)].join());
  // (Behind another window nobody can stand there.)
  w.screen.occluders = [{ id: 'front', l: 0, r: 1600, t: 100, b: 880, z: 5 }];
  await minutes(6);
  assert.ok(stays(300, 420) < 0.3, String(stays(300, 420)));
  w.screen.width = 1500;
  await w.frame(50); watch(w.now + 5000);
  assert.ok(stays(300, 250) === 0);
});

test('where there is no way it looks aside, and asks for another place after that', async t => {
  const { w, people: [me], minutes } = await desk(t, FOUR, { alive: false });
  await minutes(0.2);
  const to = roomier(me);
  assert.ok(to && to.pull > 0.3 && baseOf(to.spot) !== FLOOR);
  w.screen.surfaces = w.screen.surfaces.filter(l => l.id !== baseOf(to.spot).id);
  let done = false;
  w.runtime.commands.run(me, async g => { await trips.far(g, to); done = true; });
  await w.until(() => done, 20000);
  w.screen.surfaces = [...WINDOWS, ...LINES]; await w.frame(50);
  for (let k = 0; k < 20; k++) assert.notEqual(baseOf(roomier(me).spot).id, baseOf(to.spot).id);
});

test('a surface that nobody is to choose (weight 0) is never where they spread to', async t => {
  const bar = { ...WINDOWS[1], id: 'bar', weight: 0 }, { w, people, minutes } = await desk(t, FOUR, { surfaces: [bar] }), there = new Set();
  await minutes(6, () => { for (const me of people) if (me.dest && baseOf(me.dest).id === 'bar') there.add(me.design.id); });
  assert.deepEqual([...there, ...w.errors], []);
  assert.ok(people.every(me => me.alpha === 1 && !me.atHome && (me.anchor || me.moving)));
});

test('a window that opens while nobody looked (the computer slept) is a new one', async t => {
  const { w, minutes } = await desk(t, ['clawd'], { surfaces: [LINES[0]] });
  await minutes(1);
  w.screen.surfaces = [LINES[0], WINDOWS[1]];
  await w.frame(10 * 60000);
  await w.frame(50);
  assert.ok(stays(1000, 190) < 0.1 && stays(300, 560) > 0.9, [stays(1000, 190), stays(300, 560)].join());
});

test('another runtime in the same page begins with its own screen', async t => {
  const before = await live(['clawd'], { size: 3, options: { mode: 'ambient' }, surfaces: [WINDOWS[0]] });
  for (let k = 0; k < 50; k++) await before.frame(100);
  assert.ok(stays(300, 250) > 0.9);
  noWayTo({ ledge: { id: 'b' } });
  await before.close();
  const { w, people: [me] } = await desk(t, FOUR, { alive: false, surfaces: [WINDOWS[1]] });
  await w.frame(50);
  assert.ok(stays(1000, 190) > 0.9 && stays(300, 250) === 0);
  assert.equal(baseOf(roomier(me).spot).id, 'b', 'where there was no way in the other one');
});

test('a surface high up with a small size of its own counts as well', async t => {
  const { w, people: [me], minutes } = await desk(t, FOUR, { alive: false, size: 6, surfaces: [{ id: 'shelf', kind: 'edge', x1: 300, x2: 1300, y: 30, scale: 1 }] });
  await minutes(0.2);
  assert.ok(w && roomier(me)?.pull > 0.3);
});

test('on its way it makes no stop on a window that has only just opened', async t => {
  const { w, people: [me], minutes } = await desk(t, ['clawd'], { alive: false, surfaces: [{ id: 'shelf', kind: 'edge', x1: 300, x2: 1300, y: 160 }] }), on = new Set();
  await minutes(1);
  w.screen.surfaces.push({ id: 'new', kind: 'edge', x1: 300, x2: 1300, y: 700 });
  await w.frame(50);
  const ledge = discoverLedges().find(l => l.id === 'shelf');
  let over = false;
  w.runtime.commands.run(me, async g => { await trips.far(g, { spot: { ledge, dx: 400, rest: 'stand' } }); while (trips.underway(me)) await trips.step(g); over = true; });
  await w.until(() => { if (me.dest) on.add(baseOf(me.dest).id); return over; }, 60000);
  assert.ok(on.has('shelf') && !on.has('new'), [...on].join());
});

test('alone with two seats it changes over now and then, and is not on its way all the time', async t => {
  const { w, people: [me], minutes } = await desk(t, ['clawd'], { surfaces: [{ id: 'one', kind: 'edge', x1: 560, x2: 680, y: 400 }, { id: 'two', kind: 'edge', x1: 690, x2: 810, y: 400 }] });
  w.place('clawd', 'one', 620);
  assert.equal(roomier(me), null);
  w.pass(15 * 60000); await w.frame(50);
  assert.ok(roomier(me)?.pull > 0.2, 'after a quarter of an hour it would like to go');
  w.place('clawd', 'two', 750);
  assert.equal(roomier(me), null, 'and there it stays for a while again');
  w.place('clawd', 'one', 620);
  let last = 'one', over = 0;
  await minutes(180, () => { const id = me.anchor && !me.moving && on(me); if (id && id !== last) { last = id; over++; } });
  assert.ok(over <= 15, over + ' times in three hours');
});

test('who has no side view only moves its eyes, the others turn as they do when they walk', async t => {
  const { w, people } = await desk(t, ['clawd', 'glyph', 'cat'], { alive: false }), turned = new Set();
  for (let k = 0; k < 14; k++) {
    let over = 0;
    for (const me of people) w.runtime.commands.run(me, async g => { await glance(g); over++; });
    await w.until(() => { for (const me of people) if (me.target.view === 'side') { turned.add(me.design.id); assert.equal(me.target.bw, me.shapes.side.bw); } return over === 3; }, 30000);
  }
  assert.deepEqual([...turned].sort(), ['cat', 'clawd']);
});

test('cut off while it looks aside, it faces the front again', async t => {
  const { w, people } = await desk(t, FOUR, { alive: false });
  for (const me of people) for (let k = 0; k < 6; k++) {
    w.runtime.commands.run(me, g => glance(g));
    for (let n = 0; n < 12 + k * 9; n++) await w.frame(50);
    let over = false;
    w.runtime.commands.run(me, async () => { over = true; });
    await w.until(() => over && me.view === 'front' && me.target.view === 'front', 3000);
  }
});

// The jetpack, the hook and the like are for who has no way of its own.
for (const mode of ['ambient', 'relaxed']) test(`a trip that has to be goes by nobody else's way in ${mode}: everybody`, async t => {
  for (let i = 0; i < ids.length; i += 8) {
    const group = ids.slice(i, i + 8), w = await live(group, { size: 3, seed: 'own ways', options: { mode }, surfaces: [{ id: 'up', kind: 'edge', x1: 60, x2: 1540, y: 240 }] });
    await w.until(() => group.every(id => w.me(id).idle));
    group.forEach((id, k) => w.place(id, 'floor', 110 + k * 195));
    await w.frame(50);
    for (const id of group) {
      const me = w.me(id), { best, choices } = trips.compare(me, 'back');
      assert.ok(ownTravel(me.design).length && best, id);
      for (const { name, way, size, rank } of choices.filter(c => c.rank <= best.rank))
        assert.ok(way.go || ability(name)?.travel && can(me, name) && size !== 'big' || ['walk', 'hop', 'route'].includes(name), `${id}: ${name} ${rank}`);
    }
    await w.close();
    assert.deepEqual(w.errors, [], group.join());
  }
});

test('Bit gets off the floor in Relaxed by its own quiet way', async t => {
  const { w, people: [bit] } = await desk(t, ['bit'], { mode: 'relaxed', alive: false, surfaces: [WINDOWS[1]] }), names = new Set();
  let answer;
  w.runtime.commands.run(bit, async g => { answer = await trips.rescue(g, 'back'); });
  await w.until(() => { const trip = doing(bit)?.trip; if (trip) names.add(trip.name); return answer !== undefined; }, 30000);
  assert.equal(answer, 'there');
  assert.equal(on(bit), 'b');
  assert.deepEqual([...names], ['scatter']);
  assert.ok(bit.alpha === 1 && !bit.rot && !bit.jump);
});

test('a way of its own that turns out not to work there is not replaced by a jetpack that was switched on', async t => {
  const id = 'my-note00000001';      // (only one that somebody made can have both)
  designs[id] = { ...designs['sticky-note'], id };
  t.after(() => { delete designs[id]; });
  const { w, people: [me] } = await desk(t, [id], { mode: 'relaxed', alive: false, surfaces: [{ id: 'icon', ownerId: 'icon', kind: 'edge', x1: 700, x2: 900, y: 400 }] }), names = new Set();
  assert.ok(ownTravel(me.design).includes('stickclimb'));
  w.runtime.setCompanion(id, { does: { foldplane: false, jetpack: true, hook: true } });
  await w.frame(50);
  assert.ok(can(me, 'stickclimb') && can(me, 'jetpack') && can(me, 'hook'));
  let answer;
  w.runtime.commands.run(me, async g => { answer = await trips.rescue(g, 'back'); });
  await w.until(() => { const trip = doing(me)?.trip; if (trip) names.add(trip.name); return answer !== undefined; }, 30000);
  assert.equal(answer, 'there');
  assert.ok(!names.has('jetpack') && !names.has('hook'), [...names].join());
});
