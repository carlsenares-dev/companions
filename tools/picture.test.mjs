// A picture as the beginning of a drawing (maker/picture.js): sprites come back as they were drawn, whatever was done to them;
// nothing else is taken for one; and what is shrunk keeps its eyes and its outline. All pictures are made in lib/test-pictures.mjs.
//   node --test --test-timeout=60000 tools/picture.test.mjs
//   PICTURES=20000 PICTURES_START=5000 node --test ...     more pictures that aren't sprites (300 by itself)
//   PICTURES_TABLE=1 node --test ...                       the table of maker/picture.js once more
import test from 'node:test';
import assert from 'node:assert/strict';
import { apart, toLab } from '../engine/color.js';
import { cleanSource } from '../engine/made-source.js';
import { foundAgain } from '../maker/guess.js';
import { drawingOf, readPicture } from '../maker/picture.js';
import { emptySource } from '../maker/source.js';
import { drawn, figure, groundFor, hexOf, jpeg, kinds, noSprite, pictureOf, sprites } from './lib/test-pictures.mjs';

const ours = sprites(), pictures = kinds(), THIRD = 1 / 3, MARGIN = [13, 9, 11, 14];
const some = n => ours.filter((_, i) => i % n === 0);
const colorAt = ({ art, colors }, c, r) => (art[r]?.[c] === undefined || art[r][c] === '.' ? null : colors[art[r][c]]);
const squaresOf = drawing => drawing.art.flatMap((row, r) => [...row].map((_, c) => [c, r, colorAt(drawing, c, r)]));

// What came of a sprite: "right", "no grid", or what is wrong. A hole inside it that nothing leads to keeps the color behind it, and with noise a color may be a
// little off.
const OFF = 0.12;
function compared({ id, rows }, { ground = null, ...how }) {
  const picture = pictureOf(rows, { ...how, ground }), read = readPicture(picture), drawing = drawingOf(picture, read);
  if (how.pitch !== 1 && !read.grid) return 'no grid';
  if (drawing.art.length !== rows.length || drawing.art[0].length !== rows[0].length) return `${id}: ${drawing.art[0].length} x ${drawing.art.length}, not ${rows[0].length} x ${rows.length}`;
  const like = (a, b) => a === b || (how.quality > 0 && a !== null && b !== null && apart(a, b) < OFF);
  const wrong = squaresOf(drawing).filter(([c, r, got]) => !like(got, rows[r][c]) && !(rows[r][c] === null && ground && like(got, ground)));
  return wrong.length ? `${id}: ${wrong.length} squares, the first at ${wrong[0]}, not ${rows[wrong[0][1]][wrong[0][0]]}` : 'right';
}

test('a sprite drawn larger comes back square by square, on nothing and on one color', () => {
  for (const pitch of [1, 3, 10]) for (const on of [false, true]) for (const sprite of ours) {
    assert.equal(compared(sprite, { pitch, margin: MARGIN, ground: on ? groundFor(sprite.rows) : null }), 'right', `${sprite.id} at ${pitch}`);
  }
});

// At other scales, with soft edges and out of a JPEG: none wrong, and at least 95 of 100 right.
const ROWS = {
  'broken, 16.4 pixels': { pitch: 16.4 },
  'broken, 2.5 pixels': { pitch: 2.5 },
  'wider than high, 7.7 and 11.2': { pitch: [7.7, 11.2] },
  'soft edges, 6 pixels': { pitch: 6, soft: THIRD },
  'soft edges, 16.4 pixels': { pitch: 16.4, soft: THIRD },
  'JPEG 75, 6 pixels': { pitch: 6, quality: 75 },
  'JPEG 75, 10 pixels': { pitch: 10, quality: 75 },
  'JPEG 75, 16.4 pixels': { pitch: 16.4, quality: 75 },
  'JPEG 75 and soft edges, 16.4 pixels': { pitch: 16.4, soft: THIRD, quality: 75 },
};
for (const [name, how] of Object.entries(ROWS)) test(`a sprite with ${name} a square is read right or not at all`, () => {
  const got = ours.map(sprite => compared(sprite, { ...how, margin: MARGIN, ground: how.quality ? groundFor(sprite.rows) : null }));
  const right = got.filter(one => one === 'right').length, none = got.filter(one => one === 'no grid').length;
  if (process.env.PICTURES_TABLE) console.log(`${name.padEnd(36)} right ${right}, no grid ${none}, wrong ${got.length - right - none}`);
  assert.deepEqual(got.filter(one => one !== 'right' && one !== 'no grid'), []);
  assert.ok(right >= 0.95 * ours.length, `${right} of ${ours.length} right`);
});

