// What comes back of the drawings that were discarded or went with their companion, and for which Undo: one id can have
// several of them at the same time. In the preview and in the desktop app, which keep what was deleted in ways of their own.
//   node --test tools/drafts-taken.test.mjs                             the orders of steps, and some by chance: seconds
//   TAKEN_RUNS=2000 node --test tools/drafts-taken.test.mjs             so many by chance (TAKEN_START: the first one's number)
import { tabs } from './lib/two-pages.mjs';                   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { keptApp } from './lib/kept-app.mjs';
import { readDraft, writeDraft, writeMade } from '../engine/made-file.js';
import { createDrafts } from '../maker/drafts.js';
import { build } from '../maker/plans/free.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { STRINGS } from '../ui/strings.js';

const RUNS = Number(process.env.TAKEN_RUNS) || 40, START = Number(process.env.TAKEN_START) || 0;
mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself: `flush` does that)

// Drawings that differ in one color, which is a number here.
const { source } = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')), LETTER = Object.keys(source.colors)[0];
const colored = n => ({ ...source, colors: { ...source.colors, [LETTER]: `#${n.toString(16).padStart(6, '0')}` } });
const which = from => parseInt(from.colors[LETTER].slice(1), 16), inDraft = text => which(readDraft(text).source), inCompanion = text => which(JSON.parse(text).source);
const A = 'my-000000000001';
const companion = (n = 1, name = 'Nova') => writeMade({ design: { ...build(colored(n)).design, id: A, name, group: 'Yours' }, source: colored(n) });
const settle = async () => { for (let turns = 4; turns; turns--) await new Promise(resolve => setImmediate(resolve)); };

// ---------- the two hosts ----------
// refuse: what the host refuses from now on, 'drafts.save' or 'made.remove'. What it has: kept(), the drafts that are there,
// and companions(), as [id, color]; bin(), the colors of the deleted drafts.
const OPEN = {
  preview() {
    const world = tabs(), entries = (key, form) => [...world.values].filter(([at]) => at.startsWith(key)).map(([at, entry]) => [at.slice(key.length), entry.match(form)?.[1]]).filter(([, text]) => text);
    const THERE = /^\d+ ([^]*)$/, GONE = /^-\d+ [1-9]\d* ([^]*)$/;   // (with 0 it was used, and no list has it)
    return { open: () => world.open(), kept: () => entries('draft.', THERE), bin: () => entries('draft.', GONE), companions: () => entries('made.', THERE),
      heard: async pages => { for (const { host } of pages) { await host.list(); await host.drafts.list(); } } };
  },
  app() {
    const app = keptApp(), binOf = ({ deleted, older }) => [...[...deleted].map(([id, { text }]) => [id, text]), ...older.map(({ id, text }) => [id, text])];
    return { app, open: () => app.open(), kept: () => [...app.drafts.files], bin: () => binOf(app.drafts), companions: () => [...app.made.files], heard: async () => {} };
  },
};
function world(kind) {
  const { open, kept, bin, companions, heard, app } = OPEN[kind](), refuse = new Set(), pages = [], colors = (list, of) => list.map(([id, text]) => [id, of(text)]);
  function refusing(part, name) {
    for (const what of ['save', 'remove', 'restore']) {
      const does = part[what];
      part[what] = async (...args) => { if (refuse.has(`${name}.${what}`)) throw { code: 'write-failed', message: `told to refuse ${name}.${what}` }; return does(...args); };
    }
  }
  const its = {
    kind, app, refuse, pages, kept: () => colors(kept(), inDraft), bin: () => colors(bin(), inDraft).map(([, n]) => n).sort((a, b) => a - b), companions: () => colors(companions(), inCompanion),
    async open() {
      const page = await open(), { host } = page;
      refusing(host, 'made');
      refusing(host.drafts, 'drafts');
      if (!page.drafts) {
        page.drafts = createDrafts({ host, made: page.made });
        const { remove, restore, deleted, restoreDeleted } = page.drafts;
        page.making = page.made;
        page.made = { ...page.made, remove, restore, deleted, restoreDeleted };
        await page.drafts.ready;
      }
      pages.push(page);
      return page;
    },
    close(page) { page.drafts.stop(); pages.splice(pages.indexOf(page), 1); },
    async restart() { for (const page of [...pages]) its.close(page); app?.restart(); return its.open(); },
    async settled() { await settle(); await heard(pages); await settle(); },
  };
  return its;
}
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };   // (what a host refuses is said there)

