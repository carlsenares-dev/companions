// A surface can end where the screen does (the floor, a window as wide as the screen): whoever goes there stays on the
// screen with all of its body, however wide it is (Byte once stood there with a third of it gone). Where there is no
// room for that, it still has the places it had (a phone's page).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ids, live } from './lib/live.mjs';
import { findSpots, shuffle } from '../engine/acts.js';
import { makeCompanion, reachOf, spotPoint } from '../engine/companion.js';
import { spotBeside } from '../engine/pointer-moves.js';
import { spotUnder } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';

const WIDTH = 1200, MARGIN = 9;                              // (what everybody keeps from any end, in its pixels)
const FULL = { id: 'full', kind: 'edge', x1: 0, x2: WIDTH, y: 500 };
const drawing = (s, width = 28) => makeCompanion({ id: 'my-wide00000000', name: 'Wide', group: 'Yours', moves: {},
  body: { kind: 'art', art: Array(10).fill('a'.repeat(width)), palette: { a: '#5080C0' }, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 } } }, s);
const groups = [];
for (let i = 0; i < ids.length; i += 12) groups.push(ids.slice(i, i + 12));
// Everybody who is wider than that margin, on a screen like this.
async function wide(some, options, play) {
  const world = await live(some, options);
  try {
    for (const id of some) if (reachOf(world.me(id)) > MARGIN) await play(id, world.me(id), world);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
}
const ledge = id => discoverLedges().find(l => l.id === id);
// Nobody in its way: the others are out of sight and not on their way either (next to another there may be no room).
function alone(id, some, world) {
  for (const other of some) Object.assign(world.me(other), other === id ? { alpha: 1 } : { alpha: 0, moving: false, dest: null });
}

for (const some of groups) test(`at both ends of a surface: ${some.join(', ')}`, () => wide(some, { width: WIDTH, surfaces: [FULL] }, async (id, me, world) => {
  const whole = (x, how) => {
    const half = reachOf(me) * me.s;
    assert.ok(x - half >= 0 && x + half <= WIDTH, `${id}, ${how}: its middle at ${x}, ${half} to either side`);
  };
  for (const surface of ['floor', 'full']) for (const x of [0, WIDTH]) {
    const at = ledge(surface);
    me.x = x;
    whole(spotUnder(me, { ledge: at, g: at.geom() }).dx, `falling onto ${surface}`);
    alone(id, some, world);
    const near = findSpots(me, { filter: l => l.id === surface, near: { x, y: at.geom().y } }).filter(c => c.spot.rest !== 'lean');
    assert.equal(near.length, 1, `${id} finds a place at ${x} on ${surface}`);
    whole(near[0].x, `going to ${x} on ${surface}`);
    // Short walks from the very end.
    for (let k = 0; k < 4; k++) {
      world.place(id, surface, x);
      let there = false;
      world.runtime.commands.run(me, async g => { alone(id, some, world); await shuffle(g); there = true; });
      await world.until(() => there);
      whole(me.x, `a short walk at ${x} on ${surface}`);
    }
  }
}));

test('a wide drawing stays on screen even when it has to stand close to another companion', async () => {
  // With Byte in the middle the roomy places are all partly off screen. At 20 squares from Byte both fit on screen.
  for (const size of [2, 3, 6]) {
    const width = 68 * size, world = await live(['byte'], { width, size, surfaces: [{ ...FULL, x2: width }] });
    try {
      const me = drawing(size);
      assert.equal(reachOf(me), 14);
      world.place('byte', 'full', width / 2);
      for (const x of [0, width]) {
        const [at] = findSpots(me, { only: 'edge', near: { x, y: FULL.y } });
        assert.equal(spotPoint(me, at.spot).x, x ? width - 14 * size : 14 * size);
      }
    } finally { await world.close(); }
  }
});

test('a seat at either screen edge leaves room for the standing drawing', async () => {
  const world = await live(['byte'], { width: WIDTH, size: 3, surfaces: [FULL] });
  try {
    const me = drawing(3);
    world.place('byte', 'floor', WIDTH / 2);
    for (const end of ['x1', 'x2']) {
      world.screen.surfaces[0].at = end;
      const [at] = findSpots(me, { only: 'edge' });
      assert.equal(spotPoint(me, at.spot).x, end === 'x1' ? 42 : WIDTH - 42);
    }
    world.screen.surfaces[0].x1 = WIDTH - 60;
    const [narrow] = findSpots(me, { only: 'edge' });
    assert.equal(narrow.x, WIDTH - 27, 'the seat stays where it was on a surface too narrow for the drawing');
  } finally { await world.close(); }
});

test('a drawing standing under the pointer fits at both sides at its destination size', async () => {
  const world = await live(['bit'], { width: WIDTH, size: 3, surfaces: [] });
  try {
    world.place('bit', 'floor', WIDTH / 2);
    for (const size of [3, 2]) {
      const me = drawing(size, 22);  // on the floor its squares are 3 even when it comes from a smaller place
      for (const x of [0, WIDTH]) {
        const spot = spotBeside(me, { x, y: 200 });
        assert.equal(spotPoint(me, spot).x, x ? WIDTH - 33 : 33);
      }
    }
  } finally { await world.close(); }
});

// (Whoever stood a few points before an end walked those few points, or none, every other time.)
test('a short walk that starts close to an end goes the other way, and never only a few steps', async () => {
  const world = await live(['bit'], { width: WIDTH, surfaces: [FULL] });
  try {
    const me = world.me('bit');
    for (const surface of ['floor', 'full']) for (const from of [0, WIDTH]) for (const off of [0, 30, 36, 48]) for (let k = 0; k < 6; k++) {
      world.place('bit', surface, Math.abs(from - off));
      const start = me.x;
      let there = false;
      world.runtime.commands.run(me, async g => { await shuffle(g); there = true; });
      await world.until(() => there);
      assert.ok(Math.abs(me.x - start) >= 8 * me.s - 1, `${surface}, from ${start} to ${me.x}`);
    }
  } finally { await world.close(); }
});

// Floors with room for the margins and little more: the companions' own pixels are 3 here, so 54 for both margins.
const PHONE = { width: 320, height: 640, size: 3, surfaces: [] };
for (const [name, options] of Object.entries({
  'a short stretch in the middle of a page': { ...PHONE, floor: { rest: [[144, 230]] } },
  'a short stretch at its left end': { ...PHONE, floor: { rest: [[0, 60]] } },
  'a short stretch at its right end': { ...PHONE, floor: { rest: [[250, 320]] } },
  'a home that leaves little of the floor': { ...PHONE, home: { x: 70, doorX: 100, scale: 3 } },
})) for (const some of groups) test(`${name} is still a place for ${some.join(', ')}`, () => wide(some, options, async (id, me, world) => {
  alone(id, some, world);
  const at = findSpots(me, { only: 'floor' });
  assert.equal(at.length, 1, id);
  const half = reachOf(me) * me.s, { rest } = options.floor ?? {}, [lo, hi] = rest?.[0] ?? [0, options.home.x];
  assert.ok(at[0].x >= lo + MARGIN * me.s && at[0].x <= hi - MARGIN * me.s, `${id} keeps its margin: ${at[0].x} in ${lo} to ${hi}`);
  // As far on the screen as this stretch allows (it stays 8 px further from the floor's right end, and from a home).
  const off = Math.max(0, half - at[0].x, at[0].x + half - options.width);
  const least = Math.max(0, half - (hi - MARGIN * me.s), lo + MARGIN * me.s + half - options.width);
  assert.ok(off <= least + 8 + 0.01, `${id}: ${off} px off the screen, ${least} would do`);
}));

test('beside somebody else a wide one takes what is left, also when a part of it is off the screen', async () => {
  const world = await live(['byte', 'bit'], { ...PHONE, floor: { rest: [[3, 63]] } });
  try {
    const me = world.me('byte');
    world.place('bit', 'floor', 93);                         // too close to the only place where all of Byte shows (36)
    for (const near of [null, { x: 0, y: 620 }]) {
      const at = Array.from({ length: 20 }, () => findSpots(me, { only: 'floor', near })).flat();
      assert.ok(at.length > 0, 'it has a place');
      for (const { x } of at) assert.ok(x >= 30 - 0.01 && x <= 33, `at ${x}`);
    }
  } finally { await world.close(); }
});
