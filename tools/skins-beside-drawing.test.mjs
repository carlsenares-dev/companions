// A drawing that is open in the editor, and the skins of its companion that are made, changed and deleted meanwhile, in the same
// window or in another one: neither takes anything away from the other (maker/drafts.js, maker/skins-in-drawing.js). On the rules of
// both hosts, for a companion that was used and for a drawing that never was.
//   node --test tools/skins-beside-drawing.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { isTooLong, markOf, MAX_FILE, readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { addSkin, changeColor, keepPlay, mergeColors, paint, removeSkin, replaceSkin } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';
import { drawing, marked, once } from './lib/drawn-sources.mjs';
import { A, B, C, COLORS, D, designOf, ID, inLetters, listed, NAME, put, shade, skinsIn, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';
import { flat } from './lib/made-plays.mjs';
import { filler, skinId } from './lib/made-skins.mjs';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { seenIn } from './lib/skins-outside.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself)
const [ONE, TWO, THREE, FOUR] = [1, 2, 3, 4].map(skinId), PLAIN = small(), START = withTinted(PLAIN, [ONE, 11], [TWO, 22]), PINK = '#ff5fa2', GOLD = '#ffe08a', TEAL = '#1fa3a0';
// (As an editor has it: with the skins from when it was opened.)
const drawn = once(n => paint(START, 'front', Array.from({ length: n }, (_, i) => [i, 0]), PINK));
const same = (window, source) => window.drafts.use(ID, { source, design: designOf(source), name: NAME });
const picture = ({ skins, ...rest }) => rest;
const uses = async (window, id, n, more) => { if (!window.skins.list(ID).skins.some(one => one.id === id)) throw new Error('it isn’t there'); await window.skins.open(ID, { skin: id }); return window.skins.use(ID, id, { skin: tinted(PLAIN, n, id, more), name: `Skin ${n}` }); };
const makes = async (window, n) => { const { id } = await window.skins.open(ID); return window.skins.use(ID, id, { skin: tinted(PLAIN, n, id), name: `Skin ${n}` }); };
const shades = w => skinsIn(w).map(one => one.split(' ')[1]);

function each(name, run, { source = START, as = [false, true], kinds = ['preview', 'app'] } = {}) {
  for (const kind of kinds) for (const isNew of as) test(`${name} (${kind}, ${isNew ? 'never used' : 'used'})`, async t => {
    const w = world(kind);
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await quietly(async () => {
      const window = await w.open();
      await put(window, source, { isNew });
      await run(w, window, { isNew });
    });
  });
}

// ---------- skins come, change and go while the drawing is open ----------
for (const [where, theOther] of [['the same window', false], ['another window', true]]) {
  each(`skins that are made, changed, renamed and deleted in ${where} while the drawing is open are as they were left, and the drawing is used`, async (w, window, { isNew }) => {
    await window.drafts.open(ID);
    window.drafts.keep(ID, drawn(1), NAME);
    await window.drafts.flush();
    const other = theOther ? await w.open() : window;
    assert.equal((await uses(other, ONE, 12)).became, 'kept');
    const { id: made, became } = await makes(other, 33);
    assert.equal(became, 'kept');
    assert.deepEqual(await other.skins.rename(ID, made, 'Dawn'), { id: made });
    assert.equal((await other.skins.remove(ID, TWO)).id, TWO);
    await settle();
    // Another stroke, with the skins the editor had at its start, and one step of Undo.
    for (const source of [drawn(3), drawn(2)]) {
      const kept = window.drafts.keep(ID, source, NAME);
      await window.drafts.flush();
      assert.equal((await kept).became, 'kept');
      const { name, was, source: its } = readDraft(w.drafts().get(ID));
      assert.deepEqual([name, was === null, picture(its), its.skins.map(({ name: called }) => called)], [isNew ? NAME : null, isNew, picture(source), ['Skin 12', 'Dawn']]);
    }
    const used = await same(window, drawn(3));
    assert.deepEqual([used.id, used.became], [ID, 'kept']);
    const { source, design } = readKept(w.made().get(ID), { source: true });
    assert.deepEqual([picture(source), source.skins.map(({ name }) => name), Object.keys(design.skins), w.drafts().size], [picture(drawn(3)), ['Skin 12', 'Dawn'], [ONE, made], 0]);
    assert.deepEqual(await listed(window), ['2 22']);
    // It's still open, and the next one is a change of the same companion.
    const again = await same(window, drawn(5));
    assert.deepEqual([again.id, again.became, shades(w)], [ID, 'kept', ['12', '33']]);
  });
}

each('a save that was refused is tried again with the skins that are there by then', async (w, window) => {
  await window.drafts.open(ID);
  w.refuse.add('drafts.save');
  const kept = window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  assert.equal((await kept).became, 'refused');
  w.refuse.clear();
  const other = await w.open();
  await uses(other, ONE, 12);
  await other.skins.remove(ID, TWO);
  await settle();
  await window.drafts.flush();
  assert.deepEqual([window.drafts.unsent(), readDraft(w.drafts().get(ID)).source.skins.length], [[], 1]);
  assert.deepEqual([(await same(window, drawn(2))).became, shades(w)], ['kept', ['12']]);
});

each('opened again, the drawing has the skins that are there by then', async (w, window) => {
  await window.drafts.open(ID);
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  await uses(window, ONE, 12);
  const { source, from } = await window.drafts.open(ID);
  assert.deepEqual([from, picture(source), source.skins.map(({ name }) => name)], ['draft', picture(drawn(1)), ['Skin 12', 'Skin 22']]);
});

each('opened again while it couldn’t be saved, it has them, too', async (w, window) => {
  await window.drafts.open(ID);
  w.refuse.add('drafts.save');
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  const other = await w.open(), next = replaceSkin(START, tinted(PLAIN, 12, ONE));
  assert.deepEqual(await other.made.changeSkins(ID, () => next), { id: ID });
  const { source, from } = await window.drafts.open(ID);
  assert.deepEqual([from, picture(source), source.skins.map(({ colors }) => colors[A])], ['draft', picture(drawn(1)), ['#00000c', '#000016']]);
}, { as: [false] });

// ---------- changed elsewhere ----------
each('the drawing itself was changed elsewhere: it goes on as a companion of its own, with the skins that are there at that moment', async (w, window) => {
  await window.drafts.open(ID);
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  const other = await w.open(), theirs = paint(START, 'front', [[7, 0]], TEAL);
  await other.made.changeDrawn(ID, { source: theirs, design: designOf(theirs) }, () => true);
  await uses(other, ONE, 12);
  await other.skins.remove(ID, TWO);
  await settle();
  const answer = await same(window, drawn(1));
  assert.deepEqual([answer.became, answer.from, answer.text], ['as-new', ID, STRINGS['made.draft.usedAsNew']]);
  assert.deepEqual([skinsIn(w), picture(sourceIn(w)), skinsIn(w, answer.id), picture(sourceIn(w, answer.id))], [['1 12'], picture(theirs), ['1 12'], picture(drawn(1))]);
}, { as: [false] });
each('its companion was deleted elsewhere: the new one has the skins it had last', async (w, window) => {
  await window.drafts.open(ID);
  await uses(window, ONE, 12);
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  const other = await w.open();
  await other.made.remove(ID);
  await settle();
  assert.equal(window.skins.canHave(ID), false, 'its skins come back with it');
  const { id, became } = await same(window, drawn(1));
  assert.deepEqual([became, skinsIn(w, id)], ['as-new', ['1 12', '2 22']]);
}, { as: [false] });

each('the drawing was discarded elsewhere: what is colored here after that is a new one, with the skins it had last', async (w, window) => {
  await window.drafts.open(ID);
  await uses(window, ONE, 12);
  const other = await w.open();
  assert.deepEqual(await other.drafts.discard(ID), { id: ID });
  const kept = window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  const { id, became } = await kept, { source } = readDraft(w.drafts().get(id));
  assert.deepEqual([became, picture(source), source.skins.map(({ name }) => name)], ['as-new', picture(drawn(1)), ['Skin 12', 'Skin 22']]);
}, { as: [true] });
each('an Undo of discarding that finds another drawing in its place goes on beside it, with the skins that are there by then', async (w, window) => {
  await window.drafts.open(ID);
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  assert.deepEqual(await window.drafts.discard(ID), { id: ID });
  const other = await w.open();
  await other.drafts.open(ID);
  other.drafts.keep(ID, drawn(4), NAME);
  await other.drafts.flush();
  await uses(other, ONE, 12);
  const { id, became } = await window.drafts.undoDiscard(ID), { source } = readDraft(w.drafts().get(id));
  assert.deepEqual([became, picture(source), source.skins.map(({ name }) => name)], ['as-new', picture(drawn(1)), ['Skin 12', 'Skin 22']]);
}, { as: [false] });
each('a drawing that was discarded is in the list of the deleted ones as long as it has a skin its companion hasn’t', async (w, window) => {
  await window.drafts.discard(ID);
  await window.made.addDrawn(ID, { source: PLAIN, design: designOf(PLAIN), name: NAME });
  const { rows } = await window.drafts.deleted();
  assert.deepEqual(rows.map(({ id, draft }) => [id, draft.source.skins.length]), [[ID, 2]]);
  await window.made.changeSkins(ID, () => START);
  assert.deepEqual((await window.drafts.deleted()).rows, []);
}, { as: [true] });

test('a draft from an older version, whose mark is that of the drawing with its skins, still fits while those are the same', async t => {
  for (const [what, skins, became] of [['the same', START, 'kept'], ['others by now', replaceSkin(START, tinted(PLAIN, 12, ONE)), 'as-new']]) {
    const w = world('preview');
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    const window = await w.open();
    await put(window, skins);
    await window.host.drafts.save(ID, writeDraft({ was: markOf(START), source: drawn(2) }), 0);
    await settle();
    const { source, name } = await window.drafts.open(ID), answer = await window.drafts.use(ID, { source, design: designOf(source), name });
    assert.equal(answer.became, became, what);
    assert.deepEqual(shades(w), skins === START ? ['11', '22'] : ['12', '22'], what);
  }
});

for (const last of [2, 3]) each(`"Use it" twice right after one another, ${last === 2 ? 'the same drawing' : 'with one more square'}, after a skin was changed: the companion has the skin as it was left`, async (w, window) => {
  await window.drafts.open(ID);
  window.drafts.keep(ID, drawn(1), NAME);
  await window.drafts.flush();
  await uses(window, ONE, 12);
  assert.deepEqual((await Promise.all([same(window, drawn(2)), same(window, drawn(last))])).map(({ became }) => became), ['kept', 'kept']);
  assert.deepEqual([shades(w), picture(sourceIn(w)), w.drafts().size], [['12', '22'], picture(drawn(last)), 0]);
});

// ---------- used for the first time, while another window changes a skin in the draft ----------
const CHANGES = {
  'changed': [(window) => uses(window, ONE, 12), ['12', '22']], 'made': [window => makes(window, 33), ['11', '22', '33']], 'deleted': [window => window.skins.remove(ID, TWO), ['11']],
};
for (const [what, [does, after]] of Object.entries(CHANGES)) each(`a skin is ${what} in another window in the moment between the companion and its draft: the companion has it`, async (w, window) => {
  const other = await w.open();
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  let n = 0;
  window.hook = async (go, name) => {
    if (name !== 'drafts.remove' || n++) return go();
    // (That window hasn't heard of the companion yet.)
    mock.method(other.made, 'drawing', () => null);
    const { drawing } = other.made;
    try { await changeIn(w, other, does); } finally { drawing.mock.restore(); }
    return go();
  };
  assert.equal((await same(window, drawn(2))).became, 'kept');
  assert.deepEqual([shades(w), w.drafts().size, picture(sourceIn(w))], [after, 0, picture(drawn(2))]);
}, { as: [true], kinds: ['preview'] });
async function changeIn(w, window, does) {
  const file = readDraft(w.drafts().get(ID)), was = file.source;
  const next = does === CHANGES.changed[0] ? replaceSkin(was, tinted(PLAIN, 12, ONE)) : does === CHANGES.made[0] ? addSkin(was, tinted(PLAIN, 33, THREE)) : removeSkin(was, TWO);
  // (The app's list is that of the page's start. There it goes without a number.)
  const { files } = await window.host.drafts.list(), on = files.find(({ id }) => id === ID)?.rev;
  await window.host.drafts.save(ID, writeDraft({ ...file, source: next }), on);
  await settle();
}
for (const [what, [does, after]] of Object.entries(CHANGES)) if (what !== 'deleted') each(`the same, and everything stops there: the drawing is still unfinished at the next start, and Use it brings the skin that was ${what}`, async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  window.hook = (go, name) => (name === 'drafts.remove' ? new Promise(() => {}) : go());
  same(window, drawn(2));
  await settle(40);
  assert.ok(w.made().has(ID) && w.drafts().has(ID));
  window.hook = null;
  await changeIn(w, window, does);
  const next = await w.restart();
  assert.deepEqual([shades(w), next.drafts.all().map(({ id }) => id)], [['11', '22'], [ID]]);
  const { source, name } = await next.drafts.open(ID), answer = await next.drafts.use(ID, { source, design: designOf(source), name });
  assert.deepEqual([answer.id, answer.became, w.drafts().size], [ID, 'kept', 0]);
  assert.deepEqual(shades(w), what === 'changed' ? ['11', '22', '12'] : after, 'what is in both and differs is there as it was and as it is');
}, { as: [true] });
each('the same with a skin that looks just like one the companion has, name and all: it’s a second one, at the next start and after Use it', async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  window.hook = (go, name) => (name === 'drafts.remove' ? new Promise(() => {}) : go());
  same(window, drawn(2));
  await settle(40);
  window.hook = null;
  const file = readDraft(w.drafts().get(ID)), { files } = await window.host.drafts.list(), twin = { ...file.source.skins[1], id: THREE };
  await window.host.drafts.save(ID, writeDraft({ ...file, source: addSkin(file.source, twin) }), files.find(({ id }) => id === ID)?.rev);
  await settle();
  const next = await w.restart();
  assert.deepEqual([shades(w), next.drafts.all().map(({ id }) => id)], [['11', '22'], [ID]]);
  const { source, name } = await next.drafts.open(ID);
  assert.equal((await next.drafts.use(ID, { source, design: designOf(source), name })).became, 'kept');
  assert.deepEqual([sourceIn(w).skins.map(({ id }) => id), shades(w), w.drafts().size], [[ONE, TWO, THREE], ['11', '22', '22'], 0]);
}, { as: [true] });
each('a skin changes there, and the companion can’t be written a second time: the draft stays, and the next Use it brings the skin, once', async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  let n = 0;
  window.hook = async (go, name) => {
    if (name === 'made.save' && n) throw refusal('write-failed');
    if (name === 'drafts.remove' && !n++) await changeIn(w, window, CHANGES.changed[0]);
    return go();
  };
  assert.equal((await same(window, drawn(2))).became, 'kept');
  assert.deepEqual([shades(w), w.drafts().size, window.drafts.all().map(({ id }) => id)], [['11', '22'], 1, [ID]]);
  // The next one brings it, and the draft can't be taken away. The one after that has nothing more to bring, whatever its page knows.
  window.hook = (go, name) => { if (name === 'drafts.remove') throw refusal('write-failed'); return go(); };
  const unfinished = w.drafts().get(ID);
  for (let i = 0; i < 2; i++) {
    assert.equal((await same(window, drawn(2))).became, 'kept');
    assert.deepEqual(shades(w), ['11', '22', '12']);
  }
  w.drafts().set(ID, unfinished);                              // (as it is when the window was closed right after)
  w.refuse.add('drafts.remove');
  const next = await w.restart();
  assert.equal((await same(next, drawn(2))).became, 'kept');
  assert.deepEqual(shades(w), ['11', '22', '12']);
  w.refuse.clear();
  w.drafts().set(ID, unfinished);
  const last = await w.restart();
  await settle();
  assert.deepEqual([last.drafts.all(), w.drafts().size, shades(w)], [[], 0, ['11', '22', '12']], 'and the start takes the draft away');
}, { as: [true] });
for (const [what, [does, after]] of Object.entries(CHANGES)) if (what !== 'deleted') each(`a skin is ${what} there, the companion can’t be written again, and neither can it at the next Use it: colored on, the draft still has the skin`, async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  let n = 0;
  window.hook = async (go, name) => {
    if (name === 'made.save' && n) throw refusal('write-failed');
    if (name === 'drafts.remove' && !n++) await changeIn(w, window, does);
    return go();
  };
  assert.equal((await same(window, drawn(2))).became, 'kept');
  const answer = await same(window, drawn(2)), inDraft = () => readDraft(w.drafts().get(ID)).source;
  assert.deepEqual([answer.became, shades(w)], ['refused', ['11', '22']]);
  window.drafts.keep(ID, drawn(3), NAME);
  await window.drafts.flush();
  assert.deepEqual([picture(inDraft()), inDraft().skins.map(skin => String(shade(skin)))], [picture(drawn(3)), after]);
  // Once it can be written again, what is used has the skin. (It's another drawing by then than the companion's: one of its own.)
  window.hook = null;
  const { id, became, refused } = await same(window, drawn(3));
  assert.equal(refused, undefined, became);
  assert.deepEqual([picture(sourceIn(w, id)), skinsIn(w, id).map(one => one.split(' ')[1]), w.drafts().size], [picture(drawn(3)), after, 0]);
}, { as: [true] });
for (const [what, [does, after]] of Object.entries(CHANGES)) each(`a skin is ${what} there while the next stroke is on its way to the draft: the companion has it, and so does what is used next`, async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  let go = null;
  window.hook = (ask, name) => {
    if (name === 'made.save' && !go) { window.drafts.keep(ID, drawn(3), NAME); window.drafts.flush(); }
    return name === 'drafts.save' && !go ? new Promise(resolve => { go = () => resolve(ask()); }) : ask();
  };
  const used = same(window, drawn(2));
  await settle(40);
  await changeIn(w, window, does);
  go();
  assert.equal((await used).became, 'kept');
  assert.deepEqual([shades(w), picture(sourceIn(w))], [after, picture(drawn(2))]);
  const next = await same(window, drawn(3));
  assert.deepEqual([next.became, next.id, shades(w), picture(sourceIn(w)), w.drafts().size], ['kept', ID, after, picture(drawn(3)), 0]);
}, { as: [true] });
for (const [what, [does, after]] of Object.entries(CHANGES)) if (what !== 'deleted') each(`a skin is ${what} there right after, by somebody who hasn’t heard of the companion: the next stroke leaves it in the draft`, async (w, window) => {
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  window.hook = (go, name) => { if (name === 'drafts.remove') throw refusal('write-failed'); return go(); };
  assert.equal((await same(window, drawn(2))).became, 'kept');
  window.hook = null;
  await changeIn(w, window, does);
  window.drafts.keep(ID, drawn(3), NAME);
  await window.drafts.flush();
  const { source } = readDraft(w.drafts().get(ID));
  assert.deepEqual([shades(w), picture(source), source.skins.map(skin => String(shade(skin)))], [['11', '22'], picture(drawn(3)), after]);
}, { as: [true] });
each('it stops between the companion and its draft, and nothing was changed: the draft goes at the next start', async (w, window) => {
  window.hook = (go, name) => (name === 'drafts.remove' ? new Promise(() => {}) : go());
  same(window, drawn(2));
  await settle(40);
  const next = await w.restart();
  await settle();
  assert.deepEqual([shades(w), next.drafts.all(), w.drafts().size, picture(sourceIn(w))], [['11', '22'], [], 0, picture(drawn(2))]);
});

