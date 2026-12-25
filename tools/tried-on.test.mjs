// A companion can wear another skin for a moment (it tries on colors, or its typefaces): its settings are
// what was chosen for it all the while, through the real runtime.
//   node --test tools/tried-on.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { lookFor } from '../engine/skins.js';

// It does `key` once; between: called once as soon as it wears a skin that wasn't chosen for it.
async function during(id, key, between, settings = {}) {
  const live = await startLive({ designs: { [id]: design(id) }, options: { alive: false, gatherings: 'never', companions: [id] } }), { runtime, step, saved } = live;
  try {
    await step(3);
    runtime.setCompanion(id, settings);
    const me = live.all[id], own = me.look.key;
    let answer = null, tried = null;
    runtime.showMe.play(id, key).then(a => { answer = a; });
    for (let i = 0; i < 2000 && !answer; i++) {
      await step();
      if (!tried && me.look.key !== own) { tried = me.look.key; between({ ...live, me, tried }); }
    }
    assert.ok(tried, `${id} ${key}: ${JSON.stringify(answer)}`);
    return { me, tried, skin: runtime.getCompanion(id).skin, kept: JSON.parse(saved.get(`companion.${id}`)).skin };
  } finally { await live.stop(); }
}

for (const [id, key] of [['bit', 'colorcycle'], ['glyph', 'formatted']]) {
  test(`${id}, ${key}: a switch that is changed meanwhile doesn't keep the skin it tries on`, async () => {
    for (const skin of ['original', 'gold']) {
      const got = await during(id, key, ({ runtime, me, tried }) => {
        assert.equal(runtime.getCompanion(id).skin, skin, `while it wears ${tried}`);
        runtime.setCompanion(id, { does: { jetpack: false }, size: 1 });
        assert.equal(me.look, lookFor(me.design, skin));
      }, { skin });
      assert.deepEqual([got.skin, got.kept, got.me.size], [skin, skin, 1]);
      assert.equal(got.me.look, lookFor(got.me.design, skin), 'and afterwards it wears its own');
    }
  });
  test(`${id}, ${key}: a skin that is chosen meanwhile is what it wears afterwards, also the one it was trying on`, async () => {
    for (const choose of [() => 'gold', tried => tried]) {
      let chosen = null;
      const got = await during(id, key, ({ runtime, tried }) => { chosen = choose(tried); runtime.setCompanion(id, { skin: chosen }); });
      assert.deepEqual([got.skin, got.kept, got.me.look.key], [chosen, chosen, chosen]);
    }
  });
}
