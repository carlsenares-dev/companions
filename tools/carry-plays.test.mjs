// What somebody colors on a companion that has animations goes into their pictures too (maker/carry-plays.js).
//   node --test tools/carry-plays.test.mjs        RUNS=500 for more companions by chance, SEED=1000 for others (or node tools/carry-plays.test.mjs 500 1000). EVERY=1, or the word every, holds every stroke and
//                                                 every beginning on every companion there is against what a beginning would give (a minute or two)
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mainOf, standsAtRest, underLimb } from '../engine/at-rest.js';
import { begin } from '../engine/beginnings.js';
import { colorOf } from '../engine/pixels.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { openCarry } from '../maker/carry-plays.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { restingOn } from '../maker/plans/plays.js';
import { KINDS, PAINT_LETTERS, addSkin, changeColor, cleanSource, keepPlay, lettersUsed, paint, pickedOf, playToOpen, resize, setKind, setPart, setSide, viewOf } from '../maker/source.js';
import { seedOf } from '../preview/gallery/random.js';
import { anySource, anyWalker, drawing, marked } from './lib/drawn-sources.mjs';
import * as outside from './lib/carry-outside.mjs';
import { animated, flat, given, heaviest, lettersOf, playId } from './lib/made-plays.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';
import { SECOND, STROKE, anyStroke, everybody, strokesOn, winners } from './lib/strokes.mjs';

const [runs, seed] = process.argv.slice(2).map(Number), RUNS = Number(process.env.RUNS) || runs || 120, SEED = Number(process.env.SEED) || seed || 0, EVERY = process.env.EVERY || process.argv.includes('every');
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const RED = STROKE, PINK = SECOND, ANEW = '#0badf0';
// begun: what openCarry is told of animations begun since `before` (on: those ids on that source).
const made = source => build(source, { name: 'Pebble' }), carried = (before, after, begun) => openCarry(before, { build }).look(after, Infinity, begun);
const on = (source, ...ids) => id => (ids.includes(id) ? source : undefined);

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
// Empty rows and columns shared by the pictures. Older files can include the editor's blank room.
function withPadding(source) {
  const [play, ...others] = source.plays;
  const pictures = play.pictures.map(({ art, head, ...one }) => ({
    ...one, art: [...Array(5).fill('.'.repeat(art[0].length + 6)), ...art.map(row => '...' + row + '...')],
    ...(head && { head: { cols: head.cols.map(c => c + 3), top: head.top + 5 } }),
  }));
  return frozen(cleanSource({ ...source, plays: [{ ...play, pictures }, ...others] }));
}
function roomOf(source, n = 1) {
  const arts = playOf(source, n).pictures.map(({ art }) => art), rows = arts.flat().filter(row => /[^.]/.test(row));
  return { top: Math.min(...arts.map(art => art.findIndex(row => /[^.]/.test(row)))), side: Math.min(...rows.flatMap(row => [row.search(/[^.]/), row.length - row.replace(/\.+$/, '').length])) };
}
function tight(source, n = 1) {
  const { top, side } = roomOf(source, n), cut = ({ head, ...one }) => ({ ...one, art: one.art.slice(top).map(row => row.slice(side, row.length - side)), ...(head && { head: { cols: head.cols.map(c => c - side), top: head.top - top } }) });
  return frozen(cleanSource({ ...source, plays: source.plays.map(play => (play.id !== playId(n) ? play : { ...play, pictures: play.pictures.map(cut) })) }));
}
// The colors one sees in the pictures of one, row by row. (Those of a letter that goes along with one of the companion are that one's.)
const seen = (source, n = 1) => { const colors = colorsIn(source); return playOf(source, n).pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? '.......' : colors[ch])).join(' '))); };
function colorsIn(source) { const { colors } = playToOpen(source, made(source).design); return Object.fromEntries(Object.entries(colors).map(([ch, color]) => [ch, color.slice(0, 7).toLowerCase()])); }
const countOf = (source, color, n = 1) => seen(source, n).map(rows => rows.join(' ').split(color).length - 1);
// Changes squares of one picture: { "column,row": letter }.
const touched = (source, i, squares, n = 1) => frozen(cleanSource({ ...source, plays: source.plays.map(play => (play.id !== playId(n) ? play : { ...play, pictures: play.pictures.map((one, k) => (k !== i ? one : { ...one, art: one.art.map((row, r) => [...row].map((ch, c) => squares[`${c},${r}`] ?? ch).join('')) })) })) }));
// What every answer with something in it keeps to, whatever was done.
function assertKept(before, after, answer, about) {
  assertSame(before, after, answer, about);
  assert.ok(carried(before, answer.source).none, `${about}: asked again there is nothing`);
}
function assertSame(before, after, answer, about) {
  assert.deepEqual(cleanSource(answer.source), answer.source, `${about}: read again it's the same`);
  assert.deepEqual({ ...answer.source, colors: 0, names: 0, plays: 0, follows: 0 }, { ...after, colors: 0, names: 0, plays: 0, follows: 0 }, `${about}: nothing else is different`);
  assert.deepEqual(answer.source.plays.map(({ pictures, ...rest }) => [rest, pictures.map(({ ms }) => ms)]), after.plays.map(({ pictures, ...rest }) => [rest, pictures.map(({ ms }) => ms)]), `${about}: names, order and speeds`);
  // (Only a color that nothing is drawn in any more isn't there, and its letter can be another one's by then. Not one that a skin speaks of.)
  const letters = new Set([...lettersUsed(answer.source), ...lettersOf({ pictures: answer.source.plays.flatMap(({ pictures }) => pictures) })]);
  const isDrawn = (ch, color) => lettersUsed(after).has(ch) || JSON.stringify(after.skins ?? []).includes(`"${ch}"`) || [...letters].some(one => answer.source.colors[one] === color);
  for (const [ch, color] of Object.entries(after.colors)) if (isDrawn(ch, color) && (letters.has(ch) || Object.hasOwn(answer.source.colors, ch))) assert.deepEqual([answer.source.colors[ch], answer.source.names?.[ch]], [color, after.names?.[ch]], `${about}: its color ${ch}`);
  assert.equal(answer.squares, answer.plays.reduce((n, { pictures }) => pictures.reduce((all, { squares }) => all + squares, n), 0), `${about}: how many squares`);
  for (const { id, pictures } of answer.plays) for (const { i, art } of pictures) assert.equal(answer.source.plays.find(play => play.id === id).pictures[i].art, art, `${about}: its pictures`);
  after.plays.forEach((play, k) => { const into = answer.plays.find(({ id }) => id === play.id); if (!into?.pictures.length) assert.equal(answer.source.plays[k], play, `${about}: an animation nothing goes into is the same one`); });
  const [now, then] = [answer.source, after].map(source => new Set((made(source).plays ?? []).map(({ id }) => id)));
  // (A picture with less than four squares counts as empty: engine/design-check.js. Of a companion of five squares one can be left like that.)
  const isEmpty = id => answer.source.plays.find(play => play.id === id).pictures.some(({ art }) => art.join('').replaceAll('.', '').length < 4);
  assert.deepEqual([...now].filter(id => !then.has(id) && !isEmpty(id)), [], `${about}: all of its animations play that played`);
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

test('who is tried goes by name: somebody new in the list takes the places they win, and nobody else is another one', () => {
  const all = everybody(), names = list => list.map(([name]) => name), days = list => Array.from({ length: 200 }, (_, day) => winners(list, `day ${day}`)[0][0]), some = list => names(winners(list, 'some of them', 28));
  assert.equal(some(all).length, 28);
  let won = 0;
  for (const name of ['a copy of somebody', 'a copy of another one', 'a copy of a third one']) for (const at of [0, 60, all.length]) {
    const more = all.toSpliced(at, 0, [name, () => null]), [was, now] = [all, more].map(days), others = some(more).filter(one => one !== name);
    won += now.filter(one => one === name).length;
    assert.deepEqual(now.filter(one => one !== name), was.filter((_, day) => now[day] !== name), `${name} at ${at}: each day`);
    assert.ok(others.length >= 27 && others.every(one => some(all).includes(one)), `${name} at ${at}: some of them`);
  }
  assert.ok(won > 0 && new Set(days(all)).size > 80, `${won} days, ${new Set(days(all)).size} of ${all.length}`);
});

// (As the editor does it: what the other kind has is looked for then, and on the way back too.)
const asKind = (source, kind) => ['front', 'side'].reduce((of, view) => foundAgain(of, view), setKind(source, kind));

test('another kind of body and back again is the same companion', () => {
  const kinds = new Set(), all = everybody(), copies = all.filter(([name]) => name.startsWith('a copy'));
  let trips = 0;
  for (const [name, make] of EVERY ? all : [...all.filter(one => !copies.includes(one)), ...winners(copies, 'some of them', 25)]) {
    const plain = make();
    if (!plain) continue;
    const before = begun(plain, 'hop'), { nose } = strokesOn(before, 'front'), straight = nose && carried(before, nose);
    if (!straight?.source) continue;
    for (const kind of KINDS.filter(kind => kind !== before.kind)) {
      const away = asKind(nose, kind);
      assert.deepEqual(carried(before, away), { none: 'different' }, `${name} as ${kind}`);
      const answer = carried(before, asKind(away, before.kind));
      assert.deepEqual([answer.none, answer.squares, answer.plays], [undefined, straight.squares, straight.plays], `${name} as ${kind} and as it was again`);
      kinds.add(`${before.kind} ${kind}`);
      trips++;
    }
  }
  assert.ok(trips > 50 && kinds.size === 6, `${trips} of them, ${[...kinds]}`);
});

test('another body, another side and parts somewhere else are too much to say which square is which', () => {
  const before = begun(begun(person, 'hop'), 'step', { view: 'side', n: 2 }), different = { none: 'different' };
  assert.deepEqual(carried(before, withNose(setKind(before, 'noLegs'))), different);
  assert.deepEqual(carried(before, withNose(setSide(before, { from: 'drawn', ...before.front }))), different);
  assert.deepEqual(carried(before, withNose(setPart(before, 'front', 'legs', marked([3, 10, 4, 13], [7, 10, 8, 13])))), different);
  // (Something hanging counts for one that walks as well.)
  assert.deepEqual(carried(before, withNose(setPart(before, 'front', 'hanging', marked([5, 7, 6, 9])))), different);
  const eyes = { how: 'added', style: 'bead', at: [[4, 3], [7, 3]], w: 1, h: 2, color: '#1b2a40' }, ready = begun(frozen(setPart(person, 'front', 'eyes', eyes)), 'hop');
  assert.deepEqual(carried(ready, withNose(setPart(ready, 'front', 'eyes', { ...eyes, at: [[4, 2], [7, 2]] }))), different);
  const motley = [RED, PINK, ANEW, '#00ff00'].reduce((source, color, i) => paint(source, 'front', PERSON.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && (c + r) % 4 === i ? [[c, r]] : []))), color), before);
  assert.deepEqual(carried(before, motley), different, 'most of it in other colors, here and there');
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
  // Two pixels on that shirt are a thing of their own, also in a picture where somebody colored most of the shirt.
  const { art } = playOf(before).pictures[0], shirt = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'R' ? [[c, r]] : []))), low = Math.max(...shirt.map(q => q[1])), pocket = [5, 6].map(c => c + art[0].length / 2 - 6);
  const mostly = touched(before, 0, Object.fromEntries(shirt.filter(([c, r]) => r !== low - 1 || !pocket.includes(c)).slice(0, 28).map(at => [String(at), 'T']))), both = frozen(paint(changeColor(mostly, 'R', '#0044ff'), 'front', [[5, 8], [6, 8]], RED)), its = carried(mostly, both);
  assert.deepEqual(countOf(its.source, RED), Array(6).fill(2));
});

