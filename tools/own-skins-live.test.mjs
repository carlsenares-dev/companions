// A person's skins in the real runtime (runtime/made.js gives them to it, maker/own-skins.js asks for them): on a companion that
// is busy, on one that isn't on screen, over another start, and with a storage that is full.
//   node --test tools/own-skins-live.test.mjs
import { design, startLive } from './live-runtime.mjs';      // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { wait } from '../engine/core.js';
import { createDrafts } from '../maker/drafts.js';
import { createMade } from '../maker/companions.js';
import { createSkins } from '../maker/own-skins.js';
import { openColoring } from '../maker/coloring.js';
import { createKept } from '../preview/kept.js';
import { bindMade } from '../runtime/made.js';
import { createStorage } from '../runtime/storage.js';
import { writeAnimation } from '../engine/own-file.js';
import { momentsOf } from './lib/our-plays.mjs';

const BIT = design('bit'), GREEN = '#12ab34', PINK = '#ff5fa2';
function painted(id, color, name) {
  const coloring = openColoring(BIT, { id, name });
  coloring.choose(['B'], color);
  return coloring.result();
}
async function page(run, { host = createKept({ setOnScreen() {} }), here = ['bit'], saved = {} } = {}) {
  const live = await startLive({ designs: { bit: structuredClone(BIT) }, options: { alive: false, gatherings: 'never', size: 4, companions: here }, saved });
  const { runtime } = live, made = createMade({ runtime, host }), drafts = createDrafts({ host, made }), skins = createSkins({ runtime, made, drafts, host });
  try {
    await skins.ready;
    await live.step(20);
    const out = await run({ ...live, host, skins, drafts, me: live.all.bit });
    assert.deepEqual(live.failed(), []);
    return out;
  } finally { drafts.stop(); await live.stop(); }
}

test('put on, changed, deleted and brought back while the companion is busy: only its look changes', async () => {
  await page(async ({ runtime, skins, me, all, step, canvas, changes, errors }) => {
    let steps = 0, isOver = false;
    runtime.commands.run(me, async g => { for (; steps < 60; steps++) await wait(33, g); isOver = true; });
    await step(3);
    const at = [me.x, me.y], seen = color => canvas.ctx.colors.has(color), { id } = await skins.open('bit');
    changes.length = 0;
    assert.deepEqual(await skins.use('bit', id, { skin: painted(id, GREEN), name: 'Leaf' }), { id, became: 'kept', worn: true });
    await step(2);
    assert.deepEqual([seen(GREEN), runtime.getCompanion('bit').skin], [true, id]);
    await skins.use('bit', id, { skin: painted(id, PINK), name: 'Leaf' });
    await step(2);
    assert.deepEqual([seen(GREEN), seen(PINK)], [false, true]);
    const { rev } = await skins.remove('bit', id);
    await step(2);
    assert.deepEqual([seen(PINK), runtime.getCompanion('bit').skin, runtime.getCompanion('bit').worn.skin], [false, id, 'original']);
    await skins.restore('bit', id, rev);
    await step(2);
    assert.deepEqual([seen(PINK), runtime.getCompanion('bit').worn], [true, undefined]);
    // The same one went on with what it did, where it was; nobody came again.
    assert.ok(all.bit === me && steps > 6 && !isOver, `${steps}`);
    assert.deepEqual([[me.x, me.y], [...new Set(changes.map(({ type }) => type))].sort(), errors], [at, ['companion', 'own'], []]);
  });
});

test('a companion that has animations of somebody\'s own is colored as we made it, and the skin is on their pictures, too', async () => {
  const host = createKept({ setOnScreen() {} }), { walk } = momentsOf(BIT), { id: way } = walk.play;
  await host.save(way, writeAnimation({ for: 'bit', ...walk }), 0);
  await page(async ({ runtime, skins, all, step }) => {
    await step(2);
    assert.deepEqual(all.bit.design.plays.map(({ id }) => id), [way], 'it plays');
    const { id, editor } = await skins.open('bit');
    assert.deepEqual(editor.design, BIT);
    await skins.use('bit', id, { skin: painted(id, GREEN), name: 'Leaf' });
    await step(2);
    assert.deepEqual([runtime.getCompanion('bit').skin, all.bit.design.plays.map(({ id }) => id)], [id, [way]]);
    assert.deepEqual((await skins.open('bit', { skin: id })).editor.design, BIT, 'opened again');
  }, { host, saved: { 'companion.bit': JSON.stringify({ plays: { walk: way } }) } });
});

test('chosen for one that isn\'t on screen it is saved, and worn after another start', async () => {
  const host = createKept({ setOnScreen() {} });
  const [id, saved] = await page(async ({ skins, saved: storage, cast }) => {
    assert.equal(cast.length, 0);
    const { id: its } = await skins.open('bit');
    assert.equal((await skins.use('bit', its, { skin: painted(its, GREEN), name: 'Leaf' })).worn, true);
    return [its, Object.fromEntries(storage)];
  }, { host, here: [] });
  assert.equal(JSON.parse(saved['companion.bit']).skin, id);
  await page(async ({ skins, canvas }) => {
    assert.deepEqual([skins.list('bit').skins.map(({ name, worn }) => [name, worn]), canvas.ctx.colors.has(GREEN)], [[['Leaf', true]], true]);
  }, { host, saved });
});

test('a storage that is full: the choice is taken back, and the draft stays', async () => {
  await page(async ({ skins, runtime, saved, host }) => {
    const { id } = await skins.open('bit'), { set } = saved;
    saved.set = () => { throw new Error('full'); };
    const answer = await skins.use('bit', id, { skin: painted(id, GREEN), name: 'Leaf' });
    assert.deepEqual([answer.id, answer.worn, answer.refused.code, runtime.getCompanion('bit').skin, (await host.drafts.list()).files.length], [id, false, 'not-worn', 'original', 1]);
    assert.equal(await runtime.isSaved('bit'), false);
    saved.set = set;
    assert.deepEqual([await skins.wear('bit', id), await runtime.isSaved('bit')], [{ id, worn: true }, true]);
  });
});

test('a storage that hears later what became of a change says so', async () => {
  const late = createStorage({ get: () => null, set() {}, unsaved: async () => ['companion.bit'] }), over = createStorage(late);
  assert.deepEqual([await late.unsaved(), await over.unsaved(), await createStorage(null).unsaved()], [['companion.bit'], ['companion.bit'], []]);
});

test('an overlay, which only follows what is kept, has the skins too', async () => {
  const host = createKept({ setOnScreen() {} }), id = 'my-000000000001';
  const live = await startLive({ designs: { bit: structuredClone(BIT) }, options: { alive: false, gatherings: 'never', size: 4, companions: ['bit'] }, saved: { 'companion.bit': JSON.stringify({ skin: id }) } });
  try {
    const { list, subscribe, save } = host, { ready } = bindMade(live.runtime, { list, subscribe });
    await ready;
    await live.step(20);
    const { writeSkin } = await import('../engine/own-file.js');
    assert.equal(live.painted(GREEN), false);
    await save(id, writeSkin({ for: 'bit', skin: painted(id, GREEN, 'Leaf') }), 0);
    await live.step(2);
    assert.equal(live.painted(GREEN), true);
  } finally { await live.stop(); }
});
