// The lines under "Couldn't be opened" as somebody uses them, asked from outside: the first press asks, the second takes that one file,
// Cancel takes nothing, and what other tabs do meanwhile doesn't change which file is meant.
//   node --test tools/delete-menu-outside.test.mjs
import { broken, browser, EVERY, everything, good, idOf, keyOf, KINDS, settled, windowOf } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import test from 'node:test';

const DELETE = 'Delete', YES = 'Delete for good', CANCEL = 'Cancel', NEW = 'Mark new';
const put = (b, kind, id, text, rev) => b.write(keyOf(kind, id), `${rev} ${text}`);
const holds = (b, mark) => [...b.values.values()].some(text => text.includes(mark));
const keys = window => window.lines().map(({ key }) => key).sort();
// The line that is about this file: its key names the place, also when it was put aside.
const lineFor = (window, id) => window.lines().find(({ key }) => key.includes(id));
const isAsking = line => line.buttons.join() === [YES, CANCEL].join();

test('each line has a Delete, the first press only asks, Cancel goes back, and the second press takes that file', async t => {
  const b = browser();
  for (const [n, [state, kind]] of EVERY.entries()) put(b, kind, idOf(n + 1), broken(state, kind, idOf(n + 1), `Mark ${n + 1}.`), n + 1);
  const window = await windowOf(t, b.tab());
  assert.equal(window.lines().length, EVERY.length);
  assert.ok(window.lines().every(line => line.buttons.join() === DELETE), 'a Delete each, and nothing else');
  for (const [n, [state, kind]] of EVERY.entries()) {
    const id = idOf(n + 1), what = `${state} ${kind}`, before = new Map(b.values), all = keys(window), text = lineFor(window, id).text;
    await window.press(lineFor(window, id), DELETE);
    assert.ok(isAsking(lineFor(window, id)), what);
    assert.equal(window.lines().filter(isAsking).length, 1, `${what}: only this one asks`);
    assert.deepEqual([b.values, keys(window)], [before, all], `${what}: nothing has happened yet`);
    await window.press(lineFor(window, id), CANCEL);
    assert.deepEqual([lineFor(window, id).text, b.values], [text, before], `${what}: as it was`);
    await window.press(lineFor(window, id), DELETE);
    await window.press(lineFor(window, id), YES);
    await settled();
    const key = keyOf(kind, id);
    before.delete([...before.keys()].find(one => one === `${key}.damaged`) ?? key);
    assert.deepEqual([...b.values.keys()].filter(one => !before.has(one)), [], what);
    for (const [one, entry] of before) assert.equal(b.values.get(one), entry, `${what}: ${one}`);
    assert.ok(!holds(b, `Mark ${n + 1}.`), what);
    assert.equal(lineFor(window, id), undefined, `${what}: its line is gone`);
    assert.equal(window.lines().length, EVERY.length - n - 1);
  }
  assert.deepEqual((await everything(b)).lines, []);
  assert.deepEqual(window.menu.bin()?.textContent ?? '', '', 'and none of them is in the list of the deleted ones');
});