// The same steps in both, or in one of them.
function both(name, run, kinds = ['preview', 'app']) {
  for (const kind of kinds) test(`${name} (${kind})`, async t => {
    const w = world(kind);
    t.after(() => { for (const page of [...w.pages]) w.close(page); });
    await quietly(async () => { const page = await w.open(); await page.made.takeIn(companion()); await run(w, page); });
  });
}
// Opened and colored. saved: false: the host refuses it, so only this page has it.
async function color(w, page, n, { saved = true } = {}) {
  await page.drafts.open(A);
  if (!saved) w.refuse.add('drafts.save');
  page.drafts.keep(A, colored(n), `Try ${n}`);
  await page.drafts.flush();
  w.refuse.delete('drafts.save');
}
// What is unfinished once everything is sent: "7" under the companion's id, "+5" beside it.
async function there(w, page) {
  await page.drafts.flush();
  await w.settled();
  const all = w.kept().map(([id, n]) => (id === A ? `${n}` : `+${n}`)).sort((a, b) => (a[0] === '+') - (b[0] === '+') || Number(a) - Number(b)).join(' ');
  assert.equal(shown(page).map(([id, n]) => (id === A ? `${n}` : `+${n}`)).sort((a, b) => (a[0] === '+') - (b[0] === '+') || Number(a) - Number(b)).join(' '), all, 'the page shows what is kept');
  return all;
}
const shown = page => page.drafts.all().map(({ id, source: from }) => [id, which(from)]);
const rows = async page => (await page.made.deleted()).rows;
const itsRow = async page => (await rows(page)).find(({ rev }) => rev !== null), rowOf = async (page, n) => (await rows(page)).find(({ rev, draft }) => rev === null && which(draft.source) === n);
const hasCompanion = w => w.companions().some(([id]) => id === A);
// A companion comes back in two ways: with its Undo, or with its row in the list.
const WAYS = [['its Undo', (page, { rev }) => page.made.restore(A, rev)], ['its row', async page => page.made.restoreDeleted(await itsRow(page))]];
const discard = async page => assert.deepEqual(await page.drafts.discard(A), { id: A });

// ---------- a discarded one, and one that only this page has, which went with its companion ----------
async function fiveAndSeven(w, page) {
  await color(w, page, 5);
  await discard(page);
  await color(w, page, 7, { saved: false });
  const gone = await page.made.remove(A);
  assert.equal(gone.id, A);
  return gone;
}
for (const [way, back] of WAYS) {
  both(`a drawing only this page has comes back with its companion, by ${way}, and one that was discarded before stays where it is`, async (w, page) => {
    const gone = await fiveAndSeven(w, page);
    w.refuse.add('drafts.save');
    assert.equal((await back(page, gone)).id, A);
    // (It was kept before it went. The preview has one deleted file of an id, so there the discarded one is only here.)
    assert.deepEqual([shown(page), page.drafts.unsent(), w.bin(), hasCompanion(w)], [[[A, 7]], [], w.kind === 'app' ? [5] : [], true]);
    w.refuse.clear();
    assert.equal(await there(w, page), '7');
    await page.drafts.undoDiscard(A);
    assert.equal(await there(w, page), '7 +5');
  });

  both(`the same, by ${way}, when the discarded one came back by its row and was discarded again`, async (w, page) => {
    const gone = await fiveAndSeven(w, page);
    assert.equal((await page.made.restoreDeleted(await rowOf(page, 5))).id, A);
    await discard(page);
    assert.equal((await back(page, gone)).id, A);
    assert.equal(await there(w, page), '7');
  }, ['app']);

  both(`the same, by ${way}, when the discarded one came back by its row and was used`, async (w, page) => {
    const gone = await fiveAndSeven(w, page);
    await page.made.restoreDeleted(await rowOf(page, 5));
    await page.drafts.open(A);
    const { id } = await page.drafts.use(A, { design: build(colored(5)).design, source: colored(5), name: 'Five' });
    assert.notEqual(id, A, 'its companion is deleted, so it is one of its own');
    assert.equal((await back(page, gone)).id, A);
    assert.equal(await there(w, page), '7');
    assert.deepEqual(new Map(w.companions()), new Map([[A, 1], [id, 5]]));
  }, ['app']);
}

both('the row of a discarded one that is refused is still there, and takes nothing from the companion’s row', async (w, page) => {
  await fiveAndSeven(w, page);
  w.refuse.add('drafts.restore');
  assert.equal((await page.made.restoreDeleted(await rowOf(page, 5))).refused.code, 'write-failed');
  w.refuse.clear();
  assert.ok(await rowOf(page, 5));
  assert.equal((await page.made.restoreDeleted(await itsRow(page))).id, A);
  assert.equal(await there(w, page), '7');
  await discard(page);
  assert.ok(await rowOf(page, 5), 'listed again as soon as nothing else has its place');
}, ['app']);

both('of one that was discarded and one that went with the companion, each comes back by its own Undo', async (w, page) => {
  await color(w, page, 7, { saved: false });
  await discard(page);
  await color(w, page, 8, { saved: false });
  const { rev } = await page.made.remove(A);
  assert.equal((await page.made.restore(A, rev)).id, A);
  assert.equal(await there(w, page), '8');
  const back = await page.drafts.undoDiscard(A);
  assert.deepEqual([back.became, back.from, back.text], ['as-new', A, STRINGS['made.draft.backAsNew']]);
  assert.equal(await there(w, page), '8 +7');
});

