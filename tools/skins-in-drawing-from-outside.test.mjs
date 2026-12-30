// Skins for a companion somebody made themselves, tried by somebody who knows only what is promised of them: nothing a person colored
// gets lost, whatever else is open or goes wrong. In the preview and in the desktop app. How they look after the drawing has changed,
// and orders by chance: skins-in-drawing-from-outside-colors.test.mjs.
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { mock, test } from 'node:test';
import { quietly, stopAt, world } from './lib/skin-hosts.mjs';         // (first: it brings what the engine needs of a page while it loads)
import { A, COLORS, designOf, hex, ID, leftIn, listed, NAME, rowsOf, shade, skinsIn, small, sourceIn, tinted } from './lib/drawn-skins.mjs';
import { filler, skinId } from './lib/made-skins.mjs';
import { brings, colorAt, companionIn, editing, FOUR, HOSTS, inColor, keeps, makes, ok, ONE, rich, rowOf, seen, sent, settle, THREE, TWO, used, uses, withAnimation, withRich, worldWith } from './lib/skins-outside.mjs';
import { LIMITS, markOf, readDraft, writeDraft, writeMade, writeTaken } from '../engine/made-file.js';
import { hasRoom } from '../maker/room.js';
import { addSkin, createHistory, paint, replaceSkin } from '../maker/source.js';

mock.timers.enable({ apis: ['setTimeout'] });
const both = (name, run, options = {}) => { for (const kind of HOSTS) test(`${name} (${kind})`, options, () => run(kind)); };
const code = answer => answer.refused?.code;
const ORANGE = '#ff5722', orange = (source, ...squares) => paint(source, 'front', squares, ORANGE);
const several = (...all) => all.reduce((now, [id, n]) => addSkin(now, tinted(now, n, id, { name: `Skin ${n}` })), small());

// ---------- a drawing and its skins, both open ----------
both('A drawing that was open the whole time changes none of the skins that were made, colored, renamed and deleted meanwhile in another window', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10], [TWO, 20], [THREE, 30])), two = await w.open(), { source } = ok(await one.drafts.open(ID)), first = orange(source, [1, 4]);
  await keeps(one, first);
  ok(await two.skins.remove(ID, ONE));
  await makes(two, 21, { skin: TWO, name: 'Skin 20' });
  ok(await two.skins.rename(ID, THREE, 'Moss'));
  const { id: fourth } = await makes(two, 40, { name: 'Fresh' }), before = skinsIn(w), second = orange(first, [2, 4]);
  assert.deepEqual(before.map(one => one.split(' ')[1]), ['21', '30', '40']);
  await keeps(one, second);
  assert.deepEqual(skinsIn(w), before);
  await used(one, second);
  assert.deepEqual(skinsIn(w), before);
  const { design, source: now } = companionIn(w);
  assert.deepEqual(now.skins.map(({ name }) => name), ['Skin 20', 'Moss', 'Fresh']);
  assert.deepEqual(Object.keys(design.skins).toSorted(), [TWO, THREE, fourth].toSorted());
  assert.equal(colorAt(w, 'original', [2, 4]), ORANGE);
  assert.deepEqual(await listed(two), ['1 10']);
});

const OLD = { 'none at all': ({ skins, ...bare }) => bare, 'an empty list': source => ({ ...source, skins: [] }), 'one that was never there': source => addSkin(source, tinted(source, 99, FOUR)), 'another color of the same one': source => replaceSkin(source, tinted(source, 98, ONE)) };
both('Whatever skins a drawing says it has when it is saved and used, the companion keeps its own', async kind => {
  for (const [what, says] of Object.entries(OLD)) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), { source } = ok(await one.drafts.open(ID)), next = says(orange(source, [1, 4]));
    await used(one, next);
    assert.deepEqual(skinsIn(w), ['1 10'], what);
    // The same after a start, from what was kept of it.
    await keeps(one, says(orange(ok(await one.drafts.open(ID)).source, [2, 4])));
    const later = await w.restart(), { source: back, from } = ok(await later.drafts.open(ID));
    assert.equal(from, 'draft', what);
    assert.deepEqual(await uses(later, back), { id: ID, became: 'kept' }, what);
    assert.deepEqual([skinsIn(w), colorAt(w, 'original', [2, 4])], [['1 10'], ORANGE], what);
  }
});

both('One that was never used can have no skin made for it, and nothing is written; from its first use on it can', async kind => {
  const { w, one } = await worldWith(kind, small(), { isNew: true }), before = w.drafts().get(ID), { source } = ok(await one.drafts.open(ID)), steps = createHistory(source), is = () => (sourceIn(w).skins ?? []).map(({ id }) => id);
  assert.equal(one.skins.canHave(ID), false);
  for (const answer of [await one.skins.open(ID), await one.skins.use(ID, TWO, { skin: tinted(small(), 10, TWO), name: 'Moss' })]) assert.ok(answer.refused, 'it says no');
  assert.deepEqual([w.drafts().get(ID), w.drafts().size, w.made().size], [before, 1, 0]);
  await keeps(one, steps.push(orange(steps.now(), [1, 4])));
  assert.equal(ok(await uses(one, steps.now())).became, 'kept');
  const { id: first } = await makes(one, 10);
  // Its drawing goes on, from a step that knows of no skin.
  for (const step of ['undo', 'redo']) { await used(one, steps[step]()); assert.deepEqual(is(), [first], step); }
  assert.deepEqual([colorAt(w, first, [0, 0]), colorAt(w, first, [1, 4]), w.drafts().size], [hex(10), ORANGE, 0]);
});

both('Both editors open on the same companion: what is used in one is still there after the other is used, in both orders, again and again', async kind => {
  for (const order of [['drawing', 'skin'], ['skin', 'drawing']]) for (const windows of [1, 2]) {
    const { w, one } = await worldWith(kind), other = windows === 1 ? one : await w.open(), drawing = ok(await one.drafts.open(ID)), work = await editing(other);
    let { source } = drawing;
    for (let round = 1; round <= 3; round++) {
      const what = `${order}, ${windows}, round ${round}`, skin = work.skin(it => { it.choose(A, hex(100 + round)); it.paint('front', [[round, 0]], '#ffd700'); });
      source = orange(source, [round, 4]);
      for (const which of order) {
        if (which === 'drawing') await used(one, source);
        else assert.deepEqual(await other.skins.use(ID, work.id, { skin, name: 'Sunset' }), { id: work.id, became: 'kept', worn: true }, what);
      }
      assert.equal(companionIn(w).source.skins.length, 1, what);
      assert.deepEqual([colorAt(w, work.id, [0, 1]), colorAt(w, work.id, [round, 0]), colorAt(w, 'original', [round, 4])], [hex(100 + round), '#ffd700', ORANGE], what);
    }
  }
});

