// Where the preview keeps a person's own companions, and the drawings they still work on (preview/kept.js): in the
// browser's storage, for every tab.
// node --test tools/kept.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, MAX_FILE, MOST_MADE, writeDraft } from '../engine/made-file.js';
import { emptySource, paint } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { follow } from '../runtime/follow.js';

const id = n => `my-${String(n).padStart(12, '0')}`;

// A browser's storage, its locks and its tabs: a change in one is an event in the others.
function browser({ room = Infinity } = {}) {
  const values = new Map(), tabs = [];
  const size = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  const lines = new Map(), written = [], how = { blocked: false };   // (blocked: whatever is written is refused for want of room, or only what is written to that key)
  const locks = { request(name, job) { const answer = (lines.get(name) ?? Promise.resolve()).then(job); lines.set(name, answer.catch(() => {})); return answer; } };
  function tab({ asleep = false } = {}) {                      // (asleep: it hears of no change in another one)
    const page = new EventTarget(), heard = [], screen = [];
    const others = (key, newValue) => { for (const one of tabs) if (one !== page) one.dispatchEvent(Object.assign(new Event('storage'), { key, newValue, storageArea: one.storage })); };
    const storage = page.storage = {
      get length() { return values.size; },
      key: i => [...values.keys()][i] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        if (how.blocked === true || how.blocked === key || size() - (values.get(key)?.length ?? 0) + value.length > room) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        values.set(key, value);
        written.push(key);
        others(key, value);
      },
      removeItem(key) { if (values.delete(key)) others(key, null); },
      clear() { values.clear(); others(null, null); },
    };
    if (!asleep) tabs.push(page);
    const kept = createKept({ storage, page, locks, setOnScreen: (one, on) => screen.push([one, on]) });
    kept.subscribe(change => heard.push(change));
    return { kept, storage, heard, screen };
  }
  return { tab, values, written, lines, how, room: n => { room = n; } };
}
const createHere = () => ({ kept: createKept({ setOnScreen() {} }) });   // (without a storage: a browser's is full long before)
const all = async ({ kept }) => Object.fromEntries((await kept.list()).files.map(f => [f.id, f.text]));
const change = (n, rev, text) => ({ id: id(n), rev, text });

test('they are there again when the page is loaded again, and nothing else of the storage is', async () => {
  const { tab, values } = browser();
  values.set('onScreen', '[]').set('made.other', 'x').set('companion.' + id(1), '{}');
  const first = tab();
  assert.deepEqual(await first.kept.list(), { rev: 0, files: [] });
  assert.deepEqual(await first.kept.save(id(1), 'one', 0), change(1, 1, 'one'));
  await first.kept.save(id(2), 'two', 0);
  await first.kept.save(id(1), 'one, changed\non two lines', 1);
  assert.deepEqual(await first.kept.remove(id(2), 2), change(2, 4, null));
  await first.kept.setOnScreen(id(1), true);
  assert.deepEqual(first.screen, [[id(1), true]]);
  assert.deepEqual(await tab().kept.list(), { rev: 4, files: [change(1, 3, 'one, changed\non two lines')] });
  assert.deepEqual(await first.kept.restore(id(2), 4), change(2, 5, 'two'));
  assert.deepEqual(await tab().kept.list(), { rev: 5, files: [change(1, 3, 'one, changed\non two lines'), change(2, 5, 'two')] });
  assert.equal(values.get('companion.' + id(1)), '{}', 'its settings are not touched');
});

test('a change in one tab shows in the others, once', async () => {
  const { tab } = browser(), one = tab(), other = tab();
  await one.kept.save(id(1), 'one', 0);
  await other.kept.save(id(1), 'two', 1);
  await one.kept.remove(id(1), 2);
  assert.deepEqual([await all(one), await all(other)], [{}, {}]);
  const said = [change(1, 1, 'one'), change(1, 2, 'two'), change(1, 3, null)];
  assert.deepEqual([one.heard, other.heard], [said, said]);
  await other.kept.restore(id(1), 3);                          // (from there too)
  assert.deepEqual(await all(other), { [id(1)]: 'two' }, 'as it was last');
});

