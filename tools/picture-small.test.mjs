// Detail that can be lost when making a drawing of a larger picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawer } from '../maker/picture-part.js';
import { drawingOf, readPicture } from '../maker/picture.js';
import { drawn, rgbOf } from './lib/test-pictures.mjs';

const ink = [30, 25, 45], paper = [255, 255, 255];
const disc = (inside, radius = 96) => drawn(240, 240, (x, y) => Math.hypot(x - 120, y - 120) < radius ? inside(x, y) : paper);

test('a light glint and a cut through dark ink survive at 24, each thinner than a square', () => {
  // Eight pixels a square. The slit opens onto the paper, the glint is surrounded by ink.
  const picture = disc((x, y) => (Math.hypot(x - 92, y - 92) < 2.5 || (x > 120 && Math.abs(y - 140) < 1.5) ? paper : ink));
  const read = readPicture(picture), drawing = drawingOf(picture, read, { size: 24 });
  const { art, colors, cut, kept } = drawing;
  assert.deepEqual([kept.as, kept.width, kept.height, kept.colors], ['small', 24, 24, 2]);
  assert.equal(colors[art[8][8]], '#ffffff');
  for (let x = 13; x < 22; x++) {
    assert.equal(art[14][x], '.');
    assert.ok(cut.squares.some(([c, r]) => c === x && r === 14));
    for (const y of [13, 15]) assert.equal(colors[art[y][x]], '#1e192d');
  }
});

test('soft edges and very close shades leave flat areas with just their two colors', () => {
  const picture = disc((x, y) => (Math.hypot(x - 120, y - 120) < 54 ? [228, 107, 56] : [21 + Math.floor(x / 40), 45, 80]));
  const { kept } = createDrawer(picture)({ size: 24, colors: 32 });
  assert.deepEqual([kept.as, kept.colors], ['small', 2]);
});

test('a tight crop can still have plain paper, and the switch restores it', () => {
  const picture = disc(() => ink, 130), draw = createDrawer(picture);
  const away = draw({}), back = draw({ background: false });
  assert.deepEqual([away.kept.background, away.art[0][0]], ['gone', '.']);
  assert.deepEqual([back.kept.background, back.kept.painted], ['back', 24 * 24]);
  assert.deepEqual(draw({ background: true }), away);
  const bands = drawn(180, 160, (x, y) => y < 80 + x / 15 ? [48, 165, 230] : [23, 120, 55]);
  assert.equal(createDrawer(bands)({}).kept.background, 'mixed');
});

test('fine rings get more room automatically, and a chosen size or color limit wins', () => {
  const rings = disc((x, y) => (Math.floor(Math.hypot(x - 120, y - 120) / 6) % 2 ? ink : [255, 206, 82]));
  const draw = createDrawer(rings), auto = draw({ size: 'auto' });
  assert.equal(auto.kept.size, 48);
  assert.deepEqual(Object.values(auto.colors).sort(), ['#1e192d', '#ffce52']);
  assert.ok(auto.art[24].replaceAll('.', '').replace(/(.)\1+/g, '$1').length >= 26);
  assert.equal(draw({ size: 24 }).kept.width, 24);
  assert.equal(draw({ size: 31, colors: 2 }).kept.width, 31);
  assert.deepEqual(draw({ size: 'auto', colors: 2 }), auto);
  assert.equal(createDrawer(disc(() => ink))({ size: 'auto' }).kept.size, 24);
});

test('with two colors, a pair of small spots cannot cost the picture its two contrasting halves', () => {
  const picture = disc((x, y) => (Math.hypot(Math.abs(x - 120) - 36, y - 92) < 6 ? [135, 114, 64] : y < 120 ? ink : [255, 206, 82]));
  const { art, colors } = createDrawer(picture)({ size: 24, colors: 2 });
  assert.equal(Object.keys(colors).length, 2);
  assert.notEqual(art[5][12], art[18][12]);
  assert.ok(rgbOf(colors[art[5][12]])[0] < 50);
  assert.ok(rgbOf(colors[art[18][12]])[0] > 230);
});
