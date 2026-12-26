// Carrying painted squares over to another drawing (engine/carry.js), each part of the rule on small
// drawings: node --test tools/carry.test.mjs
// How well it does on the companions: node tools/carry-check.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { carry, carryAll, likeness, matchInPlace, matchOf, nearest, sameOutline, strays } from '../engine/carry.js';

// Somebody with ears, eyes, a mouth, a light belly, arms and feet.
const FIGURE = [
  '..H....H..',
  '..HHHHHH..',
  '..HEHHEH..',
  '..HHMMHH..',
  '..BBBBBB..',
  'ABBBWWBBBA',
  'ABBBWWBBBA',
  '..BBBBBB..',
  '..F....F..',
];
// A scarf, a spot on an ear and a painted left arm.
const INK = [
  '..y.......',
  '..........',
  '..........',
  '..........',
  '..rrrrrr..',
  'g.........',
  'g.........',
  '..........',
  '..........',
];
const blank = rows => rows.map(row => '.'.repeat(row.length));
const count = rows => rows.join('').replace(/\./g, '').length;
// The rows with this many empty columns and rows before and after them.
const framed = (rows, left, top, right = 0, bottom = 0) => {
  const wide = left + rows[0].length + right;
  return [...Array(top).fill('.'.repeat(wide)), ...rows.map(row => '.'.repeat(left) + row + '.'.repeat(right)), ...Array(bottom).fill('.'.repeat(wide))];
};
const mirrored = rows => rows.map(row => [...row].reverse().join(''));

test('the same drawing gives the same ink back, and every count is full', () => {
  const painted = count(INK), squares = count(FIGURE);
  assert.deepEqual(carry(FIGURE, INK, [...FIGURE]), { ink: INK, painted, landed: painted, squares, placed: squares });
  matchOf(FIGURE, FIGURE).forEach((place, at) => assert.equal(place, FIGURE.join('')[at] === '.' ? -1 : at));
  for (const rows of [['AAAA', 'AAAA'], ['ABABAB', 'BABABA', 'ABABAB'], ['A'], ['A.A.A.A']]) assert.deepEqual(carry(rows, rows, rows).ink, rows);
});

test('moved as a whole, up to nine squares: the ink moves along', () => {
  for (const [x, y] of [[0, 1], [3, 2], [9, 9]]) {
    const there = carry(FIGURE, INK, framed(FIGURE, x, y, 1, 1)), back = carry(framed(FIGURE, x, y, 1, 1), framed(INK, x, y, 1, 1), FIGURE);
    assert.deepEqual(there.ink, framed(INK, x, y, 1, 1));
    assert.deepEqual(back.ink, INK);
    for (const seen of [there, back]) assert.deepEqual([seen.landed, seen.placed], [seen.painted, seen.squares]);
  }
  const far = carry(FIGURE, INK, framed(FIGURE, 20, 0));
  assert.deepEqual([far.landed, far.placed], [0, 0]);
});

test('two parts that look the same keep their own paint when all of it moves', () => {
  const two = ['.AA...AA.', 'AAAA.AAAA', '.AA...AA.'], ink = ['.xx......', '.........', '.........'];
  assert.deepEqual(carry(two, ink, framed(two, 2, 1, 3)).ink, framed(ink, 2, 1, 3));
});

test('the head lower and to the side: its paint goes with it, the rest stays', () => {
  const nod = [
    '..........',
    '...H....H.',
    '...HHHHHH.',
    '...HEHHEH.',
    '...HHMMHH.',
    'ABBBWWBBBA',
    'ABBBWWBBBA',
    '..BBBBBB..',
    '..F....F..',
  ];
  const paint = [
    '..y.......',
    '..........',
    '...x..x...',
    '..........',
    '..........',
    'g...ww....',
    'g...ww....',
    '..........',
    '..n.......',
  ];
  const { ink, painted, landed } = carry(FIGURE, paint, nod);
  assert.deepEqual(ink, [
    '..........',
    '...y......',
    '..........',
    '....x..x..',
    '..........',
    'g...ww....',
    'g...ww....',
    '..........',
    '..n.......',
  ]);
  assert.equal(landed, painted);
});

