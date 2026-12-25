// What somebody says about a drawing by pointing at it (maker/editor/marks.js): where its eyes, arms and legs are, ready
// ones over it, and where its hat sits. Drawings and steps made by chance are always the same for a number.
//   node --test tools/editor-marks.test.mjs                    300 of them, seconds
//   DRAWINGS=5000 node --test tools/editor-marks.test.mjs      so many
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { anySource, atRest, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import * as M from '../maker/editor/marks.js';
import { emptied, moved } from '../maker/editor/selection.js';
import { painted } from '../maker/editor/tools.js';
import { known, noteAt } from '../maker/editor/words.js';
import { createWork } from '../maker/editor/work.js';
import { eyeAt } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, partIn, resize, setPart, shift, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { STRINGS } from '../ui/strings.js';

const MANY = Math.max(300, Number(process.env.DRAWINGS) || 0);
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };
const auto = (...boxes) => ({ how: 'auto', boxes });
const BODY = ['............', '..BBBBBBBB..', '..BKBBBBKB..', '..BBBBBBBB..', '..BBBBBBBB..', '..BBBBBBBB..', '..BBBBBBBB..', '............'];
const of = more => freeze(drawing(BODY, { kind: 'legs', ...more })), EYES = marked([3, 2, 3, 2], [8, 2, 8, 2]);
const boxesOf = (source, part, view = 'front') => M.marksOf(source, view, part).filter(one => one.box).map(one => one.box);

test('moved and made larger, both halves at once, and never off the drawing', () => {
  const source = of({ eyes: EYES });
  assert.deepEqual(boxesOf(M.markMoved(source, 'front', 'eyes:0', [1, 1], true), 'eyes'), [[4, 3, 4, 3], [7, 3, 7, 3]]);
  assert.deepEqual(boxesOf(M.markMoved(source, 'front', 'eyes:0', [1, 1], false), 'eyes'), [[4, 3, 4, 3], [8, 2, 8, 2]]);
  assert.deepEqual(boxesOf(M.markMoved(source, 'front', 'eyes:0', [-40, -40], true), 'eyes'), [[0, 0, 0, 0], [11, 0, 11, 0]]);
  assert.deepEqual(boxesOf(M.markSized(source, 'front', 'eyes:0', [1, 1], [1, 2], true), 'eyes'), [[3, 2, 4, 4], [7, 2, 8, 4]]);
  assert.deepEqual(boxesOf(M.markSized(source, 'front', 'eyes:0', [-1, 0], [5, 5], true), 'eyes'), [[3, 2, 3, 2], [8, 2, 8, 2]], 'at least one square');
  assert.equal(M.markMoved(source, 'front', 'eyes:0', [0, 0], true), source, 'nothing changed: the same drawing');
  assert.equal(M.markMoved(source, 'front', 'eyes:7', [1, 0], true), source);
});

test('what was found and is moved was said by a person from then on', () => {
  const source = of({ eyes: auto([3, 2, 3, 2], [8, 2, 8, 2]) });
  assert.deepEqual(M.markMoved(source, 'front', 'eyes:1', [1, 0], false).front.eyes, marked([3, 2, 3, 2], [9, 2, 9, 2]));
});

test('one is taken away with its other half, and without any there are none', () => {
  const source = of({ eyes: EYES }), one = M.markGone(source, 'front', 'eyes:0', false);
  assert.deepEqual(one.front.eyes, marked([8, 2, 8, 2]));
  assert.deepEqual([M.markGone(one, 'front', 'eyes:0', false).front.eyes, M.markGone(source, 'front', 'eyes:1', true).front.eyes], [NONE, NONE]);
});

test('one more, in order from left to right, as many as there can be', () => {
  const source = of(), two = M.framed(source, 'front', 'eyes', [8, 2, 8, 2], true);
  assert.deepEqual(two.front.eyes, EYES);
  assert.equal(M.framed(two, 'front', 'eyes', [3, 2, 3, 2], true), two, 'the same again is nothing new');
  assert.deepEqual(M.framed(source, 'front', 'eyes', [5, 2, 7, 3], true).front.eyes, marked([5, 2, 7, 3]), 'over the middle there is only one');
  const arms = M.framed(source, 'front', 'arms', [2, 3, 3, 5], true);
  assert.deepEqual(boxesOf(arms, 'arms'), [[2, 3, 3, 5], [8, 3, 9, 5]]);
  assert.equal(M.framed(arms, 'front', 'arms', [5, 3, 5, 5], false), null, 'no third arm');
  assert.deepEqual(boxesOf(M.framed(arms, 'front', 'arms', [2, 4, 4, 6], false), 'arms'), [[2, 4, 4, 6], [8, 3, 9, 5]], 'it takes the place of what it lies on');
});

