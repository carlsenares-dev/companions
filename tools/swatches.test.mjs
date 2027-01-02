// The colors of a companion as the menu shows them (ui/swatches.js): what somebody can take while coloring their own.
//   node --test tools/swatches.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from './lib/live.mjs';
import { lookFor, skinsFor } from '../engine/skins.js';
import { colorsOf, swatchBackground } from '../ui/swatches.js';

test('the website shows a moving skin’s picture, otherwise its color or a pie of its colors', () => {
  const shares = [['red', 1], ['blue', 3]];
  const pictures = {
    rainbow: 'conic-gradient(#ff5a5a, #ffb03b, #f7e24a, #5ad66a, #4ab3f7, #8a6af7, #f25ad0, #ff5a5a)',
    sparkle: 'radial-gradient(circle at 30% 32%, #fff 0 2px, transparent 3px), radial-gradient(circle at 68% 62%, #fff 0 1.5px, transparent 2.5px), radial-gradient(circle at 60% 24%, #fff 0 1px, transparent 2px), #c7b6f2',
    gold: 'linear-gradient(135deg, #a97d18, #f7e08a 45%, #d9a92e 62%, #a97d18)',
    diamond: 'linear-gradient(135deg, #4C98C9, #D2F0FF 45%, #8FD3F7 62%, #4C98C9)',
    lava: 'radial-gradient(circle at 34% 38%, #FFE680 0 2px, transparent 3px), linear-gradient(155deg, #3A160C 18%, #E04A14 42%, #FFA024 52%, #E04A14 62%, #3A160C 85%)',
    galaxy: 'radial-gradient(circle at 30% 30%, #fff 0 1.5px, transparent 2.5px), radial-gradient(circle at 70% 64%, #CFD6FF 0 1px, transparent 2px), radial-gradient(circle at 58% 42%, #B65BD6, transparent 62%), #211A55',
    aurora: 'linear-gradient(160deg, #2FD39A, #2FB8D3 40%, #6A5BE0 70%, #B05BD6)',
    matrix: 'linear-gradient(#0f6128, #d8ffe0) 28% 15% / 3px 45% no-repeat, linear-gradient(#0f6128, #6bff95) 52% 80% / 3px 50% no-repeat, linear-gradient(#0f6128, #d8ffe0) 74% 30% / 3px 35% no-repeat, #050805',
  };
  for (const [fx, picture] of Object.entries(pictures)) assert.equal(swatchBackground({ fx, skinColor: 'red', shares }), picture, fx);
  assert.equal(swatchBackground({ skinColor: 'red', shares }), 'red');
  assert.equal(swatchBackground({ fx: 'unknown', shares }), 'conic-gradient(red 0deg 90deg, blue 90deg 360deg)');
});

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
