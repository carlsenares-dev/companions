// Clawd's body, a block without a drawing, and the drawing there is of it for whoever needs one (engine/block.js): both look the
// same as it stands, what is painted on the block goes along with its size, and a picture of an animation shows on it.
//   node --test tools/block.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atRest, laidFlat, standsAtRest } from '../engine/at-rest.js';
import { asBlock, asDrawing, colorsFor, colorsIn, isBlockDrawing, sideOf, sidePlaces, underEyes } from '../engine/block.js';
import { placesOn } from '../engine/block-shape.js';
import { mixHex } from '../engine/color.js';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { colorOf } from '../engine/pixels.js';
import { LIMB_LETTERS } from '../engine/plays-here.js';
import '../engine/play-pictures.js';                           // (a design with pictures of animations needs it loaded)
import { buildCompanion } from '../engine/rig.js';
import { SKINS, evilLook, lookFor } from '../engine/skins.js';
import { standingFigure } from '../engine/standing.js';
import { headOn } from '../engine/beginnings.js';

const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const read = path => frozen(JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8')));
const CLAWD = read('clawd/design.json'), DRAWN = asDrawing(CLAWD), MY = 'my-000000000001';
const VIEWS = [['front', 12, 1], ['side', 9, 1], ['side', 9, -1]];
const POSE = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', view: 'front', face: 1, bw: 12, bh: 4, leg: 1, breath: false, nod: 0, pace: 1, tail: 0, outfit: { body: 'none', head: 'none' } };

const pixels = (design, look, pose, now = 0) => buildCompanion(look.design ?? design, { ...POSE, eyeColors: look.eyes, ...pose }, now).layers.flatMap(({ px }) => px);
// What is seen: "column row" -> color.
const seen = (design, look, pose, now = 0) => new Map(pixels(design, look, pose, now).map(([c, r, tag, ink]) => [`${c} ${r}`, colorOf(tag, c, r, now, look, ink)]));
const inOrder = squares => [...squares].sort(([a], [b]) => (a < b ? -1 : 1));
// It with that paint: front and side are grids, colors what their letters mean.
const painted = ({ front, side }, colors, more) => ({ ...CLAWD, skins: { [MY]: { label: 'Mine', colors: {}, ...more, ink: { colors, plain: {}, drawings: { ...(front && { front }), ...(side && { side }) } } } } });
// Every square in a paint of its own.
const signs = (w, h) => Array.from({ length: h }, (_, r) => PAINT_LETTERS.slice(r * w, (r + 1) * w)), COLORS = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, `#0000${(i + 16).toString(16)}`]));
const FRONT = signs(12, 4), SIDE = signs(9, 4);

test('its drawing is the block as it stands, worked out from the design', () => {
  const { body } = DRAWN;
  assert.deepEqual([body.art, body.eyes.at, body.legs.cols, body.arms.row], [Array(4).fill('B'.repeat(12)), [[2, 1], [9, 1]], [1, 3, 8, 10], 2]);
  assert.deepEqual([body.side.art, body.side.eyes, body.side.legs], [Array(4).fill('B'.repeat(9)), [[3, 1], [7, 1]], [0, 2, 6, 8]]);
  assert.deepEqual([body.palette, body.eyes.color], [{ B: CLAWD.colors.body }, CLAWD.colors.eye]);
  assert.ok(isBlockDrawing(body) && !isBlockDrawing(CLAWD.body));
  // One in other sizes has another one.
  const large = asDrawing({ ...CLAWD, shapes: { ...CLAWD.shapes, normal: [14, 7, 1], side: [11, 7, 1] } }).body;
  assert.deepEqual([large.art.length, large.art[0].length, large.eyes.at, large.side.eyes], [7, 14, [[2, 2], [11, 2]], [[3, 2], [9, 2]]]);
});