both('A drawing somebody else has changed goes on as one of its own, and both have the skins; one whose skins alone are others does not', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), two = await w.open(), mine = ok(await one.drafts.open(ID));
  await used(two, paint(ok(await two.drafts.open(ID)).source, 'front', [[1, 4]], '#00ff7f'));
  const { id: second } = await makes(two, 20, { name: 'Moss' }), next = orange(mine.source, [2, 4]);
  await sent(one, one.drafts.keep(ID, next, mine.name));
  const answer = ok(await uses(one, next));
  assert.equal(answer.became, 'as-new');
  assert.ok(answer.text && answer.id !== ID);
  assert.deepEqual([[1, 4], [2, 4]].map(at => [colorAt(w, 'original', at), colorAt(w, 'original', at, answer.id)]), [['#00ff7f', COLORS[A]], [COLORS[A], ORANGE]]);
  assert.deepEqual(skinsIn(w), ['1 10', `${Number(second.slice(3)) || NaN} 20`]);
  assert.equal(colorAt(w, ONE, [0, 0], answer.id), hex(10));
  // The new one is one like any other.
  const again = ok(await one.drafts.open(answer.id));
  assert.equal(ok(await uses(one, orange(again.source, [3, 0]), { id: answer.id, name: again.name })).became, 'kept');
});

both('Another name for the companion and changes of its skins don’t get in each other’s way', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), two = await w.open(), { source } = ok(await one.drafts.open(ID));
  await keeps(one, source, { name: 'Boulder' });
  await makes(two, 11, { skin: ONE });
  ok(await two.skins.rename(ID, ONE, 'Dusk'));
  assert.equal(ok(await uses(one, source, { name: 'Boulder' })).became, 'kept');
  const { design, source: now } = companionIn(w);
  assert.deepEqual([design.name, now.skins.map(skin => [skin.id, skin.name, shade(skin)])], ['Boulder', [[ONE, 'Dusk', 11]]]);
});

both('Two windows color the same skin: the one that is used second is a skin of its own, and none is lost', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), two = await w.open(), mine = await editing(one, { skin: ONE }), theirs = await editing(two, { skin: ONE });
  assert.equal(ok(await one.skins.use(ID, ONE, { skin: mine.skin(inColor(11)), name: 'Sunset' })).became, 'kept');
  const answer = ok(await two.skins.use(ID, ONE, { skin: theirs.skin(inColor(12)), name: 'Sunset' }));
  assert.equal(answer.became, 'as-new');
  assert.deepEqual(sourceIn(w).skins.map(skin => [skin.id, shade(skin)]), [[ONE, 11], [answer.id, 12]]);
});

both('Discarding what was colored of the drawing changes no skin, and neither does its Undo', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10], [TWO, 20])), two = await w.open(), { source } = ok(await one.drafts.open(ID));
  await keeps(one, orange(source, [1, 4]));
  await makes(two, 11, { skin: ONE });
  ok(await one.drafts.discard(ID));
  ok(await two.skins.remove(ID, TWO));
  assert.deepEqual([skinsIn(w), w.drafts().size], [['1 11'], 0]);
  ok(await one.drafts.undoDiscard(ID));
  await settle();
  const back = ok(await one.drafts.open(ID));
  assert.equal(back.from, 'draft');
  assert.deepEqual(await uses(one, back.source), { id: ID, became: 'kept' });
  assert.deepEqual([skinsIn(w), colorAt(w, ONE, [1, 4]), await listed(one)], [['1 11'], ORANGE, ['2 20']]);
});

both('What it wears stays chosen while the skin is away and its drawing is used', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), two = await w.open();
  ok(await one.skins.wear(ID, ONE));
  await settle();
  assert.equal(one.chosen(ID), ONE);
  ok(await one.skins.remove(ID, ONE));
  await used(two, orange(ok(await two.drafts.open(ID)).source, [1, 4]));
  ok(await brings(two, ONE));
  await settle();
  assert.equal(one.chosen(ID), ONE);
  assert.equal((await one.skins.list(ID)).skins[0].worn, true);
});

// ---------- deleted and brought back ----------
both('Two skins with the same name, deleted one after the other: both are in the list, and each comes back as it was, in its place', async kind => {
  const start = addSkin(addSkin(addSkin(small(), tinted(small(), 10, ONE)), tinted(small(), 20, TWO)), tinted(small(), 0, THREE, { does: rich })), { w, one } = await worldWith(kind, start), before = [ONE, TWO, THREE].map(id => seen(w, id));
  for (const id of [ONE, THREE]) ok(await one.skins.remove(ID, id));
  assert.deepEqual((await rowsOf(one)).map(({ id, name }) => [id, name]), [[THREE, 'Sunset'], [ONE, 'Sunset']]);
  const later = await w.restart();
  for (const id of [ONE, THREE]) ok(await brings(later, id));
  assert.deepEqual(companionIn(w).source.skins.map(({ id }) => id), [ONE, TWO, THREE]);
  assert.deepEqual([ONE, TWO, THREE].map(id => seen(w, id)), before);
  assert.deepEqual(await rowsOf(later), []);
});

both('Deleted, brought back, colored anew and deleted again: the list has it as it was both times, and either can come back', async kind => {
  for (const wanted of [10, 11]) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), { rev } = ok(await one.skins.remove(ID, ONE));
    ok(await one.skins.restore(ID, ONE, rev));
    await makes(one, 11, { skin: ONE });
    ok(await one.skins.remove(ID, ONE));
    assert.deepEqual((await listed(one)).toSorted(), ['1 10', '1 11']);
    const later = await w.restart();
    ok(await brings(later, ONE, wanted));
    assert.deepEqual([skinsIn(w), await listed(later), colorAt(w, ONE, [0, 0])], [[`1 ${wanted}`], [], hex(wanted)]);
    ok(await later.skins.remove(ID, ONE));
    assert.deepEqual((await listed(later)).toSorted(), ['1 10', '1 11']);
  }
});

