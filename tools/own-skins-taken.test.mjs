// What comes back of a skin's unfinished changes that were discarded or went with their skin, and for which Undo: one skin can
// have several of them at the same time, and each has a draft of its own. In the preview and in the desktop app, which keep what
// was deleted in ways of their own. (The same of drawings: tools/drafts-taken.test.mjs.)
//   node --test tools/own-skins-taken.test.mjs
import { colored, inDraft, inSkin, settle, which } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { readKept, skinWork, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself: `flush` does that)
const BIT = 'bit', A = 'my-000000000001', AS_NEW = STRINGS['made.draft.backAsNew'], BESIDE = STRINGS['made.draft.backBeside'];
const file = (n, name = 'Sunset') => writeSkin({ for: BIT, skin: colored(n, A, name) });

// ---------- the two hosts ----------
// The same steps in both, or in one of them. The skin is there from the start, with the color 1.
function both(name, run, kinds = ['preview', 'app']) {
  for (const kind of kinds) test(`${name} (${kind})`, async t => {
    const w = world(kind);
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await quietly(async () => {
      const window = await w.open();
      await window.made.takeIn(file(1));
      await settle();
      await run(w, window);
    });
  });
}
// Opened and colored. saved: false: the host refuses it, so only this window has it.
async function color(w, window, n, { saved = true } = {}) {
  assert.equal((await window.skins.open(BIT, { skin: A })).refused, undefined);
  if (!saved) w.refuse.add('drafts.save');
  window.skins.keep(BIT, A, colored(n, A), 'Sunset');
  await window.skins.flush();
  w.refuse.delete('drafts.save');
  await settle();
}
// Somebody else writes over whatever is there under this id. (A host's list can be as old as the page, so its number comes with the refusal.)
const writeOver = (part, id, text) => part.save(id, text, 0).catch(({ now }) => part.save(id, text, now.rev));
const colors = w => [...w.drafts().values()].map(inDraft).sort((a, b) => a - b);
// What is unfinished once everything is sent: "7" as the changes of the skin, "+5" as a skin of its own.
async function there(w, window) {
  await window.skins.flush();
  await settle();
  const { skins, drafts } = window.skins.list(BIT), others = drafts.filter(({ id }) => id !== A).map(({ skin }) => which(skin)), its = colors(w).filter(n => !others.includes(n));
  assert.equal(its.length, skins.some(({ id, draft }) => id === A && draft) || drafts.some(({ id }) => id === A) ? 1 : 0, `${colors(w)} are kept, and the list has ${others} beside the skin`);
  return [...its, ...others.sort((a, b) => a - b).map(n => `+${n}`)].join(' ');
}
const isThere = w => w.made().has(A);
const rows = async window => (await window.drafts.deleted()).rows.filter(({ kind }) => kind === 'companion-skin'), inRow = ({ draft }) => (draft ? which(draft.source.skin) : null);
const itsRow = async window => (await rows(window)).find(({ rev }) => rev !== null), rowOf = async (window, n) => (await rows(window)).find(row => row.rev === null && inRow(row) === n);
const discard = async window => assert.deepEqual(await window.skins.discard(BIT, A), { id: A });
const remove = async window => { const gone = await window.skins.remove(BIT, A); await settle(); return gone; };
// A skin comes back in two ways: with its Undo, or with its row in the list.
const WAYS = [['its Undo', (window, { rev }) => window.skins.restore(BIT, A, rev)], ['its row', async window => window.drafts.restoreDeleted(await itsRow(window))]];

