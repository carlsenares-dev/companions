// The colors of a companion as the menu shows them (ui/swatches.js): what somebody can take while coloring their own.
//   node --test tools/swatches.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from './lib/live.mjs';
import { lookFor, skinsFor } from '../engine/skins.js';
import { colorsOf } from '../ui/swatches.js';

test('a companion has the colors somebody sees on it, the largest first, each once', () => {
  assert.deepEqual(colorsOf(designs.bit, lookFor(designs.bit)), ['#3db4f5', '#2a95de', '#8fdcff', '#1f78c2', '#eaf9ff', '#ff8fb0', '#1b2a40']);
  assert.deepEqual(colorsOf(designs.clawd, lookFor(designs.clawd)), ['#d77757', '#211a16'], 'a block has its body and its eyes');
});

test('every companion has some in every skin, as codes the chooser takes', () => {
  for (const [id, design] of Object.entries(designs)) for (const key of skinsFor(design)) {
    const got = colorsOf(design, lookFor(design, key));
    assert.ok(got.length && got.length === new Set(got).size && got.every(color => /^#[0-9a-f]{6}$/.test(color)), `${id} in ${key}: ${got}`);
  }
});

test('in another skin it has that one’s, and in a rainbow its own', () => {
  const { bit } = designs, own = colorsOf(bit, lookFor(bit)), still = skinsFor(bit).find(key => lookFor(bit, key).skinColor && !lookFor(bit, key).fx);
  assert.equal(colorsOf(bit, lookFor(bit, still))[0], lookFor(bit, still).skinColor.toLowerCase());
  assert.notDeepEqual(colorsOf(bit, lookFor(bit, still)), own);
  assert.deepEqual(colorsOf(bit, lookFor(bit, 'rainbow')), own);
});

test('eyes that are part of the drawing add none, and limbs in colors of their own do', () => {
  const body = { ...designs.bit.body, main: undefined, art: ['aab', 'aaa'], palette: { a: '#101010', b: '#202020' }, side: undefined }, of = more => { const design = { ...designs.bit, id: 'plain', body: { ...body, ...more } }; return colorsOf(design, lookFor(design)); };
  assert.deepEqual(of({ eyes: { style: 'none', at: [[0, 0]], color: '#abcdef' } }), ['#101010', '#202020']);
  assert.deepEqual(of({ eyes: { style: 'bead', at: [[0, 0]], color: '#abcdef', white: '#fedcba' }, legs: { style: 'block', cols: [0], width: 1, length: 1, color: '#0000ff', foot: '#00ff00' } }), ['#101010', '#202020', '#0000ff', '#00ff00', '#abcdef', '#fedcba']);
});