// ---------- a letter that has gone to something else ----------
// The belly got the color of the body, and what came then has the belly's letter; a skin has a color for the belly.
const TOP = [[0, 0], [1, 0], [2, 0]], without = mergeColors(PLAIN, C, A), PLAY = flat('sleep', [without.front.art.map((row, r) => (r ? row : C.repeat(3) + row.slice(3)))]);
const TAKEN = { 'a new color': paint(without, 'front', TOP, PINK), 'an animation': keepPlay(without, { play: PLAY, colors: { ...without.colors, [C]: PINK }, follows: { [A]: A } }).source };
const golden = id => tinted(PLAIN, 44, id, { name: 'Belly', does: it => it.choose(C, GOLD) });
// (All that is seen of a companion in that skin, in its pictures too.)
const colorsIn = (source, id) => new Set(Object.values(seenIn(designOf(source), id)).flatMap(rows => (Array.isArray(rows) ? rows.join(' ').split(' ') : [])));
for (const [what, source] of Object.entries(TAKEN)) {
  each(`a skin is made while ${what} takes one of its letters in the open drawing: the drawing is as it was drawn, the skin is as it was colored, and its color waits`, async (w, window) => {
    await window.drafts.open(ID);
    const { id } = await window.skins.open(ID);
    assert.equal((await window.skins.use(ID, id, { skin: golden(id), name: 'Belly' })).became, 'kept');
    assert.equal((await same(window, source)).became, 'kept');
    const { source: kept, design } = readKept(w.made().get(ID), { source: true }), its = colorsIn(kept, id);
    assert.deepEqual([picture(kept), kept.skins, design], [source, [golden(id)], { ...designOf(kept), id: ID, group: design.group }]);
    assert.deepEqual([its.has(GOLD), its.has(PINK)], [false, true]);
  }, { source: PLAIN });
  each(`the other way round: ${what} is used first, and the skin that was open meanwhile comes after`, async (w, window, { isNew }) => {
    const { id } = await window.skins.open(ID);
    await window.drafts.open(ID);
    if (isNew) { window.drafts.keep(ID, source, NAME); await window.drafts.flush(); } else assert.equal((await same(window, source)).became, 'kept');
    assert.equal((await window.skins.use(ID, id, { skin: golden(id), name: 'Belly' })).became, 'kept');
    const { skins: [skin], ...rest } = sourceIn(w);
    assert.deepEqual(rest, source, 'nothing in the drawing has changed');
    assert.deepEqual([skin, colorsIn(sourceIn(w), id).has(GOLD)], [golden(id), false]);
    // Colored on in the same editor, it's the same skin, and nothing of it comes twice.
    const answer = await window.skins.use(ID, id, { skin: { ...golden(id), colors: { ...golden(id).colors, [A]: '#00002d' } }, name: 'Belly' });
    assert.deepEqual([answer.became, answer.id, sourceIn(w).skins.map(({ colors }) => Object.values(colors).sort())], ['kept', id, [['#00002d', GOLD]]]);
    assert.equal(w.drafts().size, isNew ? 1 : 0);
  }, { source: PLAIN });
}

