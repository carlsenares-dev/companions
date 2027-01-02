// A selection in the pixel editor takes along what belongs to it (maker/editor/selection.js): ready eyes, arms and legs when it's
// moved or flipped, and everything that is known of its squares when it's cut, copied and pasted. All as somebody does it, through
// maker/editor/work.js.
//   node --test tools/editor-selection.test.mjs                    500 orders by chance, seconds
//   DRAWINGS=5000 node --test tools/editor-selection.test.mjs      so many, and every selection on every copy of our companions
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { anySource, anyWalker, atRest, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { apart } from '../maker/arms.js';
import { copyOf } from '../maker/copy.js';
import * as M from '../maker/editor/marks.js';
import { emptied, flipped, laid, moved, pieceOf } from '../maker/editor/selection.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { addSkin, begun, cleanSource, emptySource, move, PAINT_LETTERS, partIn, PARTS, setPart, setSide, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { coloredFor } from './lib/made-skins.mjs';

const MANY = Math.max(500, Number(process.env.DRAWINGS) || 0), RED = '#e5484d', GREEN = '#4caf50';
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };
const auto = (...boxes) => ({ how: 'auto', boxes }), at = (c, r) => [c + 0.5, r + 0.5];
// A head on a body, eight columns wide, with room on every side.
const BODY = Array.from({ length: 14 }, (_, r) => (r < 2 || r > 10 ? '................' : r < 7 ? '....BBBBBBBB....' : '.....BBBBBB.....')), HEAD = [4, 2, 11, 6];
const drawnSide = art => ({ from: 'drawn', art, eyes: NONE, legs: NONE, arms: NONE, hanging: NONE });
const start = ({ aside = false, art = BODY, ...more } = {}) => drawing(art, { kind: 'legs', ...more, ...(aside && { side: drawnSide(BODY) }) });
const ready = (kinds, more) => freeze(Object.entries(kinds).reduce((of, [part, kind]) => M.added(of, 'front', part, kind), start(more)));
const boxesOf = (source, part, view = 'front') => M.marksOf(source, view, part).filter(one => one.box).map(one => one.box);
const plus = (box, [dx, dy]) => [box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy];
const mirrored = ([a, b, c, d], [c0, r0, c1, r1], way = 'across') => (way === 'across' ? [c0 + c1 - c, b, c0 + c1 - a, d] : [a, r0 + r1 - d, c, r0 + r1 - b]);
const byPlace = boxes => boxes.map(String).sort();
const tidy = source => { const work = createWork({ source }); work.firm(!source.firm); work.firm(!!source.firm); return freeze(work.now().source); };   // (as the first step leaves it)
const allOf = (source, view = 'front') => { const { art } = viewOf(source, view); return [0, 0, art[0].length - 1, art.length - 1]; };

function open(source, { clipboard = { piece: null }, view = 'front' } = {}) {
  const steps = [], work = createWork({ source }, { kept: about => steps.push(about.source), clipboard });
  if (view !== 'front') work.look(view);
  const me = { work, steps, clipboard, source: () => work.now().source, select([c0, r0, c1, r1]) { work.tool('select'); work.unselect(); work.down(at(c0, r0)); work.move([at(c1, r1)]); work.up(); return me; } };
  // Every step is a clean source and one the build step answers for.
  me.ok = () => { const now = me.source(); assert.deepEqual(cleanSource(now), now); build(now); return now; };
  me.moved = (box, by) => { me.select(box); work.nudge(by); work.end(); return me.ok(); };
  me.flipped = (box, way = 'across') => { me.select(box); work.flip(way); return me.ok(); };
  me.cut = box => { me.select(box); work.copy(true); return me.ok(); };
  me.pasted = (by = [0, 0]) => { work.paste(); if (by[0] || by[1]) work.nudge(by); work.end(); return me.ok(); };
  return me;
}

test('the first edit to a suggested side takes the same parts as coloring it by hand', () => {
  const front = ready({ eyes: 'round', arms: 'block', legs: 'thin2' });
  const piece = pieceOf(drawing(['R...', '....', '....', '....'], { colors: { R: RED } }), 'front', [0, 0, 0, 0]);
  // Two independent edits can give a new color different names.
  const drawingOf = ({ names, ...source }) => source;
  const box = [2, 1, 7, 5], edits = {
    fill({ work }) { work.tool('fill'); work.choose(RED); work.press([0, 0]); },
    erase(me) {
      const { work } = me, { art } = work.drawn() ?? work.suggestion(), r = art.findIndex(row => /[^.]/.test(row));
      work.tool('eraser'); work.press([art[r].search(/[^.]/), r]);
    },
    shift({ work }) { work.tool('size'); work.shift([0, 1]); },
    move(me) { me.moved(box, [1, 1]); },
    flip(me) { me.flipped(box); },
    paste(me) { me.pasted(); },
    cut(me) { me.cut(box); },
    delete(me) { me.select(box); me.work.empty(); },
  };
  for (const from of ['front', 'plain']) for (const [action, edit] of Object.entries(edits)) {
    const source = setSide(front, { from }), options = { view: 'side', clipboard: { piece } }, what = `${from}, ${action}`;
    const ours = open(source, options), explicit = open(source, { ...options, clipboard: { piece } });
    explicit.work.side('drawn');
    const before = explicit.source();
    edit(explicit);
    assert.notEqual(explicit.source(), before, what);
    edit(ours);
    assert.deepEqual(ours.steps.map(drawingOf), [drawingOf(explicit.source())], what);
    const changed = ours.source();
    ours.work.undo(); assert.equal(ours.source(), source, what);
    ours.work.redo(); assert.equal(ours.source(), changed, what);
  }
});

test('looking at or making no effective change to a suggestion leaves it out of history', () => {
  const source = start(), me = open(source, { view: 'side' }), { work } = me, { art } = work.suggestion(), row = art.findIndex(line => /[^.]/.test(line)), col = art[row].search(/[^.]/);
  work.tool('picker'); work.press([col, row]); work.tip(3); work.tip(1);
  work.press([col, row]);                                      // Pencil in the picked color.
  work.tool('fill'); work.press([col, row]);                   // Fill in the same color.
  work.tool('eraser'); work.press([0, 0]);
  me.select([0, 0, 1, 1]);
  assert.deepEqual(work.selected(), [0, 0, 1, 1]);
  work.nudge([1, 0]); work.end();
  me.select([col, row, col, row]); work.copy(); work.paste(); work.end();
  work.tool('pencil'); work.choose(RED); work.down(at(0, 0)); work.move([at(1, 0)]);
  assert.ok(work.picture().held);
  assert.equal(me.source(), source);
  assert.equal(work.takeBack(), true);
  assert.equal(work.picture().held, null);
  assert.deepEqual(me.steps, []);
  assert.equal(work.can().undo, false);
});