both('what was still waiting to be saved when its companion was deleted is kept first, and comes back with it', async (w, page) => {
  await color(w, page, 5);
  const late = page.drafts.keep(A, colored(7)), { rev } = await page.made.remove(A);
  assert.equal((await late).became, 'kept');
  assert.equal((await page.made.restore(A, rev)).id, A);
  assert.equal(await there(w, page), '7');
});

for (const isBefore of [false, true]) both(`what only this page has is kept before its companion goes, and as long as that is refused nothing goes${isBefore ? ' (an earlier one was kept)' : ''}`, async (w, page) => {
  if (isBefore) await color(w, page, 5);
  await color(w, page, 7, { saved: false });
  w.refuse.add('drafts.save');
  assert.deepEqual((await page.made.remove(A)).refused, { code: 'not-deleted', text: STRINGS['made.no.not-deleted'] });
  assert.deepEqual([hasCompanion(w), shown(page), w.kept(), page.drafts.unsent().map(({ id }) => id)], [true, [[A, 7]], isBefore ? [[A, 5]] : [], [A]]);
  w.refuse.clear();
  assert.equal((await page.made.remove(A)).id, A);
  assert.deepEqual([hasCompanion(w), w.kept(), page.drafts.unsent()], [false, [], []]);
  page = await w.restart();
  assert.equal((await page.made.restoreDeleted(await itsRow(page))).id, A);
  assert.equal(await there(w, page), '7');
});

// Refused here and undone. Then another window draws just the same, and that is its work.
both('what a refused save would have written is another window’s work once that one has kept the same', async (w, page) => {
  await color(w, page, 5);
  const other = await w.open();
  await color(w, page, 7, { saved: false });
  await color(w, page, 5);
  await w.settled();
  await color(w, other, 7);
  await w.settled();
  const answer = page.drafts.keep(A, colored(8), 'Try 8');
  assert.equal(await there(w, page), '7 +8');
  assert.equal((await answer).became, 'as-new');
});

// ---------- one companion that was deleted twice ----------
both('the number of an earlier deletion brings back nothing of a later one', async (w, page) => {
  await color(w, page, 7, { saved: false });
  const first = await page.made.remove(A);
  await page.made.restore(A, first.rev);
  assert.equal(await there(w, page), '7');
  await color(w, page, 8, { saved: false });
  const second = await page.made.remove(A);
  assert.equal((await page.made.restore(A, first.rev)).refused.code, 'gone');
  assert.deepEqual([await there(w, page), hasCompanion(w)], ['', false]);
  assert.equal((await page.made.restore(A, second.rev)).id, A);
  assert.equal(await there(w, page), '8');
});

both('what went with a deletion still waits for that one when another window brought the companion back and it was deleted again', async (w, page) => {
  const other = await w.open();
  await color(w, page, 7, { saved: false });
  const first = await page.made.remove(A);
  w.refuse.add('drafts.restore');                              // (its drawing stays where it is)
  assert.equal((await other.made.restoreDeleted(await itsRow(other))).id, A);
  w.refuse.clear();
  await w.settled();
  const second = await page.made.remove(A);
  assert.equal((await page.made.restore(A, second.rev)).id, A);
  assert.equal(await there(w, page), '', 'it had no drawing then');
  assert.equal((await page.made.restore(A, first.rev)).id, A);
  assert.equal(await there(w, page), '7');
});

// ---------- the Undo of a discard ----------
both('an Undo brings back what was discarded here, never what another window discarded since', async (w, page) => {
  const other = await w.open();
  await color(w, page, 5);
  await discard(page);
  await w.settled();
  await color(w, other, 9);
  await discard(other);
  await w.settled();
  assert.equal((await page.drafts.undoDiscard(A)).refused, undefined);
  assert.equal(await there(w, page), w.kind === 'app' ? '5' : '+5');   // (the preview has only the last one: this page has the other)
  assert.deepEqual(w.bin(), [9]);
});

both('the same, when what it was painted on was discarded in another window before: that stays discarded, too', async (w, page) => {
  const other = await w.open();
  await color(w, page, 5);
  await w.settled();
  await color(w, page, 6, { saved: false });
  await other.drafts.open(A);
  await discard(other);
  await w.settled();
  await discard(page);
  assert.equal((await page.drafts.undoDiscard(A)).became, 'as-new');
  assert.equal(await there(w, page), '+6');
  await other.drafts.undoDiscard(A);
  assert.equal(await there(w, page), '5 +6');
});

both('once the next one was used, the Undo of the one before is over; in the app it is still in the list', async (w, page) => {
  await color(w, page, 5);
  await discard(page);
  await color(w, page, 6);
  assert.equal((await page.drafts.use(A, { design: build(colored(6)).design, source: colored(6), name: 'Nova' })).became, 'kept');
  assert.equal((await page.drafts.undoDiscard(A)).refused.code, 'gone');
  assert.deepEqual([await there(w, page), w.companions(), w.bin()], ['', [[A, 6]], w.kind === 'app' ? [5] : []]);
});

both('one that comes back by its row leaves the Undo of the next one with its own', async (w, page) => {
  for (const n of [5, 6]) { await color(w, page, n); await discard(page); }
  assert.equal((await page.made.restoreDeleted(await rowOf(page, 5))).id, A);
  assert.equal((await page.drafts.undoDiscard(A)).became, 'as-new');
  assert.equal(await there(w, page), '5 +6');
}, ['app']);

