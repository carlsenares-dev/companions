// Rules of engine/carry.js that hold for every drawing, written without looking at how it works. How well it does on
// the companions is measured by tools/carry-check.mjs; its parts have their own tests in tools/carry.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchOf, carry, likeness } from '../engine/carry.js';

const cells = art => art.flatMap(row => [...row]);
const filled = marks => marks.filter(mark => mark !== '.').length;
const grid = (w, h, at) => Array.from({ length: h }, (_, y) =>
  Array.from({ length: w }, (_, x) => at(x, y)).join(''));
const paint = (art, color) => art.map(row => [...row].map(mark => mark === '.' ? '.' : color(mark)).join(''));
const result = (ink, painted, landed, squares, placed) => ({ ink, painted, landed, squares, placed });

function checkMatch(from, to, match) {
  const source = cells(from);
  const target = cells(to);
  assert.equal(match.length, target.length);
  let placed = 0;
  for (const [i, mark] of target.entries()) {
    const old = match[i];
    if (old === -1) continue;
    assert.ok(Number.isInteger(old) && old >= 0 && old < source.length, `source index ${old} for square ${i}`);
    assert.notEqual(source[old], '.', `source square ${old}`);
    assert.notEqual(mark, '.', `target square ${i}`);
    placed++;
  }
  return placed;
}

// Whether the square at `start`, which wasn't found, lies in an area of one letter with one that was found and has
// the same paint: such an area is painted as a whole.
function inPaintedArea(to, carried, match, start) {
  const width = [...to[0]].length, letters = cells(to), inks = cells(carried.ink), seen = new Set([start]);
  for (const at of seen) {
    if (match[at] !== -1 && inks[at] === inks[start]) return true;
    const x = at % width;
    for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) if (letters[next] === letters[start]) seen.add(next);
  }
  return false;
}

function checkPair(from, ink, to) {
  Object.freeze(from);
  Object.freeze(ink);
  Object.freeze(to);
  const match = matchOf(from, to);
  const original = Array.from(match);
  const placed = checkMatch(from, to, original);
  assert.deepEqual(Array.from(matchOf([...from], [...to])), original);

  const carried = carry(from, ink, to, match);
  assert.deepEqual(Array.from(match), original);
  assert.deepEqual(carry([...from], [...ink], [...to]), carried);
  assert.deepEqual(carry(from, ink, to), carried);
  assert.deepEqual(carried.ink.map(row => [...row].length), to.map(row => [...row].length));
  const sourceInk = cells(ink);
  const landed = new Set();
  for (const [i, mark] of cells(carried.ink).entries()) {
    if (mark === '.') continue;
    if (original[i] === -1) { assert.ok(inPaintedArea(to, carried, original, i), `paint at square ${i} comes from nowhere`); continue; }
    assert.equal(mark, sourceInk[original[i]], `paint at square ${i} must come from source index ${original[i]}`);
    landed.add(original[i]);
  }
  assert.equal(carried.painted, filled(sourceInk));
  assert.equal(carried.landed, landed.size);
  assert.equal(carried.squares, filled(cells(to)));
  assert.equal(carried.placed, placed);

  const reverse = checkMatch(to, from, matchOf(to, from));
  const similarity = likeness(from, to);
  assert.ok(similarity >= 0 && similarity <= 1, `likeness is ${similarity}`);
  assert.equal(likeness(to, from), similarity);
  const shares = [];
  if (carried.squares) shares.push(placed / carried.squares);
  if (filled(cells(from))) shares.push(reverse / filled(cells(from)));
  if (shares.length) assert.ok(Math.abs(similarity - Math.min(...shares)) < 1e-12);
  return carried;
}

function sameDrawing(art, ink) {
  const squares = filled(cells(art));
  const painted = filled(cells(ink));
  assert.deepEqual(Array.from(matchOf(art, [...art])), cells(art).map((mark, i) => mark === '.' ? -1 : i));
  assert.deepEqual(checkPair(art, ink, [...art]), result(ink, painted, painted, squares, squares));
}

function move(art, x, y, w, h) {
  const rows = art.map(row => [...row]);
  return grid(w, h, (col, row) => rows[row - y]?.[col - x] ?? '.');
}

