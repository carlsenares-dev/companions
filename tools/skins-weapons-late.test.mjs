// On the website the weapons of the player skins are a file of their own, which comes with the first duel one of them is in
// (engine/abilities/playerweapons-source.js). Until it is here, or when it can't be had, a skin fights with what it has.
//   node --test tools/skins-weapons-late.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let coming = null;
globalThis.weaponsFile = () => coming();
registerHooks({ load: (url, context, next) => (url.endsWith('/playerweapons-source.js')
  ? { format: 'module', shortCircuit: true, source: 'export const bringWeapons = () => globalThis.weaponsFile();' } : next(url, context)) });
const { live, designs } = await import('./lib/live.mjs'), { testDesign } = await import('./skin/test-design.mjs');
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js');
const { MOVES } = await import('../engine/abilities/playerfight.js'), { weapons } = await import('../engine/abilities/playerweapons.js');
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

// Show me of one: what comes of it. during(world): once both stand there and wait for it (they stand almost right from the beginning).
async function shown(move, during = null) {
  const world = await live([skin.id, 'bit'], { seed: `shown:${move}`, options: { gatherings: 'never' } });
  try {
    world.place(skin.id, 'floor', 500); world.place('bit', 'floor', during ? 660 : 900);
    await world.play(200);
    let answer = null, fought = false;
    world.runtime.showMe.play(skin.id, `attack.playerfight.${move}`, { with: 'bit' }).then(a => { answer = a; });
    if (during) { await world.play(1500); assert.ok(!world.me('bit').moving, 'it stands there'); await during(world); }
    const ms = await world.until(() => { fought ||= !!duelOn(); return answer; }, 60000);
    await world.play(1000);
    assert.deepEqual(world.errors.map(String), []);
    return { answer, fought, ms };
  } finally { await world.close(); }
}

test('Show me of a weapon that can\'t be had, or doesn\'t come, says so and does nothing else instead', async () => {
  for (const never of [false, true]) for (const move of ['mace', 'blocks']) {
    coming = () => (never ? new Promise(() => {}) : Promise.reject(new Error('gone')));
    const { answer, fought, ms } = await shown(move);
    assert.deepEqual([answer, fought], [{ played: false, reason: 'failed' }, false], `${move}, ${never}`);
    assert.ok(ms < 15000, `${move}: ${ms} ms`);
  }
});

test('one that comes when the other one has been picked up and put down again meanwhile is of no use any more: that was it, at once', async () => {
  let here = null;
  coming = () => new Promise(ok => { here = ok; });
  const { fought, ms } = await shown('mace', async world => {
    const o = world.me('bit'), drop = world.pickUp('bit');
    await world.play(100);
    drop();
    await world.until(() => o.anchor && !o.moving, 2500);
    here(weapons);
  });
  assert.equal(fought, false);
  // (And it doesn't stand there for as long as two attacks take, to hop for joy after that.)
  assert.ok(ms < 100, `${ms} ms`);
});

test('once they are here it uses them', async () => {
  coming = async () => weapons;
  const did = await duels(5, 'here');
  assert.ok(did.some(id => LATER.includes(id)), did.join());
});
