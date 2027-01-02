// What there is to know about a picture somebody makes of a companion (maker/editor/figure-pictures.js), asked without an animation: pictures
// that each have a size of their own, both sides with letters of their own, and the companion as it stands to begin from. What becomes
// of all that in an animation: tools/play-work.test.mjs.
//   node --test tools/figure-pictures.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { headOn } from '../engine/beginnings.js';
import { asDrawing } from '../engine/block.js';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { layPlays } from '../engine/lay-plays.js';
import { createFigurePictures, headMoved, inFrame, onPaper, sizeOfArt, withHead } from '../maker/editor/figure-pictures.js';
import { build } from '../maker/plans/free.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const load = id => asDrawing(JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8')));
const RED = '#ff0000', LIME = '#00ff01';
// The companion as it stands in papers of these sizes, one picture for each, with no letter changed yet.
function sheetOf(figures, view, ...sizes) {
  const { art } = figures.standing(view), one = { art, finds: true };
  return { view, pictures: [one, ...sizes.map(([wide, high]) => onPaper(one, [art[0].length + wide, art.length + high]))], ...figures.begun(view) };
}
const colorsOf = (figures, sheet, i) => { const shown = figures.shades(sheet); return sheet.pictures[i].art.map(row => [...row].map(ch => shown[ch] ?? null)); };
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

for (const id of ['clawd', 'bit', 'ferris', 'cat', 'goldfish']) for (const view of ['front', 'side']) test(`${id} as it stands is a picture, and its hat goes along on a paper of any size (${view})`, () => {
  const design = load(id), figures = createFigurePictures(design), figure = figures.standing(view), sheet = freeze(sheetOf(figures, view, [2, 0], [6, 4], [1, 3])), at = headOn(figure, design, view), [w, h] = sizeOfArt(figure.art);
  assert.deepEqual(figures.headFor(sheet, sheet.pictures[0]), at);
  for (const one of sheet.pictures.slice(1)) {
    const [wide, high] = sizeOfArt(one.art), right = Math.floor(wide / 2) - Math.floor(w / 2);
    assert.deepEqual(figures.headFor(sheet, one), { cols: at.cols.map(c => c + right), top: at.top + high - h });
    assert.equal(figures.isSet(sheet, one), false);
  }
  assert.deepEqual(sheet.pictures[1].art.map(row => row.slice(1, -1)), figure.art);
});

test('one square in one of the pictures: only that is another, whatever size the others have', () => {
  const figures = createFigurePictures(load('bit')), sheet = freeze(sheetOf(figures, 'front', [6, 4], [2, 1])), before = [0, 1, 2].map(i => colorsOf(figures, sheet, i));
  const next = figures.painted(sheet, 1, [[0, 0], [0, 0], [99, 99]], RED), was = before[1];
  was[0][0] = RED;
  assert.deepEqual([0, 1, 2].map(i => colorsOf(figures, next, i)), before);
  assert.deepEqual([next.pictures[0], next.pictures[2]].map((one, i) => one === sheet.pictures[i * 2]), [true, true]);
  assert.equal(figures.painted(next, 1, [[0, 0]], RED), null, 'it has that color');
  assert.deepEqual(figures.colorsIn(next).filter(color => !figures.colorsIn(sheet).includes(color)), [RED]);
  // Emptied again nothing has that letter, and a file goes without it.
  const empty = figures.painted(next, 1, [[0, 0]], null);
  assert.deepEqual(colorsOf(figures, empty, 1)[0][0], null);
  assert.deepEqual(figures.used(empty), { colors: sheet.colors, follows: sheet.follows });
});

test('each side has letters of its own: what is done to one says nothing about the other', () => {
  const figures = createFigurePictures(load('cat')), front = freeze(sheetOf(figures, 'front')), side = freeze(sheetOf(figures, 'side', [3, 0])), [most] = figures.colorsIn(side);
  const next = figures.recolored(side, most, LIME);
  assert.ok(figures.colorsIn(next).includes(LIME)); assert.ok(!figures.colorsIn(next).includes(most));
  assert.deepEqual([0, 1].map(i => colorsOf(figures, next, i)), [0, 1].map(i => colorsOf(figures, side, i).map(row => row.map(color => (color === most ? LIME : color)))));
  assert.deepEqual(figures.used(front), { colors: front.colors, follows: front.follows });
  assert.deepEqual(next.pictures.map(one => figures.headFor(next, one)), side.pictures.map(one => figures.headFor(side, one)), 'its hat is where it was');
});