// ---------- its mouth ----------
const FACE = BODY.map((row, r) => (r === 4 ? '..BBBPPBBB..' : row)), MOUTH = [5, 4, 6, 4];
test('there is one mouth: another frame takes its place, and moved, larger or taken away it is what a person said', () => {
  const source = freeze(drawing(FACE, { kind: 'legs', eyes: EYES })), one = M.framed(source, 'front', 'mouth', [4, 4, 7, 5], true);
  assert.deepEqual([one.front.mouth, M.framed(one, 'front', 'mouth', MOUTH, true).front.mouth], [[4, 4, 7, 5], MOUTH]);
  assert.equal(M.framed(one, 'front', 'mouth', [4, 4, 7, 5], false), one, 'the same again is nothing new');
  const found = M.mouthAgain(source);
  assert.deepEqual([found.front.mouth, boxesOf(found, 'mouth')], [auto(MOUTH), [MOUTH]]);
  assert.deepEqual(M.markMoved(found, 'front', 'mouth:0', [1, 1], true).front.mouth, [6, 5, 7, 5], 'with or without its other half');
  assert.deepEqual(M.markSized(found, 'front', 'mouth:0', [1, 1], [1, 1], false).front.mouth, [5, 4, 7, 5]);
  const gone = M.markGone(found, 'front', 'mouth:0', true);
  assert.deepEqual([gone.front.mouth, boxesOf(gone, 'mouth'), M.mouthAgain(gone)], [NONE, [], gone], 'nobody looks for one that isn\'t there');
  assert.deepEqual(M.mouthAgain(M.lookedFor(gone, 'front', 'mouth')).front.mouth, auto(MOUTH));
  assert.deepEqual([M.canBeFound(gone, 'front', 'mouth'), M.canBeFound(of({ eyes: EYES }), 'front', 'mouth')], [true, false]);
});
test('a mouth goes by its eyes: found with colored ones and ready ones, in each view by itself, gone when nothing tells any more', () => {
  const face = freeze(drawing(FACE, { kind: 'legs', side: { art: FACE, eyes: EYES } })), low = drawing(BODY.map((row, r) => (r === 5 ? '..BBBPPBBB..' : row)), { kind: 'legs' });
  assert.equal(M.mouthAgain(face).front.mouth, undefined, 'no eyes, no mouth');
  assert.deepEqual([M.mouthAgain(face).side.mouth, M.mouthAgain(M.added(low, 'front', 'eyes', 'round')).front.mouth], [auto(MOUTH), auto([5, 5, 6, 5])]);
  const mine = M.framed(face, 'side', 'mouth', [5, 5, 6, 5], false);
  assert.deepEqual([mine.front, M.mouthAgain(mine).side.mouth], [face.front, [5, 5, 6, 5]]);
  const seen = M.mouthAgain(freeze(drawing(FACE, { kind: 'legs', eyes: EYES })));
  assert.deepEqual([M.mouthAgain(M.markMoved(seen, 'front', 'eyes:0', [2, 0], false)).front.mouth, M.mouthAgain(shift(seen, 'front', 1, 1)).front.mouth], [undefined, auto([6, 5, 7, 5])]);
});
const editing = source => { const steps = [], work = createWork({ source }, { kept: about => steps.push(about.source) }); return { work, steps, mouth: view => viewOf(work.now().source, view).mouth, drag: (from, to) => { work.down(from); work.move([to]); work.up(); } }; };
test('its row opens with the next press framing it, one frame is enough, and then it is taken hold of', () => {
  const { work, steps, mouth, drag } = editing(drawing(BODY, { kind: 'legs', eyes: EYES }));
  work.known('mouth');
  assert.deepEqual([work.state().about, work.state().aim], ['mouth', 'frame']);
  drag([4.5, 4.5], [7.5, 5.5]);
  assert.deepEqual([mouth('front'), steps.length, work.state().aim, work.state().mark], [[4, 4, 7, 5], 1, null, 'mouth:0']);
  work.nudge([0, -1]); work.confirm(null);
  assert.deepEqual(mouth('front'), [4, 3, 7, 4]);
  work.none();
  assert.deepEqual([mouth('front'), known(work.now().source, 'front', 'mouth')], [NONE, { key: 'has.none' }]);
  work.known('mouth'); work.known('mouth');
  assert.equal(work.state().aim, null, 'it has none: a press colors again');
  work.undo();
  assert.deepEqual(mouth('front'), [4, 3, 7, 4]);
});
test('while frames are asked for a click in one that is there picks it, and never puts a small one into it', () => {
  const ARMS = marked([2, 3, 3, 6], [8, 3, 9, 6]), { work, steps, mouth, drag } = editing(drawing(BODY, { kind: 'legs', eyes: EYES, arms: ARMS, mouth: MOUTH })), click = place => { work.down(place); work.up(); };
  const said = () => [work.state().aim, work.state().mark], arms = () => work.now().source.front.arms;
  work.known('arms'); work.aim('frame'); click([8.5, 4.5]);
  assert.deepEqual([said(), steps.length, arms()], [[null, 'arms:1'], 0, ARMS]);
  // On the one that is taken hold of already, the grid says what the press was on; and with the keyboard, Enter twice.
  work.aim('frame'); work.hold('arms:1'); work.down([8.5, 4.5], { id: 'arms:1', way: null }); work.move([[8.7, 4.6]]); work.up();
  assert.deepEqual([said(), steps.length, arms()], [[null, 'arms:1'], 0, ARMS]);
  work.aim('frame'); work.confirm([2, 5]); work.confirm([2, 5]);
  assert.deepEqual([said(), steps.length, arms()], [[null, 'arms:0'], 0, ARMS]);
  // Its mouth, too.
  work.known('mouth'); work.aim('frame'); click([6.5, 4.5]);
  assert.deepEqual([said(), steps.length, mouth('front')], [[null, 'mouth:0'], 0, MOUTH]);
  // A drag that begins in one still makes another one, and a click beside them all still frames that square.
  work.known('arms'); work.aim('frame'); work.mirror(); drag([8.5, 5.5], [9.5, 6.5]);
  assert.deepEqual([work.state().aim, arms().boxes], ['frame', [[2, 3, 3, 6], [8, 5, 9, 6]]]);
  work.known('eyes'); work.aim('frame'); click([5.5, 5.5]);
  assert.deepEqual([work.state().aim, work.now().source.front.eyes.boxes], ['frame', [...EYES.boxes, [5, 5, 5, 5]].sort((x, y) => x[0] - y[0])]);
});
test('while it is colored a mouth is found once it is there, and stays with what somebody says about its eyes', () => {
  const { work, steps, mouth, drag } = editing(drawing(BODY, { kind: 'legs', eyes: EYES }));
  assert.deepEqual(known(work.now().source, 'front', 'mouth'), { key: 'has.notYet' });
  work.mirror(); work.choose('#ff8fb0'); drag([5.5, 4.5], [6.5, 4.5]);
  assert.deepEqual([mouth('front'), steps.length, known(work.now().source, 'front', 'mouth')], [auto(MOUTH), 1, { key: 'has.found', n: 1 }], 'in the same step as the stroke');
  work.known('mouth');
  assert.equal(work.state().aim, null, 'one is there to be taken hold of');
  work.side('drawn');
  const aside = mouth('side');
  assert.deepEqual([aside.length, work.now().source.side.art[aside[1]].slice(aside[0], aside[2] + 1)], [4, 'AA'], 'and it comes along to the side');
  work.look('front'); work.none('eyes');
  assert.deepEqual([mouth('front'), mouth('side')], [undefined, aside]);
  work.undo();
  assert.deepEqual(mouth('front'), auto(MOUTH));
});
test('a frame over nothing says so, and an edge that takes its mouth asks first', () => {
  const { work, mouth, drag } = editing(drawing(FACE, { kind: 'legs', eyes: EYES, mouth: [5, 4, 6, 4] }));
  work.aim('frame', 'mouth'); drag([0.5, 0.5], [1.5, 0.5]);
  assert.deepEqual([work.state().message.key, mouth('front')], ['nothingThere', MOUTH]);
  const cut = resize(work.now().source, 'front', { bottom: -4 });
  assert.equal(M.marksCut(work.now().source, cut, 'front'), 'mouth');
  work.known('mouth'); drag([5.5, 3.5], [6.5, 3.5]);           // (coloring closes it)
  assert.equal(noteAt({ notes: [] }, setPart(work.now().source, 'front', 'mouth', [0, 0, 1, 0]), 'front', 'mouth'), 'blankMouth');
});

