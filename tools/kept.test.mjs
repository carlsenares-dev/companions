// Where the preview keeps a person's own companions, and the drawings they still work on (preview/kept.js): in the
// browser's storage, for every tab.
// node --test tools/kept.test.mjs
import { pretendRuntime } from './lib/pretend-runtime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { design } from './live-runtime.mjs';
import { colored } from './lib/skin-windows.mjs';
import { moved } from './lib/play-windows.mjs';
import { designOf, put, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { animationWork, LIMITS, MAX_FILE, MOST_MADE, skinWork, writeDraft } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createSkins } from '../maker/own-skins.js';
import { createAnimations } from '../maker/own-animations.js';
import { emptySource, paint } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { follow } from '../runtime/follow.js';

const id = n => `my-${String(n).padStart(12, '0')}`;
const STEP = Number(process.env.FULL_STEP) || 5;                // characters: how finely the room in a full storage is tried

// A browser's storage, its locks and its tabs: a change in one is an event in the others.
function browser({ room = Infinity } = {}) {
  const values = new Map(), tabs = [];
  const size = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  // blocked: whatever is written is refused for want of room, or only what is written to that key, or what this says of it.
  // quietly(key, value): what is there after a write that says nothing of it, null for nothing at all; the value itself: it worked.
  const lines = new Map(), written = [], how = { blocked: false, quietly: null };
  const locks = { request(name, job) { const answer = (lines.get(name) ?? Promise.resolve()).then(job); lines.set(name, answer.catch(() => {})); return answer; } };
  function tab({ asleep = false, unlocked = false } = {}) {    // (asleep: it hears of no change in another one. unlocked: a browser without locks)
    const page = new EventTarget(), heard = [], screen = [];
    const others = (key, newValue) => { for (const one of tabs) if (one !== page) one.dispatchEvent(Object.assign(new Event('storage'), { key, newValue, storageArea: one.storage })); };
    const storage = page.storage = {
      get length() { return values.size; },
      key: i => [...values.keys()][i] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        if (how.blocked === true || how.blocked === key || (typeof how.blocked === 'function' && how.blocked()) || size() - (values.get(key)?.length ?? 0) + value.length > room) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        const is = how.quietly ? how.quietly(key, value) : value;
        if (is === null) return;
        values.set(key, is);
        written.push(key);
        others(key, is);
      },
      removeItem(key) { if (values.delete(key)) others(key, null); },
      clear() { values.clear(); others(null, null); },
    };
    if (!asleep) tabs.push(page);
    const kept = createKept({ storage, page, locks: unlocked ? null : locks, setOnScreen: (one, on) => screen.push([one, on]) });
    kept.subscribe(change => heard.push(change));
    return { kept, storage, heard, screen };
  }
  return { tab, values, written, lines, how, room: (n = size()) => { room = n; } };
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
  assert.deepEqual((await tab().kept.drafts.deleted()).all.map(one => [one.id, one.text]), [[id(1), draft('One')], [id(2), draft('Two')]]);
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
  room();
  assert.equal((await tab().kept.restore(id(3), 6)).text, '3'.repeat(200));
});

test('putting deleted ones back isn\'t a write that worked: the last word on a file that found no room is that it isn\'t kept', async () => {
  const { tab, values } = browser({ room: 900 }), { kept, storage } = tab(), { setItem } = storage, said = [];
  storage.wrote = (worked, key) => said.push([worked, key]);
  storage.setItem = (key, value) => {
    try { setItem(key, value); } catch (error) { storage.wrote(false, key, error); throw error; }
    storage.wrote(true, key);
  };
  for (const n of [1, 2, 3]) { const { rev } = await kept.save(id(n), String(n).repeat(200), 0); await kept.remove(id(n), rev); }
  const before = new Map(values);
  said.length = 0;
  await assert.rejects(kept.save(id(4), 'x'.repeat(2000), 0), { code: 'write-failed' });
  assert.deepEqual(values, before);
  assert.deepEqual([said.filter(([worked]) => worked).length, said.at(-1)], [6, [false, 'made.' + id(4)]], 'three taken away and put back');
  await kept.save(id(4), 'x'.repeat(300), 0);
  assert.deepEqual(said.at(-1), [true, 'made.' + id(4)]);
});

test('without room for the time of a deletion the file stays as it was, also after a reload', async () => {
  const { tab, values, room } = browser(), { kept, heard } = tab();
  const file = await kept.save(id(1), 'one', 0), before = new Map(values);
  room();
  await assert.rejects(kept.remove(file.id, file.rev), { code: 'write-failed', now: file });
  assert.deepEqual(heard, [file]);
  assert.deepEqual(values, before);
  assert.deepEqual(await tab().kept.list(), { rev: 1, files: [file] });
  room(Infinity);
  const gone = await kept.remove(file.id, file.rev), back = await kept.restore(file.id, gone.rev);
  assert.equal(gone.rev, 2);
  const again = await kept.remove(file.id, back.rev);
  assert.equal((await tab().kept.restore(file.id, again.rev)).text, file.text);
});

