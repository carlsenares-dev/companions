// The numbers of changes in the browser's storage where they are about to run out, asked from outside: whatever number an entry
// has, what was kept can be read, what was deleted stays deleted and can be brought back, and the next change works, in every tab
// and after the page is loaded again.
//   node --test tools/numbers-outside.test.mjs
import { broken, browser, deletes, DRAFT_KINDS, entryFor, entryOf, everything, good, HIGHEST, idOf, KINDS, settled, troubleIn, windowOf } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import test from 'node:test';

const MILLION = 1e6;
// Around the number from which a million more can't be counted, around the highest one, and beyond everything.
const NUMBERS = [...[-3, -2, -1, 0, 1, 2, 3].map(n => HIGHEST - MILLION + n), ...[-3, -2, -1, 0].map(n => HIGHEST + n), '9007199254740992', '9007199254740993', '99999999999999999999', '9'.repeat(400)].map(String);
const codeOf = ask => ask.then(() => 'done', error => error.code);
const companion = (n, name) => good('companion', idOf(n), name), draft = (n, name) => good('drawing draft', idOf(n), name);
const reads = async (b, { made = [], drafts = [], madeBin = [], draftBin = [] }, what) => {
  const now = await everything(b), sorted = all => [...all].sort();
  assert.deepEqual([now.lines, now.onPage], [[], []], `${what}: nothing is unreadable`);
  assert.deepEqual([now.made, now.drafts, now.bin], [sorted(made), sorted(drafts), { made: sorted(madeBin), drafts: sorted(draftBin) }], what);
};
// Every number in the storage is one that can be counted on from.
const numbersIn = b => [...b.values].filter(([key]) => /^(made|draft)\.my-[0-9a-z]{12}$/.test(key)).map(([, entry]) => entryOf(entry).rev);

for (const kind of [...KINDS, ...DRAFT_KINDS]) test(`${kind}: with any number it is read as it is, and can be changed, deleted and brought back`, async () => {
  const isDraft = DRAFT_KINDS.includes(kind), key = `${isDraft ? 'draft' : 'made'}.${idOf(1)}`;
  for (const number of NUMBERS) for (const isReloaded of [false, true]) {
    const b = browser(), what = `${kind} with ${number.slice(0, 20)}${isReloaded ? ', loaded again each time' : ''}`, as = (...all) => (isDraft ? { drafts: all } : { made: all }), binned = (...all) => (isDraft ? { draftBin: all } : { madeBin: all });
    const text = name => good(kind, idOf(1), name);
    b.write(key, `${number} ${text('First')}`);
    let tab = b.tab();
    const store = () => { if (isReloaded) { tab.close(); tab = b.tab(); } return isDraft ? tab.kept.drafts : tab.kept; };
    const { files } = await store().list();
    assert.deepEqual(files.map(({ text }) => text), [text('First')], what);
    await reads(b, as([idOf(1), text('First')]), what);
    let { rev } = (await store().list()).files[0];
    for (const name of ['Second', 'Third']) {
      const saved = await store().save(idOf(1), text(name), rev);
      assert.ok(Number.isSafeInteger(saved.rev) && saved.rev !== rev, what);
      rev = saved.rev;
      await reads(b, as([idOf(1), text(name)]), what);
    }
    const gone = await store().remove(idOf(1), rev);
    await reads(b, binned([idOf(1), text('Third')]), `${what}, deleted`);
    const listed = (await store().deleted()).all;
    assert.deepEqual(listed.map(one => one.rev), [gone.rev], what);
    const back = await store().restore(idOf(1), listed[0].rev);
    assert.equal(back.text, text('Third'), what);
    await reads(b, as([idOf(1), text('Third')]), `${what}, back again`);
    assert.equal((await store().save(idOf(1), text('Fourth'), back.rev)).text, text('Fourth'), what);
    await reads(b, as([idOf(1), text('Fourth')]), what);
  }
});