// ---------- what fails, and is tried again ----------
both('a companion that could not be deleted and whose drawing could not be put back: that waits, for restore and for the next Delete', async (w, page) => {
  for (const late of [false, true]) for (const again of [false, true]) {
    await color(w, page, 5);
    if (late) await color(w, page, 7, { saved: false });
    for (const what of ['made.remove', 'drafts.restore']) w.refuse.add(what);
    const { refused, draft } = await page.made.remove(A);
    assert.deepEqual([refused.code, draft.code, hasCompanion(w)], ['not-deleted', 'write-failed', true]);
    w.refuse.clear();
    if (again) assert.equal((await page.made.remove(A)).id, A);
    assert.deepEqual((({ id, draft: why }) => [id, why])(await page.made.restore(A)), [A, undefined]);
    assert.deepEqual([await there(w, page), hasCompanion(w)], [late ? '7' : '5', true], `late ${late}, again ${again}`);
    await discard(page);
  }
});

for (const [way, back] of WAYS) both(`the same, when another one was begun before the next Delete: both come back by ${way}, one beside the other`, async (w, page) => {
  await color(w, page, 5);
  for (const what of ['made.remove', 'drafts.restore']) w.refuse.add(what);
  assert.equal((await page.made.remove(A)).draft.code, 'write-failed');
  w.refuse.clear();
  await color(w, page, 8);
  const { id, draft, beside } = await back(page, await page.made.remove(A));
  assert.deepEqual([id, draft, beside?.text], [A, undefined, STRINGS['made.draft.backBeside']]);
  assert.equal(await there(w, page), '8 +5');
});

both('the same, when another window deletes the companion after that: what waited comes with its row, too', async (w, page) => {
  const other = await w.open();
  await color(w, page, 5);
  await w.settled();
  for (const what of ['made.remove', 'drafts.restore']) w.refuse.add(what);
  assert.equal((await page.made.remove(A)).draft.code, 'write-failed');
  w.refuse.clear();
  await w.settled();
  await color(w, other, 8);
  await other.made.remove(A);
  await w.settled();
  const { id, draft, beside } = await page.made.restoreDeleted(await itsRow(page));
  assert.deepEqual([id, draft, beside?.text], [A, undefined, STRINGS['made.draft.backBeside']]);
  assert.equal(await there(w, page), '8 +5');
});

both('the same, when what waited could be saved again before the next Delete: that one comes back', async (w, page) => {
  await color(w, page, 5);
  await color(w, page, 7, { saved: false });
  for (const what of ['made.remove', 'drafts.restore', 'drafts.save']) w.refuse.add(what);
  await page.made.remove(A);
  w.refuse.clear();
  assert.equal(await there(w, page), '7');
  const { rev } = await page.made.remove(A);
  assert.equal((await itsRow(page)).draft && which((await itsRow(page)).draft.source), 7);
  assert.equal((await page.made.restore(A, rev)).id, A);
  assert.equal(await there(w, page), '7');
});

both('a companion comes back by its row, its drawing can not: the answer says so, and restore without a number brings it', async (w, page) => {
  await color(w, page, 5);
  await color(w, page, 7, { saved: false });
  await page.made.remove(A);
  for (const what of ['drafts.restore', 'drafts.save']) w.refuse.add(what);
  const back = await page.made.restoreDeleted(await itsRow(page));
  assert.deepEqual([back.id, back.draft.code, hasCompanion(w), w.kept()], [A, 'write-failed', true, []]);
  w.refuse.clear();
  assert.equal((await page.made.restore(A)).draft, undefined);
  assert.equal(await there(w, page), '7');
});

for (const [way, back] of WAYS) both(`a page that closes while several drawings come back waits for all of them, also for one whose turn hasn't come, by ${way}`, async (w, page) => {
  // 7 should be back since a Delete that failed. The host hasn't got it any more, so only this page has it, and it's discarded. Then 8 is
  // begun, and Delete takes both.
  const of = page.host.drafts, { restore } = of;
  await color(w, page, 7);
  w.refuse.add('made.remove');
  of.restore = async () => { w.refuse.add('drafts.save'); throw { code: 'not-found' }; };
  assert.ok((await page.made.remove(A)).draft);
  of.restore = restore;
  w.refuse.clear();
  await discard(page);
  await color(w, page, 8);
  const gone = await page.made.remove(A), row = await itsRow(page);
  let open, isSent = false;
  const gate = new Promise(resolve => { open = resolve; });
  of.restore = async (...args) => { await gate; return restore(...args); };
  const coming = way === 'its row' ? page.made.restoreDeleted(row) : back(page, gone);
  await settle();
  assert.deepEqual([w.kept(), page.drafts.unsent().map(({ id }) => id)], [[], [A]], '8 is on its way, and 7 is only here');
  const sent = page.drafts.flush().then(left => { isSent = true; return left; });
  await settle();
  assert.equal(isSent, false);
  open();
  assert.deepEqual([await sent, w.kept().map(([, n]) => n).sort()], [[], [7, 8]]);
  assert.equal((await coming).id, A);
});