test('an arm up: its paint goes up with it, the rest stays where it was', () => {
  const wave = [
    '..H....H..',
    '..HHHHHH..',
    '..HEHHEH..',
    'A.HHMMHH..',
    'A.BBBBBB..',
    '.BBBWWBBBA',
    '..BBWWBBBA',
    '..BBBBBB..',
    '..F....F..',
  ];
  const { ink, painted, landed } = carry(FIGURE, INK, wave);
  assert.deepEqual(ink, [
    '..y.......',
    '..........',
    '..........',
    'g.........',
    'g.rrrrrr..',
    '..........',
    '..........',
    '..........',
    '..........',
  ]);
  assert.equal(landed, painted);
});

test('squares that look different all around are left without paint', () => {
  const other = ['MWMW', 'EHEH', 'WMWM', 'HEHE'];                       // its letters, each next to others
  const { ink, landed, placed } = carry(FIGURE, FIGURE, other);
  assert.deepEqual([ink, landed, placed], [blank(other), 0, 0]);
});

// ---------- whole areas ----------
// A belly two rows high, and grown to six: nothing around the squares in its middle looks like before.
const BELLY = ['KKKKKKKK', 'KWWWWWWK', 'KWWWWWWK', 'KFFFFFFK', 'KGGGGGGK'];
const TALL = ['KKKKKKKK', ...Array(6).fill('KWWWWWWK'), 'KFFFFFFK', 'KGGGGGGK'];
const belly = paint => ['........', ...paint, '........', '........'];

test('an area painted as a whole is painted as a whole where it grew', () => {
  const { ink, placed, squares } = carry(BELLY, belly(Array(2).fill('.pppppp.')), TALL);
  assert.ok(placed < squares, 'some of the new squares have no place of their own');
  assert.deepEqual(ink, ['........', ...Array(6).fill('.pppppp.'), '........', '........']);
});

test('an area painted in part, or half in another color, gets no paint on squares that have no place', () => {
  for (const paint of [['.ppp....', '.ppp....'], ['.pppqqq.', '.pppqqq.']]) {
    const match = matchOf(BELLY, TALL), { ink } = carry(BELLY, belly(paint), TALL);
    assert.ok(match.some((place, at) => place < 0 && ink.join('')[at] === '.'));
    [...ink.join('')].forEach((letter, at) => { if (match[at] < 0) assert.equal(letter, '.'); });
    assert.ok(count(ink) > 0);
  }
});

// ---------- pieces that are left out ----------
// One row with letters that are there only once: each square is found by itself, or gone.
test('a painted piece that finds less than half of its squares is left out, one with half of them stays', () => {
  const from = ['ABCDEFGHIJKLMNOP'], to = ['ABCDEF..IJKLMNOP'];
  const seen = ink => carry(from, [ink], to);
  assert.deepEqual(seen('.....xxx........'), { ink: ['................'], painted: 3, landed: 0, squares: 14, placed: 14 });
  assert.deepEqual(seen('....xxxx........'), { ink: ['....xx..........'], painted: 4, landed: 2, squares: 14, placed: 14 });
  // Two colors side by side are two pieces, and so are two spots of one color.
  assert.deepEqual(seen('...xxyyy........').ink, ['...xx...........']);
  assert.deepEqual(seen('...x..xxx.......').ink, ['...x............']);
});

test('paint that touches at its corners is one piece', () => {
  const from = ['ABCD', 'EFGH', 'IJKL', 'MNOP'], to = ['ABCD', 'EFGH', 'IJ..', 'MN..'];
  assert.deepEqual(carry(from, ['x...', '.x..', '..x.', '...x'], to).ink, ['x...', '.x..', '....', '....']);
  assert.deepEqual(carry(from, ['....', '.x..', '..x.', '...x'], to).ink, blank(to));
});

test('a piece that is left out leaves nothing in its area either', () => {
  // The upper half of one large area, painted as a whole; in the other drawing only that area's lower half is left.
  const from = ['ABCDEFGH', ...Array(12).fill('SSSSSSSS'), 'IJKLMNOP'], ink = from.map((row, r) => (r >= 1 && r <= 12 ? 'xxxxxxxx' : '........'));
  const to = ['SSSSS...', 'IJKLMNOP'], seen = carry(from, ink, to);
  assert.deepEqual([seen.ink, seen.landed, seen.painted], [blank(to), 0, 96]);
});