test('on a side made from the front what the build step moves for a stroke stays where it is in the pictures', () => {
  // Clawd's side is made from its front. With a tail its eyes are somewhere else on it, and one of its arms.
  const clawd = frozen(cleanSource(read('./maker/clawd.json'))), before = begun(clawd, 'hop', { view: 'side' }), after = frozen(paint(resize(before, 'front', { right: 3 }), 'front', [[14, 1], [15, 1], [16, 1]], RED)), answer = carried(before, after);
  const [was, is] = [before, after].map(source => shown(made(source).design, 'original', 'side')), others = source => seen(source).map(rows => rows.join(' ').split(' ').filter(color => color[0] === '#' && color !== RED).sort());
  assert.ok(differing(nearestTo(was, is), is).filter(at => is.get(at) !== RED).length > 2, 'the side is another one');
  assert.ok(countOf(answer.source, RED).every(n => n >= 2), String(countOf(answer.source, RED)));
  for (const [i, colors] of others(answer.source).entries()) assert.ok(others(before)[i].length - colors.length <= 1, `picture ${i}: the tail lies over its arm at most`);
  assertKept(before, after, answer, 'tail');
});

test('a ready arm that stands further out by now does so in the pictures too, with what moved it where it was', () => {
  const armed = frozen(setPart(setPart(person, 'front', 'arms', { how: 'none' }), 'front', 'arms', { how: 'added', style: 'block', row: 7, width: 2, length: 3, color: '#00aa55', hand: '#00aa55' })), its = begun(armed, 'hop');
  const right = (long, rows) => source => paint(resize(source, 'front', { right: long }), 'front', rows.flatMap(r => Array.from({ length: long }, (_, i) => [11 + i, r])), RED), left = (long, rows) => source => paint(resize(source, 'front', { left: long }), 'front', rows.flatMap(r => Array.from({ length: long }, (_, i) => [1 + i, r])), RED);
  const strokes = { 'a tail': right(4, [9]), 'a tail to the left': left(4, [9]), wider: right(2, [6, 7, 8, 9]), 'wider at the left': left(2, [6, 7, 8, 9]), 'a pixel wider': right(1, [7, 8]) };
  for (const [about, stroke] of Object.entries(strokes)) for (const way of ['hop', 'wave', 'breathe']) assert.deepEqual(new Set(beside(armed, frozen(stroke(armed)), 'front', way).states), new Set(['exact']), `${about}, ${way}`);
  // (Not where something of somebody's own is in its way, and not where the tail itself doesn't go in.)
  const tail = frozen(right(4, [9])(its)), { art: rows } = playOf(its).pictures[0], ARM = Object.keys(its.colors).find(ch => its.colors[ch] === '#00aa55'), row = rows.findIndex(one => one.includes(ARM)), edge = rows[row].lastIndexOf(ARM);
  const roomy = frozen(cleanSource({ ...its, plays: its.plays.map(play => ({ ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(line => `....${line}....`) })) })) })), furthest = (source, color) => Math.max(...seen(source)[0].map(line => line.split(' ').lastIndexOf(color))), reach = source => furthest(source, '#00aa55') - furthest(source, COLORS.K);
  for (const [about, squares, squaresIn] of [['in its way', { [`${edge + 8},${row}`]: 'H' }, 4], ['no tail', { [`${edge + 3},${row + 2}`]: 'H', [`${edge + 4},${row + 2}`]: 'H', [`${edge + 5},${row + 2}`]: 'H' }, 0]]) {
    const before = touched(roomy, 0, squares), after = frozen(cleanSource({ ...tail, plays: before.plays })), answer = carried(before, after);
    assert.equal(countOf(answer.source, RED)[0], squaresIn, about);
    assert.equal(reach(answer.source), reach(before), about);
    assert.ok(countOf(answer.source, RED).slice(1).every(n => n === 4), about);
    assertKept(before, after, answer, about);
  }
  // (A copy of ours holds its arms out when it lands, over where the tail begins, so they can't go anywhere. The tail lies over them, as it does at rest.)
  const panda = everybody().find(([name]) => name === 'a copy of panda')[1]();
  assert.deepEqual(beside(panda, strokesOn(panda, 'front').tail, 'front', 'hop').answer.plays[0].pictures.map(({ squares }) => squares), Array(6).fill(3));
  // (Another one's arm lies over the edge of its body, and would leave a notch there. It stays, and the tail begins beside it, whole.)
  const excel = everybody().find(([name]) => name === 'a copy of excel')[1](), beginning = begun(excel, 'hop', { view: 'side' }), { side, colors } = strokesOn(beginning, 'side').tail, long = frozen(cleanSource({ ...beginning, side, colors: { ...beginning.colors, ...colors } })), beyond = carried(beginning, long);
  assert.deepEqual([countOf(beyond.source, RED), beyond.plays[0].left], [Array(6).fill(3), []]);
  assert.deepEqual(seen(beyond.source).map(rows => rows.join(' ').split(' ').filter(color => color[0] === '#' && color !== RED).sort()), seen(beginning).map(rows => rows.join(' ').split(' ').filter(color => color[0] === '#').sort()), 'nothing of it is gone');
  assert.equal(Object.values(beyond.source.colors).filter(color => color === RED).length, 1, 'one letter for it');
  assertKept(beginning, long, beyond, 'over the edge of its body');
  // Somebody's own color on that arm stays, also where the tail lies over it.
  const { art } = playOf(its).pictures[0], low = art.findLastIndex(row => row.includes(ARM)), dotted = touched(its, 0, { [`${art[low].lastIndexOf(ARM)},${low}`]: 'H' });
  const over = carried(dotted, frozen(cleanSource({ ...tail, plays: dotted.plays })));
  assert.equal(over.source.plays[0].pictures[0].art.join('').split('H').length, dotted.plays[0].pictures[0].art.join('').split('H').length);
});

test('an arm in front of its body that stands elsewhere by a column by now is nothing somebody did', () => {
  // (Its arms stand by the middle of its drawing, and that is elsewhere once a tail makes the drawing wider.)
  const zombie = everybody().find(([name]) => name === 'a copy of zombie')[1](), after = strokesOn(zombie, 'side').tail;
  for (const way of ['hop', 'breathe']) {
    const { answer, states } = beside(zombie, after, 'side', way);
    assert.ok(answer.plays[0].pictures.length > 1 && answer.plays[0].pictures.every(({ squares }) => squares <= 3), `${way}: ${answer.plays[0].pictures.map(({ squares }) => squares)}`);
    assert.ok(!states.includes('odd'), way);
  }
});

test('on a side made from the front a tail or more of the body goes up to the body, which stays as wide as it is in the pictures', () => {
  const round = frozen(cleanSource(read('../maker/shapes.json').round)), before = begun(round, 'hop', { view: 'side' }), bodyOf = source => [...shown(made(source).design, 'original', 'side').values()].filter(color => color !== RED).length;
  for (const [stroke, high] of [['tail', 1], ['wider', 8]]) {
    const { front, side, colors } = strokesOn(round, 'front')[stroke], after = frozen(cleanSource({ ...before, front, side, colors: { ...before.colors, ...colors } })), answer = carried(before, after);
    assert.ok(bodyOf(after) > bodyOf(before), 'its side has got more than what was colored');
    for (const [i, rows] of seen(answer.source).entries()) {
      const red = rows.map(row => row.split(' ')).filter(row => row.includes(RED));
      assert.equal(red.length, high, `${stroke}, picture ${i}`);
      for (const row of red) assert.equal(row[row.indexOf(RED) - 1][0], '#', `${stroke}, picture ${i}: ${row.join(' ')}`);
    }
    assertKept(before, after, answer, `${stroke} on a made side`);
  }
});

test('a tail goes where the body beside it went, and nowhere when that isn\'t there', () => {
  const tail = source => paint(resize(source, 'front', { right: 3 }), 'front', [[10, 4], [11, 4], [12, 4]], RED), plain = begun(person, 'hop'), { art } = playOf(plain).pictures[0], row = art.findLastIndex(one => one.includes('K')), last = art[row].lastIndexOf('S');
  assert.deepEqual(countOf(carried(plain, frozen(tail(plain))).source, RED), Array(6).fill(3));
  // In its first picture somebody erased that side of its face, or only the pixel beside the tail (then it would touch the face at a corner).
  for (const gone of [[-2, -1, 0].flatMap(r => [[last, row + r], [last - 1, row + r]]), [[last, row]]]) {
    const before = touched(plain, 0, Object.fromEntries(gone.map(at => [String(at), '.']))), after = frozen(tail(before)), answer = carried(before, after);
    assert.deepEqual(countOf(answer.source, RED), [0, 3, 3, 3, 3, 3], `${gone.length} erased`);
    assert.deepEqual(answer.plays[0].left, [{ i: 0, why: 'unsure', squares: 3 }]);
    assertKept(before, after, answer, `${gone.length} erased`);
  }
  // From the side Clawd holds an arm out where the tail begins, and lifts it in a wave. The tail stays beside its eyes.
  const clawd = frozen(cleanSource(read('./maker/clawd.json'))), before = begun(clawd, 'wave', { view: 'side' }), after = frozen(paint(resize(before, 'front', { right: 3 }), 'front', [[14, 1], [15, 1], [16, 1]], RED)), answer = carried(before, after), eye = colorsIn(answer.source).K;
  for (const [i, rows] of seen(answer.source).entries()) for (const one of rows) if (one.includes(RED)) assert.ok(one.includes(eye), `picture ${i}: ${one}`);
});

test('a row that was left out: a picture somebody made is read so that what was colored has its place', () => {
  // (Three rows of its shirt are alike, and one of them is missing here. Nobody can say which.)
  const before = frozen(cleanSource({ ...person, plays: [flat('idle', [['.'.repeat(12), ...PERSON.toSpliced(7, 1)]])], picks: { idle: [playId(1)] } }));
  for (const row of [6, 7, 8]) {
    const after = frozen(paint(before, 'front', [[5, row], [6, row]], RED)), answer = carried(before, after);
    assert.equal(answer.squares, 2, `row ${row}: ${answer.none}`);
    assertKept(before, after, answer, `row ${row}`);
  }
  // Four rows of this one are alike, so it has as many places to begin from.
  const rows = ['.BBBB.', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'BBBBBB', 'BBBBBB', 'BBBBBB'], plain = frozen(cleanSource({ ...drawing(rows, { eyes: marked([1, 2, 1, 2], [4, 2, 4, 2]) }), plays: [flat('idle', [['......', ...rows.toSpliced(4, 1)]])], picks: { idle: [playId(1)] } }));
  for (const row of [3, 4, 5]) assert.equal(carried(plain, frozen(withNose(plain, [[2, row], [3, row]]))).squares, 2, `row ${row} of 7`);
  // What was colored on that row, or beside it, isn't missing there, also not where the row reached further than those around it.
  const broad = ['...BBBB...', '..BBBBBB..', '..BKBBKB..', '..BBBBBB..', '.RRRRRRRR.', '..BBBBBB..', '..BBBBBB..', '..BB..BB..'], without = ['..........', ...broad.toSpliced(4, 1)], its = frozen(cleanSource({ ...drawing(broad, { eyes: marked([3, 2, 3, 2], [6, 2, 6, 2]) }), plays: [flat('idle', [broad, without])], picks: { idle: [playId(1)] } }));
  for (const [about, squares] of Object.entries({ stripe: [1, 2, 3, 4, 5, 6, 7, 8], tail: [9], both: [1, 2, 3, 4, 5, 6, 7, 8, 9] })) {
    const answer = carried(its, frozen(paint(its, 'front', squares.map(c => [c, 4]), RED)));
    assert.deepEqual([countOf(answer.source, RED), answer.plays[0].left], [[squares.length, 0], []], about);
  }
});

