// Whoever an attack has got hold of in a duel (abilities/caught.js: in a mouth, a basket, an envelope) is seen all the while and
// stands where it stood again afterwards, as big as it was, also when the attack is cut short at any moment.
// Run: node --test tools/fights-seen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { live, designs, ids } from './lib/live.mjs';

const { attackOnce, rangeOf } = await import('../engine/fights.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { attackStyle } = await import('../engine/catalog.js');
const { spanOf } = await import('../engine/companion.js');
const { props } = await import('../engine/stage.js');
const { baseOf } = await import('../engine/travel.js');
await loadAbilities(designs);

// Every attack that is made with it: [who, its move, or null, and of one that goes in several ways which of them].
const uses = name => { const file = new URL(`../engine/abilities/${name}.js`, import.meta.url); return existsSync(file) && /from '\.\/caught\.js'/.test(readFileSync(file, 'utf8')); };
const HELD = ids.flatMap(id => (ability(attackStyle(designs[id]))?.moves?.map(m => m.id) ?? [null]).filter(move => uses(move ?? attackStyle(designs[id]))).map(move => [id, move]));
// (Moves that share a file with others, and whom Hades calls.)
HELD.push(['cursor', 'bin'], ['qubit', 'superpose'], ['hades', 'underworld', 'shades'], ['hades', 'underworld', 'charon']);

// That attack once, on one that stands beside it (or where one shoots from): each(world, A, B, S, ms) in every frame, until it's over.
async function once([id, move, way], foe, each) {
  const world = await live([id, foe], { surfaces: [{ id: 'w', kind: 'edge', x1: 100, x2: 1820, y: 700 }], width: 1920, height: 1080, size: 6, seed: `seen:${id}:${move}:${foe}`, options: { gatherings: 'never' } });
  try {
    world.place(id, 'w', 800); await world.play(100);
    const [A, B] = [id, foe].map(world.me), wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
    world.place(foe, 'w', 800 + wide(A) + wide(B) + (rangeOf(A) === 'far' ? 38 : 3) * 6);
    await world.play(100);
    const size = B.s, before = new Set(props);
    let S = null, over = false;
    const act = way && ability(attackStyle(designs[id])).moves.find(m => m.id === move).move, whole = act?.attack;
    if (way) act.attack = (g, mite) => whole.call(act, g, mite, way);
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, began: q => { S = q.S; } }); } finally { over = true; if (way) act.attack = whole; } });
    for (const from = world.now; !over; ) { await world.frame(); each(world, A, B, S, world.now - from); assert.ok(world.now - from < 9000, `${id}: over at last`); }
    await world.play(1500);
    const left = [...props].filter(p => !before.has(p) && /^(caught|peeking)$/.test(p.kind));
    assert.deepEqual([B.alpha, B.s, B.rot, left.length, world.errors.length], [1, size, 0, 0, 0], `${id} and ${foe}: seen, as big as it was, upright, nothing left on stage, no errors${world.errors.length ? `: ${world.errors[0].stack}` : ''}`);
    assert.equal(B.anchor && baseOf(B.anchor).id, 'w', `${id}: ${foe} stands on the window again, not on the floor under it`);
  } finally { await world.close(); }
}

test('whoever an attack has hold of is seen all the while: small and flat, wide, or tall', async () => {
  assert.ok(HELD.length > 10, `only ${HELD.length}`);
  for (const one of HELD) for (const foe of ['clawd', 'ferris', 'pinocchio']) {
    let held = 0, gone = 0;
    await once(one, foe, (world, A, B, S) => {
      if (S?.mode !== 'held' || S.done) return;
      held++;
      if (B.alpha < 0.5 && ![...props].some(p => p.kind === 'caught')) gone++;
    });
    assert.ok(held > 20, `${one.join(' ')} gets hold of ${foe}: ${held} frames`);
    assert.ok(gone <= 2, `${one.join(' ')}: ${foe} is out of sight for ${gone} frames`);
  }
});

test('cut short at any moment it lets go, and nobody stays small, tilted or out of sight', async () => {
  for (const one of HELD) for (const [k, late] of [100, 350, 600, 850].entries()) {      // (not all of them hold it for that long)
    let since = null, cut = false;
    await once(one, k % 2 ? 'pinocchio' : 'clawd', (world, A, B, S, ms) => {
      if (cut || S?.mode !== 'held') return;
      since ??= ms;
      if (ms - since < late) return;
      cut = true;
      world.runtime.commands.run(k < 2 ? A : B, async () => {});
    });
    assert.ok(cut || late > 700, `${one.join(' ')} was cut short after ${late} ms`);
  }
});