test('two tabs that change the same one: the later save is refused, and what is kept comes with that', async () => {
  const { tab } = browser(), one = tab(), other = tab();
  await one.kept.save(id(1), 'one', 0);
  const both = await Promise.allSettled([one.kept.save(id(1), 'from here', 1), other.kept.save(id(1), 'from there', 1)]);
  assert.deepEqual([both[0].value, both[1].reason.code, both[1].reason.now], [change(1, 2, 'from here'), 'changed', change(1, 2, 'from here')]);
  // A save that was on its way when the other tab deleted it doesn't bring it back.
  const late = await Promise.allSettled([one.kept.remove(id(1), 2), other.kept.save(id(1), 'late', 2)]);
  assert.deepEqual([late[1].reason.code, late[1].reason.now], ['changed', change(1, 3, null)]);
  await assert.rejects(tab().kept.save(id(1), 'later still', 0), { code: 'changed' });
  assert.deepEqual([await all(one), await all(other)], [{}, {}]);
  // Deleted here, made anew there on top of that and deleted again: an undo here doesn't bring the old one back.
  await other.kept.save(id(1), 'anew', 3);
  await other.kept.remove(id(1), 4);
  await assert.rejects(one.kept.restore(id(1), 3), { code: 'changed', now: change(1, 5, null) });
  assert.equal((await one.kept.restore(id(1), 5)).text, 'anew');
});

test('what was deleted can be brought back after the page was loaded again, once', async () => {
  const { tab, values } = browser(), first = tab();
  await first.kept.save(id(1), 'one\nand two', 0);
  await first.kept.drafts.save(id(1), draft('One'), 0);
  await first.kept.remove(id(1), 1);
  await first.kept.drafts.remove(id(1), 1);
  const second = tab(), [listed] = (await second.kept.drafts.deleted()).all;
  assert.deepEqual([listed.id, listed.rev, listed.text], [id(1), 2, draft('One')]);
  assert.deepEqual(await second.kept.list(), { rev: 2, files: [] });
  assert.deepEqual(await second.kept.restore(id(1), 2), change(1, 3, 'one\nand two'));
  assert.equal((await second.kept.drafts.restore(id(1), 2)).text, draft('One'));
  assert.equal(values.get('made.' + id(1)), '3 one\nand two', 'nothing of the deletion is left');
  await assert.rejects(tab().kept.restore(id(1), 3), { code: 'not-found' });
});

test('a delete and an undo are one write each, so a page that goes away between two loses nothing; and both kinds wait for each other', async () => {
  const { tab, written, lines } = browser(), { kept } = tab();
  await kept.save(id(1), 'one', 0);
  await kept.drafts.save(id(1), draft('One'), 0);
  written.length = 0;
  await kept.remove(id(1), 1);
  await kept.drafts.remove(id(1), 1);
  await kept.restore(id(1), 2);
  await kept.drafts.restore(id(1), 2);
  assert.deepEqual(written, ['made.', 'draft.', 'made.', 'draft.'].map(kind => kind + id(1)));
  assert.equal(lines.size, 1, 'one lock: a save of one kind can take the text of a deleted one of the other');
});

test('cleared, and the numbers begin again: what comes back is what is there, not what another tab remembers', async () => {
  const { tab, values } = browser(), { drafts } = tab({ asleep: true }).kept;
  await drafts.save(id(1), draft('Long ago'), 0);
  await drafts.remove(id(1), 1);
  values.clear();
  const other = tab().kept.drafts;
  await other.save(id(1), draft('New'), 0);
  await other.remove(id(1), 1);
  assert.deepEqual((await drafts.deleted()).all.map(({ rev, text }) => [rev, text]), [[2, draft('New')]]);
  assert.deepEqual(await drafts.restore(id(1), 2), change(1, 3, draft('New')));
});

