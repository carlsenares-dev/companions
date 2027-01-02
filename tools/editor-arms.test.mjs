// "Both sides at once" in the pixel editor (maker/editor/work.js, marks.js): off, each arm, eye and leg is moved, sized, colored
// and taken away alone; on, its other half goes along by as much as it goes itself, whatever each looks like. The switch in the
// panel, the button and the key are one thing: tools/webkit/editor.js looks at those.
//   node --test tools/editor-arms.test.mjs        DRAWINGS=5000: so many by chance
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { apart, together } from '../maker/arms.js';
import { build } from '../maker/plans/free.js';
import * as M from '../maker/editor/marks.js';
import { createWork } from '../maker/editor/work.js';
import { cleanSource, resize, setSide, shift, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const BODY = Array.from({ length: 12 }, (_, r) => (r < 2 || r > 9 ? '................' : '....BBBBBBBB....')), RED = '#e5484d', auto = { how: 'auto', boxes: [] };
const put = (rows, ...squares) => { const cells = rows.map(row => [...row]); for (const [c, r, text] of squares) [...text].forEach((ch, i) => { cells[r][c + i] = ch; }); return cells.map(row => row.join('')); };
const block = (c, r, w, h, ch) => Array.from({ length: h }, (_, k) => [c, r + k, ch.repeat(w)]);
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };
// A drawing with ready wide arms, and with a side of its own when it's asked for.
const ready = ({ aside = false, kind = 'block' } = {}) => freeze(M.added(aside ? setSide(drawing(BODY), { from: 'drawn', art: BODY, eyes: NONE, legs: NONE, arms: NONE, hanging: NONE }) : drawing(BODY), 'front', 'arms', kind));
const boxes = (source, view = 'front', part = 'arms') => M.marksOf(source, view, part).filter(one => one.how !== 'turn').map(one => one.box), ids = source => M.marksOf(source, 'front', 'arms').map(one => one.id);
const plus = (box, by) => box.map((v, i) => v + by[i]);
// Every step is a clean source, and one the build step takes.
const ok = source => { assert.deepEqual(cleanSource(source), source); assert.ok(build(source).design); return freeze(source); };