each('a skin is colored on something new that has the letter of the belly, and then that gets another color in the editor: the skin keeps its color for it, and the one for the belly waits', async (w, window, { isNew }) => {
  const letterIn = source => source.front.art[0][0], other = await w.open(), { id: belly } = await other.skins.open(ID);
  await window.drafts.open(ID);
  assert.equal((await other.skins.use(ID, belly, { skin: golden(belly), name: 'Belly' })).became, 'kept');
  const patch = paint(without, 'front', [[0, 0], [1, 0]], PINK), blue = changeColor(patch, C, TEAL), wider = paint(blue, 'front', [[2, 0]], TEAL);
  assert.equal(letterIn(patch), C);
  for (const [i, source] of [patch, blue, wider].entries()) {
    if (isNew) { window.drafts.keep(ID, source, NAME); await window.drafts.flush(); } else assert.equal((await same(window, source)).became, 'kept');
    assert.deepEqual(picture(sourceIn(w)), source);
    if (!i) {
      const { id, editor } = await other.skins.open(ID), it = openColoring(editor.design, { id, name: 'Patch' });
      it.choose(C, '#123456');
      assert.equal((await other.skins.use(ID, id, { skin: it.result(), name: 'Patch' })).became, 'kept');
    }
    const { skins } = sourceIn(w), { id, colors } = skins.find(({ name }) => name === 'Patch');
    assert.deepEqual(colors, { [C]: '#123456' }, `save ${i + 1}`);
    assert.deepEqual([colorsIn(sourceIn(w), id).has('#123456'), colorsIn(sourceIn(w), belly).has(GOLD)], [true, false], `save ${i + 1}`);
  }
}, { source: PLAIN });