test('an entry whose number can\'t be one hides nothing that was deleted', async () => {
  const { tab, values } = browser(), { drafts } = tab().kept;
  await drafts.save(id(1), draft('One'), 0);
  values.set('draft.' + id(2), `-9999999999999999999 5 ${draft('Two')}`);
  await quietly(() => drafts.remove(id(1), 1));
  assert.deepEqual((await tab().kept.drafts.deleted()).all.map(one => [one.id, one.text]), [[id(1), draft('One')]]);
});

test('of the deleted ones the 50 newest of a kind stay', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 });
  const { tab, values } = browser(), { kept } = tab();
  await kept.drafts.save(id(0), draft('One'), 0);
  await kept.drafts.remove(id(0), 1);
  for (let n = 1; n <= 52; n++) { t.mock.timers.setTime(1000 - n); const { rev } = await kept.save(id(n), 'x', 0); await kept.remove(id(n), rev); }
  const gone = [...values].filter(([, entry]) => entry.startsWith('-')).map(([key]) => key);
  assert.deepEqual([gone.length, gone.includes('draft.' + id(0)), gone.includes('made.' + id(1)), gone.includes('made.' + id(51))], [51, true, true, false]);
  assert.match(values.get('made.' + id(51)), /^\d+$/, 'that it was deleted is still known');
});

test('a full storage: a save takes the place of what was deleted longest ago, and of nothing when it doesn\'t fit anyway', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 });
  const { tab, values, how, room } = browser({ room: 900 }), { kept } = tab(), gone = () => [1, 2, 3].filter(n => values.get('made.' + id(n)).startsWith('-'));
  for (const n of [1, 2, 3]) { t.mock.timers.setTime(n * 1000); const { rev } = await kept.save(id(n), String(n).repeat(200), 0); await kept.remove(id(n), rev); }
  assert.deepEqual(gone(), [1, 2, 3]);
  await assert.rejects(kept.save(id(4), 'x'.repeat(2000), 0), { code: 'write-failed' });
  assert.deepEqual(gone(), [1, 2, 3], 'too long for all of it: they are still there');
  how.blocked = true;
  await assert.rejects(kept.save(id(4), 'x', 0), { code: 'write-failed' });
  how.blocked = false;
  assert.deepEqual(gone(), [1, 2, 3], 'nothing can be written at all: nor is anything taken away');
  await kept.save(id(4), 'x'.repeat(300), 0);
  assert.deepEqual(gone(), [2, 3]);
  await kept.save(id(5), 'x'.repeat(200), 0);
  assert.deepEqual(gone(), [3]);
  // One that comes back needs no room of its own, and takes nobody else's.
  room([...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0));
  assert.equal((await tab().kept.restore(id(3), 6)).text, '3'.repeat(200));
  // Without room even for the time of it a delete is one all the same, and this page can undo it.
  const { rev } = (await kept.list()).files.find(file => file.id === id(4)), full = [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  room(full + 1);                                              // (the next numbers are a digit longer)
  const { rev: deletion } = await kept.remove(id(4), rev);
  assert.match(values.get('made.' + id(4)), /^\d+$/);
  assert.equal((await kept.restore(id(4), deletion)).text, 'x'.repeat(300));
});

test('what changes in the storage in another way is a change with a number of its own', async () => {
  const { tab, values } = browser();
  values.set('made.' + id(2), '{"without":"a number"}');
  const one = tab(), other = tab();
  assert.deepEqual(await one.kept.list(), { rev: 1, files: [change(2, 1, '{"without":"a number"}')] });
  await one.kept.save(id(1), 'one', 0);
  await other.kept.list();
  // Somebody emptied the browser's storage: they are gone in every tab, and stay gone for a save that was on its way.
  one.storage.clear();
  assert.deepEqual([await all(other), await all(one)], [{}, {}]);
  assert.deepEqual(other.heard.slice(-2), [change(2, 3, null), change(1, 4, null)]);
  assert.deepEqual(one.heard.slice(-2), [change(2, 3, null), change(1, 4, null)]);
  await assert.rejects(one.kept.save(id(1), 'late', 2), { code: 'changed' });
  // Two tabs wrote with the same number, one not having seen the other's yet: both end with what is in the storage.
  await one.kept.save(id(3), 'mine', 0);
  await other.kept.list();
  values.set('made.' + id(3), '5 theirs');
  assert.deepEqual([await all(one), await all(other)], [{ [id(3)]: 'theirs' }, { [id(3)]: 'theirs' }]);
  assert.deepEqual([one.heard.at(-1), other.heard.at(-1)], [change(3, 6, 'theirs'), change(3, 6, 'theirs')]);
});

