// Undo and Redo in the menu (ui/menu/history.js): each change has its own way back, and a newer choice is never overwritten.
//   node --test tools/menu-history.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../ui/menu/history.js';

// Something with settings, and a change of one of them.
function begin(saved = { skin: 'original', size: 5, hat: 'none' }) {
  const history = createHistory(), gone = new Set();
  const set = (key, value, { name = `${key} ${value}`, pull = null } = {}) => history.change(name, { read: () => saved[key], write: next => { saved[key] = next; }, canBe: next => !gone.has(next), pull }, () => { saved[key] = value; });
  return { history, saved, set, gone };
}

test('back and forth, one after the other, and a new change ends what could be redone', async () => {
  const { history, saved, set } = begin();
  set('skin', 'gold'); set('size', 6); set('skin', 'rainbow');
  assert.deepEqual([await history.undo(), saved.skin], ['skin rainbow', 'gold']);
  assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], ['size 6', 'skin gold', null]);
  assert.deepEqual(saved, { skin: 'original', size: 5, hat: 'none' });
  assert.deepEqual([await history.redo(), await history.redo(), saved.size], ['skin gold', 'size 6', 6]);
  set('hat', 'crown');
  assert.equal(await history.redo(), null);
  assert.equal(await history.undo(), 'hat crown');
});

test('whoever wants to show it hears what was put back or changed again, by the name it was changed under, and nothing where nothing was', async () => {
  const went = [], history = createHistory({ went: about => went.push(about) }), saved = { hat: 'none' };
  const change = (keys, write) => history.change('Crown', { keys, read: () => saved.hat, write: next => { saved.hat = next; } }, write);
  change(['bit outfit head', 'bit skin'], () => { saved.hat = 'crown'; });
  assert.deepEqual(went, [], 'not the change itself');
  await history.undo();
  await history.redo();
  await history.redo();
  assert.deepEqual(went, ['bit outfit head', 'bit outfit head']);
  history.add({ name: 'Sunset', of: 'bit skin', back: () => {}, again: () => {}, untouched: () => true });
  await history.undo();
  history.add({ name: 'Pip', back: () => {}, again: () => {}, untouched: () => true });
  await history.undo();
  assert.deepEqual(went.slice(2), ['bit skin', null]);
});

test('what somebody else changed since stays: that step falls out, and the one before it is taken', async () => {
  const { history, saved, set } = begin();
  set('size', 6); set('skin', 'gold');
  saved.skin = 'blue';                                          // (another window)
  assert.equal(await history.undo(), 'size 6');
  assert.deepEqual(saved, { skin: 'blue', size: 5, hat: 'none' });
  assert.equal(await history.redo(), 'size 6');
  assert.equal(await history.redo(), null, 'and it has fallen out for good');
  await history.undo();
  saved.size = 7;
  assert.equal(await history.redo(), null, 'the same on the way forth');
  assert.equal(saved.size, 7);
});

test('a change elsewhere in the same companion takes no step with it', async () => {
  const { history, saved, set } = begin();
  set('skin', 'gold');
  saved.hat = 'crown';
  assert.equal(await history.undo(), 'skin gold');
  assert.deepEqual(saved, { skin: 'original', size: 5, hat: 'crown' });
});

test('an Undo for one thing takes the newest step about that, and leaves the others to the Undo of all', async () => {
  const saved = { paint: 'none', skin: 'original' }, history = createHistory();
  const set = (key, value) => history.change(`${key} ${value}`, { keys: [`bit ${key}`], read: () => saved[key], write: next => { saved[key] = next; } }, () => { saved[key] = value; });
  assert.equal(history.canUndo('bit paint'), false);
  set('paint', 'hat'); set('paint', 'shoes'); set('skin', 'gold');
  assert.deepEqual([history.canUndo('bit paint'), history.canUndo('bit size')], [true, false]);
  assert.deepEqual([await history.undo('bit paint'), { ...saved }], ['paint shoes', { paint: 'hat', skin: 'gold' }]);
  assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], ['skin gold', 'paint hat', null]);
  assert.deepEqual([await history.redo(), await history.redo(), await history.redo()], ['paint hat', 'skin gold', 'paint shoes']);
  saved.paint = 'scarf';                                     // (in another window)
  assert.deepEqual([history.canUndo('bit paint'), await history.undo('bit paint'), saved.paint], [false, null, 'scarf']);
});