// ---------- discarded ones, and one that only this window has, which went with its skin ----------
async function fiveAndSeven(w, window) {
  await color(w, window, 5);
  await discard(window);
  await color(w, window, 7, { saved: false });
  const gone = await remove(window);
  assert.deepEqual([gone.id, isThere(w)], [A, false]);
  return gone;
}
for (const [way, back] of WAYS) {
  both(`changes only this window has come back with their skin, by ${way}, and those that were discarded before stay where they are`, async (w, window) => {
    const gone = await fiveAndSeven(w, window);
    w.refuse.add('drafts.save');
    assert.equal((await back(window, gone)).id, A);
    assert.deepEqual([window.skins.unsent(), colors(w), !!await rowOf(window, 5), isThere(w)], [[], [7], true, true]);   // (they were kept before they went)
    w.refuse.clear();
    assert.equal(await there(w, window), '7');
    const { id, ...answer } = await window.skins.undoDiscard(BIT, A);
    assert.deepEqual([answer, id === A], [{ became: 'as-new', from: A, text: AS_NEW }, false]);
    assert.equal(await there(w, window), '7 +5');
  });

  both(`the same, by ${way}, when the discarded ones came back by their row and were discarded again`, async (w, window) => {
    const gone = await fiveAndSeven(w, window);
    assert.deepEqual(await window.drafts.restoreDeleted(await rowOf(window, 5)), { id: A });
    await discard(window);
    assert.deepEqual(await back(window, gone), { id: A });
    assert.equal(await there(w, window), '7');
  });

  both(`the same, by ${way}, when the discarded ones came back by their row and are still there: the later ones are a skin of their own`, async (w, window) => {
    const gone = await fiveAndSeven(w, window);
    assert.deepEqual(await window.drafts.restoreDeleted(await rowOf(window, 5)), { id: A });
    const { id, beside } = await back(window, gone);
    assert.deepEqual([id, beside.from, beside.text, beside.id === A], [A, A, BESIDE, false]);
    assert.equal(await there(w, window), '5 +7');
    assert.equal(which((await window.skins.open(BIT, { skin: beside.id })).editor.skin), 7, 'the answer says under which id');
  });

  both(`the same, by ${way}, when the discarded ones came back by their row and were used`, async (w, window) => {
    const gone = await fiveAndSeven(w, window);
    await window.drafts.restoreDeleted(await rowOf(window, 5));
    await window.skins.open(BIT, { skin: A });
    const { id } = await window.skins.use(BIT, A, { skin: colored(5, A), name: 'Five' });
    assert.notEqual(id, A, 'its skin is deleted, so it is one of its own');
    assert.equal((await back(window, gone)).id, A);
    assert.equal(await there(w, window), '7');
    assert.deepEqual([...w.made()].map(([one, text]) => [one, inSkin(text)]).sort(), [[A, 1], [id, 5]].sort());
  });
}

both('the row of discarded ones that is refused is still there, and takes nothing from the skin’s row', async (w, window) => {
  await fiveAndSeven(w, window);
  w.refuse.add('drafts.restore');
  assert.equal((await window.drafts.restoreDeleted(await rowOf(window, 5))).refused.code, 'write-failed');
  w.refuse.clear();
  assert.ok(await rowOf(window, 5));
  assert.deepEqual(await window.drafts.restoreDeleted(await itsRow(window)), { id: A });
  assert.equal(await there(w, window), '7');
  assert.ok(await rowOf(window, 5), 'its place is its own, so it is listed all the time');
});

both('of some that were discarded and some that went with the skin, each comes back by its own Undo', async (w, window) => {
  await color(w, window, 7, { saved: false });
  await discard(window);
  await color(w, window, 8, { saved: false });
  const { rev } = await remove(window);
  assert.deepEqual(await window.skins.restore(BIT, A, rev), { id: A });
  assert.equal(await there(w, window), '8');
  assert.equal((await window.skins.undoDiscard(BIT, A)).became, 'as-new');
  assert.equal(await there(w, window), '8 +7');
});

// ---------- one skin that was deleted twice ----------
for (const isBefore of [false, true]) both(`what only this window has is kept before its skin goes, and as long as that is refused nothing goes${isBefore ? ' (earlier ones were kept)' : ''}`, async (w, window) => {
  if (isBefore) await color(w, window, 5);
  await color(w, window, 7, { saved: false });
  w.refuse.add('drafts.save');
  assert.equal((await remove(window)).refused.code, 'not-deleted');
  assert.deepEqual([isThere(w), colors(w), window.skins.unsent().length], [true, isBefore ? [5] : [], 1]);
  w.refuse.clear();
  assert.equal((await remove(window)).id, A);
  assert.deepEqual([isThere(w), colors(w), window.skins.unsent()], [false, [], []]);
  window = await w.restart();
  assert.deepEqual(await window.drafts.restoreDeleted(await itsRow(window)), { id: A });
  assert.equal(await there(w, window), '7');
});