both('Each Undo of a deleted skin brings back what that one took', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), first = ok(await one.skins.remove(ID, ONE));
  ok(await one.skins.restore(ID, ONE, first.rev));
  await makes(one, 11, { skin: ONE });
  const second = ok(await one.skins.remove(ID, ONE));
  ok(await one.skins.restore(ID, ONE, second.rev));
  assert.deepEqual(skinsIn(w), ['1 11']);
  // It's there: an Undo once more puts no second one there, and takes nothing away.
  await one.skins.restore(ID, ONE, second.rev);
  await one.skins.restore(ID, ONE, first.rev);
  assert.deepEqual(skinsIn(w), ['1 11']);
});

both('A copied companion has skins with the same ids: each deleted one comes back to its own', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), { id: copy } = ok(await one.made.takeIn(w.made().get(ID), { how: 'both' }));
  assert.ok(copy && copy !== ID);
  await makes(one, 77, { id: copy, skin: ONE });
  assert.deepEqual([skinsIn(w), skinsIn(w, copy)], [['1 10'], ['1 77']]);
  for (const id of [ID, copy]) ok(await one.skins.remove(id, ONE));
  assert.deepEqual([await listed(one, ID), await listed(one, copy)], [['1 10'], ['1 77']]);
  const later = await w.restart();
  ok(await later.drafts.restoreDeleted((await rowsOf(later)).find(row => row.for === copy)));
  assert.deepEqual([skinsIn(w), skinsIn(w, copy), await listed(later), await listed(later, copy)], [[], ['1 77'], ['1 10'], []]);
  ok(await brings(later, ONE));
  assert.deepEqual([skinsIn(w), skinsIn(w, copy)], [['1 10'], ['1 77']]);
});

both('Deleted in the companion and in its copy: Undo brings each back to its own, whichever was deleted last', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), { id: copy } = ok(await one.made.takeIn(w.made().get(ID), { how: 'both' }));
  await makes(one, 77, { id: copy, skin: ONE });
  const first = ok(await one.skins.remove(ID, ONE)), second = ok(await one.skins.remove(copy, ONE));
  ok(await one.skins.restore(ID, ONE, first.rev));
  assert.deepEqual([skinsIn(w), skinsIn(w, copy)], [['1 10'], []]);
  ok(await one.skins.restore(copy, ONE, second.rev));
  assert.deepEqual([skinsIn(w), skinsIn(w, copy)], [['1 10'], ['1 77']]);
});

both('A skin is deleted while it is colored in the copy, too: the copy keeps its own, and it’s still the same one', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), { id: copy } = ok(await one.made.takeIn(w.made().get(ID), { how: 'both' })), work = await editing(one, { id: copy, skin: ONE });
  ok(await one.skins.remove(ID, ONE));
  const answer = ok(await one.skins.use(copy, work.id, { skin: work.skin(inColor(77)), name: 'Sunset' }));
  assert.deepEqual([answer.became, answer.id, skinsIn(w), skinsIn(w, copy)], ['kept', ONE, [], ['1 77']]);
});

both('Unfinished changes to the same skin of a companion and of its copy stay with the one they are for', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), { id: copy } = ok(await one.made.takeIn(w.made().get(ID), { how: 'both' })), colored = [[ID, 11], [copy, 77]];
  for (const [id, n] of colored) { const work = await editing(one, { id, skin: ONE }); ok(await sent(one, one.skins.keep(id, work.id, work.skin(inColor(n)), 'Sunset'))); }
  ok(await one.skins.remove(copy, ONE));
  const later = await w.restart(), mine = ok(await later.skins.open(ID, { skin: ONE }));
  assert.deepEqual([mine.from, shade(mine.editor.skin)], ['draft', 11]);
  ok(await later.drafts.restoreDeleted((await rowsOf(later)).find(row => row.for === copy)));
  const theirs = ok(await later.skins.open(copy, { skin: ONE }));
  assert.deepEqual([theirs.from, shade(theirs.editor.skin), skinsIn(w), skinsIn(w, copy)], ['draft', 77, ['1 10'], ['1 10']]);
});

both('A skin was deleted, then its companion: the skin is listed and waits, and once the companion is back it comes back into it', async kind => {
  const { w, one } = await worldWith(kind, withRich()), before = seen(w, ONE);
  ok(await one.skins.remove(ID, ONE));
  ok(await one.drafts.remove(ID));
  assert.equal(one.skins.canHave(ID), false);
  const waiting = async window => (await rowsOf(window)).map(({ id, waits }) => [id, waits]);
  assert.deepEqual(await waiting(one), [[ONE, 'first']]);
  const later = await w.restart(), { rows } = await later.drafts.deleted();
  assert.deepEqual(await waiting(later), [[ONE, 'first']]);
  assert.equal(code(await later.drafts.restoreDeleted(rows.find(row => row.kind))), 'gone');
  assert.equal(w.made().size, 0, 'nothing is written for it');
  ok(await later.drafts.restoreDeleted(rows.find(row => !row.kind)));
  await settle();
  assert.equal(later.skins.canHave(ID), true);
  assert.deepEqual(await waiting(later), [[ONE, undefined]]);
  ok(await brings(later, ONE));
  assert.deepEqual(seen(w, ONE), before);
});

both('The companion was deleted with a skin in it and comes back with it: what the list had of that skin from before is no second one', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), { rev } = ok(await one.skins.remove(ID, ONE));
  ok(await one.skins.restore(ID, ONE, rev));
  ok(await one.drafts.remove(ID));
  const later = await w.restart(), { rows } = await later.drafts.deleted();
  assert.deepEqual(rows.map(({ id, kind }) => [id, kind === 'companion-skin']), [[ID, false]]);
  ok(await later.drafts.restoreDeleted(rows[0]));
  assert.deepEqual([skinsIn(w), await listed(later)], [['1 10'], []]);
});

both('Twelve skins are the most: a deleted one stays in the list, whole, until there is a place', async kind => {
  const { w, one } = await worldWith(kind, withRich()), before = seen(w, ONE);
  ok(await one.skins.remove(ID, ONE));
  for (let n = 2; n <= 13; n++) await makes(one, n, { name: `Skin ${n}` });
  assert.equal(companionIn(w).source.skins.length, 12);
  const file = w.made().get(ID);
  assert.equal(code(await brings(one, ONE)), 'too-many');
  assert.equal(w.made().get(ID), file);
  const { id: last } = companionIn(w).source.skins[5], later = await w.restart();
  ok(await later.skins.remove(ID, last));
  ok(await brings(later, ONE));
  assert.deepEqual(seen(w, ONE), before);
  assert.equal(code(await brings(later, last)), 'too-many');
  assert.ok(await rowOf(later, last, 7));
});

