import test from 'node:test';
import assert from 'node:assert/strict';
import { comparePixels } from '../preview/gallery/compare.js';

function image(width = 64, height = 64, color = 220) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([color, color, color, 255], i);
  return { width, height, data };
}
const copy = a => ({ ...a, data: a.data.slice() });
function pixel(a, x, y, color) { a.data.set([color, color, color, 255], (y * a.width + x) * 4); }
function rect(a, x, y, width, height, color) {
  for (let yy = y; yy < y + height; yy++) for (let xx = x; xx < x + width; xx++) pixel(a, xx, yy, color);
}
function softEdge() {
  const a = image();
  rect(a, 10, 10, 5, 30, 40);
  rect(a, 15, 10, 1, 30, 100);
  rect(a, 16, 10, 1, 30, 180);
  return a;
}

test('equal pixels stay exactly same; small soft-edge noise is accepted in either order', () => {
  const a = softEdge(), b = copy(a);
  assert.equal(comparePixels(a, b), 'same');
  pixel(b, 15, 20, 118);
  assert.equal(comparePixels(a, b), 'noise');
  assert.equal(comparePixels(b, a), 'noise');
});

test('channel and alpha limits are strict', () => {
  const a = softEdge(), b = copy(a);
  pixel(b, 15, 20, 126);
  assert.equal(comparePixels(a, b), 'noise');
  pixel(b, 15, 20, 127);
  assert.equal(comparePixels(a, b), 'changed');
  pixel(b, 15, 20, 100);
  b.data[(20 * b.width + 15) * 4 + 3]--;
  assert.equal(comparePixels(a, b), 'changed');
});

test('a one-step flat-color pixel edit is changed, in an interior or on a sharp edge', () => {
  const a = image(); rect(a, 10, 10, 10, 30, 40);
  for (const x of [14, 19]) {
    const b = copy(a); pixel(b, x, 20, 41);
    assert.equal(comparePixels(a, b), 'changed');
    assert.equal(comparePixels(b, a), 'changed');
  }
});

test('flat edits stay changed even when the sheet also contains rendering noise', () => {
  const a = softEdge(), b = copy(a);
  pixel(b, 15, 20, 118);
  pixel(b, 50, 50, 219);
  assert.equal(comparePixels(a, b), 'changed');
});

test('a flat-color pixel beside a soft edge cannot authorize its own change', () => {
  const a = softEdge(), b = copy(a);
  pixel(b, 14, 20, 41);
  assert.equal(comparePixels(a, b), 'changed');
});

test('small flat fill rounding can join a soft edge, but larger steps cannot', () => {
  const a = softEdge(), b = copy(a);
  pixel(b, 15, 20, 118);
  rect(b, 11, 19, 3, 3, 43);
  assert.equal(comparePixels(a, b), 'noise');
  pixel(b, 12, 20, 44);
  assert.equal(comparePixels(a, b), 'changed');
});

test('a recolored flat patch cannot authorize itself as rendering noise', () => {
  const a = image(), b = copy(a);
  rect(b, 30, 30, 3, 3, 219);
  assert.equal(comparePixels(a, b), 'changed');
});

test('a limb or prop shifted one pixel is changed, even with low contrast', () => {
  for (const color of [40, 205]) {
    const a = image(), b = image();
    rect(a, 20, 20, 3, 8, color);
    rect(b, 21, 20, 3, 8, color);
    assert.equal(comparePixels(a, b), 'changed');
  }
});

test('a changed caption pixel run is changed', () => {
  const a = image(), b = copy(a);
  rect(a, 10, 10, 6, 2, 40); rect(b, 10, 10, 8, 2, 40);
  assert.equal(comparePixels(a, b), 'changed');
});

test('dimension changes are changed, including equal byte lengths', () => {
  assert.equal(comparePixels(image(32, 64), image(64, 32)), 'changed');
  assert.equal(comparePixels(image(), image(64, 65)), 'changed');
});

test('noise occupying more than two percent of a sheet is changed', () => {
  const a = image(), b = copy(a);
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    pixel(a, x, y, 60 + x + y); pixel(b, x, y, 60 + x + y);
  }
  for (let n = 0; n < 81; n++) {
    const x = 10 + n % 9, y = 10 + Math.floor(n / 9);
    pixel(b, x, y, 61 + x + y);
  }
  assert.equal(comparePixels(a, b), 'noise');
  pixel(b, 30, 30, 121);
  assert.equal(comparePixels(a, b), 'changed');
});

test('the absolute noise limit also applies to large sheets', () => {
  const a = image(2000, 2000), b = copy(a);
  for (let y = 0; y < 25; y++) for (let x = 0; x < a.width; x++) {
    const color = 60 + (x + y) % 100;
    pixel(a, x, y, color); pixel(b, x, y, color);
    if (y < 24) pixel(b, x, y, color + 1);
  }
  assert.equal(comparePixels(a, b), 'noise');
  pixel(b, 10, 24, 95);
  assert.equal(comparePixels(a, b), 'changed');
});
