// Painting pixels (blit in engine/pixels.js): those of one color side by side go down as one rectangle, and what is
// seen stays the same, square by square.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids } from './lib/live.mjs';
import { blit } from '../engine/pixels.js';
import { buildCompanion } from '../engine/rig.js';
import { shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';

const STRAIGHT = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
// A canvas that keeps the rectangles painted on it, turned and scaled as `matrix` says; with none it can't tell.
const paper = matrix => ({ boxes: [], fillStyle: '', fillRect(...box) { this.boxes.push([this.fillStyle, ...box]); }, ...(matrix && { getTransform: () => matrix }) });
// Every square (s wide) of what was painted, with the colors on it from the first to the last.
function squares({ boxes }, s) {
  const at = new Map();
  for (const [color, x, y, w, h] of boxes) for (let i = 0; i < w / s; i++) for (let j = 0; j < h / s; j++) {
    const key = `${x + i * s} ${y + j * s}`;
    at.set(key, [...(at.get(key) || []), color]);
  }
  return new Map([...at].sort());
}
const painted = (px, { x = 10, y = 20, s = 4, look = null, tint, now = 700 } = {}, matrix = STRAIGHT) => {
  const ctx = paper(matrix);
  blit(px, x, y, s, now, look, tint, ctx);
  return ctx;
};

test('pixels of one color in a row are one rectangle, from the left as from the right', () => {
  const row = [[0, 0, '#111111'], [1, 0, '#111111'], [2, 0, '#222222'], [3, 0, '#222222'], [4, 0, '#222222'], [4, 1, '#222222'], [6, 1, '#222222']];
  const boxes = [['#111111', 10, 20, 8, 4], ['#222222', 18, 20, 12, 4], ['#222222', 26, 24, 4, 4], ['#222222', 34, 24, 4, 4]];
  assert.deepEqual(painted(row).boxes, boxes);
  assert.deepEqual(painted(row.slice(0, 5).reverse()).boxes, boxes.slice(0, 2).reverse());
  assert.deepEqual(painted([[0, 0, '#11111180'], [0, 0, '#11111180'], [1, 0, '#11111180']]).boxes, [['#11111180', 10, 20, 4, 4], ['#11111180', 10, 20, 8, 4]], 'one on top of the other stays two');
  assert.deepEqual(painted([]).boxes, []);
  assert.equal(painted([[0, 0, '#111111'], [1, 0, '#222222']], { tint: c => (c === '#111111' ? null : c) }).boxes.length, 2, 'a color the canvas makes nothing of is painted, too');
  assert.deepEqual(painted(row.slice(0, 3), { tint: () => '#333333' }).boxes, [['#333333', 10, 20, 12, 4]]);
});

test('where the edges between pixels are soft, every pixel is painted by itself', () => {
  const row = [[0, 0, '#111111'], [1, 0, '#111111']], alone = (options, matrix) => assert.equal(painted(row, options, matrix).boxes.length, 2);
  alone({}, null);
  alone({ s: 3.5 });
  alone({ s: 3 }, { ...STRAIGHT, a: 1.25, d: 1.25 });
  alone({}, { ...STRAIGHT, e: 0.5 });
  alone({}, { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 });
  assert.equal(painted([[0.5, 0, '#111111'], [1.5, 0, '#111111']]).boxes.length, 2);
  assert.equal(painted(row, {}, { ...STRAIGHT, a: 2, d: 2, e: 7 }).boxes.length, 1, 'twice as fine a screen has whole pixels too');
});

test('every companion looks the same painted either way, with far fewer rectangles', () => {
  let each = 0, joined = 0;
  for (const id of ids) for (const [skin, view, face] of [['original', 'front', 1], ['original', 'side', -1], ['gold', 'side', 1], ['rainbow', 'front', 1]]) {
    const design = designs[id], look = lookFor(design, skin), shapes = shapesOf(design);
    const { px } = buildCompanion(look.design || design, { armL: 'side', armR: 'up', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'tophat' }, extra: look.extra, ...shapes[view === 'side' ? 'side' : 'normal'], view, face }, 700);
    const one = painted(px, { look }, null), other = painted(px, { look });
    assert.deepEqual(squares(other, 4), squares(one, 4), `${id}, ${skin}, ${view}`);
    if (skin === 'original') { each += one.boxes.length; joined += other.boxes.length; }
  }
  assert.ok(joined < each / 2, `${joined} rectangles for ${each} pixels`);
});