both('the number of an earlier deletion brings back nothing of a later one', async (w, window) => {
  await color(w, window, 7, { saved: false });
  const first = await remove(window);
  await window.skins.restore(BIT, A, first.rev);
  assert.equal(await there(w, window), '7');
  await color(w, window, 8, { saved: false });
  const second = await remove(window);
  assert.equal((await window.skins.restore(BIT, A, first.rev)).refused.code, 'gone');
  assert.deepEqual([await there(w, window), isThere(w)], ['', false]);
  assert.deepEqual(await window.skins.restore(BIT, A, second.rev), { id: A });
  assert.equal(await there(w, window), '8');
});

both('what went with a deletion still waits for that one when another window brought the skin back and it was deleted again', async (w, window) => {
  const other = await w.open();
  await color(w, window, 7, { saved: false });
  const first = await remove(window);
  w.refuse.add('drafts.restore');                              // (they stay where they are)
  assert.equal((await other.drafts.restoreDeleted(await itsRow(other))).id, A);
  w.refuse.clear();
  await settle();
  const second = await remove(window);
  assert.deepEqual(await window.skins.restore(BIT, A, second.rev), { id: A });
  assert.equal(await there(w, window), '', 'it had no unfinished changes then');
  assert.deepEqual(await window.skins.restore(BIT, A, first.rev), { id: A });
  assert.equal(await there(w, window), '7');
});

// ---------- the Undo of a discard ----------
both('an Undo brings back what was discarded here, never what another window discarded since', async (w, window) => {
  const other = await w.open();
  await color(w, window, 5);
  await discard(window);
  await settle();
  await color(w, other, 9);
  await discard(other);
  await settle();
  assert.deepEqual(await window.skins.undoDiscard(BIT, A), { id: A });
  assert.equal(await there(w, window), '5');
  assert.ok(await rowOf(window, 9));
});

both('once the next ones were used, the Undo of those before still brings them back: their draft is their own', async (w, window) => {
  await color(w, window, 5);
  await discard(window);
  await color(w, window, 6);
  assert.equal((await window.skins.use(BIT, A, { skin: colored(6, A), name: 'Sunset' })).became, 'kept');
  assert.deepEqual([await there(w, window), !!await rowOf(window, 5)], ['', true]);
  assert.deepEqual(await window.skins.undoDiscard(BIT, A), { id: A });
  assert.deepEqual([await there(w, window), inSkin(w.made().get(A))], ['5', 6]);
  assert.equal((await window.skins.undoDiscard(BIT, A)).refused.code, 'gone', 'once');
});

both('of two that were discarded one after the other each has its row, and the Undo of the later one leaves the first where it is', async (w, window) => {
  for (const n of [5, 6]) { await color(w, window, n); await discard(window); }
  assert.deepEqual(await window.drafts.restoreDeleted(await rowOf(window, 5)), { id: A });
  assert.equal((await window.skins.undoDiscard(BIT, A)).became, 'as-new');
  assert.equal(await there(w, window), '5 +6');
  assert.deepEqual(await rows(window), []);
});

// ---------- what fails, and is tried again ----------
both('a skin that could not be deleted and whose changes could not be put back: they wait, for restore and for the next Delete', async (w, window) => {
  for (const late of [false, true]) for (const again of [false, true]) {
    await color(w, window, 5);
    if (late) await color(w, window, 7, { saved: false });
    for (const what of ['made.remove', 'drafts.restore']) w.refuse.add(what);
    const { refused, draft } = await window.skins.remove(BIT, A);
    assert.deepEqual([refused.code, draft.code, isThere(w)], ['not-deleted', 'write-failed', true]);
    w.refuse.clear();
    if (again) assert.equal((await window.skins.remove(BIT, A)).id, A);
    assert.deepEqual(await window.skins.restore(BIT, A), { id: A });
    assert.deepEqual([await there(w, window), isThere(w)], [late ? '7' : '5', true], `late ${late}, again ${again}`);
    await discard(window);
  }
});

both('a skin comes back by its row, its changes can not: the answer says so, and restore without a number brings them', async (w, window) => {
  await color(w, window, 5);
  await color(w, window, 7, { saved: false });
  await remove(window);
  for (const what of ['drafts.restore', 'drafts.save']) w.refuse.add(what);
  const back = await window.drafts.restoreDeleted(await itsRow(window));
  assert.deepEqual([back.id, back.draft.code, isThere(w), colors(w)], [A, 'write-failed', true, []]);
  w.refuse.clear();
  assert.deepEqual(await window.skins.restore(BIT, A), { id: A });
  assert.equal(await there(w, window), '7');
});