// ---------- a write that isn't there afterwards ----------
// No error says so: the browser drops it, or keeps only the beginning.
const LOST = { 'drops it': () => null, 'keeps only the beginning': (key, value) => value.slice(0, Math.floor(value.length / 2)), 'keeps nothing of it': () => '' };
for (const [what, lost] of Object.entries(LOST)) test(`the browser says yes to a write and ${what}: it’s answered as one that was refused, and all is as it was`, async () => {
  const { tab, values, how } = browser(), one = tab(), { kept, heard } = one, unfinished = [];
  kept.drafts.subscribe(change => unfinished.push(change));
  await kept.save(id(1), 'one', 0);
  await kept.save(id(2), 'two', 0);
  await kept.remove(id(2), 2);
  await kept.drafts.save(id(1), draft('One'), 0);
  const before = new Map(values), said = [heard.length, unfinished.length];
  how.quietly = (key, value) => (value === before.get(key) ? value : lost(key, value));    // (what was there can be put back)
  for (const [ask, now] of [
    [() => kept.save(id(3), 'a new one', 0), change(3, 0, null)],
    [() => kept.save(id(1), 'one, changed', 1), change(1, 1, 'one')],
    [() => kept.remove(id(1), 1), change(1, 1, 'one')],
    [() => kept.restore(id(2), 3), change(2, 3, null)],
    [() => kept.drafts.save(id(1), draft('One, changed'), 1), change(1, 1, draft('One'))],
    [() => kept.drafts.remove(id(1), 1), change(1, 1, draft('One'))],
    [() => kept.drafts.remove(id(1), 1, true), change(1, 1, draft('One'))],
    [() => kept.drafts.remove(id(1), 1, { into: id(1), rev: 1 }), change(1, 1, draft('One'))],
  ]) await assert.rejects(ask(), { code: 'write-failed', now, noRoom: false }, String(ask));
  await assert.rejects(kept.removeForGood([{ id: id(1), rev: 1 }], { id: id(1), rev: 1 }), { code: 'write-failed' });
  how.quietly = null;
  assert.deepEqual(values, before);
  assert.deepEqual([heard.length, unfinished.length], said, 'nobody heard of a change');
  // The same number is given again, here and in every other tab.
  assert.deepEqual(await kept.save(id(1), 'one, changed', 1), change(1, 4, 'one, changed'));
  assert.deepEqual(await tab().kept.drafts.save(id(1), draft('One, changed'), 1), change(1, 2, draft('One, changed')));
});

test('only the text of a used draft is dropped: it goes with its number alone, as without room', async () => {
  const { tab, values, how } = browser(), { drafts } = tab().kept;
  await drafts.save(id(1), draft('One'), 0);
  how.quietly = (key, value) => (value.startsWith('-') ? null : value);
  assert.equal((await drafts.remove(id(1), 1, true)).rev, 2);
  assert.equal(values.get('draft.' + id(1)), '2');
});

test('what was deleted gave its text for a write that isn’t there afterwards: it has it again', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 });
  for (const quietly of Object.values(LOST)) {
    const { tab, values, how } = browser({ room: 900 }), { kept } = tab(), place = 'made.' + id(4);
    for (const n of [1, 2, 3]) { t.mock.timers.setTime(n * 1000); const { rev } = await kept.save(id(n), String(n).repeat(200), 0); await kept.remove(id(n), rev); }
    const before = new Map(values);
    how.quietly = (key, value) => (key === place ? quietly(key, value) : value);
    await assert.rejects(kept.save(id(4), 'x'.repeat(300), 0), { code: 'write-failed' });
    assert.deepEqual(new Map([...values].sort()), new Map([...before].sort()));
    assert.deepEqual((await tab().kept.deleted()).all.map(one => one.id), [], 'none of these texts is a file');
    how.quietly = null;
    await kept.save(id(4), 'x'.repeat(300), 0);
    assert.equal(values.get(place), `7 ${'x'.repeat(300)}`);
    assert.equal(values.get('made.' + id(1)), '2', 'and gives it now');
  }
});

test('whoever counts the writes hears last that this one isn’t kept', async () => {
  const { tab, how } = browser(), { kept, storage } = tab(), { setItem } = storage, said = [];
  storage.wrote = (worked, key) => said.push([worked, key]);
  storage.setItem = (key, value) => { setItem(key, value); storage.wrote(true, key); };
  await kept.save(id(1), 'one', 0);
  for (const quietly of Object.values(LOST)) {
    how.quietly = (key, value) => (value === '1 one' ? value : quietly(key, value));
    await assert.rejects(kept.save(id(1), 'one, changed', 1), { code: 'write-failed' });
    assert.deepEqual(said.at(-1), [false, 'made.' + id(1)]);
  }
});