// ---------- ready parts, moved and flipped ----------
const READY = Object.entries(M.READY).flatMap(([part, kinds]) => Object.keys(kinds).map(kind => [part, kind]));
test('each kind of ready part goes along with the squares it belongs to, in front and from a side of its own', () => {
  for (const [part, kind] of READY) for (const view of ['front', 'side']) {
    const source = ready({ [part]: kind }, { aside: true }), was = boxesOf(source, part, view), all = allOf(source, view), other = view === 'front' ? 'side' : 'front', what = `${part}, ${kind}, ${view}`;
    assert.ok(was.length > 0, what);
    // (The engine always draws a thin arm in front of a side: that one has no place across.)
    const by = [part === 'arms' && kind === 'thin' && view === 'side' ? 0 : 1, -1], moved = open(source, { view }).moved(all, by);
    assert.deepEqual(boxesOf(moved, part, view), was.map(box => plus(box, by)), what);
    if (part !== 'arms' || view === 'side') assert.deepEqual(boxesOf(moved, part, other), boxesOf(source, part, other), `${what}: the other view keeps its own places`);
    const across = open(source, { view }).flipped(all);
    if (!(part === 'arms' && kind === 'thin' && view === 'side')) assert.deepEqual(byPlace(boxesOf(across, part, view)), byPlace(was.map(box => mirrored(box, all))), `${what}, flipped`);
    const down = open(source, { view }).flipped(all, 'down'), low = viewOf(down, view).art.findLastIndex(row => /[^.]/.test(row)) + 1;
    assert.deepEqual(boxesOf(down, part, view), part === 'legs' ? was.map(([a, b, c, d]) => [a, low, c, low + d - b]) : was.map(box => mirrored(box, all, 'down')), `${what}, upside down: in its mirrored row, and legs under all there is`);
  }
});
test('a head that is moved takes its ready eyes, and nothing else goes', () => {
  const source = ready({ eyes: 'round', arms: 'block', legs: 'thin2' }), me = open(source), moved = me.moved(HEAD, [2, -1]);
  assert.deepEqual(boxesOf(moved, 'eyes'), boxesOf(source, 'eyes').map(box => plus(box, [2, -1])));
  assert.deepEqual([moved.front.legs, me.steps.length], [source.front.legs, 1], 'legs hang from the body, which stayed; squares and eyes are one step');
  me.work.undo();
  assert.equal(me.source(), source);
  // An eye by itself, never with its other half.
  const [left, right] = boxesOf(source, 'eyes'), one = open(source).moved([4, 2, left[2], 6], [-1, 0]);
  assert.deepEqual(boxesOf(one, 'eyes'), [plus(left, [-1, 0]), right]);
});
test('a whole body moved by a column moves its arms by one column, not by two', () => {
  for (const kind of ['thin', 'block']) {
    const source = ready({ arms: kind }), was = boxesOf(source, 'arms');
    assert.deepEqual(boxesOf(open(source).moved(allOf(source), [1, 0]), 'arms'), was.map(box => plus(box, [1, 0])), kind);
  }
});
test('an arm that is selected without its body goes as far as it is dragged, and the other one stays', () => {
  for (const kind of ['thin', 'block']) for (const i of [0, 1]) {
    const source = ready({ arms: kind }), was = boxesOf(source, 'arms'), by = [i ? 1 : -1, 1];
    assert.deepEqual(boxesOf(open(source).moved(was[i], by), 'arms'), was.map((box, k) => (k === i ? plus(box, by) : box)), `${kind}, ${i}`);
  }
});
test('as near as it may come: an eye stays on the drawing, an arm on a row of its body, a leg goes only across', () => {
  const source = ready({ eyes: 'round', arms: 'block', legs: 'block2' }), [w, h] = [allOf(source)[2] + 1, allOf(source)[3] + 1], [eye] = boxesOf(source, 'eyes'), [arm] = boxesOf(source, 'arms'), legs = boxesOf(source, 'legs');
  assert.deepEqual(boxesOf(open(source).moved(eye, [-14, -14]), 'eyes')[0], [0, 0, eye[2] - eye[0], eye[3] - eye[1]], 'in the corner');
  assert.deepEqual([boxesOf(open(source).moved(arm, [0, 14]), 'arms')[0][1], boxesOf(open(source).moved(arm, [0, -14]), 'arms')[0][1]], [10, 2], 'the last row of its body, and the first');
  // The rows its legs hang from, moved down: the legs come down with them, by themselves.
  const down = open(source).moved([0, 9, w - 1, h - 1], [1, 1]);
  assert.deepEqual(boxesOf(down, 'legs'), legs.map(box => plus(box, [1, 1])));
});
test('a leg goes along with what it hangs from: the square right above it, or the whole last row where nothing is', () => {
  const source = ready({ legs: 'thin2' }), [left, right] = boxesOf(source, 'legs'), low = left[1] - 1;
  assert.deepEqual(boxesOf(open(source).moved([left[0], low, left[2], low], [-2, 0]), 'legs'), [plus(left, [-2, 0]), right]);
  assert.deepEqual(boxesOf(open(source).moved([0, 2, 15, low - 1], [1, 0]), 'legs'), [left, right], 'without the last row they stay');
  // One that stands beside what it hangs from goes with all of that.
  const beside = freeze(setPart(source, 'front', 'legs', { ...source.front.legs, cols: [3, 12] }));
  assert.deepEqual(boxesOf(open(beside).moved(allOf(beside), [1, 0]), 'legs').map(box => box[0]), [4, 13]);
  assert.deepEqual(boxesOf(open(beside).moved([0, 0, 8, 13], [1, 0]), 'legs').map(box => box[0]), [3, 12], 'and stays with half of it');
});
// Arms that differ in everything: size, height, color.
const UNEVEN = (() => {
  let source = ready({ arms: 'block' }, { aside: true });
  source = M.markSized(M.markMoved(source, 'front', 'arms:1', [1, 1], false), 'front', 'arms:1', [1, 1], [1, 1], false);
  return freeze(M.tinted(source, 'front', 'arms', RED, 1));
})();
const looks = source => M.marksOf(source, 'front', 'arms').map(({ box, i }) => [box.join(), M.colorOf(source.front.arms, i)]);
test('two arms that differ change places with all they have, from the side too; flipped again they are as before', () => {
  const all = allOf(UNEVEN), [left, right] = looks(UNEVEN), me = open(UNEVEN), across = me.flipped(all), box = one => mirrored(one[0].split(',').map(Number), all).join();
  assert.deepEqual(looks(across), [[box(right), right[1]], [box(left), left[1]]]);
  const { row, at: place = 0, width, color } = across.side.arms;
  assert.deepEqual([row, place, width, color], [UNEVEN.side.arms.row, UNEVEN.side.arms.at ?? 0, across.front.arms.width, RED], 'from the side it is the other one now, in the place that view has');
  assert.deepEqual(me.flipped(all).front, UNEVEN.front);
  // The companion is its mirror image, also with arms that are drawn.
  const art = { art: ['BK', 'BB', 'KB', 'KK'], artR: ['KBB', 'BBB', 'BBK', 'KKK', 'KBK', 'BBB'] };
  const drawn = freeze(setPart(start({ colors: { B: '#3db4f5', K: '#1b2a40' } }), 'front', 'arms', { how: 'added', style: 'block', row: 6, width: 2, length: 4, color: RED, hand: RED, right: { row: 8, width: 3, length: 6 }, ...art }));
  assert.deepEqual([drawn.front.arms.art, drawn.front.arms.artR], [art.art, art.artR]);
  const seen = source => { const all = [...atRest(build(source).design)].map(([key, color]) => [...key.split(',').map(Number), color]), wide = Math.max(...all.map(q => q[0])); return { is: byPlace(all), turned: byPlace(all.map(([c, r, color]) => [wide - c, r, color])) }; };
  assert.deepEqual(seen(open(drawn).flipped(allOf(drawn))).is, seen(drawn).turned);
  assert.deepEqual(seen(open(ready({ eyes: 'round', arms: 'block', legs: 'block4' })).flipped(all)).is, seen(ready({ eyes: 'round', arms: 'block', legs: 'block4' })).turned);
});
test('an arm that is painted for the side keeps its size there when the arms in front change places', () => {
  const arms = { how: 'added', style: 'block', row: 6, width: 2, length: 4, color: RED, hand: GREEN, sleeve: 2, right: { row: 8, width: 3, length: 6, color: GREEN }, sideArt: ['BK', 'BB', 'KB', 'KK'] }, colors = { B: '#3db4f5', K: '#1b2a40' };
  const source = freeze(cleanSource({ ...start({ aside: true, colors }), front: { ...start({ colors }).front, arms }, side: { ...drawnSide(BODY), arms: { ...arms, row: 7 } } })), across = open(source).flipped(allOf(source));
  assert.deepEqual([across.front.arms.width, across.front.arms.right.width, across.front.arms.sideArt], [3, 2, arms.sideArt]);
  assert.deepEqual(atRest(build(across).design, 'side'), atRest(build(source).design, 'side'));
});
test('an eye that glows stays in its row when it goes across', () => {
  const eyes = { how: 'added', style: 'notch', at: [[5, 4], [10, 4]], color: '#102030', glow: RED }, source = freeze(start({ eyes }));
  assert.deepEqual(source.front.eyes, eyes);
  assert.deepEqual(M.markMoved(source, 'front', 'eyes:0', [1, 0], false).front.eyes.at, [[6, 4], [10, 4]], 'taken hold of');
  assert.deepEqual(open(source).moved(HEAD, [1, 0]).front.eyes.at, [[6, 4], [11, 4]], 'in a selection');
});
test('of two arms with one selected that one stays on its side, and one alone is the other one then', () => {
  const [left, right] = boxesOf(UNEVEN, 'arms'), half = [left[0], 0, 7, 13], one = open(UNEVEN).flipped(half);
  assert.deepEqual([M.colorOf(one.front.arms, 0), boxesOf(one, 'arms')[1].join()], [M.colorOf(UNEVEN.front.arms, 0), right.join()]);
  assert.deepEqual(boxesOf(one, 'arms')[0], mirrored(left, half), 'it is where the selection took it');
  const alone = freeze(M.markGone(UNEVEN, 'front', 'arms:0', false)), all = allOf(alone), other = open(alone).flipped(all);
  assert.deepEqual([other.front.arms.only, other.side.arms.only, boxesOf(other, 'arms')], ['left', 'left', [mirrored(right, all)]]);
  // Flipped by itself it goes nowhere, so it's still the same one.
  assert.deepEqual([open(alone).flipped(right).front, open(alone).flipped(right, 'down').front], [alone.front, alone.front]);
});
test('where nothing stands up any more, arms stay as they are said', () => {
  const source = ready({ arms: 'block' }), over = open(source).moved(allOf(source), [0, -10]);
  assert.equal(M.readyOn(over, 'front').stands, undefined, 'one row is left: no body');
  assert.deepEqual(over.front.arms, source.front.arms);
});
test('while it floats the grid shows what putting it down gives, and where it began it is as before', () => {
  const source = ready({ eyes: 'bead', arms: 'block', legs: 'thin2' }), me = open(source), before = me.work.picture();
  me.select(allOf(source)); me.work.nudge([2, 1]);
  const { ready: over, art, source: shown } = me.work.picture();
  assert.notDeepEqual(over, before.ready);
  assert.equal(me.steps.length, 0);
  me.work.nudge([-2, -1]);
  assert.deepEqual([me.work.picture().source === source, me.work.picture().ready], [true, before.ready]);
  me.work.nudge([2, 1]); me.work.end();
  assert.deepEqual([me.source() === shown, me.steps.length], [true, 1], 'the very same drawing');
  assert.deepEqual([me.work.picture().ready, me.work.picture().art], [over, art]);
});