test('a number that can not be a count of changes is damage, and the others go on counting', async () => {
  for (const number of ['9007199254740991', '9007199254740993', '99999999999999999', '9'.repeat(400)]) {
    const { tab, values } = browser();
    values.set('made.' + id(1), `${number} text`).set('made.' + id(2), '5 two').set('made.' + id(3), number);
    const one = tab(), other = tab();
    const { rev, files } = await one.kept.list();
    assert.ok(rev < 10, `${number}: ${rev}`);
    assert.deepEqual(files.find(f => f.id === id(2)), change(2, 5, 'two'));
    assert.equal(files.find(f => f.id === id(1)).text, `${number} text`, 'nothing of it is lost');
    const saved = await other.kept.save(id(2), 'two, changed', 5);
    assert.ok(saved.rev > 5 && saved.rev < 10, `${number}: ${saved.rev}`);
    const again = await one.kept.save(id(2), 'and again', saved.rev);
    assert.equal(again.rev, saved.rev + 1);
    assert.deepEqual([await all(one), await all(other)].map(files => files[id(2)]), ['and again', 'and again']);
    assert.equal((await one.kept.list()).rev, again.rev, 'reading it changes nothing');
  }
});

test('a full storage, too many, and what is not there answer like the app', async () => {
  const { tab } = browser({ room: 60 }), { kept, heard } = tab();
  await kept.save(id(1), 'one', 0);
  await assert.rejects(kept.save(id(2), 'x'.repeat(100), 0), { code: 'write-failed', now: change(2, 0, null) });
  await assert.rejects(kept.save(id(1), 'x'.repeat(100), 1), { code: 'write-failed', now: change(1, 1, 'one') });
  await assert.rejects(kept.save('bit', 'one', 0), error => error.code === 'bad-id' && !('now' in error));
  await assert.rejects(kept.remove(id(3), 0), { code: 'not-found' });
  await assert.rejects(kept.restore(id(3), 0), { code: 'not-found' });
  assert.deepEqual([heard, (await kept.list()).files], [[change(1, 1, 'one')], [change(1, 1, 'one')]], 'and nothing has changed');

  const many = browser().tab().kept;
  for (let n = 0; n < LIMITS.count; n++) await many.save(id(n), 'x', 0);
  await assert.rejects(many.save(id(LIMITS.count), 'x', 0), { code: 'too-many' });
  const { rev } = await many.save(id(1), 'changed', 2), gone = await many.remove(id(1), rev);
  await many.save(id(LIMITS.count), 'x', 0);
  await assert.rejects(many.restore(id(1), gone.rev), { code: 'too-many' });
});

test('what one builds on: a delete and an undo name it too, and what is refused changes nothing', async () => {
  const { kept, heard } = browser().tab();
  await kept.save(id(1), 'one', 0);
  await kept.save(id(1), 'two', 1);
  for (const on of [undefined, 0, 1, 3]) await assert.rejects(kept.remove(id(1), on), { code: 'changed', now: change(1, 2, 'two') });
  await kept.remove(id(1), 2);
  for (const on of [undefined, 0, 2, 4]) await assert.rejects(kept.restore(id(1), on), { code: 'changed', now: change(1, 3, null) });
  await assert.rejects(kept.remove(id(1), 3), { code: 'not-found' });
  await assert.rejects(kept.remove('bit', 0), error => error.code === 'bad-id' && !('now' in error));
  await assert.rejects(kept.restore('bit', 0), { code: 'bad-id' });
  // Brought back and deleted again: an undo of the first delete is late.
  await kept.restore(id(1), 3);
  await kept.remove(id(1), 4);
  await assert.rejects(kept.restore(id(1), 3), { code: 'changed', now: change(1, 5, null) });
  assert.deepEqual(heard, [change(1, 1, 'one'), change(1, 2, 'two'), change(1, 3, null), change(1, 4, 'two'), change(1, 5, null)]);
});

