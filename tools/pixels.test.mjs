// Painting pixels (blit in engine/pixels.js): those of one color side by side go down as one rectangle, and what is
// seen stays the same, square by square. On a turned canvas they go down as one picture.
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
  assert.equal(painted([[0.5, 0, '#111111'], [1.5, 0, '#111111']]).boxes.length, 2);
  assert.equal(painted(row, {}, { ...STRAIGHT, a: 2, d: 2, e: 7 }).boxes.length, 1, 'twice as fine a screen has whole pixels too');
});

// A turned canvas that keeps what is done to it, and the spare one, which keeps its rectangles and every size it is given.
const turned = (angle, by = 1) => ({ a: by * Math.cos(angle), b: by * Math.sin(angle), c: -by * Math.sin(angle), d: by * Math.cos(angle), e: 300, f: 200 });
const sheet = { ...paper(STRAIGHT), clearRect() { this.boxes = []; } }, sizes = [];
const spare = { w: 300, h: 150, getContext: () => sheet, get width() { return this.w; }, set width(v) { sizes.push(this.w = v); }, get height() { return this.h; }, set height(v) { sizes.push(this.h = v); } };
function putDown(draw, matrix) {
  const { createElement } = document, ctx = { ...paper(matrix), pictures: [], save() {}, restore() {}, drawImage(from, ...to) { assert.equal(from, spare); this.pictures.push(to); } };
  document.createElement = () => spare;
  try { draw(ctx); } finally { document.createElement = createElement; }
  return ctx;
}

test('on a turned canvas the squares go down as one picture, painted upright first: no soft edge between any two', () => {
  const art = [[-1, -2, '#111111'], [0, -2, '#111111'], [-1, -1, '#222222'], [0, -1, '#33333380'], [2, 0, '#111111']], boxes = k => [['#111111', 0, 0, 2 * k, k], ['#222222', 0, k, k, k], ['#33333380', k, k, k, k], ['#111111', 3 * k, 2 * k, k, k]];
  // (A screen twice as fine, one that is a quarter finer and one where things are drawn smaller: whole pixels for a square each time.)
  for (const [by, k] of [[1, 3], [2, 6], [1.25, 4], [0.5, 2], [0, 1]]) for (const angle of [0.3, Math.PI / 2, -2, 1e-9]) {
    const ctx = putDown(to => blit(art, 10.4, 19.6, 3, 700, null, null, to), by ? turned(angle, by) : { ...turned(angle), a: 0, b: 1e-9, c: 0, d: 0 });
    assert.deepEqual(ctx.boxes, [], `${by}, ${angle}: no square by itself`);
    assert.deepEqual(ctx.pictures, [[10 - 3, 20 - 6, 12, 9]], 'where they were');
    assert.equal(ctx.imageSmoothingEnabled, true);
    assert.deepEqual([spare.width, spare.height], [4 * k, 3 * k]);
    assert.deepEqual(sheet.boxes, boxes(k));
  }
  assert.deepEqual(putDown(to => blit([], 0, 0, 3, 0, null, null, to), turned(1)).pictures, [], 'nothing to paint');
  // Squares that lie half a square off (the bones of a skeleton, each around its own middle) lie where they did, and at an odd size none of their edges is between two pixels.
  for (const s of [3, 4]) {
    const between = putDown(to => blit([[0.5, -0.5, '#111111'], [1.5, -0.5, '#222222'], [1.5, 0.5, '#222222']], 0, 0, s, 0, null, null, to), turned(0.3));
    assert.deepEqual([between.pictures, sheet.boxes], [[[s / 2, -s / 2, 2 * s, 2 * s]], [['#111111', 0, 0, s, s], ['#222222', s, 0, s, s], ['#222222', s, s, s, s]]], `size ${s}`);
  }
  // One that is a hair larger for a moment keeps as many pixels for a square: more of them, made smaller again, would be a blur.
  putDown(to => blit(art, 0, 0, 3, 700, null, null, to), turned(0.3, 1.04));
  assert.deepEqual([spare.width, spare.height], [12, 9]);
});

test('turned, a tint and the colors of a look count as they do upright, and the same picture again gives the canvas no new size', () => {
  const look = { color: (tag, c) => (c ? '#aaaaaa' : '#bbbbbb00') }, art = [[0, 0, '@B'], [1, 0, '@B'], [2, 0, 'E']], tint = color => color.replace('a', 'f');
  const upright = painted(art, { x: 0, y: 0, look, tint }).boxes;
  putDown(to => blit(art, 0, 0, 4, 700, look, tint, to), turned(1));
  assert.deepEqual(sheet.boxes, upright);
  sizes.length = 0;
  putDown(to => { blit(art, 0, 0, 4, 700, look, tint, to); blit(art, 50, 0, 4, 700, look, tint, to); }, turned(2));
  assert.deepEqual([sizes, sheet.boxes], [[], upright], 'and nothing is left of the one before');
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
