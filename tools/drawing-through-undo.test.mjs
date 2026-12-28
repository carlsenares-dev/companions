// A drawing, or a skin, is open in one window while its companion is deleted and brought back in another, and goes on there. The first window
// began with what was there before that. So its next stroke goes on in the same draft only when that is still the same: else it's one of
// its own, and what the other window has finished meanwhile stays.
//   node --test tools/drawing-through-undo.test.mjs
import { ID, NAME, put, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readDraft } from '../engine/made-file.js';
import { paint } from '../maker/source.js';
import { HOSTS, keeps, ok, ONE, settle, uses, withAnimation } from './lib/skins-outside.mjs';
import { shade } from './lib/drawn-skins.mjs';
import { world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent or tried again by itself)
const START = withTinted(small(), [ONE, 11]), dot = (source, x) => paint(source, 'front', [[x, 0]], '#ff2199');
const walks = source => source?.plays?.length ?? 0, dots = source => (source.front.art[0].match(/[^A]/g) ?? []).length;
const drawings = w => [...w.drafts().values()].map(text => readDraft(text)).filter(({ kind }) => !kind).map(({ source }) => source);
const skins = w => [...w.drafts().values()].map(text => readDraft(text)).filter(({ kind }) => kind === 'skin').map(({ source }) => shade(source.skin)).sort();

function each(name, run) {
  for (const kind of HOSTS) for (const withSkin of [false, true]) test(`${name} (${kind}, ${withSkin ? 'with an unfinished skin' : 'alone'})`, async t => {
    const w = world(kind), a = await w.open();
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await put(a, START);
    if (withSkin) {
      const { id } = ok(await a.skins.open(ID)), asked = a.skins.keep(ID, id, tinted(START, 22, id), 'Orange');
      await a.drafts.flush();
      assert.equal(ok(await asked).became, 'kept');
    }
    const b = await w.open(), mine = dot(ok(await a.drafts.open(ID)).source, 2);
    assert.equal((await keeps(a, mine)).became, 'kept');
    const { rev } = ok(await b.drafts.remove(ID));
    assert.deepEqual([w.made().size, w.drafts().size], [0, 0]);
    const back = ok(await b.drafts.restore(ID, rev));
    assert.deepEqual([back.draft, back.beside], [undefined, undefined]);
    await run(w, a, b, { mine, withSkin });
  });
}

each('a drawing goes on in the same draft when nobody else did', async (w, a, b, { mine, withSkin }) => {
  assert.deepEqual(await keeps(a, dot(mine, 3)).then(({ id, became }) => [id, became]), [ID, 'kept']);
  assert.deepEqual([w.drafts().size, drawings(w).map(dots)], [withSkin ? 2 : 1, [2]]);
  assert.equal(ok(await uses(a, dot(mine, 3))).became, 'kept');
  assert.deepEqual([w.made().size, dots(sourceIn(w))], [1, 2]);
});

each('an animation that the other window has finished meanwhile stays, and the next stroke is a drawing of its own', async (w, a, b, { mine }) => {
  const theirs = ok(await b.drafts.open(ID));
  assert.equal(theirs.from, 'draft');
  assert.equal(ok(await uses(b, withAnimation(theirs.source, 'walk', 8))).became, 'kept');
  await settle();
  const kept = await keeps(a, dot(mine, 3));
  assert.equal(kept.became, 'as-new');
  assert.equal(ok(await uses(a, dot(mine, 3), { id: kept.id, name: NAME })).became, 'kept');
  const next = await w.restart();
  assert.deepEqual([walks(sourceIn(w)), dots(sourceIn(w)), walks(sourceIn(w, kept.id)), dots(sourceIn(w, kept.id))], [1, 1, 0, 2]);
  assert.deepEqual([w.made().size, next.drafts.all()], [2, []]);
});

each('what the other window has drawn meanwhile stays, and the next stroke is a drawing of its own', async (w, a, b, { mine }) => {
  const theirs = ok(await b.drafts.open(ID));
  assert.equal((await keeps(b, withAnimation(theirs.source, 'walk', 8))).became, 'kept');
  assert.equal((await keeps(a, dot(mine, 3))).became, 'as-new');
  await w.restart();
  assert.deepEqual(drawings(w).map(source => [walks(source), dots(source)]).sort(), [[0, 2], [1, 1]]);
});

// ---------- the same for a skin that is open ----------
for (const kind of HOSTS) for (const isUsed of [false, true]) test(`a skin that the other window has ${isUsed ? 'finished' : 'changed'} meanwhile stays, and the next color is one of its own (${kind})`, async t => {
  const w = world(kind), a = await w.open();
  t.after(() => { for (const window of [...w.windows]) window.close(); });
  await put(a, small());
  const { id } = ok(await a.skins.open(ID)), keep = async (window, n) => { const asked = window.skins.keep(ID, id, tinted(small(), n, id), 'Orange'); await window.drafts.flush(); return ok(await asked); };
  assert.equal((await keep(a, 21)).became, 'kept');
  const b = await w.open(), { rev } = ok(await b.drafts.remove(ID));
  ok(await b.drafts.restore(ID, rev));
  ok(await b.skins.open(ID, { skin: id }));
  if (isUsed) assert.equal(ok(await b.skins.use(ID, id, { skin: tinted(small(), 22, id), name: 'Orange' })).became, 'kept');
  else assert.equal((await keep(b, 22)).became, 'kept');
  await settle();
  assert.equal((await keep(a, 23)).became, 'as-new');
  await w.restart();
  assert.deepEqual([(sourceIn(w).skins ?? []).map(shade), skins(w)], isUsed ? [[22], [23]] : [[], [22, 23]]);
});
