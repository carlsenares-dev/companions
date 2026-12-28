// Two player skins with their beds (engine/abilities/playerbedfight.js) who hit each other in the same frame, with real blows of the duel
// (standIn in engine/fights.js), whichever of the two lands first.
//   node --test tools/skins-bedfight-exchange.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load(url, context, next) {
  const built = next(url, context);
  return url.endsWith('/engine/fights.js') ? { ...built, source: `${built.source}\nexport { standIn };\n` } : built;
} });
const { live, designs } = await import('./lib/live.mjs'), { testDesign } = await import('./skin/test-design.mjs');
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js'), { RULES } = await import('../engine/abilities/playerbedfight.js'), { standIn } = await import('../engine/fights.js');
const [gardener, keeper] = ['gardener', 'keeper'].map(testDesign);
for (const design of [gardener, keeper]) designs[design.id] = design;
await loadAbilities(designs);
Object.assign(DRAWN, { beds: true });
Object.assign(RULES, { raids: [60000, 60000, 0], hurry: 60000, coup: 0 });
const ours = () => [...props].filter(p => ['playerbed', 'playerwall', 'bedfight', 'wreck', 'weapon', 'seat'].includes(p.kind)).map(p => p.kind);

// One blow, for all the other one has left. grips: it takes hold of it as well.
function hits(D, by, o, grips) {
  const S = standIn(D, by.me, o.me);
  S.power = 1;
  if (grips) S.x = S.x;
  S.hit = 1;
  S.done = true;
  assert.ok(S.connected, 'it lands');
}

test('both beaten in one exchange: with two beds both come back, with one its owner comes out of it and has won, with none nobody has', async () => {
  for (const beds of [2, 1, 0]) for (const first of [0, 1]) for (const grips of [false, true]) {
    const where = `${beds} beds, ${first}, ${grips}`, world = await live([gardener.id, keeper.id], { surfaces: [], seed: `exchange ${where}`, options: { gatherings: 'never' } });
    try {
      world.place(gardener.id, 'floor', 550); world.place(keeper.id, 'floor', 1050);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
      let D = null;
      await world.until(() => (D ??= duelOn())?.beds?.sides && D.endAt < Infinity, 16000);
      const { sides } = D.beds, [left, right] = sides, count = what => D.beds.told.filter(q => q.what === what).length, middle = (left.bed.at().x + right.bed.at().x) / 2;
      await world.until(() => sides.every(q => q.me.anchor && !q.f.heldBy && !q.f.attack), 9000);
      sides.forEach((q, i) => world.place(q.me.design.id, 'floor', middle + (i ? 27 : -27)));
      if (beds < 2) left.bed.breaks();
      if (!beds) right.bed.breaks();
      for (const q of sides) q.f.hp = 0.75;
      const order = first ? [[left, right], [right, left]] : [[right, left], [left, right]];
      for (const [by, o] of order) hits(D, by, o, grips && o === right);
      assert.deepEqual([count('out'), count('beaten')], [beds, 2 - beds], where);
      if (beds === 2) {
        await world.until(() => count('back') === 2, 9000);
        assert.ok(!D.result && sides.every(q => q.state === 'up' && q.f.hp > 0 && q.f.hp <= 1), where);
        D.endAt = world.now;
      }
      await world.until(() => D.result, 15000);
      if (beds === 1) {
        assert.equal(D.result.winner, right.me, where);
        let gone = 0, inBed = 0;
        await world.until(() => { gone += right.me.alpha < 0.5; inBed += right.bed.under.length > 0; return sides.every(q => q.me.idle); }, 30000);
        assert.ok(gone > 20 && inBed > 40, `${where}: ${gone}, ${inBed}`);
        assert.equal(count('back'), 1, where);
      }
      if (!beds) assert.ok(D.result.draw, where);
      await world.until(() => !duelOn(), 60000);
      await world.until(() => sides.every(q => q.me.idle), 20000);
      await world.play(1500);
      assert.deepEqual([ours(), ...sides.flatMap(({ me }) => [me.alpha, Math.abs(me.rot), !!me.anchor])], [[], 1, 0, true, 1, 0, true], where);
      assert.deepEqual(world.errors.map(String), [], where);
    } finally { await world.close(); }
  }
});