test('without a margin, and cut through in the middle of a square, a sprite is the same', () => {
  for (const sprite of some(6)) {
    assert.equal(compared(sprite, { pitch: 7 }), 'right', sprite.id);
    assert.equal(compared(sprite, { pitch: 31.25 }), 'right', sprite.id);
  }
});

test('a margin narrower than half a square goes like any other', () => {
  for (const margin of [[13, 9, 11, 14], [3, 3, 3, 3], [14, 14, 2, 14]]) for (const quality of [0, 75]) for (const sprite of some(9)) {
    const { rows, id } = sprite, ground = groundFor(rows), picture = pictureOf(rows, { pitch: 24, margin, quality, ground }), drawing = drawingOf(picture, readPicture(picture));
    assert.equal(compared(sprite, { pitch: 24, margin, quality, ground }), 'right', `${id}, ${margin}, ${quality}`);
    assert.equal(drawing.kept.background, 'gone', `${id}, ${margin}, ${quality}`);
    const corner = [[0, 0], [rows[0].length - 1, 0], [0, rows.length - 1], [rows[0].length - 1, rows.length - 1]].filter(([c, r]) => rows[r][c] === null);
    assert.deepEqual(corner.map(([c, r]) => colorAt(drawing, c, r)), corner.map(() => null), `${id}'s corners, ${margin}, ${quality}`);
  }
});

test('a figure’s own colors stay where they come close to what is behind it', () => {
  // A face in two close shades that fills its picture: there is nothing behind it.
  const shades = ['#e8b890', '#d9a87e'], face = Array.from({ length: 16 }, (_, r) => Array.from({ length: 16 }, (_, c) => (r === 7 && (c === 4 || c === 11) ? '#202028' : shades[(r * 5 + c * 3 + (r * c) % 7) % 2])));
  // One in nearly the color of its paper, touching the edge of a narrow margin with most of it, or all around.
  const near = fill => Array.from({ length: 14 }, (_, r) => Array.from({ length: 14 }, (_, c) => (fill < 2 && (r < fill || r > 13 - fill) && (c < 3 || c > 10) ? null : r === 6 && (c === 4 || c === 9) ? '#202028' : r > 9 ? '#c04040' : '#f3f0ea')));
  for (const [name, rows, how] of [['fills it', face, {}], ['close to its paper', near(1), { margin: [4, 4, 4, 4], ground: '#ffffff' }], ['all around', near(0), { margin: [4, 4, 4, 4], ground: '#ffffff' }]]) for (const quality of [0, 90]) {
    const picture = pictureOf(rows, { pitch: 20, quality, ...how }), drawing = drawingOf(picture, readPicture(picture));
    assert.equal(drawing.kept.painted, rows.flat().filter(Boolean).length, `${name}, ${quality}`);
  }
});

test('a square of the paper that a JPEG tinted is the paper’s, and a pale color the figure has more of stays', () => {
  // Gold beside green paper tints the square between them (Anubis, ten pixels a square).
  const { rows } = ours.find(({ id }) => id === 'anubis'), picture = pictureOf(rows, { pitch: 10, margin: MARGIN, quality: 75, ground: '#8fd3a9' }), drawing = drawingOf(picture, readPicture(picture));
  assert.deepEqual([drawing.art[0].length, drawing.kept.painted], [rows[0].length, rows.flat().filter(Boolean).length]);
  // His blue, which he has on the outside too, as close to white paper as a tint may be.
  const pale = '#f8f6f3', off = apart(pale, '#ffffff'), white = rows.map(row => row.map(hex => (hex === '#2b5fc4' ? pale : hex)));
  assert.ok(off > 0.022 && off < 0.03 && white.flat().filter(hex => hex === pale).length > 4, `${off}`);
  for (const pitch of [10, 20]) assert.equal(compared({ id: 'pale', rows: white }, { pitch, margin: MARGIN, quality: 90, ground: '#ffffff' }), 'right', `${pitch}`);
});