// A skin is colored in another window: `does` gets the coloring, how is what becomes of it ('use' or 'keep').
async function colors(window, how, does, { skin, name = 'Belly' } = {}) {
  const { id, editor, refused } = await window.skins.open(ID, skin ? { skin } : {});
  assert.equal(refused, undefined);
  const it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id, name }), worn = it.worn().colors;
  does(it);
  const answer = how === 'use' ? window.skins.use(ID, id, { skin: it.result(), name }) : window.skins.keep(ID, id, it.result(), name);
  await window.skins.flush();
  assert.equal((await answer).became, 'kept');
  return { id, it, worn };
}
const isOnce = (window, w, id) => { assert.deepEqual(sourceIn(w).skins.map(one => one.id), [id], 'it’s there once'); assert.deepEqual(window.skins.unfinished().filter(({ kind }) => kind === 'companion-skin'), [], 'and nothing unfinished is left'); };
const saves = async (window, source, isNew) => { if (isNew) { window.drafts.keep(ID, source, NAME); await window.drafts.flush(); } else assert.equal((await same(window, source)).became, 'kept'); };
const HAT = TAKEN['a new color'], gold = it => it.choose(C, GOLD);
each('an unfinished coloring is opened again after its drawing was saved with something new under one of its letters: that has its own color, in the list’s picture too', async (w, window, { isNew }) => {
  const { id } = await colors(window, 'keep', gold);
  await saves(window, HAT, isNew);
  const [{ skin }] = window.skins.list(ID).drafts;
  assert.equal(Object.values(skin.palette).includes(PINK) || Object.hasOwn(skin.colors, C), false);
  const { worn } = await colors(window, 'use', it => it.choose(A, TEAL), { skin: id });
  assert.equal(worn[C], undefined);
  assert.deepEqual([sourceIn(w).skins[0].colors, colorsIn(sourceIn(w), id).has(GOLD)], [{ [A]: TEAL }, false]);
  isOnce(window, w, id);
}, { source: PLAIN });
each('unfinished changes of a skin, and the drawing is saved meanwhile: used after that it is still that skin', async (w, window, { isNew }) => {
  const { id } = await colors(window, 'use', gold);
  await colors(window, 'keep', it => it.choose(A, TEAL), { skin: id });
  await saves(window, HAT, isNew);
  await colors(window, 'use', it => it.choose(B, '#0000ff'), { skin: id });
  assert.deepEqual(sourceIn(w).skins[0].colors, { [A]: TEAL, [B]: '#0000ff' });
  isOnce(window, w, id);
}, { source: PLAIN });
each('a coloring that was open while the drawing was saved is used: its color waits, and it’s the same skin the next time', async (w, window, { isNew }) => {
  const { id, editor } = await window.skins.open(ID), it = openColoring(editor.design, { id, name: 'Belly' });
  it.choose(C, GOLD);
  await saves(window, HAT, isNew);
  for (const _ of [1, 2]) {
    const { became } = await window.skins.use(ID, id, { skin: it.result(), name: 'Belly' });
    assert.deepEqual([became, sourceIn(w).skins[0].colors, colorsIn(sourceIn(w), id).has(GOLD)], ['kept', { [C]: GOLD }, false]);
    isOnce(window, w, id);
  }
  await saves(window, PLAIN, isNew);
  assert.ok(colorsIn(sourceIn(w), id).has(GOLD));
}, { source: PLAIN });
each('while a color waits the skin gets another name, and is opened and used as it is: the color is there when the belly is back', async (w, window, { isNew }) => {
  const { id } = await colors(window, 'use', gold), [was] = sourceIn(w).skins;
  await saves(window, HAT, isNew);
  assert.deepEqual(await window.skins.rename(ID, id, 'Dawn'), { id });
  assert.deepEqual(sourceIn(w).skins, [{ ...was, name: 'Dawn' }]);
  isOnce(window, w, id);
  await colors(window, 'use', () => {}, { skin: id, name: 'Dawn' });
  await colors(window, 'keep', () => {}, { skin: id, name: 'Dusk' });
  await window.skins.use(ID, id, { skin: (await window.skins.open(ID, { skin: id })).editor.skin, name: 'Dusk' });
  assert.deepEqual(sourceIn(w).skins, [{ ...was, name: 'Dusk' }]);
  isOnce(window, w, id);
  await saves(window, PLAIN, isNew);
  assert.ok(colorsIn(sourceIn(w), id).has(GOLD));
}, { source: PLAIN });
each('while a color waits the skin gets another name in its own editor, and nothing else: used right away or left unfinished first, the color is there when the belly is back', async (w, window, { isNew }) => {
  const { id } = await colors(window, 'use', gold), [was] = sourceIn(w).skins, named = name => it => assert.ok(it.rename(name));
  await saves(window, HAT, isNew);
  await colors(window, 'use', named('Dawn'), { skin: id, name: 'Dawn' });
  assert.deepEqual(sourceIn(w).skins, [{ ...was, name: 'Dawn' }]);
  isOnce(window, w, id);
  await colors(window, 'keep', named('Dusk'), { skin: id, name: 'Dusk' });
  await colors(window, 'use', named('Night'), { skin: id, name: 'Night' });
  assert.deepEqual(sourceIn(w).skins, [{ ...was, name: 'Night' }]);
  isOnce(window, w, id);
  await saves(window, PLAIN, isNew);
  assert.ok(colorsIn(sourceIn(w), id).has(GOLD));
}, { source: PLAIN });

