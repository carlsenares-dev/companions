// "Delete" on a line under "Couldn't be opened", asked from outside: exactly that file goes, for good, and nothing else does,
// whatever happened to it between the two presses. In the browser's storage, with several tabs.
//   node --test tools/delete-outside.test.mjs
import { bringBack, broken, browser, deletes, DRAFT_KINDS, DRAFT_STATES, entryFor, entryOf, everything, EVERY, good, idOf, isDraft, keyOf, KINDS, nameOn, settled, STATES, throwAway, troubleIn, windowOf } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import test from 'node:test';

const NEW = 'Mark new';
const put = (b, kind, id, text, rev) => b.write(keyOf(kind, id), `${rev} ${text}`);
const storeOf = (tab, kind) => (isDraft(kind) ? tab.kept.drafts : tab.kept);
const theLine = async (tab, id, kind) => { const found = (await troubleIn(tab.kept)).filter(one => one.id === id && one.key.startsWith(isDraft(kind) ? 'draft.' : 'made.')); assert.equal(found.length, 1, `${kind}: one line for ${id}`); return found[0]; };
const entry = async (tab, id, kind) => entryFor(await theLine(tab, id, kind));
const holds = (b, mark) => [...b.values.values()].some(text => text.includes(mark));
// Without the entry of this file, what is in the storage by its text.
const without = (b, ...keys) => new Map([...b.texts()].filter(([key]) => !keys.includes(key)));

// What somebody has beside it: whole files of every kind with other ids, the same id in the other place, something deleted and something that
// doesn't belong to the companions.
function beside(b, id, kind) {
  let rev = 20;
  for (const [n, other] of [...KINDS, ...DRAFT_KINDS].entries()) put(b, other, idOf(40 + n), good(other, idOf(40 + n), `Beside ${n}`), rev++);
  const other = isDraft(kind) ? 'companion' : 'drawing draft';
  put(b, other, id, good(other, id, 'Same id'), rev++);
  b.write(`made.${idOf(60)}`, `-${rev++} 1000 ${good('skin', idOf(60), 'Deleted skin')}`);
  b.write(`draft.${idOf(61)}`, `-${rev++} 1000 ${good('drawing draft', idOf(61), 'Deleted draft')}`);
  b.write(`made.${idOf(62)}`, `${rev++}`);
}