test('a skin that was deleted is never put back, and a companion that is gone stops nothing', async () => {
  const { history, saved, set, gone } = begin({ skin: 'my-000000000001', size: 5 });
  set('size', 6); set('skin', 'gold');
  gone.add('my-000000000001');
  assert.equal(await history.undo(), 'size 6');
  assert.equal(saved.skin, 'gold');
  history.add({ name: 'Pip', back: () => assert.fail(), again: () => {}, untouched: () => { throw new Error('there is no my-000000000002'); } });
  set('size', 8);
  assert.equal(await history.undo(), 'size 8');
  assert.equal(await history.undo(), null);
});

test('one pull at a slider is one change, the next pull is another', async () => {
  const { history, saved, set } = begin();
  for (const size of [6, 7, 8]) set('size', size, { name: 'Size', pull: 'size' });
  history.settle();
  for (const size of [7, 6]) set('size', size, { name: 'Size', pull: 'size' });
  assert.deepEqual([await history.undo(), saved.size], ['Size', 8]);
  assert.deepEqual([await history.undo(), saved.size], ['Size', 5]);
  assert.deepEqual([await history.redo(), saved.size, await history.redo(), saved.size], ['Size', 8, 'Size', 6]);
});

test('a pull that comes after an Undo doesn’t go on with the change before it', async () => {
  const { history, saved, set } = begin();
  set('hat', 'crown');
  set('size', 6, { name: 'Size', pull: 'size' });
  await history.undo();
  set('size', 7, { name: 'Size', pull: 'size' });
  assert.deepEqual([await history.undo(), saved.size, await history.undo(), saved.hat], ['Size', 5, 'hat crown', 'none']);
});

test('nothing changed is no change, also at a slider that was pulled and put back', async () => {
  const { history, set } = begin();
  set('size', 5);
  for (const size of [6, 7, 5]) set('size', size, { pull: 'size' });
  assert.equal(await history.undo(), null);
});

test('whoever wants to know hears of each change once, of a whole pull too, and not of what is taken back', async () => {
  const saved = { skin: 'original', size: 5 };
  let heard = 0;
  const history = createHistory({ changed: () => { heard++; } });
  const set = (key, value, pull = null) => history.change(key, { read: () => saved[key], write: next => { saved[key] = next; }, pull }, () => { saved[key] = value; });
  set('skin', 'original');
  assert.equal(heard, 0, 'nothing changed is no change');
  set('skin', 'gold');
  for (const size of [6, 7, 8]) set('size', size, 'size');
  assert.equal(heard, 2);
  history.add({ name: 'Pip', back: () => true, again: () => true, untouched: () => true });
  assert.equal(heard, 3, 'also of one that a host has answered');
  history.add({ name: 'This visit', temporary: true, back: () => true, again: () => true, untouched: () => true });
  assert.equal(heard, 3);
  assert.equal(await history.undo(), 'This visit');
  assert.equal(await history.redo(), 'This visit');
  await history.undo(); await history.undo(); await history.redo();
  assert.equal(heard, 3);
});

