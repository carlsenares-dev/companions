// What somebody colors on a companion that has animations goes into their pictures too (maker/carry-plays.js).
//   node --test tools/carry-plays.test.mjs        RUNS=500 for more companions by chance, SEED=1000 for others. EVERY=1 holds every stroke and
//                                                 every beginning on every companion there is against what a beginning would give (a minute or two)
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { standsAtRest, underLimb } from '../engine/at-rest.js';
import { begin } from '../engine/beginnings.js';
import { colorOf } from '../engine/pixels.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { openCarry } from '../maker/carry-plays.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { PAINT_LETTERS, addSkin, changeColor, cleanSource, keepPlay, lettersUsed, paint, playToOpen, resize, setKind, setPart, setSide, viewOf } from '../maker/source.js';
import { anySource, anyWalker, drawing, marked } from './lib/drawn-sources.mjs';
import { animated, flat, given, lettersOf, playId } from './lib/made-plays.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';
import { SECOND, STROKE, anyStroke, everybody, strokesOn } from './lib/strokes.mjs';

const RUNS = Number(process.env.RUNS) || 120, SEED = Number(process.env.SEED) || 0;
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const RED = STROKE, PINK = SECOND, ANEW = '#0badf0';
const made = source => build(source, { name: 'Pebble' }), carried = (before, after) => openCarry(before, { build }).look(after);

// A person from the front: a shirt with sleeves, trousers, shoes. What is seen from the side is made of that.
const PERSON = ['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'];
const COLORS = { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: '#e0a030', T: '#3d5a80', O: '#33272a' };
const PARTS = { eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) };
const person = frozen(drawing(PERSON, { kind: 'legs', colors: COLORS, ...PARTS }));
const NOSE = [[5, 5], [6, 5]], HORN = [[5, 2], [5, 1], [5, 0]];
const withNose = (source, squares = NOSE, color = RED) => paint(source, 'front', squares, color);
// (Three rows of room above, and a horn in them.)
const withHorn = source => paint(resize(source, 'front', { top: 3 }), 'front', HORN, RED);

// The source with an animation as the editor begins it. does: what somebody does in it then.
function begun(source, way, { as = way === 'step' ? 'walk' : 'idle', view = 'front', n = 1, does } = {}) {
  const work = createPlayWork({ ...playToOpen(source, made(source).design), id: playId(n), as, name: `${way} ${n}` });
  work.look(view);
  assert.ok(work.ways().some(({ id }) => id === way), way);
  work.begin(way);
  does?.(work);
  return frozen(keepPlay(source, work.result().out).source);
}
const playOf = (source, n = 1) => source.plays.find(({ id }) => id === playId(n));
// The colors one sees in the pictures of one, row by row. (Those of a letter that goes along with one of the companion are that one's.)
const seen = (source, n = 1) => { const colors = colorsIn(source); return playOf(source, n).pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? '.......' : colors[ch])).join(' '))); };
function colorsIn(source) { const { colors } = playToOpen(source, made(source).design); return Object.fromEntries(Object.entries(colors).map(([ch, color]) => [ch, color.slice(0, 7).toLowerCase()])); }
const countOf = (source, color, n = 1) => seen(source, n).map(rows => rows.join(' ').split(color).length - 1);
// Changes squares of one picture: { "column,row": letter }.
const touched = (source, i, squares, n = 1) => frozen(cleanSource({ ...source, plays: source.plays.map(play => (play.id !== playId(n) ? play : { ...play, pictures: play.pictures.map((one, k) => (k !== i ? one : { ...one, art: one.art.map((row, r) => [...row].map((ch, c) => squares[`${c},${r}`] ?? ch).join('')) })) })) }));
// What every answer with something in it keeps to, whatever was done.
function assertKept(before, after, answer, about) {
  assert.deepEqual(cleanSource(answer.source), answer.source, `${about}: read again it's the same`);
  assert.deepEqual({ ...answer.source, colors: 0, names: 0, plays: 0, follows: 0 }, { ...after, colors: 0, names: 0, plays: 0, follows: 0 }, `${about}: nothing else is different`);
  assert.deepEqual(answer.source.plays.map(({ pictures, ...rest }) => [rest, pictures.map(({ ms }) => ms)]), after.plays.map(({ pictures, ...rest }) => [rest, pictures.map(({ ms }) => ms)]), `${about}: names, order and speeds`);
  // (Only a color that nothing is drawn in any more isn't there.)
  const letters = new Set([...lettersUsed(answer.source), ...lettersOf({ pictures: answer.source.plays.flatMap(({ pictures }) => pictures) })]);
  for (const [ch, color] of Object.entries(after.colors)) if (letters.has(ch) || Object.hasOwn(answer.source.colors, ch)) assert.deepEqual([answer.source.colors[ch], answer.source.names?.[ch]], [color, after.names?.[ch]], `${about}: its color ${ch}`);
  assert.equal(answer.squares, answer.plays.reduce((n, { pictures }) => pictures.reduce((all, { squares }) => all + squares, n), 0), `${about}: how many squares`);
  for (const { id, pictures } of answer.plays) for (const { i, art } of pictures) assert.equal(answer.source.plays.find(play => play.id === id).pictures[i].art, art, `${about}: its pictures`);
  after.plays.forEach((play, k) => { const into = answer.plays.find(({ id }) => id === play.id); if (!into?.pictures.length) assert.equal(answer.source.plays[k], play, `${about}: an animation nothing goes into is the same one`); });
  assert.deepEqual(made(answer.source).plays, made(after).plays, `${about}: all of its animations play that played`);
  const again = carried(before, answer.source);
  assert.ok(again.none, `${about}: asked again there is nothing, not ${JSON.stringify(again.plays?.map(({ pictures, left }) => [pictures.map(({ i, squares }) => [i, squares]), left]))}`);
}