for (const isFull of [false, true]) test(`a file of each kind in each state goes for good and alone, also after the page is loaded again${isFull ? ', and with a full storage' : ''}`, async () => {
  for (const [state, kind] of EVERY) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}`;
    beside(b, id, kind);
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
    // (Full: also a damaged draft can't be put aside then.)
    b.isBlocked = isFull;
    if (isFull) b.fill();
    const tab = b.tab(), line = await theLine(tab, id, kind), before = without(b, line.key), was = isFull ? null : await everything(b);
    assert.equal(line.id, id, what);
    assert.equal(await deletes(entryFor(line)), true, what);
    assert.deepEqual(without(b, line.key), before, `${what}: everything else is there`);
    assert.ok(!holds(b, 'Mark 1'), `${what}: nothing of it is left`);
    assert.deepEqual((await troubleIn(tab.kept)).map(({ key }) => key), [], `${what}: its line is gone`);
    b.isBlocked = false; b.empty();
    const now = await everything(b);
    assert.deepEqual([now.lines, now.onPage], [[], []], what);
    if (was) assert.deepEqual([now.made, now.drafts, now.bin], [was.made, was.drafts, was.bin], what);
    assert.ok(now.bin.made.length === 1 && now.bin.drafts.length === 1, `${what}: nothing of it is among the deleted ones`);
    // Its place is free: the same id can be used again.
    await b.tab().kept.save(idOf(2), good('hat', idOf(2), NEW), 0);
    assert.ok(holds(b, NEW));
  }
});

test('all of them at once, one after the other: each press takes one, and the others stay to the end', async () => {
  const b = browser();
  for (const [n, [state, kind]] of EVERY.entries()) put(b, kind, idOf(n + 1), broken(state, kind, idOf(n + 1), `Mark ${n + 1}.`), n + 1);
  let tab = b.tab();
  const { length } = EVERY;
  for (let left = length; left > 0; left--) {
    const lines = await troubleIn(tab.kept), line = lines[(left * 7) % lines.length], before = without(b, line.key);
    assert.equal(lines.length, left);
    assert.equal(await deletes(entryFor(line)), true, line.key);
    assert.deepEqual(without(b, line.key), before);
    if (left % 5 === 0) { tab.close(); tab = b.tab(); }
  }
  assert.deepEqual((await everything(b)).lines, []);
});

// ---------- between the two presses ----------
for (const isHere of ['in the same tab', 'in another tab', 'in another tab that this one hears nothing of', 'where the browser has no locks']) test(`repaired or replaced between the two presses ${isHere}: the new one stays, and the first press counts for nothing any more`, async () => {
  for (const [state, kind] of EVERY) {
    const how = { unlocked: isHere.includes('no locks') }, id = idOf(1), what = `${state} ${kind}`;
    for (const by of [good(kind, id, NEW), broken('damaged', kind, id, NEW), broken('newer', kind, id, NEW)]) {
      const b = browser(), tab = b.tab(how);
      put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
      const line = await theLine(tab, id, kind), old = entryFor(line);
      if (isHere.includes('hears nothing')) tab.sleep();
      // Another version of the page wrote it there, under the very same number.
      const { rev } = entryOf(b.values.get(line.key));
      b.write(line.key, rev === null ? by : `${rev} ${by}`);
      if (isHere === 'in another tab') await troubleIn(b.tab(how).kept);
      assert.equal(await deletes(old), false, `${what}: it is another one now`);
      assert.ok(holds(b, NEW), `${what}: the new one stays`);
      assert.equal(await deletes(old), false, `${what}: nor does pressing again take it`);
      assert.ok(holds(b, NEW), what);
      // Asked anew, it goes, if it is one that can't be opened.
      if (by === good(kind, id, NEW)) continue;
      const again = (await troubleIn(b.tab(how).kept)).find(one => one.id === id);
      assert.equal(await deletes(entryFor(again)), true, `${what}: asked anew`);
      assert.ok(!holds(b, NEW), what);
    }
  }
});

test('repaired while the delete is under way, right before each of the times it looks at the entry: the repaired one stays', async () => {
  for (const unlocked of [false, true]) for (const [state, kind] of EVERY) {
    let isOver = false;
    for (let nth = 1; !isOver; nth++) {
      const b = browser(), id = idOf(1), tab = b.tab({ unlocked }), what = `${state} ${kind}, before look ${nth}${unlocked ? ', without locks' : ''}`;
      put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
      const line = await theLine(tab, id, kind), press = entryFor(line), { getItem } = tab.storage;
      let looks = 0;
      tab.storage.getItem = key => { if (key === line.key && ++looks === nth) b.write(key, `5 ${good(kind, id, NEW)}`); return getItem(key); };
      const went = await deletes(press);
      isOver = looks < nth;
      assert.deepEqual([went, holds(b, NEW), holds(b, 'Mark 1')], isOver ? [true, false, false] : [false, true, false], what);
      assert.ok(nth < 50 && (nth > 1 || !isOver), `${what}: it looks at all, and comes to an end`);
    }
  }
});

test('repaired by a save in another tab: the repaired file stays, with the number it got there', async () => {
  for (const kind of KINDS) for (const isAsleep of [false, true]) {
    const b = browser(), id = idOf(1), tab = b.tab(), other = b.tab();
    put(b, kind, id, broken('damaged', kind, id, 'Mark 1'), 5);
    const old = await entry(tab, id, kind), { files: [{ rev }] } = await other.kept.list();
    if (isAsleep) tab.sleep();
    const saved = await other.kept.save(id, good(kind, id, NEW), rev);
    assert.equal(await deletes(old), false, kind);
    assert.deepEqual(await other.kept.list(), { rev: saved.rev, files: [{ id, rev: saved.rev, text: good(kind, id, NEW) }] }, kind);
    if (isAsleep) tab.wake();
    assert.deepEqual((await tab.kept.list()).files.map(({ text }) => text), [good(kind, id, NEW)], kind);
    assert.deepEqual((await everything(b)).made, [[id, good(kind, id, NEW)]], kind);
  }
});

test('two tabs delete the same one: one of them did it, and what has the same id by then is not touched by the other', async () => {
  for (const [state, kind] of EVERY) for (const isAsleep of [false, true]) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}`;
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
    const one = b.tab(), first = await entry(one, id, kind), other = b.tab(), line = (await troubleIn(other.kept)).find(found => found.id === id) ?? null;
    // (A damaged drawing that the first tab has put aside is listed there only.)
    const second = line ? entryFor(line) : first;
    if (isAsleep) other.sleep();
    assert.deepEqual((await Promise.all([deletes(first), deletes(second)])).filter(Boolean).length, 1, `${what}: once`);
    assert.ok(!holds(b, 'Mark 1'), what);
    // The same file is taken in anew: neither press was for that one.
    const text = good(kind, id, NEW), fresh = b.tab();
    const { files } = await storeOf(fresh, kind).list();
    assert.deepEqual(files, [], what);
    await storeOf(fresh, kind).save(id, text, 0).catch(async error => { assert.equal(error.code, 'changed', what); await storeOf(fresh, kind).save(id, text, error.now.rev); });
    assert.deepEqual([await deletes(first), await deletes(second)], [false, false], what);
    const now = await everything(b);
    assert.deepEqual([...now.made, ...now.drafts], [[id, text]], what);
    other.wake();
  }
});