// ---------- the answers ----------
for (const [way, back] of WAYS) both(`a drawing whose place is taken goes on beside its companion, and the answer says where and why, by ${way}`, async (w, page) => {
  const other = await w.open();
  await color(w, page, 7, { saved: false });
  const gone = await page.made.remove(A);
  await w.settled();
  other.drafts.keep(A, colored(9));
  await other.drafts.flush();
  await w.settled();
  const { id, beside, draft } = await back(page, gone);
  assert.deepEqual([id, draft, beside?.from, beside?.text], [A, undefined, A, STRINGS['made.draft.backBeside']]);
  assert.deepEqual(new Map(w.kept()), new Map([[A, 9], [beside.id, 7]]));
});

// ---------- from before the app's start ----------
for (const companionToo of [false, true]) both(`two deletions of one companion from before the start: each row has its own drawing, also when the first one could not come back${companionToo ? ', nor its companion' : ''}`, async (w, page) => {
  await color(w, page, 5);
  await page.made.remove(A);
  page = await w.restart();
  await page.host.save(A, companion(2, 'Second'), 0);
  await w.settled();
  await color(w, page, 6);
  await page.made.remove(A);
  page = await w.restart();
  const [second, first] = await rows(page);
  assert.deepEqual([second, first].map(({ rev, name, draft }) => [rev, name, which(draft.source)]), [[0, 'Second', 6], [0, 'Nova', 5]]);
  w.refuse.add('drafts.restore');
  if (companionToo) w.refuse.add('made.restore');
  const back = await page.made.restoreDeleted(second);
  assert.deepEqual([back.id, back.draft?.code, back.refused?.code], companionToo ? [undefined, undefined, 'not-restored'] : [A, 'write-failed', undefined]);
  w.refuse.clear();
  if (!companionToo) await page.made.remove(A);
  assert.equal((await page.made.restoreDeleted(first)).id, A);
  assert.deepEqual([await there(w, page), w.companions()], ['5', [[A, 1]]]);
  assert.equal((await page.made.restore(A)).id, A);
  assert.equal(await there(w, page), '5', 'and it has no other one to bring back');
  assert.ok(w.bin().includes(6));
}, ['app']);

both('the number 0 says nothing about which drawing went with which companion: that is told by the time', async (w, page) => {
  await color(w, page, 5);
  await page.made.remove(A);
  w.app.now += 600000;
  page = await w.restart();
  await page.host.save(A, companion(2, 'Second'), 0);
  await w.settled();
  await color(w, page, 6);
  await page.made.remove(A);
  page = await w.restart();
  const [second] = await rows(page);
  for (const what of ['drafts.restore', 'made.restore']) w.refuse.add(what);
  await page.made.restoreDeleted(second);
  assert.deepEqual((await rows(page)).map(({ name, draft }) => [name, which(draft.source)]), [['Second', 6], ['Nova', 5]]);
}, ['app']);

// Within the same minute, and nobody knows of it any more but the files.
for (const [what, then] of [['the next one was used', 'use'], ['the next one is unfinished', 'color'], ['nothing was drawn since', null]]) both(`after another start a discarded drawing doesn’t come back with its companion: it has a row of its own (${what})`, async (w, page) => {
  await color(w, page, 5);
  await discard(page);
  if (then) await color(w, page, 7);
  if (then === 'use') assert.deepEqual(await page.drafts.use(A, { design: build(colored(7)).design, source: colored(7), name: 'Nova' }), { id: A, became: 'kept' });
  assert.equal((await page.made.remove(A)).id, A);
  page = await w.restart();
  const row = await itsRow(page);
  assert.deepEqual([row.id, row.draft && which(row.draft.source), !!await rowOf(page, 5)], [A, then === 'color' ? 7 : null, !then || w.kind === 'app']);   // (the preview keeps one deleted file of an id)
  assert.equal((await page.made.restoreDeleted(row)).id, A);
  assert.deepEqual([await there(w, page), w.companions()], [then === 'color' ? '7' : '', [[A, then === 'use' ? 7 : 1]]]);
  const { from, source: now } = await page.drafts.open(A);
  assert.deepEqual([from, which(now)], then === 'color' ? ['draft', 7] : ['companion', then ? 7 : 1]);
});

both('the row of a companion that is pressed once more when it’s back changes nothing', async (w, page) => {
  await color(w, page, 7);
  await page.made.remove(A);
  page = await w.restart();
  const row = await itsRow(page);
  for (let times = 2; times; times--) await page.made.restoreDeleted(row);
  assert.deepEqual([await there(w, page), w.companions()], ['7', [[A, 1]]]);
});