// ---------- what isn't found ----------
test('a mirrored drawing is not taken for a mirrored one: little lands, and the counts say so', () => {
  const lopsided = ['K......', 'KK..ABC', 'KKKDEFG', 'HIJLMNO', 'PQRSTU.', 'V..W...'], ink = blank(lopsided).with(2, 'xxx....');
  const { landed, placed, squares } = carry(lopsided, ink, mirrored(lopsided));
  assert.equal(landed, 0);
  assert.ok(placed < squares / 2, `${placed} of ${squares}`);
  // One that is the same both ways is found, and paint stays on the side it was on.
  assert.deepEqual(carry(FIGURE, INK, mirrored(FIGURE)).ink, INK);
});

test('empty drawings, and paint on empty squares', () => {
  const nobody = blank(FIGURE);
  assert.deepEqual(carry(FIGURE, INK, nobody), { ink: nobody, painted: count(INK), landed: 0, squares: 0, placed: 0 });
  assert.deepEqual(carry(nobody, nobody, FIGURE), { ink: nobody, painted: 0, landed: 0, squares: count(FIGURE), placed: 0 });
  // Paint on an empty square doesn't count and goes nowhere, also when there is a square later.
  assert.deepEqual(carry(['AB.'], ['..x'], ['ABC']), { ink: ['...'], painted: 0, landed: 0, squares: 3, placed: 2 });
});

// ---------- what is given ----------
test('what is given stays as it is, and the same again gives the same', () => {
  const given = [FIGURE, INK, framed(FIGURE, 1, 2)].map(rows => Object.freeze([...rows])), match = matchOf(given[0], given[2]), kept = [...match];
  const first = carry(...given, match);
  assert.deepEqual([...match], kept);
  assert.deepEqual(carry(...given), first, 'without the match it is worked out');
  assert.deepEqual(carry(...given, match), first);
  assert.deepEqual([...matchOf(given[0], given[2])], kept);
});

test('one match does for any paint on the same two drawings, also from a file', () => {
  const to = framed(FIGURE, 2, 0), match = matchOf(FIGURE, to), other = blank(FIGURE).with(5, '.....zz...');
  assert.deepEqual(carry(FIGURE, other, to, match).ink, framed(other, 2, 0));
  assert.deepEqual(carry(FIGURE, other, to, JSON.parse(JSON.stringify([...match]))).ink, framed(other, 2, 0));
});

test('too large, uneven, paint of another size, a match of other drawings: a RangeError', () => {
  const wide = ['A'.repeat(49)], high = Array(49).fill('A'), uneven = ['AAA', 'AA'];
  for (const rows of [wide, high, uneven]) {
    for (const run of [() => matchOf(rows, FIGURE), () => matchOf(FIGURE, rows), () => carry(rows, rows, FIGURE), () => carry(FIGURE, INK, rows), () => likeness(rows, FIGURE), () => likeness(FIGURE, rows)]) assert.throws(run, RangeError);
  }
  for (const ink of [[], INK.slice(1), INK.map(row => row.slice(1)), uneven]) assert.throws(() => carry(FIGURE, ink, FIGURE), RangeError);
  for (const match of [[], matchOf(FIGURE, FIGURE.slice(1)), matchOf(FIGURE, FIGURE).with(0, 5), matchOf(FIGURE, FIGURE).with(2, 5000), matchOf(FIGURE, FIGURE).with(2, 3.5)]) {
    assert.throws(() => carry(FIGURE, INK, FIGURE, match), RangeError);
  }
});

// The worst drawings somebody could make up. About 10 ms each on a computer of 2024; the limit only notices
// a search that takes ten times as long.
test('48 x 48 squares are fine and quick, whatever is in them', () => {
  const SIDE = 48, make = letterAt => Array.from({ length: SIDE }, (_, r) => Array.from({ length: SIDE }, (_, c) => letterAt(c, r)).join(''));
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const drawings = {
    'one letter': make(() => 'A'), 'every square another letter': make((c, r) => String.fromCharCode(256 + r * SIDE + c)),
    'stripes across': make((c, r) => 'AB'[r % 2]), 'stripes down': make(c => 'AB'[c % 2]), 'a chessboard': make((c, r) => 'AB'[(c + r) % 2]),
    noise: make(() => 'AB'[Math.floor(random() * 2)]), 'a little noise': make(() => (random() < 0.05 ? 'B' : 'A')),
  };
  for (const [name, rows] of Object.entries(drawings)) {
    const moved = [...rows.slice(1), rows[0]];
    let best = Infinity;
    for (let i = 0; i < 3; i++) { const start = performance.now(); carry(rows, rows, moved); best = Math.min(best, performance.now() - start); }
    assert.ok(best < 200, `${name}: ${best.toFixed(0)} ms`);
    assert.deepEqual(carry(rows, rows, rows).ink, rows, name);
  }
});

