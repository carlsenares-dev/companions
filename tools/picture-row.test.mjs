// The row of an animation's pictures (maker/editor/picture-row.js), what of it needs no page: which part of the grid the small
// pictures show, and where one that is dragged comes to lie. What somebody does with the row is in tools/webkit/play-editor.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeAt, placeOf, seenPart } from '../maker/editor/picture-row.js';

test('the small pictures show the part of the grid that something is colored in, over all of them', () => {
  assert.deepEqual(seenPart([['.....', '.AA..', '.....'], ['.....', '.....', '..BB.']]), [1, 1, 3, 2]);
  assert.deepEqual(seenPart([['A....', '.....'], ['.....', '....A']]), [0, 0, 5, 2]);
  assert.deepEqual(seenPart([['.....', '.....']]), [0, 0, 5, 2], 'all of it when nothing is');
});

test('one that is dragged goes where its middle is over the others’', () => {
  const middles = [30, 100, 170, 240];
  assert.deepEqual([20, 90, 110, 180, 500].map(x => placeAt(middles, 0, x)), [0, 0, 1, 2, 3]);
  assert.deepEqual([500, 180, 110, 90, 20].map(x => placeAt(middles, 3, x)), [3, 3, 2, 1, 0]);
  assert.equal(placeAt(middles, 1, 100), 1, 'where it was');
});

test('which picture is on is told by its look, also where two of them look the same', () => {
  const looks = ['a', 'b', 'c', 'b'], go = (order, seen) => { let at = -1; return seen.map(look => { at = placeOf(look, looks, order, at); return order[at] ?? null; }); };
  assert.deepEqual(go([0, 1, 2, 3], ['a', 'b', 'c', 'b', 'a', 'b']), [0, 1, 2, 3, 0, 1]);
  assert.deepEqual(go([0, 1, 2, 1], ['a', 'b', 'c', 'b', 'a']), [0, 1, 2, 1, 0], 'there and back');
  assert.deepEqual(go([0, 1, 2, 3], ['a', 'c', 'a']), [0, 2, 0], 'one was too short to be seen');
  assert.deepEqual(go([0, 1, 2, 3], ['a', 'gone', 'b']), [0, null, 1], 'it’s another look now, and begins anew');
});
