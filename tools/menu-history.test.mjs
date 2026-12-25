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

test('it remembers sixty', async () => {
  const { history, set } = begin();
  for (let i = 0; i < 70; i++) set('size', 100 + i);
  let count = 0;
  while (await history.undo()) count++;
  assert.equal(count, 60);
});
