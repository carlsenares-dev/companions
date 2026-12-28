// The flower in a real fight, including the handoff to the duel at the landing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/ultra-bystanders.mjs';
import { props } from '../engine/stage.js';

const flower = () => [...props].find(p => p.kind === 'queenbloom');
const at = (world, ms) => world.until(() => flower()?.t >= ms, 12000);

test('the root stays where it grew while the head chews and leans', async () => {
  await scene('persephone', async ({ world }) => {
    await at(world, 6100);
    const main = flower().list[0], root = main.bloom.root.x;
    while (flower().t < 7400) {
      await world.frame();
      assert.equal(main.bloom.root.x, root);
    }
  });
});

for (const evil of [false, true]) test(`only after the spit does the ${evil ? 'evil' : 'friendly'} opponent go down`, async () => {
  await scene('persephone', async ({ world, D, B, C, E }) => {
    await at(world, 6200);
    assert.equal(D.friendly, !evil);
    assert.equal(D.ultra.struck.size, 3);
    while (flower().t < 8360) {
      assert.equal(D.f.get(B).down, false);
      for (const o of [B, C, E]) {
        assert.equal(o.alpha, 1, o.design.id);
        assert.equal(o.sink > 0, flower().t < 7410, o.design.id);
        assert.equal(o.pose.sit, false, o.design.id);
      }
      await world.frame();
    }
    await world.until(() => evil ? !B.alpha : D.f.get(B).down, 3000);
    await world.until(() => !C.alpha && !E.alpha, 3000);
    assert.deepEqual(world.errors.map(String), []);
  }, { prepare({ B }) { if (evil) B.evil = { until: Infinity, chased: new Set() }; } });
});

for (const [where, ms, who] of [
  ['near an edge', 4400, 'B'], ['in flight', 7790, 'B'], ['below the window', 4540, 'C'],
  ['called away', 4600, 'E'], ['a watcher in flight', 7790, 'C'],
]) test(`the fall starts at the last visible feet, ${where}`, async () => {
  await scene('persephone', async ({ world, runtime, ...cast }) => {
    await at(world, ms);
    const o = cast[who], { x, y } = o.hit;
    if (who === 'E') runtime.commands.run(o, async () => {});
    else runtime.setOnScreen('persephone', false);
    for (let k = 0; k < 4; k++) {
      await world.frame();
      assert.ok(o.alpha && o.hit && Math.abs(o.hit.x - x) < 30 && Math.abs(o.hit.y - y) < 65,
        `from ${x},${y} to ${o.hit?.x},${o.hit?.y}`);
    }
    assert.deepEqual(world.errors.map(String), []);
  }, { during({ world }) { world.place('bit', 'floor', 48); } });
});
