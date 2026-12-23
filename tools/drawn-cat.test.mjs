// How a drawing of somebody's own is held together: a cat with a lollipop in one hand (tools/lib/lollipop-cat.mjs), and
// small drawings for what else can be. From the side what an arm holds stays off the face and the nose stays with the
// mouth, a raised arm that was painted going up is lifted, not turned over, and ready arms begin at the shoulders.
//   node --test tools/drawn-cat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { bareCat, cat, COLORS, over } from './lib/lollipop-cat.mjs';
import { asPainted, atRest, drawing, marked } from './lib/drawn-sources.mjs';
import { build, sideToPaint } from '../maker/plans/free.js';
import { added, markMoved, readyOn, tinted } from '../maker/editor/marks.js';
import { cleanSource, setSide } from '../maker/source.js';
import { cleanDesign } from '../engine/design-check.js';
import { carefulFit } from '../engine/careful.js';
import { apart, toLab } from '../engine/color.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';

const made = source => { const got = build(source, { name: 'Cat' }); assert.ok(got.design, got.problem); return got.design; };
// What the engine draws, as { "column,row": "#rrggbb" }. shape: one of its sizes, or its usual one.
const draw = (design, { shape, ...pose } = {}) => buildCompanion(design, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', view: 'front', face: 1, outfit: { head: 'none', body: 'none' }, pace: 0,
  ...(design.shapes || shapesOf(design))[shape ?? (pose.view === 'side' ? 'side' : 'normal')], ...pose }, 0);
function colorsOf(design, drawn) {
  const { arms, eyes } = design.body, look = lookFor(design), named = { E: eyes.color, C: eyes.color, '@arms': arms?.color, '@hands': arms?.hand };
  return new Map(drawn.px.map(([c, r, tag]) => [`${c},${r}`, (tag[0] === '#' ? tag : named[tag] ?? look.color(tag, 0, 0, 0)).toLowerCase()]));
}
const picture = (design, pose) => colorsOf(design, draw(design, pose));
// Where a color is in it, from the top down and from left to right: [[column, row]].
const placesOf = (cells, color) => [...cells].filter(([, is]) => is === color).map(([key]) => key.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const high = ([c, r]) => [c, r - 3], letters = (art, ch) => art.flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : [])));

test('from the side, what an arm holds stays off the eyes and the mouth', () => {
  const design = made(cat());
  for (const face of [1, -1]) {
    const seen = picture(design, { view: 'side', face }), bare = picture(design, { view: 'side', face, armR: 'none' });
    for (const color of [COLORS.W, COLORS.K]) for (const [c, r] of placesOf(bare, color)) if (r < -9) assert.equal(seen.get(`${c},${r}`), color, `looking ${face > 0 ? 'right' : 'left'}, ${c},${r}`);
  }
  // Only the arm that would lie there goes: the paw on the other side has a column of its own.
  const { armCol, armColR, art } = design.body.side;
  assert.deepEqual([armCol, armColR, art[0].length], [9, 4, 12]);
});
test('an arm goes toward the front only as far as it has to and as its body goes, and stays where a person painted it', () => {
  const at = more => { const { armCol, armColR } = made(cat(more)).body.side; return [armCol, armColR]; }, plain = { side: { from: 'plain' } };
  // Without its face, it stays off where that is in front.
  assert.deepEqual(at(plain), [10, 5]);
  // Two alike hang in the middle as ever, and so does one that is no higher than the mouth.
  const two = ['...BBBBBBBB...', '...BBBBBBBB...', '...BKBBBBKB...', '...BBBBBBBB...', '...BBBPPBBB...', 'AAABBBBBBBBAAA', '...BBBBBBBB...', '...BBBBBBBB...'], hangs = drawing(two, { eyes: marked([4, 2, 4, 2], [9, 2, 9, 2]), mouth: [6, 4, 7, 4], arms: marked([0, 5, 2, 5], [11, 5, 13, 5]), colors: { A: '#aa0000', B: '#3db4f5', K: '#1b2a40', P: '#ff8fb0' } });
  const low = made(hangs).body, higher = made({ ...hangs, front: { ...hangs.front, art: two.map((row, r) => (r === 4 ? `AAA${row.slice(3, 11)}AAA` : r === 5 ? `...${row.slice(3, 11)}...` : row)), arms: marked([0, 4, 2, 4], [11, 4, 13, 4]) } }).body;
  assert.deepEqual([low.side.armColR, higher.side.armColR], [undefined, undefined], 'alike: one column');
  assert.ok(higher.side.armCol > low.side.armCol, `${low.side.armCol}, then ${higher.side.armCol}`);
  // A side drawn by hand has it where it was painted, over its face too.
  const mine = made(setSide(cat(), { from: 'drawn', ...sideToPaint(cat()) })).body.side, moved = made(setSide(hangs, { from: 'drawn', art: two.map((row, r) => (r === 2 ? '...BAAAABKB...' : row)), eyes: marked([9, 2, 9, 2]), arms: marked([4, 2, 7, 2]) })).body.side;
  assert.deepEqual([mine.armColR, moved.armCol], [undefined, 4]);
});

