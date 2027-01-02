// What a player skin builds with (the setting `block`): engine/settings.js, through the real runtime.
//   node --test tools/block-setting.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { testDesign } from './skin/test-design.mjs';
import { createStore } from '../desktop/app/store.js';

const ID = 'skin-gardener', KEY = `companion.${ID}`;
const options = { alive: false, gatherings: 'never', companions: [ID, 'bit'] };
async function page(run, saved = {}) {
  const live = await startLive({ designs: { [ID]: testDesign('gardener'), bit: design('bit') }, options, saved });
  try { await live.step(3); return await run(live, live.all[ID]); } finally { await live.stop(); }
}

test('its own colors until one is chosen; the choice is kept, and what is no block is none', () => page(async ({ runtime, saved, step }, me) => {
  const now = () => [me.block, runtime.getCompanion(ID).block, JSON.parse(saved.get(KEY) ?? '{}').block ?? null];
  assert.deepEqual(now(), ['own', null, null]);
  runtime.setCompanion(ID, { block: 'linen' });
  assert.deepEqual(now(), ['linen', 'linen', 'linen']);
  // Other choices leave it alone, and it leaves them alone.
  runtime.setCompanion(ID, { skin: 'gold', outfit: { body: 'moonarmor' } });
  runtime.setCompanion(ID, { block: 'parcel' });
  await step(2);
  assert.deepEqual(now(), ['parcel', 'parcel', 'parcel']);
  assert.deepEqual([me.look.key, me.outfit.body], ['gold', 'moonarmor']);
  for (const wrong of ['stone', 'toString', '__proto__', '', 0, true, ['linen'], { linen: 1 }, null, undefined]) {
    runtime.setCompanion(ID, { block: 'linen' });
    runtime.setCompanion(ID, { block: wrong });
    assert.deepEqual(now(), ['own', null, null], String(JSON.stringify(wrong)));
  }
  runtime.setCompanion(ID, { block: 'linen' });
  runtime.setCompanion(ID, { block: 'own' });
  assert.deepEqual(now(), ['own', null, null]);
}));

test('what was saved is there again, unless it is no block (any more)', async () => {
  const from = block => page(async (live, me) => me.block, { [KEY]: JSON.stringify({ skin: 'gold', block }) });
  assert.deepEqual([await from('sleepy'), await from('stone'), await from(['linen'])], ['sleepy', 'own', 'own']);
});

test('an edit writes the first block as null and leaves an unknown block alone', async () => {
  for (const [block, want] of [['own', null], ['stone', 'stone']]) await page(({ runtime, saved }) => {
    runtime.setCompanion(ID, { size: 1 });
    assert.equal(JSON.parse(saved.get(KEY)).block, want);
  }, { [KEY]: JSON.stringify({ block }) });
});

test('nobody else has it', () => page(({ runtime, all, saved }) => {
  runtime.setCompanion('bit', { block: 'linen', size: 1 });
  assert.equal(all.bit.block, undefined);
  assert.ok(!('block' in runtime.getCompanion('bit')) && !saved.get('companion.bit').includes('block'));
}));

test('a choice in one page reaches the companion in another, and so does going back to its own colors', async () => {
  // What the page with the menu saves, change by change ...
  const choice = 'block:my-000000000001';
  const texts = await page(({ runtime, saved }) => ['linen', 'parcel', choice, 'own'].map(block => { runtime.setCompanion(ID, { block }); return saved.get(KEY); }));
  // ... is what a page with the companion on screen is told.
  await page(async ({ runtime, errors }, me) => {
    const store = createStore({ send: async () => {} }), saw = [];
    store.bind(runtime);
    for (const text of texts) { store.apply(KEY, text); saw.push(me.block); }
    assert.deepEqual([saw, errors], [['linen', 'parcel', choice, 'own'], []]);
  });
});

test('a building choice survives a restart and an unrelated save without its file', async () => {
  const block = 'block:my-000000000001';
  const text = await page(({ runtime, saved }) => {
    runtime.setCompanion(ID, { block });
    assert.equal(runtime.getCompanion(ID).block, block);
    return saved.get(KEY);
  });
  await page(async ({ runtime, saved }, me) => {
    const { kindOf } = await import('../engine/abilities/playerblocks.js');
    assert.equal(kindOf(me), 'own');
    runtime.setCompanion(ID, { size: 2 });
    assert.equal(runtime.getCompanion(ID).block, block);
    assert.equal(JSON.parse(saved.get(KEY)).block, block);
    for (const wrong of [block.slice(6), block.slice(1), block + '1', block.toUpperCase(), 'color:' + block.slice(6)]) {
      runtime.setCompanion(ID, { block: wrong });
      assert.equal(runtime.getCompanion(ID).block, null);
    }
    runtime.setCompanion('bit', { block });
    assert.equal(runtime.getCompanion('bit').block, undefined);
  }, { [KEY]: text });
});