// ---------- what was done, and where ----------
test('a nose, a stripe and cheeks go into every picture as if it had been begun with them', () => {
  const strokes = { nose: source => withNose(source), stripe: source => paint(source, 'front', Array.from({ length: 10 }, (_, i) => [i + 1, 8]), RED), cheeks: source => paint(source, 'front', [[3, 5], [8, 5]], PINK) };
  for (const [name, stroke] of Object.entries(strokes)) for (const [way, view] of [['hop', 'front'], ['wave', 'front'], ['breathe', 'front'], ['step', 'side'], ['hop', 'side']]) {
    const before = begun(person, way, { view }), after = frozen(stroke(before)), answer = carried(before, after), about = `${name}, ${way} ${view}`;
    assert.ok(answer.source, `${about}: ${answer.none}`);
    assert.deepEqual(seen(answer.source), seen(begun(stroke(person), way, { view })), about);
    assert.deepEqual(answer.plays.map(({ left }) => left), [[]], about);
    assertKept(before, after, answer, about);
  }
});

test('nothing done, nothing it has none of, and no animations: there is nothing to say', () => {
  const before = begun(person, 'hop');
  assert.deepEqual(carried(before, before), { none: 'same' });
  assert.deepEqual(carried(before, { ...before }), { none: 'same' });
  assert.deepEqual(carried(person, withNose(person)), { none: 'same' });
  // (Seen from the front only, and it's shown from the side.)
  const both = frozen(cleanSource({ ...person, side: { from: 'drawn', ...person.front } })), walk = begun(both, 'step', { view: 'side' });
  assert.deepEqual(carried(walk, withNose(walk)), { none: 'same' });
});

test('on a side made from the front only what has a color of the stroke is carried', () => {
  // (Its far leg and far arm are darker there. With a stripe across the arms the side has more squares that are different.)
  const before = begun(person, 'step', { view: 'side' }), after = frozen(paint(before, 'front', [[1, 7], [2, 7], [9, 7], [10, 7], [5, 7], [6, 7]], RED)), answer = carried(before, after), was = seen(before).flat().join(' ').split(' ');
  seen(answer.source).flat().join(' ').split(' ').forEach((color, i) => { if (color !== was[i]) assert.equal(color, RED); });
  assert.ok(answer.squares > 0);
});

test('another body, another side and parts somewhere else are too much to say which square is which', () => {
  const before = begun(begun(person, 'hop'), 'step', { view: 'side', n: 2 }), different = { none: 'different' };
  assert.deepEqual(carried(before, withNose(setKind(before, 'noLegs'))), different);
  assert.deepEqual(carried(before, withNose(setSide(before, { from: 'drawn', ...before.front }))), different);
  assert.deepEqual(carried(before, withNose(setPart(before, 'front', 'legs', marked([3, 10, 4, 13], [7, 10, 8, 13])))), different);
  const eyes = { how: 'added', style: 'bead', at: [[4, 3], [7, 3]], w: 1, h: 2, color: '#1b2a40' }, ready = begun(frozen(setPart(person, 'front', 'eyes', eyes)), 'hop');
  assert.deepEqual(carried(ready, withNose(setPart(ready, 'front', 'eyes', { ...eyes, at: [[4, 2], [7, 2]] }))), different);
  assert.deepEqual(carried(before, paint(before, 'front', PERSON.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && r > 3 && (c + r) % 4 ? [[c, r]] : []))), RED)), different, 'nearly all of it in another color, here and there');
  // The color of ready eyes alone isn't, and their squares go along.
  const blue = frozen(setPart(ready, 'front', 'eyes', { ...eyes, color: '#0000ff' })), answer = carried(ready, blue);
  assert.deepEqual(seen(answer.source), seen(begun(blue, 'hop', { n: 2 }), 2));
});

test('with more room at an edge of its drawing it is the same companion', () => {
  const before = begun(person, 'hop'), after = frozen(paint(resize(before, 'front', { left: 2, top: 1, right: 3 }), 'front', NOSE.map(([c, r]) => [c + 2, r + 1]), RED)), answer = carried(before, after);
  assert.ok(answer.source, answer.none);
  assert.deepEqual(countOf(answer.source, RED), Array(6).fill(2));
});

test('a color changed as a whole goes along by itself, and a stroke beside it is carried', () => {
  const before = begun(person, 'hop'), blue = changeColor(before, 'R', '#0044ff');
  assert.deepEqual(carried(before, blue), { none: 'same' });
  const after = frozen(withNose(blue)), answer = carried(before, after);
  assert.deepEqual(seen(answer.source), seen(begun(withNose(changeColor(person, 'R', '#0044ff')), 'hop')));
  assert.equal(answer.squares, 12);
});