test('a write leaves something else there: what was there before is again, to the letter, and opens', async () => {
  const { tab, values, how } = browser(), { kept } = tab();
  await kept.save(id(1), 'one', 0);
  await kept.drafts.save(id(1), draft('One'), 0);
  const before = new Map(values);
  how.quietly = (key, value) => (value === before.get(key) ? value : value.replace(/ .*/s, ' damaged'));
  for (const ask of [() => kept.save(id(1), 'one, changed', 1), () => kept.remove(id(1), 1), () => kept.drafts.save(id(1), draft('One, changed'), 1), () => kept.drafts.remove(id(1), 1)]) {
    await assert.rejects(ask(), { code: 'write-failed' }, String(ask));
    assert.deepEqual(values, before, String(ask));
  }
  const next = tab().kept;
  assert.deepEqual([(await next.list()).files, (await next.drafts.list()).files], [[change(1, 1, 'one')], [change(1, 1, draft('One'))]]);
  // It can't be put back either: it says the same.
  how.quietly = () => '2 damaged';
  await assert.rejects(kept.save(id(1), 'one, changed', 1), { code: 'write-failed' });
});

test('where nothing was before, something else that is there after a write stays, and the next change is made on that', async () => {
  const { tab, values, how } = browser(), { kept, heard } = tab({ unlocked: true });
  how.quietly = () => '2 theirs';
  await assert.rejects(kept.save(id(1), 'mine', 0), { code: 'write-failed', now: change(1, 0, null) });
  how.quietly = null;
  assert.deepEqual([values.get('made.' + id(1)), heard], ['2 theirs', []]);
  await assert.rejects(kept.save(id(1), 'mine', 0), { code: 'changed', now: change(1, 2, 'theirs') });
  assert.deepEqual(await kept.save(id(1), 'mine', 2), change(1, 3, 'mine'));
});

test('a damaged draft whose copy isn’t there after the write stays where it is', () => quietly(async () => {
  for (const lost of Object.values(LOST)) {
    const { tab, values, how } = browser(), place = 'draft.' + id(1);
    values.set(place, '3 { half of it');
    how.quietly = (key, value) => (key.includes('.damaged') ? lost(key, value) : value);
    const { kept } = tab();
    assert.deepEqual(await kept.drafts.list(), { rev: 3, files: [], problems: [{ id: id(1), problem: 'damaged', file: place }] });
    assert.deepEqual([...values], [[place, '3 { half of it']]);
  }
}));

