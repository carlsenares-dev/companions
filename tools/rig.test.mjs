import test from 'node:test';
import assert from 'node:assert/strict';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { buildCompanion, shapesOf } from '../engine/rig.js';

// A small made-up companion: a body of four by two pixels on two legs.
const design = (body = {}) => ({ body: { kind: 'art', art: ['BBBB', 'BBBB'], eyes: { style: 'none', at: [] }, ...body } });
const legs = art => ({ style: 'block', cols: [0, 2], width: 2, length: 1, art });
const draw = (d, pose = {}, shape = 'normal') => buildCompanion(d, { armL: 'none', armR: 'none', legs: 'stand', outfit: { body: 'none', head: 'none' }, face: 1, ...shapesOf(d)[shape], ...pose }, 0);
// What is drawn last at each pixel of a row, from left to right.
const row = (drawn, r) => {
  const at = new Map(drawn.px.filter(q => q[1] === r).map(([c, , tag]) => [c, tag]));
  return [...at.keys()].sort((a, b) => a - b).map(c => at.get(c));
};

test('one drawing for the legs is mirrored on the right, a list is drawn leg by leg as it is', () => {
  assert.deepEqual(row(draw(design({ legs: legs(['ab']) })), -1), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], ['cd']]) })), -1), ['@a', '@b', '@c', '@d']);
});

test('a leg with an empty drawing is not there', () => {
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], []]) })), -1), ['@a', '@b']);
  assert.deepEqual(row(draw(design({ legs: legs([[], ['cd']]) })), -1), ['@c', '@d']);
  assert.deepEqual(row(draw(design({ legs: legs([]) })), -1), []);
});

test('turned to the side it is the same', () => {
  const side = { art: ['BBBB', 'BBBB'], legs: [0, 2] }, turned = art => row(draw(design({ legs: legs(art), side }), { view: 'side' }, 'side'), -1);
  assert.deepEqual(turned(['ab']), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(turned([['ab'], ['cd']]), ['@a', '@b', '@c', '@d']);
});

test('sunglasses cover the whole of a wide eye', () => {
  const eyes = { style: 'bead', at: [[1, 0]], w: 3, h: 2 }, art = ['BBBBB', 'BBBBB'];
  const drawn = draw(design({ art, eyes, legs: { style: 'none', length: 0 } }), { glasses: true });
  assert.deepEqual(row(drawn, -1), Array(5).fill('#121212'));
});

// A drawing of w by h pixels with only one painted, at (c, r).
const dot = (w, h, c, r) => design({ art: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x === c && y === r ? 'B' : '.')).join('')),
  legs: { style: 'none', length: 0 }, palette: { B: '#3E8E5A' } });

test('a drawing of a few pixels never vanishes, however narrow or flat it gets', () => {
  for (const [w, h] of [[5, 5], [4, 7], [8, 4], [11, 9], [32, 32]]) for (let c = 0; c < w; c++) for (let r = 0; r < h; r++) {
    const d = dot(w, h, c, r);
    for (const breath of [false, true]) for (const view of ['front', 'side']) for (const name of Object.keys(shapesOf(d))) {
      assert.ok(draw(d, { view, breath }, name).px.length, `the pixel at ${c}, ${r} of ${w} x ${h} is gone in the shape "${name}"${breath ? ', breathing' : ''}`);
    }
  }
});

test('nor on screen, upright or turned: its size and place stay numbers', async () => {
  globalThis.document = { createElement: () => new BoundsCanvas() };
  globalThis.window = { devicePixelRatio: 1 };
  const { makeCompanion, drawCompanion } = await import('../engine/companion.js');
  const { env } = await import('../engine/core.js');
  const { squish } = await import('../engine/abilities/bounce.js');
  const me = makeCompanion({ id: 'dot', ...dot(5, 5, 2, 2) }, 4);
  const at = [];                                                    // each place and size it's drawn turned at
  for (const rot of [0, 0.3]) for (let k = -3; k <= 3; k++) {
    squish(me, k);
    me.rot = rot;
    env.ctx = Object.create(new BoundsCanvas().getContext('2d'), { drawImage: { value: (canvas, ...a) => { at.push(a); } } });
    drawCompanion(me, 0);
    const numbers = [...Object.values(me.bbox), ...(rot ? at.pop() : [])];
    assert.ok(numbers.every(Number.isFinite), `${me.shape.bw} by ${me.shape.bh} pixels, turned by ${rot}: its box and where it's drawn are ${numbers.join(', ')}`);
  }
});

// A host leaves room for it by these two (a line of text above a heading, the last word of a line).
test('every companion is drawn within the room it asks for, steam, strings and spread wings too', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { readFileSync } = await import('node:fs'), { bounds } = await import('../engine/pixels.js');
  const { makeCompanion, heightOf, reachOf } = await import('../engine/companion.js');
  const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8')), wrong = [];
  for (const id of read('index.json')) {
    const me = makeCompanion(read(`${id}/design.json`), 1);
    for (const sit of [false, true]) for (let now = 0; now < 3000; now += 70) {
      const b = bounds(buildCompanion(me.design, { ...me.pose, ...me.shapes.normal, sit, view: 'front', face: 1, outfit: { body: 'none', head: 'none' } }, now).px);
      if (-b.r0 > heightOf(me, 1) || Math.max(-b.c0, b.c1 + 1) > reachOf(me)) { wrong.push(`${id}, ${now} ms`); break; }
    }
  }
  assert.deepEqual(wrong, []);
});