// ---------- what somebody did in a picture ----------
test('what somebody colored in a picture stays, and it says so', () => {
  const plain = begun(person, 'hop'), { pictures } = playOf(plain), row = pictures[2].art.findIndex(one => /SSSSSS/.test(one) && !/K|H/.test(one)), col = pictures[2].art[row].indexOf('SSSSSS') + 2;
  for (const [ch, why] of [['H', 'theirs'], ['.', 'theirs']]) {
    const before = touched(plain, 2, { [`${col},${row}`]: ch, [`${col + 1},${row}`]: ch }), after = frozen(withNose(before)), answer = carried(before, after);
    assert.deepEqual(answer.plays.map(({ pictures: into, left }) => [into.map(({ i }) => i), left]), [[[0, 1, 3, 4, 5], [{ i: 2, why, squares: 2 }]]], ch);
    assert.equal(answer.source.plays[0].pictures[2], after.plays[0].pictures[2], 'that picture is the same one');
    assertKept(before, after, answer, ch);
  }
  // One of its two squares: the other goes in.
  const before = touched(plain, 2, { [`${col},${row}`]: 'H' }), after = frozen(withNose(before)), answer = carried(before, after);
  assert.deepEqual(answer.plays[0].left, [{ i: 2, why: 'theirs', squares: 1 }]);
  assert.equal(answer.source.plays[0].pictures[2].art[row][col], 'H');
  assert.deepEqual(countOf(answer.source, RED), [2, 2, 1, 2, 2, 2]);
  assertKept(before, after, answer, 'half of it');
});

test('what somebody moved or erased in one picture says they have it: that animation gets nothing, and another one does', () => {
  const plain = begun(withNose(person), 'hop'), nose = Object.keys(plain.colors).find(ch => plain.colors[ch] === RED);
  // It was begun with the nose. As the companion was before that, the nose is new.
  const both = begun(frozen(plain), 'wave', { n: 2 }), { art } = playOf(both).pictures[1], row = art.findIndex(one => one.includes(nose)), col = art[row].indexOf(nose);
  const before = frozen(cleanSource({ ...both, front: person.front })), withIt = source => frozen(cleanSource({ ...source, front: both.front }));
  for (const [about, squares] of Object.entries({ 'as it was begun': {}, erased: { [`${col},${row}`]: 'S', [`${col + 1},${row}`]: 'S' }, moved: { [`${col},${row}`]: 'S', [`${col + 1},${row}`]: 'S', [`${col + 1},${row - 1}`]: nose, [`${col + 2},${row - 1}`]: nose } })) {
    const its = touched(before, 1, squares);
    assert.deepEqual(carried(its, withIt(its)), { none: 'same' }, about);
  }
  // The other one was begun without it.
  const other = begun(frozen(cleanSource({ ...plain, front: person.front })), 'wave', { n: 2 }), after = withIt(other), answer = carried(other, after);
  assert.deepEqual(answer.plays.map(({ id }) => id), [playId(2)]);
  assert.equal(answer.source.plays[0], after.plays[0]);
  assertKept(other, after, answer, 'one of two');
});

test('a square that has the new color in one picture already is done there, and the others get it', () => {
  const plain = begun(person, 'hop'), half = frozen(withNose(plain, NOSE.slice(0, 1))), ch = Object.keys(half.colors).find(one => half.colors[one] === RED), row = playOf(half).pictures[0].art.findIndex(one => /SSSSSS/.test(one) && !/K|H/.test(one));
  // (Four squares, of which one is in its first picture: less than half, so that isn't the thing yet.)
  const before = touched(frozen(cleanSource({ ...half, front: person.front })), 0, { [`${playOf(half).pictures[0].art[row].indexOf('SSSSSS') + 2},${row}`]: ch }), after = frozen(withNose(before, [[4, 5], [5, 5], [6, 5], [7, 5]])), answer = carried(before, after);
  assert.deepEqual(answer.plays.map(({ pictures, left }) => [pictures.map(({ squares }) => squares), left]), [[[3, 4, 4, 4, 4, 4], []]]);
  assert.deepEqual(countOf(answer.source, RED), Array(6).fill(4));
  assertKept(before, after, answer, 'one of four');
});

test('what can\'t be seen in a picture isn\'t missing there', () => {
  // (Under a hop its legs are shorter by a row in some pictures, and in some an arm lies over the cheek.)
  const before = begun(person, 'hop'), after = frozen(paint(before, 'front', [[3, 12], [4, 12], [7, 12], [8, 12]], RED)), answer = carried(before, after);
  assert.deepEqual(seen(answer.source), seen(begun(paint(person, 'front', [[3, 12], [4, 12], [7, 12], [8, 12]], RED), 'hop')));
  assert.deepEqual(answer.plays.flatMap(({ left }) => left), []);
});