// ---------- a ready mouth ----------
// A body so many squares wide, from the second column on, its eyes in the third row a square in from its edges.
const plain = (w, h = 9) => Array(h).fill(`.${'B'.repeat(w)}.`), eyesIn = w => marked([2, 2, 2, 2], [w - 1, 2, w - 1, 2]), put = (art, squares) => { const rows = art.map(row => [...row]); for (const [c, r, text] of squares) [...text].forEach((ch, i) => { rows[r][c + i] = ch; }); return rows.map(row => row.join('')); };
const LOWEST = marked([2, 3, 2, 3], [8, 3, 8, 3]);              // (in the last row of a body four high)
const mouthOf = (art, { view = 'front', kind = 'line', ...more } = {}) => M.mouthFor(freeze(drawing(art, more)), view, kind);
test('a ready mouth lies in the middle under the eyes, about three squares wide', () => {
  const lines = [[5, 1], [6, 2], [7, 3], [8, 2], [9, 3], [10, 4], [11, 3], [16, 4]].map(([w, wide]) => { const { box } = mouthOf(plain(w), { eyes: eyesIn(w) }); return [w, wide, box[2] - box[0] + 1, box[0] + box[2], box[1] === box[3], box[1] > 3 && box[1] < 8]; });
  for (const [w, wide, got, twice, isLine, isUnder] of lines) assert.deepEqual([got, twice, isLine, isUnder], [wide, w + 1, true, true], `${w} wide: as far from both edges`);
  assert.deepEqual([mouthOf(plain(9), { eyes: eyesIn(9) }).box, mouthOf(plain(9), { eyes: eyesIn(9), kind: 'open' }).box], [[4, 4, 6, 4], [4, 4, 6, 5]]);
  assert.deepEqual(mouthOf(plain(9)).box, [4, 4, 6, 4], 'without eyes in the middle of the body, at half its height');
  assert.deepEqual(mouthOf([...plain(9, 5), ...Array(6).fill('.B.B...B.B.')]).box, [4, 3, 6, 3], 'not on a tentacle: over them');
  const ready = M.added(drawing(plain(9)), 'front', 'eyes', 'round'), low = Math.max(...M.readyOn(ready, 'front').boxes.eyes.map(box => box[3]));
  assert.ok(M.mouthFor(ready, 'front', 'line').box[1] > low, 'under ready ones, too');
});
test('from the side it lies under the front eye, a square further to the front, or as far as the body goes', () => {
  const at = (last, more) => mouthOf(plain(10), { view: 'side', side: { art: plain(last), eyes: marked([4, 2, 4, 2], [8, 2, 8, 2]) }, ...more }).box;
  assert.deepEqual([at(10), at(8)], [[7, 5, 9, 5], [6, 4, 8, 4]]);
  assert.deepEqual(mouthOf(plain(10), { faces: 'right', eyes: marked([8, 2, 8, 2]) }).box, [7, 5, 9, 5]);
});
test('it lies on colored squares of the body alone, on no eye and on no nose, and is light on a dark one', () => {
  const eyes = eyesIn(9), nose = put(plain(9), [[5, 4, 'P']]), hole = put(plain(9), [[5, 4, '.']]), low = put(plain(9), [[5, 4, 'K']]);
  assert.deepEqual([nose, hole].map(art => mouthOf(art, { eyes }).box), [[4, 5, 6, 5], [4, 5, 6, 5]], 'under them');
  assert.equal(mouthOf(low, { eyes: marked([2, 2, 2, 2], [5, 4, 5, 4], [8, 2, 8, 2]) }).box[1], 6, 'and under all of its eyes');
  assert.equal(mouthOf(plain(9, 4), { eyes: LOWEST }), null, 'no body under its eyes');
  assert.equal(mouthOf(plain(9, 5), { eyes: marked([2, 2, 2, 2], [8, 2, 8, 2]), kind: 'open' }).box[3], 4);
  const colors = { B: '#26324a', W: '#ffffff' }, dark = mouthOf(plain(9), { eyes, colors }).color, muzzle = put(plain(9), [3, 4, 5].map(r => [3, r, 'WWWWW']));
  assert.deepEqual([mouthOf(plain(9), { eyes }).color, dark, mouthOf(muzzle, { eyes, colors }).color], ['#1b2a40', '#ffffff', '#1b2a40'], 'by what it lies on');
});
test('a click on one colors it on the body and frames it, in one step, and leaves everything else as it is', () => {
  for (const eyes of [EYES, auto(...EYES.boxes)]) {
    const { work, steps, mouth } = editing(drawing(BODY, { kind: 'legs', eyes })), { source } = work.now();
    work.known('mouth'); work.ready('open');
    assert.deepEqual([mouth('front'), steps.length, work.state().aim, known(work.now().source, 'front', 'mouth')], [[5, 4, 6, 5], 1, null, { key: 'has.set', n: 1 }]);
    assert.deepEqual(work.now().source.front.art, put(BODY, [[5, 4, 'KK'], [5, 5, 'KK']]));
    assert.deepEqual(work.now().source.front.eyes, eyes);
    work.mirror(); work.choose('#ff8fb0'); work.press([5, 5]);
    assert.equal(work.now().source.front.art[5].slice(6), 'KBBB..', 'they are squares to go on coloring');
    work.undo(); work.undo();
    assert.equal(work.now().source, source);
  }
  // One it has already: the frame goes to the new one, and its squares stay.
  const { work, mouth } = editing(drawing(put(BODY, [[4, 6, 'PP']]), { kind: 'legs', eyes: EYES, mouth: [4, 6, 5, 6] }));
  work.known('mouth'); work.ready('line');
  assert.deepEqual([mouth('front'), work.now().source.front.art[4], work.now().source.front.art[6]], [[5, 4, 6, 4], '..BBBKKBBB..', '..BBPPBBBB..']);
});
test('without room for one it says so, and that is no step', () => {
  const { work, steps } = editing(drawing(plain(9, 4), { eyes: LOWEST }));
  work.known('mouth'); work.ready('line');
  assert.deepEqual([work.state().message.key, steps.length, !!STRINGS[`editor.${work.state().message.key}`]], ['noMouthRoom', 0, true]);
});

