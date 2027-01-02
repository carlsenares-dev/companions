// A skin of a companion somebody made is used, and so is its drawing, and it stops at each of the writes: the host refuses one, does it
// without an answer, or never does it, and the window is closed. At the next start nothing is lost and nothing is there twice. (The same
// for deleting one and bringing it back: skins-in-drawing.test.mjs.)
// And a copied companion, whose skins have the same ids: a skin is always named by both.
//   node --test tools/skins-stops.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readDraft } from '../engine/made-file.js';
import { paint, replaceSkin } from '../maker/source.js';
import { designOf, ID, NAME, put, shade, skinsIn, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, stopAt, world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself)
const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), START = withTinted(PLAIN, [ONE, 11], [TWO, 22]), DRAWN = paint(START, 'front', [[0, 0], [1, 0]], '#ff5fa2');
const shades = (w, id) => skinsIn(w, id).map(one => one.split(' ')[1]), picture = ({ skins, names, ...rest }) => rest;   // (names: what is colored anew after a restart is something new)
const unfinished = w => [...w.drafts().values()].map(text => readDraft(text)).filter(({ kind }) => kind === 'skin').map(({ source }) => shade(source.skin));

function each(name, run, { as = [false] } = {}) {
  for (const kind of ['preview', 'app']) for (const isNew of as) test(`${name} (${kind}, ${isNew ? 'never used' : 'used'})`, async t => {
    const w = world(kind);
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await quietly(async () => {
      const window = await w.open();
      await put(window, START, { isNew });
      await run(w, window, { isNew });
    });
  });
}

// ---------- a skin is used ----------
// What is in the companion, and what is unfinished, after the next start.
const OLD = ['11', '22'], NEW = ['12', '22'], ADDED = ['11', '22', '12'];
const STOPS = [
  { at: 0, refused: [0, []], lost: [0, [12]], never: [0, []] },
  { at: 1, refused: [0, [12]], lost: [1, []], never: [0, [12]] },
  { at: 2, refused: [1, []], lost: [1, []], never: [1, []] },
];
for (const [what, skin, after] of [['changed', ONE, NEW], ['new', null, ADDED]]) for (const { at, ...hows } of STOPS) for (const [how, [isIn, left]] of Object.entries(hows)) {
  each(`a skin that is ${what} is used, and it stops at write ${at + 1} (${how})`, async (w, window) => {
    const { id } = await window.skins.open(ID, { skin }), asked = stopAt(window, at, how);
    const answer = window.skins.use(ID, id, { skin: tinted(PLAIN, 12, id), name: 'Mine' });
    if (how === 'refused') assert.equal((await answer).became, at === 2 ? 'kept' : 'refused');
    await settle(40);
    assert.deepEqual(asked.slice(0, at + 1), ['drafts.save', 'made.save', 'drafts.remove'].slice(0, at + 1));
    const next = await w.restart();
    await settle(20);
    assert.deepEqual([shades(w), unfinished(w), next.skins.list(ID).skins.length + next.skins.list(ID).drafts.length], [isIn ? after : OLD, left, new Set([...(isIn ? after : OLD), ...left.map(String)]).size - (what === 'changed' && left.length ? 1 : 0)]);
    // Used (once more), it's there once, and nothing unfinished is left.
    if (left.length || !isIn) {
      const its = left.length ? next.skins.list(ID).drafts[0]?.id ?? ONE : skin, found = await next.skins.open(ID, { skin: its });
      assert.equal((await next.skins.use(ID, found.id, { skin: tinted(PLAIN, 12, found.id), name: 'Mine' })).became, 'kept');
    }
    assert.deepEqual([shades(w), unfinished(w)], [after, []]);
  });
}

// ---------- its drawing is used, with a skin that was changed since it was opened ----------
// (One that never was used has the skins it came with.)
for (const { at, ...hows } of [{ at: 0, refused: [0, 0], lost: [0, 1], never: [0, 0] }, { at: 1, refused: [0, 1], lost: [1, 0], never: [0, 1] }, { at: 2, refused: [1, 0], lost: [1, 0], never: [1, 0] }]) for (const [how, [isIn, left]] of Object.entries(hows)) {
  each(`the drawing is used, and it stops at write ${at + 1} (${how}): the skins are as they were left`, async (w, window, { isNew }) => {
    const { source } = await window.drafts.open(ID);
    if (!isNew) assert.deepEqual(await window.drafts.changeSkins(ID, now => replaceSkin(now, tinted(PLAIN, 12, ONE))), { id: ID });
    const asked = stopAt(window, at, how), next = paint(source, 'front', [[0, 0], [1, 0]], '#ff5fa2'), answer = window.drafts.use(ID, { source: next, design: designOf(next), name: NAME });
    if (how === 'refused') assert.equal((await answer).became, at === 2 ? 'kept' : 'refused');
    await settle(40);
    assert.deepEqual(asked.slice(0, at + 1), ['drafts.save', 'made.save', 'drafts.remove'].slice(0, at + 1));
    const window2 = await w.restart(), kept = w.made().has(ID), its = isNew ? OLD : NEW;
    await settle(20);
    assert.equal(kept, !isNew || !!isIn);
    assert.deepEqual([shades(w), window2.drafts.all().length, picture(sourceIn(w))], [its, left || (isNew && !isIn) ? 1 : 0, picture(isIn || (isNew && left) ? DRAWN : START)]);
    const found = await window2.drafts.open(ID), last = paint(found.source, 'front', [[0, 0], [1, 0]], '#ff5fa2');
    assert.equal((await window2.drafts.use(ID, { source: last, design: designOf(last), name: NAME })).became, 'kept');
    assert.deepEqual([shades(w), picture(sourceIn(w)), w.made().size, w.drafts().size], [its, picture(DRAWN), 1, 0]);
  }, { as: [false, true] });
}