test('how long one may be, and all of them together, in bytes', async () => {
  const { kept } = createHere(), full = 'x'.repeat(LIMITS.file), most = LIMITS.together / LIMITS.file;
  await assert.rejects(kept.save(id(1), 'ü'.repeat(LIMITS.file / 2) + 'x', 0), error => error.code === 'too-big' && !('now' in error));
  await kept.save(id(0), 'ü'.repeat(LIMITS.file / 2), 0);
  for (let n = 1; n < most; n++) await kept.save(id(n), full, 0);
  await assert.rejects(kept.save(id(most), 'x', 0), { code: 'too-much', now: change(most, 0, null) });
  // The same length and less always have room; what one gives back another can take, and an undo counts too.
  const last = await kept.save(id(1), full.replace('x', 'y'), 2), less = await kept.save(id(1), full.slice(1), last.rev);
  await kept.save(id(most), 'x', 0);
  await assert.rejects(kept.save(id(1), full, less.rev), { code: 'too-much', now: change(1, less.rev, full.slice(1)) });
  const gone = await kept.remove(id(most), less.rev + 1);
  await kept.save(id(1), full, less.rev);
  await assert.rejects(kept.restore(id(most), gone.rev), { code: 'too-much' });
});

test('one that is too long to be read isn\'t deleted, as in the app; the longest that can be is', async () => {
  const { tab, values } = browser(), { kept, heard } = tab(), full = 'ü'.repeat(LIMITS.file / 2), entry = `7 ${full}x`;
  values.set(`made.${id(1)}`, entry);
  await kept.list();
  assert.deepEqual(heard, [change(1, 7, full + 'x')]);
  await assert.rejects(kept.remove(id(1), 6), { code: 'changed' });
  await assert.rejects(kept.remove(id(1), 7), { code: 'newer' });
  assert.deepEqual([values.get(`made.${id(1)}`), heard.length], [entry, 1]);
  const { rev } = await kept.save(id(2), full, 0);
  assert.equal((await kept.remove(id(2), rev)).text, null);
});

test('what somebody else wrote is never gone over unseen, also when the storage has no room for its number', async () => {
  for (const [what, act] of [['save', kept => kept.save(id(1), 'mine', 1)], ['delete', kept => kept.remove(id(1), 1)]]) {
    const { tab, values } = browser({ room: 60 }), { kept, heard } = tab();
    await kept.save(id(1), 'one', 0);
    // Longer than there is room for (this one doesn't ask), under the same number.
    const theirs = '1 ' + 'theirs '.repeat(10), text = theirs.slice(2);
    values.set('made.' + id(1), theirs);
    const { error } = console;
    console.error = () => {};
    try {
      await assert.rejects(act(kept), { code: 'changed', now: change(1, 2, text) }, what);
      assert.equal(values.get('made.' + id(1)), theirs, 'it is still there');
      assert.deepEqual(heard, [change(1, 1, 'one'), change(1, 2, text)], 'the page hears of it');
      // Once it knows it, it can go on; looking again changes nothing.
      assert.deepEqual(await kept.list(), { rev: 2, files: [change(1, 2, text)] });
      assert.deepEqual(await kept.save(id(1), 'mine', 2), change(1, 3, 'mine'));
    } finally { console.error = error; }
    assert.equal(values.get('made.' + id(1)), '3 mine');
    assert.equal(heard.length, 3);
  }
});

test('a number that could not be written is not used up: every tab goes on counting from what is kept', async () => {
  const { tab } = browser({ room: 200 }), one = tab(), other = tab();
  await one.kept.save(id(1), 'one', 0);
  await assert.rejects(one.kept.save(id(2), 'x'.repeat(200), 0), { code: 'write-failed', now: change(2, 0, null) });
  assert.equal((await one.kept.list()).rev, 1);
  assert.deepEqual(await other.kept.save(id(1), 'two', 1), change(1, 2, 'two'));
  assert.deepEqual(await one.kept.save(id(1), 'three', 2), change(1, 3, 'three'));
  assert.deepEqual([one.heard, other.heard].map(heard => heard.map(({ rev }) => rev)), [[1, 2, 3], [1, 2, 3]]);
});