// ---------- half a nose, and the other half ----------
test('colored in two goes, with a yes between them, both are offered, and with Undo between them too', () => {
  const start = begun(begun(person, 'hop'), 'wave', { n: 2 }), first = openCarry(start, { build }), half = frozen(withNose(start, NOSE.slice(0, 1))), one = first.look(half);
  assert.equal(one.squares, 12);
  // Yes: what there is now is what it goes on from.
  const second = openCarry(one.source, { build });
  assert.ok(second.look(one.source).none);
  const whole = frozen(withNose(one.source, NOSE.slice(1))), two = second.look(whole);
  assert.equal(two.squares, 12);
  for (const n of [1, 2]) assert.deepEqual(seen(two.source, n), seen(begun(withNose(person), n === 1 ? 'hop' : 'wave', { n }), n));
  assertKept(one.source, whole, two, 'the other half');
  // Undo, twice: the other half is gone, then what the yes did. Then somebody colors the other half after all.
  assert.ok(second.look(one.source).none);
  assert.deepEqual(first.look(half), one);
  assert.deepEqual(first.look(start), { none: 'same' });
  const all = frozen(withNose(half, NOSE.slice(1))), at = first.look(all);
  assert.equal(at.squares, 24);
  assert.deepEqual(at.source.plays, two.source.plays);
  assertKept(start, all, at, 'both at once');
  // And a yes that was undone, with the later `before` still there: what goes away with Undo doesn't come up as something somebody did.
  assert.deepEqual(openCarry(start, { build }).look(one.source).none, 'same');
});

test('a stroke that went into some pictures only stays so, and what is colored beside it later goes in', () => {
  // (Somebody had colored its place in two pictures of six.)
  const plain = begun(person, 'hop'), at = i => { const { art } = playOf(plain).pictures[i], row = art.findIndex(one => /SSSSSS/.test(one) && !/K|H/.test(one)); return [art[row].indexOf('SSSSSS') + 2, row]; };
  const before = [1, 4].reduce((source, i) => { const [c, r] = at(i); return touched(source, i, { [`${c},${r}`]: 'H', [`${c + 1},${r}`]: 'H' }); }, plain), after = frozen(withNose(before)), some = carried(before, after);
  assert.deepEqual(some.plays[0].pictures.map(({ i }) => i), [0, 2, 3, 5]);
  assertKept(before, after, some, 'in part');
  // From before it, that animation has the nose. From now on it's there on both.
  assert.equal(carried(before, some.source).none, 'same');
  const more = frozen(paint(some.source, 'front', [[5, 7], [6, 7]], PINK));
  for (const from of [before, some.source]) {
    const answer = carried(from, more);
    assert.deepEqual(countOf(answer.source, PINK), Array(6).fill(2));
    assert.deepEqual(countOf(answer.source, RED), [2, 0, 2, 2, 0, 2]);
    assert.deepEqual(answer.plays[0].left, []);
  }
});

// ---------- all of it, or none ----------
test('of a stroke with less than half of it in a picture nothing goes in there', () => {
  const plain = begun(person, 'hop'), stripe = [2, 3, 4, 5, 6, 7, 8, 9].map(c => [c, 7]), { art } = playOf(plain).pictures[0], row = PERSON.length - 7;
  // (In its first picture somebody colored five of the eight, in its third four.)
  const colored = n => Object.fromEntries(stripe.slice(0, n).map(([c]) => [`${c + art[0].length / 2 - 6},${art.length - row}`, 'H']));
  const before = touched(touched(plain, 0, colored(5)), 0, {}), after = frozen(paint(before, 'front', stripe, RED)), answer = carried(before, after);
  assert.deepEqual(countOf(answer.source, RED)[0], 0);
  assert.deepEqual(answer.plays[0].left, [{ i: 0, why: 'theirs', squares: 8 }]);
  const four = touched(plain, 0, colored(4)), its = carried(four, frozen(paint(four, 'front', stripe, RED)));
  assert.deepEqual(countOf(its.source, RED)[0], 4);
  assert.deepEqual(its.plays[0].left, [{ i: 0, why: 'theirs', squares: 4 }]);
});

test('an eye goes in with all of its squares or not at all', () => {
  const plain = begun(person, 'hop'), { art } = playOf(plain).pictures[0], row = art.findIndex(one => one.includes('K')), [left] = [art[row].indexOf('K')];
  // Its eyes get another color, square by square. In its first picture the upper half of one eye has a color of somebody's own.
  const before = touched(plain, 0, { [`${left},${row}`]: 'H' }), eyes = [[4, 3], [4, 4], [7, 3], [7, 4]], after = frozen(paint(before, 'front', eyes, PINK)), answer = carried(before, after);
  assert.deepEqual(countOf(answer.source, PINK), [2, ...countOf(begun(paint(person, 'front', eyes, PINK), 'hop'), PINK).slice(1)]);
  const now = answer.source.plays[0].pictures[0].art;
  assert.deepEqual([now[row][left], now[row + 1][left]], ['H', 'K'], 'that eye is as it was');
  assert.deepEqual(answer.plays[0].left.map(({ i, squares }) => [i, squares]), [[0, 2]]);
});

// ---------- squares that are gone ----------
test('what is erased on the companion is erased in the pictures', () => {
  // (A bald spot on top, and a hole in the shirt.)
  for (const squares of [[[3, 0], [4, 0]], [[5, 8], [6, 8]]]) for (const [way, view] of [['hop', 'front'], ['breathe', 'front'], ['wave', 'front']]) {
    const before = begun(person, way, { view }), after = frozen(paint(before, 'front', squares, null)), answer = carried(before, after);
    assert.deepEqual(seen(answer.source), seen(begun(paint(person, 'front', squares, null), way, { view })), `${way} ${squares}`);
    assertKept(before, after, answer, `${way} ${squares}`);
  }
  const plain = begun(person, 'hop'), { art } = playOf(plain).pictures[0], before = touched(plain, 0, { [`${art[0].indexOf('H') + 0},0`]: 'R' }), after = frozen(paint(before, 'front', [[3, 0], [4, 0]], null)), answer = carried(before, after);
  assert.equal(answer.source.plays[0].pictures[0].art.flatMap(row => [...row]).filter(ch => ch === 'R').length, before.plays[0].pictures[0].art.flatMap(row => [...row]).filter(ch => ch === 'R').length, 'but not what somebody colored there');
});

