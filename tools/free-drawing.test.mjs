// Drawings from the pixel editor: the source (maker/source.js), the companion made of it (maker/plans/free.js), what
// is found by itself (maker/guess.js) and its file (engine/made-file.js). Five whole drawings are in tools/maker/, the
// others are a few rows, or made by chance and the same for a number every time (tools/lib/drawn-sources.mjs). What the
// five do all day: tools/free-drawing-day.test.mjs.
//   node --test tools/free-drawing.test.mjs                    some drawings by chance, seconds
//   DRAWINGS=5000 node --test tools/free-drawing.test.mjs      so many, each used by the real engine too, and more changes (long)
import { wearAll } from './lib/wear-design.mjs';               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anyAdded, anySource, anyWalker, asPainted, atRest, drawing, marked, NONE, notKept, unnamed } from './lib/drawn-sources.mjs';
import { measureGuesses } from './lib/painted-companions.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { readMade, writeMade } from '../engine/made-file.js';
import { MADE_DEFAULTS, MADE_MOVES } from '../engine/made-moves.js';
import { armsIn, couldBeEye, couldHaveEyes, eyeAt, foundAgain, hangingIn, legsIn, mouthIn } from '../maker/guess.js';
import { addedIn, build, sideToPaint } from '../maker/plans/free.js';
import * as S from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
const auto = (boxes = []) => ({ how: 'auto', boxes });

const { makeCompanion, setShape, snapShape } = await import('../engine/companion.js');
const { squish } = await import('../engine/abilities/bounce.js');

const MANY = Number(process.env.DRAWINGS) || 0, BUILT = Math.max(1500, MANY), USED = MANY || 6, CHANGED = Math.max(100, MANY / 5), WALKERS = Math.max(400, MANY);
const ID = 'my-0123456789ab', PROOFS = ['bit', 'clawd', 'lamp', 'dachshund', 'jellyfish'];
const read = name => JSON.parse(readFileSync(new URL(`./maker/${name}.json`, import.meta.url), 'utf8'));
const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
const clean = (source, what) => assert.deepEqual(S.cleanSource(source), source, `${what}: it's a clean source`);
const made = (source, options) => { const got = build(frozen(source), options); assert.ok(got.design, JSON.stringify(got)); return got; };
const body = (rows, more) => made(drawing(rows, more)).design.body;
const isWhole = design => { const got = cleanDesign(design, { made: true }); assert.deepEqual([got.design, got.notes], [design, []]); };
const sameLook = (design, art, colors, view = 'front', what = '') => assert.deepEqual([...atRest(design, view)], [...asPainted(art, colors)], what);
const BLOB = ['.BBBBBBBB.', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', '.BBBBBBBB.'];
// At rest every square is where it was painted, in both views, and so is what was added.
const lostOf = (source, design) => ['front', 'side'].flatMap(view => (S.viewOf(source, view) ? notKept(design, view, source).map(square => [view, ...square]) : []));
const keepsAll = (source, design, what = '') => assert.deepEqual(lostOf(source, design), [], what);
const isCut = notes => notes.some(code => code === 'eyes-cut' || code === 'legs-cut');
// The body of a drawing that shows all there is of it, and of one that can't: with what isn't there, and this note.
const grows = (rows, more, what) => { const source = drawing(rows, more), { design, notes } = made(source); isWhole(design); keepsAll(source, design, what); assert.ok(!isCut(notes), what); return design.body; };
const isCutTo = (rows, more, note) => { const source = drawing(rows, more), { design, notes } = made(source); isWhole(design); assert.deepEqual(notes.filter(code => isCut([code])), [note]); return { ...design.body, lost: lostOf(source, design).map(([view, c, r]) => [view, c, r]) }; };
const COLORS = { B: '#3db4f5', L: '#8b5a2b', G: '#4caf50', A: '#808080' }, leg = (length, more) => ({ how: 'added', style: 'block', cols: [0], width: 1, length, color: '#112233', ...more });
const put = (rows, ...squares) => { const cells = rows.map(row => [...row]); for (const [c, r, text] of squares) [...text].forEach((ch, i) => { cells[r][c + i] = ch; }); return cells.map(row => row.join('')); };

// ---------- the source ----------
test('a source is taken as it is, and what it can\'t have is left out', () => {
  for (let i = 0; i < 200; i++) { const source = anySource(i); assert.ok(source); clean(frozen(source), i); }
  const source = drawing(put(BLOB, [2, 2, 'K'], [7, 2, 'K']), { eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), kind: 'floats', height: 3, firm: true, picks: { sleep: 'hover', no: ['jetpack'] } });
  const change = more => S.cleanSource({ ...structuredClone(source), ...more }), front = more => change({ front: { ...source.front, ...more } })?.front;
  for (const [field, value] of [['plan', 'player'], ['by', 2], ['by', 0], ['kind', 'wings'], ['colors', []], ['front', null]]) assert.equal(change({ [field]: value }), null, field);
  for (const art of [[], ['AAAA'], Array(4).fill('BBB'), Array(49).fill('BBBB'), Array(4).fill('B'.repeat(49)), ['BBBB', 'BBB', 'BBBB', 'BBBB'], 'BBBB', [1, 2, 3, 4]]) assert.equal(change({ front: { ...source.front, art } }), null, JSON.stringify(art));
  for (const bad of [null, 1, 'free', [], {}, { plan: 'free' }]) assert.equal(S.cleanSource(bad), null);
  assert.deepEqual(change({ more: 1 }), source);
  assert.deepEqual(front({ more: 1, eyes: { ...source.front.eyes, more: 1 } }), source.front);
  assert.deepEqual(front({ eyes: marked([8, 5, 14, 9]) }).eyes, marked([8, 5, 9, 6]), 'a box is cut to the drawing');
  assert.deepEqual(front({ eyes: marked([12, 1, 14, 2]) }).eyes, NONE, 'and one beside it goes');
  assert.deepEqual(front({ arms: { how: 'auto', boxes: [] } }).arms, { how: 'auto', boxes: [] }, 'nothing found yet is something');
  assert.equal(change({ height: 40 }).height, 2);
  assert.deepEqual(change({ picks: { walk: 'no such', sleep: 'hover', travel: ['fly', 'bed'] } }).picks, { sleep: 'hover', travel: ['fly'] });
  assert.deepEqual(change({ side: undefined }).side, { from: 'front' });
  assert.ok(!('side' in change({ faces: 'right' })));
  assert.equal(S.PAINT_LETTERS.length, S.MOST.colors);
});