test('an arm turns where its dot is, that goes along with it, and it can be put back', () => {
  const source = of({ arms: marked([2, 3, 3, 6], [8, 3, 9, 6]) }), dot = (from, i = 0) => M.marksOf(from, 'front', 'arms').find(one => one.id === `turn:${i}`).at;
  assert.deepEqual([dot(source), dot(source, 1)], [[6, 8], [18, 8]]);
  const moved = M.markMoved(source, 'front', 'turn:0', [-1, 2], true);
  assert.deepEqual([dot(moved), dot(moved, 1), build(moved).parts.front.turn], [[5, 10], [19, 10], [[5, 10], [19, 10]]]);
  assert.deepEqual(dot(M.markMoved(moved, 'front', 'arms:0', [1, 0], true)), [7, 10]);
  assert.equal(M.markGone(moved, 'front', 'turn:0', true).front.arms.turn, undefined);
});

test('the line its hat sits on is where the hat is, until somebody moves it', () => {
  const source = of(), at = M.headAt(source, 'front');
  assert.deepEqual(at, build(source).parts.front.head);
  const lower = M.markMoved(source, 'front', 'head', [0, 1], true);
  assert.deepEqual([lower.front.head, build(lower).parts.front.head], [{ cols: at.cols, top: at.top + 1 }, { cols: at.cols, top: at.top + 1 }]);
  assert.deepEqual(M.markSized(source, 'front', 'head', [-1, 0], [2, 5], true).front.head, { cols: [at.cols[0] + 2, at.cols[1]], top: at.top });
  assert.equal(M.markGone(lower, 'front', 'head').front.head, undefined);
});