// ---------- cut, copied and pasted ----------
// A face with everything there is to know of it: eyes, mouth, arms with a dot, legs, the line its hat sits on.
const FACE = ['............', '..BBBBBBBB..', '..BKBBBBKB..', '..BBBBBBBB..', '..BBBPPBBB..', '.LBBBBBBBBL.', '.LBBBBBBBBL.', '..BBBBBBBB..', '..F......F..', '..F......F..', '............', '............'];
const KNOWN = freeze(drawing(FACE, { kind: 'legs', eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]), arms: { how: 'painted', boxes: [[1, 5, 1, 6], [10, 5, 10, 6]], turn: [[3, 10], null] }, legs: auto([2, 8, 2, 9], [9, 8, 9, 9]), mouth: [5, 4, 6, 4], head: { cols: [3, 8], top: 1 } }));
const TOP = [0, 0, 11, 4], parts = view => Object.fromEntries([...PARTS, 'mouth', 'head'].map(part => [part, view[part]]));
test('cut and pasted in the same place, everything that was known of it is known again', () => {
  for (const source of [KNOWN, ready({ eyes: 'round', arms: 'thin', legs: 'thin4' }), ready({ eyes: 'bar', arms: 'block', legs: 'block2' })]) {
    const me = open(source), none = me.cut(allOf(source));
    assert.deepEqual([none.front.art.join('').replaceAll('.', ''), ...PARTS.flatMap(part => boxesOf(none, part)), none.front.mouth, none.front.head], ['', undefined, undefined], 'cut, all of it is gone');
    const back = me.pasted();
    assert.deepEqual([back.front, build(back).design, me.steps.length], [source.front, build(source).design, 2]);
    me.work.undo(); me.work.undo();
    assert.equal(me.source(), source);
  }
});
test('Delete takes what lay in the selection as a whole, and Undo has it back', () => {
  const me = open(KNOWN);
  me.select(TOP); me.work.empty();
  const { front } = me.ok();
  assert.deepEqual(parts(front), { ...parts(KNOWN.front), eyes: NONE, mouth: undefined, head: undefined });
  me.work.undo();
  assert.equal(me.source(), KNOWN);
  // A frame that waits for its squares lies there too. And a ready one goes from the other view only when none is left in front.
  const waits = freeze(setPart(KNOWN, 'front', 'eyes', marked([0, 0, 0, 0], [8, 2, 8, 2])));
  assert.deepEqual(open(waits).cut([0, 0, 2, 4]).front.eyes, marked([8, 2, 8, 2]));
  const source = ready({ eyes: 'round' }, { aside: true }), [left] = boxesOf(source, 'eyes');
  assert.deepEqual([open(source).cut(left).side.eyes.how, open(source).cut(HEAD).side.eyes], ['added', NONE]);
  const aside = open(source, { view: 'side' }).cut(allOf(source, 'side'));
  assert.deepEqual([aside.side.eyes, aside.front], [NONE, source.front]);
});
test('a piece knows the marks that lay in it as a whole, counted from its corner, and one without any knows of none', () => {
  const { work, clipboard, select } = open(KNOWN);
  select([1, 1, 10, 6]); work.copy();
  assert.deepEqual(clipboard.piece.marks, { eyes: marked([2, 1, 2, 1], [7, 1, 7, 1]), mouth: marked([4, 3, 5, 3]), head: marked([2, 0, 7, 0]), arms: { how: 'painted', boxes: [[0, 4, 0, 5], [9, 4, 9, 5]], turn: [[1, 8], null] } });
  select([2, 3, 9, 3]); work.copy();
  assert.equal(Object.hasOwn(clipboard.piece, 'marks'), false);
});
test('into an empty drawing it brings its marks, one place further too, and in one that has its own only its squares', () => {
  const clipboard = { piece: null }, from = open(KNOWN, { clipboard });
  from.select(TOP); from.work.copy();
  const empty = open(emptySource('noLegs', 12, 12), { clipboard }).pasted([1, 2]).front;
  assert.deepEqual([empty.eyes, empty.mouth, empty.head], [marked([4, 4, 4, 4], [9, 4, 9, 4]), [6, 6, 7, 6], { cols: [4, 9], top: 3 }]);
  const own = freeze(drawing(FACE, { kind: 'legs', eyes: marked([3, 2, 3, 2]) })), got = open(own, { clipboard }).pasted([0, 6]).front;
  assert.deepEqual([got.eyes, got.mouth, got.head], [own.front.eyes, [5, 10, 6, 10], { cols: [3, 8], top: 7 }], 'no third eye, but the mouth it had not said anything about');
  const mute = freeze(drawing(FACE, { kind: 'legs', mouth: NONE })), still = open(mute, { clipboard }).pasted().front;
  assert.deepEqual([still.mouth, still.eyes], [NONE, KNOWN.front.eyes], 'somebody said that there is no mouth');
});
test('what comes along takes the place of what is found there by itself in the same step', () => {
  // Two legs are found under what is pasted. Only one of them was a leg.
  const source = freeze(setPart(KNOWN, 'front', 'legs', marked([2, 8, 2, 9]))), clipboard = { piece: null }, me = open(source, { clipboard });
  me.select(allOf(source)); me.work.copy();
  const plain = { ...clipboard.piece, marks: undefined };
  assert.equal(open(emptySource('legs', 12, 12), { clipboard: { piece: plain } }).pasted().front.legs.boxes.length, 2);
  assert.deepEqual(open(emptySource('legs', 12, 12), { clipboard }).pasted().front.legs, source.front.legs);
});
test('from the front to the side: eyes, mouth and legs, and of two arms the near one', () => {
  const source = freeze({ ...KNOWN, side: { ...drawnSide(Array(12).fill('............')) } }), me = open(cleanSource(source));
  me.select(allOf(source)); me.work.copy(); me.work.look('side');
  const { side } = me.pasted();
  assert.deepEqual(side.art, FACE);
  assert.deepEqual([side.eyes, side.legs, side.mouth, side.arms], [KNOWN.front.eyes, KNOWN.front.legs, KNOWN.front.mouth, { how: 'painted', boxes: [[1, 5, 1, 6]], turn: [[3, 10]] }]);
  // Ready ones are those of the front, with a place of their own.
  const two = ready({ eyes: 'round', arms: 'block', legs: 'thin2' }, { aside: true }), bare = freeze(cleanSource({ ...two, side: drawnSide(two.side.art.map(row => '.'.repeat(row.length))) })), again = open(bare);
  again.select(allOf(bare)); again.work.copy(); again.work.look('side');
  // (A wide arm begins on the body there: as near as it may come.)
  const got = again.pasted(), [arm] = boxesOf(bare, 'arms');
  assert.deepEqual([boxesOf(got, 'eyes', 'side'), boxesOf(got, 'legs', 'side'), boxesOf(got, 'arms', 'side')], [boxesOf(bare, 'eyes'), boxesOf(bare, 'legs'), [plus(arm, [4 - arm[0], 0])]]);
  assert.equal(got.front, bare.front);
});
test('ready ones and colored ones are still never mixed, and no mark of the other view is paid for it', () => {
  const clipboard = { piece: null }, from = open(ready({ eyes: 'round' }), { clipboard });
  from.select(HEAD); from.work.copy();
  const seen = freeze({ ...drawing(FACE, { kind: 'legs', side: { art: FACE, eyes: KNOWN.front.eyes } }) });
  for (const [view, what] of [['front', 'the side has colored ones'], ['side', 'the front has none']]) {
    const source = view === 'front' ? seen : freeze(cleanSource({ ...seen, side: drawnSide(FACE) })), got = open(source, { clipboard, view }).pasted();
    assert.deepEqual([got[view].eyes, got[view === 'front' ? 'side' : 'front'].eyes], [NONE, source[view === 'front' ? 'side' : 'front'].eyes], what);
  }
  const other = freeze(cleanSource({ ...ready({ eyes: 'bar' }), side: drawnSide(BODY) }));
  assert.deepEqual(open(other, { clipboard, view: 'side' }).pasted().side.eyes, NONE, 'the front has others');
});
test('what doesn’t fit is left out as a whole: too many, over the edge, no legs on this kind, nothing to hang on', () => {
  const clipboard = { piece: null }, from = open(KNOWN, { clipboard }), empty = (kind = 'legs') => open(emptySource(kind, 12, 12), { clipboard });
  from.select(allOf(KNOWN)); from.work.copy();
  const out = empty().pasted([-2, 0]).front;
  assert.deepEqual([out.eyes, out.mouth, out.head, out.legs.boxes, partIn(out, 'arms').boxes], [marked([1, 2, 1, 2], [6, 2, 6, 2]), [3, 4, 4, 4], { cols: [1, 6], top: 1 }, [[0, 8, 0, 9], [7, 8, 7, 9]], []], 'one arm is outside, so both are left out, with their dots');
  assert.deepEqual([empty('noLegs').pasted().front.legs, empty('noLegs').pasted().front.eyes], [NONE, KNOWN.front.eyes]);
  const { piece } = clipboard;
  clipboard.piece = { ...piece, marks: { ...piece.marks, eyes: marked(...Array.from({ length: 9 }, (_, i) => [i, 1, i, 1])) } };
  assert.deepEqual([empty().pasted().front.eyes, empty().pasted().front.mouth], [auto(), KNOWN.front.mouth]);
  // Three squares of a body in one row, with ready arms: nothing stands up there.
  const flat = open(ready({ arms: 'block' }), { clipboard }), [arm] = boxesOf(flat.source(), 'arms');
  flat.select([0, arm[1], 15, arm[3]]); flat.work.copy();
  assert.equal(clipboard.piece.marks.arms.boxes.length, 2);
  clipboard.piece = { ...clipboard.piece, cells: clipboard.piece.cells.slice(0, 3) };
  assert.equal(open(emptySource('legs', 16, 14), { clipboard }).pasted().front.arms.how, 'auto');
});
test('ready parts bring their colors, also where those have other letters or there is no room for them', () => {
  const eyes = { how: 'added', style: 'pupil', at: [[5, 3], [9, 3]], color: '#102030', white: '@~P', iris: '@K', lid: '@main' }, clipboard = { piece: null };
  const source = freeze(drawing(BODY, { kind: 'legs', colors: { B: '#3db4f5', K: '#102030', P: '#ff8fb0' }, eyes })), from = open(source, { clipboard });
  from.select(HEAD); from.work.copy();
  const into = freeze(drawing(BODY.map(row => row.replaceAll('B', 'K')), { kind: 'legs', colors: { K: GREEN } })), got = open(into, { clipboard }).pasted([0, 6]), { how, iris, white, lid } = got.front.eyes;
  assert.equal(how, 'added');
  assert.deepEqual([got.colors[iris[1]], white.slice(0, 2), got.colors[white[2]], lid], ['#102030', '@~', '#ff8fb0', '@main']);
  assert.notEqual(iris, '@K', 'that letter is another color there');
  // 63 colors, and only room for the one its squares have.
  const full = Array.from({ length: 63 }, (_, i) => `#0000${(i + 16).toString(16)}`).reduce((of, hex, i) => { const work = createWork({ source: of }); work.mirror(); work.choose(hex); work.press([i % 16, Math.floor(i / 16)]); return work.now().source; }, emptySource('legs', 16, 14));
  const tight = open(full, { clipboard });
  from.select(HEAD); from.work.copy();
  const last = tight.pasted([0, 6]);
  assert.deepEqual([last.front.eyes, Object.keys(last.colors).length], [auto(), 64]);
});
test('of what floats Copy and Cut take the marks along, and what lies under it keeps its own', () => {
  const under = freeze(drawing(FACE, { kind: 'legs', eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]), mouth: [5, 4, 6, 4] }));
  for (const cuts of [false, true]) {
    const { work, clipboard, select, ok } = open(under);
    select([0, 0, 11, 3]); work.nudge([0, 1]); work.copy(cuts);
    assert.deepEqual(clipboard.piece.marks, { eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]) });
    const { front } = ok();
    assert.deepEqual([front.eyes, front.mouth], cuts ? [NONE, [5, 4, 6, 4]] : [marked([3, 3, 3, 3], [8, 3, 8, 3]), [5, 4, 6, 4]]);
    // Of what stands out over the edge only what is still there as a whole.
    select([0, 0, 11, 11]); work.nudge([-4, 0]); work.copy();
    assert.deepEqual(clipboard.piece.marks.eyes?.boxes, cuts ? undefined : [[4, 3, 4, 3]]);
  }
});
test('what is pasted is seen as it will be, its ready parts too', () => {
  const clipboard = { piece: null }, from = open(ready({ eyes: 'round', arms: 'block' }), { clipboard });
  from.select(allOf(from.source())); from.work.copy();
  const me = open(emptySource('legs', 16, 14), { clipboard });
  me.work.paste();
  const { ready: over, source } = me.work.picture();
  assert.ok(over.length > 0);
  me.work.end();
  assert.equal(me.source(), source);
});