test('an arm that was painted going up is lifted with what it holds', () => {
  const design = made(cat()), rest = picture(design), up = picture(design, { armL: 'up' });
  assert.deepEqual(placesOf(up, COLORS.R), placesOf(rest, COLORS.R).map(high));
  assert.deepEqual([design.body.arms.lift, design.body.arms.right.lift], [true, false], 'its paw hangs down: that one turns');
  for (const face of [1, -1]) {
    const [low, raised] = ['side', 'up'].map(armR => placesOf(picture(design, { view: 'side', face, armR }), COLORS.R));
    assert.deepEqual(raised, low.map(high));
  }
});
test('going up is what lies mostly above the row it hangs on: its dot\'s, else the first that goes on into the body, else the first beside it, else its top', () => {
  const lifts = source => !!made(source).body.arms.lift, dot = y => cat({ turn: [[7, y], null] });
  // Fifteen squares: nine of candy, three of stick over the paw's row, and that has three.
  assert.deepEqual([19, 15, 13, 9, 7].map(y => lifts(dot(y))), [true, true, true, false, false]);
  // Without a dot it's the same cat: the candy touches the cheek, but the paw goes on into the body in its color.
  assert.deepEqual(made(cat({ turn: null })), made(cat()));
  // A paw in a mitten goes on into nothing: then the cheek counts, unless that is out of its way.
  const mitten = [[2, 9, 'PP']], cheek = [[4, 3, '.'], [4, 4, '.'], [4, 5, '.'], [4, 6, '.'], [4, 7, '.']];
  assert.deepEqual([mitten, [...mitten, ...cheek]].map(rows => lifts(cat({ turn: null, rows }))), [false, true]);
  const body = Array(9).fill('....BBBBBB....'), colors = { A: '#aa0000', B: '#3db4f5', P: '#ff8fb0' }, arm = (rows, box) => drawing(over(body, rows), { colors, arms: marked(box) });
  assert.equal(lifts(arm([[2, 2, 'AA'], [2, 3, 'AA'], [2, 4, 'AA'], [2, 5, 'AA']], [2, 2, 3, 5])), false, 'along the body it hangs down');
  assert.equal(lifts(arm([[2, 2, 'BB'], [2, 3, 'BB'], [2, 4, 'BB'], [2, 5, 'BB']], [2, 2, 3, 5])), false, 'in its color too');
  assert.equal(lifts(arm([[2, 2, 'AA'], [2, 3, 'AA'], [2, 4, 'AA'], [2, 5, 'AA'], [4, 5, 'AAAAAA']], [2, 2, 3, 5])), false, 'past a belt of its color');
  assert.equal(lifts(arm([[3, 1, 'P'], [3, 2, 'P'], [3, 3, 'P'], [3, 4, 'A'], [4, 4, 'A']], [3, 1, 3, 4])), true, 'what it holds may lie against the body all the way');
  assert.equal(lifts(arm([[1, 1, 'A'], [1, 2, 'A'], [1, 3, 'A'], [1, 4, 'AAA']], [1, 1, 3, 4])), false, 'half of it is not more than half');
  assert.equal(lifts(arm([[1, 0, 'A'], [1, 1, 'A'], [1, 2, 'A'], [1, 3, 'A'], [1, 4, 'AAA']], [1, 0, 3, 4])), true);
  assert.equal(lifts(arm([[1, 2, 'A'], [1, 3, 'A'], [1, 4, 'A']], [1, 2, 1, 4])), false, 'beside nothing');
});
test('each arm by itself: the right one, the only one, and one painted for the side', () => {
  const body = Array(9).fill('....BBBBBB....'), colors = { A: '#aa0000', B: '#3db4f5', P: '#ff8fb0' }, UP = [[12, 0, 'A'], [12, 1, 'A'], [12, 2, 'A'], [12, 3, 'A'], [10, 4, 'AAA']], DOWN = [[3, 3, 'P'], [3, 4, 'P'], [3, 5, 'P']];
  const of = (rows, boxes, more) => made(drawing(over(body, rows), { colors, arms: marked(...boxes), ...more })).body.arms, up = [10, 0, 12, 4], down = [3, 3, 3, 5];
  const two = of([...UP, ...DOWN], [down, up]);
  assert.deepEqual([two.lift, two.right.lift, of(UP, [up]).lift, of(UP, [up]).only], [undefined, true, true, 'right']);
  const aside = rows => of(DOWN, [down], { side: { art: over(body, rows), arms: marked(rows === UP ? up : [10, 3, 10, 5]) } }), hanging = of(UP, [up], { side: { art: over(body, [[10, 3, 'A'], [10, 4, 'A'], [10, 5, 'A']]), arms: marked([10, 3, 10, 5]) } });
  assert.deepEqual([aside(UP).side.lift, aside(DOWN.map(([, r, text]) => [10, r, text])).side?.lift, hanging.side.lift], [true, undefined, false]);
});
test('colored by hand from there on, it is still lifted from the side and looks the same', () => {
  const source = cat(), next = setSide(source, { from: 'drawn', ...sideToPaint(source) }), [was, is] = [source, next].map(made);
  // (A drawn side is as wide as all that is on it, and its middle is what stands there.)
  const from0 = cells => { const all = [...cells].map(([key, color]) => [...key.split(',').map(Number), color]), left = Math.min(...all.map(q => q[0])); return all.map(([c, r, color]) => `${c - left},${r} ${color}`).sort(); };
  assert.deepEqual(from0(picture(is, { view: 'side' })), from0(picture(was, { view: 'side' })));
  // (What was behind the arm nobody painted there: only the arm itself is compared.)
  const candy = design => from0(picture(design, { view: 'side', armR: 'up' })).filter(text => text.endsWith(COLORS.R));
  assert.deepEqual([candy(is), candy(is).length], [candy(was), 9]);
});

