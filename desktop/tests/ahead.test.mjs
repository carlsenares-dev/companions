// Where a moving window is taken to be by whoever hides something behind it (../app/ahead.js).   node --test desktop/tests/ahead.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhead, LAG } from '../app/ahead.js';

const win = (l, t, r, b, id = 'win:1') => ({ id, z: 2, l, t, r, b });
const box = ({ l, t, r, b }) => [l, t, r, b].map(v => Math.round(v * 100) / 100);

test('one that moves is as much further on that side as it goes in that time, and stays what it is on the other', () => {
  const ahead = createAhead();
  assert.equal(ahead([win(100, 100, 400, 300)], 1000)[0].ahead, undefined, 'seen for the first time');
  const [moved] = ahead([win(120, 100, 420, 300)], 1020), far = 20 * LAG / 20;
  assert.deepEqual(box(moved), [120, 100, 420, 300], 'where it is stays as told');
  assert.deepEqual([box(moved.ahead), moved.ahead.id, moved.ahead.z], [[120, 100, 420 + far, 300], 'win:1', 2]);
  const [up] = ahead([win(110, 80, 410, 280)], 1040);
  assert.deepEqual(box(up.ahead), [110 - far / 2, 80 - far, 410, 280]);
  const [wider] = ahead([win(110, 80, 430, 280)], 1060);
  assert.deepEqual(box(wider.ahead), [110, 80, 430 + far, 280], 'only that side went');
});

test('one that stands still, or another one that moves beside it, has none', () => {
  const ahead = createAhead(), other = win(700, 100, 900, 300, 'win:2');
  ahead([win(100, 100, 400, 300), other], 1000);
  const [one, two] = ahead([win(120, 100, 420, 300), other], 1016);
  assert.ok(one.ahead); assert.equal(two, other);
  assert.equal(ahead([win(120, 100, 420, 300), other], 1116)[0].ahead, undefined);
});

test('told again for something else while one moves, it is still on its way', () => {
  const ahead = createAhead();
  ahead([win(100, 100, 400, 300)], 1000);
  const [moved] = ahead([win(120, 100, 420, 300)], 1020), [again] = ahead([win(120, 100, 420, 300)], 1025);
  assert.deepEqual(box(again.ahead), box(moved.ahead));
  const [on] = ahead([win(140, 100, 440, 300)], 1040);
  assert.deepEqual(box(on.ahead), [140, 100, 440 + 20 * LAG / 20, 300], 'at its pace since it last moved');
});

test('a move after a pause didn\'t take the pause, two at once are no jump, and it goes only so far', () => {
  const ahead = createAhead(), at = l => win(l, 100, l + 300, 300), further = (l, now) => { const [w] = ahead([at(l)], now); return w.ahead.r - w.r; };
  ahead([at(100)], 1000);
  assert.equal(further(110, 9000), 10 * LAG / 50);
  assert.equal(Math.round(further(112, 9000.5)), Math.round(2 * LAG / (1000 / 60)));
  assert.equal(further(262, 9020), 160);
});

test('one that jumped has none, neither then nor told again, and one as soon as it goes on from there', () => {
  const ahead = createAhead(), its = (...at) => ahead([win(...at)], now += 20)[0].ahead;
  let now = 1000;
  its(100, 100, 400, 300);
  for (const at of [[261, 100, 561, 300], [100, 100, 400, 300], [0, 0, 1600, 900], [100, 100, 400, 300]]) assert.deepEqual([its(...at), its(...at)], [undefined, undefined], `${at}`);
  assert.deepEqual(box(its(120, 100, 420, 300)), [120, 100, 420 + 20 * LAG / 40, 300], 'at its pace since it last moved');
});