test('deleted in another tab, and an equally broken one with the same id came since: that one has to be asked for anew', async () => {
  for (const [state, kind] of EVERY) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}`, tab = b.tab();
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
    const old = await entry(tab, id, kind);
    assert.equal(await deletes(await entry(tab, id, kind)), true, what);
    put(b, kind, id, broken(state, kind, id, 'Mark 2'), 5);
    await troubleIn(tab.kept);
    assert.equal(await deletes(old), false, what);
    assert.ok(holds(b, 'Mark 2'), what);
    assert.equal(await deletes(await entry(tab, id, kind)), true, what);
    assert.ok(!holds(b, 'Mark 2'), what);
  }
});

// ---------- the numbers ----------
test('a page that still holds the number of the one that went changes nothing of what is there under that id now', async () => {
  for (const [state, kind] of EVERY) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}`;
    // It has the highest number of all, so nothing that is left says how far the numbers had come.
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 7);
    const old = b.tab(), line = await theLine(old, id, kind), held = line.rev ?? 7;
    old.sleep();
    const tab = b.tab(), its = (await troubleIn(tab.kept)).find(one => one.id === id) ?? line;
    assert.equal(await deletes(entryFor(its)), true, what);
    tab.close();
    // The page is loaded again, and the same id is used anew until the numbers have passed the one that is held.
    let text = good(kind, id, NEW), fresh = b.tab(), rev = 0;
    for (let n = 0; n < 9; n++) {
      const store = storeOf(fresh, kind);
      const saved = await store.save(id, text, rev).catch(error => { assert.deepEqual([error.code, n], ['changed', 0], what); return store.save(id, text, error.now.rev); });
      rev = saved.rev;
      for (const ask of [store => store.save(id, good(kind, id, 'From long ago'), held), store => store.remove(id, held)]) {
        const answer = await ask(storeOf(old, kind)).then(() => 'done', error => error.code);
        assert.equal(answer, 'changed', `${what}: after ${n + 1} saves, with ${rev} there and ${held} held`);
      }
      // (Its number can be another one now, so that the old one never fits; the page that saved it goes on with what the storage says.)
      const { files } = await store.list();
      assert.deepEqual(files.map(one => [one.id, one.text]), [[id, text]], `${what}: it is as it was saved`);
      assert.ok(files[0].rev !== held && files[0].rev >= rev, `${what}: ${files[0].rev} there, ${held} held`);
      rev = files[0].rev;
      text = good(kind, id, `${NEW} ${n}`);
      fresh.close(); fresh = b.tab();
    }
  }
});