test('its animations are for a drawing one column narrower: a nose goes into them all the same', () => {
  // (Somebody colored a tail and didn't want that in the animations.)
  const small = frozen(drawing(['.BBBB.', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'BBBBBB'], { eyes: marked([1, 2, 1, 2], [4, 2, 4, 2]) })), before = frozen(paint(resize(begun(small, 'hop'), 'front', { right: 1 }), 'front', [[6, 3]], PINK)), after = frozen(withNose(before, [[2, 3], [3, 3]])), answer = carried(before, after);
  assert.equal((mainOf(made(before).design, 'front')[0].length - playOf(before).pictures[0].art[0].length) % 2 === 0, false, 'one is odd and the other even');
  assert.ok(answer.source, answer.none);
  // (Twice it lands, and the row of its nose isn't there.)
  assert.deepEqual([countOf(answer.source, RED), countOf(answer.source, PINK)], [countOf(begun(withNose(small, [[2, 3], [3, 3]]), 'hop'), RED), Array(6).fill(0)]);
  assert.deepEqual([countOf(answer.source, RED).filter(n => n === 2).length, answer.plays[0].left], [4, []]);
  assertKept(before, after, answer, 'narrower');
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

test('a pixel somebody colored in a picture stays, also in a color the companion has in a row that is missing there, when that row is colored', () => {
  const colors = { B: '#3db4f5', K: '#1b2a40', Y: '#efbe51', G: '#4caf50', T: '#3d5a80', O: '#33272a' }, eyes = marked([1, 1, 1, 1], [4, 1, 4, 1]);
  // Each: what is colored by hand in the second picture, in which color, and what then on the companion. (Counted without the room around it, and done with and without that.)
  const breathes = source => tight(begun(source, 'breathe')), kept = (source, hand, ch, squares, name) => {
    const roomy = withPadding(begun(source, 'breathe')), { top, side } = roomOf(roomy);
    assert.ok(top && side);
    const [one, other] = [[roomy, side, top, `${name}, with room`], [tight(roomy), 0, 0, name]].map(([plain, dc, dr, about]) => {
      const those = hand.map(([c, r]) => [c + dc, r + dr]), before = touched(plain, 1, Object.fromEntries(those.map(at => [String(at), ch]))), after = frozen(paint(before, 'front', squares, RED)), answer = carried(before, after), { art } = answer.source.plays[0].pictures[1];
      assert.deepEqual(those.map(([c, r]) => art[r][c]), those.map(() => ch), `${about}: ${art.join('/')}`);
      assert.equal(countOf(answer.source, RED)[0], squares.length, `${about}: and the first picture has it`);
      assertKept(before, after, answer, about);
      return countOf(answer.source, RED)[1];
    });
    assert.equal(one, other, name);
    return one;
  };
  // A shirt with a belt, and the belt is what is missing when it breathes out.
  const belt = frozen(drawing(['.BBBB.', 'BKBBKB', 'YYYYYY', 'BBBBBB', 'YYYYYY', 'GGGGGG', 'YBYBYB'], { colors, eyes })), out = playOf(breathes(belt)).pictures[1].art, under = out.lastIndexOf('YYYYYY');
  assert.deepEqual(out.slice(-4), ['YYYYYY', 'YYYYYY', 'GGGGGG', 'YBYBYB']);
  for (const c of [0, 1, 2, 3, 4, 5]) assert.equal(kept(belt, [[c, under]], 'B', [[c, 3]], `the belt at ${c}`), 0);
  assert.equal(kept(belt, [[2, under], [3, under]], 'B', [1, 2, 3, 4].map(c => [c, 3]), 'two of the belt'), 0);
  // Where somebody took a row out themselves: all above it came down by one.
  const rows = ['.BBBB.', 'BKBBKB', 'BBBBBB', 'GGGGGG', 'YYYYYY', 'YYYYYY', 'TTTTTT'], without = ['......', ...rows.toSpliced(3, 1)], its = frozen(cleanSource({ ...drawing(rows, { colors, eyes }), plays: [flat('idle', [rows, without])], picks: { idle: [playId(1)] } }));
  for (const hand of [[[0, 4]], [[2, 4]], [[2, 4], [3, 4]]]) {
    const before = touched(its, 1, Object.fromEntries(hand.map(at => [String(at), 'G']))), after = frozen(paint(before, 'front', [0, 1, 2].map(c => [c, 3]), RED)), answer = carried(before, after);
    assert.deepEqual(answer.source.plays[0].pictures.map(({ art }, i) => art === after.plays[0].pictures[i].art), [false, true], `without a row, ${hand.length} at ${hand[0]}`);
  }
  // One with legs, which are a row shorter then: a pixel of its body in their color, and a shoe in it.
  const walker = frozen(drawing(['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.YYYYYYYY.', '.YYYYYYYY.', '.GGGGGGGG.', '..TT..TT..', '..TT..TT..', '..OO..OO..'], { kind: 'legs', colors, eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 7, 3, 9], [6, 7, 7, 9]) }));
  const low = playOf(breathes(walker)).pictures[1].art, [hip, foot] = [low.indexOf('GGGGGGGG'), low.length - 1], left = low[foot].indexOf('O');
  assert.deepEqual(low.slice(hip), ['GGGGGGGG', '.TT..TT.', '.OO..OO.']);
  for (const by of [0, 1]) kept(walker, [[left + by, hip]], 'T', [[2 + by, 7]], `its leg at ${by}`);
  kept(walker, [[left, foot], [left + 1, foot]], 'T', [[2, 7], [3, 7], [2, 8], [3, 8]], 'its shoe');
  const right = low[foot].lastIndexOf('O') - 1;
  for (const [squares, about] of [[[[6, 8], [7, 8]], 'the lowest row over it'], [[[6, 7], [7, 7], [6, 8], [7, 8]], 'the leg over it'], [[2, 3, 6, 7].flatMap(c => [[c, 7], [c, 8]]), 'both legs']]) kept(walker, [[right, foot], [right + 1, foot]], 'T', squares, `its other shoe, and ${about}`);
});

// (After the first stroke a ready picture of the companion as it is now leaves out another row than the picture that was begun before.)
test('in pictures nobody changed, a second stroke gets to all of them, as the first one did', () => {
  const everyone = new Map(everybody()), FIRST = '#10d010', THEN = '#8010f0';
  let many = 0;
  for (const name of ['a copy of mail', 'a copy of spider', 'a copy of dino', 'a copy of ghost', 'a copy of qubit']) {
    const start = frozen(outside.begun(frozen(everyone.get(name)()), { way: 'breathe', as: 'idle', view: 'front', n: 1 }).source), press = (before, after) => frozen(carried(before, after).source ?? after);
    start.front.art.forEach((row, r) => {
      const all = [...row].flatMap((ch, c) => (ch === '.' ? [] : [c]));
      if (!all.length) return;
      const at = [[all[all.length >> 1], r]], one = press(start, frozen(foundAgain(paint(start, 'front', at, FIRST), 'front', start))), two = press(one, frozen(foundAgain(paint(one, 'front', at, THEN), 'front', one)));
      // Wherever the first color got to, the second has taken its place.
      if (countOf(one, FIRST).some(Boolean)) { many++; assert.deepEqual([countOf(two, FIRST), countOf(two, THEN)], [countOf(one, FIRST).map(() => 0), countOf(one, FIRST)], `${name}, row ${r}`); }
    });
  }
  assert.ok(many > 30, `${many} strokes`);
});