// ---------- the other view, and what is still there ----------
// Ready eyes and legs that are smaller from the side and have another color there, as those of a copied companion can.
const APART = (() => {
  const source = ready({ eyes: 'bead', arms: 'block', legs: 'block2' }, { aside: true }), { side } = source;
  return tidy(cleanSource({ ...source, side: { ...side, eyes: { ...side.eyes, w: 1, h: 2, color: GREEN }, legs: { ...side.legs, width: 1 }, arms: { ...side.arms, width: 1, color: GREEN } } }));
})();
const PARTS_READY = Object.keys(M.READY), readyIn = (source, view) => Object.fromEntries(PARTS_READY.map(part => [part, viewOf(source, view)?.[part]]));
test('what is done to ready ones in one view changes in the other one only what is another now', () => {
  for (const [view, other] of [['front', 'side'], ['side', 'front']]) {
    const all = allOf(APART, view), as = readyIn(APART, other);
    assert.deepEqual(readyIn(open(APART, { view }).moved(all, [1, 1]), other), as, `${view}: moved`);
    for (const way of ['across', 'down']) assert.deepEqual(readyIn(open(APART, { view }).flipped(all, way), other), as, `${view}: flipped ${way}`);
    for (const part of PARTS_READY) {
      const id = `${part}:0`, is = source => viewOf(source, other)[part], was = as[part], { width: wide } = viewOf(APART, view)[part], bigger = M.markSized(APART, view, id, [1, 0], [1, 0], false);
      assert.deepEqual(is(M.markMoved(APART, view, id, [1, 1], false)), was, `${view}, ${part}: taken hold of`);
      if (part === 'eyes') assert.deepEqual(is(bigger), { ...was, w: viewOf(bigger, view).eyes.w }, `${view}: wider, and as high as it was`);
      else assert.equal(is(M.markSized(APART, view, id, [0, 1], [0, 1], false)).width, was.width, `${view}, ${part}: longer, and as wide as it was, not ${wide}`);
      const red = is(M.tinted(APART, view, part, RED));
      assert.deepEqual([M.colorOf(red), red.w, red.h, red.width], [RED, was.w, was.h, was.width], `${view}, ${part}: another color`);
    }
    // Another kind has sizes of its own, and each view keeps its color.
    const next = M.added(APART, view, 'eyes', 'bar');
    assert.deepEqual([next.front, next.side].map(({ eyes }) => [eyes.style, M.colorOf(eyes), eyes.h]), [APART.front, APART.side].map(({ eyes }) => ['block', M.colorOf(eyes), undefined]), view);
  }
  // (Those of a copied companion can say no color at all.)
  const plain = freeze(cleanSource({ ...APART, front: { ...APART.front, eyes: { how: 'added', style: 'pupil', at: [[5, 4], [9, 4]] }, arms: { how: 'added', style: 'block', row: 6, width: 2, length: 2, art: ['BB', 'BB'] } } }));
  assert.deepEqual([M.added(plain, 'front', 'eyes', 'dot').front.eyes.style, M.added(plain, 'front', 'arms', 'thin').front.arms.how], ['notch', 'added']);
  // Where both have the same, a new size and color still go to both, and what somebody takes away.
  const both = ready({ eyes: 'bead', legs: 'block2' }, { aside: true }), next = M.tinted(M.markSized(both, 'side', 'eyes:0', [1, 1], [1, 1], false), 'side', 'eyes', RED);
  assert.deepEqual({ ...next.front.eyes, at: 0 }, { ...next.side.eyes, at: 0 });
  assert.deepEqual([next.front.eyes.w, next.front.eyes.h, next.front.eyes.color], [3, 4, RED]);
});
test('one of two that is cut comes back beside the one that is still there, also one place further', () => {
  // A framed one, with its dot.
  for (const [part, box] of [['eyes', [3, 2, 3, 2]], ['arms', [1, 5, 1, 6]], ['legs', [2, 8, 2, 9]]]) {
    const source = part === 'legs' ? freeze(setPart(KNOWN, 'front', 'legs', marked([2, 8, 2, 9], [9, 8, 9, 9]))) : KNOWN, was = source.front[part], me = open(source);
    assert.equal(partIn(me.cut(box).front, part).boxes.length, 1, part);
    const back = me.pasted([0, 1]).front[part];
    assert.deepEqual(back, { ...was, boxes: [plus(was.boxes[0], [0, 1]), was.boxes[1]], ...(was.turn && { turn: [[was.turn[0][0], was.turn[0][1] + 2], null] }) }, part);
    assert.deepEqual(open(source).cut(box).front[part].boxes, [was.boxes[1]]);
  }
  // A ready one. Arms that differ bring their size and color.
  const source = freeze(M.tinted(M.markSized(ready({ eyes: 'bead', arms: 'block', legs: 'block2' }, { aside: true }), 'front', 'arms:0', [0, 1], [0, 1], false), 'front', 'arms', RED, 0));
  for (const part of PARTS_READY) for (const i of [0, 1]) {
    const boxes = boxesOf(source, part), [a, b, c, d] = boxes[i], me = open(source), box = part === 'legs' ? [a, 0, c, 13] : [a, b, c, d], left = me.cut(box);
    assert.deepEqual(boxesOf(left, part), [boxes[1 - i]], `${part}, ${i}`);
    const by = part === 'legs' ? [i ? 1 : -1, 0] : [0, 1], back = me.pasted(by);
    assert.deepEqual(boxesOf(back, part), boxes.map((one, k) => (k === i ? plus(one, by) : one)), `${part}, ${i}: back`);
    assert.deepEqual([0, 1].map(k => M.colorOf(back.front[part], k)), [0, 1].map(k => M.colorOf(source.front[part], k)));
    if (part !== 'arms') assert.deepEqual(back.side, source.side); else assert.deepEqual([boxesOf(back, part, 'side'), back.side.arms.right], [boxesOf(source, part, 'side'), source.side.arms.right]);
  }
});
test('cut and pasted in place, frames that lie on each other are as they were', () => {
  const art = BODY.map((row, r) => (r === 4 ? '....BKKBBBKKB...' : row)), eyes = marked([5, 4, 6, 4], [6, 4, 7, 5], [10, 4, 11, 4]);
  const source = freeze(tidy(setPart(start({ art, colors: { B: '#3db4f5', K: '#1b2a40' } }), 'front', 'eyes', eyes))), me = open(source);
  assert.deepEqual(me.cut([5, 4, 6, 4]).front.eyes.boxes, eyes.boxes.slice(1));
  assert.deepEqual(me.pasted(), source);
});
test('all of a drawing is copied, cut and pasted, also when its ready eyes are in its main color, whatever that is', () => {
  for (const view of ['front', 'side']) {
    const eyes = { how: 'added', style: 'pupil', at: [[5, 4], [9, 4]], iris: '@main' }, was = start({ aside: true, colors: { B: '#3db4f5' } }), source = freeze(tidy(setPart(setPart(was, 'front', 'eyes', eyes), 'side', 'eyes', eyes))), me = open(source, { view });
    assert.equal(source.front.eyes.iris, '@main');
    me.select(allOf(source, view)); me.work.copy();
    assert.ok(me.clipboard.piece.marks.eyes, view);
    me.cut(allOf(source, view));
    assert.deepEqual(me.pasted(), source, view);
  }
});
test('drawn arms and legs come back beside the other one with their own drawings', () => {
  const colors = { B: '#3db4f5', K: '#1b2a40' }, legs = { how: 'added', style: 'block', cols: [5, 9], width: 2, length: 2, art: ['BK', 'KK'], sideArt: ['KB', 'KK'] };
  const arms = { how: 'added', style: 'block', row: 6, width: 2, length: 3, right: { row: 7, width: 3, length: 4 }, art: ['BK', 'BB', 'KB'], artR: ['KBB', 'BBB', 'BBK', 'KKK'] }, source = freeze(cleanSource({ ...start({ colors }), front: { ...start({ colors }).front, arms, legs } }));
  assert.deepEqual([source.front.arms, source.front.legs], [arms, legs]);
  for (const part of ['arms', 'legs']) for (const i of [0, 1]) {
    const [a, b, c, d] = boxesOf(source, part)[i], me = open(source), left = me.cut(part === 'legs' ? [a, 0, c, 13] : [a, b, c, d]).front[part];
    // (A leg on the right half is the drawing mirrored.)
    assert.deepEqual(part === 'legs' ? left.art : [left.art], part === 'arms' ? [i ? arms.art : arms.artR] : i ? legs.art : [['KB', 'KK']], `${part}, ${i}: the one that stays is as it was`);
    const by = part === 'legs' ? [0, -1] : [0, 1], back = me.pasted(by).front[part];
    assert.deepEqual(part === 'legs' ? back : { ...back, row: 6, right: arms.right }, source.front[part], `${part}, ${i}`);
  }
});
test('beside one that is there comes only one of its kind, never on it and never a third one', () => {
  const source = ready({ eyes: 'bead' }), [left, right] = boxesOf(source, 'eyes'), clipboard = { piece: null }, me = open(source, { clipboard });
  me.select(left); me.work.copy();
  assert.deepEqual(me.pasted([0, 4]).front.eyes, source.front.eyes, 'a copied eye makes no third one');
  const one = freeze(M.markGone(source, 'front', 'eyes:0', false)), into = (of, by) => open(of, { clipboard }).pasted(by).front.eyes;
  assert.deepEqual(into(one, [right[0] - left[0], 1]), one.front.eyes, 'on the other one');
  assert.equal(into(one, [0, 1]).at.length, 2);
  // In another drawing they are like the one that is there, if that is as large.
  assert.deepEqual(into(M.tinted(one, 'front', 'eyes', RED), [0, 1]).color, RED);
  for (const [what, other] of [['another size', M.markSized(one, 'front', 'eyes:0', [1, 0], [1, 0], false)], ['another style', M.markGone(M.added(source, 'front', 'eyes', 'round'), 'front', 'eyes:0', false)], ['a frame', setPart(one, 'front', 'eyes', marked([9, 5, 9, 5]))]]) {
    const got = into(freeze(other), [0, 3]);
    assert.deepEqual(got, other.front.eyes, what);
  }
});
test('what went from the side with the front’s last ones comes back with them, but not in another drawing', () => {
  const me = open(APART), none = me.cut(allOf(APART));
  assert.deepEqual(readyIn(none, 'side'), { eyes: NONE, legs: NONE, arms: NONE });
  assert.deepEqual(readyIn(me.pasted([1, 0]), 'side'), readyIn(APART, 'side'), 'wherever it is put down');
  const other = freeze(cleanSource({ ...none, side: { ...none.side, art: ['B...............', ...none.side.art.slice(1)] } }));
  assert.deepEqual(readyIn(open(other, { clipboard: me.clipboard }).pasted(), 'side'), { eyes: NONE, legs: NONE, arms: NONE }, 'its side has one square more');
  // And an eye that somebody took off the side doesn't come with one in front.
  const plain = ready({ eyes: 'round' }, { aside: true }), one = open(plain);
  one.cut(boxesOf(plain, 'eyes')[0]); one.work.look('side'); one.work.none('eyes'); one.work.look('front');
  assert.deepEqual([one.pasted().front.eyes.at.length, one.source().side.eyes], [2, NONE]);
});
test('all of the front is cut, something is colored in a new color, and the front is pasted: the side has its ready parts again, in their colors', () => {
  // (The first letter is the one that is free once the side's legs are gone, so the new color has it where no skin says anything about it.)
  const [A] = PAINT_LETTERS, bare = ready({ legs: 'block2' }, { aside: true, colors: { B: '#3db4f5' } }), { width, length } = bare.side.legs;
  const legs = freeze(tidy(begun(cleanSource({ ...bare, colors: { ...bare.colors, [A]: '#2e8b57' }, side: { ...bare.side, legs: { ...bare.side.legs, art: Array(length).fill(A.repeat(width)) } } }))));
  const worn = freeze(addSkin(legs, coloredFor(legs, 1))), seen = source => viewOf(source, 'side').legs.art?.map(row => [...row].map(ch => source.colors[ch]));
  assert.deepEqual([seen(legs), worn.skins?.length], [Array(length).fill(Array(width).fill('#2e8b57')), 1]);
  for (const source of [legs, worn]) {
    const me = open(source), left = me.cut(allOf(source));
    assert.deepEqual([left.side.legs, Object.hasOwn(left.colors, A)], [NONE, false]);
    me.work.tool('pencil'); me.work.choose('#aa1111'); me.work.press([6, 4]);
    assert.equal(Object.hasOwn(me.source().colors, A), source === legs);
    const back = me.pasted();
    assert.deepEqual([{ ...back.side.legs, art: null }, seen(back)], [{ ...source.side.legs, art: null }, seen(source)]);
    if (source === worn) assert.deepEqual([back.side.legs.art, back.names[A]], [source.side.legs.art, source.names[A]], 'and a skin’s color for them is on them');
  }
});
test('what somebody says of colored parts on the side between a cut and a paste in front stays said', () => {
  const eyes = marked([5, 3, 5, 4], [10, 3, 10, 4]), legs = marked([5, 9, 5, 10], [10, 9, 10, 10]);
  for (const [part, mark] of Object.entries({ eyes, legs })) for (const by of [[0, 0], [1, 0]]) {
    const source = freeze(tidy(setPart(setPart(start({ aside: true }), 'front', part, mark), 'side', part, mark))), me = open(source);
    me.cut(allOf(source)); me.work.look('side'); me.work.none(part); const { side } = me.source(); me.work.look('front');
    assert.notDeepEqual(side[part], source.side[part], part);
    assert.deepEqual([me.pasted(by).side, me.source().front[part].boxes.length], [side, 2], `${part}, put down ${by}`);
  }
});
test('ready legs go with the last squares over them, and hang from what is left until then', () => {
  for (const kind of Object.keys(M.READY.legs)) {
    const source = ready({ legs: kind }, { aside: true }), was = boxesOf(source, 'legs'), low = was[0][1] - 1, me = open(source), lower = me.cut([0, low, 15, low]);
    assert.deepEqual([lower.front.legs, lower.side], [source.front.legs, source.side], kind);
    assert.deepEqual(boxesOf(lower, 'legs'), was.map(box => plus(box, [0, -1])), kind);
    assert.deepEqual([me.pasted(), open(source).cut([0, 0, 15, low]).front.legs], [source, NONE], kind);
  }
  const source = ready({ legs: 'thin2' }), [left, right] = boxesOf(source, 'legs');
  assert.deepEqual(boxesOf(open(source).cut([left[0], 0, left[0], 13]), 'legs'), [right], 'its column is empty');
});
test('an arm beside its body is copied and cut by itself, and pasted', () => {
  const source = ready({ arms: 'block' }, { aside: true }), [left, right] = boxesOf(source, 'arms'), me = open(source);
  me.select(left); me.work.copy();
  assert.deepEqual([me.clipboard.piece?.cells, me.clipboard.piece?.marks.arms.boxes.length], [[], 1]);
  assert.deepEqual([boxesOf(me.cut(left), 'arms'), boxesOf(me.pasted([0, 1]), 'arms')], [[right], [plus(left, [0, 1]), right]]);
  const none = open(source); none.select([0, 0, 1, 1]); none.work.copy();
  assert.equal(none.clipboard.piece, null, 'where nothing is, nothing is copied');
});