// The menu's requests, with room for a shorter entry only.
async function making(t, host) {
  const runtime = pretendRuntime(), made = createMade({ runtime, host }), drafts = createDrafts({ host, made });
  await runtime.addDesign(design('bit'));
  const here = { runtime, made, drafts, host }, skins = createSkins(here), animations = createAnimations(here);
  await Promise.all([drafts.ready, skins.ready, animations.ready]);
  t.after(drafts.stop);
  return { ...here, skins, animations };
}
// Room is made only from what is over, and never from anything that belongs to what somebody is doing something with. So with any room from
// none to 200 characters, and with a refusal at each write, one of two things is true of whatever they do: it went through, or nothing has
// happened. And all that was there before can still be found, in a tab that opens then.
//
// They do it with a companion that has a skin of its own, or with a skin of Bit's. There is something unfinished of each, and something of it
// that was deleted long ago. Each has a color that nothing else has, so what can be found is told by those. Of what is over, if there is
// anything (over), it can be less.
const MINE = id(1), SKIN = id(21), OLD = id(23), BITS = id(41), OVER = [0x900001, 0x900002, 0x95], ITS = [0xc00001, 0xc00002, 0xc00003, 0x21, 0x23, 0x31, 0x32, 0x33, 0x41, 0x43, 0x51, 0x52];
const inColor = n => '#' + n.toString(16).padStart(6, '0'), drawnIn = (n, at = 0, on = small()) => paint(on, 'front', [[at, 0]], inColor(n));
const first = drawnIn(0xc00001), then = source => drawnIn(0xc00002, 1, source), newer = source => drawnIn(0xc00003, 2, source), ofMine = (n, one = SKIN) => tinted(small(), n, one);
let clock = 0;
async function begins(t, { over, isBits, drawing: hasDrawing, skin: hasSkin }) {
  const its = browser(), { kept } = its.tab(), here = await making(t, kept);
  const done = async answer => { const got = await answer; assert.ok(!got.refused, got.refused?.text); return got; }, keeps = async answer => done(keeping(here, answer));
  clock = 1000;
  if (over) {
    await put(here, drawnIn(0x900001), { id: id(90) });
    await keeps(here.drafts.keep(id(90), drawnIn(0x900002, 1, (await here.drafts.open(id(90))).source), 'Pebble'));
    await done(here.drafts.remove(id(90)));
    await kept.save(id(95), writeSkin({ for: 'bit', skin: colored(0x95, id(95)) }), 0);
    await done(here.skins.remove('bit', id(95)));
    const spent = await kept.drafts.save(id(99), writeDraft({ source: small() }), 0);
    await kept.drafts.remove(spent.id, spent.rev, true);
  }
  const colors = async (whose, one, skin) => { await done(here.skins.open(whose, { skin: one })); await keeps(here.skins.keep(whose, one, skin, 'Sun')); };
  if (isBits) {
    await kept.save(BITS, writeSkin({ for: 'bit', skin: colored(0x41, BITS) }), 0);
    await colors('bit', BITS, colored(0x43, BITS));
    await done(here.skins.discard('bit', BITS));
  } else {
    await put(here, withTinted(first, [SKIN, 0x21], [OLD, 0x23]), { id: MINE });
    await colors(MINE, OLD, ofMine(0x33, OLD));
    await done(here.skins.remove(MINE, OLD));
  }
  clock = 1e9;
  if (hasDrawing && !isBits) await keeps(here.drafts.keep(MINE, then((await here.drafts.open(MINE)).source), 'Pebble'));
  if (hasSkin) await (isBits ? colors('bit', BITS, colored(0x51, BITS)) : colors(MINE, SKIN, ofMine(0x31)));
  return { ...its, here, done };
}
// What a tab that opens now shows: the texts of all that is there, and the rows of the deleted ones. colors: those that are in it, or in what
// comes back with a companion that is brought back. (All of that in a copy.)
async function shown(t, values) {
  const copy = browser(), opens = async () => making(t, copy.tab().kept);
  for (const [key, entry] of values) copy.values.set(key, entry);
  const look = async here => {
    const files = [...(await here.host.list()).files, ...(await here.host.drafts.list()).files.map(file => ({ ...file, isDraft: true }))].map(({ id: at, text, isDraft }) => `${isDraft ? 'draft ' : ''}${at} ${text.replace(',"wentAlong":true', '')}`).sort();   // (that is only for the list of the deleted ones)
    return { files, rows: (await here.drafts.deleted()).rows };
  };
  const here = await opens(), { files, rows } = await look(here);
  const skins = [MINE, 'bit'].map(one => { const { skins: is, drafts: begun } = here.skins.list(one); return [one, is.map(({ id: at, draft }) => [at, !!draft]), begun.map(({ id: at }) => at)]; });
  for (const one of rows) if (!one.kind && one.rev !== null) assert.ok(!(await here.drafts.restoreDeleted(one)).refused, 'a companion in the list comes back');
  const found = JSON.stringify([rows, await look(await opens())]);
  return { colors: [...OVER, ...ITS].filter(n => found.includes(inColor(n))), files, skins, rows: rows.map(row => [row.kind ?? 'companion', row.id, row.for ?? null, row.name, !!row.draft]) };
}
const keeping = async (here, answer) => { await here.drafts.flush(); await here.skins.flush(); return answer; };
// before: what is done before the room is short. does(here, its answer). press: what is refused then, and offers to do it for good. gives: the
// colors that may go: those a newer one takes the place of (to), or those that were to go for good.
const forGood = async (here, press) => { const answer = await press(here); assert.equal(typeof answer.forGood, 'function', 'it’s offered to delete it for good'); return answer; };
const DELETES = {
  'a companion': here => here.drafts.remove(MINE), 'a skin in a drawing': here => here.skins.remove(MINE, SKIN), 'a skin of Bit’s': here => here.skins.remove('bit', BITS),
  'an unfinished drawing': here => here.drafts.discard(MINE), 'what is unfinished of a skin': here => here.skins.discard(MINE, SKIN),
};
const GOES = { 'a companion': [0xc00001, 0xc00002, 0x21, 0x23, 0x31, 0x33], 'a skin in a drawing': [0x21, 0x31], 'a skin of Bit’s': [0x41, 0x51], 'an unfinished drawing': [0xc00002], 'what is unfinished of a skin': [0x31] };
const drawingNow = async here => newer((await here.drafts.open(MINE)).source), row = async (here, one) => (await here.drafts.deleted()).rows.find(is => is.id === one);
const ACTIONS = {
  ...Object.fromEntries(Object.entries(DELETES).map(([what, does]) => [`deleting ${what}`, { does, isDelete: true, isBits: what === 'a skin of Bit’s' }])),
  'deleting a companion with only a drawing unfinished': { does: DELETES['a companion'], isDelete: true, skin: false },
  'deleting a companion with only a skin unfinished': { does: DELETES['a companion'], isDelete: true, drawing: false },
  ...Object.fromEntries(Object.entries(DELETES).map(([what, press]) => [`deleting ${what} for good`, { press, gives: GOES[what], isBits: what === 'a skin of Bit’s' }])),
  'keeping a drawing': { before: drawingNow, does: (here, source) => keeping(here, here.drafts.keep(MINE, source, 'Pebble')) },
  'keeping a skin': { before: here => here.skins.open(MINE, { skin: SKIN }), does: here => keeping(here, here.skins.keep(MINE, SKIN, ofMine(0x32), 'Sun')), gives: [0x31], to: 0x32 },
  'using a drawing': { before: drawingNow, does: (here, source) => here.drafts.use(MINE, { source, design: designOf(source), name: 'Pebble' }) },
  'using a skin in a drawing': { before: here => here.skins.open(MINE, { skin: SKIN }), does: here => here.skins.use(MINE, SKIN, { skin: ofMine(0x32), name: 'Sun' }), gives: [0x21, 0x31], to: 0x32 },
  'using a skin of Bit’s': { isBits: true, before: here => here.skins.open('bit', { skin: BITS }), does: here => here.skins.use('bit', BITS, { skin: colored(0x52, BITS), name: 'Sun' }), gives: [0x41, 0x51], to: 0x52 },
  'bringing a companion back': { before: DELETES['a companion'], does: (here, { rev }) => here.drafts.restore(MINE, rev) },
  'bringing a companion back that somebody still draws': { before: async here => { const gone = await DELETES['a companion'](here); await keeping(here, here.drafts.keep(MINE, newer(then(first)), 'Pebble')); return gone; }, does: (here, { rev }) => here.drafts.restore(MINE, rev) },
  'bringing a companion back from the list': { before: DELETES['a companion'], does: async here => here.drafts.restoreDeleted(await row(here, MINE)) },
  'bringing a skin back into a drawing': { before: DELETES['a skin in a drawing'], does: (here, { rev }) => here.skins.restore(MINE, SKIN, rev) },
  'bringing a skin of Bit’s back': { isBits: true, before: DELETES['a skin of Bit’s'], does: (here, { rev }) => here.skins.restore('bit', BITS, rev) },
  'bringing back a skin that was deleted long ago': { does: async here => here.drafts.restoreDeleted(await row(here, OLD)) },
  'the undo of a discard': { before: DELETES['an unfinished drawing'], does: here => here.drafts.undoDiscard(MINE) },
};
for (const [what, { does, press, before, gives = [], to, isDelete, ...has }] of Object.entries(ACTIONS)) for (const over of [false, true]) {
  // (What somebody colored stays unfinished when it can't be used. And what is unfinished of a skin comes back before the skin does.)
  const isLoose = /^(keeping|using|bringing (back )?a skin) /.test(what);
  test(`a full storage, ${what}${over ? ', and something is over' : ''}: it goes through, or nothing has happened, and nothing is lost`, t => quietly(async () => {
    t.mock.method(Date, 'now', () => clock);
    // (Each try has windows of its own and puts them away: there are thousands.)
    async function once(why, how) {
      const ends = [];
      try { return await tried({ after: end => ends.push(end) }, why, how); } finally { for (const end of ends) end(); }
    }
    async function tried(t, why, { left = Infinity, blocked = false }) {
      const its = await begins(t, { over, drawing: true, skin: true, ...has }), { here, room, values, how } = its, size = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
      let given = await before?.(here);
      assert.ok(!given?.refused, given?.refused?.text);
      const was = await shown(t, values);
      if (press) { how.blocked = true; given = await forGood(here, press); how.blocked = false; }
      room(size() + left);
      let writes = 0;
      how.blocked = blocked && (() => blocked(++writes));
      const answer = press ? await given.forGood() : await does(here, given);
      here.drafts.stop();
      how.blocked = false;
      room(Infinity);
      const now = await shown(t, values), isRefused = !!answer.refused || answer.became === 'refused';
      const lost = was.colors.filter(n => !now.colors.includes(n)), mayGo = [...OVER, ...((to ? now.colors.includes(to) : !isRefused) ? gives : [])];
      const say = `${why}: ${JSON.stringify(answer)}, with ${JSON.stringify(now.files.map(file => file.slice(0, 24)))}`;
      assert.deepEqual(lost.filter(n => !mayGo.includes(n)).map(inColor), [], `${say}: it's lost`);
      return { answer, was, now, lost, isRefused, say, writes };
    }
    // (Of what is over some can have gone.)
    const alike = ({ files, skins, rows }) => {
      const its = rows.filter(([, at]) => ![90, 95].some(n => at === id(n)));
      return isLoose ? { files: files.filter(one => !one.startsWith('draft ')), skins: skins.map(([one, is]) => [one, is.map(([at]) => at)]), rows: its.map(one => one.slice(0, -1)) } : { files, skins, rows: its };
    };
    const words = new Set();
    let through = 0;
    for (let left = 0; left <= 200; left += STEP) {
      const { answer, was, now, lost, isRefused, say } = await once(`${left} left`, { left });
      if (!isRefused) { through++; continue; }
      words.add(`${answer.refused.code}: ${answer.refused.text}`);
      assert.deepEqual(alike(now), alike(was), `${say}: something has happened`);
      assert.deepEqual(lost, [], `${say}: room was made for nothing`);
      if (isDelete) assert.equal(typeof answer.forGood, 'function', `${say}: it isn't offered`);
    }
    const { writes, isRefused, say } = await once('all the room there is', { blocked: () => false });
    assert.ok(!isRefused, say);
    for (let n = 1; n <= writes; n++) {
      const refused = await once(`write ${n} refused`, { blocked: now => now === n });
      if (refused.isRefused) assert.deepEqual(alike(refused.now), alike(refused.was), `${refused.say}: something has happened`);
      await once(`from write ${n} on all refused`, { blocked: now => now >= n });
    }
    if (process.env.FULL_SAY) console.log(what, over, { through, writes, words: [...words] });
  }));
}