test('with a storage that takes nothing more: the same, and there is room again after it', async t => {
  for (const [state, kind] of EVERY) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}`;
    put(b, 'hat', idOf(2), good('hat', idOf(2), 'A hat'), 1);
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 2);
    b.fill();
    const window = await windowOf(t, b.tab());
    await window.press(lineFor(window, id), DELETE);
    await window.press(lineFor(window, id), YES);
    await settled();
    assert.deepEqual([keys(window), holds(b, 'Mark 1'), holds(b, 'A hat')], [[], false, true], what);
    if (state === 'nested' || state === 'long') assert.equal((await window.made.takeIn(good('skin', idOf(3), NEW))).refused, undefined, `${what}: what it took is free`);
    b.empty();
    assert.deepEqual((await everything(b)).lines, [], what);
  }
});

test('somebody repairs or deletes it in another tab while the line asks: nothing goes, and the line shows how it is now', async t => {
  for (const [state, kind] of EVERY) for (const isHeard of [true, false]) for (const became of ['good', 'broken', 'gone']) {
    const b = browser(), id = idOf(1), what = `${state} ${kind}, now ${became}${isHeard ? '' : ', and this tab has heard nothing'}`;
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
    put(b, 'hat', idOf(2), broken('damaged', 'hat', idOf(2), 'Mark 2'), 6);
    const tab = b.tab(), window = await windowOf(t, tab), { key } = lineFor(window, id), place = key.slice(key.indexOf(':', 8) + 1);
    await window.press(lineFor(window, id), DELETE);
    const asking = lineFor(window, id);
    if (!isHeard) tab.sleep();
    const other = b.tab(), text = became === 'good' ? good(kind, id, NEW) : broken('damaged', kind, id, NEW), entry = b.values.get(place);
    if (became === 'gone') other.storage.removeItem(place);
    else other.storage.setItem(place, place.endsWith('.damaged') ? text : `${Number(/^\d+/.exec(entry)[0]) + 9} ${text}`);
    await settled();
    // (Whatever it shows by now: he presses what was there a moment ago, or what is there.)
    await window.press(asking, YES);
    await settled();
    assert.equal(holds(b, NEW), became !== 'gone', `${what}: what is there now stays`);
    assert.ok(holds(b, 'Mark 2'), what);
    tab.wake();
    await tab.kept.list(); await tab.kept.drafts.list();
    await settled();
    assert.ok(lineFor(window, idOf(2)), what);
    assert.equal(window.lines().filter(isAsking).length, 0, `${what}: whatever asks now asks about something that isn't there any more`);
    if (became === 'gone') assert.equal(lineFor(window, id), undefined, what);
  }
});

test('two lines ask at the same time: each Yes is for its own file, also when the lines before it went meanwhile', async t => {
  const b = browser();
  for (const n of [1, 2, 3, 4]) put(b, 'skin', idOf(n), broken('damaged', 'skin', idOf(n), `Mark ${n}`), n);
  const window = await windowOf(t, b.tab()), other = await windowOf(t, b.tab());
  await window.press(lineFor(window, idOf(3)), DELETE);
  for (const press of [DELETE, YES]) await other.press(lineFor(other, idOf(1)), press);
  await settled();
  assert.equal(lineFor(window, idOf(1)), undefined, 'it is gone here, too');
  await window.press(lineFor(window, idOf(4)), DELETE);
  // (A line can have to be asked again after the list was drawn anew.)
  if (!isAsking(lineFor(window, idOf(3)))) await window.press(lineFor(window, idOf(3)), DELETE);
  await window.press(lineFor(window, idOf(3)), YES);
  await settled();
  assert.deepEqual([1, 2, 3, 4].map(n => holds(b, `Mark ${n}`)), [false, true, false, true]);
  const fourth = lineFor(window, idOf(4));
  if (!isAsking(fourth)) await window.press(fourth, DELETE);
  await window.press(lineFor(window, idOf(4)), YES);
  await settled();
  assert.deepEqual([keys(window).length, holds(b, 'Mark 2'), holds(b, 'Mark 4')], [1, true, false]);
  assert.deepEqual(keys(other), keys(window), 'both tabs show the same');
});

test('pressed twice in a row, faster than it goes: one file is deleted, and nobody hears of an error', async t => {
  const said = t.mock.method(console, 'error', () => {});
  const b = browser();
  for (const n of [1, 2]) put(b, 'hat', idOf(n), broken('newer', 'hat', idOf(n), `Mark ${n}`), n);
  const window = await windowOf(t, b.tab());
  await window.press(lineFor(window, idOf(1)), DELETE);
  const line = lineFor(window, idOf(1));
  await Promise.all([window.press(line, YES), window.press(line, YES)]);
  await settled();
  assert.deepEqual([holds(b, 'Mark 1'), holds(b, 'Mark 2'), keys(window).length, said.mock.callCount()], [false, true, 1, 0]);
});