// ---------- by chance ----------
const byChance = seed => { const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)); return { whole, chance: p => random() < p, one: list => list[whole(0, list.length - 1)] }; };
test('whatever is selected, moved, flipped, cut and pasted by chance: clean, shown as it is kept, and undone to the very same', () => {
  const did = {};
  for (let i = 0; i < MANY; i++) {
    const q = byChance(`selection ${i}`), clipboard = { piece: null }, source = tidy(i % 3 === 0 ? anySource(i) : i % 3 === 1 ? anyWalker(i) : ready({ eyes: q.one(Object.keys(M.READY.eyes)), arms: q.one(['thin', 'block']), legs: q.one(Object.keys(M.READY.legs)) }, { aside: q.chance(0.5) }));
    const me = open(source, { clipboard }), { work } = me, past = [source], future = [];
    const boxes = () => { const [, , c, r] = allOf(me.source(), work.state().view), [a, b] = [[q.whole(0, c), q.whole(0, c)], [q.whole(0, r), q.whole(0, r)]].map(two => two.sort((x, y) => x - y)); return q.chance(0.3) ? [0, 0, c, r] : [a[0], b[0], a[1], b[1]]; };
    const putDown = () => { const seen = [work.picture().art, work.picture().ready]; work.end(); assert.deepEqual([work.picture().art, work.picture().ready], seen, `${i}: what was seen is kept`); };
    const DO = {
      select: () => me.select(boxes()), copy: () => work.copy(), cut: () => work.copy(true), empty: () => work.empty(), flip: () => work.flip(q.one(['across', 'down'])), end: () => work.end(),
      nudge() { work.nudge([q.whole(-3, 3), q.whole(-3, 3)]); putDown(); },
      paste() { work.paste(); if (work.isOpen()) { work.nudge([q.whole(-2, 2), q.whole(-2, 2)]); putDown(); } },
      look: () => { if (viewOf(me.source(), 'side')) work.look(q.one(['front', 'side'])); },
    };
    work.tool('select');
    for (let n = 0; n < 8; n++) {
      const before = me.source();
      if (n && q.chance(0.2)) {
        const back = q.chance(0.6), [from, to] = back ? [past, future] : [future, past];
        work.end(); work[back ? 'undo' : 'redo']();
        if (back ? past.length > 1 : future.length) { to.push(from.pop()); assert.equal(me.source(), past.at(-1), `${i}, ${n}: the very same drawing`); }
        continue;
      }
      const does = q.one(['select', 'select', ...Object.keys(DO)]);
      DO[does](); work.end();
      const now = me.source();
      if (now === before) continue;
      did[does] = (did[does] ?? 0) + 1; past.push(now); future.length = 0;
      assert.deepEqual(cleanSource(now), now, `${i}, ${n}: ${does}`);
      build(now); M.readyOn(now, 'front'); M.readyOn(now, 'side');
      const mixed = viewOf(now, 'side') && Object.keys(M.READY).find(part => now.side[part].how !== 'none' && (now.side[part].how === 'added') !== (now.front[part].how === 'added'));
      assert.ok(!mixed, `${i}, ${n}: ${does}, ${mixed}`);
      freeze(now);
    }
  }
  assert.ok(['cut', 'empty', 'flip', 'nudge', 'paste'].every(one => did[one] > MANY / 20), JSON.stringify(did));
});
test('by chance: each ready part is where the selection took it, or as near as its limits are', () => {
  const clampTo = ([a, b, c, d], w, h) => { const x = Math.min(w - 1 - c, Math.max(-a, 0)), y = Math.min(h - 1 - d, Math.max(-b, 0)); return [a + x, b + y, c + x, d + y]; }, seen = { eyes: 0, legs: 0, arms: 0, near: 0 };
  for (let i = 0; i < MANY; i++) {
    const q = byChance(`places ${i}`), pick = part => q.one(Object.keys(M.READY[part])), view = q.one(['front', 'front', 'side']);
    let source = ready({ eyes: pick('eyes'), arms: pick('arms'), legs: pick('legs') }, { aside: true });
    for (let n = 0; n < 6; n++) { const { id } = q.one(['eyes', 'arms', 'legs'].flatMap(part => M.marksOf(source, view, part))); source = q.chance(0.3) ? M.markSized(source, view, id, [1, 1], [q.whole(-1, 2), q.whole(-1, 2)], false) : M.markMoved(source, view, id, [q.whole(-3, 3), q.whole(-3, 3)], false); }
    source = tidy(source);
    const { art } = viewOf(source, view), [, , w, h] = allOf(source, view), ends = (a, b) => (q.chance(0.4) ? [0, b] : [q.whole(0, Math.floor(b / 2)), q.whole(Math.ceil(b / 2), b)]), [[c0, c1], [r0, r1]] = [ends(0, w), ends(0, h)], box = [c0, r0, c1, r1], way = q.one([null, null, 'across', 'down']);
    const by = [q.whole(-3, 3), q.whole(-3, 3)], to = one => (way ? mirrored(one, box, way) : plus(one, by)), edge = (v, most) => Math.min(most, Math.max(0, v)), lies = ([a, b, c, d]) => edge(a, w) >= c0 && edge(c, w) <= c1 && edge(b, h) >= r0 && edge(d, h) <= r1;
    const after = way ? open(source, { view }).flipped(box, way) : open(source, { view }).moved(box, by), what = `${i}, ${view}, ${way ?? by}, ${box}`, was = part => boxesOf(source, part, view), is = part => boxesOf(after, part, view);
    // (One that isn't moved can stick out over the edge as before.)
    assert.deepEqual(byPlace(is('eyes')), byPlace(was('eyes').map(one => { const next = to(one); return lies(one) && String(next) !== String(one) ? clampTo(next, w + 1, h + 1) : one; })), `eyes: ${what}`);
    seen.eyes += was('eyes').filter(lies).length;
    const goes = ([a, top, c]) => { const row = art.slice(0, top).findLastIndex(line => /[^.]/.test(line)), all = [...art[row]].flatMap((ch, x) => (ch === '.' ? [] : [x])), over = all.filter(x => x >= a && x <= c); return row >= r0 && row <= r1 && edge(a, w) >= c0 && edge(c, w) <= c1 && (over.length > 0 || all.every(x => x >= c0 && x <= c1)); };
    assert.deepEqual(byPlace(is('legs').map(one => one[0])), byPlace(was('legs').map(one => { const [a, , c] = to([one[0], r0, one[2], r0]); return goes(one) && a !== one[0] ? clampTo([a, 0, c, 0], w + 1, 1)[0] : one[0]; })), `legs: ${what}`);
    seen.legs += was('legs').filter(goes).length;
    const { stands } = M.readyOn(after, view), all = was('arms'), both = view === 'front' && way === 'across' && all.every(lies), now = view === 'front' ? apart(after.front.arms) : { left: after.side.arms }, before = view === 'front' ? apart(source.front.arms) : { left: source.side.arms };
    all.forEach((one, k) => {
      const n = both ? 1 - k : k, side = n ? 'right' : 'left', got = is('arms')[n], next = to(one), { at: place = 0 } = now[side];
      if (!lies(one)) { assert.deepEqual([now[side].row, place], [before[side].row, before[side].at ?? 0], `an arm that stays: ${what}`); return; }
      assert.equal(got[1], Math.min(stands[1], Math.max(stands[0], next[1])), `an arm's row: ${what}`);
      // (Across eight columns are the most, from the side it begins on what is colored, and a thin one is where the engine has it.)
      const cs = viewOf(after, view).art.flatMap(row => [...row].flatMap((ch, c) => (ch === '.' ? [] : [c])));
      if (got[0] !== next[0]) { seen.near++; assert.ok(Math.abs(place) === 8 || (view === 'side' && (source.side.arms.style !== 'block' || got[0] <= Math.min(...cs) || got[0] >= Math.max(...cs))), `an arm's column: ${what}: ${got} for ${next}`); }
      seen.arms++;
    });
  }
  assert.ok(seen.eyes > MANY && seen.legs > MANY / 2 && seen.arms > MANY / 2, JSON.stringify(seen));
});
test('cut as a whole and pasted, any drawing is the same companion with the same marks', () => {
  let same = 0;
  for (let i = 0; i < MANY / 2; i++) {
    const { side, ...rest } = anyWalker(i), source = tidy(cleanSource({ ...rest, side: { from: 'front' } })), { front, kind } = source;
    // (What this kind of body has no row for doesn't come along, and what dangles is no ready part of the editor.)
    if ((kind !== 'legs' && front.legs.how !== 'none') || (kind !== 'floats' && front.hanging.how !== 'none') || front.hanging.how === 'added' || !/[^.]/.test(front.art.join(''))) continue;
    const me = open(source);
    me.cut(allOf(source));
    const back = me.pasted(), seen = of => [of.front.art, [...PARTS, 'mouth', 'head'].map(part => M.marksOf(of, 'front', part).map(({ box, at }) => box ?? at)), build(of)];
    assert.deepEqual(seen(back), seen(source), `${i}`);
    same++;
  }
  assert.ok(same > MANY / 10, `${same} of them`);
});
test('without anything known of it a selection is only its squares, as it always was', () => {
  for (let i = 0; i < 60; i++) {
    const q = byChance(`plain ${i}`), any = anySource(i), source = freeze(cleanSource({ ...any, side: { from: 'front' }, front: { art: any.front.art, mouth: NONE } })), [, , c, r] = allOf(source), box = [q.whole(0, c), q.whole(0, r)].flatMap((v, k, all) => (k ? all.concat([c, r].map((most, j) => q.whole(all[j], most))) : [])), by = [q.whole(-3, 3), q.whole(-3, 3)];
    const me = open(source), far = [Math.min(c - box[0], Math.max(-box[2], by[0])), Math.min(r - box[1], Math.max(-box[3], by[1]))];
    assert.deepEqual(me.moved(box, by).front, move(source, 'front', box, ...far).front, `${i}`);
  }
});