test('a frame goes with the last square in it, for every kind of part, and one Undo has both back', () => {
  const art = ['............', '..BBBBBBBB..', '.LBKBBBBKBR.', '.LBBBBBBBBR.', '..BBPPPPBB..', '..BBBBBBBB..', '..F......F..', '............'];
  const boxes = { eyes: [[3, 2, 3, 2], [8, 2, 8, 2]], arms: [[1, 2, 1, 3], [10, 2, 10, 3]], legs: [[2, 6, 2, 6], [9, 6, 9, 6]], hanging: [[2, 6, 2, 6], [9, 6, 9, 6]] };
  for (const how of ['painted', 'auto']) for (const [part, [first, second]] of Object.entries(boxes)) {
    // (Arms, legs and what dangles are looked for again when they were found; eyes stay where they are.)
    if (how === 'auto' && part !== 'eyes') continue;
    const { [part === 'legs' ? 'hanging' : 'legs']: _, ...marks } = boxes, parts = Object.fromEntries(Object.entries(marks).map(([one, all]) => [one, marked(...all)]));
    parts[part] = { how, boxes: [first, second], ...(part === 'arms' && { turn: [null, [21, 4]] }) };
    const source = freeze(drawing(art, { kind: part === 'hanging' ? 'floats' : 'legs', ...parts }));
    const steps = [], work = createWork({ source }, { kept: about => steps.push(about) });
    if (work.state().mirror) work.mirror();
    work.tool('eraser');
    work.down([first[0] + 0.5, first[1] + 0.5]); if (first[3] > first[1]) work.move([[first[0] + 0.5, first[3] + 0.5]]); work.up();
    const got = work.now().source.front;
    assert.deepEqual([got[part].how, got[part].boxes, steps.length], [how, [second], 1], `${part}, ${how}`);
    if (part === 'arms') assert.deepEqual(got.arms.turn, [[21, 4]], 'the other one keeps its joint');
    for (const other of Object.keys(boxes)) if (other !== part) assert.deepEqual(got[other], source.front[other], `${part} goes, ${other} stays`);
    work.undo();
    assert.equal(work.now().source, source, 'one Undo');
    const none = emptied(emptied(source, 'front', first), 'front', second);
    assert.deepEqual(none.front[part], how === 'auto' ? auto() : NONE, `${part}: without any there are none`);
  }
  const mouth = of({ mouth: [4, 4, 7, 4] });
  assert.equal(emptied(mouth, 'front', [4, 4, 7, 4]).front.mouth, undefined);
  assert.deepEqual(emptied(mouth, 'front', [4, 4, 6, 4]).front.mouth, [4, 4, 7, 4], 'as long as a square is left it stays');
});
test('a frame that was put where nothing is waits there for its squares', () => {
  const source = M.markMoved(of({ eyes: EYES }), 'front', 'eyes:0', [-3, 0], false);
  assert.equal(M.marksOf(source, 'front', 'eyes')[0].blank, true);
  const after = painted(source, 'front', [[5, 7]], '#e5484d');
  assert.deepEqual(boxesOf(after, 'eyes'), [[0, 2, 0, 2], [8, 2, 8, 2]]);
  assert.deepEqual(boxesOf(moved(after, 'front', [8, 2, 8, 2], [0, 1]), 'eyes'), [[0, 2, 0, 2], [8, 3, 8, 3]], 'a square that is moved takes its frame along');
});