for (const kind of ['companion', 'skin', 'animation']) for (const unfinished of [false, true]) {
  test(`full storage: only a second press deletes a${unfinished ? 'n unfinished' : ''} ${kind} for good`, async t => {
    const { tab, room, values, written } = browser(), { kept } = tab(), here = await making(t, kept);
    const one = id(1), at = kind === 'companion' ? one : id(2), skin = n => ({ for: 'bit', skin: colored(n, one) }), animation = n => ({ for: 'bit', ...moved(n, one) });
    if (!unfinished) {
      if (kind === 'companion') await put(here, small(), { id: one });
      else await kept.save(one, kind === 'skin' ? writeSkin(skin(1)) : writeAnimation(animation(1)), 0);
    }
    const source = kind === 'companion' ? RED : kind === 'skin' ? skinWork(skin(2)) : animationWork(animation(2));
    const file = await kept.drafts.save(at, writeDraft({ name: 'Change', source }), 0);
    const action = unfinished ? 'discard' : 'remove', press = () => kind === 'companion' ? here.drafts[action](one) : here[kind + 's'][action]('bit', one);
    const before = new Map(values);
    room();
    written.length = 0;
    const answer = await press();
    assert.ok(answer.refused);
    assert.deepEqual(values, before);
    assert.deepEqual(await answer.forGood(), { id: one, permanent: true });
    assert.deepEqual(written, [...(unfinished ? [] : ['made.' + one]), 'draft.' + at]);
    for (const entry of values.values()) assert.match(entry, /^\d+$/);
    const next = tab().kept;
    for (const store of [next, next.drafts]) {
      assert.deepEqual((await store.list()).files, []);
      assert.deepEqual((await store.deleted()).all, []);
    }
    await assert.rejects(kept.drafts.save(at, file.text, file.rev), { code: 'changed' });
  });
}