test('after it is gone every tab goes on: a file with that id is taken in, changed, deleted and brought back, also after a reload', async t => {
  for (const [state, kind] of EVERY.filter(([, kind]) => KINDS.includes(kind))) {
    const b = browser(), what = `${state} ${kind}`;
    put(b, kind, idOf(1), broken(state, kind, idOf(1), 'Mark 1'), 9);
    const one = await windowOf(t, b.tab()), other = await windowOf(t, b.tab());
    assert.equal(await deletes(await entry(one.tab, idOf(1), kind)), true, what);
    await settled();
    // (A page can give it an id of its own.)
    const taken = await other.made.takeIn(good(kind, idOf(1), NEW)), { id } = taken, text = good(kind, id, NEW);
    assert.deepEqual([taken.refused, taken.ask, typeof id], [undefined, undefined, 'string'], `${what}: ${JSON.stringify(taken)}`);
    await settled();
    assert.equal((await one.made.takeIn(text)).same, true, `${what}: the first tab has it, too`);
    const third = await windowOf(t, b.tab()), gone = await throwAway(third, id);
    assert.equal(gone.id, id, `${what}: ${JSON.stringify(gone)}`);
    await settled();
    assert.deepEqual([one, other, third].map(window => nameOn(window, id) ?? null), [null, null, null], `${what}: deleted`);
    assert.equal((await bringBack(third, id)).id, id, what);
    await settled();
    assert.deepEqual((await everything(b)).made, [[id, text]], what);
    assert.deepEqual([one, other, third].map(window => [window.made.problems(), nameOn(window, id)]), Array(3).fill([[], NEW]), what);
  }
});

// ---------- the same id in several places ----------
test('a damaged copy beside a good drawing with the same id: only the copy goes, however many there are', async () => {
  const b = browser(), id = idOf(1), key = keyOf('drawing draft', id);
  for (const n of [1, 2, 3]) {
    put(b, 'drawing draft', id, broken('damaged', 'drawing draft', id, `Copy ${n}`), 5 * n);
    assert.equal((await everything(b)).lines.length, n);
  }
  put(b, 'drawing draft', id, good('drawing draft', id, 'Good one'), 30);
  put(b, 'companion', id, good('companion', id, 'Companion'), 31);
  const copies = [...b.values.keys()].filter(one => one.startsWith(`${key}.`));
  assert.equal(copies.length, 3);
  for (const [n, mark] of [[1, 'Copy 2'], [1, 'Copy 3'], [0, 'Copy 1']]) {
    const tab = b.tab(), lines = await troubleIn(tab.kept), line = lines[n], before = without(b, line.key);
    assert.ok(b.values.get(line.key).includes(mark), `${line.key}: ${mark}`);
    assert.equal(await deletes(entryFor(line)), true);
    assert.deepEqual(without(b, line.key), before);
    tab.close();
    const now = await everything(b);
    assert.deepEqual([now.drafts, now.made], [[[id, good('drawing draft', id, 'Good one')]], [[id, good('companion', id, 'Companion')]]]);
  }
  assert.deepEqual((await everything(b)).lines, []);
});

test('a copy that is gone, and another one put aside under its name since: the first press isn’t for that one', async () => {
  const b = browser(), id = idOf(1), tab = b.tab();
  put(b, 'drawing draft', id, broken('damaged', 'drawing draft', id, 'Copy 1'), 5);
  const old = await entry(tab, id, 'drawing draft'), key = (await theLine(tab, id, 'drawing draft')).key;
  assert.equal(await deletes(await entry(b.tab(), id, 'drawing draft')), true);
  put(b, 'drawing draft', id, broken('damaged', 'drawing draft', id, 'Copy 2'), 9);
  const now = await theLine(b.tab(), id, 'drawing draft');
  assert.equal(now.key, key, 'it has the same name');
  assert.equal(await deletes(old), false);
  assert.ok(holds(b, 'Copy 2'));
});