// ---------- likeness ----------
test('likeness: all, nothing, the same from both sides, and the smaller of the two shares', () => {
  assert.equal(likeness(FIGURE, FIGURE), 1);
  assert.equal(likeness(FIGURE, framed(FIGURE, 4, 3)), 1);
  assert.equal(likeness(FIGURE, ['XY', 'ZQ']), 0);
  const headOnly = FIGURE.slice(0, 4), share = likeness(FIGURE, headOnly);
  assert.ok(share > 0 && share < 0.5, `all of the head is in the figure, but less than half of the figure in the head: ${share}`);
  assert.equal(likeness(headOnly, FIGURE), share);
  const nobody = blank(FIGURE);
  assert.deepEqual([likeness(nobody, nobody), likeness(FIGURE, nobody), likeness(nobody, FIGURE)], [1, 0, 0]);
});

// ---------- the steps of an idle animation ----------
// Breathing out: the head is a row lower, and the row with the mouth is gone.
const LOW = ['..........', ...FIGURE.slice(0, 3), ...FIGURE.slice(4)];
// One painted square, alone or on a painted body.
const dot = (rows, c, r, ground = '.') => rows.map((row, y) => [...row].map((ch, x) => (ch === '.' ? '.' : x === c && y === r ? 'x' : ground)).join(''));
const placesOf = (rows, letter) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === letter ? [[c, r]] : [])));

test('a square that wasn\'t found goes where its surroundings went, then to the next place that is left', () => {
  const match = matchOf(FIGURE, LOW), astray = strays(FIGURE, LOW, match);
  assert.deepEqual([...astray.keys()], [22, 27, 33, 34, 35, 36], 'the squares that have no place: the mouth and two at the edge');
  assert.deepEqual(astray.get(34), [34, 44], 'the body stayed, the head went down');
  assert.deepEqual([...strays(FIGURE, LOW)], [...astray]);
  assert.equal(strays(FIGURE, FIGURE).size, 0);
  // Nothing found near it: its own place, if both are of one size and there is a square.
  const nothing = new Int16Array(FIGURE.join('').length).fill(-1);
  for (const [place, to] of strays(FIGURE, FIGURE, nothing)) assert.deepEqual(to, [place]);
  assert.equal(strays(FIGURE, framed(FIGURE, 1, 0), new Int16Array(99).fill(-1)).size, 0);
});

test('each square alone is there afterwards, on a painted body too, and what carry finds stays as it is', () => {
  for (const [c, r] of FIGURE.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])))) for (const ground of ['.', 'g']) {
    const ink = dot(FIGURE, c, r, ground), plain = carry(FIGURE, ink, LOW), got = carryAll(FIGURE, ink, LOW), [at] = placesOf(got.ink, 'x');
    assert.ok(at && Math.abs(at[0] - c) + Math.abs(at[1] - r) <= 1, `${c},${r} on ${ground}: ${at}`);
    got.ink.forEach((row, y) => [...row].forEach((ch, x) => assert.equal(ch === '.', LOW[y][x] === '.' || (ground === '.' && ch !== 'x'), `${x},${y}`)));
    if (plain.landed === plain.painted) assert.deepEqual(got, plain);
  }
  assert.equal(carry(FIGURE, dot(FIGURE, 4, 3), LOW).landed, 0, 'carry alone has no place for the mouth');
});

test('two squares that become one count as there; the only square of another color isn\'t painted over', () => {
  const all = FIGURE.map(row => row.replace(/[^.]/g, 'g')), got = carryAll(FIGURE, all, LOW);
  assert.deepEqual([got.ink, got.landed], [LOW.map(row => row.replace(/[^.]/g, 'g')), count(FIGURE)]);
  const two = dot(FIGURE, 4, 3, 'g').with(2, '..gyggyg..'), { ink } = carryAll(FIGURE, two, LOW);
  assert.deepEqual([placesOf(ink, 'x').length, placesOf(ink, 'y').length], [1, 2]);
});