test('ready arms, one side alone: moved, sized, colored and taken away, and the other one stays as it was', () => {
  for (const aside of [false, true]) for (const [i, other, out] of [[0, 1, -1], [1, 0, 1]]) {
    const source = ready({ aside }), id = `arms:${i}`, was = boxes(source), own = next => [boxes(ok(next))[i], boxes(next)[other]];
    assert.deepEqual(own(M.markMoved(source, 'front', id, [2 * out, -1], false)), [plus(was[i], [2 * out, -1, 2 * out, -1]), was[other]]);
    assert.deepEqual(own(M.markSized(source, 'front', id, [out, 1], [3 * out, 2], false)), [plus(was[i], out > 0 ? [0, 0, 3, 2] : [-3, 0, 0, 2]), was[other]], 'larger at its outer edge');
    assert.deepEqual(own(M.markSized(source, 'front', id, [-out, -1], [-out, -1], false)), [plus(was[i], out > 0 ? [-1, -1, 0, 0] : [0, -1, 1, 0]), was[other]], 'and at its inner one');
    const red = ok(M.tinted(source, 'front', 'arms', RED, i));
    assert.deepEqual([M.colorOf(red.front.arms, i), M.colorOf(red.front.arms, other) !== RED], [RED, true]);
    const gone = ok(M.markGone(source, 'front', id, false));
    assert.deepEqual([ids(gone), boxes(gone)], [[`arms:${other}`], [was[other]]], 'the other one is still there, and still itself');
    assert.deepEqual(ok(M.markMoved(gone, 'front', `arms:${other}`, [0, 1], true)).front.arms.only, i ? 'left' : 'right', 'with both at once, the missing one stays missing');
    if (aside) assert.deepEqual([gone.side.arms.how, gone.side.arms.only, boxes(gone, 'side').length], ['added', gone.front.arms.only, 1], 'seen from the side it is that one');
  }
});
test('both at once: each goes as far as the other, also when they differ, within its own limits', () => {
  const source = M.markSized(M.markMoved(ready(), 'front', 'arms:1', [0, 2], false), 'front', 'arms:1', [1, 1], [2, 1], false), was = boxes(ok(source));
  assert.notDeepEqual([was[0][1], was[0][3] - was[0][1]], [was[1][1], was[1][3] - was[1][1]]);
  assert.deepEqual(boxes(ok(M.markMoved(source, 'front', 'arms:0', [-1, 1], true))), [plus(was[0], [-1, 1, -1, 1]), plus(was[1], [1, 1, 1, 1])]);
  assert.deepEqual(boxes(ok(M.markSized(source, 'front', 'arms:1', [1, 1], [1, 2], true))), [plus(was[0], [-1, 0, 0, 2]), plus(was[1], [0, 0, 1, 2])]);
  // The lower one is there first, and the other one goes on.
  const low = boxes(ok(M.markMoved(source, 'front', 'arms:0', [0, 40], true)));
  assert.deepEqual([low[0][1], low[1][1]], [9, 9], 'the last row of its body');
  const wide = ok(M.markSized(source, 'front', 'arms:0', [-1, 0], [-40, 0], true)).front.arms;
  assert.deepEqual([wide.width, wide.right.width ?? wide.width], [6, 6]);
  assert.deepEqual(ok(M.tinted(source, 'front', 'arms', RED)).front.arms.right.color, undefined, 'one color for both again');
  assert.deepEqual(ok(M.markGone(source, 'front', 'arms:0', true)).front.arms, NONE);
});
test('a ready arm goes no further up or down than its body, and nothing further out is kept', () => {
  for (const view of ['front', 'side']) {
    const source = ready({ aside: true }), [c0, r0, c1, r1] = boxes(source, view)[0], long = r1 - r0, move = (from, by) => ok(M.markMoved(from, view, 'arms:0', [0, by], false));
    const up = move(source, -40), down = move(source, 40);
    assert.deepEqual([boxes(up, view)[0], boxes(down, view)[0]], [[c0, 2, c1, 2 + long], [c0, 9, c1, 9 + long]], view);
    assert.deepEqual([move(up, -1) === up, move(down, 1) === down], [true, true], `${view}: that is no step any more`);
    assert.deepEqual([boxes(move(up, 1), view)[0][1], boxes(move(down, -1), view)[0][1]], [3, 8], `${view}: and it comes back at once`);
    // Its upper edge too: the lower one stays where it is.
    const size = (from, by) => boxes(ok(M.markSized(from, view, 'arms:0', [0, -1], [0, by], false)), view)[0];
    assert.deepEqual([size(source, -40), size(up, -3), size(M.markSized(down, view, 'arms:0', [0, 1], [0, 5], false), 3)], [[c0, 2, c1, r1], [c0, 2, c1, 2 + long], [c0, 9, c1, 9 + long + 5]], view);
  }
  // Something painted higher up afterwards leaves it where it is.
  const up = M.markMoved(ready(), 'front', 'arms:0', [0, -40], false), tuft = { ...up, front: { ...up.front, art: put(up.front.art, [7, 0, 'BB'], [7, 1, 'BB']) } };
  assert.deepEqual(boxes(tuft), boxes(up));
});
test('from the side: its place is that view\'s, its size is the arm\'s, or that of both', () => {
  const source = M.markSized(ready({ aside: true }), 'front', 'arms:1', [1, 0], [2, 0], false), sized = mirror => ok(M.markSized(source, 'side', 'arms:0', [1, 1], [1, 1], mirror)), widths = ({ front: { arms } }) => [arms.width, arms.right.width, arms.length, arms.right.length ?? arms.length];
  const [w, wr, n] = widths(source);
  assert.deepEqual([widths(sized(false)), widths(sized(true))], [[w + 1, wr, n + 1, n], [w + 1, wr + 1, n + 1, n + 1]]);
  const moved = ok(M.markMoved(source, 'side', 'arms:0', [1, 2], false));
  assert.deepEqual([moved.front, plus(boxes(source, 'side')[0], [1, 2, 1, 2])], [source.front, boxes(moved, 'side')[0]]);
  assert.deepEqual(M.markGone(source, 'side', 'arms:0', true).side.arms, NONE);
  assert.equal(M.markGone(source, 'side', 'arms:0', true).front, source.front);
});
test('another kind of ready arms is for both, and each stays where it is, in its color', () => {
  const source = M.tinted(M.markMoved(ready({ aside: true }), 'front', 'arms:1', [2, 3], false), 'front', 'arms', RED, 1), thin = ok(M.added(source, 'front', 'arms', 'thin')), { arms } = thin.front;
  assert.deepEqual([arms.style, arms.row, arms.right], [undefined, source.front.arms.row, { row: source.front.arms.right.row, at: source.front.arms.right.at, color: RED }]);
  assert.deepEqual(boxes(ok(M.markMoved(thin, 'front', 'arms:0', [0, 1], false)))[1], boxes(thin)[1], 'thin ones go alone too');
  const one = M.markGone(source, 'front', 'arms:0', false);
  assert.deepEqual([ok(M.added(one, 'front', 'arms', 'thin')).front.arms.only, M.kindOf('arms', M.added(one, 'front', 'arms', 'thin').front.arms)], ['right', 'thin']);
});
test('the drawing moved or cut: each arm goes along, and only one that is cut off is gone', () => {
  const source = M.markMoved(ready({ aside: true }), 'front', 'arms:1', [0, 3], false), was = boxes(source), up = -was[0][1] - 1;
  assert.deepEqual(boxes(ok(shift(source, 'front', 0, 1))), was.map(box => plus(box, [0, 1, 0, 1])));
  const cut = ok(resize(source, 'front', { top: up }));
  assert.deepEqual([cut.front.arms.only, cut.front.arms.row], ['right', was[1][1] + up]);
  assert.equal(M.marksCut(source, cut, 'front'), 'arms');
  assert.equal(M.marksCut(source, resize(source, 'front', { bottom: 1 }), 'front'), null);
});
test('frames around colored ones: by identity, eyes and legs by where they are', () => {
  const rows = put(BODY, ...block(2, 3, 2, 3, 'A'), ...block(12, 5, 3, 4, 'A')), arms = freeze({ ...drawing(rows, { arms: { how: 'painted', boxes: [[2, 3, 3, 5], [12, 5, 14, 8]], turn: [null, [26, 12]] } }) });
  assert.deepEqual(boxes(M.markMoved(arms, 'front', 'arms:0', [-1, 1], true)), [[1, 4, 2, 6], [13, 6, 15, 9]]);
  assert.deepEqual(M.markMoved(arms, 'front', 'arms:0', [-1, 1], true).front.arms.turn, [null, [28, 14]], 'its dot goes along');
  assert.deepEqual(boxes(M.markMoved(arms, 'front', 'arms:0', [-1, 1], false)), [[1, 4, 2, 6], [12, 5, 14, 8]]);
  assert.deepEqual(boxes(M.markSized(arms, 'front', 'arms:1', [1, 1], [1, 1], true)), [[1, 3, 3, 6], [12, 5, 15, 9]]);
  assert.deepEqual(M.markMoved(arms, 'front', 'turn:0', [1, 1], true).front.arms.turn, [[7, 9], [25, 13]]);
  assert.deepEqual([M.markGone(arms, 'front', 'arms:0', true).front.arms, boxes(M.markGone(arms, 'front', 'arms:0', false))], [NONE, [[12, 5, 14, 8]]]);
  // An eye one row higher than the other is still its other half; one with nothing on the other side has none.
  const eyes = drawing(BODY, { eyes: marked([5, 3, 5, 3], [9, 4, 9, 4]) }), legs = drawing(BODY, { kind: 'legs', legs: marked([4, 8, 4, 9], [6, 8, 6, 9], [9, 8, 9, 9]) });
  assert.deepEqual(boxes(M.markMoved(eyes, 'front', 'eyes:0', [1, 1], true), 'front', 'eyes'), [[6, 4, 6, 4], [8, 5, 8, 5]]);
  assert.deepEqual(boxes(M.markMoved(legs, 'front', 'legs:0', [-1, 0], true), 'front', 'legs'), [[3, 8, 3, 9], [6, 8, 6, 9], [9, 8, 9, 9]]);
  assert.deepEqual(boxes(M.markMoved(legs, 'front', 'legs:1', [-1, 0], true), 'front', 'legs'), [[4, 8, 4, 9], [5, 8, 5, 9], [10, 8, 10, 9]]);
});