// A drawing of squares of two by two, with one detail of a single square.
function doubled(rows, detail) {
  const out = rows.flatMap(row => [0, 1].map(() => row.flatMap(hex => [hex, hex])));
  if (detail) { const r = rows.length | 1, c = out[r].findIndex(hex => hex && apart(hex, '#ff2ad4') > 0.3); out[r][c + 1] = '#ff2ad4'; }
  return out;
}
test('the largest squares count, and finer ones are offered', () => {
  for (const { id, rows } of some(9).filter(({ rows }) => Math.max(rows.length, rows[0].length) <= 24)) {
    const picture = pictureOf(doubled(rows), { pitch: 5 }), read = readPicture(picture), drawing = drawingOf(picture, read);
    assert.deepEqual([drawing.art[0].length, drawing.art.length], [rows[0].length, rows.length], id);
    const finer = drawingOf(picture, { ...read, grid: read.grid.others[0] });
    assert.deepEqual(finer.art, drawing.art.flatMap(row => [0, 1].map(() => [...row].flatMap(ch => [ch, ch]).join(''))), id);
  }
});
test('a detail smaller than those squares makes them the finer ones', () => {
  for (const { id, rows } of some(9).filter(({ rows }) => Math.max(rows.length, rows[0].length) <= 24)) for (const how of [{ pitch: 5 }, { pitch: 10, soft: THIRD }, { pitch: 10, quality: 75, ground: groundFor(rows, ['#ffffff', '#20242c', '#8fd3a9']) }]) {
    const picture = pictureOf(doubled(rows, true), how), read = readPicture(picture), drawing = drawingOf(picture, read);
    if (read.grid) assert.deepEqual([drawing.art[0].length, drawing.art.length], [2 * rows[0].length, 2 * rows.length], `${id} ${JSON.stringify(how)}`);
    else assert.ok(how.quality, `${id} has no grid`);
  }
});
test('a checkerboard comes out as itself', () => {
  const rows = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? '#102030' : '#e0d0c0'))), picture = pictureOf(rows, { pitch: 12 });
  const drawing = drawingOf(picture, readPicture(picture));
  assert.deepEqual(squaresOf(drawing).map(([, , hex]) => hex), rows.flat());
});

test('what isn’t a sprite is never taken for one, and always gives a drawing', () => {
  const from = Number(process.env.PICTURES_START ?? 0), n = Number(process.env.PICTURES ?? 300);
  for (let seed = from; seed < from + n; seed++) {
    const { kind, picture } = noSprite(seed), read = readPicture(picture);
    assert.equal(read.grid, null, `${kind} ${seed}`);
    assert.ok(read.problem === 'one-color' || drawingOf(picture, read), `${kind} ${seed} gives nothing`);
  }
});

// ---------- shrinking ----------
test('equal amounts of two colors keep the first one in each square, even on the next row', () => {
  const picture = drawn(96, 96, (x, y) => ((Math.floor(x) + (y >> 2)) % 2 ? [0, 0, 255] : [255, 0, 0]));
  const drawing = drawingOf(picture, { ...readPicture(picture), grid: null }, { background: false });
  assert.equal(drawing.kept.painted, 24 * 24);
  for (const [, r, hex] of squaresOf(drawing)) assert.equal(hex, r % 2 ? '#0000ff' : '#ff0000');
});