test('a square at the edge that is gone goes to the nearest one there, and what has nothing near is gone', () => {
  // A wing, and the same one beating: its tip is folded in. The feather high above it is gone then.
  const wing = ['WW...', 'WWWw.', '.WWww', '.wWwv', '..vwv', '...v.'], beat = ['....w', 'WWWww', 'WWwwv', '.Wwv.', '..v..'];
  assert.ok(!strays(wing, beat).has(0) && !strays(wing, beat).has(1));
  assert.deepEqual([nearest(wing, beat).get(0)[0], nearest(wing, beat).get(1)[0]], [5, 5], 'where the rest of the tip is');
  for (const [c, r] of placesOf(wing.map(row => row.replace(/[^.]/g, 'x')), 'x')) assert.equal(placesOf(carryAll(wing, dot(wing, c, r), beat).ink, 'x').length > 0, true, `${c},${r}`);
  // On a painted wing it's one square of that paint, and the wing is painted as far as it's there.
  const { ink } = carryAll(wing, dot(wing, 0, 0, 'g'), beat);
  assert.deepEqual([placesOf(ink, 'x'), ink.map(row => row.replaceAll('x', 'g'))], [[[0, 1]], beat.map(row => row.replace(/[^.]/g, 'g'))]);
  // More of it than one square: only what has a place. A folded wing has a smaller tip, not a larger one below it.
  const tip = wing.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : r < 2 && c < 3 ? 'x' : '.')).join(''));
  assert.deepEqual(placesOf(carryAll(wing, tip, beat).ink, 'x'), [[0, 1], [1, 1]]);
  const feather = ['F..........', '...........', '...........', ...FIGURE.map(row => `.${row}`)], without = feather.with(0, '...........');
  assert.deepEqual([nearest(feather, without).size, carryAll(feather, dot(feather, 0, 0), without).landed], [0, 0]);
});

test('squares by their places, from edge to edge: a wing that turns, whatever its letters', () => {
  // Half as wide, and elsewhere in its rows: every second column.
  const wing = ['ABCDEF', 'GHIJKL'], thin = ['....', '.xyz', '.uvw'];
  assert.deepEqual([...matchInPlace(wing, thin)], [-1, -1, -1, -1, -1, 1, 3, 5, -1, 7, 9, 11]);
  assert.deepEqual([...matchInPlace(thin, wing)], [5, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11]);
  // With the same outline each is its own. Where `from` has a hole it's the nearest one, and none where it has nothing near.
  const other = FIGURE.map(row => row.replace(/[^.]/g, 'Q'));
  matchInPlace(FIGURE, other).forEach((place, at) => assert.equal(place, other.join('')[at] === '.' ? -1 : at));
  assert.deepEqual([[...matchInPlace(['A.B'], ['CDE'])], [...matchInPlace(['A......B'], ['CDEFGHIJ'])]], [[0, 0, 2], [0, 0, 0, -1, -1, 7, 7, 7]]);
  assert.deepEqual([[...matchInPlace(['..'], ['AB'])], [...matchInPlace(['AB'], ['..'])]], [[-1, -1], [-1, -1]]);
  // Each square alone is there afterwards, all of it painted is painted there, and a stripe is a stripe.
  for (const [from, to] of [[wing, thin], [thin, wing]]) {
    const carried = ink => carryAll(from, ink, to, matchInPlace(from, to)).ink, all = letter => to.map(row => row.replace(/[^.]/g, letter));
    for (const [c, r] of placesOf(from.map(row => row.replace(/[^.]/g, 'x')), 'x')) assert.ok(placesOf(carried(dot(from, c, r)), 'x').length, `${c},${r}`);
    assert.deepEqual(carried(from.map(row => row.replace(/[^.]/g, 'g'))), all('g'));
    assert.deepEqual(carried(from.map((row, r) => row.replace(/[^.]/g, r === from.length - 1 ? 'g' : '.'))), all('g').map((row, r) => (r === to.length - 1 ? row : row.replaceAll('g', '.'))));
  }
  assert.throws(() => carry(wing, wing, thin, matchInPlace(wing, thin)), RangeError, 'the paint of any drawing goes by its letters');
});

test('the same outline, whatever the letters', () => {
  assert.ok(sameOutline(FIGURE, FIGURE.map(row => row.replace(/[^.]/g, 'Q'))));
  for (const rows of [LOW, FIGURE.slice(1), framed(FIGURE, 0, 0, 1), dot(FIGURE, 4, 3)]) assert.ok(!sameOutline(FIGURE, rows));
});