test('without a storage, or without locks, they are kept all the same', async () => {
  const { tab, values } = browser(), { storage } = tab();
  for (const kept of [createKept({ setOnScreen() {} }), createKept({ setOnScreen() {}, storage })]) {
    await kept.save(id(1), 'one', 0);
    assert.deepEqual(await kept.list(), { rev: 1, files: [change(1, 1, 'one')] });
    await kept.remove(id(1), 1);
    await kept.restore(id(1), 2);
    assert.deepEqual(await kept.list(), { rev: 3, files: [change(1, 3, 'one')] });
  }
  assert.equal(values.get('made.' + id(1)), '3 one');
});

// ---------- drafts ----------
const RED = paint(emptySource(), 'front', [[3, 3]], '#ff0000'), draft = (name, more) => JSON.stringify({ ...JSON.parse(writeDraft({ name, source: RED })), ...more });
const quietly = async job => { const { error } = console; console.error = () => {}; try { return await job(); } finally { console.error = error; } };

test('drafts are kept beside the companions, with numbers of their own, and two tabs see the same ones', async () => {
  const { tab, values } = browser(), one = tab(), other = tab(), heard = [];
  other.kept.drafts.subscribe(change => heard.push(change));
  await one.kept.save(id(1), 'a companion', 0);
  assert.deepEqual(await one.kept.drafts.save(id(1), draft('Pebble'), 0), change(1, 1, draft('Pebble')));
  assert.deepEqual(await one.kept.drafts.save(id(2), draft('Moss'), 0), change(2, 2, draft('Moss')));
  assert.deepEqual(await other.kept.drafts.list(), { rev: 2, files: [change(1, 1, draft('Pebble')), change(2, 2, draft('Moss'))], problems: [] });
  assert.deepEqual(await other.kept.list(), { rev: 1, files: [change(1, 1, 'a companion')] });
  assert.deepEqual(other.heard, [change(1, 1, 'a companion')], 'who listens for companions hears of no draft');
  assert.deepEqual(heard, [change(1, 1, draft('Pebble')), change(2, 2, draft('Moss'))]);
  await one.kept.remove(id(1), 1);
  assert.equal((await other.kept.drafts.list()).files.length, 2, 'nor does a draft go with its companion here');
  assert.deepEqual([...values.keys()].sort(), ['draft.' + id(1), 'draft.' + id(2), 'made.' + id(1)]);

  // The later save on the same number is refused, and so is taking away what somebody has changed since.
  const both = await Promise.allSettled([one.kept.drafts.save(id(1), draft('here'), 1), other.kept.drafts.save(id(1), draft('there'), 1)]);
  assert.deepEqual([both[0].value.rev, both[1].reason.code, both[1].reason.now], [3, 'changed', change(1, 3, draft('here'))]);
  await assert.rejects(other.kept.drafts.remove(id(1), 1), { code: 'changed', now: change(1, 3, draft('here')) });
  assert.deepEqual(await other.kept.drafts.remove(id(1), 3), change(1, 4, null));
  assert.equal((await one.kept.drafts.restore(id(1))).text, draft('here'));
  assert.deepEqual(await one.kept.drafts.remove(id(1)), change(1, 6, null), 'without a number: whatever there is');
});