both('A thirteenth skin that somebody colors is refused, and what they colored stays there unfinished', async kind => {
  const { w, one } = await worldWith(kind, several(...Array.from({ length: 11 }, (_, i) => [skinId(i + 1), i + 1]))), two = await w.open(), mine = await editing(one), skin = mine.skin(inColor(500));
  ok(await sent(one, one.skins.keep(ID, mine.id, skin, 'Mine')));
  await makes(two, 12);
  const file = w.made().get(ID), answer = await one.skins.use(ID, mine.id, { skin, name: 'Mine' });
  assert.ok(answer.refused?.text);
  assert.equal(w.made().get(ID), file);
  const later = await w.restart(), { drafts } = await later.skins.list(ID);
  assert.deepEqual(drafts.map(({ name }) => name), ['Mine']);
  ok(await later.skins.remove(ID, ONE));
  const { id, editor } = ok(await later.skins.open(ID, { skin: drafts[0].id }));
  assert.equal(shade(editor.skin), 500);
  assert.equal(ok(await later.skins.use(ID, id, { skin: editor.skin, name: 'Mine' })).became, 'kept');
});

both('There is no room in the companion’s file any more: the deleted skin stays in the list, and comes back once there is', async kind => {
  const { w, one } = await worldWith(kind, [TWO, THREE].reduce((now, id) => addSkin(now, filler(95000, id)), withRich())), before = seen(w, ONE);
  ok(await one.skins.remove(ID, ONE));
  // Another skin fills what is left.
  const work = await editing(one), hasPlace = size => hasRoom(addSkin(sourceIn(w), filler(size, work.id)), NAME);
  let least = 1000, most = 100000;
  while (most - least > 300) { const size = Math.round((least + most) / 2); if (hasPlace(size)) least = size; else most = size; }
  assert.ok(most < 100000);
  ok(await one.skins.use(ID, work.id, { skin: filler(least, work.id), name: 'Filler' }));
  const file = w.made().get(ID);
  assert.equal(code(await brings(one, ONE)), 'too-big');
  assert.equal(w.made().get(ID), file);
  assert.ok(await rowOf(one, ONE));
  ok(await one.skins.remove(ID, TWO));
  ok(await brings(one, ONE));
  assert.deepEqual(seen(w, ONE), before);
});

test('No room to keep a deleted skin, with as many files as there can be: it isn’t deleted and nothing has changed; for good it goes all the same (preview)', async () => {
  const { w, one } = await worldWith('preview', several([ONE, 10])), text = w.made().get(ID), other = tinted(small(), 1, ONE);
  for (let n = 1; n < LIMITS.count; n++) await one.host.save(skinId(1000 + n), JSON.stringify({ format: 'companion-skin', version: 1, for: 'bit', skin: { ...other, id: skinId(1000 + n) } }), 0);
  assert.equal(w.made().size, LIMITS.count);
  assert.equal(code(await one.skins.remove(ID, ONE)), 'no-undo');
  assert.deepEqual([w.made().get(ID), w.made().size, await rowsOf(one)], [text, LIMITS.count, []]);
  assert.deepEqual(ok(await one.skins.removeForGood(ID, ONE)), { id: ONE });
  assert.deepEqual([skinsIn(w), await rowsOf(one)], [[], []]);
  const later = await w.restart();
  assert.deepEqual([skinsIn(w), await rowsOf(later), w.made().size], [[], [], LIMITS.count]);
});

both('The host says there is no room for the file of a deleted skin: nothing changes, and for good it goes without a row in the list', async kind => {
  for (const why of ['too-many', 'too-much']) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), text = w.made().get(ID);
    one.hook = (go, name, [id]) => { if (name === 'made.save' && id !== ID) throw Object.assign(new Error(why), { code: why }); return go(); };
    assert.equal(code(await one.skins.remove(ID, ONE)), 'no-undo', why);
    assert.deepEqual([w.made().get(ID), w.made().size], [text, 1]);
    assert.deepEqual(ok(await one.skins.removeForGood(ID, ONE)), { id: ONE });
    assert.deepEqual([skinsIn(w), await rowsOf(await w.restart())], [[], []]);
  }
});

both('A skin comes back behind the nearest of those that stood before it that is still there', async kind => {
  const all = [ONE, TWO, THREE, FOUR], { w, one } = await worldWith(kind, several(...all.map((id, i) => [id, i + 1]))), order = () => (sourceIn(w).skins ?? []).map(({ id }) => id);
  for (const id of [THREE, TWO]) ok(await one.skins.remove(ID, id));
  ok(await brings(one, THREE));
  assert.deepEqual(order(), [ONE, THREE, FOUR]);
  ok(await brings(one, TWO));
  assert.deepEqual(order(), all);
  for (const id of all) ok(await one.skins.remove(ID, id));
  assert.deepEqual(order(), []);
  // One after the other, the last one that was deleted first, as they are in the list.
  for (const { id } of await rowsOf(one)) ok(await brings(one, id));
  assert.deepEqual(order(), all);
});

both('A new skin is used, colored on, deleted and used again: it becomes one of its own, and the deleted one can still come back', async kind => {
  for (const kept of [false, true]) {
    const { w, one } = await worldWith(kind), work = await editing(one), use = n => one.skins.use(ID, work.id, { skin: work.skin(inColor(n)), name: 'Sunset' });
    assert.equal(ok(await use(10)).became, 'kept');
    if (kept) ok(await sent(one, one.skins.keep(ID, work.id, work.skin(inColor(11)), 'Sunset')));
    ok(await one.skins.remove(ID, work.id));
    const answer = ok(await use(12));
    assert.equal(answer.became, 'as-new');
    assert.notEqual(answer.id, work.id);
    ok(await brings(one, work.id, 10));
    assert.deepEqual((sourceIn(w).skins ?? []).map(skin => [skin.id, shade(skin)]).toSorted(), [[work.id, 10], [answer.id, 12]].toSorted());
  }
});

both('Deleted while it is being colored: what is colored goes on as a skin of its own, and the old one can still come back', async kind => {
  for (const way of ['used', 'kept and used', 'kept, a start, and used']) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), work = await editing(one, { skin: ONE }), skin = work.skin(inColor(11));
    ok(await one.skins.remove(ID, ONE));
    let window = one, its = work.id;
    if (way !== 'used') its = ok(await sent(one, one.skins.keep(ID, its, skin, 'Sunset'))).id;
    if (way === 'kept, a start, and used') { window = await w.restart(); ok(await window.skins.open(ID, { skin: its })); }
    const answer = ok(await window.skins.use(ID, its, { skin: { ...skin, id: its }, name: 'Sunset' }));
    assert.equal(answer.became, 'as-new', way);
    assert.notEqual(answer.id, ONE);
    ok(await brings(window, ONE));
    assert.deepEqual(sourceIn(w).skins.map(skin => [skin.id, shade(skin)]).toSorted(([, a], [, b]) => a - b), [[ONE, 10], [answer.id, 11]], way);
  }
});