both('a drawing that can’t be told to have gone with its companion goes all the same, and is in the list', async (w, page) => {
  await color(w, page, 7);
  w.refuse.add('drafts.save');
  const { rev } = await page.made.remove(A);
  assert.deepEqual([w.kept(), w.companions()], [[], []]);
  assert.equal((await page.made.restore(A, rev)).id, A, 'its Undo knows it anyway');
  assert.deepEqual(shown(page), [[A, 7]]);
  await page.made.remove(A);
  w.refuse.clear();
  page = await w.restart();
  assert.equal((await itsRow(page)).draft, null);
  assert.equal((await page.made.restoreDeleted(await rowOf(page, 7))).id, A);
  assert.equal(await there(w, page), '7');
});

// (With a full disk what is there can still be deleted and brought back, but nothing can be written.)
async function backOnAFullDisk(w, page) {
  await color(w, page, 7);
  const { rev } = await page.made.remove(A);
  w.refuse.add('drafts.save');
  assert.equal((await page.made.restore(A, rev)).id, A);
  assert.deepEqual(w.kept(), [[A, 7]]);
}
both('one that came back with its companion can be discarded also while nothing can be written, and has its Undo', async (w, page) => {
  await backOnAFullDisk(w, page);
  await discard(page);
  assert.deepEqual([w.kept(), hasCompanion(w)], [[], true]);
  await page.drafts.undoDiscard(A);
  w.refuse.clear();
  assert.equal(await there(w, page), '7');
});

both('one that came back while nothing could be written, and is discarded once that works again, doesn’t come along with its companion later', async (w, page) => {
  await backOnAFullDisk(w, page);
  w.refuse.clear();
  await discard(page);
  await page.made.remove(A);
  page = await w.restart();
  assert.deepEqual([(await itsRow(page)).draft, !!await rowOf(page, 7)], [null, true]);
});

// Delete asks about nothing. What another window keeps while it goes, when it can't be written that it goes along, is no longer what was seen.
for (const isFull of [false, true]) both(`Delete, while another window keeps the same drawing and the word that it goes along ${isFull ? 'or anything else can’t be written, says so and leaves both' : 'can’t be written, takes that one along and leaves this one'}`, async (w, page) => {
  const other = await w.open();
  await color(w, page, 7);
  await w.settled();
  const { drafts } = page.host, { save } = drafts;
  drafts.save = async (id, text, on) => {
    drafts.save = save;
    await other.host.drafts.save(A, writeDraft({ source: colored(9), name: 'Nine' }), on);
    await w.settled();
    if (isFull) w.refuse.add('drafts.save');
    throw { code: 'write-failed', message: 'told to refuse the word' };
  };
  const gone = await page.made.remove(A);
  assert.equal(drafts.save, save, 'it was kept meanwhile');
  if (isFull) {
    assert.deepEqual([gone.refused?.code, w.kept(), hasCompanion(w), page.drafts.unsent().map(({ id }) => id)], ['not-deleted', [[A, 9]], true, [A]]);
    w.refuse.clear();
    assert.equal(await there(w, page), '9 +7');
    return;
  }
  assert.deepEqual([gone.id, hasCompanion(w), await there(w, page)], [A, false, '+7']);
  assert.equal((await page.made.restore(A, gone.rev)).id, A);
  assert.equal(await there(w, page), '9 +7');
});

// Before the host has taken it away here, another window has discarded it, and then another one under the same id.
for (const what of ['Delete', 'Discard']) both(`the Undo of ${what} brings back what went here, not what another window has begun and discarded in its place meanwhile`, async (w, page) => {
  const other = await w.open(), { drafts } = page.host, { remove } = drafts;
  await color(w, page, 7);
  await w.settled();
  drafts.remove = async (id, on) => {
    drafts.remove = remove;
    const first = await other.host.drafts.remove(id, on), next = await other.host.drafts.save(id, writeDraft({ source: colored(9), name: 'Nine' }), first.rev);
    await other.host.drafts.remove(id, next.rev);
    await w.settled();
    return remove(id, on);
  };
  const gone = await (what === 'Delete' ? page.made.remove(A) : page.drafts.discard(A));
  assert.deepEqual([gone.id, drafts.remove, w.kept()], [A, remove, []]);
  assert.equal((await (what === 'Delete' ? page.made.restore(A, gone.rev) : page.drafts.undoDiscard(A))).id, A);
  assert.equal(await there(w, page), '7');
});

// Somebody is asked whether a file may take the companion's place, and says yes to what they saw then.
for (const [isWaiting, isBefore, when] of [[false, true, 'just before it goes'], [false, false, 'while it goes'], [true, false, 'right after what was waited for here']]) both(`Replace leaves a drawing alone that another window has kept ${when}`, async (w, page) => {
  const other = await w.open();
  await color(w, page, 7, { saved: !isWaiting });
  await w.settled();
  const { on } = (page.making ?? page.made).replacement(A, 'companion'), { drafts } = page.host, { save } = drafts;
  const writes = rev => other.host.drafts.save(A, writeDraft({ source: colored(9), name: 'Nine' }), rev);
  drafts.save = async (...args) => {
    drafts.save = save;
    if (isBefore) await writes(args[2]);
    const answer = await save(...args);
    if (!isBefore) await writes(answer.rev);
    return answer;
  };
  assert.equal((await page.made.remove(A, on)).refused?.code, 'changed');
  assert.equal(drafts.save, save, 'it was kept meanwhile');
  assert.deepEqual([w.kept().filter(([id]) => id === A), hasCompanion(w)], [[[A, 9]], true]);
});