// Every change an editor can make, by chance.
const CHANGES = {
  paint: (s, v, q) => S.paint(s, v, q.squares(), q.maybe(q.color())), fill: (s, v, q) => S.fill(s, v, q.one([q.square(), q.squares()]), q.maybe(q.color())),
  changeColor: (s, v, q) => S.changeColor(s, q.letter(s), q.color()), mergeColors: (s, v, q) => S.mergeColors(s, q.letter(s), q.letter(s)),
  shift: (s, v, q) => S.shift(s, v, q.whole(-3, 3), q.whole(-3, 3)), resize: (s, v, q) => S.resize(s, v, { left: q.whole(-3, 3), top: q.whole(-3, 3), right: q.whole(-3, 3), bottom: q.whole(-3, 3) }),
  flip: (s, v, q) => S.flip(s, v, q.box(), q.one(['across', 'down'])), move: (s, v, q) => S.move(s, v, q.box(), q.whole(-9, 9), q.whole(-9, 9)),
  setPart: (s, v, q) => S.setPart(s, v, q.one([...S.PARTS, 'mouth', 'head']), q.one([null, NONE, marked(q.box()), marked(q.box(), q.box()), { how: 'auto', boxes: [q.box()] }, q.box(), { cols: [1, 3], top: 0 }, { how: 'added', row: 2 }, { how: 'added', at: [q.square()] }, { how: 'added', cols: [1, 3] }])),
  setAdded: (s, v, q) => { const { art } = S.viewOf(s, v) || s.front, part = q.one(S.PARTS); return S.setPart(s, v, part, anyAdded(part, [art[0].length, art.length], Object.keys(s.colors), q)); },
  setSide: (s, v, q) => S.setSide(s, { from: q.one(['front', 'plain', 'drawn']) }), setKind: (s, v, q) => S.setKind(s, q.one(S.KINDS), q.one([undefined, 1, 5, 99])),
  setFirm: (s, v, q) => S.setFirm(s, q.one([true, false])), setFacing: (s, v, q) => S.setFacing(s, q.one([true, false, false])),
  pickMove: (s, v, q) => S.pickMove(s, ...q.one([['walk', 'scoot'], ['walk', null], ['travel', ['fly']], ['idle', []], ['sleep', 'bed'], ['no', ['lean']], ['attack', 'nothing']])),
  foundAgain: (s, v, q, was) => foundAgain(s, v, q.one([null, was])),
};
const chance = (seed, source) => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const [w, h] = [source.front.art[0].length, source.front.art.length], square = () => [whole(-1, w), whole(-1, h)];
  return { whole, one, chance: p => random() < p, square, squares: () => Array.from({ length: whole(1, 9) }, square), maybe: v => (random() < 0.2 ? null : v), color: () => one([...Object.values(source.colors), `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`]),
    letter: s => one([...Object.keys(s.colors), 'A']), box: () => { const [a, b] = [square(), square()]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; } };
};
test('every change gives a clean source and leaves the one before as it was', () => {
  const did = Object.fromEntries(Object.keys(CHANGES).map(name => [name, 0]));
  for (let i = 0; i < CHANGED; i++) {
    let source = frozen(anySource(i)), was = null;
    for (let n = 0; n < 40; n++) {
      // (Every other change moves the squares, so that parts of all kinds get over all edges.)
      const q = chance(`${i} ${n}`, source), name = q.one(n % 2 ? ['shift', 'resize', 'move', 'flip'] : Object.keys(CHANGES)), next = CHANGES[name](source, q.one(['front', 'front', 'side']), q, was);
      clean(next, `drawing ${i}, change ${n}: ${name}`);
      if (next !== source) { did[name]++; assert.notDeepEqual(next, source, `drawing ${i}, change ${n}: ${name} gives a new source for no change`); }
      [source, was] = [frozen(next), source];
    }
    assert.ok(build(source));
  }
  for (const [name, times] of Object.entries(did)) assert.ok(times > 5, `${name} did something only ${times} times`);
});
test('painting, colors and edges', () => {
  const start = S.emptySource('legs', 6, 5), one = S.paint(start, 'front', [[1, 1], [2, 1], [9, 9]], '#FF0000'), art = source => source.front.art;
  assert.deepEqual([start.front.art, S.emptySource('floats', 1, 99).front.art.length], [Array(5).fill('......'), 48]);
  assert.deepEqual([art(one)[1], one.colors], ['.AA...', { A: '#ff0000' }]);
  assert.equal(S.paint(one, 'front', [[1, 1]], '#ff0000'), one, 'the same color again is no change');
  assert.equal(S.paint(one, 'side', [[1, 1]], '#ff0000'), one, 'a side that isn\'t drawn has no squares');
  const two = S.paint(one, 'front', [[3, 1]], '#00ff00'), all = S.fill(two, 'front', [0, 0], '#0000ff');
  assert.equal(art(all).join('').replace(/[^C]/g, '').length, 27);
  assert.deepEqual([art(S.mergeColors(two, 'B', 'A'))[1], S.mergeColors(two, 'B', 'A').colors], ['.AAA..', { A: '#ff0000' }]);
  assert.deepEqual(S.changeColor(two, 'B', '#FF0000'), S.mergeColors(two, 'B', 'A'), 'a color it has already becomes that one');
  assert.equal(S.changeColor(two, 'B', '#123456').colors.B, '#123456');
  let full = S.emptySource('noLegs', 48, 48);
  for (let i = 0; i < 64; i++) full = S.paint(full, 'front', [[i % 48, i < 48 ? 0 : 1]], `#0000${i.toString(16).padStart(2, '0')}`);
  assert.deepEqual([Object.keys(full.colors).length, S.hasRoomFor(full, '#ffffff'), S.hasRoomFor(full, '#000001'), S.paint(full, 'front', [[5, 5]], '#ffffff') === full], [64, false, true, true]);
  const again = S.paint(S.paint(full, 'front', [[0, 0]], null), 'front', [[5, 5]], '#ffffff');
  assert.deepEqual([Object.keys(again.colors).length, art(again)[5][5]], [64, 'A'], 'a color nothing is painted in any more gives its letter');
});
test('marks go along with their squares', () => {
  const source = drawing(put(BLOB, [2, 2, 'K'], [7, 2, 'K']), { eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), arms: { how: 'painted', boxes: [[0, 3, 0, 4]], turn: [[1, 7]] }, mouth: [4, 4, 5, 4], head: { cols: [1, 8], top: 0 } });
  const moved = S.shift(source, 'front', -2, 1).front;
  assert.deepEqual([moved.eyes, moved.arms, moved.mouth, moved.head], [marked([0, 3, 0, 3], [5, 3, 5, 3]), NONE, [2, 5, 3, 5], { cols: [0, 6], top: 1 }]);
  const more = S.resize(source, 'front', { left: 2, top: 1 });
  assert.deepEqual([more.front.arms, more.front.art[0].length, more.front.art.length], [{ how: 'painted', boxes: [[2, 4, 2, 5]], turn: [[5, 9]] }, 12, 8]);
  assert.deepEqual(S.resize(more, 'front', { left: -2, top: -1 }), source);
  assert.equal(S.resize(source, 'front', { left: -8 }), source, 'nothing gets smaller than 4');
  const whole = [0, 0, 9, 6];
  for (const way of ['across', 'down']) assert.deepEqual(S.flip(S.flip(source, 'front', whole, way), 'front', whole, way), source);
  assert.deepEqual(S.flip(source, 'front', whole).front.arms, { how: 'painted', boxes: [[9, 3, 9, 4]], turn: [[19, 7]] });
  const eye = S.move(source, 'front', [2, 2, 2, 2], 1, 1).front;
  assert.deepEqual([eye.eyes.boxes, eye.art[2][2], eye.art[3][3]], [[[3, 3, 3, 3], [7, 2, 7, 2]], '.', 'K']);
});
test('an added part goes along at every edge, is never dropped for lying under the drawing, and holds it where there is no room', () => {
  const added = { hanging: { how: 'added', parts: [{ at: [2, 6], art: ['GG', 'GG'] }, { at: [6, 7], art: ['G', 'G', 'G'] }] }, arms: { how: 'added', row: 6, color: '#112233' } };
  const source = drawing(put(BLOB, [0, 3, 'G']), { kind: 'floats', ...added });
  assert.deepEqual([source.front.hanging, source.front.arms], [added.hanging, added.arms]);
  const lower = S.resize(source, 'front', { bottom: -2 }).front;
  assert.deepEqual([lower.art.length, lower.hanging, lower.arms], [5, added.hanging, added.arms], 'the edge below comes nearer');
  const down = S.shift(source, 'front', 0, 3).front;
  assert.deepEqual([down.hanging.parts.map(q => q.at), down.arms.row], [[[2, 9], [6, 10]], 9], 'and so do they, moved down');
  const deep = S.setPart(source, 'front', 'hanging', { how: 'added', parts: [{ at: [2, 6], art: Array(32).fill('G') }, { at: [4, 46], art: ['G'] }] });
  assert.equal(deep.front.hanging.parts.length, 2);
  const last = S.shift(deep, 'front', 0, 1);
  assert.deepEqual(last.front.hanging.parts.map(q => q.at[1]), [7, 47]);
  assert.equal(S.shift(last, 'front', 0, 1), last, 'there is no row 48: nothing moves');
  assert.equal(S.resize(deep, 'front', { top: 2 }), deep);
  const side = S.setSide(deep, { from: 'drawn' });
  assert.equal(S.shift(side, 'side', 0, 2), side);
});
test('added legs that stay keep their own drawings, from the front and from the side', () => {
  const pieces = (...letters) => letters.map(ch => [ch, ch]), legs = more => drawing(put(BLOB, [0, 3, 'DGLK']), { kind: 'legs', legs: { how: 'added', style: 'block', width: 1, length: 2, ...more } });
  const each = S.shift(legs({ cols: [0, 4, 8], art: pieces('D', 'G', 'L'), sideArt: pieces('K', 'D', 'G') }), 'front', -1, 0).front.legs;
  assert.deepEqual([each.cols, each.art, each.sideArt], [[3, 7], pieces('G', 'L'), pieces('D', 'G')]);
  // Two drawings take turns; of four legs the first goes, so the others begin with the second one.
  const turns = S.shift(legs({ cols: [0, 3, 6, 9], art: pieces('D', 'G'), sideArt: pieces('K', 'L') }), 'front', -1, 0).front.legs;
  assert.deepEqual([turns.art, turns.sideArt], [pieces('G', 'D', 'G'), pieces('L', 'K', 'L')]);
  // One for all is drawn mirrored on the right half: the third leg is still there when it's the second one.
  const one = S.shift(legs({ cols: [0, 3, 6, 8], width: 2, art: ['DG', 'DG'] }), 'front', -1, 0).front.legs;
  assert.deepEqual([one.cols, one.art], [[2, 5, 7], [['DG', 'DG'], ['GD', 'GD'], ['GD', 'GD']]]);
  assert.equal(S.shift(legs({ cols: [3, 8], art: ['D', 'D'] }), 'front', -1, 0).front.legs.art.length, 2, 'and nothing changes when they all stay');
});
test('what changes nothing gives back the very same drawing', () => {
  const eyes = marked([2, 2, 2, 2]), source = drawing(put(BLOB, [2, 2, 'K']), { kind: 'floats', height: 3, eyes, mouth: [4, 4, 5, 4], head: { cols: [1, 8], top: 0 }, side: { art: BLOB }, picks: { walk: 'scoot', travel: ['fly'], no: ['jetpack'] } });
  const right = S.setFacing(source, true), firm = S.setFirm(source, true), copy = value => structuredClone(value);
  for (const [what, before, after] of [['kind', source, S.setKind(source, 'floats', 3)], ['kind and no height', source, S.setKind(source, 'floats')], ['firm', source, S.setFirm(source, false)], ['firm already', firm, S.setFirm(firm, true)],
    ['facing', source, S.setFacing(source, false)], ['facing already', right, S.setFacing(right, true)], ['a part', source, S.setPart(source, 'front', 'eyes', copy(eyes))], ['no part', source, S.setPart(source, 'side', 'legs', { how: 'none' })],
    ['mouth', source, S.setPart(source, 'front', 'mouth', [4, 4, 5, 4])], ['no mouth', source, S.setPart(source, 'side', 'mouth', null)], ['head', source, S.setPart(source, 'front', 'head', { cols: [1, 8], top: 0 })],
    ['side', source, S.setSide(source, copy(source.side))], ['one move', source, S.pickMove(source, 'walk', 'scoot')], ['moves', source, S.pickMove(source, 'travel', ['fly'])], ['none picked', source, S.pickMove(source, 'sleep', null)],
    ['a flip of what is the same both ways', source, S.flip(source, 'side', [0, 0, 9, 6])], ['nothing moved', source, S.shift(source, 'front', 0, 0)]]) assert.equal(after, before, what);
});
test('renaming a color leaves the drawing\'s main color alone', () => {
  const source = drawing(put(BLOB, [3, 3, 'nA']), { eyes: { how: 'added', style: 'notch', at: [[2, 2]], color: '#112233', iris: '@main', glow: '@~n' } });
  const merged = S.mergeColors(source, 'n', 'A');
  assert.deepEqual([merged.front.eyes.iris, merged.front.eyes.glow], ['@main', '@~A']);
  clean(merged, 'after it');
  // (Its last letter isn't one it uses either: a color nothing is painted in gives its letter.)
  const plain = S.setPart(source, 'front', 'eyes', { how: 'added', style: 'notch', at: [[2, 2]], color: '#112233', iris: '@main' }), full = Object.fromEntries([...S.PAINT_LETTERS].map((ch, i) => [ch, `#0000${i.toString(16).padStart(2, '0')}`]));
  const rows = Array.from({ length: 8 }, (_, r) => [...S.PAINT_LETTERS].slice(r * 8, r * 8 + 8).join('').replace('n', 'A')), all = S.cleanSource({ ...plain, colors: full, front: { ...plain.front, art: rows } });
  assert.equal(S.paint(all, 'front', [[0, 0]], '#ffffff').front.art[0][0], 'n');
});
test('several fills at once are one change, of the drawing before it', () => {
  const rows = ['.BB.BB.', '.BBKBB.', '...K...', '.......'], source = drawing(rows), filled = (from, color = '#ff0000') => S.fill(source, 'front', from, color);
  assert.deepEqual(filled([[1, 0], [5, 0]]).front.art, ['.AA.AA.', '.AAKAA.', '...K...', '.......']);
  assert.deepEqual(unnamed(filled([[1, 0], [2, 1], [99, 0], [5, 1]])), unnamed(filled([[1, 0], [5, 0]])), 'twice in one area, and beside the drawing');
  assert.deepEqual(unnamed(filled([[1, 0]])), unnamed(filled([1, 0])));
  assert.equal(filled([]), source);
  assert.equal(filled([[-1, 0], [7, 7]]), source);
});
test('a mouth that was found and one that isn\'t there go along, are kept, and an older file\'s stays as it is', () => {
  const box = [4, 4, 5, 4], found = { how: 'auto', boxes: [box] }, of = mouth => drawing(put(BLOB, [4, 4, 'PP']), { mouth }), is = source => source.front.mouth;
  assert.deepEqual([of(box), of(found), of(NONE), of()].map(is), [box, found, NONE, undefined]);
  for (const wrong of [{ how: 'painted', boxes: [box] }, { how: 'auto', boxes: [] }, { how: 'auto' }, { how: 'added' }, { how: 'auto', boxes: [[90, 90, 91, 91]] }, [1, 2]]) assert.equal(is(of(wrong)), undefined, JSON.stringify(wrong));
  assert.deepEqual([box, found, NONE].map(mouth => is(S.shift(of(mouth), 'front', 1, 1))), [[5, 5, 6, 5], { how: 'auto', boxes: [[5, 5, 6, 5]] }, NONE]);
  assert.deepEqual([box, found, NONE].map(mouth => is(S.move(of(mouth), 'front', [3, 3, 6, 5], 0, 1))), [[4, 5, 5, 5], { how: 'auto', boxes: [[4, 5, 5, 5]] }, NONE]);
  assert.deepEqual([box, found, NONE].map(mouth => is(S.shift(of(mouth), 'front', 0, -5))), [undefined, undefined, NONE], 'gone with its squares');
  const said = value => is(S.setPart(of(), 'front', 'mouth', value));
  assert.deepEqual([marked(box), box, found, NONE, marked(), auto([]), null].map(said), [box, box, found, NONE, NONE, undefined, undefined]);
  assert.equal(is(S.setPart(of(box), 'front', 'mouth', auto([]))), undefined, 'nothing is known of it then');
});
test('undo and redo give the very same drawings, and share what didn\'t change', () => {
  let source = S.emptySource('legs', 48, 48);
  const history = S.createHistory(source), steps = [source];
  for (let i = 0; i < 250; i++) { source = history.push(S.paint(source, 'front', [[i % 48, i % 47]], i % 3 ? '#ff0000' : `#0000${(i % 60).toString(16).padStart(2, '0')}`)); if (source !== steps.at(-1)) steps.push(source); }
  assert.equal(history.push(source), source);
  let back = steps.length - 1;
  while (history.can().undo) assert.ok(history.undo() === steps[--back]);
  assert.equal(back, steps.length - 1 - 200, 'at most 200 steps back');
  assert.ok(history.undo() === steps[back]);
  while (history.can().redo) assert.ok(history.redo() === steps[++back]);
  assert.equal(back, steps.length - 1);
  history.undo();
  history.push(S.setFirm(history.now(), true));
  assert.deepEqual(history.can(), { undo: true, redo: false });
  const rows = new Set(steps.flatMap(step => step.front.art));
  assert.ok(steps[9].side === steps[8].side && steps[9].front.eyes === steps[8].front.eyes && rows.size < 400, `${rows.size} different rows`);
});

