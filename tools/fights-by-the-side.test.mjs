// In a duel by the side of the screen nobody is pushed out over it: what counts is all that is drawn of somebody just then, side-on, leaning back,
// with its arms up and its tail out, not how wide it is standing there at rest.
//   node --test tools/fights-by-the-side.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { outline } from '../engine/bodies.js';
import { spanOf } from '../engine/companion.js';
import { loadAbilities } from '../engine/abilities.js';
import { attackOnce } from '../engine/fights.js';

await loadAbilities(designs);
const W = 760, SIZE = 5;
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;

// How far out over the side of the screen this one is as it is drawn now.
function out(me, now) {
  let far = 0;
  const upTo = (l, r) => { far = Math.max(far, -l, r - W); };
  for (const [l, r] of outline(me, now).rows.values()) upTo(l, r);
  if (me.bbox && Math.abs(me.rot) < 0.5) upTo(me.bbox.l, me.bbox.r);      // (arms and tail)
  return Math.round(far);
}

// `b`, as close to that side as it stands by itself, is struck by `a`: how far out over it that is, at most, longer than a moment.
async function struck(a, b, move, right) {
  const world = await live([a, b], { width: W, height: 480, size: SIZE, surfaces: [{ id: 'w', kind: 'edge', x1: 0, x2: W, y: 280 }], seed: `by the side:${a}:${b}:${right}` });
  try {
    const A = world.me(a), B = world.me(b), way = right ? 1 : -1, x = right ? W - wide(B) : wide(B);
    world.place(b, 'w', x); world.place(a, 'w', x - way * (wide(A) + wide(B) + 18 * SIZE));
    await world.play(100);
    let over = false, blow = null;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate: 'hit', began: q => { blow ??= q; } }); } finally { over = true; } });
    const seen = [];
    while (!over) { await world.frame(); seen.push(out(B, world.now)); }
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(blow.S.connected, `${a} hits ${b}`);
    // (It comes in a bit at a time: what stays out for an eighth of a second counts.)
    return Math.max(...seen.slice(0, -7).map((_, i) => Math.min(...seen.slice(i, i + 8))));
  } finally { await world.close(); }
}

test('whoever is struck by the side of the screen stays on it, arms, tail and all', async () => {
  const wrong = [];
  for (const [a, b, move] of [['bit', 'cerberus', 'flick'], ['snowman', 'cerberus', 'throw'], ['rgb', 'cerberus', 'flash'], ['bit', 'otter', 'flick'], ['snowman', 'otter', 'throw'], ['rgb', 'otter', 'flash']]) {
    for (const right of [true, false]) {
      const far = await struck(a, b, move, right);
      if (far > SIZE) wrong.push(`${b}, struck by ${a}: ${far} px out over the ${right ? 'right' : 'left'} side`);
    }
  }
  assert.deepEqual(wrong, []);
});