both('Colored on after it was deleted, and then it is brought back: the changes are its own again, or a skin beside it', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), work = await editing(one, { skin: ONE }), skin = work.skin(inColor(11)), { rev } = ok(await one.skins.remove(ID, ONE));
  const { id } = ok(await sent(one, one.skins.keep(ID, ONE, skin, 'Sunset')));
  ok(await one.skins.restore(ID, ONE, rev));
  assert.deepEqual(skinsIn(w), ['1 10']);
  const { editor, id: its } = ok(await one.skins.open(ID, { skin: id }));
  assert.equal(shade(editor.skin), 11);
  const answer = ok(await one.skins.use(ID, its, { skin: editor.skin, name: 'Sunset' })), now = sourceIn(w).skins.map(skin => [skin.id, shade(skin)]);
  assert.deepEqual(now, answer.became === 'kept' ? [[ONE, 11]] : [[ONE, 10], [answer.id, 11]]);
});

both('A skin with unfinished changes is deleted: both come back, with its Undo and after a start', async kind => {
  for (const way of ['Undo', 'a start']) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), work = await editing(one, { skin: ONE });
    ok(await sent(one, one.skins.keep(ID, work.id, work.skin(inColor(11)), 'Sunset')));
    const { rev } = ok(await one.skins.remove(ID, ONE));
    assert.deepEqual([skinsIn(w), w.drafts().size], [[], 0]);
    const window = way === 'Undo' ? one : await w.restart();
    ok(way === 'Undo' ? await one.skins.restore(ID, ONE, rev) : await brings(window, ONE));
    assert.deepEqual(skinsIn(w), ['1 10'], way);
    const { from, editor } = ok(await window.skins.open(ID, { skin: ONE }));
    assert.deepEqual([from, shade(editor.skin)], ['draft', 11], way);
  }
});

both('The skins that came with one that was never used: they are there after it was discarded, brought back and used, and can be deleted then', async kind => {
  const { w, one } = await worldWith(kind, withRich(), { isNew: true }), { w: other } = await worldWith(kind, withRich());
  ok(await one.drafts.discard(ID));
  await settle();
  assert.equal(w.drafts().size, 0);
  ok(await one.drafts.undoDiscard(ID));
  await settle();
  const { source, name } = ok(await one.drafts.open(ID));
  assert.equal(ok(await uses(one, source, { name })).became, 'kept');
  assert.deepEqual([seen(w, ONE), sourceIn(w).skins.length], [seen(other, ONE), 1]);
  ok(await one.skins.remove(ID, ONE));
  assert.deepEqual(sourceIn(w).skins ?? [], []);
  ok(await brings(one, ONE));
  assert.deepEqual([seen(w, ONE), sourceIn(w).skins.length], [seen(other, ONE), 1]);
});

// ---------- under a new id ----------
both('What goes on as a new companion can be opened as soon as it’s in a list, before the answer, and has all that was colored until then', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10])), two = await w.open(), mine = ok(await one.drafts.open(ID)), used1 = orange(mine.source, [2, 4]);
  await used(two, paint(ok(await two.drafts.open(ID)).source, 'front', [[1, 4]], '#00ff7f'));
  await sent(one, one.drafts.keep(ID, used1, mine.name));
  // Every write waits from here on, and is let go one at a time.
  const waiting = [], early = new Map();
  one.hook = (does, name) => (/\.(save|remove)$/.test(name) ? new Promise(resolve => { waiting.push(resolve); }).then(does) : does());
  let answer = null, last = used1;
  void uses(one, used1).then(got => { answer = got; });
  for (let i = 0; !answer && i < 40; i++) {
    await settle(20);
    for (const { id } of one.drafts.all()) if (id !== ID && !early.has(id)) early.set(id, one.drafts.open(id));
    // (Something more is colored while it's on its way.)
    if (i === 0) void one.drafts.keep(ID, last = orange(last, [3, 0]), mine.name);
    waiting.shift()?.();
  }
  one.hook = null;
  assert.equal(ok(answer).became, 'as-new');
  await one.drafts.flush();
  assert.ok(early.size <= 1);
  for (const [id, opened] of early) { assert.equal(id, answer.id); assert.equal(ok(await opened).source.colors[ok(await opened).source.front.art[4][2]], ORANGE); }
  const { source } = ok(await one.drafts.open(answer.id));
  assert.deepEqual([source.front.art, source.skins?.map(shade)], [last.front.art, [10]]);
  assert.equal(ok(await uses(one, source, { id: answer.id, name: 'Second' })).became, 'kept');
  assert.deepEqual([colorAt(w, 'original', [2, 4], answer.id), colorAt(w, 'original', [3, 0], answer.id), colorAt(w, ONE, [0, 1], answer.id), colorAt(w, 'original', [1, 4])], [ORANGE, ORANGE, hex(10), '#00ff7f']);
});

// ---------- files from before, and files somebody changed ----------
async function fileWith(kind, source, design = designOf(source)) {
  const w = world(kind), one = await w.open();
  await one.host.save(ID, writeMade({ design: { id: ID, ...design }, source }), 0);
  await settle();
  return { w, one };
}

both('A companion whose file was built another way than today: a changed skin leaves all of the rest alone', async kind => {
  const source = addSkin(withRich(), tinted(small(), 20, TWO)), built = designOf(source), art = built.body.art.map((row, r) => (r === 0 ? `B${row.slice(1)}` : row)), { w, one } = await fileWith(kind, source, { ...built, body: { ...built.body, art } }), before = JSON.parse(w.made().get(ID));
  await makes(one, 21, { skin: TWO });
  const { design, source: now } = JSON.parse(w.made().get(ID));
  assert.deepEqual([design.body, design.skins[ONE], now.skins[0]], [before.design.body, before.design.skins[ONE], before.source.skins[0]]);
  assert.deepEqual([shade(now.skins[1]), colorAt(w, TWO, [2, 0])], [21, hex(21)]);
});