// ---------- our companions ----------
test('cut and pasted in place, any part of any drawing is as it was in both views, and no step in one view changes the ready parts of the other', () => {
  const folder = new URL('../companions/', import.meta.url), ours = readdirSync(folder, { withFileTypes: true }).filter(one => one.isDirectory()).flatMap(({ name }) => { let text; try { text = readFileSync(new URL(`${name}/design.json`, folder), 'utf8'); } catch { return []; } const got = copyOf({ id: name, ...JSON.parse(text) }); return got ? [[name, M.settled(got.source)]] : []; });
  assert.ok(ours.length > 100, `${ours.length} copies`);
  const made = Object.keys(M.READY.eyes).map((eyes, i) => [eyes, M.settled(ready({ eyes, legs: Object.keys(M.READY.legs)[i], arms: i % 2 ? 'thin' : 'block' }, { aside: true }))]);
  const settledStep = (before, next) => (next === before ? before : M.settled(next));
  let n = 0;
  [...ours, ...made, ['uneven', M.settled(UNEVEN)], ['apart', APART]].forEach(([id, source], turn) => {
    freeze(source);
    for (const view of ['front', 'side']) {
      if (!viewOf(source, view)) continue;
      const all = allOf(source, view), [, , w, h] = all, other = view === 'front' ? 'side' : 'front', half = w >> 1, on = ([a, b, c, d]) => [Math.max(0, a), Math.max(0, b), Math.min(w, c), Math.min(h, d)];
      const ones = ['eyes', 'arms', 'legs'].flatMap(part => boxesOf(source, part, view).slice(0, 1).map(([a, b, c, d]) => [`one of ${part}`, on(part === 'legs' ? [a, 0, c, h] : [a, b, c, d])])).filter(([, [a, b, c, d]]) => a <= c && b <= d);
      // (By turns on ours, or this would take seconds: another one on each, and in each view.)
      const boxes = [['all', all], ['head', [0, 0, w, h >> 1]], ['left half', [0, 0, half, h]], ...ones];
      for (const [what, box] of turn < ours.length && MANY === 500 ? [boxes[(turn + (view === 'side' ? 2 : 0)) % boxes.length]] : boxes) {
        const piece = pieceOf(source, view, box);
        if (!piece) continue;
        const bare = settledStep(source, emptied(source, view, box)), back = settledStep(bare, laid(bare, view, piece, piece.at));
        assert.deepEqual(back, source, `${id}, ${view}: ${what}`);
        n++;
      }
      // (Two arms that change places do so from the side, too.)
      const same = (next, what, but = []) => assert.deepEqual({ ...readyIn(next, other), ...Object.fromEntries(but.map(part => [part, 0])) }, { ...readyIn(source, other), ...Object.fromEntries(but.map(part => [part, 0])) }, `${id}, ${view}: ${what}`);
      if (viewOf(source, other)) {
        const top = [0, 0, w, h >> 1], step = turn % 3;
        if (step === 0) same(settledStep(source, moved(source, view, turn % 2 ? all : top, [1, -1])), 'moved');
        if (step === 1) same(settledStep(source, flipped(source, view, all)), 'flipped', view === 'front' ? ['arms'] : []);
        if (step === 2) same(settledStep(source, laid(source, view, pieceOf(source, view, top) ?? pieceOf(source, view, all), [1, 1])), 'pasted');
      }
    }
  });
  assert.ok(n > 250, `${n} cuts`);
});