test('seen from the side the nose stays right over the mouth', () => {
  const { side } = made(cat()).body, nose = side.art.find(row => row.includes('P')), mouth = side.art.find(row => row.includes('K'));
  assert.equal(nose.indexOf('P'), mouth.indexOf('K'));
  assert.equal(nose.lastIndexOf('P'), mouth.lastIndexOf('K'));
});
test('a paw beside the body stays where it was painted, with a tail further out in its row, on either side', () => {
  const flipped = ({ front, ...rest }) => { const flip = ([c0, r0, c1, r1]) => [19 - c1, r0, 19 - c0, r1]; return { ...rest, front: { ...front, art: front.art.map(row => [...row].reverse().join('')), eyes: { ...front.eyes, at: front.eyes.at.map(([c, r]) => [18 - c, r]) }, mouth: flip(front.mouth), legs: marked(...front.legs.boxes.map(flip).reverse()), arms: marked(...front.arms.boxes.map(flip).reverse()) } }; };
  for (const source of [cat({ turn: null }), cleanSource(flipped(cat({ turn: null })))]) {
    const { design, notes } = build(source, { name: 'Cat' }), at = atRest(design), painted = asPainted(source.front.art, source.colors);
    assert.deepEqual([notes, [...at.keys()].sort()], [[], [...painted.keys()].sort()]);
  }
  // One that lies over the body still goes out to its edge there, not to the tail's.
  const { design, notes } = build(cat({ turn: null, rows: [[14, 8, '.'], [14, 9, '.'], [12, 8, 'PP'], [12, 9, 'PP']], arms: marked([1, 3, 3, 9], [12, 8, 13, 9]) }), { name: 'Cat' });
  assert.deepEqual([notes, design.body.arms.right.at, made(cat()).body.arms.right.at], [['arms-out'], 4, 4]);
});
// A face with something more in it: where it is from the side, and by how many columns the mouth went.
const FACE = Array(12).fill('BBBBBBBBBBBBBBBB'), PAINT = { B: '#3db4f5', D: '#1f78c2', K: '#1b2a40', P: '#ff8fb0', W: '#ffffff' };
const noMouth = over(FACE, [[3, 3, 'KK'], [3, 4, 'KK'], [11, 3, 'KK'], [11, 4, 'KK']]), plainFace = over(noMouth, [[7, 6, 'PP']]);
const face = (more, { mouth = [7, 6, 8, 6], eyes = marked([3, 3, 4, 4], [11, 3, 12, 4]), ...rest } = {}) => {
  const design = made(drawing(over(mouth ? plainFace : noMouth, more), { colors: PAINT, eyes, ...(mouth && { mouth }), ...rest })), { side } = design.body;
  return { design, eyes: side.eyes, art: side.art, by: mouth && letters(side.art, 'P')[0][0] - 7 };
};
test('what is painted in the face turns with it: over and under the mouth it stays there, beside it it stays beside it', () => {
  // A nose of two colors, one that touches only at a corner, a mark under the mouth, on the forehead and on the belly.
  const marks = { nose: [[7, 5, 'DD']], 'nose of two colors': [[7, 4, 'DD'], [7, 5, 'WW']], corner: [[7, 4, 'D'], [8, 5, 'D']], 'under the mouth': [[7, 8, 'WW']], 'on its forehead': [[7, 2, 'DD']], 'on its belly': [[7, 9, 'DD']] };
  for (const [what, more] of Object.entries(marks)) {
    const { art, by } = face(more), were = letters(over(FACE, more), 'D').concat(letters(over(FACE, more), 'W'));
    assert.ok(by > 0, 'the mouth went toward the front');
    assert.deepEqual(letters(art, 'D').concat(letters(art, 'W')), were.map(([c, r]) => [c + by, r]), what);
  }
  // Freckles: one on either side of the mouth, and room beside one of them at least.
  const freckled = face([[5, 6, 'D'], [10, 6, 'D']]), freckles = letters(freckled.art, 'D').map(q => q[0]), lips = letters(freckled.art, 'P').map(q => q[0]);
  assert.ok(freckles.length === 2 && lips.length === 2 && freckles[0] < lips[0] && freckles[1] > lips[1] && freckles[1] - freckles[0] > 3, freckled.art[6]);
  // Without a mouth it goes as far as the middle between the eyes.
  const { art, eyes } = face([[7, 5, 'DD']], { mouth: null });
  assert.equal(letters(art, 'D')[0][0] + 1, (Math.min(...eyes.map(q => q[0])) + Math.max(...eyes.map(q => q[0])) + 2) / 2);
});
test('what is behind the far eye stays behind it, and without eyes nothing turns', () => {
  const stay = { 'a stripe from its edge': [[0, 5, 'DDDDDD']], 'on its cheek': [[1, 5, 'D']] };
  for (const [what, more] of Object.entries(stay)) {
    const { art, by, eyes } = face(more), cols = letters(art, 'D').map(q => q[0]), far = Math.min(...eyes.map(q => q[0]));
    assert.ok(by > 0 && cols.length > 0 && Math.min(...cols) <= 2 && Math.min(...cols) < far, `${what}: ${cols} of ${art[0].length}`);
  }
  // No eyes: nothing says where a face is.
  assert.deepEqual(letters(made(drawing(over(FACE, [[7, 5, 'DD']]), { colors: PAINT })).body.side.art, 'D').map(q => q[1]), [5, 5]);
});
test('nothing of it covers an eye or the mouth, or leaves the body, wherever it is', () => {
  const seen = more => picture(face(more).design, { view: 'side' }), plain = seen([]), count = (cells, color) => placesOf(cells, color).length, isFree = (c, r) => plainFace[r][c] === 'B';
  assert.deepEqual([count(plain, PAINT.K), count(plain, PAINT.P)], [8, 2]);
  for (let r = 3; r < 9; r++) for (let c = 0; c < 16; c++) for (const wide of [1, 2, 3]) {
    if (c + wide > 16 || !Array.from({ length: wide }, (_, i) => isFree(c + i, r)).every(Boolean)) continue;
    const got = seen([[c, r, 'D'.repeat(wide)]]);
    assert.deepEqual([count(got, PAINT.K), count(got, PAINT.P), [...got.keys()].sort()], [8, 2, [...plain.keys()].sort()], `${wide} at ${c},${r}`);
  }
});
test('in every size it can have, both ways, eyes and mouth are whole and over the same squares of its face', () => {
  const EYES = marked([6, 4, 7, 5], [12, 4, 13, 5]), PAINTED = [[6, 4, 'WW'], [6, 5, 'WK'], [12, 4, 'WW'], [12, 5, 'KW']];
  // A plain face, where nothing but the mouth tells which columns can go.
  const plain = drawing(over(Array(9).fill('BBBBBBBBB'), [[3, 4, 'PPP']]), { colors: PAINT, mouth: [3, 4, 5, 4], eyes: { how: 'added', style: 'pupil', at: [[1, 2], [6, 2]], color: PAINT.K } });
  for (const [what, source] of Object.entries({ ready: cat(), painted: cat({ rows: PAINTED, eyes: EYES }), plain })) {
    const { body } = made(source), shapes = shapesOf({ body });
    for (const [name, { bw, bh }] of Object.entries(shapes)) {
      const profile = /^side|lean/.test(name) ? body.side : null, { art, eyes } = profile ? { art: profile.art, eyes: profile.eyes } : { art: body.art, eyes: body.eyes.at };
      const fit = carefulFit(body, { profile, art, eyes, eyeDef: { ...body.eyes, ...profile?.eye } }, Math.round(bw), Math.round(bh));
      if (!fit) continue;
      const closed = Object.keys(body.eyes.closed ?? {}).join(''), [x, y] = (profile ?? body).mouths[0], face = [...[...closed].flatMap(ch => letters(art, ch)), ...(closed ? [] : eyes.flatMap(([c, r]) => [[c, r], [c + 1, r], [c, r + 1], [c + 1, r + 1]])), [Math.floor(x), y], [Math.ceil(x), y]];
      for (const [c, r] of face) assert.deepEqual([fit.cols.shown.filter(v => v === c).length, fit.rows.shown.filter(v => v === r).length], [1, 1], `${what}, ${name}: ${c},${r}`);
      for (const [c, r] of closed ? [] : eyes) assert.deepEqual([fit.cols.shown[fit.places.eye(c, 0)], fit.rows.shown[fit.places.row(r)]], [c, r], `${what}, ${name}`);
    }
  }
});