test('full storage: a file without a page can go for good only as it was when asked', async t => {
  const { tab, room, values } = browser(), { kept } = tab({ asleep: true }), { made } = await making(t, kept);
  const file = n => writeSkin({ for: 'ghost', skin: colored(n, id(1)) });
  const first = await kept.save(id(1), file(1), 0);
  room();
  const ask = () => made.removeFile(made.otherFiles()[0]), answer = await ask();
  assert.ok(answer.refused);
  await tab().kept.save(first.id, file(2), first.rev);
  assert.equal((await answer.forGood()).refused.code, 'changed');
  assert.equal((await kept.list()).files[0].text, file(2));
  assert.deepEqual(await (await ask()).forGood(), { id: first.id, permanent: true });
  assert.match(values.get('made.' + first.id), /^\d+$/);
});

// (Its unfinished skins go and come back with it, as one: drafts-with-companion.js.)
for (const drawn of [false, true]) test(`full storage: a companion with an unfinished skin${drawn ? ' and an unfinished drawing' : ''} stays whole, or goes for good with all of it`, async t => {
  const { tab, room, values } = browser(), { kept } = tab(), here = await making(t, kept);
  const one = id(1), skin = n => writeDraft({ name: 'Sun', source: skinWork({ for: one, skin: colored(n, id(3)) }) });
  await put(here, small(), { id: one });
  const edit = await kept.drafts.save(id(2), skin(1), 0);
  if (drawn) await kept.drafts.save(one, writeDraft({ name: 'Change', source: RED }), 0);
  const texts = async () => [await all({ kept }), Object.fromEntries((await kept.drafts.list()).files.map(file => [file.id, file.text]))];
  const before = await texts();
  room();
  const answer = await here.drafts.remove(one);
  assert.ok(answer.refused);
  assert.deepEqual(await texts(), before);
  // Whoever changed the skin meanwhile hasn't agreed to that.
  const now = (await kept.drafts.list()).files.find(file => file.id === edit.id);
  await kept.drafts.save(edit.id, skin(2), now.rev);
  const changed = await texts();
  assert.equal((await answer.forGood()).refused.code, 'changed');
  assert.deepEqual(await texts(), changed);
  assert.deepEqual(await (await here.drafts.remove(one)).forGood(), { id: one, permanent: true });
  for (const entry of values.values()) assert.match(entry, /^\d+$/);
});