// ---------- the companion ----------
test('drawings by chance: always an answer, a design the check gives back, and at rest what was painted', t => {
  const problems = {}, notes = {};
  let same = 0;
  for (let i = 0; i < BUILT; i++) {
    const source = frozen(anySource(i)), got = build(source, { name: 'Any' });
    if (got.problem) { assert.ok(['empty', 'flat', 'too-big'].includes(got.problem), got.problem); problems[got.problem] = (problems[got.problem] || 0) + 1; continue; }
    for (const code of got.notes) notes[code] = (notes[code] || 0) + 1;
    try { isWhole(got.design); } catch (e) { e.message = `Drawing ${i}: ${e.message}`; throw e; }
    const again = build(JSON.parse(writeMade({ design: {}, source })).source, { name: 'Any' });
    assert.equal(writeMade(again), writeMade(got), `drawing ${i}: the same from a file, where its fields are in another order`);
    // The engine shows it as it was painted, but for arms that hang or stand elsewhere, and parts that were added.
    for (const view of ['front', 'side']) {
      const drawn = S.viewOf(source, view);
      if (!drawn || S.PARTS.some(part => drawn[part].how === 'added' || source.front[part].how === 'added') || got.notes.some(code => code.startsWith('arms-') || (view === 'side' && code.startsWith('side-')))) continue;
      same++;
      sameLook(got.design, drawn.art, source.colors, view, `drawing ${i}, ${view}`);
    }
  }
  assert.ok(same > BUILT / 3 && Object.keys(problems).length > 1);
  t.diagnostic(`${BUILT} drawings, ${same} views compared, ${JSON.stringify(problems)}, ${JSON.stringify(notes)}`);
});
test('bodies with eyes, legs and hanging parts by chance, painted, added or missing: nothing of either view is lost', t => {
  const problems = {}, notes = {};
  for (let i = 0; i < WALKERS; i++) {
    const source = frozen(anyWalker(i)), got = build(source, { name: 'Any' });
    if (got.problem) { problems[got.what] = (problems[got.what] || 0) + 1; continue; }
    for (const code of got.notes) notes[code] = (notes[code] || 0) + 1;
    isWhole(got.design);
    if (isCut(got.notes)) assert.ok(lostOf(source, got.design).length, `walker ${i}: something isn't there, as it says`); else keepsAll(source, got.design, `walker ${i}`);
  }
  assert.ok(notes['legs-part'] > WALKERS / 20 && notes['side-legs'] && notes['no-legs'] && notes['legs-cut'], JSON.stringify(notes));
  t.diagnostic(`${WALKERS} bodies, ${JSON.stringify(problems)}, ${JSON.stringify(notes)}`);
});
test('the real engine wears, turns and squashes drawings by chance without an error', () => {
  for (let i = 0, used = 0; used < USED; i++) { const { design } = build(i % 2 ? anyWalker(i) : anySource(i)); if (design) { used++; try { wearAll(design, { quick: !MANY }); } catch (e) { assert.fail(`drawing ${i}: ${e.stack}`); } } }
});
for (const name of PROOFS) test(`${name}: a whole drawing, as it was painted, in every pose`, () => {
  const source = read(name), { design, notes } = made(source, { name });
  clean(source, name);
  assert.deepEqual(notes, []);
  isWhole(design);
  sameLook(design, source.front.art, source.colors);
  wearAll(design);
});