test('there and back it is the very same design, and one with a drawing stays as it is', () => {
  assert.equal(asDrawing(CLAWD), DRAWN);
  assert.equal(asBlock(CLAWD, DRAWN), CLAWD);
  const bit = read('bit/design.json');
  assert.equal(asDrawing(bit), bit);
  // With a skin laid into the drawing, the block has that skin and the body it had.
  const skins = { [MY]: { label: 'Mine', colors: { B: '#123456' } } }, back = asBlock(CLAWD, { ...DRAWN, skins });
  assert.deepEqual(back, { ...CLAWD, skins });
  assert.equal(back.body, CLAWD.body);
  // One without sizes has none.
  const bare = { body: { kind: 'block', eyes: { style: 'notch' } } };
  assert.equal(asDrawing(bare), bare);
  assert.equal(atRest(bare, 'front'), null);
});

test('the block and its drawing are the same, square by square, as it stands, walks, sits, looks and breathes, in every skin', () => {
  const poses = [{}, { legs: 'walkA' }, { legs: 'walkB' }, { legs: 'spread' }, { legs: 'kick' }, { sit: true }, { eyes: 'left' }, { eyes: 'right' }, { eyes: 'up' }, { eyes: 'down' }, { eyes: 'wide' }, { blink: true }, { breath: true },
    { armL: 'up', armR: 'reach' }, { armL: 'none', armR: 'crossed' }, { glasses: true }, { outfit: { body: 'suit', head: 'tophat' } }];
  for (const key of Object.keys(SKINS)) for (const isEvil of [false, true]) for (const [view, bw, face] of VIEWS) for (const pose of poses) for (const now of [0, 777]) {
    const [block, drawing] = [CLAWD, DRAWN].map(design => { const look = lookFor(design, key); return inOrder(seen(design, isEvil ? evilLook(CLAWD, look) : look, { view, bw, face, ...pose }, now)); });
    assert.deepEqual(drawing, block, `${key}${isEvil ? ', evil' : ''}, ${view} ${face}, ${JSON.stringify(pose)}, at ${now}`);
  }
});

test('at rest it is a figure like any other: its body, its arms and its legs have one color and a letter each, which go along with them', () => {
  const { art, colors, follows, parts, under } = standingFigure(CLAWD, 'front');
  assert.deepEqual(art, ['..AAAAAAAAAAAA..', '..AABAAAAAABAA..', 'CCAAAAAAAAAAAACC', '..AAAAAAAAAAAA..', '...D.D....D.D...']);
  assert.deepEqual([follows, colors.B, under], [{ A: 'B', C: 'arms', D: 'legs' }, CLAWD.colors.eye.toLowerCase(), 1]);
  assert.deepEqual([parts.eyes.length, parts.arms.length, parts.legs.length], [2, 2, 4]);
  assert.equal(standingFigure(CLAWD, 'side').art.length, 5);
  // A hat goes on its top row, as wide as that is, from both sides.
  assert.deepEqual(['front', 'side'].map(view => headOn(standingFigure(CLAWD, view), CLAWD, view)), [{ cols: [2, 13], top: 0 }, { cols: [2, 10], top: 0 }]);
});

test('at rest each of its squares has just its letter: the light and dark rows of some skins are no part of the figure', () => {
  for (const view of ['front', 'side']) for (const of of [CLAWD, DRAWN]) {
    const { design, pose } = standsAtRest(of, view), tags = buildCompanion(design, pose, 0).layers.flatMap(({ px }) => px.map(([, , tag]) => tag));
    assert.equal(tags.filter(tag => tag === '@B').length, view === 'front' ? 48 : 36, view);
    assert.deepEqual(tags.filter(tag => /^@[\^_]/.test(tag)), [], view);
  }
});

// ---------- paint on the block ----------
test('nothing painted there: no square is another one, in any shape', () => {
  const design = painted({ front: Array(4).fill('.'.repeat(12)), side: Array(4).fill('.'.repeat(9)) }, {}), look = lookFor(design, MY), plain = lookFor(CLAWD);
  for (const view of ['front', 'side']) for (let bw = 4; bw < 24; bw++) for (let bh = 2; bh < 17; bh++) assert.deepEqual(seen(design, look, { view, bw, bh }), seen(CLAWD, plain, { view, bw, bh }), `${view}, ${bw} by ${bh}`);
});

