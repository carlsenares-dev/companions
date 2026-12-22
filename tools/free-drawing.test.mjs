// Drawings from the pixel editor: the source (maker/source.js), the companion made of it (maker/plans/free.js), what
// is found by itself (maker/guess.js) and its file (engine/made-file.js). Five whole drawings are in tools/maker/, the
// others are a few rows, or made by chance and the same for a number every time (tools/lib/drawn-sources.mjs). What the
// five do all day: tools/free-drawing-day.test.mjs.
//   node --test tools/free-drawing.test.mjs                    some drawings by chance, seconds
//   DRAWINGS=5000 node --test tools/free-drawing.test.mjs      so many, each used by the real engine too (long)
import { wearAll } from './lib/wear-design.mjs';               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anySource, asPainted, atRest, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { measureGuesses } from './lib/painted-companions.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { readMade, writeMade } from '../engine/made-file.js';
import { MADE_DEFAULTS, MADE_MOVES } from '../engine/made-moves.js';
import { armsIn, eyeAt, foundAgain, hangingIn, legsIn } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import * as S from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { makeCompanion, setShape, snapShape } = await import('../engine/companion.js');
const { squish } = await import('../engine/abilities/bounce.js');

const MANY = Number(process.env.DRAWINGS) || 0, BUILT = Math.max(1500, MANY), USED = MANY || 6;
const ID = 'my-0123456789ab', PROOFS = ['bit', 'clawd', 'lamp', 'dachshund', 'jellyfish'];
const read = name => JSON.parse(readFileSync(new URL(`./maker/${name}.json`, import.meta.url), 'utf8'));
const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
const clean = (source, what) => assert.deepEqual(S.cleanSource(source), source, `${what}: it's a clean source`);
const made = (source, options) => { const got = build(frozen(source), options); assert.ok(got.design, JSON.stringify(got)); return got; };
const body = (rows, more) => made(drawing(rows, more)).design.body;
const isWhole = design => { const got = cleanDesign(design, { made: true }); assert.deepEqual([got.design, got.notes], [design, []]); };
const sameLook = (design, art, colors, view = 'front', what = '') => assert.deepEqual([...atRest(design, view)], [...asPainted(art, colors)], what);
const BLOB = ['.BBBBBBBB.', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', '.BBBBBBBB.'];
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
  paint: (s, v, q) => S.paint(s, v, q.squares(), q.maybe(q.color())), fill: (s, v, q) => S.fill(s, v, q.square(), q.maybe(q.color())),
  changeColor: (s, v, q) => S.changeColor(s, q.letter(s), q.color()), mergeColors: (s, v, q) => S.mergeColors(s, q.letter(s), q.letter(s)),
  shift: (s, v, q) => S.shift(s, v, q.whole(-3, 3), q.whole(-3, 3)), resize: (s, v, q) => S.resize(s, v, { left: q.whole(-3, 3), top: q.whole(-3, 3), right: q.whole(-3, 3), bottom: q.whole(-3, 3) }),
  flip: (s, v, q) => S.flip(s, v, q.box(), q.one(['across', 'down'])), move: (s, v, q) => S.move(s, v, q.box(), q.whole(-9, 9), q.whole(-9, 9)),
  setPart: (s, v, q) => S.setPart(s, v, q.one([...S.PARTS, 'mouth', 'head']), q.one([null, NONE, marked(q.box()), marked(q.box(), q.box()), { how: 'auto', boxes: [q.box()] }, q.box(), { cols: [1, 3], top: 0 }, { how: 'added', row: 2 }, { how: 'added', at: [q.square()] }, { how: 'added', cols: [1, 3] }])),
  setSide: (s, v, q) => S.setSide(s, { from: q.one(['front', 'plain', 'drawn']) }), setKind: (s, v, q) => S.setKind(s, q.one(S.KINDS), q.one([undefined, 1, 5, 99])),
  setFirm: (s, v, q) => S.setFirm(s, q.one([true, false])), setFacing: (s, v, q) => S.setFacing(s, q.one([true, false, false])),
  pickMove: (s, v, q) => S.pickMove(s, ...q.one([['walk', 'scoot'], ['walk', null], ['travel', ['fly']], ['idle', []], ['sleep', 'bed'], ['no', ['lean']], ['attack', 'nothing']])),
  foundAgain: (s, v) => foundAgain(s, v),
};
const chance = (seed, source) => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const [w, h] = [source.front.art[0].length, source.front.art.length], square = () => [whole(-1, w), whole(-1, h)];
  return { whole, one, square, squares: () => Array.from({ length: whole(1, 9) }, square), maybe: v => (random() < 0.2 ? null : v), color: () => one([...Object.values(source.colors), `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`]),
    letter: s => one([...Object.keys(s.colors), 'A']), box: () => { const [a, b] = [square(), square()]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; } };
};
test('every change gives a clean source and leaves the one before as it was', () => {
  const did = Object.fromEntries(Object.keys(CHANGES).map(name => [name, 0]));
  for (let i = 0; i < 60; i++) {
    let source = frozen(anySource(i));
    for (let n = 0; n < 40; n++) {
      const q = chance(`${i} ${n}`, source), name = q.one(Object.keys(CHANGES)), next = CHANGES[name](source, q.one(['front', 'front', 'side']), q);
      clean(next, `drawing ${i}, change ${n}: ${name}`);
      if (next !== source) did[name]++;
      source = frozen(next);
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
test('the real engine wears, turns and squashes drawings by chance without an error', () => {
  for (let i = 0, used = 0; used < USED; i++) { const { design } = build(anySource(i)); if (design) { used++; try { wearAll(design, { quick: !MANY }); } catch (e) { assert.fail(`drawing ${i}: ${e.stack}`); } } }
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
    assert.deepEqual(arms([[0, 2, 'KAA'], [13, 2, 'AAK']], [[0, 2, 2, 2], [13, 2, 15, 2]]), { style: 'block', row: 2, width: 1, length: 3, art: ['A', 'A', 'K'], notes: ['arms-hang'] });
    const alone = arms([[13, 2, 'A'], [13, 3, 'A']], [[13, 2, 13, 3]]);
    assert.deepEqual([alone.art, alone.artR], [['.', '.'], ['A', 'A']]);
    assert.deepEqual([arms([[2, 1, 'A'], [13, 3, 'A']], [[2, 1, 2, 1], [13, 3, 13, 3]])].map(a => [a.row, a.notes]), [[2, ['arms-height']]]);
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
  assert.deepEqual(sizes(sock, [2, 1, 0, -1]), [2, 1, 0, -1].map(k => [17 + k, 17 - k]), 'a companion of ours too');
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
test('what was found is looked for again after a stroke, what a person marked is not', () => {
  const source = drawing([...BLOB, '..........'], { kind: 'legs', legs: { how: 'auto', boxes: [] }, eyes: marked([2, 2, 2, 2]) });
  const painted = S.paint(source, 'front', [[1, 7], [8, 7]], '#8b5a2b'), after = foundAgain(painted, 'front', source);
  assert.deepEqual([after.front.legs, after.front.eyes], [{ how: 'auto', boxes: [[1, 7, 1, 7], [8, 7, 8, 7]] }, marked([2, 2, 2, 2])]);
  assert.equal(foundAgain(after, 'front', S.changeColor(after, 'B', '#123456')), after, 'another color is no other drawing');
  const legs = marked([1, 7, 1, 7]), own = S.setPart(source, 'front', 'legs', legs);
  assert.deepEqual(foundAgain(S.paint(own, 'front', [[1, 7], [8, 7]], '#8b5a2b'), 'front', own).front.legs, legs);
});
test('on our own companions the guesses are as often right as maker/guess.js says', t => {
  const got = measureGuesses(), right = Object.fromEntries(Object.entries(got).map(([what, { exact, near, wrong, none }]) => [what, [exact, near, wrong.length - none, none]]));
  assert.deepEqual(right, { eyes: [67, 32, 13, 0], legs: [76, 0, 5, 0], noLegs: [32, 0, 9, 0], arms: [15, 6, 1, 18], noArms: [79, 0, 3, 0], head: [50, 46, 15, 0] },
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
test('the file of the first version still opens and builds the same companion', () => {
  const text = readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8').trim(), file = JSON.parse(text), got = readMade(text, { id: file.design.id, source: true }), { id, group, ...design } = file.design;
  assert.deepEqual(got.source, file.source);
  assert.deepEqual(build(got.source, { name: design.name }), { ...build(file.source, { name: design.name }), design });
  assert.deepEqual(got.design, file.design);
  sameLook(design, file.source.front.art, file.source.colors);
});