test('a color of somebody\'s own that became the old one since is still theirs', () => {
  const plain = begun(person, 'hop', { does: work => { const { art } = work.row().pictures[2], r = art.findIndex(row => /SSSSSS/.test(row) && !/K|H/.test(row)); work.show(2); work.choose(ANEW); for (const c of [2, 3]) work.press([art[r].indexOf('SSSSSS') + c, r]); } });
  const letter = Object.keys(plain.colors).find(ch => plain.colors[ch] === ANEW), after = frozen(withNose(changeColor(plain, letter, COLORS.S))), answer = carried(plain, after);
  assert.equal(countOf(plain, ANEW)[2], 2);
  assert.deepEqual(countOf(answer.source, RED), [2, 2, 0, 2, 2, 2]);
  assert.deepEqual(answer.plays[0].left, [{ i: 2, why: 'theirs', squares: 2 }]);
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
  // Moved by two pixels in every picture.
  const pushed = playOf(before).pictures.reduce((source, { art: rows }, i) => { const r = rows.findIndex(one => one.includes(nose)); if (r < 0) return source; const c = rows[r].indexOf(nose); return touched(source, i, { [`${c},${r}`]: 'S', [`${c + 1},${r}`]: 'S', [`${c + 2},${r}`]: nose, [`${c + 3},${r}`]: nose }); }, before);
  assert.deepEqual(carried(pushed, withIt(pushed)), { none: 'same' }, 'moved everywhere');
  // All of its feet, erased in one picture.
  const clawd = frozen(cleanSource(read('./maker/clawd.json'))), feet = clawd.front.art.at(-1), red = frozen(paint(clawd, 'front', [...feet].flatMap((ch, c) => (ch === '.' ? [] : [[c, clawd.front.art.length - 1]])), RED)), walks = begun(red, 'hop'), rows = playOf(walks).pictures[1].art;
  const ch = Object.keys(red.colors).find(one => red.colors[one] === RED), its = touched(walks, 1, Object.fromEntries(rows.flatMap((one, r) => [...one].flatMap((letter, c) => (letter === ch ? [[`${c},${r}`, feet.replaceAll('.', '')[0]]] : [])))));
  assert.deepEqual(carried(frozen(cleanSource({ ...its, front: clawd.front })), its), { none: 'same' }, 'its feet');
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
  // (When it lands from a hop its legs are shorter by a row.)
  for (const row of [11, 12, 13]) {
    const feet = [3, 4, 7, 8].map(c => [c, row]), before = begun(person, 'hop'), after = frozen(paint(before, 'front', feet, RED)), answer = carried(before, after);
    assert.deepEqual(answer.plays.flatMap(({ left }) => left), [], `row ${row}`);
    assert.deepEqual(new Set(countOf(answer.source, RED)), new Set(countOf(begun(paint(person, 'front', feet, RED), 'hop'), RED)), `row ${row}`);
  }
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
  for (const [way, view] of [['hop', 'front'], ['wave', 'front'], ['breathe', 'front'], ['hop', 'side']]) for (const hasRoom of [true, false]) {
    const begins = begun(person, way, { view }), before = hasRoom ? withPadding(begins) : tight(begins), after = frozen(withHorn(before)), answer = carried(before, after), anew = begun(withHorn(person), way, { view }), about = `${way} ${view}${hasRoom ? ', with room' : ''}`, sizesOf = source => [...new Set(playOf(source).pictures.map(({ art }) => `${art[0].length} ${art.length}`))];
    assert.equal(sizesOf(answer.source).length, 1, about);
    // (Where there is room for it they stay as large as they are.)
    assert.equal(sizesOf(answer.source)[0] === sizesOf(before)[0], hasRoom, about);
    // (A beginning leaves another number of empty rows.)
    const plain = rows => { const all = rows.map(one => one.filter(row => /#/.test(row))); return all; };
    assert.deepEqual(plain(seen(answer.source)), plain(seen(hasRoom ? withPadding(anew) : tight(anew))), about);
    assertKept(before, after, answer, about);
  }
  // One of them doesn't get it, as somebody colored something there: it's as large as the others all the same.
  const hops = tight(begun(person, 'hop')), { art: high } = playOf(hops).pictures[0], top = high.findIndex(row => /H/.test(row)), col = high[0].length / 2 - 1, crowned = touched(hops, 0, Object.fromEntries([1, 2, 3].filter(r => top >= r).map(r => [`${col},${top - r}`, 'T']))), horned = frozen(withHorn(crowned)), some = carried(crowned, horned);
  assert.ok(top >= 2, `${top} empty rows`);
  assert.equal(countOf(some.source, RED)[0], 0);
  assertKept(crowned, horned, some, 'something is there');
  const before = frozen(cleanSource({ ...hops, plays: [{ ...hops.plays[0], pictures: hops.plays[0].pictures.map((one, i) => ({ ...one, head: { cols: [4, 6], top: i } })) }] })), answer = carried(before, frozen(withHorn(before)));
  const [was, now] = [before, answer.source].map(source => source.plays[0].pictures), more = now[0].art.length - was[0].art.length;
  assert.ok(more > 0);
  assert.deepEqual(now.map(({ head }) => head), was.map(({ head }) => ({ cols: head.cols, top: head.top + more })));
});

const mainOfBuilt = (source, view) => ({ art: mainOf(made(source).design, view) });
test('flying it is exactly as large as its drawing, also with a horn', () => {
  const ghost = frozen(drawing(['..WWWW..', '.WWWWWW.', '.WKWWKW.', '.WWWWWW.', '.WWWWWW.', '.W.WW.W.'], { kind: 'floats', colors: { W: '#eeeeff', K: '#1b2a40' }, eyes: marked([2, 2, 2, 2], [5, 2, 5, 2]) }));
  const horn = source => paint(resize(source, 'front', { top: 2 }), 'front', [[3, 1], [3, 0]], RED);
  // (The second one got arms since that reach below its drawing, so its ground is lower.)
  const flies = begun(ghost, 'breathe', { as: 'fly' }), [{ view }] = flies.plays, armed = frozen(setPart(flies, 'front', 'arms', { how: 'added', style: 'block', row: 4, width: 1, length: 4, color: '#c0c0e0', hand: '#c0c0e0' }));
  assert.ok(standingFigure(made(armed).design, view, { colors: armed.colors }).under > 0);
  for (const before of [flies, armed]) {
    for (const [about, stroke] of Object.entries({ nose: source => paint(source, 'front', [[3, 3], [4, 3]], RED), horn })) {
      const after = frozen(stroke(before)), answer = carried(before, after), { art: main } = mainOfBuilt(after, view);
      assert.ok(answer.source, `${about} ${view}: ${answer.none}`);
      for (const { art } of answer.source.plays[0].pictures) assert.deepEqual([art[0].length, art.length], [main[0].length, main.length], about);
      assert.equal(made(answer.source).design.plays?.length, 1, 'it flies like that');
      assert.ok(answer.plays.some(({ pictures }) => pictures.length), about);
      assertKept(before, after, answer, `${about} ${view}`);
    }
  }
});

test('with nearly all letters in use it goes by the colors one sees, not by the letters there are left', () => {
  // (62 colors, eyes in two others, and an animation with no eyes in it. Before there is a letter for both colors of the eyes, with one more color only for one.)
  const letters = [...PAINT_LETTERS].slice(0, 62), rows = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => letters[(r * 8 + c) % 62]).join(''));
  const colors = Object.fromEntries(letters.map((ch, i) => [ch, `#${(0x204060 + i * 0x020301).toString(16)}`])), eyes = { how: 'added', at: [[2, 2], [5, 2]], style: 'block', w: 2, h: 2, color: '#1a1a1a' };
  const before = frozen(given(cleanSource(drawing(rows, { colors, eyes })), { play: flat('idle', [['........', ...rows], [...rows, '........']]), colors, follows: {} })), after = frozen(paint(before, 'front', [[2, 6], [3, 6], [4, 6]], RED)), answer = carried(before, after);
  assert.equal(Object.keys(after.colors).length, 63);
  assert.deepEqual(answer.plays?.map(({ pictures, left }) => [pictures.map(({ squares }) => squares), left]), [[[3, 3], []]], answer.none);
  assert.deepEqual([countOf(answer.source, RED), countOf(answer.source, '#1a1a1a')], [[3, 3], [0, 0]]);
  assertKept(before, after, answer, 'many colors');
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
  // (There the shirt has a color of its own, which stays in a skin that colors the shirt. The nose is the shirt's, so it needs another letter. In the other animation
  // somebody colored that place, and what else is new goes in.)
  const two = frozen(cleanSource({ ...full({ H: 'H' }), plays: [...full().plays, flat('idle', [PERSON.with(5, '...TTTTTT...')], { n: 2 })] })), some = carried(two, frozen(paint(paint(two, 'front', NOSE, COLORS.R), 'front', [[5, 8], [6, 8]], COLORS.H)));
  assert.ok(some.plays, some.none);
  assert.deepEqual(some.plays[0], { id: playId(1), pictures: [], left: [{ i: 0, why: 'colors', squares: 4 }] });
  assert.deepEqual(some.plays[1].pictures.map(({ squares }) => squares), [2]);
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
function beside(before, after, view, way, isErased) {
  const [was, is] = [before, after].map(source => { const { design } = made(bareOf(source)), stands = design && standingFigure(design, view, { colors: source.colors }); return { design, stands, begun: stands && begin(way, stands, { design, view, floats: source.kind === 'floats' }) }; });
  if (!was.begun || was.begun.pictures.length !== is.begun?.pictures.length) return null;
  const put = keepPlay(after, { play: { id: playId(1), name: 'One', ...was.begun }, colors: was.stands.colors, follows: was.stands.follows });
  if (put.problem) return null;
  const begunOn = on(before, playId(1)), answer = carried(before, put.source, begunOn), now = answer.source ?? put.source, flies = was.begun.as === 'fly', colorsOf = ({ colors }) => ch => colors[ch], isStroke = color => color === STROKE || color === SECOND;
  const rest = nearestTo(onGround(was.stands.art, colorsOf(was.stands)), onGround(is.stands.art, colorsOf(is.stands))), done = new Set(differing(rest, onGround(is.stands.art, colorsOf(is.stands))).map(at => onGround(is.stands.art, colorsOf(is.stands)).get(at)));
  const states = was.begun.pictures.map(({ art }, i) => {
    const truth = onGround(is.begun.pictures[i].art, colorsOf(is.stands), flies ? -is.stands.under : 0), plain = nearestTo(onGround(art, colorsOf(was.stands), flies ? -was.stands.under : 0), truth);
    if (!differing(plain, truth).every(at => done.has(truth.get(at)))) return null;
    const ours = nearestTo(onGround(now.plays[0].pictures[i].art, colorsOf(now), flies && answer.source ? -is.stands.under : 0), truth), wrong = differing(ours, truth), old = nearestTo(plain, ours);
    return !wrong.length ? 'exact' : wrong.some(at => ours.get(at) !== old.get(at)) ? 'odd' : isErased || wrong.some(at => isStroke(truth.get(at))) ? 'lacking' : 'stroke';
  });
  return { states: states.filter(Boolean), answer, again: () => carried(before, answer.source, begunOn) };
}

test('every companion there is, as a copy, with strokes: its pictures are as a beginning would have made them', t => {
  const ways = ['hop', 'step', 'wave', 'breathe'], count = { drawn: { exact: 0, stroke: 0, lacking: 0, odd: 0 }, made: { exact: 0, stroke: 0, lacking: 0, odd: 0 } }, names = { odd: [], lacking: [], again: [] };
  let many = 0, asked = 0;
  for (const [name, of] of everybody()) {
    const source = of(), n = seedOf(name);                     // (which strokes and ways it gets goes by its name, not by who else there is)
    if (!source) continue;
    many++;
    for (const painted of ['front', 'side']) {
      const strokes = Object.entries(strokesOn(source, painted)), some = new Set([0, 3].map(k => (n + k + (painted === 'side' ? 1 : 0)) % strokes.length));
      strokes.forEach(([stroke, after], k) => {
        for (const view of painted === 'front' && !viewOf(source, 'side') && !source.faces ? ['front', 'side'] : [painted]) for (const way of EVERY ? ways : [ways[(n + k) % ways.length]]) {
          // (All strokes on a side made from the front: only few have one, and only some strokes move the rest of it.)
          if (!EVERY && view === painted && !some.has(k)) continue;
          // (What is colored beside an eye moves the eyes of such a side. A test of its own holds that against the eyes: see below.)
          if (view !== painted && /blush|glasses/.test(stroke)) continue;
          const got = beside(source, after, view, way, /gone|hole/.test(stroke)), its = view === painted ? count.drawn : count.made;
          for (const state of got?.states ?? []) its[state]++;
          if (got?.answer.source) { asked++; if (!got.again().none) names.again.push(`${name} ${stroke} ${painted}→${view} ${way}`); }
          for (const state of ['odd', 'lacking']) if (got?.states.includes(state)) names[state].push(`${name} ${stroke} ${painted}→${view} ${way}`);
        }
      });
    }
  }
  const share = (its, ...states) => states.reduce((sum, state) => sum + its[state], 0) / Object.values(its).reduce((a, b) => a + b, 0);
  t.diagnostic(`${many} companions; ${JSON.stringify(count)}; odd: ${names.odd.join(', ')}; lacking: ${names.lacking.join(', ')}`);
  assert.ok(many > 140, `${many} companions`);
  assert.ok(share(count.drawn, 'exact') > 0.9 && share(count.drawn, 'exact', 'stroke') > 0.95, `on a drawing: ${JSON.stringify(count.drawn)}`);
  assert.ok(share(count.made, 'exact', 'stroke') > 0.8, `on a side made from the front: ${JSON.stringify(count.made)}`);
  // (A beginning has the body of a side made from the front wider, or its eyes elsewhere, and the pictures have it as it was: so more of those differ.)
  for (const [its, most] of [[count.drawn, 0.02], [count.made, 0.1]]) assert.ok(share(its, 'odd') < most, `odd ones: ${names.odd.join(', ')}`);
  assert.ok(names.again.length <= 1 + asked * 0.002, `asked again something is left: ${names.again.join(', ')}`);
});

// (What the build step makes room for: it moves the eyes of such a side, and the pictures keep theirs.)
test('on a side made from the front what was colored near an eye stays as near to it, and no eye is painted over', () => {
  const block = everybody().find(([name]) => name === 'the shape block')[1](), round = everybody().find(([name]) => name === 'the shape round')[1](), beginning = source => begun(source, 'hop', { view: 'side' });
  // R: the stroke, e: an eye. (Without what is empty beside it.)
  const rowsOf = source => { const { colors } = playToOpen(source, made(source).design), { art } = playOf(source).pictures[0], eye = new Set(eyesOf(source)); return art.map(row => [...row].map(ch => { const color = ch === '.' ? ch : colors[ch].slice(0, 7).toLowerCase(); return color === RED ? 'R' : color === '.' ? '.' : eye.has(color) ? 'e' : '-'; }).join('').replace(/^\.+|\.+$/g, '')); };
  const all = (source, ...strokes) => { const before = beginning(source), after = strokes.reduce((of, stroke) => strokesOn(of, 'front')[stroke], before); return rowsOf(carried(before, after).source); };
  assert.ok(rowsOf(beginning(block)).includes('-----ee--ee-'));
  assert.equal(all(block, 'blush').filter(row => row === '----ReeRReeR').length, 3);
  // The body got wider as well: what is beside it goes up to it, and not as far as an eye went.
  const both = all(round, 'glasses', 'wider');
  assert.equal(both.filter(row => row === '----ReeR-eeRR').length + both.filter(row => row === '----ReeR-ee-R').length, 3, both.join('\n'));
  let asked = 0;
  for (const [name, make] of everybody()) for (const isReady of [false, true]) {
    let plain = make();
    if (!plain || plain.faces || viewOf(plain, 'side') || (isReady && !plain.front.eyes.boxes?.length)) continue;
    if (isReady) plain = setPart(plain, 'front', 'eyes', { how: 'added', style: 'bead', color: '#101040', at: plain.front.eyes.boxes.slice(0, 2).map(([c, r]) => [c, r]) });
    const before = beginning(plain), carry = openCarry(before, { build }), eye = eyesOf(before), count = source => { const { colors } = playToOpen(source, made(source).design); return playOf(source).pictures.map(({ art }) => [...art.join('')].filter(ch => ch !== '.' && eye.includes(colors[ch].slice(0, 7).toLowerCase())).length); };
    for (const strokes of [['blush'], ['glasses'], ['blush', 'wider'], ['glasses', 'wider'], ['blush', 'tail'], ['glasses', 'tail']]) {
      const after = strokes.reduce((of, stroke) => strokesOn(of, 'front')[stroke] ?? of, before), { source } = carry.look(after);
      if (!source) continue;
      asked++;
      assert.deepEqual(count(source), count(before), `${name}${isReady ? ' with ready eyes' : ''}, ${strokes.join(' and ')}: squares of its eyes`);
    }
  }
  assert.ok(asked > 150, `${asked} of them`);
});
// The colors that only its eyes have, from the side.
function eyesOf(source) {
  const { art, parts, colors } = standingFigure(made({ ...source, plays: undefined, picks: {} }).design, 'side', { colors: source.colors }), isEye = new Set(parts.eyes.flat().map(String)), its = [new Set(), new Set()];
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') its[isEye.has(String([c, r])) ? 1 : 0].add(colors[ch].slice(0, 7).toLowerCase()); }));
  return [...its[1]].filter(color => !its[0].has(color));
}

test('a ready eye is no gap beside the body: a foot that stands alone beside one is colored, and the eye stays', () => {
  const eye = { how: 'added', style: 'bead', at: [[2, 4]], color: '#42c7c5' }, plain = drawing(['CCCC', 'CCCC', 'CCCC', '....', 'C..C', '....', '....'], { kind: 'noLegs', colors: { C: '#b32981' }, eyes: eye });
  const before = begun(plain, 'hop', { view: 'side' }), { source } = carried(before, paint(before, 'front', [[0, 4]], RED)), [was, now] = [before, source].map(of => seen(of)[0].at(-3).split(' ').filter(color => color[0] === '#'));
  assert.deepEqual([was.length, was[0], was[3]], [4, '#b32981', '#b32981']);
  assert.deepEqual(now, [RED, ...was.slice(1)]);
});

// (Written out as they have to look: B the body, W and K its eyes, U a white that became violet, x what was colored.)
test('on a side made from the front an eye keeps its squares and what is around it, whatever else was done with it in one step', () => {
  const body = ['BBBBBBBBBBBBBB', 'BBBWKBBBBWKBBB', 'BBBKKBBBBKKBBB', 'BBBBBBBBBBBBBB', 'BBBBBBBBBBBBBB'], arms = ['..BBBBBBBBBBBB..', '..BBKBBBBBBKBB..', 'BBBBBBBBBBBBBBBB', '..BBBBBBBBBBBB..'];
  const red = (...squares) => source => foundAgain(paint(source, 'front', squares, RED), 'front', source), addTo = (right, squares) => source => paint(resize(source, 'front', { right }), 'front', squares, RED);
  const wider = addTo(2, [[14, 1], [15, 1], [14, 2], [15, 2]]), violet = source => changeColor(source, source.front.art[1][3], '#7711aa'), stroke = name => source => strokesOn(source, 'front')[name];
  const frames = [4, 11].flatMap(c => [[-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1], [-1, 2], [0, 2], [1, 2]].map(([by, r]) => [c + by, r]));
  const cases = {
    'a color of the eyes changed, and a wider body': [body, [violet, wider], ['BBBBBBBBBBBB..', 'BBBBBUKBBUKBxx', 'BBBBBKKBBKKBxx', 'BBBBBBBBBBBB..', 'BBBBBBBBBBBB..']],
    'half the top of one eye painted over': [body, [red([2, 1], [3, 1])], ['BBBBBBBBBBBB', 'BBBBxxKBBWKB', 'BBBBBKKBBKKB', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB']],
    'a nose under the eyes, and a wider body': [body, [red([6, 3], [7, 3]), wider], ['BBBBBBBBBBBB..', 'BBBBBWKBBWKBxx', 'BBBBBKKBBKKBxx', 'BBBBBBBBxxBB..', 'BBBBBBBBBBBB..']],
    'glasses, and a tail': [arms, [red(...frames), addTo(3, [[14, 1], [15, 1], [16, 1]])], ['..BBxxxBBxxx..', '..BBxKxBBxKBx.', 'BBBBxxxBBxxBBB', '..BBBBBBBBBB..']],
    'blush, and a wider body': [null, [stroke('blush'), stroke('wider')], ['..BBBBBBBBBB......', '..BBxKxBBxKx......', '.BBBBBBBBBBBxxxxBB', '..BBBBBBBBBBxx....', '...B.B...B.B......']],
  };
  for (const [name, [art, steps, looks]] of Object.entries(cases)) {
    const eyes = { how: 'painted', boxes: art === body ? [[3, 1, 4, 2], [9, 1, 10, 2]] : [[4, 1, 4, 1], [11, 1, 11, 1]] };
    const plain = art ? cleanSource(drawing(art, { kind: 'legs', colors: { B: '#3388ff', K: '#111111', W: '#eeeeee' }, eyes })) : everybody().find(([one]) => one === 'the drawing clawd')[1]();
    // (With the room around it, which stays, and without.)
    const begins = withPadding(begun(plain, 'hop', { view: 'side' })), { side } = roomOf(begins);
    for (const [before, room] of [[begins, side], [tight(begins), 0]]) {
      const after = steps.reduce((source, step) => step(source), before), { source } = carried(before, after);
      const letters = { [RED]: 'x', '#111111': 'K', '#211a16': 'K', '#eeeeee': 'W', '#7711aa': 'U' };
      const rows = source.plays[0].pictures[0].art.map(row => [...row].map(ch => (ch === '.' ? ch : letters[source.colors[ch].slice(0, 7).toLowerCase()] ?? 'B')).join('')).filter(row => /[^.]/.test(row));
      assert.deepEqual(rows, looks.map(row => '.'.repeat(room) + row + '.'.repeat(room)), `${name}, ${room} columns of room`);
    }
  }
});

// (Legs begin under the body, so they are lower with something colored below it, and higher where its last row is erased.)
test('ready legs go down with what is colored under the body and up with what is erased there, and its feet are as high as before', t => {
  const count = { exact: 0, stroke: 0, lacking: 0, odd: 0 }, names = [];
  for (const [name, make] of everybody()) {
    const plain = make();
    if (!plain || plain.kind === 'legs' || viewOf(plain, 'side') || plain.front.hanging.boxes?.length) continue;
    for (const [style, width, length] of [['block', 2, 3], ['thin', 1, 3], ['block', 2, 7]]) {     // (Of longer ones the build step puts the upper part into the body.)
      const drawn = plain.front.art, low = drawn.findLastIndex(row => /[^.]/.test(row)), cols = [...drawn[low]].flatMap((ch, c) => (ch === '.' ? [] : [c])), [c0, c1] = [cols[0], cols.at(-1)];
      if (c1 - c0 < 4) continue;
      const source = frozen(setPart(resize(setKind(plain, 'legs'), 'front', { bottom: Math.max(0, low + 3 - drawn.length) }), 'front', 'legs', { how: 'added', style, cols: [c0, c1 - width + 1], width, length, color: '#884400' })), middle = Math.floor((c0 + c1) / 2);
      if (source.front.legs.how !== 'added' || !made(source).design) continue;
      const strokes = { skirt: cols.map(c => [c, low + 1]), 'one square': [[middle, low + 1]], 'two rows': [low + 1, low + 2].flatMap(r => [[middle, r], [middle + 1, r]]), 'a row less': null };
      for (const [stroke, squares] of Object.entries(strokes)) {
        const after = frozen(paint(source, 'front', squares ?? cols.map(c => [c, low]), squares ? RED : null));
        if (!squares && !made(after).design) continue;
        for (const view of ['front', 'side']) for (const way of ['hop', 'step', 'wave', 'breathe']) for (const state of beside(source, after, view, way, !squares)?.states ?? []) { count[state]++; if (state !== 'exact') names.push(`${name} ${style} ${length} ${stroke} ${view} ${way}: ${state}`); }
      }
    }
  }
  t.diagnostic(`${JSON.stringify(count)}; ${[...new Set(names)].join(', ')}`);
  assert.ok(count.exact > 1000 && (count.exact + count.stroke) / Object.values(count).reduce((a, b) => a + b, 0) > 0.93, JSON.stringify(count));
});

test('legs go down together or not at all: something that somebody put under one foot is in the way of both', () => {
  const plain = cleanSource(drawing(['BBBBBB', 'BKBBKB', 'BBBBBB', '......', '......'], { kind: 'legs', colors: { B: '#3388ff', K: '#111111' }, eyes: { how: 'painted', boxes: [[1, 1, 1, 1], [4, 1, 4, 1]] }, legs: { how: 'added', style: 'block', cols: [0, 4], width: 2, length: 2, color: '#884400' } }));
  // It jumps in both pictures, and in the second one a stone lies under its left foot.
  const looks = stone => ({ play: { id: playId(1), name: 'Jump', as: 'idle', view: 'front', times: 1, pictures: ['......', stone].map(last => ({ ms: 200, art: ['......', '......', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'LL..LL', 'LL..LL', last, '......'] })) }, colors: { B: '#3388ff', K: '#111111', L: '#884400', S: '#999999' } });
  const before = keepPlay(plain, looks('.S....')).source, after = paint(before, 'front', [0, 1, 2, 3, 4, 5].map(c => [c, 3]), RED), { source } = carried(before, after);
  const names = { '#3388ff': 'B', '#111111': 'K', '#884400': 'L', '#999999': 'S', [RED]: 'x' }, rows = source.plays[0].pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? ch : names[source.colors[ch].slice(0, 7).toLowerCase()])).join('')));
  assert.deepEqual(rows[0], ['......', '......', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'xxxxxx', 'LL..LL', 'LL..LL', '......', '......']);
  assert.deepEqual(rows[1], ['......', '......', '......', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'xxxxxx', 'LL..LL', '.S....', '......']);
});
test('legs a single row high stand under what is colored below the body, also where the body comes down and its last row is left out for them', () => {
  const BODY = ['.BBBBBBB.', 'BBKBBBKBB', 'BWBWBWBWB', 'BBWBBBWBB', '...BBB...'], LEGS = '...L.L...', names = { '#3388ff': 'B', '#111111': 'K', '#eeeeee': 'W', '#884400': 'L', [RED]: 'x' };
  const plain = cleanSource(drawing([...BODY, ...Array(3).fill('.........')], { kind: 'legs', colors: { B: '#3388ff', K: '#111111', W: '#eeeeee' }, eyes: { how: 'painted', boxes: [[2, 1, 2, 1], [6, 1, 6, 1]] }, legs: { how: 'added', style: 'thin', cols: [3, 5], width: 1, length: 1, color: '#884400' } }));
  // (Each picture from its first row with something in it to its last, and how many empty ones are under it.)
  const looks = source => playOf(source).pictures.map(({ art }) => { const rows = art.map(row => [...row].map(ch => (ch === '.' ? ch : names[source.colors[ch].slice(0, 7).toLowerCase()])).join('')), last = rows.findLastIndex(row => /[^.]/.test(row)); return [rows.slice(0, last + 1).map(row => row.slice(Math.floor(row.length / 2) - 4).slice(0, 9)).filter(row => /[^.]/.test(row)), rows.length - 1 - last]; });
  for (const way of ['hop', 'breathe']) for (const [what, cols, many] of [['two rows', [3, 4, 5], 2], ['one row', [3, 4, 5], 1], ['one square', [4], 1]]) {
    const before = begun(plain, way), was = looks(before), after = paint(before, 'front', Array.from({ length: many }, (_, i) => cols.map(c => [c, BODY.length + i])).flat(), RED), { source } = carried(before, after);
    assert.deepEqual(was[1], [[...BODY.slice(0, -1), LEGS], 0], `${way}: the second picture is a low one`);
    const row = [...'.........'].map((ch, c) => (cols.includes(c) ? 'x' : ch)).join('');
    assert.deepEqual(looks(source), was.map(([rows, under]) => [[...rows.slice(0, -1), ...Array(many).fill(row), LEGS], under]), `${way}, ${what}`);
  }
});
test('what is colored between ready eyes is between them in the low pictures, too, where the row over them is left out', () => {
  const start = everybody().find(([name]) => name === 'a copy of voxel')[1](), nose = [[3, 3], [3, 4], [4, 4], [3, 5]];
  for (const way of ['hop', 'breathe']) {
    const { source: before, book } = outside.begun(start, { way }), after = foundAgain(paint(before, 'front', nose, RED), 'front', before), { source, plays } = carried(before, after), changes = outside.changesOf(book, before, after, source);
    assert.deepEqual([changes.wrong, changes.missing, plays[0].left], [[], [], []], `${way}: ${outside.said(changes.wrong)}`);
    // (The topmost of the four is in the row that is left out.)
    assert.deepEqual(plays[0].pictures.map(({ squares }) => squares), way === 'hop' ? [4, 3, 4, 4, 4, 3] : [4, 3], way);
  }
});
test('an animation begun after a tail or a wider body gets only what is new since then, and stands where it stood', () => {
  const plain = cleanSource(drawing(['..BBBBBB..', '..BKBBKB..', '..BBBBBB..', 'AABBBBBBAA', '..BBBBBB..', '...L..L...'], { kind: 'legs', colors: { B: '#3388ff', K: '#111111', A: '#884400', L: '#1f78c2' }, eyes: { how: 'painted', boxes: [[3, 1, 3, 1], [6, 1, 6, 1]] } }));
  const first = begun(plain, 'hop'), roomy = resize(first, 'front', { left: 0, top: 0, right: 4, bottom: 0 }), tail = [[8, 4], [9, 4], [10, 4], [11, 4], [12, 4]], wider = [[8, 0], [8, 1], [8, 2], [8, 4]];
  for (const [what, larger] of Object.entries({
    'a tail': paint(roomy, 'front', tail, '#ee00aa'),
    // (Its arm stands one further out then.)
    'one more column': paint(paint(paint(roomy, 'front', [[8, 3]], '#ee00aa'), 'front', wider, '#ee00aa'), 'front', [[10, 3]], '#884400'),
  })) {
    const later = begun(larger, 'hop', { n: 2 }), after = paint(later, 'front', [[4, 2], [5, 2]], RED), { source } = carried(first, after, on(later, playId(2)));
    const [was, now] = [after, source].map(of => of.plays.at(-1).pictures.map(({ art }) => art));
    assert.notDeepEqual(now, was, `${what}: the nose is in it`);
    now.forEach((art, i) => assert.deepEqual(art.map((row, r) => [...row].map((ch, c) => (source.colors[ch] === RED ? was[i][r][c] : ch)).join('')), was[i], `${what}, picture ${i}: nothing but the nose is another`));
  }
});
test('an animation begun in between, after a tail, stands where the companion does when something larger that touches the tail goes in', () => {
  // (Only a small part of that one thing is in its pictures already.)
  const first = outside.begun(outside.person('a painted one'), { way: 'hop', n: 1 }), second = outside.begun(strokesOn(first.source, 'front').tail, { way: 'hop', n: 2 }), after = strokesOn(second.source, 'front').stripe;
  const { source } = carried(first.source, after, on(second.source, second.book.id)), whites = squares => Math.min(...[...squares].filter(([, color]) => color === '#ffffff').map(([spot]) => Number(spot.split(',')[0])));
  const { design } = made(source), stands = whites(outside.rest(design, 'front'));
  for (const { book } of [first, second]) for (const i of [0, 1, 2]) assert.equal(whites(outside.playedOf(design, book.id)[i]), stands, `${book.id}, picture ${i}`);
});
test('an animation that somebody moved aside in all of its pictures stays aside, with what is new in it', () => {
  for (const by of [-2, 2]) {
    const moved = outside.begun(outside.person('a painted one'), { way: 'hop', does: hand => { for (let i = 0; i < hand.count(); i++) { const spots = [...hand.squares(i).keys()].map(outside.place), [cs, rs] = [0, 1].map(k => spots.map(q => q[k])); hand.work.more('sides'); hand.work.more('sides'); hand.lift(i, [`${Math.min(...cs)},${Math.min(...rs)}`, `${Math.max(...cs)},${Math.max(...rs)}`], [by, 0]); } } });
    const eyes = of => outside.picturesOf(of, moved.book.id).map(squares => Math.min(...[...squares].filter(([, color]) => color === '#ffffff').map(([spot]) => outside.place(spot)[0]))), after = strokesOn(moved.source, 'front').nose;
    assert.deepEqual(eyes(carried(moved.source, after).source), eyes(moved.source), `by ${by}`);
  }
});
// ---------- where an animation stands, and what it has: held against the companion it was begun on ----------
// The painted one of the outside tests, as only its eyes have white: how many columns further to the right than at rest those are in each picture.
const painted = outside.person('a painted one');
function asideOf(source, id) {
  const { design } = made(source), first = squares => Math.min(...[...squares].filter(([, color]) => color === '#ffffff').map(([spot]) => outside.place(spot)[0])), still = first(outside.rest(design, 'front'));
  return outside.playedOf(design, id).map(squares => first(squares) - still);
}
// What somebody does by hand: each picture goes so many columns to the right, the last number for all that are left.
const aside = (...by) => hand => {
  for (let n = Math.max(...by.map(Math.abs)); n > 0; n--) hand.work.more('sides');
  for (let i = 0; i < hand.count(); i++) {
    const spots = [...hand.squares(i).keys()].map(outside.place), [cs, rs] = [0, 1].map(k => spots.map(q => q[k])), more = by[Math.min(i, by.length - 1)];
    if (more) assert.ok(hand.lift(i, [`${Math.min(...cs)},${Math.min(...rs)}`, `${Math.max(...cs)},${Math.max(...rs)}`], [more, 0]));
  }
};
const hop = (source, n, does) => outside.begun(source, { way: 'hop', n, does }), six = (...by) => Array.from({ length: 6 }, (_, i) => by[Math.min(i, by.length - 1)]);
const colorsOf = (source, id) => new Set(outside.picturesOf(source, id).flatMap(squares => [...squares.values()]));
const TINT = '#2266ee', BY = [[0, 2], [0, 1], [0, 0, 2], [2], [-2]];
// A tail of so many squares, to the left when it's less than none. (With an even number its drawing gets odd, and an animation from before plays only once it has the tail.)
const tailed = (source, long) => {
  const { art } = source.front, row = art.length - 4, [from, to] = [art[row].search(/[^.]/), art[row].trimEnd().replace(/\.+$/, '').length], first = long < 0 ? from + long : to;
  const [left, right] = [Math.max(0, -first), Math.max(0, first + Math.abs(long) - art[0].length)];
  return paint(resize(source, 'front', { left, right }), 'front', Array.from({ length: Math.abs(long) }, (_, i) => [first + left + i, row]), RED);
};
// All of it in another color.
const recolored = source => paint(source, 'front', source.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (source.colors[ch] === RED ? [[c, r]] : []))), TINT);