test('full storage: older drafts beyond the list do not hide Delete for good after a refused deletion', async t => {
  const { tab, room, how } = browser(), { kept } = tab(), here = await making(t, kept);
  await put(here, small(), { id: MINE });
  const skin = one => writeDraft({ name: 'Sun', source: skinWork({ for: MINE, skin: ofMine(1, one) }) });
  // Several unfinished versions of one skin count together for storage, separately in the list.
  for (let n = 100; n < 151; n++) {
    const file = await kept.drafts.save(id(n), skin(OLD), 0);
    await kept.drafts.remove(file.id, file.rev);
  }
  assert.ok((await kept.drafts.deleted()).more);
  await kept.drafts.save(id(2), skin(SKIN), 0);
  room();
  const first = await here.drafts.remove(MINE);
  assert.equal(first.draft, undefined);
  assert.equal(typeof first.forGood, 'function');
  room(Infinity);
  how.blocked = 'made.' + MINE;                              // this time the draft has to come back
  const last = await here.drafts.remove(MINE);
  assert.equal(last.draft, undefined);
  assert.deepEqual((await kept.drafts.list()).files.map(file => file.text), [skin(SKIN)]);
  how.blocked = false;
  assert.deepEqual(await last.forGood(), { id: MINE, permanent: true });
  assert.ok((await kept.drafts.deleted()).more);
});

test('full storage: Delete for good waits when a draft from this deletion cannot come back', async t => {
  const { tab, how } = browser(), { kept } = tab(), here = await making(t, kept);
  await put(here, small(), { id: MINE });
  await kept.drafts.save(id(2), writeDraft({ name: 'Sun', source: skinWork({ for: MINE, skin: ofMine(1) }) }), 0);
  let writes = 0;
  how.blocked = () => ++writes > 2;                         // only marking and taking the draft work
  const answer = await here.drafts.remove(MINE);
  assert.equal(answer.draft?.code, 'not-restored');
  assert.equal(answer.forGood, undefined);
  assert.equal((await kept.drafts.deleted()).all[0].id, id(2));
});

test('full storage: what was deleted long ago gives a companion and its unfinished skins the room to come back', async t => {
  const { tab, room, values } = browser(), { kept } = tab(), here = await making(t, kept);
  const one = id(1), old = await kept.save(id(9), 'x'.repeat(200), 0);
  await kept.remove(old.id, old.rev);
  await put(here, small(), { id: one });
  for (const n of [2, 3]) await kept.drafts.save(id(n), writeDraft({ name: 'Sun', source: skinWork({ for: one, skin: colored(n, id(n + 10)) }) }), 0);
  const before = [await all({ kept }), (await kept.drafts.list()).files.map(file => file.text).sort()];
  room();
  const gone = await here.drafts.remove(one);
  assert.equal(gone.id, one);
  assert.match(values.get('made.' + old.id), /^\d+$/);
  assert.equal((await here.drafts.restore(one, gone.rev)).id, one);
  assert.deepEqual([await all({ kept }), (await kept.drafts.list()).files.map(file => file.text).sort()], before);
});

test('a change in another tab stops the permanent deletion before even the draft goes', async t => {
  const { tab, values, room } = browser(), { kept } = tab({ asleep: true }), here = await making(t, kept);
  const one = id(1), skin = n => ({ for: 'bit', skin: colored(n, one) });
  const file = await kept.save(one, writeSkin(skin(1)), 0);
  const edit = await kept.drafts.save(id(2), writeDraft({ source: skinWork(skin(2)) }), 0);
  room();
  const refused = await here.skins.remove('bit', one);
  const other = tab().kept;
  await other.save(one, writeSkin(skin(3)), file.rev);
  const before = new Map(values);
  assert.equal((await refused.forGood()).refused.code, 'changed');
  assert.deepEqual(values, before);
  const again = await here.skins.remove('bit', one);
  await other.drafts.save(edit.id, writeDraft({ source: skinWork(skin(4)) }), edit.rev);
  const changed = new Map(values);
  assert.equal((await again.forGood()).refused.code, 'changed');
  assert.deepEqual(values, changed);
});

test('a companion without a draft: even a second press leaves it alone when every write is refused', async t => {
  const { tab, values, how, room } = browser(), here = await making(t, tab().kept);
  await put(here, small(), { id: id(1) });
  const before = new Map(values);
  room();
  how.blocked = true;
  const answer = await here.drafts.remove(id(1));
  assert.equal((await answer.forGood()).refused.code, 'not-deleted');
  assert.deepEqual(values, before);
  how.blocked = false;
  assert.ok((await (await here.drafts.remove(id(1))).forGood()).permanent);
  assert.match(values.get('made.' + id(1)), /^\d+$/);
});