// ---------- another name ----------
for (const [how, called] of [['refused', 'Skin 11'], ['lost', 'Dawn'], ['never', 'Skin 11']]) each(`a skin gets another name, and it stops there (${how})`, async (w, window) => {
  const asked = stopAt(window, 0, how), answer = window.skins.rename(ID, ONE, 'Dawn');
  if (how === 'refused') assert.equal((await answer).refused.code, 'write-failed');
  await settle(20);
  await w.restart();
  assert.deepEqual([asked, sourceIn(w).skins.map(({ name }) => name), shades(w)], [['made.save'], [called, 'Skin 22'], OLD]);
});

// ---------- a copy, whose skins have the same ids ----------
const COPY = 'my-000000008888';
each('unfinished changes of the same skin in a companion and in its copy are two things, also after another start', async (w, first) => {
  await put(first, START, { id: COPY, name: 'Copy' });
  for (const [id, n] of [[ID, 12], [COPY, 13]]) {
    await first.skins.open(id, { skin: ONE });
    first.skins.keep(id, ONE, tinted(PLAIN, n, ONE), 'Mine');
  }
  await first.skins.flush();
  const window = await w.restart(), draftIn = id => window.skins.list(id).skins.map(({ draft }) => draft);
  assert.deepEqual([unfinished(w).sort(), draftIn(ID), draftIn(COPY)], [[12, 13], [true, false], [true, false]]);
  const [one, copy] = [await window.skins.open(ID, { skin: ONE }), await window.skins.open(COPY, { skin: ONE })];
  assert.deepEqual([one, copy].map(({ id, from, editor }) => [id, from, shade(editor.skin)]), [[ONE, 'draft', 12], [ONE, 'draft', 13]]);
  assert.equal((await window.skins.use(COPY, ONE, { skin: copy.editor.skin, name: 'Mine' })).became, 'kept');
  assert.deepEqual([shades(w), shades(w, COPY), unfinished(w), draftIn(ID), draftIn(COPY)], [OLD, ['13', '22'], [12], [true, false], [false, false]]);
  // Discarded in the one, and back; renamed in the one; deleted in the one with its unfinished changes: the other has what it had.
  assert.deepEqual(await window.skins.discard(ID, ONE), { id: ONE });
  assert.deepEqual([(await window.skins.discard(COPY, ONE)).refused?.code, unfinished(w)], ['gone', []]);
  assert.equal((await window.skins.undoDiscard(ID, ONE)).id, ONE);
  assert.deepEqual([unfinished(w), draftIn(ID), draftIn(COPY)], [[12], [true, false], [false, false]]);
  await window.skins.rename(COPY, ONE, 'Dawn');
  assert.deepEqual([sourceIn(w), sourceIn(w, COPY)].map(({ skins: [{ name }] }) => name), ['Skin 11', 'Dawn']);
  const { rev } = await window.skins.remove(ID, ONE);
  assert.deepEqual([shades(w), shades(w, COPY), unfinished(w), window.skins.list(COPY).skins.length], [['22'], ['13', '22'], [], 2]);
  assert.equal((await window.skins.restore(ID, ONE, rev)).id, ONE);
  assert.deepEqual([shades(w), shades(w, COPY), unfinished(w)], [OLD, ['13', '22'], [12]]);
});
each('which skin is worn, and which one is new', async (w, window) => {
  await put(window, START, { id: COPY, name: 'Copy' });
  assert.equal((await window.skins.wear(ID, TWO)).worn, true);
  assert.equal((await window.skins.wear(COPY, ONE)).worn, true);
  assert.deepEqual([window.chosen(ID), window.chosen(COPY)], [TWO, ONE]);
  await window.skins.wear(COPY, null);
  assert.deepEqual([window.chosen(ID), window.chosen(COPY)], [TWO, 'original']);
  // A new one has an id that neither of the two has.
  const { id } = await window.skins.open(COPY);
  assert.equal((await window.skins.use(COPY, id, { skin: tinted(PLAIN, 33, id), name: 'New' })).became, 'kept');
  assert.deepEqual([shades(w), shades(w, COPY), [ONE, TWO, THREE].includes(id)], [OLD, ['11', '22', '33'], false]);
});
each('a drawing that goes on as a companion of its own has the same skins, and each is changed for itself', async (w, window) => {
  const other = await w.open(), theirs = paint(START, 'front', [[7, 0]], '#1fa3a0');
  await window.drafts.open(ID);
  await other.made.changeDrawn(ID, { source: theirs, design: designOf(theirs) }, () => true);
  const { id, became } = await window.drafts.use(ID, { source: DRAWN, design: designOf(DRAWN), name: NAME });
  assert.equal(became, 'as-new');
  await window.skins.open(id, { skin: ONE });
  assert.equal((await window.skins.use(id, ONE, { skin: tinted(PLAIN, 12, ONE), name: 'Mine' })).became, 'kept');
  assert.deepEqual([skinsIn(w), skinsIn(w, id)], [['1 11', '2 22'], ['1 12', '2 22']]);
});