test('a click for an eye where none could be one says to color some first, and else that this is none', () => {
  const plain = BODY.map(row => row.replaceAll('K', 'B')), said = (art, side = art, view = 'front') => {
    const { work } = editing(drawing(art, { eyes: auto(), side: { art: side, eyes: auto() } }));
    work.look(view); work.known('eyes'); work.tap([5, 4], [5, 4]);
    return work.state().message.key;
  };
  const FIRST = 'noEyeYet', keys = [said(plain), said(BODY), said(BODY, plain), said(BODY, plain, 'side')];
  assert.deepEqual(keys, [FIRST, 'noEye', 'noEye', FIRST], 'each view by itself');
  assert.equal(STRINGS[`editor.${FIRST}`], 'Color its eyes first, or add some below.');
});
test('the eye somebody clicks, found again when it is colored anew if there was no doubt', () => {
  const source = of({ eyes: auto() }), eye = eyeAt(source.front.art, [3, 2]);
  assert.ok(eye.sure && eye.twin);
  assert.deepEqual(M.eyeTaken(source, 'front', eye).front.eyes, auto([3, 2, 3, 2], [8, 2, 8, 2]));
  assert.deepEqual(M.eyeTaken(source, 'front', { box: [3, 2, 3, 2], twin: null, sure: false }).front.eyes, marked([3, 2, 3, 2]));
});