test('one that somebody else has to do waits for the answer, and one that is refused can be tried again', async () => {
  const history = createHistory();
  let on = true, says = {};
  const answer = async () => { await new Promise(go => setTimeout(go, 5)); return says; };
  const put = async next => { const back = await answer(); if (!back.refused) on = next; return back; };
  history.add({ name: 'Bit off', back: () => put(false), again: () => put(true), untouched: isBack => on === !isBack });
  history.add({ name: 'nothing', back: () => {}, again: () => {}, untouched: () => true });
  const pressed = [history.undo(), history.undo(), history.undo()];       // (faster than it's answered)
  assert.deepEqual([await Promise.all(pressed), on], [['nothing', 'Bit off', null], false]);
  says = { refused: { text: 'full' } };
  assert.deepEqual([await history.redo(), on], [false, false]);
  says = {};
  assert.deepEqual([await history.redo(), on], ['Bit off', true]);
});

// Steps that somebody else does. can: what `back` and `again` answer or throw. asked: how often they were. isIt: whether it's still as the step left it.
// takes: one that took something away, which has no `again`.
function steps(history) {
  const done = [], add = (name, { can = () => true, isIt = () => true, takes = false } = {}) => {
    const it = { name, asked: 0, can, isIt }, does = how => async () => { it.asked++; const answer = it.can(); if (answer !== false && !answer?.refused) done.push(`${how} ${name}`); return answer; };
    history.add({ name, back: does('back'), ...(!takes && { again: does('again') }), untouched: isBack => it.isIt(isBack) });
    return it;
  };
  return { done, add };
}
const no = () => ({ refused: { code: 'moment', text: 'No' } });

test('one that is refused each time is asked again, and is in nobody’s way', async () => {
  const { history } = begin(), { add } = steps(history);
  add('older'); add('old');
  const never = add('never', { can: no });
  assert.deepEqual([await history.undo(), never.asked], [false, 1], 'the first time that is all');
  assert.deepEqual([await history.undo(), await history.undo(), never.asked], ['old', 'older', 3]);
  assert.equal(await history.undo(), false, 'it’s still there, so it isn’t said that there is nothing');
  never.can = () => true;
  assert.deepEqual([await history.undo(), await history.undo()], ['never', null]);
  assert.deepEqual([await history.redo(), await history.redo(), await history.redo(), await history.redo()], ['never', 'older', 'old', null]);
});

test('a disk that refuses for a while costs no step, however often one tries meanwhile', async () => {
  const { history } = begin(), { add, done } = steps(history);
  let isFull = true;
  const disk = () => !isFull;
  add('delete A', { can: disk }); add('size'); add('delete B', { can: disk });
  const said = []; for (let i = 0; i < 10; i++) said.push(await history.undo());
  assert.deepEqual([said.filter(Boolean), done], [['size'], ['back size']]);
  isFull = false;
  assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], ['delete B', 'delete A', null]);
  assert.deepEqual(done, ['back size', 'back delete B', 'back delete A']);
  assert.deepEqual([await history.redo(), await history.redo(), await history.redo()], ['delete A', 'delete B', 'size']);
});

test('before one that stays, one that was touched is kept, too: that one may be what touched it', async () => {
  const { history } = begin(), { add } = steps(history);
  let skin = 'moss', isFull = true;
  add('sunset', { isIt: () => skin === 'sunset' });
  add('moss', { isIt: () => skin === 'moss', can: () => { if (isFull) return no(); skin = 'sunset'; return true; } });
  assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], [false, false, false]);
  isFull = false;
  assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], ['moss', 'sunset', null]);
  add('gone', { isIt: () => false });
  assert.deepEqual([await history.undo(), await history.undo()], [null, null], 'without one that stays it falls out as ever');
});

test('Redo is barred no more than Undo, and something new ends it as ever', async () => {
  const { history, set } = begin(), { add } = steps(history);
  add('one'); const other = add('other');
  await history.undo(); await history.undo();
  other.can = no;
  assert.deepEqual([await history.redo(), await history.redo(), await history.redo()], ['one', false, false]);
  set('size', 9);
  assert.equal(await history.redo(), null);
});