both('A skin that is changed changes nothing else in its companion’s file', async kind => {
  const start = addSkin(addSkin(withAnimation(withRich(), 'walk', 3), tinted(small(), 50, TWO)), tinted(small(), 51, THREE)), { w, one } = await worldWith(kind, start);
  // (`built` is the mark of all of the design, that skin too: tools/as-built.test.mjs has it.)
  const rest = () => { const { design, source, built, ...file } = JSON.parse(w.made().get(ID)); assert.ok(built); delete design.skins[TWO]; return { ...file, design, source: { ...source, skins: source.skins.filter(({ id }) => id !== TWO) } }; };
  const before = rest();
  await makes(one, 60, { skin: TWO }); assert.deepEqual(rest(), before);
  ok(await one.skins.rename(ID, TWO, 'Moss')); assert.deepEqual(rest(), before);
  const { rev } = ok(await one.skins.remove(ID, TWO)); assert.deepEqual(rest(), before);
  ok(await one.skins.restore(ID, TWO, rev)); assert.deepEqual(rest(), before);
  const its = sourceIn(w).skins[1];
  assert.deepEqual([its.id, shade(its), its.name], [TWO, 60, 'Moss']);
});

both('A draft from the version before, with the mark of the drawing and its skins, fits its companion and is used', async kind => {
  for (const meanwhile of ['nothing', 'a start']) {
    const { w, one } = await worldWith(kind, withRich()), now = sourceIn(w);
    await one.host.drafts.save(ID, writeDraft({ name: null, was: markOf(now), source: orange(now, [1, 4]) }), 0);
    await settle();
    const window = meanwhile === 'nothing' ? one : await w.restart(), { source, from } = ok(await window.drafts.open(ID));
    assert.equal(from, 'draft');
    assert.deepEqual(await uses(window, source), { id: ID, became: 'kept' }, meanwhile);
    assert.deepEqual([sourceIn(w).skins.length, colorAt(w, 'original', [1, 4])], [1, ORANGE]);
  }
});

both('A draft from the version before, and a skin that is colored before it is used: nothing of either is lost', async kind => {
  const { w, one } = await worldWith(kind, withRich()), now = sourceIn(w);
  await one.host.drafts.save(ID, writeDraft({ name: null, was: markOf(now), source: orange(now, [1, 4]) }), 0);
  const window = await w.restart(), { id: second } = await makes(window, 20, { name: 'Moss' }), { source } = ok(await window.drafts.open(ID)), answer = ok(await uses(window, source));
  assert.ok(['kept', 'as-new'].includes(answer.became));
  assert.deepEqual([companionIn(w).source.skins.map(({ id }) => id), colorAt(w, 'original', [1, 4], answer.id)], [[ONE, second], ORANGE]);
});

both('A draft from the version before that has other skins than its companion changes none of them', async kind => {
  for (const [what, says] of Object.entries(OLD)) {
    const { w, one } = await worldWith(kind, several([ONE, 10])), now = sourceIn(w);
    await one.host.drafts.save(ID, writeDraft({ name: null, was: markOf(now), source: says(orange(now, [1, 4])) }), 0);
    const later = await w.restart(), { source } = ok(await later.drafts.open(ID)), answer = ok(await uses(later, source));
    assert.deepEqual([answer.became, skinsIn(w), colorAt(w, 'original', [1, 4])], ['kept', ['1 10'], ORANGE], what);
  }
});

const glittering = (source, design = designOf(source)) => ({ ...design, skins: { ...design.skins, [FOUR]: { ...Object.values(design.skins)[0], label: 'Glitter' } } });
both('A skin that only the finished companion has: what is colored becomes a companion of its own, and the old file stays as it is to the byte', async kind => {
  const { w, one } = await fileWith(kind, withRich(), glittering(withRich())), text = w.made().get(ID), it = ok(await one.drafts.open(ID)), next = orange(it.source, [1, 4]);
  // Used without a change: nothing is written.
  assert.equal(ok(await uses(one, it.source)).became, 'kept');
  assert.equal(w.made().get(ID), text);
  await sent(one, one.drafts.keep(ID, next, it.name));
  const answer = ok(await uses(one, next));
  assert.equal(answer.became, 'as-new');
  assert.match(answer.text, /Pebble.*Glitter/);
  assert.equal(w.made().get(ID), text);
  assert.deepEqual([colorAt(w, 'original', [1, 4], answer.id), colorAt(w, ONE, [2, 1], answer.id)], [ORANGE, '#ffd700']);
  const again = ok(await one.drafts.open(answer.id));
  assert.equal(ok(await uses(one, orange(again.source, [2, 4]), { id: answer.id, name: again.name })).became, 'kept');
});

both('An animation that only the finished companion has: the same', async kind => {
  const source = withRich(), more = withAnimation(source, 'sleep', 1), { w, one } = await fileWith(kind, source, { ...designOf(more) }), text = w.made().get(ID), it = ok(await one.drafts.open(ID)), next = orange(it.source, [1, 4]);
  assert.equal(ok(await uses(one, it.source)).became, 'kept');
  assert.equal(w.made().get(ID), text);
  const answer = ok(await uses(one, next));
  assert.equal(answer.became, 'as-new');
  assert.match(answer.text, /Pebble.*Animation 1/);
  assert.equal(w.made().get(ID), text);
});

both('A skin that only the finished companion has is still there after its other skins were made, changed, renamed, deleted and brought back', async kind => {
  const { w, one } = await fileWith(kind, withRich(), glittering(withRich())), glitter = () => JSON.parse(w.made().get(ID)).design.skins[FOUR], before = glitter();
  assert.ok(before);
  await makes(one, 20, { name: 'Moss' }); assert.deepEqual(glitter(), before);
  await makes(one, 11, { skin: ONE }); assert.deepEqual(glitter(), before);
  ok(await one.skins.rename(ID, ONE, 'Dusk')); assert.deepEqual(glitter(), before);
  const { rev } = ok(await one.skins.remove(ID, ONE)); assert.deepEqual(glitter(), before);
  ok(await one.skins.restore(ID, ONE, rev)); assert.deepEqual(glitter(), before);
  ok(await one.skins.remove(ID, ONE));
  ok(await brings(await w.restart(), ONE)); assert.deepEqual(glitter(), before);
});

both('Only another name for a companion with a skin that only it has: the name changes and nothing else', async kind => {
  const { w, one } = await fileWith(kind, withRich(), glittering(withRich())), { design: { name, ...design }, ...file } = JSON.parse(w.made().get(ID)), { source } = ok(await one.drafts.open(ID));
  await keeps(one, source, { name: 'Boulder' });
  assert.equal(ok(await uses(one, source, { name: 'Boulder' })).became, 'kept');
  const { design: { name: now, ...left }, ...rest } = JSON.parse(w.made().get(ID));
  assert.deepEqual([now, left, rest], ['Boulder', design, file]);
});