test('the very same rows seen from the front and from the side: each has its hat where it is seen from there', () => {
  const figures = createFigurePictures(load('bit')), one = freeze({ art: figures.standing('front').art, finds: true }), front = freeze({ view: 'front', pictures: [one], ...figures.begun('front') }), side = freeze({ ...front, view: 'side' }), others = createFigurePictures(load('bit'));
  const alone = others.headFor(side, one);
  assert.deepEqual(figures.headFor(front, one), { cols: [1, 12], top: 0 });
  assert.deepEqual(figures.headFor(side, one), alone, 'whichever was asked for first');
  assert.notDeepEqual(alone, figures.headFor(front, one));
});

test('a hat goes along with what is moved in its picture, and stays where somebody put it', () => {
  const figures = createFigurePictures(load('bit')), sheet = sheetOf(figures, 'front', [4, 4]), [, one] = sheet.pictures, at = figures.headFor(sheet, one);
  const lower = art => ['.'.repeat(art[0].length), ...art.slice(0, -1)], { art } = onPaper(one, [one.art[0].length, one.art.length - 1]), raised = [...art, '.'.repeat(art[0].length)];
  assert.deepEqual(figures.headFor(sheet, figures.repainted(sheet, one, raised)), { ...at, top: at.top - 1 });
  assert.equal(figures.isSet(sheet, figures.repainted(sheet, one, raised)), false);
  const put = withHead(one, { cols: [1, 3], top: 2 });
  assert.deepEqual([figures.headFor(sheet, put), figures.isSet(sheet, put)], [{ cols: [1, 3], top: 2 }, true]);
  assert.deepEqual(figures.headFor(sheet, figures.repainted(sheet, put, lower(raised))), { cols: [1, 3], top: 2 });
});

test('dragged it stays in the picture, whole or by one end', () => {
  const line = { cols: [2, 5], top: 1 }, size = [8, 6];
  assert.deepEqual([headMoved(line, null, [9, 9], size), headMoved(line, null, [-9, -9], size)], [{ cols: [4, 7], top: 5 }, { cols: [0, 3], top: 0 }]);
  assert.deepEqual([headMoved(line, [-1, 0], [9, 9], size), headMoved(line, [1, 0], [9, 9], size)], [{ cols: [5, 5], top: 1 }, { cols: [2, 7], top: 1 }]);
});

test('in a frame with less room a hat sits on the edge, and is back in its place with more', () => {
  const art = ['....', '.AA.', '.AA.'], one = { key: 7, art, head: { cols: [0, 3], top: 0 } }, small = inFrame(one, [2, 2]);
  assert.deepEqual(small, { key: 7, art: ['AA', 'AA'], head: { cols: [0, 1], top: 0 }, cut: { head: { cols: [0, 1], top: 0 }, at: { cols: [-1, 2], top: -1 } } });
  assert.deepEqual(inFrame(small, [4, 3]), one);
  assert.deepEqual(inFrame(withHead(small, { cols: [1, 1], top: 1 }), [4, 3]).head, { cols: [2, 2], top: 2 }, 'unless somebody put it somewhere');
  assert.equal(inFrame(one, [2, 1]), null, 'it would not be whole');
});

test('32 letters are all a file has, and those of a source are never another color', () => {
  const figures = createFigurePictures(load('bit')), square = i => [i % 14, Math.floor(i / 14)];
  let sheet = sheetOf(figures, 'front', [4, 8]), n = 0;
  for (; n < 60; n++) { const next = figures.painted(sheet, 1, [square(n)], `#${(0x112233 + n * 0x010305).toString(16)}`); if (!next) break; sheet = next; figures.keeps(sheet); }
  assert.ok(n < 60); assert.equal(figures.hasRoom(sheet), false); assert.equal(figures.hasRoom(sheet, '#123456'), false); assert.equal(figures.hasRoom(sheet, figures.colorsIn(sheet)[0]), true);
  assert.ok(Object.keys(figures.used(sheet).colors).length <= 32);
  const colors = { A: '#3db4f5', B: '#1b2a40' }, made = createFigurePictures(load('bit'), { shared: ['A', 'B'], source: { colors, plays: [] } }), first = { view: 'front', pictures: [{ art: ['AB', 'BA'], finds: true }], colors, follows: {}, was: null };
  const next = made.recolored(first, '#3db4f5', RED);
  assert.deepEqual([next.colors.A, made.colorsIn(next).sort()], ['#3db4f5', ['#1b2a40', RED].sort()]);
});

// A picture with all 32 letters in it, A and B in one color and each other one in its own. follows: what those two follow, if anything.
function fullSheet(color, follows = {}) {
  const letters = [...PAINT_LETTERS].slice(0, 32), colors = Object.fromEntries(letters.map((ch, i) => [ch, 'AB'.includes(ch) ? color : `#${(0x100000 + i * 4099).toString(16)}`]));
  return freeze({ view: 'front', pictures: [{ art: [`${letters.join('')}B`], finds: true }], colors, follows, was: null });
}