// ---------- the answers ----------
for (const [way, back] of WAYS) both(`changes whose place is taken are a skin of their own, and the answer says which and why, by ${way}`, async (w, window) => {
  await color(w, window, 8);
  const gone = await remove(window);
  // Somebody has colored on for the deleted one in another window: it's the only one of that skin now.
  await window.host.drafts.save('my-00000000000d', writeDraft({ source: skinWork({ for: BIT, skin: colored(9, A) }) }), 0);
  await settle();
  const { id, beside, draft, refused } = await back(window, gone);
  assert.deepEqual([id, refused, draft, beside?.from, beside?.text, beside?.id === A], [A, undefined, undefined, A, BESIDE, false]);
  assert.deepEqual([await there(w, window), window.skins.list(BIT).drafts.map(one => [one.id, which(one.skin)])], ['9 +8', [[beside.id, 8]]]);
  assert.equal(inSkin(w.made().get(A)), 1, 'the skin itself is back, whatever became of its changes');
});

// Changes 5 of "Sunset" were discarded and 8 begun since, then 5 come back. (Its name isn't in the file of a draft that has the same.)
const NAMED = [['its Undo', async (w, window) => [window, await window.skins.undoDiscard(BIT, A)]],
  ['its row after another start', async (w, window) => { window = await w.restart(); return [window, await window.drafts.restoreDeleted(await rowOf(window, 5))]; }]];
for (const [way, back] of NAMED) for (const name of ['Sunset', 'Rose']) both(`discarded changes that come back beside newer ones, by ${way}, are a new skin called ${name}, and Use it says that there are others`, async (w, window) => {
  const step = async n => { await window.skins.open(BIT, { skin: A }); window.skins.keep(BIT, A, colored(n, A, name), name); await window.skins.flush(); await settle(); };
  await step(5);
  await discard(window);
  await step(8);
  let answer;
  [window, answer] = await back(w, window);
  const { skins } = window, { id } = answer, of = () => skins.list(BIT);
  assert.deepEqual([answer.became, answer.from, id === A], ['as-new', A, false]);
  for (let times = 2; times; times--) assert.deepEqual([of().drafts.map(one => [one.id, one.name]), of().skins.map(one => [one.name, one.draft])], [[[id, name]], [['Sunset', true]]]);
  const { editor } = await skins.open(BIT, { skin: id });
  assert.deepEqual([editor.name, editor.skin.name, editor.id, which(editor.skin)], [name, name, id, 5]);
  assert.deepEqual(await skins.use(BIT, id, { skin: editor.skin, name: editor.name }), { id, became: 'as-new', from: A, text: STRINGS['made.skin.apart'], worn: true });
  assert.deepEqual([readKept(w.made().get(id)).skin.name, of().skins.map(one => [one.id, one.draft]).sort(), of().drafts, colors(w)], [name, [[A, true], [id, false]].sort(), [], [8]]);
  assert.equal((await skins.use(BIT, id, { skin: colored(6, id), name })).became, 'kept', 'that is said once');
});

both('discarded changes that came back beside newer ones, and were colored or discarded again since, keep their name', async (w, window) => {
  await color(w, window, 5);
  await discard(window);
  await color(w, window, 8);
  const { id } = await window.skins.undoDiscard(BIT, A);
  assert.deepEqual(await window.skins.discard(BIT, id), { id });
  assert.deepEqual((await rows(window)).map(row => [row.name, inRow(row)]), [['Sunset', 5]]);
  assert.deepEqual([await window.skins.undoDiscard(BIT, id), window.skins.list(BIT).drafts.map(one => one.name)], [{ id }, ['Sunset']]);
  const { editor } = await window.skins.open(BIT, { skin: id }), step = async n => { const kept = window.skins.keep(BIT, id, colored(n, id), editor.name); await window.skins.flush(); await settle(); return kept; };
  assert.deepEqual((({ became, from, text }) => [became, from, text])(await step(6)), ['as-new', A, STRINGS['made.skin.apart']]);
  assert.deepEqual([(await step(7)).became, await there(w, window)], ['kept', '8 +7']);
  const next = await w.restart();
  assert.deepEqual(next.skins.list(BIT).drafts.map(one => [one.id, one.name, which(one.skin)]), [[id, 'Sunset', 7]]);
});