test('a companion that can’t be opened and all that belongs to it: its skins, animations and drawing stay and can be opened', async t => {
  for (const state of STATES) {
    const b = browser(), id = idOf(1), of = (kind, n, name) => good(kind, idOf(n), name).replace('"for":"bit"', `"for":"${id}"`);
    const its = [['skin', 2], ['dance', 3], ['animation', 4]].map(([kind, n]) => [kind, n, of(kind, n, `Its ${kind}`)]);
    for (const [kind, n, text] of its) put(b, kind, idOf(n), text, n + 10);
    put(b, 'drawing draft', id, good('drawing draft', id, 'Its drawing'), 21);
    put(b, 'skin draft', idOf(5), of('skin draft', 5, 'Its new skin'), 22);
    const lines = (await everything(b)).lines;                  // (what a skin for one that somebody drew is worth is another matter)
    put(b, 'companion', id, broken(state, 'companion', id, 'Mark 1'), 23);
    const window = await windowOf(t, b.tab()), before = without(b, `made.${id}`);
    assert.equal(await deletes(entryFor((await troubleIn(window.kept)).find(({ key }) => key === `made.${id}`))), true, state);
    assert.deepEqual(without(b, `made.${id}`), before, state);
    const now = await everything(b), next = await windowOf(t, b.tab());
    assert.deepEqual(now.lines, lines, state);
    assert.deepEqual(now.drafts.map(([at]) => at), [id, idOf(5)], state);
    const opened = await next.drafts.open(id);
    assert.deepEqual([opened.refused, opened.name], [undefined, 'Its drawing'], state);
  }
});

test('a drawing that can’t be opened, and the companion with the same id: that one stays as it is, on every page', async t => {
  for (const state of DRAFT_STATES) {
    const b = browser(), id = idOf(1), text = good('companion', id, 'Whole');
    put(b, 'companion', id, text, 3);
    put(b, 'drawing draft', id, broken(state, 'drawing draft', id, 'Mark 1'), 4);
    const one = await windowOf(t, b.tab()), other = await windowOf(t, b.tab());
    assert.equal(await deletes(await entry(one.tab, id, 'drawing draft')), true, state);
    await settled();
    assert.deepEqual((await everything(b)).made, [[id, text]], state);
    // It can be drawn on again in both.
    for (const window of [one, other]) assert.equal((await window.drafts.open(id)).refused, undefined, state);
    assert.deepEqual([one, other].map(window => window.made.nameOf(id)), ['Whole', 'Whole'], state);
  }
});