each('the drawing is saved in another window while a skin is being opened: what is colored then is the drawing as it is by then, and each color is on its own thing', async (w, window, { isNew }) => {
  const other = await w.open(), { id } = await colors(other, 'use', gold);
  await saves(window, HAT, isNew);
  // The host takes its time to throw away what was unfinished of it, and it's opened behind that. Meanwhile the belly is back.
  await colors(other, 'keep', it => it.choose(A, TEAL), { skin: id });
  const { promise: held, resolve: goOn } = Promise.withResolvers();
  other.hook = async (go, name) => { if (name === 'drafts.remove') await held; return go(); };
  const discarded = other.skins.discard(ID, id), opening = other.skins.open(ID, { skin: id });
  await settle();
  await saves(window, PLAIN, isNew);
  await settle();
  goOn();
  assert.deepEqual([(await discarded).refused, (await opening).refused], [undefined, undefined]);
  const { editor } = await opening, it = openColoring(editor.design, { skin: editor.skin });
  // (It's colored on what is built of the drawing: its legs are limbs there, and no part of the body's rows.)
  assert.deepEqual([editor.design.body.art, editor.design.names, it.worn().colors[C]], [designOf(PLAIN).body.art, PLAIN.names, GOLD]);
  // Colored on and used, and the hat comes back with Redo: it has its own color.
  it.choose(B, '#0000ff');
  assert.equal((await other.skins.use(ID, id, { skin: it.result(), name: 'Belly' })).became, 'kept');
  assert.ok(colorsIn(sourceIn(w), id).has(GOLD));
  await saves(window, HAT, isNew);
  assert.deepEqual([colorsIn(sourceIn(w), id).has(GOLD), colorsIn(sourceIn(w), id).has(PINK)], [false, true]);
}, { source: PLAIN });