const DARK = '#1d1b22', isDark = hex => hex !== null && toLab(hex)[0] < 0.42;
// The patches of dark squares, each a list of [column, row].
function patches(drawing) {
  const dark = new Map(squaresOf(drawing).filter(([, , hex]) => isDark(hex)).map(([c, r]) => [`${c},${r}`, [c, r]])), out = [];
  while (dark.size) {
    const [[key, first]] = dark, patch = [first];
    dark.delete(key);
    for (const [c, r] of patch) for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (dark.has(`${x},${y}`)) { patch.push(dark.get(`${x},${y}`)); dark.delete(`${x},${y}`); }
    out.push(patch);
  }
  return out;
}
const body = color => [{ egg: [50, 74, 22, 22], color }, { egg: [50, 38, 34, 30], color }];
const eyes = (x, y, size, color = DARK) => [{ egg: [50 - x, y, size, size * 1.2], color }, { egg: [50 + x, y, size, size * 1.2], color }];
const middle = patch => [0, 1].map(k => patch.reduce((sum, square) => sum + square[k] + 0.5, 0) / patch.length);
const each = (n, look) => { for (let i = 0; i < n; i++) look({ size: 190 + i * 19, eye: 2.2 + (i % 5) * 0.8, color: ['#f2a65a', '#9ad0c2', '#e8e4d8', '#d65a7c', '#7bb0f0'][i % 5], paper: i % 3 === 0 ? null : i % 3 === 1 ? '#ffffff' : '#cfe8ff', photo: i % 2 === 1, i }); };
const shot = (pieces, { size, paper, photo }) => { const picture = figure(pieces, { size, around: paper }); return photo && paper ? jpeg(picture, 80) : picture; };

test('two eyes are still two at 24 squares, at the same height', () => each(20, how => {
  const picture = shot([...body(how.color), ...eyes(13 + (how.i % 3), 36, how.eye)], how), drawing = drawingOf(picture, readPicture(picture)), found = patches(drawing);
  assert.equal(found.length, 2, `${how.i}: ${found.length} dark patches\n${drawing.art.join('\n')}`);
  const [[x0, y0], [x1, y1]] = found.map(middle), mid = drawing.art[0].length / 2;
  assert.ok(Math.abs(y0 - y1) <= 1 && Math.abs((x0 + x1) / 2 - mid) <= 1 && Math.abs(x0 - x1) > 3, `${how.i}: at ${[x0, y0]} and ${[x1, y1]}`);
}));
test('a single eye is still one', () => each(20, how => {
  const picture = shot([...body(how.color), { egg: [50, 34, how.eye, how.eye], color: DARK }], how), found = patches(drawingOf(picture, readPicture(picture)));
  assert.equal(found.length, 1, `${how.i}`);
  assert.ok(found[0].length <= 9, `${how.i}: ${found[0].length} squares`);
}));
test('they stay with the fewest colors, too', () => each(10, how => {
  const picture = shot([...body(how.color), ...eyes(14, 36, how.eye), { egg: [50, 74, 12, 12], color: '#ffffff' }, { egg: [30, 50, 5, 4], color: '#ff8fb0' }, { egg: [70, 50, 5, 4], color: '#ff8fb0' }], how);
  const drawing = drawingOf(picture, readPicture(picture), { colors: 3 });
  assert.ok(drawing.kept.colors <= 3);
  assert.equal(patches(drawing).length, 2, `${how.i}\n${drawing.art.join('\n')}`);
}));
test('an outline stays closed and thin, also one much thinner than a square', () => {
  for (const wide of [1.2, 2, 3.5]) for (const size of [240, 411, 560]) {
    const inside = body('#f2a65a'), picture = figure([...inside.map(q => ({ egg: [q.egg[0], q.egg[1], q.egg[2] + wide, q.egg[3] + wide], color: DARK })), ...inside], { size }), drawing = drawingOf(picture, readPicture(picture));
    const all = squaresOf(drawing), open = all.filter(([c, r, hex]) => hex && !isDark(hex) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => colorAt(drawing, c + x, r + y) === null));
    const dark = all.filter(([, , hex]) => isDark(hex)).length, painted = drawing.kept.painted;
    assert.ok(open.length <= 1, `${wide} at ${size}: open in ${open.length} places\n${drawing.art.join('\n')}`);
    assert.ok(dark < painted * 0.36, `${wide} at ${size}: ${dark} of ${painted} are dark`);
  }
});