test('what somebody shifted by hand stays shifted, by as much in each picture, also where they colored a part of it by hand', () => {
  for (const by of BY) {
    const { source: before, book } = hop(painted, 1, aside(...by)), nose = strokesOn(before, 'front').nose, its = carried(before, nose);
    assert.deepEqual(asideOf(before, book.id), six(...by));
    assert.deepEqual([asideOf(its.source, book.id), its.plays[0].pictures.length], [six(...by), 6], `${by}: a nose`);
    // The nose by hand in its first picture, and then cheeks.
    const squares = outside.differing(outside.rest(made(before).design, 'front'), outside.rest(made(nose).design, 'front')), cheeks = strokesOn(nose, 'front').cheeks;
    const { source: after } = outside.wentOn(cheeks, book, hand => hand.color(0, hand.at(0, squares), RED)), answer = carried(before, after);
    assert.deepEqual(answer.plays[0].pictures.map(({ i }) => i), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(asideOf(answer.source, book.id), six(...by), `${by}: the nose by hand, and cheeks`);
  }
});
test('one that was begun after a tail and shifted by hand stays where it is, and the one from before goes to the companion', () => {
  for (const by of BY) for (const long of [2, 1, -3]) {
    const { source: before } = hop(painted, 1), { source } = hop(tailed(before, long), 2, aside(...by)), answer = carried(before, strokesOn(source, 'front').stripe, on(source, playId(2)));
    assert.deepEqual([1, 2].map(n => asideOf(answer.source, playId(n))), [six(0), six(...by)], `${by}, and a tail of ${long}`);
    assert.ok(answer.plays.every(({ pictures }) => pictures.length === 6), `${by}, and a tail of ${long}`);
  }
});
test('a tail or a wider body that got another color once an animation was begun on it is recolored there, and nothing goes aside', () => {
  for (const [what, larger] of [['wider', source => strokesOn(source, 'front').wider], ['a tail', source => tailed(source, 3)]]) {
    const { source: before } = hop(painted, 1), { source } = hop(larger(before), 2), after = frozen(strokesOn(recolored(source), 'front').nose), answer = carried(before, after, on(source, playId(2)));
    assert.deepEqual([1, 2].map(n => asideOf(answer.source, playId(n))), [six(0), six(0)], what);
    assert.deepEqual(answer.plays.map(({ pictures, left }) => [pictures.length, left]), [[6, []], [6, []]], what);
    const stands = [...outside.rest(made(after).design, 'front').values()];
    for (const n of [1, 2]) for (const color of [RED, TINT]) assert.deepEqual(countOf(answer.source, color, n), six(stands.filter(one => one === color).length), `${what}, animation ${n}: ${color}`);
    assertSame(before, after, answer, what);
    // Nobody says when it was begun: it stays as it is, and that is said.
    const alone = carried(before, after);
    assert.equal(alone.source.plays[1], after.plays[1]);
    assert.deepEqual(alone.source.plays[0], answer.source.plays[0]);
    assert.deepEqual([alone.plays[1].pictures, alone.plays[1].left.filter(({ why }) => why === 'unsure').map(({ i }) => i)], [[], [0, 1, 2, 3, 4, 5]], what);
    assertSame(before, after, alone, `${what}, and nobody says when`);
  }
});
test('one that somebody shifted by hand to where the companion stands by now stays there, and gets what is new', () => {
  for (const [long, by] of [[3, -2], [5, -3], [-3, 2], [-5, 3]]) for (const isNose of [false, true]) {
    // (One from before, and one begun in between. In one picture they erased some squares of its foot, too.)
    const { source: before, book } = hop(painted, 1), second = hop(strokesOn(before, 'front').cheeks, 2), mended = hand => { aside(by)(hand); hand.erase(2, [...hand.squares(2).keys()].filter(spot => outside.place(spot)[1] > -2).slice(0, 3)); };
    const { source: shifted } = outside.wentOn(outside.wentOn(tailed(second.source, long), book, mended).source, second.book, mended), after = isNose ? strokesOn(shifted, 'front').nose : shifted, answer = carried(before, after, on(second.source, playId(2)));
    assert.deepEqual([1, 2].map(n => asideOf(after, playId(n))), [six(0), six(0)]);
    assert.deepEqual([1, 2].map(n => asideOf(answer.source, playId(n))), [six(0), six(0)], `a tail of ${long}${isNose ? ', and a nose' : ''}`);
    assert.ok(answer.plays.every(({ pictures }) => pictures.length === 6) && [1, 2].every(n => colorsOf(answer.source, playId(n)).has(RED)));
  }
});
test('one from before that somebody shifted by another number, or in some of its pictures only, goes with the companion and stays shifted by as much', () => {
  for (const [long, mended] of [[3, -2], [-3, 2]]) for (const by of [[1], [-1], [2], [-2], [3], [-3], [0, mended], [mended, 0]].filter(([by, ...more]) => more.length || by !== mended)) {
    const { source: before, book } = hop(painted, 1), { source: after } = outside.wentOn(tailed(before, long), book, aside(...by)), answer = carried(before, after);
    assert.deepEqual(asideOf(answer.source, book.id), six(...by), `a tail of ${long}, shifted by ${by}`);
    assert.ok(answer.plays[0].pictures.length === 6 && colorsOf(answer.source, book.id).has(RED));
  }
});
test('asked again with the companion as it was before that, nothing goes aside a second time', () => {
  for (const long of [2, 3, -2, -3]) {
    // (The second one was begun in between.)
    const { source: before } = hop(painted, 1), { source } = hop(strokesOn(before, 'front').cheeks, 2), begun = on(source, playId(2)), { source: done } = carried(before, tailed(source, long), begun);
    assert.deepEqual(carried(before, done, begun), { none: 'same' }, `a tail of ${long}`);
    const answer = carried(before, strokesOn(done, 'front').nose, begun);
    assert.deepEqual([1, 2].map(n => asideOf(answer.source, playId(n))), [six(0), six(0)], `a tail of ${long}, and a nose`);
    assert.ok(answer.plays.every(({ pictures }) => pictures.length === 6), `a tail of ${long}`);
  }
});
test('one that was begun anew after its body got wider is held against the companion it was begun on then', () => {
  const { source: before } = hop(painted, 1), { source } = hop(strokesOn(before, 'front').wider, 1), after = strokesOn(recolored(source), 'front').nose, answer = carried(before, after, on(source, playId(1)));
  assert.equal(source.plays.length, 1);
  assert.deepEqual([asideOf(answer.source, playId(1)), answer.plays[0].left], [six(0), []]);
  assert.ok([RED, TINT].every(color => colorsOf(answer.source, playId(1)).has(color)));
});
test('one that flies, and a walk on a side made from the front, begun after a tail: only what was colored since then is another', () => {
  for (const [who, way, as] of [['one that floats', 'breathe', 'fly'], ['one with ready parts', 'step', 'walk']]) for (const long of [2, 3, -2, -3]) {
    const o = { way, as, view: 'side' }, before = outside.begun(outside.person(who), { ...o, n: 1 }).source, { source } = outside.begun(tailed(before, long), { ...o, n: 2 }), after = strokesOn(recolored(source), 'front').stripe, answer = carried(before, after, on(source, playId(2)));
    const [was, now] = [after, answer.source].map(of => outside.picturesOf(of, playId(2))), others = was.flatMap((squares, i) => outside.differing(squares, now[i]).map(spot => now[i].get(spot)));
    assert.ok(others.length && others.every(color => color === RED || color === TINT), `${who}, a tail of ${long}: ${[...new Set(others)]}`);
    assert.ok(!(made(answer.source).plays ?? []).some(({ id }) => id === playId(2)), `${who}, a tail of ${long}: it plays`);
  }
});
test('what is taken back once an animation was begun with it goes out of that one, too', () => {
  const { source: before } = hop(painted, 1), { source } = hop(strokesOn(before, 'front').nose, 2), after = frozen({ ...source, front: before.front }), answer = carried(before, after, on(source, playId(2)));
  assert.deepEqual(answer.plays.map(({ id, pictures }) => [id, pictures.length]), [[playId(2), 6]]);
  assert.ok(colorsOf(after, playId(2)).has(RED) && !colorsOf(answer.source, playId(2)).has(RED));
  assertSame(before, after, answer, 'taken back');
});
test('one that was begun in this very step lacks nothing, and its companion is built once', () => {
  let built = 0;
  const counted = (...given) => { built++; return build(...given); }, { source: before } = hop(painted, 1), { source: after } = hop(tailed(before, 3), 2);
  assert.deepEqual(openCarry(painted, { build: counted }).look(after, Infinity, () => after), { none: 'same' });
  assert.equal(built, 2, 'the one before and the one now');
  assert.deepEqual(carried(before, after, on(after, playId(2))).plays.map(({ id }) => id), [playId(1)]);
  // (Nobody said when, but it has all of it.)
  assert.deepEqual(carried(before, after).plays.map(({ id }) => id), [playId(1)]);
});
test('begun on another kind of body it stays as it is, and the others get what is new', () => {
  const { source: before } = hop(painted, 1), { source } = hop(asKind(before, 'noLegs'), 2), after = strokesOn(asKind(source, 'legs'), 'front').nose, answer = carried(before, after, on(source, playId(2)));
  assert.deepEqual(answer.plays.map(({ id, pictures, left }) => [id, pictures.length, left.map(({ why, squares }) => `${why} ${squares}`)]), [[playId(1), 6, []], [playId(2), 0, six('unsure 2')]]);
  assert.equal(answer.source.plays[1], after.plays[1]);
});
test('one carry asked for one step after another, each with its own beginnings, answers as a new one does', () => {
  // The second animation is begun after a tail. Undo as far as before that, and the same id is begun after something else.
  const { source: before } = hop(painted, 1), { source: one } = hop(tailed(before, 3), 2), { source: other } = hop(tailed(before, -4), 2, aside(2));
  const steps = [[tailed(before, 3)], [strokesOn(recolored(one), 'front').nose, on(one, playId(2))], [strokesOn(recolored(other), 'front').nose, on(other, playId(2))], [one, on(one, playId(2))], [strokesOn(one, 'front').stripe, on(one, playId(2))]];
  const carry = openCarry(before, { build }), answers = steps.map(step => carried(before, ...step));
  for (const [k, i] of [0, 1, 2, 1, 3, 0, 4, 2, 3].entries()) {
    const [after, begun] = steps[i];
    for (let n = 0; n < k; n++) carry.look(steps[(i + 1) % 5][0], 0, steps[(i + 1) % 5][1]);       // (dropped halfway)
    assert.ok(outside.alike(outside.ask(carry, after, k % 2 ? 0 : Infinity, begun), answers[i]), `question ${k}, step ${i}`);
  }
});
test('a dozen animations begun on a dozen companions: each of those is built once, one in a piece, and kept as long as it is asked about', t => {
  let built = 0;
  const { source: before } = hop(painted, 1), begun = new Map(), carry = openCarry(before, { build: (...given) => { built++; return build(...given); } });
  let source = before;
  const spots = [[4, 1], [6, 1], [9, 1], [3, 2], [6, 2], [10, 2], [6, 5], [4, 6], [10, 6], [2, 9], [11, 9]];
  for (const [k, spot] of spots.entries()) { source = hop(paint(source, 'front', [spot], `#${k + 10}40a0`), k + 2).source; begun.set(playId(k + 2), source); }
  const ask = after => {
    const pieces = [], from = built;
    for (let answer; !answer;) { const [was, at] = [built, performance.now()]; answer = carry.look(after, 0, id => begun.get(id)); pieces.push([built - was, performance.now() - at]); if (answer) return { answer, pieces, built: built - from }; }
  };
  const first = strokesOn(source, 'front').cheeks, one = ask(first), next = ask(strokesOn(first, 'front').nose);
  assert.deepEqual(one.answer.plays.map(({ pictures }) => pictures.length), Array(12).fill(6));
  // (Two more each, for which of them play: as they are, and with all of it.)
  assert.deepEqual([one.built, next.built], [12 + 1 + 2, 1 + 2]);
  assert.ok([one, next].every(({ pieces }) => pieces.every(([n]) => n <= 1)));
  t.diagnostic(`${[one, next].map(({ pieces }) => `${pieces.length} pieces, the longest ${Math.max(...pieces.map(([, ms]) => ms)).toFixed(0)} ms, all ${pieces.reduce((sum, [, ms]) => sum + ms, 0).toFixed(0)} ms`).join('; ')}`);
  // Undo as far as before all of them, and Redo: nothing was kept of those in between.
  ask(strokesOn(before, 'front').nose);
  assert.equal(ask(first).built, one.built - 1);
});

test('an animation that plays never rests because of what goes into it: then it stays as it was, and says "size"', () => {
  const rests = source => build(source, { name: 'Pebble' }).plays.map(({ id }) => id), o = { way: 'breathe', as: 'fly', view: 'side' }, all = source => ({ ...strokesOn(source, 'front'), ...outside.grown(source, 'front') });
  // One that flies, in a drawing that got larger before it was begun, and gets another stroke now.
  for (const [who, one, other] of [['one that floats', 'a tail to the right', 'stripe'], ['the shape jellyfish', 'wider', 'a tail to the right']]) {
    const start = outside.PEOPLE.includes(who) ? outside.person(who) : everybody().find(([name]) => name === who)[1](), first = outside.begun(start, { ...o, n: 1 }), second = outside.begun(all(first.source)[one], { ...o, n: 2 }), after = all(second.source)[other];
    assert.ok(!rests(after).includes(playId(2)), who);
    assert.ok(!rests(carried(first.source, after, on(second.source, playId(2))).source).includes(playId(2)), who);
  }
  // As much as a companion can have at all, and then a horn of twelve rows and a tail: larger pictures have no room then.
  const { source: before } = heaviest(), high = resize(before, 'front', { left: 6, top: 12, right: 0, bottom: 0 }), { art } = high.front, top = art.findIndex(row => /[^.]/.test(row)), left = Math.min(...art.map(row => row.search(/[^.]/)).filter(c => c >= 0));
  const horn = Array.from({ length: 12 }, (_, i) => [left + 3, top - 1 - i]), tail = Array.from({ length: 6 }, (_, i) => [left - 1 - i, top + 6]);
  let stay = 0;
  for (const squares of [horn, [...horn, ...tail]]) {
    const after = paint(high, 'front', squares, RED), answer = carried(before, after), had = rests(after);
    if (answer.source) assert.deepEqual(rests(answer.source).filter(id => !had.includes(id)), []);
    for (const { id, pictures, left: out } of answer.plays ?? []) if (!pictures.length) { assert.equal(answer.source.plays.find(one => one.id === id), after.plays.find(one => one.id === id)); if (out.some(({ why }) => why === 'size')) stay++; }
  }
  assert.ok(stay > 0);
});
test('which animations rest is asked in pieces, and the answer is that of the build', () => {
  const { source: full } = heaviest(), flying = outside.begun(outside.person('one that floats'), { way: 'breathe', as: 'fly', view: 'side', n: 1 }).source, taller = strokesOn(flying, 'front').horn;
  for (const [about, source, rest] of [['as much as there can be', full, false], ['it flies in a drawing that is taller by now', taller, true]]) {
    // (A copy, so nothing is known of it yet.)
    const its = structuredClone(source), { plays, ...others } = its, all = restingOn(made(others).design, its);
    let n = 0, one;
    while (!(one = all.next()).done) n++;
    assert.equal(n, pickedOf(its).length, about);
    assert.deepEqual(one.value, made(structuredClone(source)).plays, about);
    assert.equal(one.value.length > 0, rest, about);
  }
});
test('a ball in the companion\'s color, or it lying on its side, gets nothing', () => {
  const shapes = new Map(everybody()), ball = (hand, i, large) => {
    const colors = [...hand.squares(i).values()].map(({ color }) => color), most = colors.toSorted((a, b) => colors.filter(one => one === b).length - colors.filter(one => one === a).length)[0], R = Math.sqrt(colors.length * large / Math.PI), at = Array.from({ length: 2 * Math.ceil(R) }, (_, k) => k - Math.ceil(R));
    hand.anew(i, new Map(at.flatMap(c => at.filter(r => (c + 0.5) ** 2 + (r + 0.5) ** 2 <= R * R).map(r => [`${c},${r - Math.floor(R)}`, most]))));
  };
  const lying = (hand, i) => { const all = [...hand.squares(i)].map(([spot, { color }]) => [...outside.place(spot), color]), last = Math.max(...all.map(([c]) => c)); hand.anew(i, new Map(all.map(([c, r, color]) => [`${-r - 6},${c - last}`, color]))); };
  for (const who of ['the shape round', 'the shape tall', 'the shape blob', 'a painted one', 'a copy of ghost']) for (const [what, does] of [...[0.8, 1, 1.15].map(large => [`a ball ${large} times as large`, (hand, i) => ball(hand, i, large)]), ['it lying on its side', lying]]) {
    const start = outside.PEOPLE.includes(who) ? outside.person(who) : shapes.get(who)(), { source, book } = outside.begun(start, { way: 'hop', does: hand => does(hand, 2) }), all = strokesOn(source, 'front');
    for (const stroke of ['nose', 'cheeks', 'stripe', 'horn'].filter(one => all[one])) {
      const answer = carried(source, all[stroke]), its = answer.plays?.find(({ id }) => id === book.id);
      assert.ok(!its?.pictures.some(({ i }) => i === 2), `${who}, ${what}, ${stroke}`);
      if (its) assert.ok(its.pictures.length > 2, `${who}, ${what}, ${stroke}: the other pictures get it`);
    }
  }
});
test('a picture is still the companion where it jumps high or far aside, something large lies over it, or it sinks into the ground', () => {
  const shapes = new Map(everybody()), boxOf = (hand, i) => { const all = [...hand.squares(i).keys()].map(outside.place), [cs, rs] = [0, 1].map(k => all.map(q => q[k])); return { left: Math.min(...cs), right: Math.max(...cs), top: Math.min(...rs), low: Math.max(...rs) }; };
  const further = by => (hand, i) => { for (let k = 0; k < 30; k++) for (const side of ['sides', 'top']) hand.work.more(side); const { left, right, top, low } = boxOf(hand, i); assert.ok(hand.lift(i, [`${left},${top}`, `${right},${low}`], by)); };
  const lower = (hand, i, share) => { const { top, low } = boxOf(hand, i), rows = Math.round((low - top + 1) * share); return { rows, squares: [...hand.squares(i).keys()].filter(spot => outside.place(spot)[1] > low - rows) }; };
  const deeds = {
    'jumps up 22 rows': further([0, -22]),
    'is 14 columns aside': further([14, 0]),
    'something lies over its lower quarter': (hand, i) => hand.color(i, lower(hand, i, 0.25).squares, '#8844cc'),
    'is a quarter in the ground': (hand, i) => { const { rows, squares } = lower(hand, i, 0.25); hand.erase(i, squares); const { left, right, top, low } = boxOf(hand, i); assert.ok(hand.lift(i, [`${left},${top}`, `${right},${low}`], [0, rows])); },
  };
  for (const who of ['a painted one', 'the shape blob', 'the shape tall', 'a copy of glyph', 'a copy of bit']) for (const [what, does] of Object.entries(deeds)) {
    const start = outside.PEOPLE.includes(who) ? outside.person(who) : shapes.get(who)(), { source, book } = outside.begun(start, { way: 'hop', does: hand => does(hand, 1) }), all = strokesOn(source, 'front');
    // (Where something lies over the place of a nose there is nothing to say of that picture.)
    const its = stroke => carried(source, all[stroke]).plays.find(({ id }) => id === book.id);
    for (const stroke of ['nose', 'horn'].filter(one => all[one])) assert.ok(!its(stroke).left.some(({ i, why }) => i === 1 && why === 'unsure'), `${who}, ${what}, ${stroke}`);
    if (all.horn) assert.ok(its('horn').pictures.some(({ i }) => i === 1), `${who}, ${what}`);
  }
});
test('what somebody drew into a picture stays on the body where it was, also when that got taller over long wide legs', () => {
  const plain = cleanSource(drawing(['.BBBBBBBBB.', 'BBBKBBBKBBB', 'BBBBBBBBBBB', 'BBBBBBBBBBB', '...........', '...........', '...........', '...........', '...........', '...........', '...........'], { kind: 'legs', colors: { B: '#3388ff', K: '#111111' },
    eyes: { how: 'painted', boxes: [[3, 1, 3, 1], [7, 1, 7, 1]] }, legs: { how: 'added', style: 'block', cols: [-3, 7], width: 7, length: 7, color: '#884400' } }));
  const hops = begun(plain, 'hop'), play = playOf(hops), { colors, follows } = playToOpen(hops, made(plain).design), top = art => art.findIndex(row => /[^.]/.test(row));
  // One on its belly in each picture, two rows under its eyes.
  const drawnIn = play.pictures.map(({ art, ...rest }) => ({ ...rest, art: art.map((row, r) => (r === top(art) + 3 ? `${row.slice(0, 5)}S${row.slice(6)}` : row)) }));
  const before = keepPlay(plain, { play: { ...play, pictures: drawnIn }, colors: { ...colors, S: '#999999' }, follows }).source, after = paint(before, 'front', [4, 5].flatMap(r => Array.from({ length: 11 }, (_, c) => [c, r])), RED), { source } = carried(before, after);
  const placesIn = of => playOf(of).pictures.map(({ art }) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && of.colors[ch].toLowerCase() === '#999999' ? [`${c - Math.floor(row.length / 2)},${r - top(art)}`] : []))).join(' '));
  assert.deepEqual(placesIn(source), placesIn(before));
  assert.equal(new Set(placesIn(source)).size, 1, placesIn(source).join(' | '));
});
test('a build that fails says so at each look, and the next one that works has its answer', () => {
  const plain = everybody().find(([name]) => name === 'the shape block')[1](), before = begun(plain, 'hop'), after = strokesOn(before, 'front').nose;
  let isBroken = true;
  const carry = openCarry(before, { build: (...all) => { if (isBroken) throw new Error('no build'); return build(...all); } });
  for (let i = 0; i < 2; i++) assert.throws(() => carry.look(after), /no build/);
  isBroken = false;
  assert.ok(carry.look(after).source);
  // (Also when it's the companion as it is now that can't be built, and a few steps at a time.)
  let count = 0;
  const other = openCarry(before, { build: (...all) => { if (++count === 2) throw new Error('no build'); return build(...all); } }), until = () => { for (let i = 0; i < 1000; i++) { const answer = other.look(after, 0); if (answer) return answer; } return undefined; };
  assert.throws(until, /no build/);
  assert.deepEqual(until().plays, carry.look(after).plays);
});