test('as it stands every painted square shows what is painted on it, and only those are others', () => {
  for (const [view, bw, grid] of [['front', 12, FRONT], ['side', 9, SIDE]]) for (const face of [1, -1]) {
    const some = grid.map((row, r) => [...row].map((ch, c) => ((c + r) % 3 ? '.' : ch)).join('')), design = painted({ [view]: some }, COLORS), was = seen(CLAWD, lookFor(CLAWD), { view, bw, face }), now = seen(design, lookFor(design, MY), { view, bw, face });
    const eyes = new Set(placesOn(bw, 4, view === 'side').eyes.map(String)), left = -Math.floor(bw / 2);
    for (const [square, color] of was) {
      const [x, r] = square.split(' ').map(Number), c = (view === 'side' && face < 0 ? -1 - x : x) - left, ink = some[r + 5]?.[c] ?? '.';
      assert.equal(now.get(square), ink === '.' || eyes.has(String([c, r + 5])) ? color : COLORS[ink], `${view} ${face}: ${square}`);
    }
  }
});

test('in every shape wide enough for a face each eye stands on its own square of the paint, and what lies outside it stays there', () => {
  for (const [view, grid] of [['front', FRONT], ['side', SIDE]]) for (let bw = 7; bw < 24; bw++) for (let bh = 2; bh < 17; bh++) {
    const design = painted({ [view]: grid }, COLORS), W = grid[0].length, what = `${view}, ${bw} by ${bh}`, all = pixels(design, lookFor(design, MY), { view, bw, bh }), left = -Math.floor(bw / 2), top = -1 - bh;
    // Which square of the paint each square of the body shows, by its place there.
    const rows = Array.from({ length: bh }, () => Array(bw)), eyes = [];
    for (const [c, r, tag, ink] of all) if (ink) { const at = grid.join('').indexOf(ink); rows[r - top][c - left] = [at % W, Math.floor(at / W)]; } else if (tag === 'E') eyes.push([c - left, r - top]);
    assert.ok(rows.flat().every(Boolean) && rows.flat().length === bw * bh, `${what}: all of it has paint`);
    const [[from, line], [to]] = placesOn(W, 4, view === 'side').eyes, [[a, row], [b]] = eyes;
    assert.deepEqual([rows[row][a], rows[row][b]], [[from, line], [to, line]], `${what}: under its eyes`);
    for (const [r, squares] of rows.entries()) squares.forEach(([c, its], x) => {
      if (x <= a) assert.equal(c, x, `${what}: left of them`); else if (x >= b) assert.equal(W - c, bw - x, `${what}: right of them`); else assert.ok(c > from && c < to, `${what}: between them`);
      assert.ok(r <= row ? its <= line : its > line, `${what}: rows down to them, and under them`);
      if (x) assert.ok(c >= squares[x - 1][0], `${what}: from left to right`);
      if (r) assert.ok(its >= rows[r - 1][x][1], `${what}: from top to bottom`);
    });
  }
});

test('the little ones have all of it, evenly spread', () => {
  const design = painted({ front: FRONT }, COLORS), look = lookFor(design, MY);
  for (const [bw, bh] of [[6, 3], [5, 3], [4, 2]]) {
    const row = pixels(design, look, { bw, bh }).filter(([, r, , ink]) => ink && r === -2).map(([, , , ink]) => FRONT.join('').indexOf(ink) % 12);
    assert.equal(row.length, bw);
    for (let x = 1; x < bw; x++) assert.ok(row[x] - row[x - 1] >= Math.floor(12 / bw) && row[x] - row[x - 1] <= Math.ceil(12 / bw), `${bw}: ${row}`);
  }
});

// ---------- under its eyes ----------
const EYES_AT = { front: [[2, 1], [9, 1]], side: [[3, 1], [7, 1]] }, WIDE = { front: 12, side: 9 };
// A grid painted where ink(column, row) says a letter, but not under its eyes, where nobody can paint.
const gridOf = (view, ink) => Array.from({ length: 4 }, (_, r) => Array.from({ length: WIDE[view] }, (_, c) => (EYES_AT[view].some(([x, y]) => x === c && y === r) ? '.' : ink(c, r) ?? '.')).join(''));