test('the size and the colors are what somebody asks for, within what there is', () => {
  const { picture } = pictures.find(one => one.name.startsWith('Toy on white')), read = readPicture(picture);
  for (const [asked, got] of [[undefined, 24], [12, 12], [31, 31], [48, 48], [500, 48], [1, 12], [NaN, 24]]) assert.equal(Math.max(...[drawingOf(picture, read, { size: asked })].map(({ kept }) => Math.max(kept.width, kept.height))), got, `size ${asked}`);
  for (const [asked, most] of [[undefined, 16], [2, 2], [7, 7], [99, 32], [0, 16]]) assert.ok(drawingOf(picture, read, { colors: asked }).kept.colors <= most, `colors ${asked}`);
  // A sprite has its own size, and its own colors until somebody wants fewer.
  const sprite = pictureOf(ours[0].rows, { pitch: 8 }), seen = readPicture(sprite), own = drawingOf(sprite, seen);
  assert.deepEqual(drawingOf(sprite, seen, { size: 12 }), own);
  assert.equal(drawingOf(sprite, seen, { colors: 3 }).kept.colors, 3);
});

// ---------- the background ----------
test('a small figure on a large page gets all of the squares', () => {
  const data = drawn(900, 900, (x, y) => (Math.hypot(x - 700, y - 200) < 60 ? [200, 60, 60] : [255, 255, 255])), drawing = drawingOf(data, readPicture(data));
  assert.equal(drawing.kept.background, 'gone');
  assert.deepEqual([drawing.kept.width, drawing.kept.height], [24, 24]);
});
test('a white eye at a white edge goes with the paper, and its squares can be painted back', () => {
  const W = '#ffffff', B = '#3b6fd4', rows = [[B, B, B, B, B, B], [B, B, B, B, B, W], [B, B, B, B, B, W], [B, B, W, B, B, B], [B, B, B, B, B, B]];
  const picture = pictureOf(rows, { pitch: 9, ground: W, margin: [20, 20, 20, 20] }), read = readPicture(picture), drawing = drawingOf(picture, read);
  assert.equal(read.background, 'gone');
  assert.deepEqual(drawing.cut, { color: W, squares: [[5, 1], [5, 2]] });
  assert.equal(colorAt(drawing, 2, 3), W, 'the hole inside stays');
  const back = drawingOf(picture, read, { background: false });
  assert.equal(back.kept.background, 'back');
  assert.equal(back.cut.squares.length, 0);
  assert.ok(squaresOf(back).every(([, , hex]) => hex));
});
test('a background of more than one color stays, unless somebody wants it gone', () => {
  const { picture } = pictures.find(one => one.name.startsWith('Toy on a table')), read = readPicture(picture);
  assert.equal(read.background, 'mixed');
  assert.ok(squaresOf(drawingOf(picture, read)).every(([, , hex]) => hex));
  assert.ok(drawingOf(picture, read, { background: true }).kept.painted < 24 * 24);
});
test('scattered bits aren’t all that is left of a picture', () => {
  const data = drawn(300, 300, (x, y) => ((Math.hypot(x - 60, y - 60) < 8 || Math.hypot(x - 240, y - 220) < 8) ? [20, 20, 20] : [255, 255, 255])), read = readPicture(data);
  assert.equal(read.background, 'kept');
  assert.equal(drawingOf(data, read).kept.background, 'kept');
  assert.equal(drawingOf(data, read, { background: true }).kept.background, 'gone');
});

// ---------- anything ----------
test('the same picture gives the same drawing, and what it makes is a source with its parts found', () => {
  for (const { name, picture } of pictures) {
    const before = picture.data.slice(), read = readPicture(picture), drawing = drawingOf(picture, read);
    assert.deepEqual(drawingOf(picture, read), drawing, name);
    assert.deepEqual(drawingOf(picture, readPicture(picture)), drawing, name);
    assert.deepEqual(picture.data, before, `${name} was changed`);
    const empty = emptySource('legs', drawing.art[0].length, drawing.art.length), source = foundAgain({ ...empty, colors: drawing.colors, front: { ...empty.front, art: drawing.art } }, 'front', empty);
    assert.deepEqual(cleanSource(source), source, name);
    assert.equal(drawing.kept.colors, new Set(squaresOf(drawing).map(([, , hex]) => hex).filter(Boolean)).size, name);
  }
});

