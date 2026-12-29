import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blockOf, blockParts, writeBlock } from '../engine/own-file.js';

const file = name => JSON.parse(readFileSync(new URL('./blocks/' + name + '.json', import.meta.url)));
const stripe = file('stripe'), { block } = stripe;

test('two blocks, from the top down, unchanged through a file', () => {
  for (const given of [stripe, file('pip')]) {
    const read = blockParts(given);
    assert.deepEqual(read, { for: 'everyone', block: given.block, left: false });
    assert.deepEqual(JSON.parse(writeBlock(read)), given);
    for (const part of [read.block, read.block.colors, read.block.rows]) assert.ok(Object.isFrozen(part));
    assert.notEqual(read.block.rows, given.block.rows);
  }
  for (const who of [undefined, 'bit', block.id, null]) assert.equal(blockParts({ ...stripe, for: who }), null);
  const { name, ...unnamed } = block;
  assert.deepEqual(blockParts({ ...stripe, block: unnamed }), { for: 'everyone', block: { ...unnamed, name: 'Unnamed' }, left: false });
  for (const more of [{ later: 1 }, { block: { ...block, extra: true } }, { block: { ...block, name: ' ' } }]) assert.equal(blockParts({ ...stripe, ...more }).left, true);
});

test('one check for files and pictures, with a floor and at least half the squares filled', () => {
  const half = Array(7).fill('aaaaa.....'), rows = block.rows;
  const colors = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyzABCDEF'].map(ch => [ch, '#FfaB01']));
  assert.ok(blockOf({ ...block, colors, rows: half }));
  for (const wrong of [null, {}, ...[undefined, 'block:' + block.id, 'my-123'].map(id => ({ ...block, id })),
    ...[[], null, {}, { ...colors, G: '#123456' }, ...['#fff', '#FFFFFF80', '#FFFFFG', '112233', null].map(c => ({ ...colors, a: c })),
      ...['.', 'ab', '@', '__proto__'].map(ch => ({ ...block.colors, [ch]: '#123456' }))].map(colors => ({ ...block, colors })),
    ...[null, rows.join(''), rows.slice(1), [...rows, rows[0]], Array(7).fill('a'.repeat(11)), Array(7).fill('a'.repeat(9)),
      half.with(0, 'aaaa......'), rows.with(6, '..........'), rows.with(0, 'aaaaac....'), rows.with(0, 123), rows.with(1, 'aa')].map(rows => ({ ...block, rows }))]) {
    assert.equal(blockOf(wrong), null);
    assert.equal(blockParts({ ...stripe, block: wrong }), null);
  }
});