test('deleted with such a number: it doesn’t come back by itself, and can be brought back by somebody', async () => {
  for (const number of NUMBERS) for (const other of ['made', 'draft']) {
    const b = browser(), what = `-${number.slice(0, 20)} in ${other}`, isMade = other === 'made', text = isMade ? companion(1, 'Deleted') : draft(1, 'Deleted');
    b.write(`${other}.${idOf(1)}`, `-${number} 1000 ${text}`);
    b.write(`made.${idOf(2)}`, `3 ${companion(2, 'There')}`);
    const bin = isMade ? { madeBin: [[idOf(1), text]] } : { draftBin: [[idOf(1), text]] }, there = [idOf(2), companion(2, 'There')];
    await reads(b, { made: [there], ...bin }, what);
    const tab = b.tab(), store = isMade ? tab.kept : tab.kept.drafts;
    // Others are saved and deleted beside it.
    const saved = await tab.kept.save(idOf(3), companion(3, 'New'), 0);
    await reads(b, { made: [there, [idOf(3), companion(3, 'New')]], ...bin }, what);
    await tab.kept.remove(idOf(3), saved.rev);
    const all = isMade ? { madeBin: [...bin.madeBin, [idOf(3), companion(3, 'New')]] } : { ...bin, madeBin: [[idOf(3), companion(3, 'New')]] };
    await reads(b, { made: [there], ...all }, what);
    const listed = (await store.deleted()).all.find(one => one.id === idOf(1)), back = await store.restore(idOf(1), listed.rev);
    assert.equal(back.text, text, what);
    await reads(b, isMade ? { made: [there, [idOf(1), text]], madeBin: [[idOf(3), companion(3, 'New')]] } : { made: [there], drafts: [[idOf(1), text]], madeBin: [[idOf(3), companion(3, 'New')]] }, what);
    const again = await store.remove(idOf(1), back.rev);
    assert.equal((await (isMade ? b.tab().kept : b.tab().kept.drafts).restore(idOf(1), again.rev)).text, text, `${what}: and once more, after a reload`);
  }
});

test('only a number is left of a deleted one: it is no file, and its id can be used again', async () => {
  for (const number of NUMBERS) for (const other of ['made', 'draft']) {
    const b = browser(), what = `${number.slice(0, 20)} in ${other}`, isMade = other === 'made', text = isMade ? companion(1, 'Again') : draft(1, 'Again');
    b.write(`${other}.${idOf(1)}`, number);
    b.write(`made.${idOf(2)}`, `3 ${companion(2, 'There')}`);
    const there = [idOf(2), companion(2, 'There')];
    await reads(b, { made: [there] }, what);
    const tab = b.tab(), store = isMade ? tab.kept : tab.kept.drafts;
    await store.list();
    const saved = await store.save(idOf(1), text, 0).catch(error => { assert.equal(error.code, 'changed', what); return store.save(idOf(1), text, error.now.rev); });
    await reads(b, isMade ? { made: [there, [idOf(1), text]] } : { made: [there], drafts: [[idOf(1), text]] }, what);
    await store.remove(idOf(1), saved.rev);
    await reads(b, { made: [there], ...(isMade ? { madeBin: [[idOf(1), text]] } : { draftBin: [[idOf(1), text]] }) }, what);
  }
});

test('all kinds of entries with such numbers together: nothing of any of them is lost while the others change, in two tabs', async () => {
  for (const number of NUMBERS) {
    const b = browser(), what = number.slice(0, 20), same = n => (number.length > 16 ? number : String(BigInt(number) - BigInt(n)));
    b.write(`made.${idOf(1)}`, `${same(0)} ${companion(1, 'One')}`);
    b.write(`made.${idOf(2)}`, `${same(1)} ${good('hat', idOf(2), 'Two')}`);
    b.write(`made.${idOf(3)}`, `-${same(2)} 1000 ${good('skin', idOf(3), 'Three')}`);
    b.write(`made.${idOf(4)}`, same(3));
    b.write(`draft.${idOf(1)}`, `${same(0)} ${draft(1, 'Drawing')}`);
    b.write(`draft.${idOf(5)}`, `-${same(1)} 2000 ${good('skin draft', idOf(5), 'Five')}`);
    b.write(`draft.${idOf(6)}`, same(2));
    const tabs = [b.tab(), b.tab()], made = new Map([[idOf(1), companion(1, 'One')], [idOf(2), good('hat', idOf(2), 'Two')]]);
    const rest = { drafts: [[idOf(1), draft(1, 'Drawing')]], madeBin: [[idOf(3), good('skin', idOf(3), 'Three')]], draftBin: [[idOf(5), good('skin draft', idOf(5), 'Five')]] };
    await reads(b, { made: [...made], ...rest }, what);
    for (let n = 0; n < 6; n++) {
      const { kept } = tabs[n % 2], { files } = await kept.list(), its = files.find(({ id }) => id === idOf(1)), text = companion(1, `Change ${n}`);
      await kept.save(idOf(1), text, its.rev);
      made.set(idOf(1), text);
      await reads(b, { made: [...made], ...rest }, `${what}, change ${n}`);
      const revs = numbersIn(b);
      assert.ok(revs.every(rev => Number.isSafeInteger(rev)), `${what}: ${revs}`);
      if (n === 3) { tabs[1].close(); tabs[1] = b.tab(); }
    }
  }
});