// ---------- room ----------
test('a horn: all pictures of that animation grow by the same at the same edges, and the head goes along', () => {
  for (const [way, view] of [['hop', 'front'], ['wave', 'front'], ['breathe', 'front'], ['hop', 'side']]) {
    const before = begun(person, way, { view }), after = frozen(withHorn(before)), answer = carried(before, after), about = `${way} ${view}`, sizes = new Set(answer.source.plays[0].pictures.map(({ art }) => `${art[0].length} ${art.length}`));
    assert.equal(sizes.size, 1, about);
    // (A beginning leaves another number of empty rows.)
    const plain = rows => { const all = rows.map(one => one.filter(row => /#/.test(row))); return all; };
    assert.deepEqual(plain(seen(answer.source)), plain(seen(begun(withHorn(person), way, { view }))), about);
    assertKept(before, after, answer, about);
  }
  const plain = begun(person, 'hop'), before = frozen(cleanSource({ ...plain, plays: [{ ...plain.plays[0], pictures: plain.plays[0].pictures.map((one, i) => ({ ...one, head: { cols: [4, 6], top: i } })) }] })), answer = carried(before, frozen(withHorn(before)));
  const [was, now] = [before, answer.source].map(source => source.plays[0].pictures), more = now[0].art.length - was[0].art.length;
  assert.ok(more > 0);
  assert.deepEqual(now.map(({ head }) => head), was.map(({ head }) => ({ cols: head.cols, top: head.top + more })));
});

test('flying it is exactly as large as its drawing, also with a horn', () => {
  const ghost = frozen(drawing(['..WWWW..', '.WWWWWW.', '.WKWWKW.', '.WWWWWW.', '.WWWWWW.', '.W.WW.W.'], { kind: 'floats', colors: { W: '#eeeeff', K: '#1b2a40' }, eyes: marked([2, 2, 2, 2], [5, 2, 5, 2]) }));
  const horn = source => paint(resize(source, 'front', { top: 2 }), 'front', [[3, 1], [3, 0]], RED);
  for (const view of ['front', 'side']) {
    const before = begun(ghost, 'breathe', { as: 'fly', view });
    for (const [about, stroke] of Object.entries({ nose: source => paint(source, 'front', [[3, 3], [4, 3]], RED), horn })) {
      const after = frozen(stroke(before)), answer = carried(before, after), size = ({ front }) => [front.art[0].length, front.art.length];
      assert.ok(answer.source, `${about} ${view}: ${answer.none}`);
      if (view === 'front') for (const { art } of answer.source.plays[0].pictures) assert.deepEqual([art[0].length, art.length], size(after), about);
      assert.ok(answer.plays.some(({ pictures }) => pictures.length), about);
      assertKept(before, after, answer, `${about} ${view}`);
    }
  }
});

test('what would be larger than a picture can be isn\'t carried, and it says so', () => {
  const tall = frozen(drawing([...Array(44).fill('BBBBBB')], { colors: { B: '#3db4f5' } })), before = begun(tall, 'hop'), horn = source => paint(resize(source, 'front', { top: 4 }), 'front', [[3, 0], [3, 1], [3, 2], [3, 3]], RED), after = frozen(horn(before)), answer = carried(before, after);
  assert.equal(answer.none, 'nowhere');
  // (Beside one that has room it's told.)
  const both = begun(before, 'still', { n: 2 }), its = frozen(horn(both)), some = carried(both, its);
  assert.deepEqual(some.plays.map(({ id, pictures, left }) => [id, pictures.length, [...new Set(left.map(({ why }) => why))]]), [[playId(1), 0, ['size']], [playId(2), 1, []]]);
  assertKept(both, its, some, 'one of two');
});

// ---------- colors ----------
test('in every skin a square that went in looks as the one it comes from', () => {
  const skins = [1, 2, 3].map(n => coloredFor(person, n, { id: skinId(n) })), source = frozen(skins.reduce((all, skin) => addSkin(all, skin), person)), strokes = { nose: withNose, 'in a color it has': one => paint(one, 'front', NOSE, COLORS.R), arm: one => paint(one, 'front', [[1, 7], [2, 7]], COLORS.H) };
  for (const [about, stroke] of Object.entries(strokes)) {
    const before = begun(source, 'hop'), after = frozen(stroke(before)), answer = carried(before, after), begunNow = begun(frozen(stroke(source)), 'hop');
    assert.ok(answer.source, about);
    for (const key of ['original', ...skins.map(({ id }) => id)]) assert.deepEqual(shownIn(answer.source, key), shownIn(begunNow, key), `${about}, ${key}`);
    assertKept(before, after, answer, about);
  }
});
// What a letter of a picture goes along with, and its own color: that is what a skin asks of it. (In the pictures the letters can have other names.)
function shownIn(source, key) {
  const { design } = made(source), look = lookFor(design, key), [play] = design.plays, body = look.design?.body ?? design.body;
  return play.steps.map(([name]) => body.variants[name].art.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : look.color(`@${ch}`, c, r, 0))).join(' ')));
}

