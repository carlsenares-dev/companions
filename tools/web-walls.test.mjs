// Walls that can be chosen now, and what becomes of a wall someone is still leaning on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { env } from '../engine/core.js';
import { discoverWalls, initWorld, refreshWorld } from '../engine/world.js';
import { createStill } from '../web/still.js';

// Edge and floor walls by the full search, in the order offered to a companion.
function plain({ surfaces, occluders, floor }) {
  let comparisons = 0;
  const find = id => occluders.find(w => { comparisons++; return w.id === id; });
  const walls = [];
  for (const edge of [...surfaces, { ...floor, id: 'floor' }]) {
    const z = edge.id === 'floor' ? -Infinity : find(edge.ownerId)?.z ?? -Infinity;
    const { x1, x2, y } = edge, room = 12 * env.S;
    for (const w of occluders) {
      if (w.z <= z) continue;
      for (const side of ['R', 'L']) {
        const b = find(w.id);
        if (!(b.t < y - 9 * env.S && b.b > y)) continue;
        const right = side === 'R', wallX = right ? b.l : b.r;
        if (right ? b.l > x1 + room && b.l <= x2 : b.r < x2 - room && b.r >= x1)
          walls.push([edge.id + '|' + w.id + ':' + side, { x1: right ? x1 : wallX, x2: right ? wallX : x2, y, wallX }]);
      }
    }
  }
  return { walls, comparisons };
}

test('the same wall choices on 400 screens as with every window looked up on both sides', () => {
  let seed = 43;
  const pick = n => (seed = seed * 48271 % 2147483647) % n;
  for (let i = 0; i < 400; i++) {
    const occluders = Array.from({ length: pick(30) }, (_, j) => {
      const l = pick(900), t = pick(800);
      return { id: String(j), z: pick(20), l, t, r: l + pick(400), b: t + pick(500) };
    });
    const surfaces = occluders.map(w => ({ id: 'edge' + w.id, kind: 'edge', ownerId: w.id, x1: w.l, x2: w.r, y: w.t }));
    const page = { surfaces, occluders, floor: { x1: 20, x2: 1000, y: 800 } };
    initWorld({ snapshot: () => page });
    try {
      assert.deepEqual(discoverWalls().slice(2).map(w => [w.id, w.geom()]), plain(page).walls, 'screen ' + i);
    } finally { initWorld(null); }
  }
});

test('a wall follows both windows, including which is in front', () => {
  const base = { id: 'a', z: 1, l: 0, r: 800, t: 400, b: 600 }, other = { id: 'b', z: 2, l: 200, r: 400, t: 100, b: 500 };
  const page = { surfaces: [{ id: 'edge', ownerId: 'a', kind: 'edge', x1: 0, x2: 800, y: 400 }], occluders: [base, other] };
  initWorld({ snapshot: () => page });
  try {
    const held = discoverWalls().find(w => w.id === 'edge|b:R');
    assert.equal(held.geom().wallX, 200);
    page.occluders = [base, { ...other, l: 300 }];
    refreshWorld();
    assert.equal(held.geom().wallX, 300);
    page.occluders = [{ ...base, z: 3 }, other];
    refreshWorld();
    assert.equal(held.geom(), null);
    assert.ok(!discoverWalls().some(w => w.id === held.id));
  } finally { initWorld(null); }
});

test('each snapshot indexes its windows once, including for all the walls kept from it', () => {
  for (const n of [20, 40, 100]) {
    let reads = 0;
    const occluders = Array.from({ length: n }, (_, i) => ({ get id() { reads++; return String(i); }, z: i, l: 200, r: 400, t: 100, b: 500 }));
    const surfaces = occluders.map((_, i) => ({ id: 'edge' + i, ownerId: String(i), kind: 'edge', x1: 0, x2: 800, y: 400 }));
    initWorld({ snapshot: () => ({ surfaces, occluders, floor: { y: 600 } }) });
    try {
      const walls = discoverWalls();
      assert.equal(walls.length, 2 + n * (n - 1));
      for (const w of walls) assert.ok(w.geom());
      assert.ok(reads <= n * n + 2 * n, `${reads} id reads for ${n} windows`);
    } finally { initWorld(null); }
  }
});

test('small pictures cost no wall search for opening placement, one floor pass for new walls', async () => {
  for (const [n, before] of [[100, 10100], [500, 250500], [1000, 1001000]]) for (const still of [false, true]) {
    let ids = 0, heights = 0;
    const occluders = Array.from({ length: n }, (_, i) => {
      const l = i % 25 * 50, top = 100 + Math.floor(i / 25) * 25;
      return { get id() { ids++; return String(i); }, z: i, l, r: l + 48, get t() { heights++; return top; }, b: top + 24 };
    });
    const floor = { x1: 0, x2: 1250, y: 1180, rest: [] };
    assert.equal(plain({ surfaces: [], occluders, floor }).comparisons, before);
    heights = ids = 0;
    const world = await live(['clawd'], { surfaces: [], occluders, width: 1250, height: 1200, floor,
      options: { startOn: 'surfaces', ...(still && { place: createStill({ on: () => true }).place }) } });
    try {
      assert.deepEqual([heights, ids], [0, 0], still ? 'Still' : 'Moving');
      assert.equal(discoverWalls().length, 2);
      assert.deepEqual([heights, ids], [n, 0], 'only heights, no id searches');
    } finally { await world.close(); }
  }
});
