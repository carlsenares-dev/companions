import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alone, apart, asideOf, together } from '../maker/arms.js';

const red = '#aa3424', gold = '#cb9324', green = '#347a31', blue = '#195cb4';
const thin = { row: 3, at: -2, color: red };
const slim = { row: 1, at: 2, width: 1, length: 5, sleeve: 3, color: red, hand: gold, rest: 'side' };
const wide = { row: 4, at: -3, width: 6, length: 2, sleeve: 2, color: green, hand: blue, rest: 'hold' };
const part = { how: 'added', style: 'block', swing: 0.6 };
const pair = { ...part, ...slim, right: wide };

// A missing offset is zero, and an unspecified rest pose is the usual side pose.
const semantic = arm => arm && { at: 0, ...(arm.width && { rest: 'side' }), ...arm };
function expectPair(arms, left, right) {
  const split = apart(arms);
  assert.deepEqual({ left: semantic(split.left), right: semantic(split.right) },
    { left: semantic(left), right: semantic(right) });
}

test('apart fills the right arm from the left and gives back each separate field', () => {
  assert.deepEqual(apart(pair), { left: slim, right: wide });
  assert.deepEqual(apart({ ...part, ...slim, right: { row: 6 } }), { left: slim, right: { ...slim, row: 6 } });
  assert.deepEqual(apart({ how: 'added', ...thin, right: { color: green } }), { left: thin, right: { ...thin, color: green } });
});

test('together writes only arm differences and can keep a separate but equal right arm', () => {
  const other = { ...slim, row: 6, color: green };
  const packed = together(pair, slim, other);
  assert.deepEqual(packed.right, { row: 6, color: green });
  expectPair(packed, slim, other);
  assert.equal(packed.swing, part.swing);
  assert.equal(packed.how, part.how);
  assert.equal(together(pair, slim, slim).right, undefined);
  assert.deepEqual(together(pair, slim, slim, { alike: false }).right, {});
});

test('alone keeps each arm in its named slot with its own fields', () => {
  expectPair(alone(pair, 'left'), slim, null);
  expectPair(alone(pair, 'right'), null, wide);
  expectPair(alone({ how: 'added', ...thin }, 'right'), null, thin);
});

test('a pair can be packed with neither side present', () => {
  expectPair(together({ how: 'added' }, null, null), null, null);
});

test('apart reads a source with no arms as two missing arms', () => {
  expectPair({ how: 'none' }, null, null);
});

test('asking for a missing arm leaves both sides absent', () => {
  expectPair(alone({ how: 'added', row: 0, color: red, only: 'left' }, 'right'), null, null);
});

test('the side view substitutes its own place and keeps each arm shape and color', () => {
  const place = { row: 7, at: 3 };
  const side = asideOf(pair, place);
  assert.deepEqual(side.right, { width: 6, length: 2, sleeve: 2, color: green, hand: blue, rest: 'hold' });
  expectPair(side, { ...slim, ...place }, { ...wide, ...place });
  expectPair(asideOf({ how: 'added', ...thin, only: 'right' }, place), null, { ...thin, ...place });
});

for (const [kind, base, variants] of [
  ['thin', { how: 'added' }, [thin, { ...thin, row: 7, at: 2, color: green }]],
  ['block', part, [slim, wide, { ...slim, width: 2, length: 4, sleeve: 2 }]],
]) {
  test(`${kind} arms round-trip with either side absent, equal or different`, () => {
    for (const left of [...variants, null]) {
      for (const right of [...variants, null]) {
        if (!left && !right) continue; // Covered by the empty-pair case.
        const packed = together(base, left, right);
        expectPair(packed, left, right);
        const place = { row: 0, at: -5 };
        expectPair(asideOf(packed, place), left && { ...left, ...place }, right && { ...right, ...place });
        if (left) expectPair(alone(packed, 'left'), left, null);
        if (right) expectPair(alone(packed, 'right'), null, right);
      }
    }
  });
}