// A draft that was used is needed no more, as long as what it was used in is as the page has seen it.
for (const where of ['a tab', 'a page without a storage']) test(`a draft that was used goes only while what it was used in has the same number still, also when this page hasn't heard yet (${where})`, async () => {
  const { tab, values } = browser(), one = where === 'a tab' ? tab({ asleep: true }) : createHere(), other = where === 'a tab' ? tab() : one, { drafts } = one.kept;
  await one.kept.save(id(1), 'a companion', 0);
  await drafts.save(id(1), draft('Pebble'), 0);
  await other.kept.save(id(1), 'the same companion, changed', 1);
  const stays = { code: 'changed', now: change(1, 1, draft('Pebble')) };
  for (const used of [{ into: id(1), rev: 1 }, { into: id(1), rev: 3 }, { into: id(1) }, { into: id(2), rev: 0 }]) await assert.rejects(drafts.remove(id(1), 1, used), stays);
  await other.kept.remove(id(1), 2);
  for (const rev of [2, 3]) await assert.rejects(drafts.remove(id(1), 1, { into: id(1), rev }), stays, 'it’s deleted');
  await other.kept.restore(id(1), 3);
  assert.deepEqual((await drafts.list()).files, [change(1, 1, draft('Pebble'))]);
  assert.deepEqual(await drafts.remove(id(1), 1, { into: id(1), rev: 4 }), change(1, 2, null));
  // No list has it. Whoever knows its number can have it back.
  assert.deepEqual(await drafts.deleted(), { all: [], more: false });
  if (where === 'a tab') assert.equal(values.get('draft.' + id(1)), `-2 0 ${draft('Pebble')}`);
  assert.deepEqual(await drafts.restore(id(1), 2), change(1, 3, draft('Pebble')));
  assert.deepEqual(await drafts.remove(id(1), 3, true), change(1, 4, null));
  assert.deepEqual([(await drafts.deleted()).all, (await drafts.restore(id(1), 4)).text], [[], draft('Pebble')], 'the same for one in which nothing was left');
});

test('the texts of drafts that were used go first when there is no room, and take the place of none that is listed', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 });
  const { tab, values, room } = browser(), { kept } = tab(), { drafts } = kept, size = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  await kept.save(id(1), 'a companion', 0);
  await drafts.save(id(1), draft('Pebble'), 0);
  await drafts.save(id(2), draft('Moss'), 0);
  await drafts.save(id(3), draft('Fern'), 0);
  await drafts.remove(id(1), 1);
  await drafts.remove(id(2), 2, { into: id(1), rev: 1 });
  // One more character isn't there: so that one goes without its text, and the deleted one stays.
  room(size() + 1);
  await drafts.remove(id(3), 3, { into: id(1), rev: 1 });
  assert.deepEqual(['1', '2', '3'].map(n => values.get('draft.' + id(n)).split(' ').slice(0, 2).join(' ')), ['-4 1', '-5 0', '6']);
  room(size());
  await kept.save(id(4), 'one more', 0);
  assert.deepEqual([values.get('draft.' + id(2)), (await drafts.deleted()).all.map(one => one.text)], ['5', [draft('Pebble')]]);
});

test('fifty drafts beside fifty companions, and none is too long', async () => {
  const { kept } = browser().tab();
  for (let n = 0; n < MOST_MADE; n++) { await kept.save(id(n), 'x', 0); await kept.drafts.save(id(n), draft('Pebble'), 0); }
  await assert.rejects(kept.drafts.save(id(MOST_MADE), draft('Pebble'), 0), { code: 'too-many' });
  const long = `${draft('Pebble')}${' '.repeat(MAX_FILE - draft('Pebble').length)}`;
  assert.equal((await kept.drafts.save(id(1), long, 2)).rev, 51);
  for (const store of [kept, kept.drafts]) await assert.rejects(store.save(id(2), long + ' ', 3), { code: 'too-big' });
  await assert.rejects(kept.drafts.save(id(2), draft('Pebble', { more: 'ä'.repeat(MAX_FILE / 2) }), 3), { code: 'too-big' });
  for (const text of ['nonsense', '{}', draft('Pebble', { format: 'companion' })]) await assert.rejects(kept.drafts.save(id(2), text, 3), { code: 'not-a-draft' });
  assert.equal((await kept.drafts.list()).files.find(f => f.id === id(2)).text, draft('Pebble'), 'the last one that was kept stays');
});

