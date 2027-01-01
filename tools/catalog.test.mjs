import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { live, designs, WINDOW } from './lib/live.mjs';
import { plain } from './lib/hostile-designs.mjs';
import { ACTIONS, ALWAYS, actionsFor, can, canByDefault, ownTravel, ownIdle, possible } from '../engine/catalog.js';

const { travelTo } = await import('../engine/travel.js');
const { discoverLedges } = await import('../engine/world.js');

// One without any way of its own, whoever else has one.
const robin = { ...plain(), id: 'my-robin0000001', moves: {} };

const own = new Set(Object.values(designs).flatMap(d => [...ownTravel(d), ...ownIdle(d)]));

test('whether a companion does something can be asked of any of them', () => {
  for (const design of Object.values(designs)) for (const id of own) {
    if (ownTravel(design).includes(id) || ownIdle(design).includes(id)) continue;
    assert.equal(can({ design, does: {} }, id), false, `${design.id}: ${id}`);
  }
});

// The jetpack and the others like it. A companion that has a way of its own never takes one, nor offers it; one that somebody
// made can have both, and then has to have them switched on.
test('a general way to travel is for whoever has none of its own, and for what people made', () => {
  const general = ACTIONS.filter(a => a.general).map(a => a.id), offered = design => actionsFor(design).map(a => a.id).filter(id => general.includes(id));
  assert.equal(general.length, 5);
  for (const design of Object.values(designs)) {
    const its = ownTravel(design).length ? [] : general.filter(id => !design.moves?.no?.includes(id));
    assert.deepEqual(offered(design), its, design.id);
    for (const id of general) assert.equal(can({ design, does: { [id]: true } }, id), its.includes(id), `${design.id}, switched on by hand before: ${id}`);
  }
  const own = { ...robin, moves: { travel: ['burrow'] } }, ours = { ...robin, id: 'robin' };
  assert.deepEqual([offered(ours), offered({ ...ours, moves: { no: ['hook'] } }), offered({ ...own, id: 'robin' })], [general, general.filter(id => id !== 'hook'), []]);
  for (const id of general) {
    assert.deepEqual([possible(robin, id), canByDefault(robin, id)], [true, true], id);
    assert.deepEqual([possible(own, id), canByDefault(own, id), can({ design: own, does: { [id]: true } }, id)], [true, false, true], id);
  }
});

// With no way of its own that goes there, and no general one, it still gets there.
test('whoever has only a way down of its own hops up', async () => {
  designs[robin.id] = robin;                                   // (live() takes them from there)
  for (const id of ['clawd', 'tux', robin.id]) {
    const world = await live([id], { surfaces: [WINDOW, { id: 'high', kind: 'edge', x1: 900, x2: 1400, y: 200 }], seed: `up ${id}` });
    try {
      const me = world.me(id), its = me.design.moves;
      await world.play(500);
      me.design = { ...me.design, moves: { ...its, travel: ['slide'] } };
      world.place(id, 'floor', 300);
      world.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high'), dx: 250, rest: 'stand' }, g));
      await world.play(100);
      await world.until(() => me.idle, 20000);
      assert.equal(me.anchor.ledge.id, 'high', id);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
  delete designs[robin.id];
});

test('the code only asks about actions there are', () => {
  const known = new Set([...[...ACTIONS, ...ALWAYS].map(a => a.id), ...own]), unknown = [];
  let asked = 0;
  for (const folder of ['engine', 'engine/abilities', 'runtime']) {
    for (const file of readdirSync(new URL(`../${folder}/`, import.meta.url)).filter(name => name.endsWith('.js'))) {
      const code = readFileSync(new URL(`../${folder}/${file}`, import.meta.url), 'utf8');
      for (const [, id] of code.matchAll(/\b(?:can|possible)\([\w.]+, '([\w.]+)'\)/g)) { asked++; if (!known.has(id)) unknown.push(`${folder}/${file}: ${id}`); }
    }
  }
  assert.ok(asked > 30, `only ${asked} found`);
  assert.deepEqual(unknown, []);
});

test('with no wall to climb and no trash can of its own, a scrambler hops up', async () => {
  // A surface of something that is no window: it has no sides to climb.
  const world = await live(['ziggy'], { surfaces: [{ ...WINDOW, ownerId: 'icon' }] }), ziggy = world.me('ziggy');
  try {
    await world.play(1500);
    world.place('ziggy', 'floor', 800);
    world.runtime.commands.run(ziggy, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'window'), dx: 700, rest: 'stand' }, g, 'scramble'));
    await world.play(15000);
    assert.deepEqual(world.errors.map(String), []);
    assert.deepEqual([ziggy.moving, ziggy.idle, ziggy.anchor?.ledge.id], [false, true, 'window']);
  } finally { await world.close(); }
});

// One id is one switch and one Show me. A way of getting about that's also played for fun needs two.
test('no companion has one id for a way to travel and an own thing', () => {
  for (const design of Object.values(designs)) {
    const both = ownTravel(design).filter(id => ownIdle(design).includes(id));
    assert.deepEqual(both, [], design.id);
  }
});

test('Show me plays Corner\'s drifting and Anansi\'s swinging for fun, not a trip', async () => {
  for (const [id, key] of [['corner', 'cornerdrift'], ['anansi', 'threadswing']]) {
    const world = await live([id], { seed: `show ${id}` }), me = world.me(id);
    try {
      await world.play(1500);
      world.place(id, 'window', 800);
      assert.ok(world.runtime.showMe.list(id).some(e => e.key === key), `${id} has no ${key} to show`);
      let highest = me.y, played = null;
      world.runtime.showMe.run(id, key).then(done => { played = done; });
      const long = await world.until(() => { highest = Math.min(highest, me.y); return played !== null; }, 60000);
      assert.equal(played, true);
      assert.ok(long > 5000 && highest < 500 - 8 * me.s, `${id}: over after ${long} ms, ${500 - highest} px up`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('a Show me says of a way to travel whether it only goes down', async () => {
  const world = await live(['frog', 'duck']);
  try {
    const waysOf = id => Object.fromEntries(world.runtime.showMe.list(id).filter(one => one.way).map(({ key, way }) => [key, way]));
    assert.deepEqual(waysOf('frog'), { lilypads: true, croakfloat: 'down' });
    assert.deepEqual(waysOf('duck'), { bubble: true, soapdrop: 'down' });
  } finally { await world.close(); }
});