// (The list tells two of one skin apart, too, and whoever hears of a change asks for it.)
both('the answer to an Undo says the same when somebody has asked for the list as soon as the changes were there', async (w, window) => {
  await color(w, window, 5);
  await discard(window);
  await color(w, window, 8);
  window.skins.on(() => window.skins.list(BIT));
  const { id, ...answer } = await window.skins.undoDiscard(BIT, A);
  assert.deepEqual([answer, id === A], [{ became: 'as-new', from: A, text: AS_NEW }, false]);
  assert.equal(await there(w, window), '8 +5');
});

both('a window that closes while its changes are brought back waits until they are kept', async (w, window) => {
  await color(w, window, 5);
  await color(w, window, 7, { saved: false });
  await discard(window);
  const { hook } = window;
  let open, isSent = false;
  const gate = new Promise(resolve => { open = resolve; });
  window.hook = async (go, what) => { if (what === 'drafts.restore') await gate; return go(); };
  const back = window.skins.undoDiscard(BIT, A);
  await settle();
  assert.deepEqual(window.skins.unsent().map(({ id }) => id), [A]);
  const sent = window.skins.flush().then(left => { isSent = true; return left; });
  await settle();
  assert.equal(isSent, false);
  open();
  assert.deepEqual([await sent, colors(w), await back], [[], [7], { id: A }]);
  window.hook = hook;
});

// ---------- after another start ----------
both('two deletions of one skin from before the start: each row has its own changes, also when the first ones could not come back', async (w, window) => {
  await color(w, window, 5);
  await remove(window);
  window = await w.restart();
  await window.host.save(A, file(2, 'Second'), 0);
  await settle();
  await color(w, window, 6);
  await remove(window);
  window = await w.restart();
  const [second, first] = await rows(window);
  assert.deepEqual([second, first].map(row => [row.rev, row.name, inRow(row)]), [[0, 'Second', 6], [0, 'Sunset', 5]]);
  w.refuse.add('drafts.restore');
  const back = await window.drafts.restoreDeleted(second);
  assert.deepEqual([back.id, back.draft?.code], [A, 'write-failed']);
  w.refuse.clear();
  await remove(window);
  assert.deepEqual(await window.drafts.restoreDeleted(first), { id: A });
  assert.deepEqual([await there(w, window), inSkin(w.made().get(A))], ['5', 1]);
}, ['app']);

// Within the same minute, and nobody knows of it any more but the files.
for (const [what, then] of [['the next ones were used', 'use'], ['the next ones are unfinished', 'color'], ['nothing was colored since', null]]) both(`after another start discarded changes don’t come back with their skin: they have a row of their own (${what})`, async (w, window) => {
  await color(w, window, 5);
  await discard(window);
  if (then) await color(w, window, 7);
  if (then === 'use') assert.equal((await window.skins.use(BIT, A, { skin: colored(7, A), name: 'Sunset' })).became, 'kept');
  assert.equal((await remove(window)).id, A);
  window = await w.restart();
  assert.deepEqual([inRow(await itsRow(window)), !!await rowOf(window, 5)], [then === 'color' ? 7 : null, true]);
  assert.deepEqual(await window.drafts.restoreDeleted(await itsRow(window)), { id: A });
  assert.deepEqual([await there(w, window), inSkin(w.made().get(A))], [then === 'color' ? '7' : '', then === 'use' ? 7 : 1]);
});

// (Whoever looks at the deleted ones hears which skin those drafts were about, and that their ids are free.)
for (const isListed of [false, true]) both(`after another start what is colored has a draft of its own, so what was discarded before can still come back${isListed ? ', also when the deleted ones were looked at first' : ''}`, async (w, window) => {
  await color(w, window, 5);
  await discard(window);
  window = await w.restart();
  if (isListed) await rows(window);
  await color(w, window, 6);
  await discard(window);
  const found = await rows(window);
  assert.deepEqual(found.map(inRow).sort(), [5, 6]);
  assert.equal(new Set(found.map(({ draft }) => draft.id)).size, 2);
  assert.deepEqual(await window.drafts.restoreDeleted(await rowOf(window, 5)), { id: A });
  assert.equal(await there(w, window), '5');
});