// ---------- the other ways ----------
// What the usual ways say of a file that can't be opened, each with the number it has: saving over it, deleting it, and bringing a deleted one back.
// The files themselves have always gone through, the drawings of a newer version never. (Only what is nested too deeply is new: it doesn't come back.)
const USUAL = {
  made: { damaged: ['done', 'done', 'done'], newer: ['done', 'done', 'done'], 'other kind': ['done', 'done', 'done'], refused: ['done', 'done', 'done'], nested: ['done', 'done', 'damaged'], long: ['done', 'newer', 'done'] },
  // (A damaged drawing is put aside when somebody asks for it, and its number isn't there any more.)
  draft: { damaged: ['changed', 'changed', 'done'], nested: ['changed', 'changed', 'damaged'], newer: ['newer', 'newer', 'done'], long: ['newer', 'newer', 'done'] },
};
test('the usual save, delete and undo do with a file that can’t be opened what they always did, and never lose one they say no to', async () => {
  const says = ask => ask.then(() => 'done', error => error.code);
  for (const [state, kind] of EVERY) {
    const id = idOf(1), key = keyOf(kind, id), text = broken(state, kind, id, 'Mark 1'), next = good(kind, id, NEW), what = `${state} ${kind}`;
    const [save, remove, restore] = USUAL[isDraft(kind) ? 'draft' : 'made'][state];
    const start = async entry => { const b = browser(); b.write(key, entry); const store = storeOf(b.tab(), kind); await store.list(); return { b, store }; };
    const isThere = (b, where) => assert.ok([...b.values].some(([one, entry]) => one.startsWith(key) && entryOf(entry).text === text && !entryOf(entry).isDeleted), `${what}: it is still there ${where}`);
    {
      const { b, store } = await start(`5 ${text}`);
      assert.equal(await says(store.save(id, next, 5)), save, `${what}: saved over it`);
      if (save === 'done') assert.deepEqual([entryOf(b.values.get(key)).text, entryOf(b.values.get(key)).isDeleted], [next, false], what);
      else isThere(b, 'after a save');
    }
    {
      const { b, store } = await start(`5 ${text}`);
      assert.equal(await says(store.remove(id, 5)), remove, `${what}: deleted as usual`);
      if (remove === 'done') {
        const gone = entryOf(b.values.get(key));
        assert.deepEqual([gone.text, gone.isDeleted], [text, true], `${what}: it can still be undone`);
        assert.equal(await says(storeOf(b.tab(), kind).restore(id, gone.rev)), restore, `${what}: Undo`);
        if (restore === 'done') isThere(b, 'after Undo');
      } else isThere(b, 'after a delete');
    }
    for (const ask of [store => store.save(id, next, 4), store => store.remove(id, 4)]) {
      const { b, store } = await start(`5 ${text}`);
      assert.equal(await says(ask(store)), save === 'newer' ? 'newer' : 'changed', `${what}: on a number from before`);
      isThere(b, 'on a number from before');
    }
    if (isDraft(kind) && remove === 'newer') for (const more of [[], [5, true]]) {
      const { b, store } = await start(`5 ${text}`);
      assert.equal(await says(store.remove(id, ...more)), 'newer', `${what}: thrown away`);
      isThere(b, 'after it was thrown away');
    }
    const { b, store } = await start(`-6 1000 ${text}`);
    assert.equal(await says(store.restore(id, 6)), restore, `${what}: brought back`);
    assert.deepEqual([entryOf(b.values.get(key)).text, entryOf(b.values.get(key)).isDeleted], [text, restore !== 'done'], `${what}: its text`);
  }
});

test('one press is for one file only when it was listed: a whole file has no line, and what is on a line of another tab is no more than that', async () => {
  const b = browser(), id = idOf(1);
  for (const kind of [...KINDS, ...DRAFT_KINDS]) put(b, kind, idOf(kind.length * 3), good(kind, idOf(kind.length * 3), kind), kind.length);
  assert.deepEqual((await everything(b)).lines, []);
  const tab = b.tab(), before = new Map(b.values);
  // A line for something that isn't there at all.
  for (const store of [tab.kept, tab.kept.drafts]) {
    const none = store.problemEntry({ id, rev: 4, problem: 'newer' });
    if (none) assert.equal(await deletes(none), false);
  }
  assert.deepEqual(b.values, before);
});

test('what is too long goes without being read, however long it is', async t => {
  const b = browser(), id = idOf(1), huge = `{"format":"companion","version":1,"note":"Mark 1","fill":"${'x'.repeat(6e6)}"}`, { parse } = JSON;
  b.write(`made.${id}`, `5 ${huge}`);
  b.write(`draft.${id}`, `6 ${huge}`);
  const tab = b.tab();
  t.mock.method(JSON, 'parse', (text, ...more) => { assert.ok(String(text).length < 1e6, 'it was read'); return parse(text, ...more); });
  await tab.kept.list();
  await tab.kept.drafts.list();
  for (const store of [tab.kept, tab.kept.drafts]) assert.equal(await deletes(store.problemEntry({ id, rev: store === tab.kept ? 5 : 6, problem: 'too-big' })), true);
  assert.ok(!holds(b, 'Mark 1'));
});