// ---------- by chance ----------
test('companions, animations and strokes by chance: nothing of anybody\'s is lost, and what went in is as its square is, in each skin', t => {
  const again = [], skinned = [], count = { something: 0, squares: 0, same: 0, nowhere: 0, different: 0 };
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const about = `SEED=${seed} RUNS=1`, plain = seed % 3 ? anyWalker(seed) : anySource(seed);
    if (!build(plain, { name: 'Pebble' }).design || plain.front.art.join('').replaceAll('.', '').length < 8) continue;     // (With nearly nothing drawn no animation of it can be kept.)
    // (In each animation somebody colored some squares in colors that nothing else has.)
    let before = plain;
    for (const [n, as] of [[1, 'idle'], [2, plain.kind === 'floats' ? 'fly' : 'walk'], [3, 'sleep']]) { const one = animated(before, as, seed * 3 + n, { id: playId(n), squares: seed % 4 }); if (one) before = given(before, one); }
    if (!before.plays) continue;
    before = frozen([1, 2].reduce((source, n) => addSkin(source, coloredFor(plain, seed * 2 + n, { id: skinId(n) })), before));
    const views = before.side?.from === 'drawn' ? ['front', 'side'] : ['front'], after = frozen(Array.from({ length: 1 + seed % 2 }).reduce((source, _, i) => anyStroke(source, views[(seed + i) % views.length], seed * 2 + i), before));
    const answer = carried(before, after);
    if (answer.none) { count[answer.none]++; continue; }
    count.something++;
    count.squares += answer.squares;
    assertSame(before, after, answer, about);
    if (!carried(before, answer.source).none) again.push(seed);
    assertTheirs(plain, after, answer, about);
    skinned.push(...assertSkins(before, after, answer, about));
  }
  // (Where legs or something that hangs got other rows, and the picture has nothing but a few squares by chance, it can be read in another way once it's in.)
  t.diagnostic(`${JSON.stringify(count)}; asked again something is left in ${again.join(', ') || 'none'}; other colors in a skin: ${skinned.length}`);
  assert.ok(again.length <= 1 + count.something * 0.04, `asked again something is left: SEED=${again.join(', ')}`);
  // (A skin that is painted square by square can find the row next to it in a picture that has one less: engine/play-paint.js.)
  assert.ok(skinned.length <= count.squares * 0.005, skinned.slice(0, 5).join('\n'));
  assert.ok(count.something > RUNS * 0.4 || RUNS < 20, JSON.stringify(count));
});