test('a skin that was taken out of a drawing and what was unfinished of it make room together', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { tab, values, room } = browser(), { kept } = tab(), here = await making(t, kept), [one, two] = [id(1), id(2)];
  const texts = () => [...values].filter(([, entry]) => /^-\d+ [1-9]/.test(entry)).map(([key]) => key.slice(0, 5)).sort();
  await put(here, withTinted(small(), [two, 22]), { id: one });
  await kept.drafts.save(id(3), writeDraft({ name: 'Sun', source: skinWork({ for: one, skin: tinted(small(), 33, two) }) }), 0);
  assert.equal((await here.skins.remove(one, two)).id, two);
  assert.deepEqual(texts(), ['draft', 'made.']);
  room();
  await kept.save(id(9), 'x', 0);
  assert.deepEqual(texts(), []);
});

test('a second tab sees the problem go without writing a deletion in its place', async () => {
  const { tab, values } = browser(), key = 'made.' + id(1);
  values.set(key, '7 {');
  const first = tab(), other = tab();
  const made = createMade({ host: other.kept, runtime: pretendRuntime() });
  await made.ready;
  const row = made.problems()[0];
  const entry = other.kept.problemEntry(row);
  await first.kept.list();
  let changed = 0;
  made.onProblems(() => changed++);
  await first.kept.problemEntry(row).remove();
  await other.kept.list();
  assert.ok(changed);
  assert.deepEqual(made.problems(), []);
  await assert.rejects(entry.remove(), { code: 'changed' });
  assert.equal(values.has(key), false);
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
    assert.equal(files.find(f => f.id === id(1)).text, 'text', 'nothing of it is lost');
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

test('the text of a draft that was used goes from the storage when a page is opened the next time, and the page it was used in can still take that back', async () => {
  const { tab, values } = browser(), first = tab(), { kept } = first, texts = () => [1, 2, 3].map(n => values.get('draft.' + id(n)));
  await kept.save(id(1), 'a companion', 0);
  for (const [n, name] of [[1, 'Pebble'], [2, 'Moss'], [3, 'Fern']]) await kept.drafts.save(id(n), draft(name), 0);
  await kept.drafts.remove(id(1), 1, { into: id(1), rev: 1 });
  await kept.drafts.remove(id(2), 2);
  const [, moss, fern] = texts();
  const next = tab();
  assert.deepEqual((await next.kept.drafts.list()).files, [change(3, 3, draft('Fern'))]);
  assert.deepEqual(texts(), ['4', moss, fern], 'what is unfinished and what is in the list of the deleted ones stays');
  assert.deepEqual((await next.kept.drafts.deleted()).all.map(one => one.text), [draft('Moss')]);
  assert.deepEqual(await kept.drafts.restore(id(1), 4), change(1, 6, draft('Pebble')));
  assert.deepEqual(await all({ kept: next.kept.drafts }), { [id(1)]: draft('Pebble'), [id(3)]: draft('Fern') });
  assert.deepEqual(await all(tab()), { [id(1)]: 'a companion' });
});

test('where no lock keeps other tabs out, opening a page writes nothing over what they keep', async () => {
  const { tab, values, written } = browser(), { kept } = tab({ unlocked: true });
  await kept.save(id(1), 'a companion', 0);
  await kept.drafts.save(id(1), draft('Pebble'), 0);
  await kept.drafts.remove(id(1), 1, { into: id(1), rev: 1 });
  const before = [...values], writes = written.length;
  await tab({ unlocked: true }).kept.drafts.list();
  assert.deepEqual([[...values], written.length], [before, writes]);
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

test('one that was used goes alone, also with a mark still in it: its companion, deleted later, waits for its own turn', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1 });
  const { tab, values, room } = browser(), { kept } = tab(), { drafts } = kept, size = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  await kept.save(id(1), 'deleted long ago', 0);
  await kept.save(id(2), 'deleted just now', 0);
  await drafts.save(id(2), writeDraft({ name: 'Moss', source: RED, withCompanion: true }), 0);
  const texts = () => [['made.', 1], ['made.', 2], ['draft.', 2]].map(([kind, n]) => /^-\d+ \d+ /.test(values.get(kind + id(n))));
  await drafts.remove(id(2), 1, { into: id(2), rev: 2 });
  await kept.remove(id(1), 1);
  t.mock.timers.setTime(500000);
  await kept.remove(id(2), 2);
  assert.deepEqual(texts(), [true, true, true]);
  for (const [n, left] of [[3, [true, true, false]], [4, [false, true, false]], [5, [false, false, false]]]) {
    room(size());
    await kept.save(id(n), 'x', 0);
    assert.deepEqual(texts(), left);
  }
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
  assert.deepEqual(await other.kept.drafts.list(), { rev, files, problems });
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