each('something new is in the very place of the belly: the list says that the skin should be looked at, and nothing when the belly is back', async (w, window, { isNew }) => {
  await colors(window, 'use', gold);
  const looks = () => window.skins.list(ID).skins.map(({ look }) => look), again = paint(without, 'front', [[3, 3], [4, 3], [3, 4], [4, 4]], PINK);
  assert.deepEqual([looks(), again.front.art], [[null], PLAIN.front.art]);
  await saves(window, again, isNew);
  assert.deepEqual([looks()[0].what, looks()[0].keys.includes('front')], ['again', true]);
  await saves(window, PLAIN, isNew);
  assert.deepEqual(looks(), [null]);
}, { source: PLAIN });

// ---------- it goes on as another one, and that one is opened from the list right away ----------
// (Everybody hears of the new one before the answer to its save is here, and somebody is still coloring then.)
for (const [what, home] of [['used', 'made.save'], ['kept', 'drafts.save']]) each(`the drawing is ${what} as a new one, and that is opened before the answer is here: it has what was colored meanwhile`, async (w, window) => {
  const other = await w.open(), [mine, more, last] = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0], [2, 0]]].map(squares => paint(START, 'front', squares, PINK)), theirs = paint(START, 'front', [[7, 0]], TEAL);
  await window.drafts.open(ID);
  if (what === 'used') await other.made.changeDrawn(ID, { source: theirs, design: designOf(theirs) }, () => true);
  else { await other.drafts.open(ID); other.drafts.keep(ID, theirs, NAME); await other.drafts.flush(); }
  let id, answers;
  const isAnswered = new Promise(resolve => { answers = resolve; });
  window.hook = async (go, name, args) => {
    const answer = await go();
    if (name === home && args[0] !== ID && !id) { id = args[0]; await isAnswered; }
    return answer;
  };
  const first = what === 'used' ? window.drafts.use(ID, { source: mine, design: designOf(mine), name: NAME }) : window.drafts.keep(ID, mine, NAME);
  window.drafts.flush();
  await settle(20);
  assert.ok((what === 'used' ? w.made() : w.drafts()).has(id), 'it is on the disk');
  window.drafts.keep(ID, more, NAME);
  const opened = window.drafts.open(id);
  await settle(20);
  answers();
  assert.deepEqual([(await first).became, (await first).id], ['as-new', id]);
  const { source } = await opened;
  assert.deepEqual(source, more);
  const kept = window.drafts.keep(id, last, NAME);
  await window.drafts.flush();
  assert.equal((await kept).became, 'kept');
  assert.deepEqual([...w.drafts()].filter(([its]) => its !== ID).map(([its, text]) => [its, readDraft(text).source]), [[id, last]]);
}, { source: START, as: [false] });

