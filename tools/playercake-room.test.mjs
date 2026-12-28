// How high up the player skins' cake is drawn, a slice held up or thrown above all: as high as it asks for room (HIGH in
// engine/abilities/playercake.js). A canvas that records where something is painted measures it (turned drawings a little too large).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, crooked, props, env, loadAbilities } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { readFileSync } from 'node:fs';

const { HIGH, two, all, alone, tableForTwo, tableForAll, tableForOne } = await import('../engine/abilities/playercake.js');
const { hooks } = await import('../engine/acts.js');
const { FLOOR } = await import('../engine/world.js');
const { clockNow } = await import('../engine/clock.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const skin = testDesign('courier'), others = Object.fromEntries(['clawd', 'duck', 'snail', 'cat', 'fox'].map(id => [id, read(id)]));
await loadAbilities({ [skin.id]: skin, ...others });

const SCENES = {
  alone: { friends: [], plays: (g, me) => alone(g, tableForOne(me)) },
  two: { friends: [['clawd', 120]], with: (me, them) => { const table = tableForTwo(me, them[0]); return tokens => two(tokens, table); } },
  all: { friends: [['clawd', 40], ['snail', 60], ['cat', 190], ['duck', 170], ['fox', 210]], with: (me, them) => { const table = tableForAll(me, them); return tokens => all(tokens, table); } },
};
for (const [name, { friends, plays, with: together }] of Object.entries(SCENES)) test(`${name}: nothing of the cake is higher up than it asks for`, async () => {
  let up = 0;
  for (const s of [3, 5]) {
    const stage = makeStage({ seed: name, s, w: 300 }), t0 = stage.now();
    try {
      const me = stage.add(skin, 'floor', 100), them = friends.map(([id, x]) => stage.add(others[id], 'floor', x));
      if (plays) stage.run(me, g => plays(g, me)); else assert.ok(hooks.playWith(me, them, together(me, them)));
      const over = await stage.play(60000, () => {
        const cake = [...props].find(p => p.kind === 'playercake'), was = env.ctx;
        if (cake) { was.reset(); cake.drawFront(clockNow()); up = Math.max(up, (FLOOR.geom().y - was.bounds[1]) / s); }
        return stage.now() - t0 > 1000 && !me.busy && !them.some(o => o.busy);
      });
      assert.ok(over, 'it ends');
      if (stage.errors.length) throw stage.errors[0];
      assert.equal(props.size, 0);
      for (const o of [me, ...them]) assert.deepEqual(crooked(o), []);
    } finally { stage.done(); }
  }
  assert.ok(up <= HIGH[name] && up > HIGH[name] - 3, `${name}: ${up.toFixed(1)} high, and it asks for ${HIGH[name]}`);
});