const filled = (width, height, colorOf) => { const data = new Uint8ClampedArray(width * height * 4); for (let i = 0; i < width * height; i++) data.set(colorOf(i % width, Math.floor(i / width)), i * 4); return { width, height, data }; };
test('what can’t be drawn says why, and at once', () => {
  const nothing = new Uint8ClampedArray(0), wrong = {
    broken: [null, {}, { width: 0, height: 0, data: nothing }, { width: 4, height: 4, data: new Uint8ClampedArray(9) }, { width: NaN, height: 4, data: nothing }, { width: 2.5, height: 2, data: new Uint8ClampedArray(20) }, { width: 2, height: 2, data: Array(16).fill(0) }],
    empty: [filled(300, 200, () => [9, 9, 9, 0]), filled(300, 200, (x, y) => [9, 200, 9, (x ^ y) % 100])],
    'one-color': [filled(300, 200, () => [9, 90, 9, 255]), filled(1, 1, () => [1, 2, 3, 255])],
    narrow: [filled(1, 10000, (x, y) => [y % 256, 0, 0, 255])],
  };
  for (const [problem, pictures] of Object.entries(wrong)) for (const picture of pictures) {
    const start = performance.now(), read = readPicture(picture);
    assert.equal(read.problem, problem);
    assert.equal(drawingOf(picture, read), null);
    assert.ok(performance.now() - start < 300);
  }
});
test('something is left of the smallest thing there is', () => {
  for (const picture of [filled(300, 300, (x, y) => (x === 150 && y === 150 ? [1, 2, 3, 255] : [0, 0, 0, 0])), filled(300, 300, (x, y) => ((x === 3 && y === 3) || (x === 290 && y === 290) ? [1, 2, 3, 255] : [0, 0, 0, 0])), filled(900, 900, (x, y) => (x === y ? [200, 220, 230, 255] : [0, 0, 0, 0])), filled(2, 3, (x, y) => [x * 90, y * 80, 3, 255]), filled(48, 2304, (x, y) => [x * 5, y % 256, 3, 255])]) {
    const drawing = drawingOf(picture, readPicture(picture));
    assert.ok(drawing.kept.painted > 0 && drawing.art.length >= 4 && drawing.art[0].length >= 4 && drawing.art.every(row => row.length === drawing.art[0].length));
  }
});
test('the largest picture there is takes less than one and a half seconds', () => {
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 256, noise = filled(2048, 2048, () => [random(), random(), random(), 255]), photo = filled(2048, 2048, (x, y) => [128 + 90 * Math.sin(x / 200) + (random() % 9), 128 + 90 * Math.cos(y / 170), 100, 255]);
  // (Five times as long on the machines of the tests, which are slower. What else a computer does only adds to it: the best of three counts.)
  for (const picture of [noise, photo]) {
    const before = process.resourceUsage().maxRSS;
    const most = process.env.CI ? 7500 : 1500, took = [];
    do { const start = performance.now(); drawingOf(picture, readPicture(picture)); took.push(Math.round(performance.now() - start)); } while (Math.min(...took) >= most && took.length < 3);
    assert.ok(Math.min(...took) < most, `${took} ms`);
    const extra = process.resourceUsage().maxRSS - before;
    assert.ok(extra < 192 * 1024, `peak grew by ${Math.round(extra / 1024)} MiB`);
  }
});
test('the test’s own JPEG is one: flat colors stay, and what is in small squares gets noise', () => {
  const flat = jpeg(filled(32, 32, () => [200, 90, 40, 255]), 75), checks = (x, y) => ((Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? [20, 30, 160, 255] : [250, 220, 90, 255]), before = filled(48, 48, checks), after = jpeg(before, 75);
  assert.ok(apart(hexOf([...flat.data.subarray(0, 3)]), hexOf([200, 90, 40])) < 0.02);
  const off = Math.sqrt(after.data.reduce((sum, v, i) => sum + (v - before.data[i]) ** 2, 0) / (48 * 48 * 3));
  assert.ok(off > 8 && off < 60, `${off}`);
});