test('all of it painted but what nobody can reach: in no shape, and wherever its eyes look, a square of its own color', () => {
  for (const view of ['front', 'side']) {
    const design = frozen(painted({ [view]: gridOf(view, () => 'a') }, { a: '#112233' })), look = lookFor(design, MY);
    for (let bw = 4; bw < 24; bw++) for (let bh = 2; bh < 17; bh++) for (const eyes of ['center', 'left', 'right', 'up', 'down', 'wide', 'closed']) {
      const body = pixels(design, look, { view, bw, bh, eyes }).filter(([, , tag]) => /^@[\^_]?body$/.test(tag));
      assert.deepEqual([body.length, body.filter(([, , , ink]) => ink !== 'a').length], [bw * bh, 0], `${view}, ${bw} by ${bh}, ${eyes}`);
    }
  }
});

test('under an eye is what most squares next to it have, and of two a painted one, then the one in its row; what is painted there stays', () => {
  const under = (view, ink) => { const grid = Object.freeze(gridOf(view, ink)), all = underEyes(grid, view === 'side'); assert.equal(underEyes(grid, view === 'side'), all, 'worked out once'); return [EYES_AT[view].map(([c, r]) => all[r][c]).join(''), all.join('')]; };
  for (const view of ['front', 'side']) {
    const [[one, row], [other]] = EYES_AT[view], isEye = c => c === one || c === other, is = (ink, expected, says) => assert.equal(under(view, ink)[0], expected, `${view}: ${says}`);
    is(() => undefined, '..', 'nothing is painted');
    is((c, r) => (r === row ? 'a' : 'b'), 'aa', 'a row in another color');
    is((c, r) => (r === row ? 'a' : undefined), 'aa', 'only its row is painted');
    is(c => (isEye(c) ? 'a' : undefined), 'aa', 'only the columns over and under them');
    is((c, r) => (isEye(c) && r < row ? 'a' : undefined), '..', 'a brow over each');
    is(c => (c <= one ? 'a' : 'b'), 'ab', 'two halves, with an eye at the edge of one');
    is((c, r) => (r < row ? 'a' : r > row ? 'b' : c < one || c > other ? 'c' : 'd'), 'cc', 'four colors round it: the one away from the other eye');
    // Nothing else is painted by that.
    const [, all] = under(view, (c, r) => (r === row ? 'a' : 'b')), given = gridOf(view, (c, r) => (r === row ? 'a' : 'b')).join('');
    assert.deepEqual([...all].filter((ink, at) => ink !== given[at]).length, 2);
  }
  assert.deepEqual(underEyes(FRONT, false), FRONT);
});

test('an eye that is shut is a darker shade of what it lies on, in every shape: its paint, or its own color', () => {
  const shade = color => mixHex(color, 0.6);
  for (const view of ['front', 'side']) for (const [bw, bh] of [[WIDE[view], 4], [13, 3], [10, 5], [7, 6], [22, 2]]) {
    const [[one]] = EYES_AT[view], design = painted({ [view]: gridOf(view, c => (c <= one + 1 ? 'a' : undefined)) }, { a: '#aa3344' }), at = seen(design, lookFor(design, MY), { view, bw, bh, eyes: 'closed' }), left = -Math.floor(bw / 2);
    assert.deepEqual(placesOn(bw, bh, view === 'side').eyes.map(([c, r]) => at.get(`${left + c} ${r - 1 - bh}`)), [shade('#aa3344'), shade(CLAWD.colors.body)], `${view}, ${bw} by ${bh}`);
  }
});

test('its arms and legs go with its body, until a skin has another color for them', () => {
  const its = (colors, tag) => lookFor({ ...CLAWD, skins: { [MY]: { label: 'Mine', colors } } }, MY).color(tag, 0, 0, 0);
  assert.deepEqual(['@body', '@B', '@arms', '@legs', '@main'].map(tag => its({}, tag)), Array(5).fill(CLAWD.colors.body));
  assert.deepEqual(['@body', '@arms', '@legs'].map(tag => its({ B: '#112233' }, tag)), Array(3).fill('#112233'));
  assert.deepEqual(['@body', '@arms', '@legs'].map(tag => its({ B: '#112233', arms: '#445566' }, tag)), ['#112233', '#445566', '#112233']);
  // And what is only for the pictures of an animation goes with those.
  const { arms, legs } = LIMB_LETTERS;
  assert.deepEqual([`@${arms}`, `@${legs}`].map(tag => its({ B: '#112233', arms: '#445566' }, tag)), ['#445566', '#112233']);
});