// ---------- "Use it", and the draft it leaves behind ----------
for (const isOpen of [false, true]) both(`a draft that could not be taken away when it was used as a new companion ${isOpen ? 'stays once it is open again' : 'goes with a later save of that one'}`, async (w, page) => {
  const other = await w.open(), later = async (id, n) => { page.drafts.keep(id, colored(n)); await page.drafts.flush(); return new Map(w.kept()); };
  await color(w, page, 5);
  await other.making.changeDrawn(A, { design: build(colored(2)).design, source: colored(2), name: 'Nova' }, () => true);
  await w.settled();
  w.refuse.add('drafts.remove');
  const { id, became } = await page.drafts.use(A, { design: build(colored(5)).design, source: colored(5), name: 'Nova' });
  assert.equal(became, 'as-new');
  assert.deepEqual(await later(id, 6), new Map([[A, 5], [id, 6]]));
  w.refuse.clear();
  if (isOpen) await page.drafts.open(A);
  assert.deepEqual(await later(id, 7), new Map([...isOpen ? [[A, 5]] : [], [id, 7]]));
});

// ---------- by chance ----------
// One or two windows discard, color, use, delete and bring back, while the host refuses some of it, and the app is started
// again. What a person may expect, for each window as long as it's open: `gone` has what was taken away in it, by the Undo it
// went with, { rev (null: a discard), colors, base (what the host had of it), isOver }. Such an Undo, or its row in the
// list, brings back just that, or it's said that it can't and it can be tried again. At the end every one of them still works.
// What isn't back since a Delete that failed (rev undefined) comes with whatever brings the companion back next.
// (twice: when only half of it could come back, what this page had is here and the Undo is still offered, too. If that is
// discarded then, each of the two brings it back.)
async function byChance(kind, seed) {
  const random = randomFrom(seedOf(`taken ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)];
  const w = world(kind), gone = new Map(), trail = [], done = { back: 0, late: 0 }, painted = new Map(), twice = [];   // painted: color -> the one it's painted on
  let colors = 1, steps = 0;
  const isOn = (n, of) => { for (; n != null; n = painted.get(n)) if (n === of) return true; return false; };
  const at = page => { const it = page.drafts.all().find(({ id }) => id === A); return it ? which(it.source) : null; };
  const all = page => [...new Set([...shown(page), ...w.kept(), ...w.companions()].map(([, n]) => n))];
  const lives = page => gone.get(page).filter(({ isOver }) => !isOver);
  const open = async () => { const page = await w.open(); gone.set(page, []); return page; };
  // What is taken away here now: what was shown under the id, or, when that goes on beside it, what the host had there.
  async function takes(page, ask) {
    const was = at(page), base = w.kept().find(([id]) => id === A)?.[1] ?? null, answer = await ask();
    return { answer, base, colors: was === null ? [] : base !== null && base !== was && shown(page).some(([, n]) => n === was) ? [base] : [was] };
  }
  // An Undo or a row was asked for: what has to be there is (itself, or what was painted on it since), and nothing that
  // waits for another one, here or in the other window; or the answer says why not.
  async function brings(page, it, its, ask, what) {
    const late = what.isOwners ? lives(page).filter(({ rev }) => rev === undefined) : [], expected = [...its, ...late.flatMap(other => other.colors)];
    const before = all(page), had = at(page), answer = await ask(), after = all(page), isThere = n => after.some(m => isOn(m, n)), missing = expected.filter(n => !isThere(n));
    trail.push(`${what.name} -> ${answer.refused?.code ?? answer.draft?.code ?? answer.became ?? 'back'} [${after}]`);
    if (missing.length) assert.ok(answer.refused || answer.draft, `${missing} didn't come back, and nothing said so`);
    for (const one of new Set([it, ...late])) if (one?.colors.every(isThere)) { one.isOver = true; done.back++; }
    if ((answer.refused || answer.draft) && at(page) !== had) twice.push(at(page));
    const others = w.pages.flatMap(lives).flatMap(other => other.colors);
    // (A companion that is back has its own color, and what the host had of this one is its own too, whatever waits elsewhere.)
    const isFine = n => before.includes(n) || expected.includes(n) || n === it?.base || w.companions().some(([, m]) => m === n) || twice.some(m => isOn(n, m));
    assert.deepEqual(after.filter(n => others.includes(n) && !isFine(n)), [], 'it waits for another Undo');
  }
  const undo = (page, it) => brings(page, it, it.colors, () => (it.rev === null ? page.drafts.undoDiscard(A) : page.made.restore(A, it.rev)), { name: `Undo of ${it.rev === null ? 'the discard' : it.rev} (${it.colors})`, isOwners: it.rev !== null });
  const does = {
    async color(page) {
      const saved = chance(0.5), was = at(page) ?? w.companions().find(([id]) => id === A)?.[1] ?? null, n = colors + 1;
      if ((await page.drafts.open(A)).refused) return;
      painted.set(++colors, was);
      await color(w, page, n, { saved });
      trail.push(`color ${n} on ${was}${saved ? '' : ', not kept'}`);
    },
    async use(page) {
      const n = at(page);
      if (n === null || (await page.drafts.open(A)).refused) return;
      const { became } = await page.drafts.use(A, { design: build(colored(n)).design, source: colored(n), name: 'Nova' });
      trail.push(`use ${n} -> ${became}`);
      if (at(page) === null) for (const it of lives(page)) if (it.rev === null) it.isOver = true;   // (the next one was used)
    },
    async discard(page) {
      const { answer, ...it } = await takes(page, () => page.drafts.discard(A));
      trail.push(`discard ${it.colors} -> ${answer.refused?.code ?? 'gone'}`);
      if (answer.refused) return;
      for (const other of lives(page)) if (other.rev === null) other.isOver = true;
      gone.get(page).push({ rev: null, isOver: false, ...it });
    },
    async remove(page) {
      if (!page.making.isMade(A)) return;
      const { answer, ...it } = await takes(page, () => page.made.remove(A)), waits = lives(page).find(({ rev }) => rev === undefined);
      trail.push(`delete with ${it.colors} -> ${answer.refused?.code ?? answer.rev}${answer.draft ? ', and that is not back' : ''}`);
      if (answer.refused && !answer.draft) { for (const n of it.colors) assert.ok(all(page).some(m => isOn(m, n)), `${n} went, and its companion didn't`); return; }
      if (answer.draft) twice.push(at(page));
      if (waits) { waits.isOver = true; it.colors.push(...waits.colors.filter(n => !it.colors.some(m => isOn(m, n)))); }
      gone.get(page).push({ rev: answer.rev, isOver: false, ...it });
    },
    async undo(page) { const it = one(lives(page)); if (it) await undo(page, it); },
    async row(page) {
      const row = one((await rows(page)).filter(({ id }) => id === A));
      if (!row) return;
      const draws = row.draft ? [which(row.draft.source)] : [], it = lives(page).find(({ rev, base }) => rev === row.rev && (rev !== null || base === draws[0]));
      await brings(page, it, row.rev !== null && it ? it.colors : draws, () => page.made.restoreDeleted(row), { name: `row ${row.rev ?? 'of a drawing'} (${draws})`, isOwners: row.rev !== null });
    },
    async window(page) {
      if (w.pages.length < 2) await open(); else { gone.delete(page); w.close(page); }
      trail.push(`${w.pages.length} open`);
    },
    async restart() {
      if (kind !== 'app') return;
      gone.clear();
      gone.set(await w.restart(), []);
      trail.push('the app is started again');
    },
  };
  const OFTEN = ['color', 'color', 'color', 'discard', 'discard', 'remove', 'remove', 'undo', 'undo', 'row', 'row', 'use', 'window'];
  try {
    await (await open()).made.takeIn(companion());
    for (; steps < 30; steps++) {
      const page = one(w.pages);
      if (chance(0.25)) for (const name of ['drafts.restore', 'drafts.save', 'made.remove', 'made.restore']) if (chance(0.5)) w.refuse.add(name);
      trail.push(`\n${w.pages.indexOf(page)}${w.refuse.size ? ` (refused: ${[...w.refuse].join(', ')})` : ''}`);
      await does[chance(0.03) ? 'restart' : one(OFTEN)](page);
      w.refuse.clear();
      await w.settled();
    }
    for (const page of w.pages) for (const it of lives(page)) {
      if (it.isOver) continue;                                 // (it came with one before)
      trail.push('\nat the end');
      await undo(page, it);
      assert.ok(it.isOver, `${it.colors} can't come back any more`);
      done.late++;
      await w.settled();
    }
  } catch (error) {
    throw new Error(`${kind}, sequence ${seed} (TAKEN_START=${seed} TAKEN_RUNS=1): ${error.message}\n${trail.join(' ')}`, { cause: error });
  } finally { for (const page of [...w.pages]) w.close(page); }
  return { steps, ...done };
}
test(`${RUNS} sequences by chance in each, from number ${START}: what was taken away comes back by its own Undo, and by no other`, async () => {
  const sum = { steps: 0, back: 0, late: 0 }, wrong = [];
  await quietly(async () => {
    for (const kind of ['preview', 'app']) for (let seed = START; seed < START + RUNS; seed++) {
      try { for (const [what, n] of Object.entries(await byChance(kind, seed))) sum[what] += n; } catch (error) { wrong.push(error); }
    }
  });
  if (process.env.TAKEN_RUNS) console.log([`${JSON.stringify(sum)}, wrong: ${wrong.length}`, ...wrong.slice(1, 20).map(({ message }) => message)].join('\n\n'));
  if (wrong.length) throw wrong[0];
  if (RUNS >= 20) assert.ok(sum.back > RUNS * 4 && sum.late > RUNS, JSON.stringify(sum));   // (it does what it says)
});