test('the numbers go over the line while a page is open: each change is still newer than the one before for a page that hears of them, or is told as it is', async t => {
  for (const start of [-4, -2, -1, 0]) {
    const b = browser(), what = `begun at ${start}`;
    b.write(`made.${idOf(1)}`, `${HIGHEST - MILLION + start} ${companion(1, 'Name 0')}`);
    b.write(`made.${idOf(2)}`, `2 ${good('hat', idOf(2), 'A hat')}`);
    const one = await windowOf(t, b.tab()), other = await windowOf(t, b.tab());
    for (let n = 1; n <= 10; n++) {
      const window = n % 3 ? one : other;
      const { rev } = (await window.kept.list()).files.find(({ id }) => id === idOf(1));
      await window.kept.save(idOf(1), companion(1, `Name ${n}`), rev);
      await settled();
      // What the pages show, not only what is in the storage.
      assert.deepEqual([one, other].map(({ made }) => made.nameOf(idOf(1))), [`Name ${n}`, `Name ${n}`], `${what}, change ${n}`);
      await reads(b, { made: [[idOf(1), companion(1, `Name ${n}`)], [idOf(2), good('hat', idOf(2), 'A hat')]] }, `${what}, change ${n}`);
    }
    // And as a person would do it: deleted here, brought back there.
    const gone = await one.made.remove(idOf(1));
    assert.equal(gone.refused, undefined, `${what}: ${JSON.stringify(gone)}`);
    await settled();
    assert.equal(other.made.nameOf(idOf(1)) ?? null, null, what);
    const row = (await other.made.deleted()).rows.find(({ id }) => id === idOf(1)), back = await other.made.restoreDeleted(row);
    assert.equal(back.refused, undefined, `${what}: ${JSON.stringify(back)}`);
    await settled();
    assert.deepEqual([one, other].map(({ made }) => made.nameOf(idOf(1))), ['Name 10', 'Name 10'], what);
  }
});

test('Undo of a deletion near the highest number: in the same page, and after it was loaded again', async t => {
  for (const number of NUMBERS) for (const isReloaded of [false, true]) {
    const b = browser(), what = `${number.slice(0, 20)}${isReloaded ? ', loaded again' : ''}`;
    b.write(`made.${idOf(1)}`, `${number} ${companion(1, 'One')}`);
    b.write(`draft.${idOf(1)}`, `${number} ${draft(1, 'Its drawing')}`);
    const window = await windowOf(t, b.tab()), gone = await window.made.remove(idOf(1));
    assert.equal(gone.refused, undefined, `${what}: ${JSON.stringify(gone)}`);
    assert.deepEqual([(await everything(b)).made, (await everything(b)).drafts], [[], []], what);
    const next = isReloaded ? await windowOf(t, b.tab()) : window;
    const back = isReloaded ? await next.made.restoreDeleted((await next.made.deleted()).rows[0]) : await window.made.restore(idOf(1), gone.rev);
    assert.deepEqual([back.refused, back.draft], [undefined, undefined], `${what}: ${JSON.stringify(back)}`);
    const now = await everything(b);
    assert.deepEqual([now.made, now.drafts.length, now.lines], [[[idOf(1), companion(1, 'One')]], 1, []], what);
    assert.ok(now.drafts[0][1].includes('Its drawing'), what);
  }
});