test('a letter that means something else in that animation gets another one, and with none left it says so', () => {
  // (Its animation has a color of its own in the letter that the next new color of the companion gets.)
  const plain = begun(person, 'hop', { does: work => { const { art } = work.row().pictures[0]; work.show(0); work.choose(ANEW); work.press([art[0].indexOf('H') < 0 ? 5 : art[0].indexOf('H'), 0]); } }), after = frozen(withNose(plain)), answer = carried(plain, after);
  assert.deepEqual([countOf(answer.source, RED), countOf(answer.source, ANEW)], [Array(6).fill(2), countOf(plain, ANEW)]);
  // 64 letters, all of them in use.
  const others = [...PAINT_LETTERS].filter(ch => !COLORS[ch]), rows = Array.from({ length: 5 }, (_, r) => others.slice(r * 12, r * 12 + 12).join('').padEnd(12, others[0]));
  const full = follows => frozen(cleanSource({ ...person, colors: { ...COLORS, ...Object.fromEntries(others.map((ch, i) => [ch, `#0000${(i + 16).toString(16)}`])) }, ...(follows && { follows }), plays: [flat('idle', [[...rows, ...PERSON]])], picks: { idle: [playId(1)] } }));
  assert.equal(Object.keys(full().colors).length, 64);
  const before = full({ R: 'R' }), shirt = frozen(paint(before, 'front', NOSE, COLORS.R)), same = carried(before, shirt);
  assert.equal(same.squares, 2, 'a color it has takes none');
  assertKept(before, shirt, same, 'with 64 colors');
  // (There the shirt has a color of its own, which stays in a skin that colors the shirt. The nose is the shirt's, so it needs another letter.)
  const two = frozen(cleanSource({ ...full(), plays: [...full().plays, flat('idle', [PERSON.map(row => row.replaceAll('R', '.'))], { n: 2 })] })), some = carried(two, frozen(paint(two, 'front', NOSE, COLORS.R)));
  assert.deepEqual(some.plays?.[0], { id: playId(1), pictures: [], left: [{ i: 0, why: 'colors', squares: 2 }] });
  assert.equal(paint(before, 'front', NOSE, RED), before, 'there is no room for one more color, so nobody gets that far');
});

// ---------- piece by piece ----------
test('in pieces it says the same, a newer one leaves nothing of the one before, and nothing it was given is changed', () => {
  const before = begun(begun(begun(person, 'hop'), 'wave', { n: 2 }), 'step', { view: 'side', n: 3 }), carry = openCarry(before, { build }), after = frozen(withNose(before)), other = frozen(withHorn(before)), whole = carried(before, after);
  const all = (source, n = Infinity) => { let answer, asked = 0; while (asked++ < n && !(answer = carry.look(source, 0))) ; return [answer, asked]; };
  const [answer, asked] = all(after);
  assert.ok(asked > 10, `${asked} pieces`);
  assert.deepEqual(answer, whole);
  assert.equal(carry.look(after, 0), answer, 'the same object, at once');
  assert.deepEqual(all(other)[0], carried(before, other));
  // Dropped halfway, for another one and back.
  assert.equal(all(frozen(withNose(before, NOSE, PINK)), 5)[0], undefined);
  const [again, few] = all(after);
  assert.deepEqual(again, whole);
  assert.ok(few < asked, `the pictures are known by now: ${few} pieces, not ${asked}`);
});

test('front and side drawn, each by itself', () => {
  const both = frozen(cleanSource({ ...person, side: { from: 'drawn', ...person.front } })), before = begun(begun(both, 'hop'), 'hop', { view: 'side', n: 2 }), after = frozen(paint(before, 'side', NOSE, RED)), answer = carried(before, after);
  assert.deepEqual(answer.plays.map(({ id }) => id), [playId(2)]);
  assert.deepEqual(countOf(answer.source, RED, 2), Array(6).fill(2));
  assertKept(before, after, answer, 'side');
  assert.ok(viewOf(after, 'side') && standingFigure(made(after).design, 'side', { colors: after.colors }));
});

test('thin arms and legs: Clawd', () => {
  const clawd = frozen(cleanSource(read('./maker/clawd.json')));
  for (const [way, view] of [['hop', 'front'], ['step', 'side'], ['wave', 'side'], ['breathe', 'front']]) {
    const nose = source => { const { art } = source.front, row = Math.floor(art.length / 2), col = Math.floor(art[0].length / 2); return paint(source, 'front', [[col - 1, row], [col, row]], RED); }, before = begun(clawd, way, { view }), after = frozen(nose(before)), answer = carried(before, after);
    assert.ok(answer.source, `${way} ${view}: ${answer.none}`);
    assert.deepEqual(seen(answer.source), seen(begun(nose(clawd), way, { view })), `${way} ${view}`);
    assertKept(before, after, answer, `${way} ${view}`);
  }
});