// ---------- a picture of an animation ----------
// It with one picture for each view, the figure as it stands, in the letters of its design.
function withPictures(skins) {
  const pictureOf = view => { const { art, follows } = standingFigure(CLAWD, view), letters = { B: 'B', arms: LIMB_LETTERS.arms, legs: LIMB_LETTERS.legs }; return { art: art.map(row => [...row].map(ch => (ch === '.' ? ch : letters[follows[ch]] ?? 'B')).join('')), eyes: placesOn(view === 'side' ? 9 : 12, 4, view === 'side').eyes.map(([c, r]) => [c + (view === 'side' ? 2 : 2), r]), arms: false, legs: [], hanging: false }; };
  const palette = { [LIMB_LETTERS.arms]: CLAWD.colors.body, [LIMB_LETTERS.legs]: CLAWD.colors.body };
  return frozen({ ...CLAWD, ...(skins && { skins }), body: { ...CLAWD.body, palette, variants: { [`${MY}-0`]: pictureOf('front') }, sideVariants: { [`${MY}-1`]: { ...pictureOf('side'), tail: false } } } });
}
const SHOWN = { front: { variant: `${MY}-0`, bw: 16, bh: 5, leg: 0 }, side: { variant: `${MY}-1`, bw: 13, bh: 5, leg: 0 } };

test('a picture shows on it: one drawn as it stands looks as it stands, with the edges of White and Gold', () => {
  const design = withPictures();
  // (Behind it from the side is no arm in this picture, so those two squares are looked at by themselves.)
  for (const key of ['original', 'white', 'black', 'gold', 'diamond', 'red', 'rainbow']) for (const [view, bw, face] of VIEWS) {
    const look = lookFor(design, key), stands = seen(design, look, { view, bw, face }), shows = seen(design, look, { view, face, ...SHOWN[view] });
    const arm = view === 'side' ? `${face < 0 ? 4 : -5} -3` : null;
    for (const all of [stands, shows]) all.delete(arm);
    assert.deepEqual(inOrder(shows), inOrder(stands), `${key}, ${view} ${face}`);
  }
});

test('without a picture it is the block again, whatever pictures it has', () => {
  const design = withPictures();
  for (const [view, bw, face] of VIEWS) for (const [w, h, leg] of [[bw, 4, 1], [13, 3, 1], [10, 5, 2], [7, 6, 2], [22, 2, 1]]) {
    assert.deepEqual(seen(design, lookFor(design), { view, face, bw: w, bh: h, leg }), seen(CLAWD, lookFor(CLAWD), { view, face, bw: w, bh: h, leg }), `${view}, ${w} by ${h}`);
  }
  const { body } = asDrawing(design);
  assert.deepEqual([Object.keys(body.variants), Object.keys(body.side.variants), Object.keys(body.palette).length], [[`${MY}-0`], [`${MY}-1`], 3]);
  // The way back has the pictures too, and one without them is as it was.
  const { kind, eyes, ...laid } = asBlock(CLAWD, { ...asDrawing(design), plays: [{ id: MY }] }).body;
  assert.deepEqual([kind, eyes, laid], ['block', CLAWD.body.eyes, { palette: design.body.palette, variants: design.body.variants, sideVariants: design.body.sideVariants }]);
  assert.deepEqual(asBlock(design, { ...DRAWN, body: { ...DRAWN.body } }).body, CLAWD.body);
});

