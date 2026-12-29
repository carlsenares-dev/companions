// On the website a duel of two player skins with their beds is a file of its own (engine/abilities/playerbedfight-source.js). One that is
// drawn does without until it is here; a Show me of it waits for it, and says so when it can't be had.
//   node --test tools/skins-bedfight-late.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let coming = null;
globalThis.bedsFile = () => coming();
registerHooks({ load: (url, context, next) => (url.endsWith('/playerbedfight-source.js')
  ? { format: 'module', shortCircuit: true, source: 'export const bringBeds = () => globalThis.bedsFile();' } : next(url, context)) });
const { live, designs } = await import('./lib/live.mjs'), { testDesign } = await import('./skin/test-design.mjs');
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js'), { bedfight } = await import('../engine/abilities/playerbedfight.js'), { DRAWN: EXTRAS } = await import('../engine/abilities/playerextras.js');
const [gardener, keeper] = ['gardener', 'keeper'].map(testDesign);
for (const design of [gardener, keeper]) designs[design.id] = design;
await loadAbilities(designs);

// during(world): a while after it was asked for.
async function shown(seed, during = null) {
  const world = await live([gardener.id, keeper.id], { surfaces: [], seed, options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'floor', 500); world.place(keeper.id, 'floor', 1000);
    await world.play(200);
    let answer = null, D = null;
    world.runtime.showMe.play(gardener.id, 'fight.beds').then(a => { answer = a; });
    if (during) { await world.play(1500); assert.equal(duelOn(), null, 'it waits'); await during(world); }
    const ms = await world.until(() => { D ??= duelOn(); return answer; }, 90000);
    await world.play(3000);
    assert.deepEqual(world.errors.map(String), []);
    return { answer, D, ms };
  } finally { await world.close(); }
}

test('Show me: it waits for the file, and then they have their beds', async () => {
  let here = null;
  const file = new Promise(ok => { here = ok; });
  coming = () => file;
  const { answer, D } = await shown('late', () => here(bedfight));
  assert.deepEqual([answer.played, D.beds.told[0].what], [true, 'built']);
});

test('Show me: when it can\'t be had it says so, and no other duel takes its place', async () => {
  for (const never of [false, true]) {
    coming = () => (never ? new Promise(() => {}) : Promise.reject(new Error('gone')));
    const { answer, D, ms } = await shown(`never ${never}`);
    assert.deepEqual([answer, D], [{ played: false, reason: 'failed' }, null], `${never}`);
    assert.ok(ms < 15000, `${ms} ms`);
  }
});

test('Show me: one of them picked up while they wait, that was it', async () => {
  let here = null;
  const file = new Promise(ok => { here = ok; });
  coming = () => file;
  const { answer, D, ms } = await shown('picked up', async world => {
    const drop = world.pickUp(keeper.id);
    await world.play(300); drop(); here(bedfight);
  });
  assert.deepEqual([answer.played, D], [false, null]);
  assert.ok(ms < 6000, `${ms} ms`);
});

test('one that is drawn is a duel like any other as long as they aren\'t here, with what they have with them in one', async () => {
  DRAWN.beds = true; EXTRAS.id = 'charm';
  coming = () => new Promise(() => {});
  const world = await live([gardener.id, keeper.id], { surfaces: [], seed: 'drawn', options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'floor', 500); world.place(keeper.id, 'floor', 1000);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 9000);
    assert.deepEqual([D.beds, D.extras?.size], [false, 2]);
    await world.until(() => !duelOn(), 90000);
    assert.deepEqual(world.errors.map(String), []);
  } finally { DRAWN.beds = null; EXTRAS.id = undefined; await world.close(); }
});
