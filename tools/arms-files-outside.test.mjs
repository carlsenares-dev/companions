import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readMade, writeMade } from '../engine/made-file.js';
import { cleanSource } from '../engine/made-source.js';
import { build } from '../maker/plans/free.js';

const readAgain = (text, id) => readMade(text, { id, source: true });

const art = Array(4).fill('BBBB');
const palette = { B: '#808080', a: '#225536', b: '#9e4325' };
const none = { how: 'none' };
const arms = {
  style: 'block', row: 1, width: 1, length: 2, color: '#813510',
  art: ['a', 'b'], right: { row: 0 }, artR: ['b', 'a'],
  only: 'left', side: { width: 2, row: 2 }, sideArt: ['ba', 'ab'],
};

function drawing(added) {
  return { plan: 'free', by: 1, kind: 'noLegs', side: { from: 'front' }, colors: palette, picks: {},
    front: { art, eyes: none, legs: none, hanging: none, arms: { how: 'added', ...added } } };
}

test('A file keeps right, only, side and their drawings in both design and source', async t => {
  const id = 'my-armexamples1';
  const base = { id, name: 'Arms', group: 'Yours', moves: { attack: 'stomp', sleep: 'dreamcloud', walk: 'scoot' },
    body: { kind: 'art', art, palette, arms, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 },
      side: { art, armCol: 1, left: { art, arm: ['ab', 'bb'] } } } };
  const rawSource = drawing(arms), source = cleanSource(rawSource);
  assert.deepEqual(source?.front.arms, rawSource.front.arms);
  for (const [label, fields] of [['same width', arms],
    ['wider dormant right arm', { ...arms, right: { width: 2 }, artR: ['ab', 'ba'] }]]) {
    await t.test(label, () => {
      const design = { ...base, body: { ...base.body, arms: fields } };
      const first = writeMade({ design, source }), got = readAgain(first, id);
      assert.deepEqual(got, { design, source });
      assert.equal(writeMade(got), first);
      assert.deepEqual(readAgain(writeMade(got), id), got);
    });
  }
});

test('Added source artR is kept at the width of its right arm', () => {
  const input = drawing({ ...arms, right: { width: 2 }, artR: ['ab', 'ba'] });
  assert.deepEqual(cleanSource(input)?.front.arms, input.front.arms);
});

test('Every kept file in tools/maker opens, is built again and keeps its bytes', () => {
  const dir = new URL('./maker/', import.meta.url), kept = readdirSync(dir).filter(name => name.endsWith('.json'))
    .map(name => ({ name, text: readFileSync(new URL(name, dir), 'utf8').trim() }))
    .filter(({ text }) => JSON.parse(text).format === 'companion');
  assert.ok(kept.length);
  for (const { name, text } of kept) {
    const { id, group, body } = JSON.parse(text).design, got = readAgain(text, id);
    assert.equal(got.locked, undefined, name);
    assert.equal(writeMade(got), text, name);
    const { design } = build(got.source, { name: got.design.name });
    // (The first ones don't say yet where its mouth is, though it was marked.)
    if (!body.mouths) { assert.equal(design.body.mouths.length, 1, name); delete design.body.mouths; delete design.body.side.mouths; }
    assert.equal(writeMade({ design: { ...design, id, group }, source: got.source }), text, name);
  }
});
