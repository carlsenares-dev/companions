// A side that is made from the front, had as a drawing to go on with (sideToPaint in maker/plans/free.js): built from
// that, the companion looks the same, in front and from the side. Checked on the five drawings of tools/maker/ and on
// drawings made by chance (tools/lib/drawn-sources.mjs), the same for a number every time.
//   node --test tools/side-drawing.test.mjs                    300 of them, seconds
//   DRAWINGS=5000 node --test tools/side-drawing.test.mjs      so many
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anySource, atRest, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { flat } from './lib/made-plays.mjs';
import { added, markMoved, READY } from '../maker/editor/marks.js';
import { build, sideToPaint } from '../maker/plans/free.js';
import { cleanSource, setPart, setSide, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const MANY = Math.max(300, Number(process.env.DRAWINGS) || 0);
const read = name => JSON.parse(readFileSync(new URL(`./maker/${name}.json`, import.meta.url), 'utf8'));
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };
const looks = design => ['front', 'side'].map(view => JSON.stringify([...atRest(design, view)]));
const paintIt = source => { const side = sideToPaint(freeze(source)); return side && setSide(source, { from: 'drawn', ...side }); };

test('the five drawings look the same once their side is a drawing', () => {
  const seen = [];
  for (const name of ['bit', 'clawd', 'lamp', 'dachshund', 'jellyfish']) {
    const source = read(name), next = paintIt(source);
    if (source.faces || source.side.from === 'drawn') { assert.equal(next, null, `${name}: there is no side to make`); continue; }
    seen.push(name);
    assert.equal(next.side.from, 'drawn');
    assert.deepEqual(looks(build(next).design), looks(build(source).design), name);
    assert.deepEqual(cleanSource(next), next, `${name}: it's a clean source`);
    assert.equal(next.front, source.front, `${name}: the front stays as it was`);
    assert.equal(sideToPaint(next), null, `${name}: once drawn there is none to make`);
  }
  assert.ok(seen.length >= 3, `looked at ${seen}`);
});

test('without its face it stays without a face', () => {
  const source = { ...read('clawd'), side: { from: 'plain' } }, next = paintIt(source);
  assert.deepEqual(looks(build(next).design), looks(build(source).design));
  assert.equal(next.side.eyes.how, 'none');
});

// Ready eyes that lie apart from the drawing, as somebody can drag them there: below it, beside it, one past the other.
const BLOCK = ['............', '............', '............', '...BBBBBB...', '...BBBBBB...', '...BBBBBB...', '...BBBBBB...', '...BBBBBB...', '...BBBBBB...', '............', '............', '............'], FOUND = { how: 'auto', boxes: [] };
test('ready eyes stay where they were and look the same way, also apart from the drawing', () => {
  for (const kind of ['legs', 'noLegs']) for (const eyes of Object.keys(READY.eyes)) for (const by of [[0, 0], [-6, 5], [4, 0], [0, 5], [-9, -4], [4, -5]]) for (const arm of kind === 'legs' ? [NONE] : [NONE, marked([7, 4, 8, 6])]) {   // (with legs an arm can hide one of them as a whole: below)
    const block = drawing(BLOCK, { kind, arms: arm, ...(kind === 'legs' && { legs: FOUND }) }), ready = added(block, 'front', 'eyes', eyes), source = markMoved(ready, 'front', `eyes:${ready.front.eyes.at.length - 1}`, by, false), next = paintIt(source), what = `${kind}, ${eyes}, moved by ${by}, ${arm.how === 'none' ? 'no arm' : 'an arm'}`;
    assert.deepEqual([next.side.eyes.how, next.side.eyes.at?.length], ['added', source.front.eyes.at.length], what);
    assert.deepEqual(looks(build(next).design), looks(build(source).design), what);
  }
});
test('a ready eye behind a gap in an arm is still seen there', () => {
  const rows = BLOCK.map((row, r) => (r === 5 ? '...BBBBDB...' : r === 4 || r === 6 ? '...BBBDDD...' : row)), source = drawing(rows, { arms: marked([6, 4, 8, 6]), eyes: { how: 'added', style: 'notch', color: '#1b2a40', at: [[4, 5], [7, 7]] } });
  assert.deepEqual(looks(build(paintIt(source)).design), looks(build(source).design));
});