test('whoever holds a number from before is refused with "changed", and nothing goes over what is there', async () => {
  for (const number of NUMBERS) for (const other of ['made', 'draft']) {
    const b = browser(), isMade = other === 'made', of = tab => (isMade ? tab.kept : tab.kept.drafts), text = name => (isMade ? companion : draft)(1, name), what = `${number.slice(0, 20)} in ${other}`;
    b.write(`${other}.${idOf(1)}`, `${number} ${text('First')}`);
    const old = b.tab(), [{ rev: held }] = (await of(old).list()).files;
    old.sleep();
    let there = text('First');
    for (let n = 0; n < 12; n++) {
      const tab = b.tab(), [{ rev }] = (await of(tab).list()).files;
      there = text(`Change ${n}`);
      await of(tab).save(idOf(1), there, rev);
      tab.close();
      const numbers = new Set([held, Number(number), Number(number) + 1, 0, 1].filter(Number.isSafeInteger)), [{ rev: now }] = (await of(b.tab()).list()).files;
      for (const on of numbers) if (on !== now) for (const ask of [store => store.save(idOf(1), text('From long ago'), on), store => store.remove(idOf(1), on)]) {
        assert.equal(await codeOf(ask(of(old))), 'changed', `${what}: after ${n + 1} changes, on ${on} while ${now} is there`);
      }
      assert.notEqual(now, held, `${what}: the number that is held isn't given again`);
      assert.deepEqual((await of(b.tab()).list()).files.map(one => one.text), [there], what);
    }
  }
});

test('with a full storage nothing with such a number is lost, and it goes on when there is room', async () => {
  for (const number of NUMBERS) {
    const b = browser(), what = number.slice(0, 20);
    b.write(`made.${idOf(1)}`, `${number} ${companion(1, 'One')}`);
    b.write(`made.${idOf(2)}`, `-${number} 1000 ${companion(2, 'Two')}`);
    b.write(`draft.${idOf(1)}`, `${number} ${draft(1, 'Drawing')}`);
    b.isBlocked = true;
    const before = b.texts(), tab = b.tab(), [{ rev, text }] = (await tab.kept.list()).files;
    assert.equal(text, companion(1, 'One'), what);
    assert.deepEqual((await tab.kept.drafts.list()).files.map(one => one.text), [draft(1, 'Drawing')], what);
    assert.notEqual(await codeOf(tab.kept.save(idOf(1), companion(1, 'Changed'), rev)), 'done', what);
    assert.deepEqual(b.texts(), before, `${what}: nothing could be written`);
    b.isBlocked = false;
    await reads(b, { made: [[idOf(1), companion(1, 'One')]], drafts: [[idOf(1), draft(1, 'Drawing')]], madeBin: [[idOf(2), companion(2, 'Two')]] }, what);
    const next = b.tab(), [now] = (await next.kept.list()).files;
    await next.kept.save(idOf(1), companion(1, 'Changed'), now.rev);
    await reads(b, { made: [[idOf(1), companion(1, 'Changed')]], drafts: [[idOf(1), draft(1, 'Drawing')]], madeBin: [[idOf(2), companion(2, 'Two')]] }, what);
  }
});

test('a file that can’t be opened with such a number: its Delete takes it and nothing else', async () => {
  for (const number of NUMBERS) for (const [state, kind] of [['newer', 'companion'], ['long', 'hat'], ['nested', 'skin'], ['damaged', 'drawing draft'], ['newer', 'skin draft']]) {
    const b = browser(), isDraft = DRAFT_KINDS.includes(kind), what = `${state} ${kind} with ${number.slice(0, 20)}`;
    b.write(`${isDraft ? 'draft' : 'made'}.${idOf(1)}`, `${number} ${broken(state, kind, idOf(1), 'Mark 1')}`);
    b.write(`made.${idOf(2)}`, `${number} ${companion(2, 'Two')}`);
    b.write(`draft.${idOf(3)}`, `-${number} 1000 ${draft(3, 'Three')}`);
    const tab = b.tab(), lines = await troubleIn(tab.kept);
    assert.equal(lines.length, 1, what);
    assert.equal(lines[0].problem, { newer: 'newer', long: isDraft ? 'newer' : 'too-big' }[state] ?? 'damaged', what);
    assert.equal(await deletes(entryFor(lines[0])), true, what);
    await reads(b, { made: [[idOf(2), companion(2, 'Two')]], draftBin: [[idOf(3), draft(3, 'Three')]] }, what);
    const saved = await tab.kept.save(idOf(4), companion(4, 'Four'), 0);
    assert.ok(Number.isSafeInteger(saved.rev), what);
    await reads(b, { made: [[idOf(2), companion(2, 'Two')], [idOf(4), companion(4, 'Four')]], draftBin: [[idOf(3), draft(3, 'Three')]] }, what);
  }
});