// ---------- held against what a beginning gives ----------
// Squares counted from the middle and the ground -> the color one sees there. under: how far under the ground the last row is (flying).
const onGround = (art, colorOf, under = 0) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c - Math.floor(row.length / 2)},${r - art.length + 1 + under}`, colorOf(ch).slice(0, 7).toLowerCase()]]))));
const shifted = (squares, [dc, dr]) => new Map([...squares].map(([at, color]) => { const [c, r] = at.split(',').map(Number); return [`${c + dc},${r + dr}`, color]; }));
const differing = (one, other) => [...new Set([...one.keys(), ...other.keys()])].filter(at => one.get(at) !== other.get(at));
// (The nearest first: what is made from the front stands a column further on when it got wider.)
const SHIFTS = [[0, 0], [1, 0], [-1, 0], [2, 0], [-2, 0], [0, -1], [0, 1], [0, -2], [0, -3], [1, -3], [-1, -3]];
const nearestTo = (squares, truth) => SHIFTS.map(by => shifted(squares, by)).map(one => [one, differing(one, truth).length]).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
const bareOf = ({ plays, follows, skins, ...source }) => ({ ...source, picks: {} });

// How each picture of an animation begun without a stroke, and carried it into, is beside the one begun with it: "exact"; "stroke" (it's there, but arms or eyes
// that the build step moved with it aren't); "lacking"; "odd", squares that were changed and aren't right. Pictures a beginning made in another way are left out.
function beside(before, after, view, way) {
  const [was, is] = [before, after].map(source => { const { design } = made(bareOf(source)), stands = design && standingFigure(design, view, { colors: source.colors }); return { design, stands, begun: stands && begin(way, stands, { design, view, floats: source.kind === 'floats' }) }; });
  if (!was.begun || was.begun.pictures.length !== is.begun?.pictures.length) return null;
  const put = keepPlay(after, { play: { id: playId(1), name: 'One', ...was.begun }, colors: was.stands.colors, follows: was.stands.follows });
  if (put.problem) return null;
  const answer = carried(before, put.source), now = answer.source ?? put.source, flies = was.begun.as === 'fly', colorsOf = ({ colors }) => ch => colors[ch], isStroke = color => color === STROKE || color === SECOND;
  const rest = nearestTo(onGround(was.stands.art, colorsOf(was.stands)), onGround(is.stands.art, colorsOf(is.stands))), done = new Set(differing(rest, onGround(is.stands.art, colorsOf(is.stands))).map(at => onGround(is.stands.art, colorsOf(is.stands)).get(at)));
  const states = was.begun.pictures.map(({ art }, i) => {
    const truth = onGround(is.begun.pictures[i].art, colorsOf(is.stands), flies ? -is.stands.under : 0), plain = nearestTo(onGround(art, colorsOf(was.stands), flies ? -was.stands.under : 0), truth);
    if (!differing(plain, truth).every(at => done.has(truth.get(at)))) return null;
    const ours = nearestTo(onGround(now.plays[0].pictures[i].art, colorsOf(now), flies && answer.source ? -is.stands.under : 0), truth), wrong = differing(ours, truth), old = nearestTo(plain, ours);
    return !wrong.length ? 'exact' : wrong.some(at => ours.get(at) !== old.get(at)) ? 'odd' : wrong.some(at => isStroke(truth.get(at))) || !isStroke([...done][0] ?? STROKE) ? 'lacking' : 'stroke';
  });
  return { states: states.filter(Boolean), answer, source: put.source };
}

test('every companion there is, as a copy, with strokes: its pictures are as a beginning would have made them', t => {
  const ways = ['hop', 'step', 'wave', 'breathe'], count = { drawn: { exact: 0, stroke: 0, lacking: 0, odd: 0 }, made: { exact: 0, stroke: 0, lacking: 0, odd: 0 } }, odd = [];
  let n = 0;
  for (const [name, of] of everybody()) {
    const source = of();
    if (!source) continue;
    n++;
    for (const painted of ['front', 'side']) {
      const strokes = Object.entries(strokesOn(source, painted)), some = process.env.EVERY ? strokes : [0, 3].map(k => strokes[(n + k + (painted === 'side' ? 1 : 0)) % strokes.length]).filter(Boolean);
      some.forEach(([stroke, after], k) => {
        for (const view of painted === 'front' && !viewOf(source, 'side') && !source.faces ? ['front', 'side'] : [painted]) for (const way of process.env.EVERY ? ways : [ways[(n + k) % ways.length]]) {
          const got = beside(source, after, view, way), its = view === painted ? count.drawn : count.made;
          for (const state of got?.states ?? []) its[state]++;
          if (got?.states.includes('odd')) odd.push(`${name} ${stroke} ${painted}→${view} ${way}`);
        }
      });
    }
  }
  const share = (its, ...states) => states.reduce((sum, state) => sum + its[state], 0) / Object.values(its).reduce((a, b) => a + b, 0);
  t.diagnostic(`${n} companions; ${JSON.stringify(count)}; odd: ${odd.join(', ')}`);
  assert.ok(n > 140, `${n} companions`);
  assert.ok(share(count.drawn, 'exact') > 0.93 && share(count.drawn, 'exact', 'stroke') > 0.95, `on a drawing: ${JSON.stringify(count.drawn)}`);
  assert.ok(share(count.made, 'exact', 'stroke') > 0.92, `on a side made from the front: ${JSON.stringify(count.made)}`);
  for (const its of Object.values(count)) assert.ok(share(its, 'odd') < 0.02, `odd ones: ${odd.join(', ')}`);
});

// ---------- by chance ----------
test('companions, animations and strokes by chance: nothing of anybody\'s is lost, and what went in is as its square is, in each skin', t => {
  const count = { something: 0, squares: 0, same: 0, nowhere: 0, different: 0 };
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const about = `SEED=${seed} RUNS=1`, plain = seed % 3 ? anyWalker(seed) : anySource(seed);
    // (In each animation somebody colored some squares in colors that nothing else has.)
    let before = plain;
    for (const [n, as] of [[1, 'idle'], [2, plain.kind === 'floats' ? 'fly' : 'walk'], [3, 'sleep']]) { const one = animated(before, as, seed * 3 + n, { id: playId(n), squares: seed % 4 }); if (one) before = given(before, one); }
    if (!before.plays) continue;
    before = frozen([1, 2].reduce((source, n) => addSkin(source, coloredFor(plain, seed * 2 + n, { id: skinId(n) })), before));
    const views = before.side.from === 'drawn' ? ['front', 'side'] : ['front'], after = frozen(Array.from({ length: 1 + seed % 2 }).reduce((source, _, i) => anyStroke(source, views[(seed + i) % views.length], seed * 2 + i), before));
    const answer = carried(before, after);
    if (answer.none) { count[answer.none]++; continue; }
    count.something++;
    count.squares += answer.squares;
    assertKept(before, after, answer, about);
    assertTheirs(plain, after, answer, about);
    assertSkins(before, after, answer, about);
  }
  t.diagnostic(JSON.stringify(count));
  assert.ok(count.something > RUNS * 0.4 || RUNS < 20, JSON.stringify(count));
});

// Every square in a color that somebody only gave a picture is there after as before, as many in each picture.
function assertTheirs(plain, after, answer, about) {
  const own = new Set(Object.keys(after.colors).filter(ch => !Object.hasOwn(plain.colors, ch) && !lettersOf({ pictures: [after.front, after.side].filter(one => one?.art) }).has(ch))), theirs = ({ art }) => art.map((row, r) => [...row].flatMap((ch, c) => (own.has(ch) ? [`${ch}${c - Math.floor(row.length / 2)},${r - art.length}`] : []))).flat();
  after.plays.forEach((play, k) => play.pictures.forEach((one, i) => {
    const [was, now] = [one, answer.source.plays[k].pictures[i]].map(theirs), into = answer.plays.find(({ id }) => id === play.id)?.pictures.find(its => its.i === i);
    assert.ok(now.length >= was.length, `${about}: ${play.name}, picture ${i}: ${was} and then ${now}`);
    if (!into) assert.equal(now.length, was.length, `${about}: ${play.name}, picture ${i}`);
  }));
}
// What went into a picture has, in the plain colors and in each skin, the color that the companion has there at a square that was changed.
function assertSkins(before, after, answer, about) {
  const [was, is] = [before, answer.source].map(source => made(source).design);
  for (const { id, pictures } of answer.plays) {
    const play = is.plays?.find(one => one.id === id), source = after.plays.find(one => one.id === id);
    if (!play) continue;                                       // (It doesn't suit that body, so it doesn't play.)
    const now = shown(is, 'original', play.view), changed = differing(nearestTo(shown(was, 'original', play.view), now), now);
    for (const key of ['original', skinId(1), skinId(2)]) {
      const rest = shown(is, key, play.view), should = new Set(changed.map(at => rest.get(at)));
      for (const { i, art } of pictures) {
        const old = source.pictures[i].art, [dc, dr] = offsetOf(old, art), drawn = shown(is, key, play.view, play, i);
        art.forEach((row, r) => [...row].forEach((ch, c) => {
          if (ch === '.' || old[r - dr]?.[c - dc] === ch) return;
          const at = `${c - Math.floor(row.length / 2)},${r - art.length + 1}`, color = drawn.get(at);
          if (play.as !== 'fly' && color !== undefined) assert.ok(should.has(color), `${about}: ${source.name}, picture ${i}, ${at} in ${key} is ${color}, not one of ${[...should]}`);
        }));
      }
    }
  }
}
// How many columns and rows a picture got at the left and on top: with those most of its squares are as before.
function offsetOf(old, art) {
  let best = [0, 0], most = -1;
  for (let dr = Math.min(0, art.length - old.length); dr <= Math.max(0, art.length - old.length); dr++) for (let dc = Math.min(0, art[0].length - old[0].length); dc <= Math.max(0, art[0].length - old[0].length); dc++) {
    const same = old.reduce((n, row, r) => n + [...row].filter((ch, c) => ch !== '.' && art[r + dr]?.[c + dc] === ch).length, 0);
    if (same > most) { most = same; best = [dc, dr]; }
  }
  return best;
}
// What the engine draws of it in a skin, squares counted from the middle and the ground: when it stands, or in a picture of an animation.
function shown(design, key, view, play, i) {
  const look = lookFor(design, key), worn = look.design || design, { design: still, pose } = standsAtRest(worn, view), all = [];
  const { layers } = buildCompanion(still, { ...pose, eyeColors: look.eyes, ...(play && { variant: play.steps[i][0], ...shapeIn(design, play, i) }) }, 0);
  const put = (c, r, [, , tag, ink]) => all.push([c, r, colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase()]);
  for (const { px, limb } of layers) if (px) for (const q of px) put(q[0], q[1], q); else for (const [c, r, at] of underLimb(limb)) put(c, r, limb.px[at]);
  const { lowest } = figureOf(design, view);
  return new Map(all.map(([c, r, color]) => [`${c},${r - lowest}`, color]));
}
