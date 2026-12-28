// The giant that fights, in whole duels (engine/fights.js asks engine/abilities/playergiantfight.js): it only comes where there is room for
// it, and of two skins both giants are up and the one it was drawn for wins.
//   node --test tools/skins-giant-duel.test.mjs
import test from 'node:test';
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
const some = async (a, b, n, screen) => { const all = []; for (let k = 0; k < n; k++) all.push(await duel(...(k % 2 ? [b, a] : [a, b]), k, screen)); return all; };

test('a skin has its giant in a duel where there is room for one, and none where there is not', async () => {
  const roomy = await some(gardener.id, 'bit', 24), low = await some(gardener.id, 'bit', 24, { height: 270 });
  assert.ok(roomy.some(d => d.by), `${roomy.filter(d => d.by).length} of ${roomy.length}`);
  assert.ok(roomy.every(d => !d.by || (d.giants === 1 && d.winner === d.by)));
  assert.deepEqual(low.filter(d => d.by || d.giants), []);
});

test('two skins: both giants are up, and the one it was drawn for wins', async () => {
  // (Until each of them has had it once.)
  const won = new Set();
  for (let k = 0; k < 90 && won.size < 2; k++) {
    const { by, giants, winner } = await duel(...(k % 2 ? [keeper.id, gardener.id] : [gardener.id, keeper.id]), k);
    if (!by) continue;
    assert.deepEqual([giants, winner], [2, by], `${k}`);
    won.add(by);
  }
  assert.deepEqual([...won].sort(), [gardener.id, keeper.id].sort());
});

// The one number drawn for it as the duel begins, between their chances and below both.
test('a skin gets a last stand less often than the others', async () => {
  for (const [roll, stands] of [[0.2, [false, true]], [0.01, [true, true]], [0.5, [false, false]]]) {
    const world = await live([gardener.id, 'bit'], { surfaces: [], size: 4, width: 1600, height: 900, options: { gatherings: 'never' } }), { random } = Math;
    try {
      world.place(gardener.id, 'floor', 500); world.place('bit', 'floor', 1000);
      await world.play(200);
      const pair = [gardener.id, 'bit'].map(world.me);
      Math.random = () => roll;
      world.runtime.commands.startDuel(...pair);
      let D = null;
      await world.until(() => (D ??= duelOn()), 5000);
      assert.deepEqual(pair.map(me => D.f.get(me).stands), stands, `${roll}`);
    } finally { Math.random = random; await world.close(); }
  }
});