test('with no letter left, one that follows nothing becomes one of the companion’s only where that color is always drawn alike', () => {
  // The bee's feelers have the color of its stripes and are drawn over a hat, and the shine on a goldfish's bowl is a white that one
  // can see through a little. The cat has nothing of that kind.
  for (const [id, plain, isOne] of [['bee', 'S', false], ['goldfish', 'x', false], ['cat', 'B', true]]) {
    const design = load(id), figures = createFigurePictures(design), color = design.body.palette[plain].toLowerCase();
    assert.deepEqual([{ A: plain }, {}, { A: plain, B: plain }].map(follows => figures.hasRoom(fullSheet(color, follows))), [isOne, true, true], id);
  }
});

test('a piece has its colors, also when one of its letters becomes another to make room for the next', () => {
  const figures = createFigurePictures(load('bit')), sheet = fullSheet(RED), { next, cells } = figures.lettered(sheet, [[0, 0, RED, 'A'], [1, 0, LIME]], sheet), shown = figures.shades(next);
  assert.deepEqual(cells.map(([c, r, ch]) => [c, r, shown[ch]]), [[0, 0, RED], [1, 0, LIME]]);
  assert.deepEqual(colorsOf(figures, next, 0), colorsOf(figures, sheet, 0));
  assert.equal(figures.lettered(sheet, [[0, 0, LIME], [1, 0, '#123456']]), null, 'there is room for one');
});

test('a color of its source follows the companion as long as a square of it is there, and then it is only a color again', () => {
  const source = drawing(['...BBBBBB...', '..BBBBBBBB..', '..BKBBBBKB..', '..BBBBBBBB..', 'WWBBBBBBBBWW', 'WWBBDDDDBBWW', '..BBDDDDBB..', '...DD..DD...', '...DD..DD...'],
    { kind: 'legs', eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]), arms: marked([0, 4, 1, 5], [10, 4, 11, 5]), legs: marked([3, 7, 4, 8], [7, 7, 8, 8]) });
  const { design } = build(source), figuresOf = follows => createFigurePictures(design, { follows, shared: Object.keys(source.colors), source: { colors: source.colors, plays: [] } }), figures = figuresOf({});
  const { art } = figures.standing('front'), one = onPaper({ art, finds: true }, [art[0].length + 2, art.length + 1]), sheet = freeze({ view: 'front', pictures: [one], ...figures.begun('front') });
  const all = one.art.flatMap((row, r) => [...row].map((_, c) => [c, r])), corner = [[0, 0]];
  // What the source's other animations have follow something does so in this one, too.
  assert.deepEqual(figuresOf({ Q: 'D' }).begun('front').follows, { ...sheet.follows, Q: 'D' });
  for (const ch of ['B', 'D', 'W']) {
    const color = source.colors[ch].toLowerCase(), its = sheet.follows[ch], says = next => [next.pictures[0].art[0][0], next.follows[ch], next.colors[ch]];
    assert.ok(its, ch);
    assert.deepEqual(says(figures.painted(sheet, 0, corner, color)), [ch, its, source.colors[ch]]);
    assert.deepEqual(says(figures.painted(figures.painted(sheet, 0, all, null), 0, corner, color)), [ch, undefined, source.colors[ch]]);
    // Where the source's other animations have it so already, it stays.
    const others = figuresOf(sheet.follows);
    assert.deepEqual(says(others.painted(others.painted(sheet, 0, all, null), 0, corner, color)), [ch, its, source.colors[ch]]);
  }
});

test('whether it can blink is asked of what plays', () => {
  for (const [id, view] of [['bit', 'front'], ['cat', 'side'], ['snail', 'side']]) {
    const design = load(id), figures = createFigurePictures(design), { art } = figures.standing(view), { colors, follows } = figures.begun(view), one = { art, ms: 200 };
    const looksOf = pictures => { const { design: laid, left } = layPlays(design, [{ id: 'my-000000000001', name: 'Hop', as: 'idle', view, times: 1, pictures }], { colors, follows }), { variants } = view === 'side' ? laid.body.side : laid.body; assert.deepEqual(left, []); return laid.plays[0].steps.map(([look]) => variants[look]); };
    assert.deepEqual(looksOf([one]).map(look => figures.blinks(look, view)), [true], id);
    // Without its head there is nothing that could shut.
    const eyes = figures.standing(view).parts.eyes.flat(), last = Math.max(...eyes.map(([, r]) => r)), gone = art.map((row, r) => (r <= last ? '.'.repeat(row.length) : row));
    if (gone.some(row => /[^.]/.test(row))) assert.deepEqual(looksOf([{ ...one, art: gone }]).map(look => figures.blinks(look, view)), [false], id);
  }
});