// ---------- ready ones ----------
const KINDS = Object.entries(M.READY).flatMap(([part, kinds]) => Object.keys(kinds).map(kind => [part, kind]));
const both = more => of({ side: { art: BODY }, ...more });
// The drawing with what lies over it is the companion as it stands, square by square, wherever on the grid that is.
const placed = squares => { const [left, top] = [0, 1].map(i => Math.min(...squares.map(q => q[i]))); return Object.fromEntries(squares.map(([c, r, color]) => [`${c - left},${r - top}`, color.toLowerCase()])); };
function shows(source, view, what) {
  const { squares, boxes } = M.readyOn(source, view), { art } = viewOf(source, view), own = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, source.colors[ch]]])));
  // (From the side a square of the other thin arm is seen behind it, in a shade of its own. Nobody can move that one by itself, so it isn't shown.)
  const stands = [...atRest(build(source).design, view)].map(([key, color]) => [...String(key).split(',').map(Number), color]).filter(([, , color]) => color.startsWith('#'));
  assert.deepEqual(placed([...own, ...squares]), placed(stands), what);
  for (const [c, r] of squares) assert.ok(Object.values(boxes).flat().some(([c0, r0, c1, r1]) => c >= c0 && c <= c1 && r >= r0 && r <= r1), `${what}: ${c},${r} is in a frame`);
}
test('each kind can be added, is shown over the drawing just where the companion has it, in front and from the side', () => {
  for (const [part, kind] of KINDS) for (const source of [of(), both()]) {
    const next = M.added(source, 'front', part, kind), views = ['front', 'side'].filter(view => viewOf(next, view));
    assert.deepEqual(cleanSource(next), next);
    assert.equal(build(next).problem, undefined, kind);
    assert.equal(M.kindOf(part, next.front[part]), kind);
    for (const view of views) {
      shows(next, view, `${part}, ${kind}, ${view}`);
      assert.ok(M.readyOn(next, view).squares.length, `${part}, ${kind}, ${view}: something is seen`);   // (moved in, wide arms can be all behind the body)
      const [w, h] = [viewOf(next, view).art[0].length, viewOf(next, view).art.length];
      if (view === 'front') for (const [c0, r0, c1, r1] of boxesOf(next, part)) assert.ok(c0 >= 0 && r0 >= 0 && c1 < w && r1 < h, `${part}, ${kind}: there is room for ${[c0, r0, c1, r1]} on ${w}x${h}`);
      const [first] = M.marksOf(next, view, part), by = part === 'legs' ? [1, 0] : part === 'arms' && view === 'side' && kind === 'thin' ? [0, 1] : [1, 1], moved = M.markMoved(next, view, first.id, by, false);
      assert.deepEqual(M.marksOf(moved, view, part)[0].box, first.box.map((v, i) => v + by[i % 2]), `${part}, ${kind}, ${view}: it moves with the pointer`);
      shows(moved, view, `${part}, ${kind}, ${view}, moved`);
      const other = views.find(one => one !== view);
      if (other && !(part === 'arms' && kind === 'thin')) assert.deepEqual(boxesOf(moved, part, other).map(([c0, , c1]) => c1 - c0), boxesOf(next, part, other).map(([c0, , c1]) => c1 - c0), 'the other view keeps its own place');
    }
  }
});
test('ready ones get larger by their edges where their kind can, in both views', () => {
  const legs = M.added(both(), 'front', 'legs', 'block2'), longer = M.markSized(legs, 'front', 'legs:0', [1, 1], [1, 1], true), [a, b] = [legs, longer].map(source => source.front.legs);
  assert.deepEqual([b.width - a.width, b.length - a.length, longer.side.legs.width, longer.side.legs.length], [1, 1, b.width, b.length]);
  const arms = M.added(both(), 'front', 'arms', 'block'), [left] = boxesOf(arms, 'arms');
  assert.deepEqual(boxesOf(M.markSized(arms, 'front', 'arms:0', [-1, 1], [-1, 2], true), 'arms')[0], [left[0] - 1, left[1], left[2], left[3] + 2]);
  const dots = M.added(of(), 'front', 'eyes', 'dot');
  assert.equal(M.markSized(dots, 'front', 'eyes:0', [1, 1], [1, 1], true), dots, 'a dot is one square');
});
test('another kind of ready eyes stays where they were, and as far in as it has to be so that all of it is on the drawing', () => {
  for (const view of ['front', 'side']) for (const [from, to] of [['dot', 'round'], ['dot', 'bead'], ['dot', 'bar'], ['round', 'bead'], ['bar', 'round']]) for (const by of [[40, 0], [0, 40], [40, 40], [-1, 0]]) {
    const small = M.added(both(), view, 'eyes', from), put = M.markMoved(small, view, 'eyes:1', by, false), next = M.added(put, view, 'eyes', to), what = `${from} to ${to}, moved by ${by}, ${view}`;
    const [was, is] = [put, next].map(one => boxesOf(one, 'eyes', view)), [w, h] = [viewOf(next, view).art[0].length, viewOf(next, view).art.length];
    is.forEach(([c0, r0, c1, r1], i) => {
      assert.ok(c0 >= 0 && r0 >= 0 && c1 < w && r1 < h, `${what}: ${is[i]} on ${w}x${h}`);
      assert.deepEqual([c0, r0], [Math.min(was[i][0], w - 1 - (c1 - c0)), Math.min(was[i][1], h - 1 - (r1 - r0))], `${what}: no further than that`);
    });
  }
});
test('ready ones are taken away one by one, arms too', () => {
  const legs = M.added(of(), 'front', 'legs', 'thin4'), arms = M.added(both(), 'front', 'arms', 'block');
  assert.equal(M.markGone(legs, 'front', 'legs:1', false).front.legs.cols.length, 3);
  assert.equal(M.markGone(legs, 'front', 'legs:1', true).front.legs.cols.length, 2);
  const none = M.markGone(arms, 'front', 'arms:1', true), one = M.markGone(arms, 'front', 'arms:1', false), last = M.markGone(one, 'front', 'arms:0', false);
  assert.deepEqual([none, last].map(next => [next.front.arms, next.side.arms]), Array(2).fill([NONE, NONE]));
  assert.deepEqual([one.front.arms, one.side.arms], [{ ...arms.front.arms, only: 'left' }, { ...arms.side.arms, only: 'left' }]);
});
test('a color of their own, in both views', () => {
  for (const [part, kind] of KINDS) { const next = M.tinted(M.added(both(), 'side', part, kind), 'side', part, '#e5484d'); assert.deepEqual([M.colorOf(next.front[part]), M.colorOf(next.side[part])], ['#e5484d', '#e5484d']); }
});
test('adding some takes the marks off colored ones in the other view, and the other way round', () => {
  const source = both({ eyes: EYES, side: { art: BODY, eyes: marked([8, 2, 8, 2]) } }), ready = M.added(source, 'front', 'eyes', 'round');
  assert.deepEqual([ready.front.eyes.how, ready.side.eyes.how, ready.side.art], ['added', 'added', source.side.art]);
  const back = M.framed(ready, 'side', 'eyes', [8, 2, 8, 2], false);
  assert.deepEqual([back.front.eyes.how, back.side.eyes], ['auto', marked([8, 2, 8, 2])]);
  assert.deepEqual(M.without(ready, 'front', 'eyes').side.eyes, NONE);
  assert.equal(M.without(ready, 'side', 'eyes').front.eyes.how, 'added', 'none from the side is fine');
});