function movedDrawing(from, ink, x, y, w, h) {
  const to = move(from, x, y, w, h);
  const width = [...from[0]].length;
  const expected = cells(to).map((mark, i) =>
    mark === '.' ? -1 : (Math.floor(i / w) - y) * width + i % w - x);
  assert.deepEqual(Array.from(matchOf(from, to)), expected);
  const painted = filled(cells(ink));
  const squares = filled(cells(from));
  assert.deepEqual(checkPair(from, ink, to), result(move(ink, x, y, w, h), painted, painted, squares, squares));
}

test('one painted square comes back unchanged', () => sameDrawing(['A'], ['p']));
test('holes, unpainted squares and distinct paint survive an identical drawing', () =>
  sameDrawing(['A.B', '.CA'], ['x..', '.yz']));
test('an entirely empty drawing is allowed', () => sameDrawing(['..', '..'], ['..', '..']));
test('empty source and empty target have no matches in either direction', () => {
  assert.deepEqual(checkPair(['.'], ['.'], ['A', 'B']), result(['.', '.'], 0, 0, 2, 0));
  assert.deepEqual(checkPair(['AB'], ['xy'], ['.']), result(['.'], 2, 0, 0, 0));
});
test('a different canvas can have the same drawing, moved left and down', () =>
  movedDrawing(['..A.B', '..CCD'], ['..x.y', '...zw'], -1, 2, 4, 5));

test('likeness takes the smaller share when a drawing loses a square', () => {
  assert.deepEqual(checkPair(['ABC'], ['xy.'], ['AB']), result(['xy'], 2, 2, 2, 2));
  assert.ok(Math.abs(likeness(['ABC'], ['AB']) - 2 / 3) < 1e-12);
});

test('a moved limb carries its own paint while the body stays in place', () => {
  const from = ['AAA....', 'ABC.LM.', 'AAA.LN.'];
  const to = ['AAA.LM.', 'ABC.LN.', 'AAA....'];
  const ink = ['.x.....', '....pq.', '....rs.'];
  assert.deepEqual(Array.from(matchOf(from, to)), [
    0, 1, 2, -1, 11, 12, -1,
    7, 8, 9, -1, 18, 19, -1,
    14, 15, 16, -1, -1, -1, -1,
  ]);
  assert.deepEqual(checkPair(from, ink, to), result(['.x..pq.', '....rs.', '.......'], 5, 5, 13, 13));
});

for (const [name, body, remaining, keepsPaint] of [
  ['less than half', 'bbb', 'b..', false],
  ['exactly half', 'bb', 'b.', true],
  ['more than half', 'bbb', 'bb.', true],
]) test(`a painted piece with ${name} of its squares matched`, () => {
  const from = [`a.${body}`];
  const to = [`a.${remaining}`];
  const ink = [`x.${'p'.repeat(body.length)}`];
  // Supply the surviving squares directly so this checks paint retention with a known match.
  const match = matchOf(from, from).map((index, i) => to[0][i] === '.' ? -1 : index);
  const marks = keepsPaint ? remaining.replaceAll('b', 'p') : '.'.repeat(body.length);
  const kept = filled([...marks]);
  assert.deepEqual(carry(from, ink, to, match),
    result([`x.${marks}`], 1 + body.length, 1 + kept, filled(cells(to)), filled(cells(to))));
});

for (const from of [['ABC.', 'AD..', 'A.E.']]) test(`a mirror of ${from.join('/')} is not recognized in full`, () => {
  const to = from.map(row => [...row].reverse().join(''));
  checkPair(from, paint(from, () => 'p'), to);
  const score = likeness(from, to);
  assert.ok(score < 1, `mirror likeness is ${score}`);
});

for (const [from, ink, to] of [
  [['A'], ['x'], ['B']],
  [['A'], ['x'], ['AA']],
  [['.A'], ['.x'], ['AA']],
  [['BA'], ['.x'], ['AA']],
]) test(`paint follows the match from ${from[0]} to ${to[0]}`, () => checkPair(from, ink, to));
test('an area of one letter is painted as a whole when most of what was found of it is, and no other area is', () => {
  assert.deepEqual(checkPair(['BC'], ['.x'], ['D.DA', 'D.CC']).ink, ['....', '..xx']);
  assert.deepEqual(checkPair(['BC'], ['x.'], ['D.DA', 'D.CC']).ink, ['....', '....']);
});
test('a space is an empty square, as in the drawings of the engine', () => {
  assert.deepEqual(Array.from(matchOf([' A'], ['.A'])), [-1, 1]);
  assert.deepEqual(carry([' A'], ['xx'], ['.A']), result(['.x'], 1, 1, 1, 1));
});

