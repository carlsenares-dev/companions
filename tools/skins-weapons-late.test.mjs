// On the website the weapons of the player skins are a file of their own, which comes with the first duel one of them is in
// (engine/abilities/playerweapons-source.js). Until it is here, or when it can't be had, a skin fights with what it has.
//   node --test tools/skins-weapons-late.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let coming = null;
globalThis.weaponsFile = () => coming();
registerHooks({ load: (url, context, next) => (url.endsWith('/playerweapons-source.js')
  ? { format: 'module', shortCircuit: true, source: 'export default () => globalThis.weaponsFile();' } : next(url, context)) });
const { live, designs } = await import('./lib/live.mjs'), { testDesign } = await import('./skin/test-design.mjs');
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js');
const { MOVES } = await import('../engine/abilities/playerfight.js'), { default: weapons } = await import('../engine/abilities/playerweapons.js');
const skin = testDesign('gardener');
designs[skin.id] = skin;
await loadAbilities({ [skin.id]: skin });
const LATER = MOVES.filter(m => m.later).map(m => m.id);

// Whole duels one after the other: what the skin did in each.
async function duels(many, seed) {
  const did = [];
  for (let k = 0; k < many; k++) {
    const world = await live([skin.id, 'bit'], { seed: `${seed}:${k}`, options: { gatherings: 'never' } });
    try {
      world.place(skin.id, 'floor', 500); world.place('bit', 'floor', 900);
      await world.play(200);
      const me = world.me(skin.id), seen = new Set();
      world.runtime.commands.startDuel(me, world.me('bit'));
      let D = null;
      await world.until(() => { D ??= duelOn(); const S = D?.f.get(me).attack; if (S?.id) seen.add(S); return D && !duelOn(); }, 120000);
      assert.deepEqual(world.errors.map(String), []);
      did.push(...[...seen].map(S => S.id));
    } finally { await world.close(); }
  }
  return did;
}

// (In this order: once they are here, they stay.)
test('as long as they are on their way, and when they can\'t be had, it fights without them', async () => {
  coming = () => new Promise(() => {});
  const waits = await duels(4, 'never');
  coming = () => Promise.reject(new Error('gone'));
  const without = await duels(4, 'gone');
  for (const did of [waits, without]) {
    assert.ok(did.length > 4, did.join());
    assert.deepEqual(did.filter(id => LATER.includes(id)), []);
  }
});

test('once they are here it uses them', async () => {
  coming = async () => weapons;
  const did = await duels(5, 'here');
  assert.ok(did.some(id => LATER.includes(id)), did.join());
});
