import assert from 'node:assert/strict';
import test from 'node:test';
import { colorParts, writeColor } from '../engine/own-file.js';

const color = { id: 'my-000000000001', name: 'Pink', colors: ['#ff6Fa8'] };
const file = { format: 'companion-color', version: 1, for: 'everyone', color };
const read = changes => colorParts({ ...file, color: { ...color, ...changes } });

test('one plain color round trips, also without a name', () => {
  assert.deepEqual(JSON.parse(writeColor({ color })), file);
  assert.deepEqual(read(), { for: 'everyone', color, left: false });
  const { name, ...bare } = color;
  assert.deepEqual(colorParts(JSON.parse(writeColor({ color: bare }))).color, { ...bare, name: '#FF6FA8' });
});

test('richer recipes leave only the first color for wear', () => {
  for (const extra of [{ colors: [...color.colors, '#ffffff'] }, { colors: [...color.colors, '#FFFFFF', '#123456'] },
    { moves: 'abcdefghijklmnop' }, { sparkle: true }, { more: true }]) {
    assert.deepEqual(read(extra), { for: 'everyone', color, left: true });
  }
  assert.equal(read({ name: ' Pink ' }).left, true);
  assert.equal(colorParts({ ...file, more: true }).left, true);
});

test('only for everyone, one to three solid hex colors, an optional word and true', () => {
  assert.equal(colorParts(null), null);
  for (const colors of [null, [], {}, 'red', [null], ['#abc'], ['#12345678'], ['#12345g'], ['#000000', 1], Array(4).fill('#123456')]) assert.equal(read({ colors }), null);
  for (const moves of [null, '', 'abcdefghijklmnopq', 'a1', 'A', true]) assert.equal(read({ moves }), null);
  for (const sparkle of [false, 'true', null, 1]) assert.equal(read({ sparkle }), null);
  for (const whose of [undefined, 'bit', color.id]) assert.equal(colorParts({ ...file, for: whose }), null);
  assert.equal(read({ id: 'red' }), null);
});