const RULES = {
  'too little, too flat, too big': () => {
    const problem = (rows, more) => build(drawing(rows, more));
    assert.deepEqual(problem(['....', '.B..', '.BB.', '....']), { problem: 'empty' });
    assert.deepEqual(problem(['....', 'BBBB', '....', '....']), { problem: 'flat' });
    assert.deepEqual(problem(['.B..', '.B..', '.B..', '.B..']), { problem: 'flat' });
    assert.deepEqual(problem([...BLOB, 'BBBBBBBBB.'], { kind: 'legs', legs: marked([0, 7, 9, 7]) }), { problem: 'too-big', what: 'legs' });
    assert.deepEqual(problem(BLOB.map(row => `AAAAAAA${row}`), { arms: marked([0, 0, 6, 6]) }), { problem: 'too-big', what: 'arms' });
    assert.deepEqual(problem([...BLOB, ...BLOB].map(row => row + row).concat(Array(2).fill('G'.repeat(20))), { hanging: marked([0, 14, 19, 15]) }), { problem: 'too-big', what: 'hanging' });
  },
  'a square in two boxes is the eye\'s, then the arm\'s, the leg\'s, the hanging part\'s': () => {
    const { front } = made(drawing([...BLOB, 'LL......LL', 'LL......LL'], { kind: 'legs', eyes: marked([0, 3, 1, 3]), arms: marked([0, 2, 1, 5], [8, 2, 9, 7]), legs: marked([0, 7, 1, 8], [8, 7, 9, 8]), hanging: marked([0, 8, 4, 8]) })).parts;
    assert.deepEqual([front.eyes, front.arms, front.legs, front.hanging], [[[0, 3, 1, 3]], [[0, 2, 1, 5], [8, 2, 9, 7]], [[0, 7, 1, 8], [8, 8, 9, 8]], []]);
  },
  'what an arm lay over gets the color around it, and empty edges go': () => {
    const rows = put(['..........', ...BLOB], [2, 3, 'AA'], [2, 4, 'AA'], [6, 4, 'DD']), { design, notes } = made(drawing(rows, { arms: marked([2, 3, 3, 4]) }));
    assert.deepEqual(design.body.art, put(BLOB, [6, 3, 'DD']));
    assert.deepEqual([notes, design.body.arms.row, design.body.arms.at], [['arms-out'], 2, undefined]);
  },
  'that an arm lies over the body is said only where that changes what is seen': () => {
    // Its hips go out under its arms, and the frames go down over them.
    const hips = ch => ['....BBBB....', '....BBBB....', '..AABBBBAA..', '..AABBBBAA..', `.B${ch}${ch}BBBB${ch}${ch}B.`, '.BBBBBBBBBB.'], said = ch => made(drawing(hips(ch), { arms: marked([2, 2, 3, 4], [8, 2, 9, 4]) }));
    const same = said('B'), other = said('A');
    assert.deepEqual([same.notes, other.notes], [[], ['arms-out']]);
    assert.deepEqual([same, other].map(({ design }) => [design.body.art.at(-2), design.body.arms.row]), [['BBBBBBBBBB', 2], ['BBBBBBBBBB', 2]], 'only what is said is different');
    sameLook(same.design, hips('B'), COLORS);
  },
  'legs hang under the lowest row, all as wide and long, as they were painted': () => {
    const legs = [...BLOB, '.LL....GG.', '.LL.....G.', '.L........'], b = body(legs, { kind: 'legs', legs: marked([1, 6, 2, 9], [7, 7, 8, 8]) });
    assert.deepEqual([b.art, b.legs], [BLOB, { style: 'block', cols: [1, 7], width: 2, length: 3, art: [['LL', 'LL', 'L.'], ['GG', '.G', '..']] }]);
    const pair = body([...BLOB, '.LD....DL.'], { kind: 'legs', legs: marked([1, 7, 2, 7], [7, 7, 8, 7]) });
    assert.deepEqual(pair.legs.art, ['LD'], 'one drawing when the other is its mirror image');
    const thin = body([...BLOB, '.L......L.'], { kind: 'legs', legs: marked([1, 7, 1, 7], [8, 7, 8, 7]) });
    assert.deepEqual(thin.legs, { cols: [1, 8], color: '#8b5a2b' });
  },
  'without legs it moves like one without, and its kind stays': () => {
    const source = drawing(BLOB, { kind: 'legs' }), { design, notes } = made(source);
    assert.deepEqual([notes, design.body.legs, design.moves, source.kind], [['no-legs'], { style: 'none', length: 0 }, MADE_DEFAULTS.noLegs, 'legs']);
    assert.deepEqual(made(drawing(BLOB, { kind: 'legs', legs: marked([2, 4, 3, 5]) })).notes, ['legs-short', 'no-legs']);
  },
  'one that floats is as high as it was said': () => {
    const { design } = made(drawing(BLOB, { kind: 'floats', height: 5 }));
    assert.deepEqual([design.body.legs, design.moves.walk], [{ style: 'none', length: 5 }, 'none']);
    assert.ok(!MADE_MOVES[made(drawing(BLOB, { kind: 'floats', picks: { travel: ['driftdown', 'fly'] } })).design.moves.travel[0]].down);
  },
  'arms: thin ones, blocks, sideways ones, one alone, different ones': () => {
    const wide = BLOB.map(row => `...${row}...`), arms = (squares, boxes) => { const got = made(drawing(put(wide, ...squares), { arms: marked(...boxes) })); return { ...got.design.body.arms, notes: got.notes }; };
    assert.deepEqual(arms([[1, 3, 'AA'], [13, 3, 'AA']], [[1, 3, 2, 3], [13, 3, 14, 3]]), { row: 3, color: '#808080', notes: [] });
    assert.deepEqual(arms([[1, 2, 'AB'], [1, 3, 'AA'], [13, 2, 'BA'], [13, 3, 'AA']], [[1, 2, 2, 3], [13, 2, 14, 3]]), { style: 'block', row: 2, width: 2, length: 2, art: ['BA', 'AA'], notes: [] });
    assert.deepEqual(arms([[0, 2, 'KAA'], [13, 2, 'AAK']], [[0, 2, 2, 2], [13, 2, 15, 2]]), { style: 'block', row: 2, width: 1, length: 3, rest: 'hold', art: ['A', 'A', 'K'], notes: [] });
    assert.deepEqual(arms([[13, 2, 'A'], [13, 3, 'A']], [[13, 2, 13, 3]]), { style: 'block', row: 2, width: 1, length: 2, art: ['A', 'A'], only: 'right', notes: [] });
    assert.deepEqual(arms([[2, 1, 'A'], [13, 3, 'A']], [[2, 1, 2, 1], [13, 3, 13, 3]]), { style: 'block', row: 1, width: 1, length: 1, art: ['A'], right: { row: 3 }, notes: [] });
  },
  'an arm turns at the dot': () => {
    const rows = put(BLOB.map(row => `..${row}..`), [0, 2, 'AA'], [0, 3, 'AA'], [0, 4, 'AA'], [12, 2, 'AA'], [12, 3, 'AA'], [12, 4, 'AA']), boxes = [[0, 2, 1, 4], [12, 2, 13, 4]];
    const source = drawing(rows, { arms: { how: 'painted', boxes, turn: [[4, 4], [24, 4]] } }), { design, parts, notes } = made(source), { width, row, at } = design.body.arms;
    assert.deepEqual([parts.front.turn, notes], [[[4, 4], [24, 4]], []]);
    // The engine turns it at the middle of the square at its top, which is `width` wide.
    assert.deepEqual([10 - at + width / 2, row + width / 2], [24 / 2 - 2, 4 / 2], 'in squares of the body, which begins at column 2');
    sameLook(design, rows, source.colors);
  },
  'hanging parts lie inside their drawing and swing less when they\'re wide': () => {
    const source = drawing([...BLOB, 'GG..GGGGGG', 'GG..GGGGGG'], { kind: 'floats', hanging: marked([0, 7, 1, 8], [4, 7, 9, 8]) }), { design } = made(source);
    assert.deepEqual(design.body.hanging, { parts: [{ at: [0, 7], art: ['GG', 'GG'] }, { at: [4, 7], art: Array(2).fill('GGGGGG') }] });
    assert.equal(design.body.art.length, 9);
    const wide = body([...BLOB, ...BLOB].map(row => row + row).concat(Array(2).fill(`..${'G'.repeat(16)}..`)), { kind: 'floats', hanging: marked([2, 14, 17, 15]) });
    assert.equal(wide.hanging.turn, 7);
    assert.deepEqual(made(drawing(put(BLOB, [4, 3, 'GG']), { hanging: marked([4, 3, 5, 3]) })).notes, ['hanging-in']);
    const aside = [...BLOB, ...BLOB].map(row => row + row).concat(Array(2).fill(`..${'G'.repeat(16)}..`)), only = body(BLOB, { kind: 'floats', side: { art: aside, hanging: marked([2, 14, 17, 15]) } });
    assert.deepEqual([only.hanging, only.side.hanging.parts.length], [{ parts: [], turn: 7 }, 1], 'also when only the side view has them');
  },
  'eyes like the engine\'s own become those': () => {
    const eyes = (cells, more = {}) => { const [w, h] = [cells[0][0].length, cells[0].length], rows = put(BLOB, ...cells[0].map((row, r) => [2, 1 + r, row]), ...cells[1].map((row, r) => [6, 1 + r, row])); return made(drawing(rows, { eyes: { ...marked([2, 1, 1 + w, h], [6, 1, 5 + w, h]), ...more } })); };
    const style = (...cells) => { const { style: s, color, white, iris, w, h, at } = eyes(cells).design.body.eyes; return [s, color ?? iris, white, w, h, at]; };
    const at = [[2, 1], [6, 1]], K = '#1b2a40', W = '#ffffff';
    assert.deepEqual(style(['K'], ['K']), ['notch', K, undefined, undefined, undefined, at]);
    assert.deepEqual(style(['WK', 'KK', 'KK'], ['WK', 'KK', 'KK']), ['bead', K, W, undefined, undefined, at]);
    assert.deepEqual(style(['WW', 'WK'], ['WW', 'KW']), ['pupil', K, W, undefined, undefined, at]);
    assert.deepEqual(style(['WK'], ['KW']), ['block', K, W, undefined, undefined, at]);
    assert.equal(style(['WK'], ['WK'])[0], 'none', 'both looking one way aren\'t one of them');
    const kept = eyes([['K'], ['K']], { keep: true });
    assert.deepEqual([kept.design.body.eyes.style, kept.notes], ['none', []], 'and one can say that they stay as painted');
  },
  'an eye at the drawing\'s edge looks around like any other, and shows where it was painted': () => {
    for (const c of [0, 1, 8, 9]) {
      const rows = put(BLOB, [c, 2, 'K']), { design } = made(drawing(rows, { eyes: marked([c, 2, c, 2]) }));
      assert.equal(design.body.eyes.style, 'notch', `column ${c}`);
      sameLook(design, rows, drawing(rows).colors, 'front', `column ${c}`);
    }
  },
  'painted eyes shut to a line, look aside, and never shut to nothing': () => {
    const tall = body(put(BLOB, [2, 1, 'PK'], [2, 2, 'KP'], [2, 3, 'KK'], [6, 1, 'PK'], [6, 2, 'KP'], [6, 3, 'KK']), { eyes: marked([2, 1, 3, 3], [6, 1, 7, 3]) }), { closed } = tall.eyes, shut = tall.art.map(row => [...row].map(ch => closed[ch] ?? ch).join(''));
    assert.deepEqual(shut, put(BLOB, [2, 2, 'KK'], [6, 2, 'KK']));
    const both = body(put(BLOB, [2, 1, 'WK'], [6, 1, 'WK']), { eyes: marked([2, 1, 3, 1], [6, 1, 7, 1]) }), look = both.art[1].slice(2, 4), { gaze } = both.eyes;
    assert.deepEqual([[...look].map(ch => both.palette[gaze.left[ch]]), gaze.right], [['#1b2a40', '#ffffff'], undefined], 'dark on the right: it can look left');
    for (const letter of [...Object.values(closed), ...Object.values(both.eyes.closed)]) assert.match(tall.palette[letter] ?? both.palette[letter], /^#[0-9a-f]{6}$/);
    const alone = body(['BBBB', 'BBBB', '....', 'KKK.', 'KPK.'], { eyes: marked([0, 3, 2, 4]) });
    assert.equal(alone.eyes.style, 'none');
    for (const ch of Object.values(alone.eyes.closed)) assert.ok(alone.palette[ch]);
  },
  'a drawing that is all eye shuts it in its main color': () => {
    const { eyes, art, palette } = body(['KKKK', 'KWWK', 'KWWK', 'KKKK'], { eyes: marked([0, 0, 3, 3]) }), shut = art.map(row => [...row].map(ch => palette[eyes.closed?.[ch] ?? ch]));
    assert.deepEqual(shut, Array(4).fill(Array(4).fill('#1b2a40')));
    const { side, eyes: own } = body(put(BLOB, [2, 2, 'K']), { eyes: marked([2, 2, 2, 2]), side: { art: ['.WK.', '.KK.', '.KK.', '....'], eyes: marked([1, 0, 2, 2]) } });
    assert.ok(side.art.every(row => row.length === 4) && side.art.join('').match(/[^.]/g).length >= 4, `there is something left under its eyes from the side (${own.style})`);
  },
  'an eye across the whole face fits on its narrower side': () => {
    const { side } = body(put(BLOB, [0, 2, 'KWKWKKWKWK'], [0, 3, 'WKKKWWKKKW']), { eyes: marked([0, 2, 9, 3]) });
    assert.deepEqual([...new Set(side.art.map(row => row.length))], [9]);
    for (const [c] of side.eyes) assert.ok(c >= 0 && c < 9);
  },
  'eyes with too many colors stay open': () => {
    const rows = Array.from({ length: 12 }, (_, r) => Array.from({ length: 12 }, (_, c) => (r < 8 && c < 8 ? S.PAINT_LETTERS[r * 8 + c] : 'A')).join(''));
    const colors = Object.fromEntries([...S.PAINT_LETTERS].map((ch, i) => [ch, `#${(i * 4).toString(16).padStart(2, '0')}8040`])), { design, notes } = made(drawing(rows, { colors, eyes: marked([0, 0, 7, 3], [0, 4, 7, 7]), side: { art: rows.map(row => [...row].reverse().join('')), eyes: marked([4, 0, 11, 7]) } }));
    assert.deepEqual([notes.includes('eyes-open'), design.body.eyes.closed], [true, undefined]);
    assert.deepEqual(design.body.art, rows);
  },
  'the side made from the front is narrower, its eyes nearer to its front': () => {
    const source = drawing(put([...BLOB, '.LL....LL.'], [2, 2, 'K'], [7, 2, 'K'], [4, 4, 'PP']), { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([1, 7, 2, 7], [7, 7, 8, 7]), mouth: [4, 4, 5, 4] });
    const { side } = made(source).design.body;
    assert.deepEqual([side.art[0].length, side.eyes, side.legs, side.art[4]], [9, [[3, 2], [7, 2]], [1, 6], 'BBBBBPPBB']);
    const plain = made(S.setSide(source, { from: 'plain' })).design.body.side;
    assert.deepEqual([plain.art, plain.eyes, plain.legs], [BLOB, undefined, [1, 7]]);
  },
  'a mouth is between the eyes on the side made from the front, whoever found it, and moves know where it is': () => {
    const face = put([...BLOB, '.LL....LL.'], [2, 2, 'K'], [7, 2, 'K'], [4, 4, 'PP']), of = mouth => drawing(face, { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([1, 7, 2, 7], [7, 7, 8, 7]), mouth });
    const mouth = [4, 4, 5, 4], own = made(of(mouth)).design.body, auto = made(of({ how: 'auto', boxes: [mouth] })).design.body;
    assert.deepEqual(auto, own);
    assert.deepEqual([own.mouths, own.side.mouths], [[[4.5, 4]], [[5.5, 4]]]);
    for (const known of [undefined, NONE]) { const { body } = made(of(known)).design; assert.deepEqual([body.mouths, body.side.mouths, body.art], [undefined, undefined, own.art], 'the front stays the same'); }
    const plain = made(S.setSide(of(mouth), { from: 'plain' })).design.body;
    assert.deepEqual([plain.mouths, plain.side.mouths], [[[4.5, 4]], undefined]);
    // One that is all of the body leaves nothing without the face: that is said, its front is seen then, and there is no such side to go on with.
    const all = drawing(BLOB, { mouth: [0, 0, 9, 6], side: { from: 'plain' } }), gone = build(all);
    assert.deepEqual([gone.notes, cleanDesign(gone.design).design.body.side, sideToPaint(all)], [['side-gone'], undefined, null]);
    assert.ok(!made(S.setSide(all, { from: 'front' })).notes.includes('side-gone'));
    // On a side that is colored by hand it's where it was, and stays there by itself.
    const drawn = S.setSide(of(mouth), { from: 'drawn', ...sideToPaint(of(mouth)) }), [c0, r0, c1, r1] = drawn.side.mouth;
    assert.deepEqual([drawn.side.art[r0].slice(c0, c1 + 1).replace(/./g, ch => (drawn.colors[ch] === drawn.colors.P ? 'P' : ch)), r1 - r0, made(drawn).design.body.side.mouths], ['PP', 0, own.side.mouths]);
    assert.deepEqual(sideToPaint(of(NONE)).mouth, NONE);
    const moved = S.setPart(drawn, 'side', 'mouth', [c0 - 1, r0, c1, r1 + 1]);
    assert.deepEqual([made(moved).design.body.mouths, moved.front], [own.mouths, drawn.front]);
  },
  'side legs made from the front never share a column': () => {
    for (let w = 4; w <= 24; w++) for (let n = 1; n <= 6; n++) for (const width of [1, 2, 3]) {
      if (n * (width + 1) > w + 1) continue;
      const feet = [...'.'.repeat(w)], boxes = Array.from({ length: n }, (_, i) => { const c = n === 1 ? 0 : Math.round(i * (w - width) / (n - 1)); feet.fill('L', c, c + width); return [c, 4, c + width - 1, 4]; });
      const { side } = body([...Array(4).fill('B'.repeat(w)), feet.join('')], { kind: 'legs', legs: marked(...boxes) }), cols = side.legs;
      assert.ok(cols.length >= 1 && cols[0] >= 0 && cols.at(-1) + width <= side.art[0].length && cols.every((c, i) => !i || c >= cols[i - 1] + width), `${w} wide, ${n} legs of ${width}: ${cols}`);
    }
  },
  'a side drawn by hand has its own parts': () => {
    const rows = [...BLOB, '.LL....LL.'], side = ['..BBBB', '.BBBKB', 'TBBBBB', '.BBBBB', '..L.L.'];
    const { design, notes, parts } = made(drawing(put(rows, [2, 2, 'K'], [7, 2, 'K']), { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([1, 7, 2, 7], [7, 7, 8, 7]), side: { art: side, eyes: marked([4, 1, 4, 1]), legs: marked([2, 4, 2, 4], [4, 4, 4, 4]) } }));
    assert.deepEqual([design.body.side.art, design.body.side.eyes, design.body.side.legs, notes], [['..BBBB', '.BBBBB', 'TBBBBB', '.BBBBB'], [[4, 1]], [2, 4], []]);
    assert.deepEqual([design.body.legs.sideArt, parts.side.eyes], [['L.'], [[4, 1, 4, 1]]]);
    const only = made(drawing(BLOB, { kind: 'legs', side: { art: side, legs: marked([2, 4, 2, 4], [4, 4, 4, 4]), arms: marked([0, 2, 0, 2]) } }));
    assert.deepEqual([only.design.body.side.art, only.notes], [side, ['side-only', 'no-legs']], 'limbs that only it has stay part of it');
    const hung = made(drawing([...BLOB, '.GG.......'], { hanging: marked([1, 7, 2, 7]), side: { art: BLOB } })).design.body.side.hanging;
    assert.deepEqual(hung, { parts: [] }, 'and without hanging parts of its own it has none');
  },
  'legs longer in one view than in the other: the rows both have move, the rest stays on the body': () => {
    const legs = (...long) => [...BLOB, ...Array.from({ length: Math.max(...long) }, (_, r) => [...'..........'].map((ch, c) => (c === 1 && r < long[0] ? (r % 2 ? 'D' : 'L') : c === 7 && r < long[1] ? 'G' : ch)).join(''))];
    const both = (front, side, more) => { const source = drawing(legs(...front), { kind: 'legs', legs: marked([1, 7, 1, 40], [7, 7, 7, 40]), side: { art: legs(...side), legs: marked([1, 7, 1, 40], [7, 7, 7, 40]) }, ...more }), got = made(source); keepsAll(source, got.design, `${front} and ${side}`); return { ...got, ...got.design.body }; };
    const longer = both([2, 2], [5, 5]);
    assert.deepEqual([longer.notes, longer.legs.length, longer.art, longer.side.art], [['legs-part'], 2, BLOB, [...BLOB, '.L.....G..', '.D.....G..', '.L.....G..']]);
    const shorter = both([5, 5], [2, 2]);
    assert.deepEqual([shorter.notes, shorter.legs.length, shorter.art.length, shorter.side.art], [['legs-part'], 2, 10, BLOB]);
    // One that ends higher up than the rows that move is all body, and one that ends in them has less to move.
    const uneven = both([6, 2], [3, 1]);
    assert.deepEqual([uneven.legs.length, uneven.art.slice(7), uneven.side.art, uneven.notes], [3, ['.L.....G..', '.D.....G..', '.L........'], BLOB, ['legs-part']]);
    assert.deepEqual([both([3, 1], [3, 3]).notes, both([3, 3], [3, 3]).notes], [[], []], 'as long in both, it says nothing');
    // A row that's empty in all legs stays one, also where the cut is.
    const gap = [...BLOB, '.L.....L..', '..........', '.L.....L..'], open = drawing(gap, { kind: 'legs', legs: marked([1, 7, 1, 9], [7, 7, 7, 9]), side: { art: legs(1, 1), legs: marked([1, 7, 1, 7], [7, 7, 7, 7]) } });
    keepsAll(open, made(open).design, 'a gap');
    // At most 16 rows can move. Longer ones in one view only are no problem: the rest of them stays on the body.
    for (const [front, side] of [[[17, 17], [2, 2]], [[2, 2], [17, 17]]]) { const { notes, legs } = both(front, side); assert.deepEqual([legs.length, notes], [2, ['legs-part']]); }
    assert.deepEqual(build(drawing(legs(17, 17), { kind: 'legs', legs: marked([1, 7, 1, 40], [7, 7, 7, 40]), side: { art: legs(17, 17), legs: marked([1, 7, 1, 40], [7, 7, 7, 40]) } })), { problem: 'too-big', what: 'legs' });
  },
  'legs added in one view and painted in the other: both are there, and the note is true': () => {
    const rows = [...BLOB, '.LL....G..', '.LL....G..', '.LL.......'], legs = marked([1, 7, 2, 9], [7, 7, 7, 8]), added = { how: 'added', style: 'block', cols: [1, 6], width: 2, length: 2, color: '#112233', foot: '#445566' };
    const squares = (design, view) => [...atRest(design, view).values()], count = (list, color) => list.filter(c => c === color).length;
    for (const front of [true, false]) {
      const [a, b] = [{ art: BLOB, legs: added }, { art: rows, legs }], source = front ? drawing(BLOB, { kind: 'legs', legs: added, side: b }) : drawing(rows, { kind: 'legs', legs, side: a }), { design, notes } = made(source), view = front ? 'front' : 'side', { parts } = made(source);
      keepsAll(source, design, view);
      assert.deepEqual([count(squares(design, view), '#112233'), count(squares(design, view), '#445566'), design.body.legs.length, notes], [4, 4, 2, ['legs-part']]);
      assert.deepEqual([parts[view].legs, parts[front ? 'side' : 'front'].legs.length], [[], 2], 'what was added isn\'t found in the drawing');
    }
    // Added in both, but not the same: each view shows its own. The same but for their columns: the engine's own.
    const other = { ...added, length: 4, color: '#665544' }, two = drawing(BLOB, { kind: 'legs', legs: added, side: { art: BLOB, legs: other } }), got = made(two);
    assert.deepEqual([count(squares(got.design, 'front'), '#112233'), count(squares(got.design, 'side'), '#665544'), got.notes], [4, 12, ['legs-part']]);
    const same = made(drawing(BLOB, { kind: 'legs', legs: added, side: { art: BLOB, legs: { ...added, cols: [3] } } }));
    assert.deepEqual([same.design.body.legs, same.design.body.side.legs, same.notes], [{ style: 'block', cols: [1, 6], width: 2, length: 2, color: '#112233', foot: '#445566' }, [3], []]);
    // None known on one side: from the side it has the front's, and none in front leaves the side's in its body.
    assert.deepEqual(made(drawing(BLOB, { kind: 'legs', legs: added, side: { art: BLOB, legs: auto() } })).notes, ['side-legs']);
    const only = made(drawing(BLOB, { kind: 'legs', side: { art: BLOB, legs: added } }));
    assert.deepEqual([only.notes, count(squares(only.design, 'side'), '#112233')], [['no-legs'], 4]);
  },
  'where a person said that it has none there, the side has none': () => {
    const legs = marked([1, 4, 1, 5], [7, 4, 7, 5]), rows = [...BLOB.slice(0, 4), '.L.....L..', '.L.....L..'], added = { how: 'added', cols: [1, 7], length: 2, color: '#112233' };
    const wide = BLOB.map(row => `..${row}..`), arms = marked([0, 1, 1, 4], [12, 1, 13, 4]), armed = put(wide, ...[1, 2, 3, 4].flatMap(r => [[0, r, 'AA'], [12, r, 'AA']])), ready = { how: 'added', style: 'block', row: 1, width: 2, length: 3, color: '#112233', hand: '#112233' };
    const seen = (source, view = 'side') => { const { design, notes } = made(source); return { squares: [...atRest(design, view).values()], notes }; };
    const body = art => [...art.join('')].filter(ch => ch !== '.').length;
    for (const front of [{ art: rows, legs }, { art: BLOB, legs: added }]) {
      const none = seen(drawing(front.art, { kind: 'legs', legs: front.legs, side: { art: BLOB } })), some = seen(drawing(front.art, { kind: 'legs', legs: front.legs, side: { art: BLOB, legs: auto() } }));
      assert.deepEqual([none.squares.length, none.notes], [body(BLOB), []], 'no leg is there');
      assert.ok(some.squares.length > body(BLOB) && some.notes.includes('side-legs'), 'nothing said: the front’s');
    }
    for (const front of [{ art: armed, arms }, { art: BLOB, arms: ready }]) {
      const none = seen(drawing(front.art, { arms: front.arms, side: { art: BLOB } })), some = seen(drawing(front.art, { arms: front.arms, side: { art: BLOB, arms: auto() } })), shown = squares => squares.filter(color => color !== '#3db4f5').length;
      const plain = shown([...atRest(made(drawing(BLOB)).design, 'side').values()]);
      assert.deepEqual([shown(none.squares), none.notes.includes('side-arms')], [plain, false], 'no arm is there');
      assert.ok(shown(some.squares) > plain && some.notes.includes('side-arms'), 'nothing said: the front’s');
    }
  },
  'an arm added in both views is where each view has it': () => {
    const arms = { how: 'added', style: 'block', row: 1, width: 2, length: 2, color: '#112233', hand: '#112233' }, at = (row, col) => made(drawing(BLOB, { arms, side: { art: BLOB, arms: { ...arms, row, at: col } } })).design.body.side;
    const middle = at(1, 0), moved = at(3, 2);
    assert.deepEqual([moved.armRow - (middle.armRow ?? 1), moved.armCol - middle.armCol], [2, 2]);
  },
  'eyes added in one view and painted in the other: both are there, and all of them shut': () => {
    const rows = put(BLOB, [2, 2, 'KP'], [6, 2, 'KP']), eyes = marked([2, 2, 3, 2], [6, 2, 7, 2]);
    for (const style of ['pupil', 'block', 'bead', 'notch']) for (const front of [true, false]) {
      const added = { how: 'added', style, at: [[1, 1], [7, 1]], color: '#112233', white: '#eeeeee' }, source = front ? drawing(BLOB, { eyes: added, side: { art: rows, eyes } }) : drawing(rows, { eyes, side: { art: BLOB, eyes: added } }), { design, parts } = made(source), view = front ? 'front' : 'side';
      keepsAll(source, design, `${style}, added in the ${view}`);
      assert.deepEqual([parts[view].eyes, parts[front ? 'side' : 'front'].eyes], [[], [[2, 2, 3, 2], [6, 2, 7, 2]]]);
      const { closed } = design.body.eyes, art = front ? design.body.art : design.body.side.art;
      assert.ok([...art.join('')].filter(ch => closed[ch]).length >= 2, `${style}: they blink`);
      // Shut, no more of an eye is left than a line of it.
      const shut = new Set(art.flatMap((row, r) => ([...row].some(ch => closed[ch] && design.body.palette[closed[ch]] !== '#3db4f5') ? [r] : [])));
      assert.ok(shut.size <= 1, `${style}: ${[...shut]}`);
    }
    // None in front, added at the side.
    const aside = drawing(BLOB, { side: { art: BLOB, eyes: { how: 'added', at: [[7, 2]], color: '#112233' } } });
    keepsAll(aside, made(aside).design, 'only at the side');
    assert.equal(made(drawing(BLOB, { eyes: { how: 'added', at: [[7, 2]] }, side: { art: BLOB } })).design.body.side.eyes, undefined, 'none marked at the side is none');
  },
  // An added part is painted into its drawing where the other view has another kind. The drawing grows by what it needs.
  'an added eye on the last row has its lower rows, up to the largest drawing': () => {
    const eyes = (style, at, more) => ({ how: 'added', style, at, color: '#112233', white: '#eeeeee', ...more }), block = eyes('block', [[1, 1]]), square = Array(4).fill('BBBB'), low = [...square, '....', '....'];
    for (const [style, more, rows] of [['pupil', {}, 1], ['bead', { h: 6 }, 5], ['bead', { h: 3 }, 2]]) for (const kind of ['noLegs', 'floats']) {
      const front = grows(low, { kind, eyes: eyes(style, [[1, 5]], more), side: { art: square, eyes: block } }, `${style}, under it`), side = grows(square, { kind, eyes: block, side: { art: square, eyes: eyes(style, [[1, 3]], more) } }, `${style}, on it`);
      assert.deepEqual([front.art.length, side.side.art.length], [6 + rows, 4 + rows]);
    }
    const high = [...Array(20).fill('....'), ...Array(28).fill('BBBB')], tall = Array(48).fill('BBBB'), last = more => ({ colors: COLORS, eyes: eyes('pupil', [[1, 47]]), side: { art: square, eyes: block }, ...more });
    assert.equal(grows(high, last(), 'empty rows over it').art.length, 29);
    const cut = isCutTo(tall, last(), 'eyes-cut');
    assert.deepEqual([cut.art.length, cut.lost], [48, [['front', 1, 48], ['front', 2, 48]]]);
  },
  'an added leg in the last column has all its columns, up to the largest drawing': () => {
    // It stands out at its side where the drawing has as many columns as there may be.
    const square = Array(4).fill('BBBB'), short = { art: [...square, 'L...'], legs: marked([0, 4, 0, 4]) }, painted = { art: [...short.art, 'L...'], legs: marked([0, 4, 0, 5]) };
    for (const w of [4, 47, 48]) for (const width of [2, 8]) for (const cols of [[w - 1], [0, w - 1], [w - 2, w - 1]]) {   // (the last: of one only what the other doesn't cover)
      const rows = Array(4).fill('B'.repeat(w)), added = leg(2, { cols, width });
      grows(rows, { kind: 'legs', legs: added, side: painted }, `${w} columns, a leg of ${width}`);
      grows(painted.art, { kind: 'legs', legs: painted.legs, side: { art: rows, legs: added } }, `${w} columns from the side, a leg of ${width}`);
    }
    // What stays on the body of longer legs doesn't: it has room as long as the drawing has empty columns.
    const inner = Array(4).fill(`${'.'.repeat(10)}${'B'.repeat(38)}`), wide = Array(4).fill('B'.repeat(48)), more = { kind: 'legs', legs: leg(3, { cols: [47], width: 2 }), side: short };
    grows(inner, more, 'empty columns');
    const cut = isCutTo(wide, more, 'legs-cut');
    assert.deepEqual([cut.art.length, cut.lost], [6, [['front', 48, 0], ['front', 48, 1]]]);
  },
  'one with a part that hangs down to the last row and longer legs in that view has a design': () => {
    // Under that part there is no room for the rows of the longer legs that stay on the body.
    const square = Array(4).fill('BBBB'), hanging = { how: 'added', parts: [{ at: [2, 47], art: ['G'] }] }, painted = { art: [...square, 'L...'], legs: marked([0, 4, 0, 4]) };
    for (const other of [{ art: square, legs: leg(1) }, painted]) {
      const side = isCutTo(other.art, { colors: COLORS, kind: 'legs', legs: other.legs, side: { art: square, legs: leg(2), hanging } }, 'legs-cut');
      assert.deepEqual([side.legs.length ?? 1, side.side.art.length, side.lost.length], [1, 48, 1]);
      isCutTo(square, { colors: COLORS, kind: 'legs', legs: leg(5), hanging, side: other }, 'legs-cut');
    }
    const high = [...Array(20).fill('....'), ...Array(28).fill('BBBB')];
    grows(high, { kind: 'legs', legs: leg(16), side: painted }, 'empty rows over it');
    // An arm that turns at its corner takes three rows more, up to the drawing's first one: then there are none left.
    const arm = [...Array(3).fill('.......'), ...Array(3).fill('BBBBAAA'), ...Array(3).fill('BBBB...')], armed = turn => made(drawing(arm, { colors: COLORS, kind: 'legs', arms: { how: 'painted', boxes: [[4, 3, 6, 5]], turn: [turn] }, legs: leg(3), hanging, side: { art: square, legs: leg(1) } })).notes.filter(code => code.startsWith('legs-'));
    assert.deepEqual([armed(null), armed([8, 6])], [['legs-part'], ['legs-part', 'legs-cut']]);
  },
  'a part looks the same painted in as before, also in the drawing\'s main color': () => {
    const G = BLOB.map(row => row.replaceAll('B', 'G')), notch = more => ({ how: 'added', style: 'notch', at: [[2, 2]], color: '#112233', ...more }), blue = '#3db4f5', shade = '#308cbf';
    const eyeOf = (source, view) => { const { design } = made(source); isWhole(design); keepsAll(source, design); return atRest(design, view); };
    for (const [iris, color] of [['@main', blue], ['@~main', shade], ['@K', '#1b2a40'], ['@~K', '#152132']]) {
      const colors = { B: blue, G: '#4caf50', K: '#1b2a40' }, side = { art: G, eyes: notch({ iris }) }, before = eyeOf(drawing(BLOB, { colors, eyes: notch(), side }), 'side');
      assert.equal(before.get('2,2'), color);
      // The front gets another kind of eye, painted or added, or one lower than the body.
      const others = { 'another kind': [BLOB, { how: 'added', at: [[2, 2]], color: '#112233' }], painted: [put(BLOB, [2, 2, 'KG'], [2, 3, 'GK']), marked([2, 2, 3, 3])], 'a notch that glows': [BLOB, notch({ glow: '#ffee00' })], 'none': [BLOB, NONE] };
      for (const [what, [rows, eyes]] of Object.entries(others)) assert.deepEqual(eyeOf(drawing(rows, { colors, eyes, side }), 'side'), before, `${iris}: ${what}`);
      const front = drawing(BLOB, { colors, eyes: notch({ iris }), side: { art: G, eyes: notch({ glow: '#ffee00' }) } });
      assert.equal(eyeOf(front, 'front').get('2,2'), color, `${iris}, in front`);
    }
    // Long legs that are painted in are most of what there is, and still its body gives the color.
    const large = { how: 'added', style: 'block', cols: [1], width: 8, length: 16, color: '#445566' }, legs = { ...large, length: 1 }, source = drawing(BLOB, { kind: 'legs', legs: large, eyes: notch(), side: { art: G, legs, eyes: notch({ iris: '@main' }) } });
    assert.deepEqual([eyeOf(source, 'side').get('2,2'), made(source).design.body.main], [blue, 'B']);
    assert.equal(made(drawing(BLOB, { kind: 'legs', legs, side: { art: G, legs: { ...legs, length: 2 } } })).design.body.main, undefined, 'only written where the engine would take another');
  },
  'eyes added in both views: each has its own size and colors': () => {
    const both = (front, side) => { const source = drawing(BLOB, { eyes: { how: 'added', at: [[1, 2], [7, 2]], ...front }, side: { art: BLOB, eyes: { how: 'added', at: [[6, 1]], ...side } } }), { design } = made(source); keepsAll(source, design, JSON.stringify([front, side])); return design.body; };
    const bead = { style: 'bead', color: '#112233' }, small = both(bead, { ...bead, h: 2, w: 1, color: '#445566', white: '#dddddd' });
    assert.deepEqual([small.eyes.style, small.side.eye], ['bead', { w: 1, h: 2, white: '#dddddd', iris: '#445566' }]);
    assert.equal(both(bead, bead).side.eye, undefined);
    assert.equal(both(bead, { style: 'pupil', color: '#112233' }).eyes.style, 'none', 'of two kinds: painted into both');
    for (const [a, b] of [[{}, { style: 'notch' }], [{ style: 'block', w: 4 }, { style: 'block', iris: '#00aa00' }], [{ ...bead, lid: '#111111' }, bead], [{ style: 'notch', glow: '#ffee00' }, { style: 'notch' }]]) both(a, b);
  },
  'added eyes beside each other or over the edge stay apart, and one a row high looks shut': () => {
    const at = [[0, 3], [9, 3]], rows = ['..........', '..........', '..BBBBBB..', '..BBBBBB..', '..BBBBBB..', '..BBBBBB..'], source = drawing(rows, { eyes: { how: 'added', style: 'notch', at, color: '#112233' } }), { design } = made(source);
    keepsAll(source, design, 'beside the body');
    assert.deepEqual([design.body.eyes.at, design.body.art[0].length], [[[0, 1], [9, 1]], 10]);
    const flat = made(drawing(BLOB, { eyes: { how: 'added', style: 'bead', h: 1, at: [[2, 2], [6, 2]], color: '#112233' } })).design.body.eyes;
    assert.equal(flat.lid, '@~B', 'a line in its own color would be the open eye');
    assert.equal(made(drawing(BLOB, { eyes: { how: 'added', style: 'bead', h: 1, at: [[2, 2]], color: '#112233', lid: '#000000' } })).design.body.eyes.lid, '#000000');
    const thin = made(drawing(put(BLOB, [2, 2, 'KK'], [6, 2, 'KK']), { eyes: marked([2, 2, 3, 2], [6, 2, 7, 2]), side: { art: put(BLOB, [5, 1, 'KK'], [5, 2, 'KK']), eyes: marked([5, 1, 6, 2]) } })).design.body.eyes;
    assert.deepEqual([thin.style, thin.lid], ['bead', '@~B'], 'also when only one view has it so low');
  },
  'one that looks to the right is its own side': () => {
    const { design } = made(drawing(put(BLOB, [8, 2, 'K']), { faces: 'right', eyes: marked([8, 2, 8, 2]) }));
    assert.deepEqual([design.body.faces, design.body.side.art, design.body.side.eyes], ['right', design.body.art, [[8, 2]]]);
  },
  'where a hat and a pack go is written when the engine would put them elsewhere': () => {
    assert.equal(body(Array(8).fill('BBBBBBBB')).head, undefined);
    assert.deepEqual(body(['..B....B..', '..B....B..', ...BLOB]).head, { cols: [0, 9], top: 2 });
    assert.deepEqual(body(BLOB, { head: { cols: [4, 6], top: 1 } }).head, { cols: [4, 6], top: 1 });
    assert.deepEqual(body(BLOB.map(row => `T....${row}`)).side.back.col > 0, true, 'not on the tail behind it');
  },
  'one of up to five rows has sizes of its own': () => {
    const low = made(drawing(['BBBBBB', 'BBBBBB', 'BBBBBB', '.L..L.'], { kind: 'legs', legs: marked([1, 3, 1, 3], [4, 3, 4, 3]) })).design.shapes;
    assert.deepEqual([low.normal, low.squash, low.lie, low.tall, low.lean], [[6, 3, 1], [7, 3, 1], [7, 3, 0], [5, 4, 2], [5, 3, 2]]);
    assert.equal(made(drawing(BLOB)).design.shapes, undefined);
  },
  'moves: the usual ones for its kind, with those a person picked that work': () => {
    const needy = Object.keys(MADE_MOVES).find(id => MADE_MOVES[id].as.includes('travel') && MADE_MOVES[id].needs?.floats);
    const { design, notes } = made(drawing(BLOB, { picks: { walk: 'walk', sleep: 'sit', travel: ['fly', needy], idle: [], no: ['jetpack'] } }));
    assert.deepEqual(notes, ['pick-walk', 'pick-travel']);
    assert.deepEqual(design.moves, { ...MADE_DEFAULTS.noLegs, sleep: 'sit', travel: ['fly'], idle: [], no: ['jetpack'] });
  },
  'only colors that are drawn are in it, and it always has the same name': () => {
    const { design } = made(drawing(BLOB, { colors: { B: '#3db4f5', Q: '#ffffff' } }), { name: '  Pebble ' });
    assert.deepEqual([design.name, design.body.palette, made(drawing(BLOB)).design.name], ['Pebble', { B: '#3db4f5' }, 'Unnamed']);
  },
};
for (const [name, check] of Object.entries(RULES)) test(name, check);

test('a 48 x 48 drawing is built in less than 8 ms after a change', t => {
  let source = null;
  for (let i = 0; !source; i++) { const any = anySource(i); if (any.front.art.length === 48 && any.front.art[0].length === 48 && any.side && build(any).design) source = any; }
  source = S.setSide(source, { from: 'drawn' });
  const times = [];
  for (let i = 0; i < 60; i++) { source = S.paint(source, 'front', [[i % 48, 20]], i % 2 ? '#ff0000' : '#00ff00'); const start = performance.now(); build(source); times.push(performance.now() - start); }
  const middle = times.slice(20).sort((a, b) => a - b)[20];
  t.diagnostic(`${middle.toFixed(2)} ms`);
  assert.ok(middle < 8, `${middle} ms`);
});

test('a firm one is the same size in everything it does, one with sizes of its own hops within them', () => {
  const sizes = (design, steps, view = 'front') => { const me = makeCompanion(design, 4); setShape(me, view === 'side' ? 'side' : 'normal', view, 1); snapShape(me); return steps.map(k => { squish(me, k); return [me.shape.bw, me.shape.bh]; }); };
  const steps = [4, 3, 2, 1, 0, -1, -2];
  const firm = made(drawing([...BLOB, '.L......L.'], { kind: 'legs', firm: true, legs: marked([1, 7, 1, 7], [8, 7, 8, 7]) })).design, { normal, side } = firm.shapes;
  assert.deepEqual(Object.keys(firm.shapes).sort(), ['lean', 'lie', 'normal', 'side', 'sideLie', 'sideSquash', 'squash', 'stretch', 'tall']);
  for (const [name, [w, h, leg]] of Object.entries(firm.shapes)) assert.deepEqual([w, h, leg], [...(/^(side|lean)/.test(name) ? side : normal).slice(0, 2), /ie$/.test(name) ? 0 : 1], name);
  assert.deepEqual(firm.moves.no, ['lean']);
  for (const view of ['front', 'side']) assert.deepEqual(sizes(firm, steps, view), steps.map(() => (view === 'side' ? side : normal).slice(0, 2)), view);
  const low = made(drawing(BLOB.slice(0, 4))).design;
  assert.deepEqual(sizes(low, steps), [[11, 3], [11, 3], [11, 3], [11, 3], [10, 4], [9, 5], [9, 5]]);
  assert.deepEqual(sizes(made(drawing(BLOB)).design, steps), steps.map(k => [10 + k, 7 - k]), 'without any it goes as far as it always did');
  const sock = JSON.parse(readFileSync(new URL('../companions/odd-sock/design.json', import.meta.url)));
  assert.deepEqual(sizes(sock, [2, 1, 0, -1]), [2, 1, 0, -1].map(k => [13 + k, 13 - k]), 'a companion of ours too');
});

// ---------- what is found by itself ----------
test('eyes, legs, arms and hanging parts are found', () => {
  const rows = put([...BLOB, '.LL....LL.', '.LL....LL.'].map(row => `..${row}..`), [4, 2, 'WK'], [4, 3, 'KK'], [8, 2, 'WK'], [8, 3, 'KK'], [0, 4, 'AA'], [12, 4, 'AA']);
  assert.deepEqual(eyeAt(rows, [5, 3]), { box: [4, 2, 5, 3], twin: [8, 2, 9, 3], sure: true });
  assert.equal(eyeAt(rows, [0, 0]), null);
  assert.deepEqual(legsIn(rows), { boxes: [[3, 7, 4, 8], [9, 7, 10, 8]], sure: true });
  assert.deepEqual(armsIn(rows), { boxes: [[0, 4, 1, 4], [12, 4, 13, 4]], sure: true });
  assert.deepEqual([legsIn(BLOB).boxes, armsIn(BLOB).boxes, legsIn(['....', '....']).boxes], [[], [], []]);
  assert.deepEqual(hangingIn([...BLOB, 'G...GG...G', 'G...GG....']).boxes, [[0, 7, 0, 8], [4, 7, 5, 8], [9, 7, 9, 7]]);
});
test('the eyes of a small body are found from any of their squares, though they cover much of it', () => {
  const body = ['.BBBBBBBBB.', ...Array(8).fill('BBBBBBBBBBB'), '.BBBBBBBBB.'];
  const kinds = { '2 x 3 with a light': ['WK', 'KK', 'KK'], '3 x 3': ['KKK', 'KKK', 'KKK'], 'dark in white': ['WWW', 'WKW', 'WWW'], 'a round one': ['BKKB', 'KKKK', 'KKKK', 'BKKB'], 'with a rim': ['KKK', 'KWK', 'KKK'] };
  for (const [what, rows] of Object.entries(kinds)) {
    const w = rows[0].length, boxes = [1, 10 - w].map(c => [c, 2, c + w - 1, 1 + rows.length]), art = put(body, ...rows.flatMap((row, r) => boxes.map(([c]) => [c, 2 + r, row])));
    for (const [i, [c0, r0]] of boxes.entries()) rows.forEach((row, r) => [...row].forEach((ch, c) => {
      const at = [c0 + c, r0 + r], where = `${what}: ${at}`;
      if (ch === 'B') assert.ok(!couldBeEye(art, at), where); else assert.deepEqual([couldBeEye(art, at), eyeAt(art, at)], [true, { box: boxes[i], twin: boxes[1 - i], sure: true }], where);
    }));
  }
  // As much of another color is no eye: a belly in one piece, two hands at the edge.
  const plain = put(body, ...[6, 7, 8].map(r => [3, r, 'LLLLL']), ...[4, 5, 6, 7, 8].flatMap(r => [[0, r, 'G'], [10, r, 'G']]));
  for (const at of [[5, 7], [0, 5], [10, 8], [5, 3]]) assert.ok(!couldBeEye(plain, at), `${at}`);
  assert.ok(!couldBeEye(put(Array(15).fill('B'.repeat(14)), ...[9, 10, 11].map(r => [4, r, 'LLLLL'])), [6, 10]), 'a belly on a larger body');
  assert.deepEqual([couldHaveEyes(plain), couldHaveEyes(put(plain, ...[2, 3].flatMap(r => [[2, r, 'KKK'], [6, r, 'KKK']])))], [false, true]);
});
test('what lies over both eyes, but in another light, is no part of them', () => {
  const face = lids => put(Array(12).fill('B'.repeat(14)), ...lids, ...[4, 5].flatMap(r => [[2, r, 'KKK'], [9, r, 'KKK']])), eyes = [[2, 4, 4, 5], [9, 4, 11, 5]];
  for (const [i, at] of [[3, 5], [10, 5]].entries()) {
    assert.deepEqual(eyeAt(face([[2, 3, 'GGP'], [9, 3, 'GPG']]), at), { box: eyes[i], twin: eyes[1 - i], sure: true });
    const whole = eyes.map(([c0, , c1, r1]) => [c0, 3, c1, r1]);
    for (const right of ['GGP', 'PGG']) assert.deepEqual(eyeAt(face([[2, 3, 'GGP'], [9, 3, right]]), at), { box: whole[i], twin: whole[1 - i], sure: true }, `the same twice, or mirrored: ${right}`);
  }
});
test('two that are alike at the edge can be ears: they are found, but it isn\'t sure', () => {
  assert.deepEqual(eyeAt(put(BLOB, [1, 0, 'G'], [8, 0, 'G']), [1, 0]), { box: [1, 0, 1, 0], twin: [8, 0, 8, 0], sure: false });
  // Those known to be eyes are followed there all the same.
  const source = drawing(put(BLOB, [0, 2, 'K'], [9, 2, 'K']), { eyes: auto([[0, 2, 0, 2], [9, 2, 9, 2]]) });
  assert.deepEqual(foundAgain(S.paint(source, 'front', [[0, 3], [9, 3]], '#1b2a40'), 'front', source).front.eyes, auto([[0, 2, 0, 3], [9, 2, 9, 3]]));
});
test('a mouth is found where there can be no doubt, and nowhere else', () => {
  const eyes = [[2, 2, 2, 2], [7, 2, 7, 2]], face = put(BLOB, [2, 2, 'K'], [7, 2, 'K']), at = (...more) => mouthIn(put(face, ...more), eyes);
  assert.deepEqual(at([4, 4, 'PP']), [4, 4, 5, 4]);
  assert.deepEqual(at([3, 4, 'P'], [4, 5, 'PP'], [6, 4, 'P']), [3, 4, 6, 5], 'a smile hangs together by its corners');
  assert.deepEqual(at([4, 4, 'PP'], [1, 3, 'G'], [8, 3, 'G']), [4, 4, 5, 4], 'cheeks are no mouth');
  const none = {
    'nothing there': [], 'beside the middle': [[5, 4, 'PP']], 'above its eyes': [[4, 1, 'PP']], 'between its eyes': [[4, 2, 'PP']], 'on its edge': [[4, 6, 'PP']],
    'a nose over a mouth': [[4, 3, 'PP'], [3, 5, 'GGGG']], 'a nose over a mouth of two halves': [[4, 3, 'PP'], [3, 5, 'G'], [6, 5, 'G']], 'two colors': [[4, 4, 'PP'], [3, 4, 'G']], 'higher than wide': [[4, 3, 'PP'], [4, 4, 'PP'], [4, 5, 'PP']],
  };
  for (const [what, more] of Object.entries(none)) assert.equal(at(...more), null, what);
  const odd = put(BLOB.map(row => `${row}.`.replace('B.', 'BB')), [2, 2, 'K'], [8, 2, 'K'], [5, 4, 'P']);
  assert.equal(mouthIn(odd, [[2, 2, 2, 2], [8, 2, 8, 2]]), null, 'one square may be a nose');
  const mouth = put(face, [4, 4, 'PP']);
  for (const [what, some] of Object.entries({ none: [], one: eyes.slice(0, 1), three: [...eyes, [4, 1, 4, 1]], 'one over the other': [[2, 1, 2, 1], [7, 2, 7, 2]] })) assert.equal(mouthIn(mouth, some), null, `${what}: eyes`);
});
test('what was found is looked for again after a stroke, what a person marked is not', () => {
  const source = drawing([...BLOB, '..........'], { kind: 'legs', legs: { how: 'auto', boxes: [] }, eyes: marked([2, 2, 2, 2]) });
  const painted = S.paint(source, 'front', [[1, 7], [8, 7]], '#8b5a2b'), after = foundAgain(painted, 'front', source);
  assert.deepEqual([after.front.legs, after.front.eyes], [{ how: 'auto', boxes: [[1, 7, 1, 7], [8, 7, 8, 7]] }, marked([2, 2, 2, 2])]);
  assert.equal(foundAgain(after, 'front', S.changeColor(after, 'B', '#123456')), after, 'another color is no other drawing');
  const legs = marked([1, 7, 1, 7]), own = S.setPart(source, 'front', 'legs', legs);
  assert.deepEqual(foundAgain(S.paint(own, 'front', [[1, 7], [8, 7]], '#8b5a2b'), 'front', own).front.legs, legs);
});
test('another kind of body looks for its legs or for what hangs from it at once, the same kind keeps what was said', () => {
  const rows = [...BLOB, '.LL....LL.', '.LL....LL.'], found = [[1, 7, 2, 8], [7, 7, 8, 8]];
  const plain = drawing(rows, { side: { art: rows } }), legs = S.setKind(plain, 'legs'), both = foundAgain(foundAgain(legs, 'front', plain), 'side', plain);
  assert.deepEqual([both.front.legs, both.side.legs, both.front.hanging], [auto(found), auto(found), NONE]);
  const floats = S.setKind(both, 'floats'), hung = foundAgain(floats, 'front', both);
  assert.deepEqual([hung.front.hanging, hung.front.legs], [auto(found), auto([])]);
  assert.equal(foundAgain(both, 'front', both), both);
  // Nothing hangs from it, somebody said. Another height, or the same kind once more, is no reason to look.
  const said = S.setPart(hung, 'front', 'hanging', NONE), higher = S.setKind(said, 'floats', 7);
  assert.deepEqual([higher.height, higher.front.hanging, S.setKind(said, 'floats').front.hanging], [7, NONE, NONE]);
  const noLegs = S.setPart(both, 'front', 'legs', NONE);
  assert.equal(S.setKind(noLegs, 'legs'), noLegs);
  assert.deepEqual(S.setKind(S.setKind(noLegs, 'floats'), 'legs').front.legs, auto([]), 'another kind is');
  const own = S.setKind(S.setPart(plain, 'front', 'legs', marked([1, 7, 2, 8])), 'legs');
  assert.deepEqual(foundAgain(own, 'front', plain).front.legs, marked([1, 7, 2, 8]), 'what a person marked stays');
});
test('an eye that is found is never larger than one can be, and looking for them again takes no time', t => {
  // A line across the drawing, thin enough to be few squares of its color.
  const line = Array.from({ length: 30 }, (_, r) => (r === 9 ? 'K'.repeat(30) : 'B'.repeat(30))), eye = eyeAt(line, [12, 9]);
  assert.deepEqual(eye, { box: [12, 9, 12, 9], twin: null, sure: false });
  const steps = Array.from({ length: 40 }, (_, r) => Array.from({ length: 40 }, (_, c) => (c === r || c === r + 1 ? 'K' : 'B')).join(''));
  for (const at of [[0, 0], [20, 20], [39, 39]]) { const { box: [c0, r0, c1, r1] } = eyeAt(steps, at); assert.ok(c1 - c0 < 12 && r1 - r0 < 12, `${c1 - c0 + 1} x ${r1 - r0 + 1}`); }
  // The worst there can be: 64 colors all over 48 x 48 squares, and eight eyes as large as the drawing that were found.
  const random = randomFrom(seedOf('noise')), art = Array.from({ length: 48 }, () => Array.from({ length: 48 }, () => S.PAINT_LETTERS[Math.floor(random() * 64)]).join(''));
  const whole = [0, 0, 47, 47], source = drawing(art, { colors: Object.fromEntries([...S.PAINT_LETTERS].map((ch, i) => [ch, `#${(i * 4).toString(16).padStart(2, '0')}8040`])), eyes: { how: 'auto', boxes: Array.from({ length: 8 }, () => whole) } }), times = [];
  for (let i = 0; i < 25; i++) { const next = S.paint(source, 'front', [[i, i]], i % 2 ? '#008040' : '#048040'), start = performance.now(); foundAgain(next, 'front', source); times.push(performance.now() - start); }
  const middle = times.slice(5).sort((a, b) => a - b)[10];
  t.diagnostic(`${middle.toFixed(2)} ms`);
  assert.ok(middle < 8, `${middle} ms`);
});
test('on our own companions the guesses are as often right as maker/guess.js says', t => {
  const got = measureGuesses(), right = Object.fromEntries(Object.entries(got).map(([what, { exact, near, wrong, none }]) => [what, [exact, near, wrong.length - none, none]]));
  assert.deepEqual(right, { eyes: [108, 15, 10, 0], mouth: [13, 0, 0, 63], noMouth: [48, 0, 2, 0], legs: [89, 1, 9, 0], noLegs: [34, 0, 12, 0], arms: [19, 3, 1, 25], noArms: [95, 0, 2, 0], head: [71, 49, 15, 0] },
    'exact, within one square, wrong, not found: a new companion or a better guess changes them, here and in the head of maker/guess.js');
  t.diagnostic(JSON.stringify(right));
});

// ---------- its file ----------
const asFile = (design, source, more) => JSON.stringify({ ...JSON.parse(writeMade({ design: { ...design, id: ID }, source })), ...more });
const open = text => readMade(text, { id: ID, source: true });
test('a drawn companion\'s file gives back its design and its drawing', () => {
  for (const name of PROOFS) {
    const source = read(name), { design } = made(source, { name }), text = asFile(design, source), got = open(text);
    assert.deepEqual(got, { design: { ...design, id: ID, group: 'Yours' }, source }, name);
    assert.equal(writeMade(got), text);
    assert.deepEqual(build(got.source, { name }), build(source, { name }));
    assert.equal(readMade(text).source, null, 'the drawing only when it was asked for');
  }
});
// A color of its own in every field of every added part that can have one, in front, from the side and in both views.
const TINTED = {
  eyes: [['white', 'pupil'], ['iris', 'pupil'], ['white', 'block'], ['iris', 'block'], ['white', 'bead'], ['iris', 'bead'], ['lid', 'bead'], ['iris', 'notch'], ['lid', 'block'], ['glow', 'notch']]
    .flatMap(([field, style]) => ['@K', '@~K'].map(tint => [`${style} ${field} ${tint}`, { style, at: [[2, 2]], color: '#112233', [field]: tint }, { style, at: [[2, 2]], color: '#112233' }])),
  legs: [['art', ['BK', 'BB']], ['art', [['BB', 'BB'], ['BB', 'KB']]], ['sideArt', ['BK', 'BB']], ['sideArt', [['BB', 'BB'], ['BB', 'KB']]]].map(([field, art]) => [`${field} ${art}`, { style: 'block', cols: [1, 6], width: 2, length: 2, color: '#112233', [field]: art }, { style: 'block', cols: [1, 6], width: 2, length: 2, color: '#112233' }]),
  arms: ['art', 'artR', 'sideArt'].map(field => [field, { style: 'block', row: 2, width: 2, length: 2, color: '#112233', hand: '#112233', art: ['BB', 'BB'], [field]: ['BK', 'BB'] }, { row: 2, color: '#112233' }]),
  hanging: [['art', { parts: [{ at: [2, 7], art: ['KB', '.B'] }] }, { parts: [{ at: [2, 7], art: ['B'] }] }]],
};
test('a color that only an added part has is there, and the saved drawing opens again as it was, not locked', () => {
  const colors = { B: '#3db4f5', K: '#123456' };
  for (const [part, all] of Object.entries(TINTED)) for (const [what, own, plain] of all) for (const [front, side] of [[own, null], [null, own], [plain, own], [own, plain], [own, own]]) {
    const kind = { legs: 'legs', hanging: 'floats' }[part] || 'noLegs', added = fields => (fields ? { how: 'added', ...fields } : NONE), name = `${part}, ${what}: ${[front, side].map(q => (q === own ? 'own' : q ? 'plain' : 'none'))}`;
    const source = drawing(BLOB, { kind, colors, [part]: added(front), side: { art: BLOB, [part]: added(side) } }), { design } = made(source), text = asFile(design, source), got = open(text);
    assert.deepEqual([source.front[part].how, source.side[part].how], [front, side].map(q => added(q).how), name);
    isWhole(design);
    assert.deepEqual([got.locked, got.source, got.design], [undefined, source, { ...design, id: ID, group: 'Yours' }], name);
    if (part !== 'arms') keepsAll(source, design, name);
  }
  // A letter that is part of no name: "@main" isn't the color n.
  const main = made(drawing(BLOB, { colors: { ...colors, n: '#abcdef' }, eyes: { how: 'added', style: 'notch', at: [[2, 2]], color: '#112233', iris: '@main' } })).design;
  assert.deepEqual(main.body.palette, { B: colors.B });
});
test('drawings by chance with parts added in any color are saved and opened again as they were, not locked', () => {
  for (let i = 0; i < WALKERS; i++) {
    const source = anyWalker(i), { design } = build(source, { name: 'Any' });
    if (!design) continue;
    const got = open(asFile(design, source));
    assert.deepEqual([got.locked, got.source, got.design], [undefined, source, { ...design, id: ID, group: 'Yours' }], `walker ${i}`);
  }
});
test('what an older version would lose locks the file, and what can\'t be a companion is refused', () => {
  const source = read('clawd'), design = made(source, { name: 'One' }).design, change = more => ({ ...structuredClone(source), ...more });
  assert.deepEqual(open(asFile(design, null)), { design: { ...design, id: ID, group: 'Yours' }, source: null });
  for (const [what, text, kept] of [['a later import', asFile(design, change({ by: 2 })), null], ['a new field', asFile(design, change({ frames: [] })), source], ['one further in', asFile(design, change({ front: { ...source.front, glow: 1 } })), source],
    ['a new kind of body', asFile(design, change({ kind: 'wheels' })), null], ['a move it doesn\'t know', asFile(design, change({ picks: { ...source.picks, walk: 'glide' } })), { ...source, picks: { sleep: 'bed', attack: 'sword' } }],
    ['no drawing at all', asFile(design, { plan: 'free' }), null], ['a skin\'s source', asFile(design, change({ plan: 'player' })), null], ['a field beside it', asFile(design, source, { notes: 1 }), source]]) {
    const got = open(text);
    assert.deepEqual([got.locked, got.source, got.design.name], [true, kept, 'One'], what);
  }
  const more = open(asFile({ ...design, wings: 2, body: { ...design.body, glow: 1 } }, source));
  assert.deepEqual([more.locked, more.design], [true, { ...design, id: ID, group: 'Yours' }], 'a design runs without what isn\'t known');
  for (const [what, value] of [['another plan', { ...design, plan: 'free' }], ['a player without a player\'s body', { ...design, plan: 'player' }], ['another group', { ...design, group: 'Mascots' }], ['no body', { name: 'One' }], ['no drawing', { ...design, body: { ...design.body, art: [] } }]]) {
    const file = JSON.parse(asFile(design, source)), text = JSON.stringify({ ...file, design: { group: 'Yours', ...value, id: ID } });
    assert.deepEqual(open(text), { problem: 'refused' }, what);
  }
  assert.deepEqual(readMade(asFile(design, source), { id: 'my-ba9876543210' }), { problem: 'refused' });
  assert.deepEqual(open(asFile(design, source, { version: 2 })), { problem: 'newer' });
});
// Drawings in a file that aren't right in a way that is hard to read: [what, the source].
const hard = source => {
  const hung = (parts, more) => ({ ...source, front: { ...source.front, hanging: { how: 'added', parts, ...more } } }), odd = { toString: 0, valueOf: 0 }, many = Array(125000).fill(0);   // (nearly all a file has room for)
  return [['a place that is no number', hung([{ at: [0, odd], art: ['K'] }])], ['a place without one', hung([{ art: ['K'] }, null, 7])], ['far too many parts', hung(many)], ['a drawing that is no list', hung([{ at: [0, 0], art: odd }])],
    ['far too many boxes', { ...source, front: { ...source.front, eyes: { how: 'auto', boxes: many } } }], ['boxes of anything', { ...source, front: { ...source.front, eyes: { how: 'auto', boxes: [[odd, odd, odd, odd]] } } }],
    ['far too many moves', { ...source, picks: { travel: many } }], ['moves of anything', { ...source, picks: { walk: odd, travel: [odd] } }], ['a color of anything', { ...source, colors: { ...source.colors, A: odd } }],
    ['a kind of anything', { ...source, kind: odd }], ['a height of anything', { ...source, kind: 'floats', height: odd }], ['rows of anything', { ...source, front: { ...source.front, art: [odd, odd, odd, odd] } }], ['far too many rows', { ...source, front: { ...source.front, art: many } }]];
};
test('reading a drawing never throws, whatever is in it, and its companion is there all the same', () => {
  const source = read('clawd'), { design } = made(source, { name: 'One' });
  for (const [what, json] of hard(source)) {
    const text = asFile(design, json), got = open(text);
    assert.ok(text.length < 256 * 1024, what);
    assert.deepEqual([got.problem, got.locked, got.design?.name], [undefined, true, 'One'], what);
    assert.deepEqual(S.cleanSource(JSON.parse(JSON.stringify(json))), got.source, what);
    if (got.source) clean(got.source, what);
  }
  // However long the list of its hanging parts is, only those go, and the drawing can still be changed.
  const { front } = S.cleanSource(hard(source).find(([what]) => what === 'far too many parts')[1]) || {};
  assert.deepEqual([front?.art, front?.hanging], [source.front.art, { how: 'none' }]);
});
test('a drawn companion whose file says anything another way than it is read is locked', () => {
  const source = read('clawd'), { design } = made(source, { name: 'One' });
  assert.equal(open(asFile({ ...design, about: 'Rocks and waves' }, source)).locked, undefined);
  for (const [what, more] of [['a name with spaces around it', { name: ' One ' }], ['one too long', { name: 'One that has far too many letters in its name' }], ['a description over two lines', { about: 'Rocks\nand waves' }],
    ['the same move twice', { moves: { ...design.moves, travel: ['fly', 'fly'] } }]]) {
    const got = open(asFile({ ...design, ...more }, source));
    assert.deepEqual([what, got.problem, got.locked], [what, undefined, true]);
  }
});
test('too little on it is said of the view that has too little, and what was added can be shown there all the same', () => {
  const nothing = BLOB.map(row => '.'.repeat(row.length)), line = nothing.map((row, r) => (r === 3 ? '.BBBBBB...' : row));
  for (const [art, problem] of [[nothing, 'empty'], [line, 'flat']]) {
    assert.deepEqual(build(drawing(art)), { problem });
    assert.deepEqual(build(drawing(BLOB, { side: { art } })), { problem, what: 'side' });
  }
  const eyes = { how: 'added', style: 'pupil', at: [[2, 2], [6, 2]], color: '@main' };
  for (const [name, source] of [['front', drawing(nothing, { eyes })], ['side', drawing(BLOB, { eyes, side: { art: nothing, eyes } })]]) assert.equal(addedIn(source, name).boxes.eyes.length, 2, name);
});
// (But that its moves know where its mouth is since then.)
test('the file of the first version still opens and builds the same companion', () => {
  const text = readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8').trim(), file = JSON.parse(text), got = readMade(text, { id: file.design.id, source: true }), { id, group, ...design } = structuredClone(file.design);
  design.body.mouths = [[5.5, 6]]; design.body.side.mouths = [[6, 6]];
  assert.deepEqual(got.source, file.source);
  assert.deepEqual(build(got.source, { name: design.name }), { ...build(file.source, { name: design.name }), design });
  assert.deepEqual(got.design, file.design);
  sameLook(design, file.source.front.art, file.source.colors);
});