test('whatever is done to ready arms by chance: with one side alone the other arm stays as it was, and it always builds', () => {
  const MANY = Number(process.env.DRAWINGS) || 150, done = {};
  for (let seed = 0; seed < MANY; seed++) {
    const random = randomFrom(seedOf(`arms ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
    let source = ready({ aside: random() < 0.5, kind: one(['thin', 'block']) });
    for (let i = 0; i < 10 && source.front.arms.how === 'added'; i++) {
      const view = viewOf(source, 'side')?.arms.how === 'added' && random() < 0.3 ? 'side' : 'front', mark = one(M.marksOf(source, view, 'arms')), mirror = random() < 0.4, by = [whole(-4, 4), whole(-4, 4)], k = view === 'side' ? (source.front.arms.only === 'right' ? 1 : 0) : mark.i;
      const DO = { move: () => M.markMoved(source, view, mark.id, by, mirror), size: () => M.markSized(source, view, mark.id, one([[1, 1], [-1, 0], [0, -1], [-1, 1]]), by, mirror), tint: () => M.tinted(source, view, 'arms', one([RED, '#4caf50']), mirror ? null : k), ...(random() < 0.2 && { away: () => M.markGone(source, view, mark.id, mirror) }) };
      const does = one(Object.keys(DO)), next = ok(DO[does]()), what = `${seed}, step ${i}: ${does} ${mark.id} ${view} ${mirror}`, arms = one => { const { left, right } = apart(one); return { left: left && { at: 0, ...left }, right: right && { at: 0, ...right } }; }, was = arms(source.front.arms), is = next.front.arms.how === 'added' ? arms(next.front.arms) : null, other = k ? 'left' : 'right';
      if (next !== source) done[does] = (done[does] ?? 0) + 1;
      if (is && !mirror) assert.deepEqual(is[other], was[other], `${what}: the other one`);
      if (is && !was[other]) assert.equal(is[other], null, `${what}: a missing one stays missing`);
      if (is) assert.deepEqual(together(next.front.arms, is.left, is.right), next.front.arms, `${what}: taken apart and put together`);
      if (view === 'side' && does === 'move') assert.equal(next.front, source.front, what);
      assert.equal(M.readyOn(next, 'front')?.boxes.arms?.length ?? 0, is ? [is.left, is.right].filter(Boolean).length : 0, `${what}: each is shown`);
      source = next;
    }
  }
  assert.ok(Object.values(done).every(n => n > MANY / 20) && Object.keys(done).length === 4, JSON.stringify(done));
});

// ---------- as it's used ----------
const start = source => { const steps = [], work = createWork({ source, name: '' }, { kept: about => steps.push(about.source) }); return { work, steps, state: () => work.state(), source: () => work.now().source }; };
test('switching changes nothing on the drawing, and every step after it is one to undo, with the side in it', () => {
  const first = ready({ aside: true }), { work, steps, source, state } = start(first);
  work.known('arms');
  assert.equal(state().mirror, true, 'both at once to begin with');
  work.mirror();
  assert.deepEqual([state().mirror, state().about, source() === first, steps.length], [false, 'arms', true, 0], 'no step, and what was open stays open');
  const DO = {
    'moved with the pointer': () => { work.down([4, 5], { id: 'arms:0', way: null }); work.move([[3, 7]]); work.up(); }, 'moved with the keys': () => { work.hold('arms:1'); work.nudge([0, 1]); work.nudge([0, 1]); work.confirm(null); },
    sized: () => { work.down([4, 5], { id: 'arms:0', way: [-1, 1] }); work.move([[2, 6]]); work.up(); }, colored: () => { work.hold('arms:1'); work.tint(); work.mix(RED); work.end(); }, 'taken away': () => { work.hold('arms:0'); work.away(); },
  };
  for (const [what, does] of Object.entries(DO)) {
    const was = source(), n = steps.length, [left, right] = boxes(was), side = JSON.stringify(was.side);
    does();
    const [a, b] = boxes(source());
    assert.equal(steps.length, n + 1, `${what}: one step`);
    assert.equal(a?.join() === left.join() || (b ?? a)?.join() === right.join(), true, `${what}: one of them only`);
    assert.notEqual(source(), was);
    for (const view of ['front', 'side']) work.look(view);
    work.undo();
    assert.equal(source(), was, `${what}: one Undo takes it back`);
    assert.equal(JSON.stringify(source().side), side, `${what}: the side too`);
    assert.equal(state().mirror || state().view !== 'front', state().view !== 'front', `${what}: still one side alone`);
    if (state().view !== 'front') work.look('front');
    if (state().about !== 'arms') work.known('arms');
  }
  work.mirror();
  assert.equal(state().mirror, true);
  work.hold('arms:0'); work.away();
  assert.deepEqual(source().front.arms, NONE, 'on again: both');
});
test('a color is for the arm that is taken hold of, or for both when none is', () => {
  const { work, source } = start(ready()), color = id => { if (id) work.hold(id); work.tint(); work.mix(RED); work.end(); const { arms } = source().front; const got = [0, 1].map(i => M.colorOf(arms, i) === RED); work.undo(); return got; };
  work.known('arms');
  assert.deepEqual(color('arms:1'), [true, true], 'both sides at once');
  work.mirror();
  const each = [color('arms:0'), color('arms:1')];
  work.known('arms'); work.known('arms');   // (closed and opened again, none is taken)
  assert.deepEqual([...each, color(null)], [[true, false], [false, true], [true, true]]);
  work.hold('arms:1'); work.tint(); work.mix(RED); work.end();
  assert.equal(work.tinting(), RED, 'the panel shows the color of the one that is taken');
});
test('two arms in two colors: the color one of them has is picked for both, and nothing is picked by opening the chooser', () => {
  const two = freeze(M.tinted(ready(), 'front', 'arms', RED, 1)), was = M.colorOf(two.front.arms, 0), both = source => [0, 1].map(i => M.colorOf(source.front.arms, i));
  for (const [taken, color] of [[null, was], [null, RED], ['arms:0', was], ['arms:1', was], ['arms:1', RED]]) {
    const { work, source, steps } = start(two);
    work.known('arms');
    if (taken) work.hold(taken);
    work.tint();
    assert.ok(work.open('color').two);
    for (const mix of [null, () => work.mix(was, false)]) {
      mix?.();
      assert.equal(work.can().undo, false, 'nothing is picked yet');
      assert.equal(work.trial(), null);
    }
    work.leave();
    assert.ok(work.open('color'), 'and it stays open');
    work.mix(color);
    assert.deepEqual(both(work.trial().source), [color, color], 'seen while it is open');
    work.end();
    assert.deepEqual([both(source()), steps.length], [[color, color], 1]);
    work.undo();
    assert.equal(source(), two);
    work.tint(); work.end();
    assert.deepEqual([source(), steps.length], [two, 2], 'opened and closed: no step');
  }
  const { work, source, steps } = start(ready());
  work.known('arms'); work.tint(); work.mix(was); work.end();
  assert.deepEqual([source(), steps.length], [work.now().source, 0], 'both have it already: no step');
});
test('a click on an eye takes the other one only while both are done at once', () => {
  const eyes = drawing(put(BODY, [5, 4, 'K'], [5, 5, 'K'], [10, 4, 'K'], [10, 5, 'K']), { eyes: auto });
  for (const [mirror, n] of [[true, 2], [false, 1]]) {
    const { work, source } = start(eyes);
    if (!mirror) work.mirror();
    work.known('eyes');
    work.tap([5, 5]);
    assert.equal(work.state().aim, mirror ? null : 'eye', 'alone, the next click takes the other one');
    if (!mirror) { work.tap([10, 5]); assert.deepEqual([work.state().aim, source().front.eyes.boxes.length], [null, 2]); work.undo(); }
    assert.equal(source().front.eyes.boxes.length, n, String(mirror));
  }
});
test('eyes that differ: each is kept with its click, and a click on something else ends it for one with a single eye', () => {
  const differ = drawing(put(BODY, [5, 4, 'K'], [5, 5, 'K'], [10, 5, 'K']), { eyes: auto }), eyes = source => source().front.eyes.boxes.map(String);
  const { work, steps, source, state } = start(differ);
  work.known('eyes');
  work.tap([5, 5]);
  assert.deepEqual([eyes(source), steps.length, state().question, state().aim], [['5,4,5,5'], 1, null, 'eye']);
  work.tap([10, 5]);
  assert.deepEqual([eyes(source), steps.length, state().aim], [['5,4,5,5', '10,5,10,5'], 2, null]);
  const single = start(differ);
  single.work.known('eyes'); single.work.tap([5, 5]); single.work.tap([7, 7]);
  assert.deepEqual([eyes(single.source), single.steps.length, single.state().aim, single.state().message], [['5,4,5,5'], 1, null, null]);
  // Asked for once more it says so again.
  single.work.aim('eye', 'eyes'); single.work.tap([7, 7]);
  assert.deepEqual([single.state().aim, single.state().message.key], ['eye', 'noEye']);
});
test('from the side the arm that is seen gets the size alone or with the other one, as it was said in front', () => {
  for (const both of [true, false]) {
    const { work, source } = start(ready({ aside: true }));
    if (!both) work.mirror();
    work.look('side'); work.known('arms');
    const { width } = source().front.arms, [c0, r0, c1] = boxes(source(), 'side')[0];
    work.down([c1 + 1, r0], { id: 'arms:0', way: [1, 0] }); work.move([[c1 + 3, r0]]); work.up();
    const { arms } = source().front;
    assert.deepEqual([arms.width, arms.right?.width ?? arms.width], both ? [width + 2, width + 2] : [width + 2, width]);
    assert.equal(viewOf(source(), 'side').arms.width, width + 2);
    assert.ok(c0 >= 0);
  }
});
test('two arms that differ and a mouth: each is changed without the other, one Undo a step, and a copied arm is one alone', () => {
  const face = put(BODY, [5, 4, 'K'], [10, 4, 'K'], [7, 6, 'PP']), first = freeze(M.mouthAgain(M.markMoved(M.added(drawing(face, { eyes: marked([5, 4, 5, 4], [10, 4, 10, 4]) }), 'front', 'arms', 'block'), 'front', 'arms:1', [2, 1], false)));
  const lips = { how: 'auto', boxes: [[7, 6, 8, 6]] }, { work, steps, source } = start(first), was = boxes(first);
  assert.deepEqual([first.front.mouth, was[0][1] === was[1][1]], [lips, false]);
  const undone = what => { assert.equal(steps.length, 1, `${what}: one step`); work.undo(); assert.equal(source(), first, `${what}: one Undo`); steps.length = 0; };
  work.mirror();
  work.known('arms'); work.hold('arms:1'); work.tint(); work.mix(RED); work.end();
  assert.deepEqual([[0, 1].map(i => M.colorOf(source().front.arms, i) === RED), source().front.mouth, boxes(source())], [[false, true], lips, was]);
  undone('one arm in another color');
  work.known('mouth'); work.hold('mouth:0'); work.nudge([0, 1]); work.confirm(null);
  assert.deepEqual([source().front.mouth, source().front.arms], [[7, 7, 8, 7], first.front.arms]);
  undone('the mouth moved');
  work.tool('eraser'); work.down([7.5, 6.5]); work.move([[8.5, 6.5]]); work.up();
  assert.deepEqual([source().front.mouth, source().front.arms, source().front.eyes], [undefined, first.front.arms, first.front.eyes], 'gone with its squares');
  undone('the mouth rubbed out');

  // Colored arms, a short and a long one, each in its frame. The long one is cut, and pasted on the other side.
  const rows = put(face, ...block(2, 3, 2, 3, 'A'), ...block(12, 5, 2, 4, 'A')), painted = freeze(M.mouthAgain(drawing(rows, { eyes: marked([5, 4, 5, 4], [10, 4, 10, 4]), arms: marked([2, 3, 3, 5], [12, 5, 13, 8]) }))), two = start(painted);
  two.work.mirror(); two.work.tool('select');
  two.work.down([12.5, 5.5]); two.work.move([[13.5, 8.5]]); two.work.up();
  two.work.copy();
  assert.equal(two.source(), painted, 'copying changes nothing');
  two.work.copy(true);
  assert.deepEqual([boxes(two.source()), two.source().front.mouth, two.steps.length], [[[2, 3, 3, 5]], lips, 1], 'cut out, its frame goes too; the other arm and the mouth stay');
  two.work.paste(); two.work.nudge([-12, 0]); two.work.confirm([0, 0]);
  assert.deepEqual([two.source().front.art.slice(5, 9).map(row => row.slice(0, 2)), two.source().front.mouth, two.steps.length], [Array(4).fill('AA'), lips, 2]);
  two.work.undo(); two.work.undo();
  assert.equal(two.source(), painted);
});