// ---------- a dark outline whose side changes with its color ----------
const EDGE = drawing(inLetters(['.DDDDDD.', 'DAAAAAAD', 'DACCCCAD', 'DACCCCAD', 'DAAAAAAD', 'DAAAAAAD', '.DDDDDD.']), { kind: 'noLegs', colors: { [A]: COLORS[A], [C]: '#101418', [D]: '#1b1f24' }, eyes: marked([2, 2, 3, 3], [4, 2, 5, 3]) });
const LIGHT = changeColor(EDGE, D, '#e8c070');
test('that side is another drawing with another color', () => assert.notDeepEqual(designOf(EDGE).body.side.art, designOf(LIGHT).body.side.art));
each('a dark outline gets a light color, and its side is another drawing: the skin’s paint is on it whichever of the two came last', async (w, window, { isNew }) => {
  const id = THREE, it = openColoring(designOf(EDGE), { id, name: 'Edge' });
  it.choose(D, GOLD);
  it.paint('side', [[5, 1], [5, 2], [6, 2]], TEAL);
  const skin = it.result(), add = async () => assert.deepEqual(await window.drafts.changeSkins(ID, source => addSkin(source, skin)), { id: ID });
  const use = async () => { if (isNew) { window.drafts.keep(ID, LIGHT, NAME); await window.drafts.flush(); } else assert.equal((await same(window, LIGHT)).became, 'kept'); };
  await window.drafts.open(ID);
  await add(); await use();
  const first = sourceIn(w), fitted = build(first, { name: NAME }).design.skins[id];
  assert.deepEqual(first, addSkin(LIGHT, skin));
  assert.equal(fitted.ink.drawings.side.flat().join('').replaceAll('.', '').length, 3, 'all three squares');
  // The other order: it's taken out and comes back.
  const { rev } = await window.skins.remove(ID, id);
  await window.drafts.changeSkins(ID, source => source);
  assert.deepEqual(await window.skins.restore(ID, id, rev), { id });
  assert.deepEqual(sourceIn(w), first);
}, { source: EDGE });

// ---------- room ----------
const text = (source, was) => writeDraft({ was, source });
each('a skin has to have room in the open drawing, too, or nothing is written', async (w, window) => {
  const wide = paint(LARGE, 'front', TOP, PINK), long = { ...wide, front: { ...wide.front, art: Array.from({ length: 48 }, (_, r) => (wide.front.art[r] ?? '').padEnd(48, C)) } };
  await window.drafts.open(ID);
  const kept = window.drafts.keep(ID, long, NAME);
  await window.drafts.flush();
  assert.equal((await kept).became, 'kept');
  // (The drawing that is kept is smaller, so there it has room.)
  const next = addSkin(LARGE, filler(MAX_FILE - text(LARGE, '0').length - 1200, FOUR));
  assert.ok(next !== LARGE && isTooLong(text({ ...long, skins: next.skins }, '0'.repeat(12))));
  const before = [w.made().get(ID), w.drafts().get(ID)], { refused } = await window.drafts.changeSkins(ID, () => next);
  assert.equal(refused.code, 'too-big');
  assert.deepEqual([w.made().get(ID), w.drafts().get(ID)], before);
}, { source: START, as: [false] });
const LARGE = addSkin(addSkin(PLAIN, filler(100000, ONE)), filler(100000, TWO));