// An arm lies over the body and is painted there, so what it hides isn't. Where it hides a whole leg, eye or edge the
// side can be another; that is rare, and in front nothing ever is. (One without which nothing of the body would be left isn't painted.)
// And one case with ready arms: the engine puts them at the edge of the side, or at a row of it. A side that's made from the front
// is as large as that is with a ready eye (or legs) beside the body, one drawn by hand only as large as what is on it. So the arm can
// be further in or out there, all else is the same.
// (Two things only drawings made here have, and nobody can make in the editor's own way: an eye over the right edge, cut off there in
// front and whole in a side with room for it, and one lower than the body in just the body's color, which isn't seen to be one.)
const isLarger = ({ body: { art } }) => !/[^.]/.test(art.at(-1)) || !/[^.]/.test(art[0]) || [0, art[0].length - 1].some(c => art.every(row => row[c] === '.'));
const isOver = ({ eyes, art }) => eyes.how === 'added' && eyes.at.some(([c, r]) => c + ({ notch: 1, pupil: 2 }[eyes.style ?? 'pupil'] ?? eyes.w ?? 2) > art[0].length || r + ({ notch: 1, pupil: 2, block: 1 }[eyes.style ?? 'pupil'] ?? eyes.h ?? 3) > art.length);
const isUnseen = ({ eyes: { how } }, { body: { eyes } }) => how === 'added' && eyes.style === 'none' && !eyes.closed;
// A drawing by chance with ready ones as the editor puts them there, dragged about.
function withReady(seed) {
  const random = randomFrom(seedOf(`side ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  let source = anySource(seed);
  if (source.faces || source.side.from === 'drawn') return null;
  for (const part of ['eyes', 'arms', 'legs', 'hanging']) if (source.front[part].how === 'added') source = setPart(source, 'front', part, NONE);
  for (const part of ['eyes', 'arms', 'legs']) if (part === 'eyes' || random() < 0.3) {
    source = added(source, 'front', part, one(Object.keys(READY[part])));
    for (let i = whole(0, 3); i > 0; i--) source = markMoved(source, 'front', `${part}:${whole(0, 1)}`, [whole(-8, 8), whole(-8, 8)], random() < 0.5);
  }
  return source;
}
for (const [what, make] of [['drawings made by chance', anySource], ['drawings with ready ones dragged about', withReady]]) test(`${what} look the same too, but where an arm hides something as a whole or a ready one stands at another edge`, () => {
  let same = 0, none = 0, arms = 0;
  const other = [];
  for (let seed = 0; seed < MANY; seed++) {
    const source = make(seed), before = source && build(source).design;
    if (!before || source.faces || source.side.from === 'drawn') continue;
    const next = paintIt(source);
    if (!next) { none++; continue; }
    const after = build(next).design;
    assert.ok(after, `drawing ${seed} can be built`);
    const [front, side] = looks(before), [front2, side2] = looks(after);
    assert.equal(front2, front, `drawing ${seed}, in front`);
    if (side2 === side) { same++; continue; }
    const arm = viewOf(next, 'side').arms.how;
    if (arm === 'painted' || (arm === 'auto' && source.front.arms.boxes?.length)) { other.push(seed); continue; }
    if (isOver(source.front) || isUnseen(source.front, before)) { assert.notEqual(make, withReady, `drawing ${seed}: nobody can put an eye there`); continue; }
    assert.ok(source.front.arms.how === 'added' && isLarger(before), `drawing ${seed}, from the side`);
    const [bare, bare2] = [source, next].map(one => ['front', 'side'].reduce((of, view) => setPart(of, view, 'arms', NONE), one));
    assert.equal(looks(build(bare2).design)[1], looks(build(bare).design)[1], `drawing ${seed}, all but its arm`);
    arms++;
  }
  assert.ok(same > MANY / 4, `${same} looked the same`);
  assert.ok(other.length <= Math.ceil(same / 100), `other from the side: ${other}`);
  assert.ok(arms <= Math.ceil(same / 20), `${arms} with their arm elsewhere`);
  assert.ok(none <= Math.ceil(same / 100), `${none} couldn't be drawn by hand`);
});

// (Eyes of one square are the engine's, so all that is known of them there is their color.)
test('the eyes on it are what they are in front, whatever else has had their color before', () => {
  const rows = ['BBBBBBBB', 'BKBBBBKB', 'BBBBBBBB', 'BBBBBBBB', '.G....G.', '.G....G.'], more = { kind: 'legs', eyes: marked([1, 1, 1, 1], [6, 1, 6, 1]), legs: marked([1, 4, 1, 5], [6, 4, 6, 5]) }, plain = drawing(rows, more), side = sideToPaint(plain);
  assert.ok(side.art.some(row => row.includes('K')));
  // Once it's only listed, and once an animation is painted in it.
  const colors = { Z: plain.colors.K, ...plain.colors };
  for (const plays of [undefined, [flat('sleep', [rows.map((row, r) => (r ? row : row.replaceAll('B', 'Z')))])]]) assert.deepEqual(sideToPaint(drawing(rows, { ...more, colors, ...(plays && { plays }) })), side);
});

// (Two letters can have the very same color: a color gets that of one that an animation has, too, and both stay.)
test('something painted has the very color of its legs or its eyes, in another letter: each is on the side what it is in front', () => {
  const EYES = {
    'of one square': [['BBBBBBBB', 'BKBBBBKB', 'BBBBBBBB'], [[1, 1, 1, 1], [6, 1, 6, 1]]],
    'of two squares, white and dark': [['BBBBBBBB', 'BWKBBKWB', 'BBBBBBBB'], [[1, 1, 2, 1], [5, 1, 6, 1]]],
    'that no companion of ours has': [['BKBBBBKB', 'BWBBBBWB', 'BKBBBBKB'], [[1, 0, 1, 2], [6, 0, 6, 2]]],
  };
  for (const [what, [face, eyes]] of Object.entries(EYES)) for (const legs of [['.G....G.'], ['.G....G.', '.G....G.']]) {
    const rows = [...face, 'BBBBBBBB', 'BZZZZZZB', 'BBBBBBBB', ...legs], more = { kind: 'legs', eyes: marked(...eyes), legs: marked([1, 6, 1, 5 + legs.length], [6, 6, 6, 5 + legs.length]) }, plain = drawing(rows, more), side = sideToPaint(plain), { Z, ...others } = plain.colors, painted = [...new Set([...face, ...legs].join(''))].filter(ch => ch !== '.' && ch !== 'B');
    assert.deepEqual([...painted, 'Z'].filter(ch => !side.art.join('').includes(ch)), [], `all of it is seen from the side, eyes ${what}`);
    for (const ch of painted) for (const colors of [{ Z: others[ch], ...others }, { ...others, Z: others[ch] }]) assert.deepEqual(sideToPaint(drawing(rows, { ...more, colors })), side, `eyes ${what}, ${legs.length} rows of legs, Z in the color of ${ch}`);
  }
});

test('each leg keeps its own drawing and colors', () => {
  const rows = ['BBBBBBBB', 'BKBBBBKB', 'BBBBBBBB', 'BBBBBBBB', '.G....L.', '.G....D.'];
  const source = drawing(rows, { kind: 'legs', eyes: marked([1, 1, 1, 1], [6, 1, 6, 1]), legs: marked([1, 4, 1, 5], [6, 4, 6, 5]) }), side = sideToPaint(source);
  const legs = side.legs.boxes.map(([c, r]) => [side.art[r][c], side.art[r + 1][c]].join(''));
  assert.deepEqual(legs, ['GG', 'LD']);
});
