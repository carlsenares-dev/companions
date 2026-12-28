// Whoever leans stands close to the wall, a small one closer than a large one, and finds a place at every wall that shows: at an end of the floor
// and at a window that rises above a lower one. (Whether it would show there was once asked so far to its side that a small one
// looked into the wall: it found no place, or was taken for covered as soon as it stood up.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ids, live } from './lib/live.mjs';
import { findSpots, shuffle, standHere } from '../engine/acts.js';
import { ownIdle } from '../engine/catalog.js';
import { discoverLedges, discoverWalls } from '../engine/world.js';
import { boxOf, wallUp } from '../engine/abilities/climb.js';
import { arrive, travelTo } from '../engine/travel.js';
import { createStill } from '../web/still.js';

const LOW = { id: 'low', kind: 'edge', ownerId: 'low', x1: 200, x2: 900, y: 600 }, HIGH = { id: 'high', l: 900, r: 1300, t: 200, b: 870, z: 2 };
const screen = occluders => ({ surfaces: [LOW], occluders: [{ id: 'low', l: 200, r: 1000, t: 600, b: 870, z: 1 }, ...occluders] });
const groups = [];
for (let i = 0; i < ids.length; i += 12) groups.push(ids.slice(i, i + 12));
// The places to lean that this one finds, by their wall, with nobody else about.
function places(world, some, id) {
  for (const other of some) Object.assign(world.me(other), other === id ? { alpha: 1 } : { alpha: 0, moving: false, dest: null });
  return findSpots(world.me(id), { only: 'lean' }).map(c => c.spot).filter(spot => spot.rest === 'lean');
}