test('one that took something away is over once it’s undone, and Redo has all the others in their order', async () => {
  const { history, saved, set } = begin(), { add, done } = steps(history);
  set('size', 6); add('delete A', { takes: true }); set('skin', 'gold'); add('discard B', { takes: true }); add('delete C', { takes: true }); set('hat', 'crown');
  const all = async does => { const said = []; for (let what; said.length < 20 && (what = await does()) !== null;) said.push(what); return said; };
  assert.deepEqual(await all(history.undo), ['hat crown', 'delete C', 'discard B', 'skin gold', 'delete A', 'size 6']);
  assert.deepEqual([await all(history.redo), saved], [['size 6', 'skin gold', 'hat crown'], { skin: 'gold', size: 6, hat: 'crown' }]);
  assert.deepEqual([await all(history.undo), await all(history.redo)], [['hat crown', 'skin gold', 'size 6'], ['size 6', 'skin gold', 'hat crown']], 'nor is there one of them on the way back again');
  assert.deepEqual(done, ['back delete C', 'back discard B', 'back delete A']);
  add('delete D', { takes: true });
  assert.deepEqual([await history.undo(), await history.redo(), await history.undo()], ['delete D', null, 'hat crown'], 'alone it leaves nothing to redo');
});

test('it leaves the others to Redo also when it was refused first, passed by, or touched by somebody', async () => {
  const { history } = begin(), { add, done } = steps(history), said = async (does, times) => { const all = []; for (let i = 0; i < times; i++) all.push(await does()); return all; };
  add('size'); add('delete A', { takes: true }); add('skin'); const never = add('delete B', { takes: true, can: no }); add('hat');
  assert.deepEqual(await said(history.undo, 5), ['hat', false, 'skin', 'delete A', 'size']);
  assert.deepEqual(await said(history.redo, 4), ['size', 'skin', 'hat', null], 'while it’s still refused');
  await said(history.undo, 3);
  never.can = () => true;
  assert.deepEqual([...await said(history.undo, 2), ...await said(history.redo, 4)], ['delete B', null, 'size', 'skin', 'hat', null], 'and once it has been undone last');
  // Somebody else has brought it back: it falls out, and nothing else does.
  add('delete C', { takes: true, isIt: () => false }); add('cape');
  assert.deepEqual([...await said(history.undo, 2), ...await said(history.redo, 3)], ['cape', 'hat', 'hat', 'cape', null]);
  assert.deepEqual(done.filter(one => one.includes('delete')), ['back delete A', 'back delete B']);
});

test('one that throws is refused, and those who press faster than the answers come get one after the other', async () => {
  const { history } = begin(), { add } = steps(history), error = console.error;
  console.error = () => {};
  try {
    add('old'); add('newer'); add('broken', { can() { throw new Error('No'); } });
    assert.deepEqual(await Promise.all([history.undo(), history.undo(), history.undo()]), [false, 'newer', 'old']);
  } finally { console.error = error; }
});

test('what is changed while an Undo is still under way comes after it', async () => {
  const { history } = begin(), { add } = steps(history);
  let answers;
  add('old'); add('slow', { can: () => new Promise(done => { answers = done; }) });
  const slow = history.undo(); await null; await null;
  add('new');
  answers(no());
  assert.equal(await slow, false);
  assert.deepEqual([await history.undo(), await history.redo()], ['new', 'new']);
});

test('... and one that is undone only after that is no step for Redo any more: it would go over what is newer', async () => {
  const { history } = begin(), { add } = steps(history);
  let answers;
  add('old'); add('slow', { can: () => new Promise(done => { answers = done; }) });
  const slow = history.undo(); await null; await null;
  add('new');
  answers();
  assert.equal(await slow, 'slow');
  assert.equal(await history.redo(), null);
  assert.deepEqual([await history.undo(), await history.undo(), await history.redo()], ['new', 'old', 'old']);
});

test('it remembers sixty', async () => {
  const { history, set } = begin();
  for (let i = 0; i < 70; i++) set('size', 100 + i);
  let count = 0;
  while (await history.undo()) count++;
  assert.equal(count, 60);
});