test('ready arms begin at the shoulders, on both sides of the body', () => {
  assert.deepEqual(readyOn(added(bareCat(), 'front', 'arms', 'thin'), 'front').boxes.arms, [[4, 9, 5, 9], [14, 9, 15, 9]]);
  assert.deepEqual(readyOn(added(bareCat(), 'front', 'arms', 'block'), 'front').boxes.arms.map(([c0, r0, c1]) => [c0, r0, c1]), [[4, 8, 5], [14, 8, 15]]);
});
test('a body without shoulders has them where it always had, each at its own end of the row', () => {
  const at = (rows, kind = 'block', more) => readyOn(added(drawing(rows, { colors: PAINT, ...more }), 'front', 'arms', kind), 'front').boxes.arms.map(([c0, r0, c1]) => [c0, r0, c1]);
  const box = Array(10).fill('...BBBBBBBB...');
  assert.deepEqual([at(box), at(box, 'thin')], [[[1, 5, 2], [11, 5, 12]], [[1, 5, 2], [11, 5, 12]]].map((all, i) => all.map(([a, r, b]) => [a, r - 0 * i, b])));
  // Ears and a tail beside it: of the stretches in the row the body's is the one in the middle, else the widest.
  const tail = box.map((row, r) => (r > 3 && r < 8 ? `${row.slice(0, 13)}B` : row));
  assert.deepEqual(at(tail), at(box));
  // Narrower for one row only (a neck), it hangs under it, not on the head: the first row that stays so.
  const neck = box.map((row, r) => (r === 4 ? '.....BBBB.....' : r > 4 ? '....BBBBBB....' : row));
  assert.deepEqual(at(neck).map(q => q[1]), [5, 5]);
  assert.deepEqual(at(neck).map(q => [q[0], q[2]]), [[2, 3], [10, 11]]);
});
test('ready arms that are there stay where they are, also when they become another kind, and a side has them where it had', () => {
  const both = setSide(bareCat(), { from: 'drawn', ...sideToPaint(bareCat()) }), thin = added(both, 'front', 'arms', 'thin'), moved = markMoved(thin, 'front', 'arms:0', [-1, 1], false), block = added(moved, 'front', 'arms', 'block');
  assert.equal(added(thin, 'front', 'arms', 'thin'), thin);
  assert.deepEqual(readyOn(block, 'front').boxes.arms.map(([, r0, c1], i) => (i ? null : [r0, c1])), readyOn(moved, 'front').boxes.arms.map(([, r0, c1], i) => (i ? null : [r0, c1])));
  assert.ok(thin.front.arms.right && !('row' in thin.side.arms.right) && !('at' in thin.side.arms.right), 'the side view says one place, that of the one that is seen');
  assert.deepEqual(thin.side.arms.at, undefined);
});
test('wide ready arms that lie against their own color are a shade darker, thin ones have it, and a color that is there stays', () => {
  const color = (source, kind) => added(source, 'front', 'arms', kind).front.arms, body = (B, S = B) => drawing(Array(10).fill('...SBBBBBBS...').map((row, r) => (r > 3 ? row : row.replaceAll('S', 'B'))), { colors: { B, S } }), light = hex => toLab(hex)[0];
  const wide = color(bareCat(), 'block');
  assert.deepEqual([color(bareCat(), 'thin').color, wide.hand, wide.right.color], [COLORS.O, wide.color, undefined]);
  for (const [main, way] of [[COLORS.O, -1], ['#ffffff', -1], ['#1b2a40', 1], ['#000000', 1]]) {
    const is = color(body(main), 'block').color;
    assert.ok(Math.sign(light(is) - light(main)) === way && apart(is, main) > 0.1 && apart(is, main) < 0.14, `${main} -> ${is}`);
  }
  // White sides, but from the side it hangs over the orange of its middle. Nothing of its color near it: it keeps that.
  assert.notEqual(color(body(COLORS.O, '#ffffff'), 'block').color, COLORS.O);
  const shirt = drawing(Array(12).fill('...BBBBBBBB...').map((row, r) => (r > 4 && r < 10 ? row.replaceAll('B', 'S') : row)), { colors: { B: COLORS.O, S: '#3db4f5' } });
  assert.equal(color(shirt, 'block').color, COLORS.O);
  // What somebody has or chose stays, whatever the body's color is.
  const thin = added(bareCat(), 'front', 'arms', 'thin'), red = tinted(thin, 'front', 'arms', '#e5484d'), same = tinted(added(bareCat(), 'front', 'arms', 'block'), 'front', 'arms', COLORS.O);
  assert.deepEqual([added(red, 'front', 'arms', 'block'), same, added(same, 'front', 'arms', 'block')].map(one => one.front.arms.color), ['#e5484d', COLORS.O, COLORS.O]);
  // The color they came with is nobody's choice: of another kind they have that kind's, there and back.
  const wider = added(thin, 'front', 'arms', 'block');
  assert.deepEqual([wider.front.arms.color, wider.front.arms.hand, added(wider, 'front', 'arms', 'thin').front.arms.color], [wide.color, wide.color, COLORS.O]);
  const half = added(tinted(thin, 'front', 'arms', '#e5484d', 1), 'front', 'arms', 'block').front.arms;
  assert.deepEqual([half.color, half.right.color], [wide.color, '#e5484d'], 'one was chosen, the other one was not');
  // Both views have the same one.
  const both = added(setSide(bareCat(), { from: 'drawn', ...sideToPaint(bareCat()) }), 'front', 'arms', 'block');
  assert.deepEqual([both.side.arms.color, both.side.arms.hand], [both.front.arms.color, both.front.arms.color]);
});
test('a design made from it passes its check, and the drawing stays as it is', () => {
  for (const source of [cat(), bareCat(), cat({ side: { from: 'plain' } }), added(bareCat(), 'front', 'arms', 'block'), setSide(cat(), { from: 'drawn', ...sideToPaint(cat()) })]) {
    assert.deepEqual(cleanSource(cleanSource(source)), cleanSource(source));
    const design = made(source), got = cleanDesign(design);
    assert.deepEqual([got.design, got.notes], [design, []]);
  }
});