for (const [name, art] of [
  ['no rows', []],
  ['no columns', ['']],
  ['uneven rows', ['A', 'AB']],
  ['49 columns', ['A'.repeat(49)]],
  ['49 rows', Array(49).fill('A')],
]) {
  const good = ['A'];
  for (const [api, call] of Object.entries({
    matchOf: (from, to) => matchOf(from, to),
    carry: (from, to) => carry(from, from, to),
    likeness: (from, to) => likeness(from, to),
  })) for (const [side, from, to] of [['source', art, good], ['target', good, art]]) {
    test(`${api} rejects ${name} in the ${side}`, () => assert.throws(() => call(from, to), RangeError));
  }
}

for (const ink of [[], ['x'], ['xy'], ['x', 'y.']]) test(`wrong ink size ${JSON.stringify(ink)}`, () => {
  const from = ['A', 'A'];
  assert.throws(() => carry(from, ink, from), RangeError);
  assert.throws(() => carry(from, ink, from, matchOf(from, from)), RangeError);
});

let seed = 0xcafef00d;
function pick(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2 ** 32 * n);
}
for (let i = 0; i < 86; i++) {
  const size = () => i < 80 ? 1 + pick(8) : 33 + pick(16);
  const letter = () => '...ABCD'[pick(7)];
  const from = grid(size(), size(), letter);
  const to = i % 2 ? grid(size(), size(), letter) :
    from.map(row => [...row].map(mark => pick(5) ? mark : letter()).join(''));
  const ink = paint(from, () => '...xyz'[pick(6)]);
  test(`fixed seed drawing ${i + 1} (${from[0].length}×${from.length} → ${to[0].length}×${to.length})`, () => {
    checkPair(from, ink, to);
    sameDrawing(from, ink);
  });
}

const body = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url))).body;
const octopus = body('octopus');
const fox = body('fox');
test('Paprika moved to a wider and taller canvas', () =>
  movedDrawing(fox.art, paint(fox.art, mark => mark === 'N' ? 'p' : '.'), 3, 2, 20, 19));
test('Noodle keeps its face paint when it raises its arms in the wave look', () => {
  const ink = paint(octopus.art, mark => mark === 'm' ? 'p' : '.');
  const carried = checkPair(octopus.art, ink, octopus.variants.wave.art);
  assert.deepEqual(carried.ink, ink);
  assert.equal(carried.landed, 2);
});
test('Paprika from the side and Noodle from the front are distinct drawings', () => {
  checkPair(fox.side.art, paint(fox.side.art, mark => mark === 'N' ? 'p' : '.'), octopus.art);
  assert.ok(likeness(fox.side.art, octopus.art) < 1);
});

test('48 rows and 48 columns are accepted', () => {
  const art = grid(48, 48, (x, y) => x === y ? 'A' : '.');
  sameDrawing(art, paint(art, () => 'x'));
});

for (const [name, from, to, offset] of [
  ['four repeating letters',
    grid(48, 48, (x, y) => 'abcd'[(x + y) % 4]), grid(47, 48, (x, y) => 'abcd'[(x + 2 * y) % 4])],
  ['48 by 48 of one letter', grid(48, 48, () => 'a'), grid(47, 48, () => 'a')],
  ['stripes', grid(48, 48, x => 'ab.'[x % 3]), grid(48, 48, (_, y) => 'ab.'[y % 3])],
  ['punctuation', ['$_[]', 'é\t?#'], ['....', '$_[]', 'é\t?#'], [0, 1]],
  ['characters outside the basic plane', ['🦊.𐐷', 'é🦊$'], ['....', '.🦊.𐐷', '.é🦊$'], [1, 1]],
]) test(`${name} is right or refused, and takes no time to speak of`, () => {
  const start = process.cpuUsage();   // (its own time: the computer may be busy with something else)
  try {
    const ink = paint(from, mark => mark === 'a' ? 'x' : mark);
    if (offset) movedDrawing(from, ink, ...offset, [...to[0]].length, to.length);
    else checkPair(from, ink, to);
    sameDrawing(from, ink);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  } finally {
    const { user, system } = process.cpuUsage(start), elapsed = (user + system) / 1000;
    assert.ok(elapsed <= 2000, `${name} took ${elapsed.toFixed(1)} ms`);
  }
});