both('No room for one more companion: what was colored on one with a skin that only it has stays unfinished, and can be used later', async kind => {
  const { w, one } = await fileWith(kind, withRich(), glittering(withRich())), text = w.made().get(ID), it = ok(await one.drafts.open(ID)), next = orange(it.source, [1, 4]);
  await sent(one, one.drafts.keep(ID, next, it.name));
  one.hook = (go, name) => { if (name === 'made.save') throw Object.assign(new Error('too-many'), { code: 'too-many' }); return go(); };
  const answer = await uses(one, next);
  assert.ok(answer.refused?.text);
  assert.deepEqual([w.made().get(ID), w.made().size], [text, 1]);
  const later = await w.restart(), left = later.drafts.all();
  assert.deepEqual([left.length, readDraft([...w.drafts().values()][0]).source.front.art], [1, next.front.art]);
  const back = ok(await later.drafts.open(left[0].id)), kept = ok(await uses(later, back.source, { id: left[0].id, name: back.name ?? NAME }));
  assert.deepEqual([colorAt(w, 'original', [1, 4], kept.id), w.made().get(ID)], [ORANGE, text]);
});

both('Damaged files among the deleted ones, and ones for somebody who isn’t here, stop nobody', async kind => {
  const { w, one } = await worldWith(kind, addSkin(withRich(), tinted(small(), 20, TWO))), whole = JSON.parse(writeTaken({ for: ID, skin: tinted(small(), 30, THREE), after: [], colors: COLORS }));
  ok(await one.skins.remove(ID, TWO));
  const wrong = [{ ...whole, skin: null }, { ...whole, skin: { ...whole.skin, colors: { [A]: 'red' } } }, { ...whole, after: [1, {}] }, { ...whole, colors: 3 }, { ...whole, for: 'my-000000001234' }, { ...whole, colors: { xx: '#112233' } }, { ...whole, version: 7 }];
  for (const [i, file] of wrong.entries()) {
    const id = skinId(700 + i), { rev } = await one.host.save(id, JSON.stringify(file), 0);
    await one.host.remove(id, rev);
  }
  const later = await w.restart(), all = await rowsOf(later), rows = all.filter(row => row.for === ID), others = all.filter(row => row.for !== ID);
  assert.ok(rows.some(({ id }) => id === TWO));
  assert.deepEqual(others.map(row => [row.for, row.waits]), [['my-000000001234', 'gone']]);
  assert.equal(code(await later.drafts.restoreDeleted(others[0])), 'gone');
  for (const row of rows) { assert.ok(row.source?.skin); assert.equal(row.waits, undefined); await later.drafts.restoreDeleted(row); }
  assert.ok(skinsIn(w).includes('2 20'));
  assert.ok(companionIn(w).source.skins.every(({ colors }) => !Object.values(colors).includes('red')));
});

both('At a start only the files of deleted skins go: any other skin’s file for a companion somebody made stays where it is', async kind => {
  const { w, one } = await worldWith(kind, withRich()), skin = tinted(small(), 30, THREE), file = JSON.stringify({ format: 'companion-skin', version: 1, for: ID, skin }), text = w.made().get(ID);
  await one.host.save(skinId(701), file, 0);
  await one.host.save(skinId(702), writeTaken({ for: ID, skin, after: [ONE], colors: COLORS }), 0);
  await w.restart();
  await settle(60);
  assert.deepEqual([...w.made()].toSorted(([a], [b]) => (a < b ? -1 : 1)), [[skinId(701), file], [ID, text]].toSorted(([a], [b]) => (a < b ? -1 : 1)));
});

// ---------- whatever stops ----------
// What the companion (or its draft) and the list have of the skins that were there, "id n" each: never in neither, never in both.
async function whereItIs(w, window) {
  assert.deepEqual(leftIn(w), [], 'no file of a deleted skin is left');
  const [inside, list] = [skinsIn(w), await listed(window)];
  assert.equal(new Set([...inside, ...list].map(one => one.split(' ')[0])).size, new Set(inside.map(one => one.split(' ')[0])).size + new Set(list.map(one => one.split(' ')[0])).size, `in the companion ${inside}, in the list ${list}`);
  return { inside, list, all: [...inside, ...list].toSorted() };
}
// Does it once for each write it asks for, with that one going wrong, and then after(…): with what it was, the world, and the answer, null
// when there was none.
async function atEveryStop(begin, does, after) {
  let runs = 0;
  for (const how of ['refused', 'lost', 'never']) for (let at = 0; ; at++) {
    const { w, one, ...more } = await begin(), asked = stopAt(one, at, how);
    let answer = null;
    await quietly(async () => {
      void Promise.resolve(does(one, more)).then(got => { answer = got; });
      for (let i = 0; i < 4; i++) { void one.drafts.flush(); await settle(20); }
    });
    if (asked.length <= at) { assert.ok(at > 0, 'it writes something'); break; }
    runs++;
    await quietly(() => after({ w, one, how, answer, what: `${asked[at]}, number ${at}, ${how}`, ...more }));
  }
  assert.ok(runs >= 3);
}

both('A skin is deleted and any write goes wrong: after the next start it’s in its companion or in the list, whole, and all goes on', async kind => {
  for (const unfinished of [false, true]) await atEveryStop(async () => {
    const its = await worldWith(kind, several([ONE, 10], [TWO, 20]));
    if (unfinished) { const work = await editing(its.one, { skin: ONE }); ok(await sent(its.one, its.one.skins.keep(ID, work.id, work.skin(inColor(11)), 'Skin 10'))); }
    return its;
  }, one => one.skins.remove(ID, ONE), async ({ w, answer, how, what }) => {
    const later = await w.restart(), { inside, all } = await whereItIs(w, later);
    assert.deepEqual(all, ['1 10', '2 20'], what);
    if (answer) assert.equal(inside.includes('1 10'), !!answer.refused, what);
    if (how === 'refused') assert.ok(answer, what);
    // Whatever it was, it can be deleted and brought back now, with what was unfinished.
    if (inside.includes('1 10')) ok(await later.skins.remove(ID, ONE));
    assert.deepEqual((await whereItIs(w, later)).list, ['1 10'], what);
    ok(await brings(later, ONE));
    assert.deepEqual((await whereItIs(w, later)).inside, ['1 10', '2 20'], what);
    if (!unfinished) return;
    // (Where only that went before the end it has a row of its own.)
    const isThere = async () => shade(ok(await later.skins.open(ID, { skin: ONE })).editor.skin) === 11, row = (await later.drafts.deleted()).rows.find(row => shade(row.source?.skin) === 11);
    if (!await isThere()) { assert.ok(row, `${what}: what was unfinished is in the list`); ok(await later.drafts.restoreDeleted(row)); }
    const { drafts } = await later.skins.list(ID);
    assert.ok(await isThere() || drafts.some(({ skin }) => shade(skin) === 11), `${what}: what was unfinished comes back`);
  });
});