test('the same id as a companion and as a drawing, both broken: each line is for its own', async t => {
  for (const isDrawing of [false, true]) {
    const b = browser(), id = idOf(1);
    put(b, 'companion', id, broken('newer', 'companion', id, 'Companion'), 1);
    put(b, 'drawing draft', id, broken('newer', 'drawing draft', id, 'Drawing'), 1);
    const window = await windowOf(t, b.tab()), mine = () => window.lines().find(({ key }) => key.startsWith(isDrawing ? 'problem:draft:' : 'problem:made:'));
    assert.equal(window.lines().length, 2);
    await window.press(mine(), DELETE);
    await window.press(mine(), YES);
    await settled();
    assert.deepEqual([holds(b, 'Companion'), holds(b, 'Drawing'), window.lines().length], [isDrawing, !isDrawing, 1]);
  }
});

test('one that was shown here before it broke: with its file gone it isn’t here any more, on any page', async t => {
  for (const kind of KINDS) {
    const b = browser(), id = idOf(1);
    put(b, kind, id, good(kind, id, 'Whole'), 3);
    const tab = b.tab(), window = await windowOf(t, tab), other = await windowOf(t, b.tab());
    b.tab().storage.setItem(`made.${id}`, `9 ${broken('damaged', kind, id, 'Mark 1')}`);
    await settled();
    await window.press(lineFor(window, id), DELETE);
    await window.press(lineFor(window, id), YES);
    await settled();
    assert.ok(!holds(b, 'Mark 1'), kind);
    const now = await everything(b);
    assert.deepEqual([now.made, now.lines], [[], []], kind);
    for (const one of [window, other]) assert.deepEqual([one.lines(), one.made.nameOf(id) ?? null], [[], null], `${kind}: what is shown is what the next start shows`);
  }
});

test('the folder or list as a whole can’t be read: that line has nothing to delete', async t => {
  const { kept } = browser().tab(), fails = async () => { throw new Error('no'); };
  const window = await windowOf(t, null, { ...kept, list: fails, drafts: { ...kept.drafts, list: fails } }).catch(error => error);
  t.mock.method(console, 'error', () => {});
  if (window instanceof Error) { assert.equal(window.message, 'no'); return; }
  assert.deepEqual(window.lines().map(({ buttons }) => buttons), window.lines().map(() => []));
  assert.ok(window.lines().length > 0);
});

test('the same file is taken in once more, whole this time, beside its broken one: whatever became of that, Delete on the line leaves the whole one', async t => {
  for (const [state, kind] of EVERY.filter(([, kind]) => KINDS.includes(kind))) {
    const b = browser(), id = idOf(1), text = good(kind, id, NEW), what = `${state} ${kind}`;
    put(b, kind, id, broken(state, kind, id, 'Mark 1'), 5);
    const window = await windowOf(t, b.tab()), other = await windowOf(t, b.tab());
    await window.press(lineFor(window, id), DELETE);
    const asking = lineFor(window, id), taken = await other.made.takeIn(text);
    await settled();
    // (One that is damaged can be made whole like this. What a newer version made stays, and nothing goes over it.)
    if (['newer', 'long', 'other kind'].includes(state)) assert.ok(holds(b, 'Mark 1'), `${what}: ${JSON.stringify(taken)}`);
    const before = (await everything(b)).made, wasHere = holds(b, 'Mark 1');
    await window.press(lineFor(window, id) ?? asking, lineFor(window, id)?.buttons.includes(DELETE) ? DELETE : YES);
    if (lineFor(window, id)?.buttons.includes(YES)) await window.press(lineFor(window, id), YES);
    await settled();
    const now = await everything(b);
    assert.deepEqual([now.made, now.lines, holds(b, 'Mark 1')], [before, [], false], `${what}: it was ${wasHere ? 'still there' : 'gone already'}`);
    assert.equal(before.length, taken.refused || taken.ask ? 0 : 1, `${what}: ${JSON.stringify(taken)}`);
  }
});