test('there and back: a block has no side, whatever pictures it has, and one drawing is always one block', () => {
  const design = withPictures(), drawn = { ...asDrawing(design), plays: [{ id: MY }] }, laid = asBlock(CLAWD, drawn);
  // (Moves ask for "side" to see whether a companion turns another way than a block does.)
  assert.deepEqual([Object.hasOwn(laid.body, 'side'), Object.keys(drawn.body.side.variants)], [false, [`${MY}-1`]]);
  assert.equal(asBlock(CLAWD, { ...drawn, skins: {} }).body, laid.body);
  assert.equal(asBlock(CLAWD, drawn).plays, drawn.plays);
  assert.deepEqual(asDrawing(frozen(JSON.parse(JSON.stringify(laid)))), JSON.parse(JSON.stringify(drawn)));
  // With nothing laid in it is the very one, and one that has a drawing for its body goes through both ways as it is.
  assert.equal(asBlock(CLAWD, DRAWN), CLAWD);
  const bit = read('bit/design.json'), other = { ...bit, plays: [] };
  assert.deepEqual([asDrawing(bit) === bit, asBlock(bit, bit) === bit, asBlock(bit, other) === other], [true, true, true]);
});

test('an arm in the lowest or the highest row of a picture has no edge, as it has none on the block', () => {
  const arm = LIMB_LETTERS.arms, art = [`..${'B'.repeat(12)}.${arm}`, `..${'B'.repeat(12)}${arm}.`, `${arm}${arm}${'B'.repeat(12)}..`], design = frozen({ ...CLAWD, body: { ...CLAWD.body, palette: { [arm]: CLAWD.colors.body }, variants: { [`${MY}-0`]: { art, eyes: [], arms: false, legs: [], hanging: false } } } });
  const look = lookFor(design, 'gold'), all = seen(design, look, { variant: `${MY}-0`, bw: 16, bh: 3, leg: 0 }), { color, hi, shade } = SKINS.gold;
  assert.deepEqual([all.get('7 -3'), all.get('-8 -1'), all.get('0 -3'), all.get('0 -1')], [color, color, hi, shade]);
});

// ---------- its side from the front, and its colors in a file ----------
test('its side takes the front, eyes on eyes, and both ways to say it agree', () => {
  const { on, ink } = sideOf({ on: DRAWN.body.art, ink: FRONT }), places = sidePlaces(DRAWN.body.art);
  assert.deepEqual(on, DRAWN.body.side.art);
  assert.deepEqual([...ink.join('')], [...places].map(at => FRONT.join('')[at]));
  const [front, side] = [DRAWN.body.eyes.at, DRAWN.body.side.eyes];
  side.forEach(([c, r], i) => assert.equal(ink[r][c], FRONT[front[i][1]][front[i][0]]));
  assert.deepEqual([ink[0][0], ink[0].at(-1)], [FRONT[0][0], FRONT[0].at(-1)]);
  for (let c = 1; c < 9; c++) assert.ok(places[c] >= places[c - 1]);
});

test('a file calls the color of its body "body"; one from before means its arms and legs with it', () => {
  const colors = { body: '#112233', arms: '#445566', eye: '#000000' };
  assert.deepEqual(colorsIn({ palette: { B: '#d77757', arms: '#d77757' }, colors }), { B: '#112233', arms: '#445566', eye: '#000000' });
  assert.deepEqual(colorsIn({ palette: { body: '#d77757', eye: '#211a16' }, colors }), { B: '#112233', arms: '#112233', legs: '#112233', eye: '#000000' });
  assert.deepEqual(colorsIn({ palette: { body: '#d77757' }, colors: { eye: '#000000' } }), { eye: '#000000' });
  assert.deepEqual([colorsFor({ B: '#112233', legs: '#445566' }), colorsFor({ eye: '#000000' })], [{ body: '#112233', legs: '#445566' }, { eye: '#000000' }]);
});

test('laid flat it is what the rig draws', () => {
  const { squares, lowest } = atRest(CLAWD, 'front'), direct = laidFlat(buildCompanion(DRAWN, POSE, 0), lookFor(DRAWN));
  assert.deepEqual([[...squares.values()].map(({ c, r, color }) => [c, r, color]), lowest], [[...direct.values()].map(({ c, r, color }) => [c, r, color]), -1]);
});