both('A skin is brought back and any write goes wrong: after the next start it’s in one place only, and comes back then', async kind => {
  for (const way of ['Undo', 'the list']) await atEveryStop(async () => {
    const its = await worldWith(kind, several([ONE, 10], [TWO, 20]));
    return { ...its, rev: ok(await its.one.skins.remove(ID, ONE)).rev };
  }, (one, { rev }) => (way === 'Undo' ? one.skins.restore(ID, ONE, rev) : brings(one, ONE)), async ({ w, answer, what }) => {
    const later = await w.restart(), { inside, all } = await whereItIs(w, later);
    assert.deepEqual(all, ['1 10', '2 20'], what);
    if (answer) assert.equal(inside.includes('1 10'), !answer.refused, what);
    if (!inside.includes('1 10')) ok(await brings(later, ONE));
    assert.deepEqual((await whereItIs(w, later)).inside, ['1 10', '2 20'], what);
  });
});

both('A skin is used or gets another name and any write goes wrong: what was colored is there after the next start, and so is every other skin', async kind => {
  await atEveryStop(async () => {
    const its = await worldWith(kind, several([ONE, 10], [TWO, 20])), work = await editing(its.one, { skin: ONE }), skin = work.skin(inColor(11));
    ok(await sent(its.one, its.one.skins.keep(ID, ONE, skin, 'Skin 10')));
    return { ...its, skin };
  }, (one, { skin }) => one.skins.use(ID, ONE, { skin, name: 'Skin 10' }), async ({ w, answer, what }) => {
    const later = await w.restart(), { inside, list } = await whereItIs(w, later);
    assert.deepEqual([inside.length, inside[1], list], [2, '2 20', []], what);
    if (answer && !answer.refused) assert.equal(inside[0], '1 11', what);
    assert.equal(shade(ok(await later.skins.open(ID, { skin: ONE })).editor.skin), 11, what);
  });
  await atEveryStop(() => worldWith(kind, several([ONE, 10], [TWO, 20])), one => one.skins.rename(ID, ONE, 'Dusk'), async ({ w, answer, what }) => {
    const later = await w.restart();
    assert.deepEqual((await whereItIs(w, later)).inside, ['1 10', '2 20'], what);
    const [{ name }] = sourceIn(w).skins;
    assert.ok(answer ? name === (answer.refused ? 'Skin 10' : 'Dusk') : ['Skin 10', 'Dusk'].includes(name), what);
  });
});

both('A drawing is used and any write goes wrong: after the next start all of it and all of its skins are there, none of them twice', async kind => {
  for (const isNew of [false, true]) await atEveryStop(async () => {
    const its = await worldWith(kind, several([ONE, 10], [TWO, 20]), { isNew }), { source } = ok(await its.one.drafts.open(ID)), next = orange(source, [1, 4]);
    await keeps(its.one, next);
    // (Changed while the drawing is open, so it doesn't know of it. One that was never used has the skins it came with.)
    if (!isNew) await makes(its.one, 21, { skin: TWO, name: 'Skin 20' });
    return { ...its, next, skins: ['1 10', isNew ? '2 20' : '2 21'] };
  }, (one, { next }) => uses(one, next), async ({ w, answer, what, skins }) => {
    const later = await w.restart();
    assert.deepEqual((await whereItIs(w, later)).inside, skins, what);
    const { source, name } = ok(await later.drafts.open(ID)), at = source.front.art[4][1];
    assert.equal(source.colors[at], ORANGE, what);
    if (answer && !answer.refused) assert.deepEqual([answer.became, w.made().has(ID)], ['kept', true], what);
    const { id, became } = ok(await uses(later, source, { name: name ?? NAME }));
    assert.deepEqual([id, became], [ID, 'kept'], what);
    assert.deepEqual([w.made().size, w.drafts().size, skinsIn(w), colorAt(w, 'original', [1, 4])], [1, 0, skins, ORANGE], what);
  });
});

both('One window waits forever for its answer: in the other one all goes on, and nothing is lost', async kind => {
  for (const how of ['lost', 'never']) for (const at of [0, 1, 2]) {
    const { w, one } = await worldWith(kind, several([ONE, 10], [TWO, 20])), two = await w.open();
    stopAt(one, at, how);
    void one.skins.remove(ID, ONE);
    await settle(40);
    const what = `${how}, ${at}`, { source } = ok(await two.drafts.open(ID));
    assert.deepEqual([...skinsIn(w), ...await listed(two)].toSorted(), ['1 10', '2 20'], what);
    await used(two, orange(source, [1, 4]));
    await makes(two, 21, { skin: TWO });
    if (skinsIn(w).includes('1 10')) ok(await two.skins.remove(ID, ONE));
    ok(await brings(two, ONE));
    assert.deepEqual([skinsIn(w).toSorted(), colorAt(w, ONE, [0, 0]), colorAt(w, 'original', [1, 4])], [['1 10', '2 21'], hex(10), ORANGE], what);
    const later = await w.restart();
    assert.deepEqual((await whereItIs(w, later)).inside.toSorted(), ['1 10', '2 21'], what);
  }
});

both('The same skin is deleted in two windows at once, and brought back in both: it’s there once', async kind => {
  const { w, one } = await worldWith(kind, several([ONE, 10], [TWO, 20])), two = await w.open();
  const gone = await Promise.all([one, two].map(window => window.skins.remove(ID, ONE)));
  assert.ok(gone.some(({ refused }) => !refused));
  await settle(40);
  assert.deepEqual([skinsIn(w), [...new Set(await listed(one))]], [['2 20'], ['1 10']]);
  await Promise.all([one, two].map(async window => window.drafts.restoreDeleted(await rowOf(window, ONE))));
  await settle(40);
  assert.deepEqual([skinsIn(w), await listed(two)], [['1 10', '2 20'], []]);
  assert.deepEqual((await whereItIs(w, await w.restart())).inside, ['1 10', '2 20']);
});