// Every square in a color that somebody only gave a picture is there after as before, as many in each picture.
function assertTheirs(plain, after, answer, about) {
  // (Ready eyes and arms have colors that no drawing has. They are the companion's all the same.)
  const design = made(plain).design, its = new Set(['front', 'side'].flatMap(view => { const figure = standingFigure(design, view, { colors: plain.colors }); return [...new Set((figure?.art ?? []).join('').replaceAll('.', ''))].map(ch => figure.colors[ch].slice(0, 7).toLowerCase()); }));
  const own = new Set(Object.keys(after.colors).filter(ch => !Object.hasOwn(plain.colors, ch) && !its.has(after.colors[ch].slice(0, 7).toLowerCase()) && !lettersOf({ pictures: [after.front, after.side].filter(one => one?.art) }).has(ch))), theirs = ({ art }) => art.map((row, r) => [...row].flatMap((ch, c) => (own.has(ch) ? [`${ch}${c - Math.floor(row.length / 2)},${r - art.length}`] : []))).flat();
  after.plays.forEach((play, k) => play.pictures.forEach((one, i) => {
    const [was, now] = [one, answer.source.plays[k].pictures[i]].map(theirs), into = answer.plays.find(({ id }) => id === play.id)?.pictures.find(its => its.i === i);
    assert.ok(now.length >= was.length, `${about}: ${play.name}, picture ${i}: ${was} and then ${now}`);
    if (!into) assert.equal(now.length, was.length, `${about}: ${play.name}, picture ${i}`);
  }));
}
// What went into a picture has, in the plain colors and in each skin, the color that the companion has there at a square that was changed. It
// gives those that are another one in a skin.
function assertSkins(before, after, answer, about) {
  const [was, is] = [before, answer.source].map(source => made(source).design), others = [];
  for (const { id, pictures } of answer.plays) {
    const play = is.plays?.find(one => one.id === id), source = after.plays.find(one => one.id === id);
    if (!play) continue;                                       // (It doesn't suit that body, so it doesn't play.)
    const now = shown(is, 'original', play.view), changed = differing(nearestTo(shown(was, 'original', play.view), now), now);
    for (const key of ['original', skinId(1), skinId(2)]) {
      const rest = shown(is, key, play.view), should = new Set(changed.map(at => rest.get(at)));
      for (const { i, art } of pictures) {
        const old = source.pictures[i].art, drawn = shown(is, key, play.view, play, i);
        if (play.as === 'fly') continue;
        // (A letter there are as many of as before is none that came.)
        const countIn = (rows, ch) => rows.join('').split(ch).length, stays = new Set([...new Set(old.join(''))].filter(ch => countIn(old, ch) === countIn(art, ch)));
        // (Ready legs can go down or up alone.)
        const isIt = (ch, r, c) => old[r]?.[c] === ch || (after.front.legs.how === 'added' && [1, 2, 3, 4].some(by => old[r - by]?.[c] === ch || old[r + by]?.[c] === ch));
        const least = all => all.map(([dc, dr]) => art.flatMap((row, r) => [...row].flatMap((ch, c) => {
          if (ch === '.' || stays.has(ch) || isIt(ch, r - dr, c - dc)) return [];
          const at = `${c - Math.floor(row.length / 2)},${r - art.length + 1}`, color = drawn.get(at);
          return color === undefined || should.has(color) ? [] : [`${at} is ${color}`];
        }))).reduce((a, b) => (b.length < a.length ? b : a)), usual = least(ways(old, art)), odd = usual.length ? least(ways(old, art, 4)) : usual;
        if (key === 'original') assert.deepEqual(odd, [], `${about}: ${source.name}, picture ${i}, not one of ${[...should]}`);
        others.push(...odd.map(one => `${about}: ${source.name}, picture ${i} in ${key}: ${one}, not one of ${[...should]}`));
      }
    }
  }
  return others;
}
// How many columns and rows a picture can have got at the left and on top: any of those it has more of, or less.
// more: also so many further on. (With a row more under its body all of it stands a row higher.)
function ways(old, art, more = 0) {
  const upTo = n => Array.from({ length: Math.abs(n) + 1 + 2 * more }, (_, i) => Math.min(0, n) - more + i);
  return upTo(art.length - old.length).flatMap(dr => upTo(art[0].length - old[0].length).map(dc => [dc, dr]));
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
