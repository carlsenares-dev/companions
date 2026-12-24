// What comes back of a skin's unfinished changes that were discarded or went with their skin, and for which Undo: one skin can
// have several of them at the same time, and each has a draft of its own. In the preview and in the desktop app, which keep what
// was deleted in ways of their own. (The same of drawings: tools/drafts-taken.test.mjs.)
//   node --test tools/own-skins-taken.test.mjs
import { colored, inDraft, inSkin, settle, skinWindows, which } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keptApp } from './lib/kept-app.mjs';
import { skinWork, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself: `flush` does that)
const BIT = 'bit', A = 'my-000000000001', AS_NEW = STRINGS['made.draft.backAsNew'], BESIDE = STRINGS['made.draft.backBeside'];
const refusal = (code, now) => Object.assign(new Error(code), { code, ...(now && { now }) });
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };   // (what a host refuses is said there)
const file = (n, name = 'Sunset') => writeSkin({ for: BIT, skin: colored(n, A, name) });

// ---------- the two hosts ----------
// refuse: what the host refuses from now on, 'drafts.save' or 'made.remove'. kept(): the drafts that are there, Map id -> text.
function world(kind) {
  const app = kind === 'app' ? keptApp() : null, tabs = app ? null : skinWindows(), refuse = new Set(), windows = [];
  const its = {
    kind, app, refuse, windows, kept: () => (app ? app.drafts.files : tabs.files.drafts), skins: () => (app ? app.made.files : tabs.files.made),
    async open() {
      const page = await app?.open(), window = await (page ? skinWindows({ disk: page.host }) : tabs).start(), { close } = window;
      window.hook = (go, what) => { if (refuse.has(what)) throw refusal('write-failed'); return go(); };
      window.close = () => { close(); page?.drafts.stop(); windows.splice(windows.indexOf(window), 1); };
      windows.push(window);
      return window;
    },
    async restart() { for (const window of [...windows]) window.close(); app?.restart(); return its.open(); },
  };
  return its;
}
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
const colors = w => [...w.kept().values()].map(inDraft).sort((a, b) => a - b);
// What is unfinished once everything is sent: "7" as the changes of the skin, "+5" as a skin of its own.
async function there(w, window) {
  await window.skins.flush();
  await settle();
  const { skins, drafts } = window.skins.list(BIT), others = drafts.filter(({ id }) => id !== A).map(({ skin }) => which(skin)), its = colors(w).filter(n => !others.includes(n));
  assert.equal(its.length, skins.some(({ id, draft }) => id === A && draft) || drafts.some(({ id }) => id === A) ? 1 : 0, `${colors(w)} are kept, and the list has ${others} beside the skin`);
  return [...its, ...others.sort((a, b) => a - b).map(n => `+${n}`)].join(' ');
}
const isThere = w => w.skins().has(A);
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
    assert.deepEqual([window.skins.unsent().map(({ id }) => id), colors(w), !!await rowOf(window, 5), isThere(w)], [[A], [], true, true]);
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
    assert.deepEqual([...w.skins()].map(([one, text]) => [one, inSkin(text)]).sort(), [[A, 1], [id, 5]].sort());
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
  assert.deepEqual(await other.drafts.restoreDeleted(await itsRow(other)), { id: A });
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
  assert.deepEqual([await there(w, window), inSkin(w.skins().get(A))], ['5', 6]);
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
    for (const what of ['made.remove', 'drafts.restore', 'drafts.save']) w.refuse.add(what);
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
  assert.equal(inSkin(w.skins().get(A)), 1, 'the skin itself is back, whatever became of its changes');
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
  const { rev } = await remove(window), { hook } = window;
  let open, isSent = false;
  const gate = new Promise(resolve => { open = resolve; });
  window.hook = async (go, what) => { if (what === 'drafts.restore') await gate; return go(); };
  const back = window.skins.restore(BIT, A, rev);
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
  assert.deepEqual([await there(w, window), inSkin(w.skins().get(A))], ['5', 1]);
}, ['app']);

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
// asked to take the draft away, which it refuses then.
const drawing = writeDraft({ name: null, was: null, source: JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')).source });
for (const isHeard of [true, false]) for (const [way, back] of WAYS) both(`changes whose file is a drawing by now go with their skin and come back, by ${way}${isHeard ? '' : ', when that is found only then'}`, async (w, window) => {
  await color(w, window, 5);
  const [draft] = w.kept().keys(), late = isHeard ? window.skins.keep(BIT, A, colored(7, A), 'Sunset') : null, { hook } = window;
  const write = async () => window.host.drafts.save(draft, drawing, (await window.host.drafts.list()).files.find(({ id }) => id === draft)?.rev);
  if (isHeard) await write(); else window.hook = async (go, what) => {
    if (what !== 'drafts.remove') return go();
    window.hook = hook;
    throw refusal('changed', await write());
  };
  const gone = await remove(window);
  assert.deepEqual([gone.id, (await late)?.became], [A, isHeard ? 'discarded' : undefined]);
  const { id, beside } = await back(window, gone);
  assert.deepEqual([id, beside?.from, isThere(w)], [A, A, true]);
  await window.skins.flush();
  await settle();
  assert.equal(w.kept().get(draft), drawing, 'nothing is written over it');
  assert.deepEqual(window.skins.list(BIT).drafts.map(one => [one.id, which(one.skin)]), [[beside.id, isHeard ? 7 : 5]]);
});

// ---------- "Use it", and the draft it leaves behind ----------
for (const isOpen of [false, true]) both(`a draft that could not be taken away when it was used as a new skin ${isOpen ? 'stays once it is open again' : 'goes with a later step in that one'}`, async (w, window) => {
  await color(w, window, 5);
  await window.host.save(A, file(3), (await window.host.list()).files.find(({ id }) => id === A)?.rev);   // (somebody else has changed the skin)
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