test('a draft from a newer version stays as it is, and a damaged one goes aside; the others go on', async () => {
  const { tab, values } = browser(), newer = draft('Pebble', { mood: 'happy' });
  values.set('draft.' + id(1), `7 ${newer}`).set('draft.' + id(2), '3 { half of it').set('draft.' + id(3), `4 ${draft('Moss')}`).set('draft.' + id(4), 'no number');
  const one = tab(), other = tab(), { rev, files, problems } = await one.kept.drafts.list();
  assert.deepEqual(files, [change(1, 7, newer), change(3, 4, draft('Moss'))]);
  assert.deepEqual(problems, [2, 4].map(n => ({ id: id(n), problem: 'damaged', file: `draft.${id(n)}.damaged` })));
  assert.deepEqual([values.get(`draft.${id(2)}.damaged`), values.get(`draft.${id(4)}.damaged`), rev], ['{ half of it', 'no number', 9]);
  assert.deepEqual(await other.kept.drafts.list(), { rev, files, problems: [] });
  for (const ask of [kept => kept.save(id(1), draft('mine'), 7), kept => kept.remove(id(1)), kept => kept.remove(id(1), 7), kept => kept.save(id(5), newer, 0)]) {
    await assert.rejects(ask(other.kept.drafts), error => error.code === 'newer' && !('now' in error));
  }
  assert.equal(values.get('draft.' + id(1)), `7 ${newer}`);
  // Its place is free again, and a second damaged one doesn't take the first one's.
  await one.kept.drafts.save(id(2), draft('anew'), 8);
  values.set('draft.' + id(2), '20 broken again');
  assert.deepEqual((await one.kept.drafts.list()).problems.map(p => p.file), [`draft.${id(2)}.damaged`, `draft.${id(4)}.damaged`, `draft.${id(2)}.damaged-2`]);
  assert.equal(values.get(`draft.${id(2)}.damaged`), '{ half of it');
});

test('a damaged draft that can not go aside is not written over', () => quietly(async () => {
  const room = 'draft.'.length + id(1).length + '3 { half of it'.length + 10, { tab, values } = browser({ room });
  values.set('draft.' + id(1), '3 { half of it');
  const { kept } = tab();
  assert.deepEqual(await kept.drafts.list(), { rev: 3, files: [], problems: [{ id: id(1), problem: 'damaged', file: 'draft.' + id(1) }] });
  for (const on of [0, 3]) await assert.rejects(kept.drafts.save(id(1), draft('mine'), on), { code: 'write-failed' });
  assert.deepEqual([...values], [['draft.' + id(1), '3 { half of it']]);
}));

test('a damaged draft whose place can not be emptied leaves no copy aside, and goes there once there is room', () => quietly(async () => {
  const { tab, values, how } = browser(), place = 'draft.' + id(1), aside = place + '.damaged';
  values.set(place, '3 { half of it');
  how.blocked = place;                                         // (the copy is written, its place isn't)
  const { kept } = tab();
  for (let n = 0; n < 2; n++) assert.deepEqual(await kept.drafts.list(), { rev: 3, files: [], problems: [{ id: id(1), problem: 'damaged', file: place }] });
  await assert.rejects(kept.drafts.save(id(1), draft('mine'), 0), { code: 'write-failed' });
  assert.deepEqual([...values], [[place, '3 { half of it']]);
  how.blocked = false;
  assert.deepEqual(await tab().kept.drafts.list(), { rev: 4, files: [], problems: [{ id: id(1), problem: 'damaged', file: aside }] });
  assert.deepEqual([...values], [[place, '4'], [aside, '{ half of it']]);
}));

test('after a start a draft builds on the number its last one was deleted with, though another has a higher one', async () => {
  const { tab } = browser(), { drafts } = tab().kept;
  await drafts.save(id(1), draft('Pebble'), 0);
  await drafts.remove(id(1), 1);
  await drafts.save(id(2), draft('Moss'), 0);
  const revs = new Map(), again = tab().kept.drafts, store = follow(again, ({ id, rev }) => revs.set(id, rev));
  await store.ready;
  assert.deepEqual([...revs], [[id(1), 2], [id(2), 3]]);
  assert.deepEqual(await store.ask(again.save(id(1), draft('Pebble'), revs.get(id(1)))), change(1, 4, draft('Pebble')));
});