test('whatever is done to drawings made by chance, they stay clean and ready ones are never mixed with colored ones', () => {
  const done = {}, mixed = source => ['eyes', 'arms', 'legs'].find(part => { const [a, b] = ['front', 'side'].map(view => viewOf(source, view)?.[part].how); return (b === 'added' && a !== 'added') || (a === 'added' && b && b !== 'added' && b !== 'none'); });
  for (let seed = 0; seed < MANY; seed++) {
    const random = randomFrom(seedOf(`marks ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
    let source = anySource(seed);
    for (const view of ['front', 'side']) for (const part of ['eyes', 'arms', 'legs']) if (viewOf(source, view)?.[part].how === 'added') source = setPart(source, view, part, NONE);
    freeze(source);
    for (let i = 0; i < 10; i++) {
      const view = viewOf(source, 'side') ? one(['front', 'side']) : 'front', part = one(['eyes', 'mouth', 'arms', 'legs', 'hanging', 'head']), marks = M.marksOf(source, view, part), id = marks.length ? one(marks).id : 'eyes:0', mirror = random() < 0.5, by = [whole(-6, 6), whole(-6, 6)];
      const { art } = viewOf(source, view), c = whole(0, art[0].length - 1), r = whole(0, art.length - 1), box = [c, r, Math.min(art[0].length - 1, c + whole(0, 4)), Math.min(art.length - 1, r + whole(0, 4))];
      const DO = { move: () => M.markMoved(source, view, id, by, mirror), size: () => M.markSized(source, view, id, one([[1, 1], [-1, 0], [0, -1], [-1, 1]]), by, mirror), away: () => M.markGone(source, view, id, mirror),
        ...(part !== 'head' && { frame: () => M.framed(source, view, part, box, mirror) ?? source, none: () => M.without(source, view, part), find: () => M.lookedFor(source, view, part) }),
        ...(M.READY[part] && { add: () => M.added(source, view, part, one(Object.keys(M.READY[part]))), tint: () => M.tinted(source, view, part, '#e5484d') }) };
      const does = one(Object.keys(DO)), next = freeze(DO[does]()), what = `drawing ${seed}, step ${i}: ${does} ${id} ${part} ${view}`;
      if (next !== source) done[does] = (done[does] ?? 0) + 1;
      assert.deepEqual(cleanSource(next), next, what);
      assert.equal(mixed(next), undefined, what);
      const looked = M.mouthAgain(next), said = partIn(viewOf(next, view), 'mouth');
      assert.deepEqual([cleanSource(looked), M.mouthAgain(looked)], [looked, looked], `${what}: looking for its mouth`);
      if (said.how !== 'auto') assert.deepEqual(partIn(viewOf(looked, view), 'mouth'), said, `${what}: what a person said of its mouth stays`);
      if (does !== 'add') assert.deepEqual([next.front.art, next.side?.art], [source.front.art, source.side?.art], `${what}: no square changes`);
      M.readyOn(next, view);
      source = next;
    }
  }
  assert.ok(Object.values(done).every(n => n > MANY / 50) && Object.keys(done).length === 8, JSON.stringify(done));
});