for (const some of groups) test(`a place at every wall: ${some.join(', ')}`, async () => {
  for (const size of [2, 4, 6]) {
    const world = await live(some, { ...screen([HIGH]), size });
    try {
      for (const id of some) assert.deepEqual(places(world, some, id).map(spot => spot.ledge.id).sort(), ['floor:castle', 'floor:edgeL', 'low|high:R'], `${id} at size ${size}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('a window that stops offering its sides loses even an existing wall and climbing hold', async () => {
  const world = await live(['clawd'], screen([HIGH]));
  try {
    const wall = () => discoverWalls().find(w => w.id === 'low|high:R'), held = wall(), top = { ownerId: HIGH.id };
    assert.ok(held.geom() && boxOf(top));
    const me = world.me('clawd');
    arrive(me, places(world, ['clawd'], 'clawd').find(s => s.ledge.id === held.id));
    await world.play(300);
    assert.equal(me.anchor.ledge.id, held.id);
    world.screen.occluders = screen([{ ...HIGH, walkable: false }]).occluders;
    assert.deepEqual([wall()?.id, held.geom(), boxOf(top)], [undefined, null, null]);
    await world.until(() => !me.moving && me.anchor && me.anchor.ledge.id !== held.id);
    assert.deepEqual(world.errors, []);
    world.screen.occluders = screen([HIGH]).occluders;
    assert.ok(wall() && held.geom() && boxOf(top));
  } finally { await world.close(); }
});

test('and stays there, also stood up from it, until a window comes over it', async () => {
  const some = ['clawd', 'ares', 'pegasus'];
  const world = await live(some, screen([HIGH]));
  try {
    for (const id of some) {
      const me = world.me(id), spot = places(world, some, id).find(spot => spot.ledge.id === 'low|high:R');
      me.anchor = spot; me.moving = false;
      await world.play(3000);
      assert.equal(me.anchor, spot, id);
      assert.ok(!me.lost, id);
      // (Stood up from it, as every move of its own begins, it is at the wall still.)
      standHere(me);
      assert.notEqual(me.anchor.rest, 'lean');
      await world.play(3000);
      assert.ok(!me.lost && me.anchor?.ledge === spot.ledge, `${id}, stood up`);
      world.screen.occluders = [...screen([HIGH]).occluders, { id: 'over', l: 700, r: 890, t: 300, b: 870, z: 3 }];
      await world.play(3000);
      assert.ok(me.lost || me.anchor !== spot, `${id} is covered`);
      world.screen.occluders = screen([HIGH]).occluders;
      await world.play(100);
      me.lost = false;
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('on a page that holds everybody still, what one that leans is asked to do is seen from beginning to end', async () => {
  const still = createStill({ on: () => true }), world = await live(['clawd'], { ...screen([HIGH]), options: { place: still.place } });
  still.attach(world.runtime);
  try {
    const me = world.me('clawd'), [spot] = places(world, ['clawd'], 'clawd').filter(spot => spot.ledge.id === 'low|high:R');
    await world.play(500);
    Object.assign(me, { anchor: { ...spot }, moving: false, lost: false, alpha: 1 });
    let done = null, unseen = 0;
    world.runtime.showMe.play('clawd', ownIdle(me.design)[0]).then(is => { done = is; });
    await world.until(() => { still.frame(world.now); if (!me.alpha) unseen++; return done; });
    assert.deepEqual([done.played, unseen], [true, 0]);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('at the end of the floor nobody sits down on it, legs under it, after they leaned there', async () => {
  const some = ['clawd', 'android', 'duke'], world = await live(some, screen([HIGH]));
  try {
    for (const id of some) {
      const me = world.me(id), spot = places(world, some, id).find(spot => spot.ledge.id === 'floor:edgeL');
      const stands = () => { Object.assign(me, { alpha: 1, lost: false }); arrive(me, { ...spot }); standHere(me); };
      stands();
      world.runtime.showMe.run(id, 'nap');
      await world.until(() => me.sleeping);
      assert.equal(me.anchor.rest, 'stand', `${id} asleep`);
      for (let k = 0; k < 12; k++) {
        stands();
        let there = false;
        world.runtime.commands.run(me, async g => { await shuffle(g); there = true; });
        await world.until(() => there);
        assert.equal(me.anchor.rest, 'stand', `${id} after a few steps`);
      }
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('asked to lounge where there is no edge to do that on, one that leans does it a step from there', async () => {
  const some = ['clawd', 'frankenstein', 'dino'];
  for (const [windows, walls] of [[{ surfaces: [], occluders: [] }, ['floor:castle', 'floor:edgeL']], [{ surfaces: [], occluders: [HIGH] }, ['floor:castle']]]) {
    const world = await live(some, windows);
    try {
      for (const id of some) for (const wall of walls) {
        const me = world.me(id), spot = places(world, some, id).find(spot => spot.ledge.id === wall);
        arrive(me, { ...spot });
        await world.play(300);
        const from = me.x;
        let was = me.x, rested = false;
        world.runtime.showMe.run(id, 'lounge');
        for (let k = 0; k < 400; k++) { await world.frame(); assert.ok(Math.abs(me.x - was) < 12, `${id} at ${wall}: from ${was} to ${me.x}`); was = me.x; rested ||= me.anchor?.rest === 'lounge' && !me.moving; }
        assert.ok(rested && Math.abs(me.x - from) < 200, `${id} at ${wall}: ${me.anchor?.rest} at ${me.x}`);
        assert.equal(me.anchor.ledge.id, 'floor');
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('a page told to hold still leaves those who lean where they are, and in sight', async () => {
  let on = false;
  const some = ['clawd', 'ares'], still = createStill({ on: () => on }), world = await live(some, { ...screen([HIGH]), options: { place: still.place } });
  still.attach(world.runtime);
  try {
    for (const [id, wall] of [['clawd', 'low|high:R'], ['ares', 'floor:edgeL']]) {
      const me = world.me(id), spot = places(world, some, id).find(spot => spot.ledge.id === wall);
      on = false;
      Object.assign(me, { alpha: 1, lost: false });
      arrive(me, spot);
      await world.play(500);
      on = true; still.enter();
      for (let k = 0; k < 120; k++) { await world.frame(); still.frame(world.now); assert.deepEqual([me.anchor?.ledge.id, me.alpha], [wall, 1], `${id}, frame ${k}`); }
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

for (const [id, how] of [['snail', 'wallclimb'], ['sticky-note', 'stickclimb']]) test(`${id} loses its grip partway up a switched-off window`, async () => {
  const box = { id: 'high', l: 600, r: 1000, t: 500, b: 880, z: 1 };
  const world = await live([id], { surfaces: [{ id: 'high', kind: 'edge', ownerId: box.id, x1: 600, x2: 1000, y: 500 }], occluders: [box] });
  try {
    const me = world.me(id), top = discoverLedges().find(l => l.id === box.id);
    await world.until(() => me.idle && !me.moving);
    world.place(id, 'floor', 500);
    world.runtime.commands.run(me, g => travelTo({ ledge: top, dx: 120, rest: 'stand' }, g, how));
    await world.until(() => me.moving && me.y < 720 && (me.climbs || me.sticks));
    world.screen.occluders = [{ ...box, walkable: false }];
    world.screen.surfaces = [];
    await world.until(() => me.idle && !me.moving && me.anchor?.ledge.id === 'floor');
    assert.ok(!me.rot && !me.dest && !boxOf(top));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a small one finds the way up the side of a window from the floor, too', async () => {
  const some = ['snail', 'raccoon', 'ratatoskr', 'sticky-note', 'yoyo'];
  const world = await live(some, { surfaces: [{ id: 'high', kind: 'edge', ownerId: 'high', x1: 600, x2: 1000, y: 500 }], occluders: [{ id: 'high', l: 600, r: 1000, t: 500, b: 880, z: 1 }] });
  try {
    const at = id => discoverLedges().find(l => l.id === id);
    for (const id of some) for (const x of [300, 1300]) { world.place(id, 'floor', x); assert.equal(wallUp(world.me(id), at('floor'), at('high'))?.face, x < 600 ? 1 : -1, `${id} from ${x}`); }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
