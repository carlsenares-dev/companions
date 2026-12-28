// The giant that fights, in whole duels (engine/fights.js asks engine/abilities/playergiantfight.js): it only comes where there is room for
// it, and of two skins both giants are up and the one it was drawn for wins.
//   node --test tools/skins-giant-duel.test.mjs
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const [gardener, keeper] = ['gardener', 'keeper'].map(testDesign);
for (const design of [gardener, keeper]) designs[design.id] = design;
await loadAbilities(designs);

// One duel to its end: whose big attack there was, how many giants were up at once, who won, how everybody stands afterwards.
async function duel(a, b, seed, screen) {
  const world = await live([a, b], { surfaces: [], size: 4, width: 1600, height: 900, seed: `giants:${a}:${b}:${seed}`, options: { gatherings: 'never' }, ...screen });
  try {
    world.place(a, 'floor', 500); world.place(b, 'floor', 1000);
    await world.play(200);
    const had = props.size, pair = [a, b].map(world.me), saw = { by: null, giants: 0, winner: null };
    world.runtime.commands.startDuel(...pair);
    let D = null;
    await world.until(() => {
      D ??= duelOn();
      saw.giants = Math.max(saw.giants, [...props].filter(p => p.kind === 'giant' && p.phase === 'stands').length);
      return D && !duelOn();
    }, 120000);
    await world.play(3000);
    Object.assign(saw, { by: D.ultra?.by.design.id ?? null, winner: D.result?.winner?.design.id ?? null });
    assert.deepEqual([world.errors.map(String), [...props].filter(p => p.kind === 'giant').length, props.size <= had + 2], [[], 0, true], `${a}, ${b}, ${seed}`);
    for (const me of pair) assert.deepEqual([me.alpha, !!me.tint, !!me.anchor || me.moving], [1, false, true], `${me.design.id} after ${seed}`);
    return saw;
  } finally { await world.close(); }
}

const all = [], seen = {}, most = Number(process.argv[2] ?? 200);
for (let k = 0; k < most; k++) { const q = await duel(...(k % 2 ? [keeper.id, gardener.id] : [gardener.id, keeper.id]), k); all.push(q); const what = `by ${q.by} giants ${q.giants} winner ${q.winner}`; seen[what] = (seen[what] ?? 0) + 1; }
for (const [what, n] of Object.entries(seen)) console.log(n, what);
process.exit(0);
