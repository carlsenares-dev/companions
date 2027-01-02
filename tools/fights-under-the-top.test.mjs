// A duel high up, with little room under the top of the screen: whoever is thrown, or winds up for a drop, goes only as high as all of it still shows.
//   node --test tools/fights-under-the-top.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { outline } from '../engine/bodies.js';
import { spanOf } from '../engine/companion.js';
import { loadAbilities } from '../engine/abilities.js';
import { attackOnce } from '../engine/fights.js';

await loadAbilities(designs);
const SIZE = 5, wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;

// How far over the top of the screen each of the two gets while `a` does this to `b`, standing `y` under it.
async function over(a, b, move, y) {
  const world = await live([a, b], { width: 760, height: 480, size: SIZE, surfaces: [{ id: 'w', kind: 'edge', x1: 40, x2: 720, y }], seed: `under the top:${a}:${move}:${y}` });
  try {
    const A = world.me(a), B = world.me(b);
    world.place(a, 'w', 300); world.place(b, 'w', 300 + wide(A) + wide(B) + 3 * SIZE);
    await world.play(100);
    let done = false, blow = null, far = 0;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate: 'hit', began: q => { blow ??= q; } }); } finally { done = true; } });
    while (!done) {
      await world.frame();
      for (const me of [A, B]) if (me.alpha > 0.1) for (const t of outline(me, world.now).cols.values()) far = Math.max(far, -t[0]);
    }
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(blow.S.connected, `${a} hits ${b}`);
    return Math.round(far);
  } finally { await world.close(); }
}

test('nobody is thrown, or goes up for a drop, over the top of the screen', async () => {
  const wrong = [];
    // (The fox stands on its nose in the air, so it needs more; the last two come down on the other's head: room for both of them one on top of the other there has to be.)
  for (const [a, move, y] of [['gopher', null, 96], ['unicorn', 'horncharge', 96], ['wolpertinger', 'horncharge', 96], ['fox', null, 130], ['byte', 'drop', 140], ['voxel', 'drop', 140]]) {
    const far = await over(a, 'bit', move, y);
    if (far > 3 * SIZE) wrong.push(`${a}: ${far} px over the top`);
  }
  assert.deepEqual(wrong, []);
});