// ---------- a draft that is something else by now ----------
// Another program has written a drawing under the id of the skin's draft. When it's heard of: before Delete, or as the host is
// asked to write in the draft that it goes along (which can fail in itself, too), or to take it away, which it refuses then. (What isn't kept yet is kept first, and with that place taken it's a skin of its own.)
const drawing = writeDraft({ name: null, was: null, source: JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')).source });
for (const [isHeard, foundAt, code = 'changed'] of [[true], [false, 'drafts.save'], [false, 'drafts.save', 'write-failed'], [false, 'drafts.remove']]) for (const [way, back] of WAYS) both(`changes whose file is a drawing by now ${isHeard ? 'are a skin of their own once their skin is deleted, and it comes back' : `go with their skin and come back, when that is found only then (${foundAt}: ${code})`}, by ${way}`, async (w, window) => {
  await color(w, window, 5);
  const [draft] = w.drafts().keys(), late = isHeard ? window.skins.keep(BIT, A, colored(7, A), 'Sunset') : null, { hook } = window;
  const write = () => writeOver(window.host.drafts, draft, drawing);
  if (isHeard) await write(); else window.hook = async (go, what) => {
    if (what !== foundAt) return go();
    window.hook = hook;
    const now = await write();
    await settle();
    throw code === 'changed' ? refusal(code, now) : refusal(code);
  };
  const gone = await remove(window), own = await late;
  assert.deepEqual([gone.id, own?.became, own?.from], isHeard ? [A, 'as-new', A] : [A, undefined, undefined]);
  const { id, beside } = await back(window, gone);
  assert.deepEqual([id, beside?.from, isThere(w)], [A, isHeard ? undefined : A, true]);
  await window.skins.flush();
  await settle();
  assert.equal(w.drafts().get(draft), drawing, 'nothing is written over it');
  assert.deepEqual(window.skins.list(BIT).drafts.map(one => [one.id, which(one.skin)]), isHeard ? [[own.id, 7]] : [[beside.id, 5]]);
});

// The same with the draft of another skin, B: that skin and its draft aren't what is being deleted. Pressed again, only A goes.
const B = 'my-000000000002', draftOfB = writeDraft({ name: null, was: null, source: skinWork({ for: BIT, skin: colored(4, B, 'Dusk') }) });
for (const [when, isOpen, isHeard, isTwo] of [['found only as it goes', false], ['found only as it goes, and the changes are open', true], ['heard of before, and the changes are open', true, true], ['found once another draft of it has gone', true, false, true]]) {
  both(`a skin isn't deleted, nor is another one in its place, when its draft is the other one's by now: ${when}`, async (w, window) => {
    await window.made.takeIn(writeSkin({ for: BIT, skin: colored(3, B, 'Dusk') }));
    await (isTwo ? twoDrafts(w, window) : color(w, window, 5));
    const [draft] = [...w.drafts()].find(([, text]) => inDraft(text) === 5);
    if (!isOpen) window = await w.restart();
    const { hook } = window;
    if (isHeard) { await writeOver(window.host.drafts, draft, draftOfB); await settle(); } else window.hook = async (go, what, [id]) => {
      if (what !== 'drafts.save' || id !== draft) return go();
      window.hook = hook;
      await writeOver(window.host.drafts, draft, draftOfB);
      await settle();
      throw refusal('write-failed');
    };
    const all = () => [w.made().has(A), w.made().has(B), w.drafts().get(draft) === draftOfB];
    assert.equal((await remove(window)).refused?.code, 'changed');
    assert.deepEqual(all(), [true, true, true]);
    if (isTwo) assert.ok(colors(w).includes(6), 'what went before is back');
    assert.equal((await remove(window)).id, A);
    assert.deepEqual(all(), [false, true, true]);
  });
}

// ---------- "Use it", and the draft it leaves behind ----------
for (const isOpen of [false, true]) both(`a draft that could not be taken away when it was used as a new skin ${isOpen ? 'stays once it is open again' : 'goes with a later step in that one'}`, async (w, window) => {
  await color(w, window, 5);
  await writeOver(window.host, A, file(3));                    // (the skin)
  await settle();
  w.refuse.add('drafts.remove');
  const { id, became } = await window.skins.use(BIT, A, { skin: colored(5, A), name: 'Sunset' });
  assert.equal(became, 'as-new');
  const later = async n => { window.skins.keep(BIT, id, colored(n, id), 'Sunset'); await window.skins.flush(); await settle(); return colors(w); };
  assert.deepEqual(await later(6), [5, 6]);
  w.refuse.clear();
  if (isOpen) await window.skins.open(BIT, { skin: A });
  assert.deepEqual(await later(7), isOpen ? [5, 7] : [7]);
});

// ---------- more than one draft of a skin ----------
// Two windows have opened the skin before either had begun, so each has a draft of its own: 5 here, 6 there.
async function twoDrafts(w, window) {
  const other = await w.open(), step = async (one, n) => { one.skins.keep(BIT, A, colored(n, A), 'Sunset'); await one.skins.flush(); await settle(); };
  for (const one of [window, other]) await one.skins.open(BIT, { skin: A });
  await step(other, 6);
  await step(window, 5);
  assert.deepEqual(colors(w), [5, 6]);
}
for (const [way, back] of WAYS) both(`all unfinished changes of a skin go with it and come back, by ${way}: those that are open here stay with it, the others are a skin of their own`, async (w, window) => {
  await twoDrafts(w, window);
  const gone = await remove(window);
  assert.deepEqual([colors(w), isThere(w)], [[], false], 'none is left behind');
  const { id, beside, draft } = await back(window, gone);
  assert.deepEqual([id, draft, beside?.from, beside?.text], [A, undefined, A, BESIDE]);
  assert.deepEqual([await there(w, window), window.skins.list(BIT).drafts.map(one => [one.id, which(one.skin)])], ['5 +6', [[beside.id, 6]]]);
});

// Three windows had opened it, and each has begun a draft: 5 here, 6 and 7 there.
for (const [way, back] of WAYS) both(`of several that are skins of their own then the answer has each, and one sentence names them all, by ${way}`, async (w, window) => {
  const others = [await w.open(), await w.open()];
  for (const one of [window, ...others]) await one.skins.open(BIT, { skin: A });
  for (const [one, n, name] of [[window, 5, 'Sunset'], [others[0], 6, 'Sunset'], [others[1], 7, 'Rose']]) { one.skins.keep(BIT, A, colored(n, A, name), name); await one.skins.flush(); await settle(); }
  const { id, beside, draft } = await back(window, await remove(window)), { drafts } = window.skins.list(BIT), of = one => drafts.find(it => it.id === one)?.name;
  assert.deepEqual([id, draft, beside.from, beside.others?.map(({ from }) => from)], [A, undefined, A, [A]], 'each of the two');
  const its = [beside, ...beside.others].map(one => one.id);
  assert.deepEqual([[...its].sort(), its.map(of).sort()], [drafts.map(one => one.id).sort(), ['Rose', 'Sunset']]);
  assert.equal(beside.text, STRINGS['made.draft.backBesideAll'].replace('{names}', its.map(of).join(', ')));
  assert.equal(await there(w, window), '5 +6 +7');
});

both('the same after another start: the row of the skin has those that were open, and the others have a row of their own', async (w, window) => {
  await twoDrafts(w, window);
  await remove(window);
  window = await w.restart();
  assert.deepEqual((await rows(window)).map(row => [row.rev !== null, inRow(row)]).sort(), [[false, 6], [true, 5]]);
  assert.deepEqual(await window.drafts.restoreDeleted(await itsRow(window)), { id: A });
  assert.equal(await there(w, window), '5');
  assert.equal((await window.drafts.restoreDeleted(await rowOf(window, 6))).became, 'as-new');
  assert.equal(await there(w, window), '5 +6');
});

both('when one of them can not be taken away, or the skin can not, all of them stay', async (w, window) => {
  await twoDrafts(w, window);
  for (const [what, times] of [['drafts.remove', 1], ['drafts.remove', 2], ['made.remove', 1]]) {
    const { hook } = window;
    let n = 0;
    window.hook = (go, asked) => { if (asked === what && ++n === times) throw refusal('write-failed'); return go(); };
    const { refused, draft } = await window.skins.remove(BIT, A);
    window.hook = hook;
    await settle();
    assert.deepEqual([refused.code, draft, colors(w), isThere(w)], ['not-deleted', undefined, [5, 6], true], `${what} ${times}`);
  }
});

both('when none of them can come back, the answer says so, and asked again they do', async (w, window) => {
  await twoDrafts(w, window);
  const { rev } = await remove(window);
  for (const what of ['drafts.restore', 'drafts.save']) w.refuse.add(what);
  const back = await window.skins.restore(BIT, A, rev);
  assert.deepEqual([back.id, back.draft.code, colors(w), isThere(w)], [A, 'write-failed', [], true]);
  w.refuse.clear();
  assert.equal((await window.skins.restore(BIT, A, rev)).beside.from, A);
  assert.equal(await there(w, window), '5 +6');
});
