// Two arms that differ and one arm, from the drawing in the pixel editor to the companion (maker/plans/free.js, maker/arms.js):
// what was painted is what stands there, each arm at its own joint, from the front and from both sides. And how they are found
// (maker/guess.js). The engine's part of it: tools/arms.test.mjs, moving them one by one in the editor: tools/editor-arms.test.mjs.
//   node --test tools/arms-drawn.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { asPainted, atRest, drawing, marked } from './lib/drawn-sources.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { buildCompanion } from '../engine/rig.js';
import { foundAgain, armsIn } from '../maker/guess.js';
import { addedIn, build, sideToPaint } from '../maker/plans/free.js';
import { cleanSource, setSide } from '../maker/source.js';

// A drawing of 22 by 14 with a body from column 6 to 15, and squares put into it: [column, row, letters].
const WIDE = 22, BODY = Array.from({ length: 14 }, (_, r) => (r < 2 || r > 11 ? '.' : '......').padEnd(r < 2 || r > 11 ? WIDE : 0, '.') + (r < 2 || r > 11 ? '' : 'BBBBBBBBBB......'));
const put = (rows, ...squares) => { const cells = rows.map(row => [...row]); for (const [c, r, text] of squares) [...text].forEach((ch, i) => { cells[r][c + i] = ch; }); return cells.map(row => row.join('')); };
const block = (c, r, w, h, ch) => Array.from({ length: h }, (_, k) => [c, r + k, ch.repeat(w)]);
const COLORS = { B: '#3db4f5', A: '#808080', D: '#1f78c2', K: '#1b2a40', P: '#ff8fb0' };
const made = source => { const got = build(source); assert.ok(got.design, JSON.stringify(got)); const again = cleanDesign(got.design, { made: true }); assert.deepEqual([again.design, again.notes], [got.design, []]); return got; };
const armed = (squares, boxes, more) => { const rows = put(BODY, ...squares), source = drawing(rows, { colors: COLORS, arms: marked(...boxes), ...more }); return { rows, source, ...made(source) }; };
const stands = ({ design, rows }, what) => assert.deepEqual([...atRest(design)], [...asPainted(rows, COLORS)], what);
// The squares of one color in a pose, "column,row" from the middle of the body's lowest row: { L: hand, R: hand, cells }.
function posed({ design }, color, pose = {}) {
  const { body } = design, side = pose.view === 'side', art = side ? body.side.art : body.art, letter = Object.keys(body.palette).find(ch => body.palette[ch] === color);
  const drawn = buildCompanion(design, { view: 'front', face: 1, bw: art[0].length, bh: art.length, leg: body.legs.length ?? 1, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 0, outfit: { head: 'none', body: 'none' }, ...pose }, 0);
  return { ...drawn, cells: drawn.px.filter(([, , tag]) => tag === `@${letter}` || (tag === '@arms' && body.arms.color === color) || (tag === '@armsR' && body.arms.right?.color === color)).map(([c, r]) => [c, r]) };
}
const boxOf = cells => { const cs = cells.map(q => q[0]), rs = cells.map(q => q[1]); return cells.length ? [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)] : null; };
const sizeOf = cells => { const box = boxOf(cells); return box && [box[2] - box[0] + 1, box[3] - box[1] + 1]; };

test('painted at two heights, both stay where they are', () => {
  const got = armed([...block(4, 4, 2, 4, 'A'), ...block(16, 8, 2, 4, 'A')], [[4, 4, 5, 7], [16, 8, 17, 11]]);
  stands(got);
  assert.deepEqual([got.design.body.arms, got.notes], [{ style: 'block', row: 2, width: 2, length: 4, art: Array(4).fill('AA'), right: { row: 6 } }, []]);
});
test('a thin one beside a claw: each has its own size, and turns at its own shoulder when it goes up', () => {
  const got = armed([...block(5, 4, 1, 3, 'A'), ...block(16, 3, 5, 8, 'D')], [[5, 4, 5, 6], [16, 3, 20, 10]]), { arms } = got.design.body;
  stands(got);
  assert.deepEqual([arms.width, arms.length, arms.right, arms.artR.length], [1, 3, { row: 1, width: 5, length: 8 }, 8]);
  const up = { armL: 'up', armR: 'up' }, rest = color => boxOf(posed(got, color).cells), raised = color => boxOf(posed(got, color, up).cells);
  for (const color of [COLORS.A, COLORS.D]) {
    // Turned over at the middle of the square at its top: the same columns, and its shoulder's rows stay.
    const [c0, r0, c1, r1] = rest(color), wide = c1 - c0 + 1, long = r1 - r0 + 1;
    assert.deepEqual(raised(color), [c0, r0 + wide - long, c1, r0 + wide - 1], color);
  }
});
test('from the side each is seen when its own side is', () => {
  const got = armed([...block(5, 4, 1, 3, 'A'), ...block(16, 3, 5, 8, 'D')], [[5, 4, 5, 6], [16, 3, 20, 10]]);
  const seen = face => [COLORS.A, COLORS.D].map(color => sizeOf(posed(got, color, { view: 'side', face }).cells));
  assert.deepEqual([seen(1), seen(-1)], [[[1, 3], null], [null, [5, 8]]]);
  // The same size, another drawing.
  const tinted = armed([...block(4, 4, 2, 4, 'A'), ...block(16, 4, 2, 4, 'D')], [[4, 4, 5, 7], [16, 4, 17, 7]]), one = face => [COLORS.A, COLORS.D].map(color => posed(tinted, color, { view: 'side', face }).cells.length);
  assert.deepEqual([tinted.design.body.arms.right, one(1), one(-1)], [{}, [8, 0], [0, 8]]);
});
test('one arm: nothing on the other side, and it is there from both sides', () => {
  for (const [only, c] of [['left', 4], ['right', 16]]) {
    const got = armed(block(c, 4, 2, 4, 'A'), [[c, 4, c + 1, 7]]);
    stands(got, only);
    assert.equal(got.design.body.arms.only, only);
    for (const face of [1, -1]) assert.deepEqual(sizeOf(posed(got, COLORS.A, { view: 'side', face }).cells), [2, 4], `${only} ${face}`);
  }
});
test('thin ones in two colors, at two heights, and one alone', () => {
  const two = armed([[4, 4, 'AA'], [16, 7, 'PP']], [[4, 4, 5, 4], [16, 7, 17, 7]]), one = armed([[16, 7, 'PP']], [[16, 7, 17, 7]]);
  assert.deepEqual([two.design.body.arms, two.notes], [{ row: 2, color: COLORS.A, right: { row: 5, color: COLORS.P } }, []]);
  assert.deepEqual([one.design.body.arms, one.notes], [{ row: 5, color: COLORS.P, only: 'right' }, []]);
  stands(two); stands(one);
  // One thin, one not: both are turned like wide ones.
  const mixed = armed([[4, 4, 'AA'], ...block(16, 4, 2, 4, 'P')], [[4, 4, 5, 4], [16, 4, 17, 7]]);
  stands(mixed);
  assert.deepEqual([mixed.design.body.arms.style, mixed.design.body.arms.rest, mixed.design.body.arms.right.rest], ['block', 'hold', 'side']);
});
test('each as far from the body as it was painted', () => {
  const got = armed([...block(3, 4, 2, 4, 'A'), ...block(16, 4, 2, 4, 'A')], [[3, 4, 4, 7], [16, 4, 17, 7]]);
  stands(got);
  assert.deepEqual([got.design.body.arms.at, got.design.body.arms.right, got.notes, got.design.body.art[0].length], [-1, { at: 0 }, [], 10]);
  // Further than one can be drawn: it says so, for that arm.
  const far = drawing(put(BODY.map(row => `....${row}`), ...block(0, 4, 1, 4, 'A'), ...block(20, 4, 2, 4, 'A')), { colors: COLORS, arms: marked([0, 4, 0, 7], [20, 4, 21, 7]) }), { design, notes } = made(far);
  assert.deepEqual([design.body.arms.at, design.body.arms.right.at, notes], [-8, 0, ['arms-far']]);
});
test('painted pointing out they are held out, just where they were painted', () => {
  const ways = { claws: [5, 4], hands: [4, 3], paws: [3, 2] };
  for (const [name, [w, h]] of Object.entries(ways)) {
    const claw = Array.from({ length: h }, (_, k) => 'A'.repeat(w - 1) + (k ? 'D' : 'P')), left = claw.map((text, k) => [6 - w, 5 + k, [...text].reverse().join('')]), right = claw.map((text, k) => [16, 5 + k, text]);
    const got = armed([...left, ...right], [[6 - w, 5, 5, 4 + h], [16, 5, 15 + w, 4 + h]]);
    stands(got, name);
    assert.deepEqual([got.design.body.arms.rest, got.design.body.arms.right, got.notes], ['hold', undefined, []], name);
    // From the side it points forward, and hangs down when it's told to.
    assert.deepEqual([sizeOf(posed(got, COLORS.A, { view: 'side' }).cells), sizeOf(posed(got, COLORS.A, { armL: 'down', armR: 'none' }).cells)], [[w - 1, h], [h, w - 1]], name);
  }
  // One of each.
  const got = armed([...block(4, 4, 2, 4, 'A'), ...block(16, 6, 4, 2, 'D')], [[4, 4, 5, 7], [16, 6, 19, 7]]);
  stands(got);
  assert.equal(got.design.body.arms.right.rest, 'hold');
});
test('one that points out turns at its dot too', () => {
  const rows = put(BODY, ...block(2, 5, 4, 2, 'A'), ...block(16, 5, 4, 2, 'A')), source = drawing(rows, { colors: COLORS, arms: { how: 'painted', boxes: [[2, 5, 5, 6], [16, 5, 19, 6]], turn: [null, [33, 13]] } }), got = made(source);
  assert.deepEqual([...atRest(got.design)], [...asPainted(rows, COLORS)]);
  assert.deepEqual(got.parts.front.turn, [[10, 12], [33, 13]]);
});
test('an arm painted for the side has a size and a height of its own', () => {
  const aside = put(BODY, ...block(10, 6, 3, 6, 'P')), claw = [...block(5, 4, 1, 3, 'A'), ...block(16, 3, 5, 8, 'D')], got = armed(claw, [[5, 4, 5, 6], [16, 3, 20, 10]], { side: { art: aside, arms: marked([10, 6, 12, 11]) } });
  stands(got);
  assert.deepEqual([...atRest(got.design, 'side')], [...asPainted(aside, COLORS)]);
  assert.deepEqual([got.design.body.arms.side, got.design.body.arms.sideArt], [{ width: 3, length: 6 }, Array(6).fill('PPP')]);
  for (const face of [1, -1]) assert.deepEqual(sizeOf(posed(got, COLORS.P, { view: 'side', face }).cells), [3, 6]);
  const forward = put(BODY, ...block(12, 6, 5, 2, 'P')), held = armed(claw, [[5, 4, 5, 6], [16, 3, 20, 10]], { side: { art: forward, arms: marked([12, 6, 16, 7]) } });
  assert.deepEqual([[...atRest(held.design, 'side')], held.design.body.arms.side.rest], [[...asPainted(forward, COLORS)], 'hold']);
});
test('an arm of the side stays where it was painted, also behind the body and in front of it', () => {
  const claws = [...block(4, 4, 2, 4, 'A'), ...block(16, 4, 2, 4, 'A')], both = [[4, 4, 5, 7], [16, 4, 17, 7]];
  const seen = (c, w, h, more = {}) => {
    // (What is over the body or beside it, and nothing between.)
    const art = put(BODY, ...block(c, 5, w, h, 'P')), got = armed(claws, both, { side: { art, arms: marked([c, 5, c + w - 1, 4 + h]), ...more.side }, ...more.front });
    return { ...got, art, what: `${w} by ${h} from column ${c}` };
  };
  for (const [w, h] of [[2, 4], [3, 5], [5, 2]]) for (let c = 0; c + w <= WIDE; c++) {
    const { design, notes, art, what } = seen(c, w, h);
    assert.deepEqual([[...atRest(design, 'side')], notes], [[...asPainted(art, COLORS)], []], what);
  }
  // Where a person put its joint further in than its edge.
  const { design, notes, art } = seen(6, 2, 4, { side: { arms: { ...marked([6, 5, 7, 8]), turn: [[17, 12]] } } });
  assert.deepEqual([[...atRest(design, 'side')], notes], [[...asPainted(art, COLORS)], []]);
  // Nobody marked them: the first one that is found is the arm there, the other one is part of the body.
  const aside = drawing(put(BODY, ...claws), { colors: COLORS, arms: marked(...both), side: { art: put(BODY, ...claws), arms: { how: 'auto', boxes: [] } } }), found = foundAgain(aside, 'side');
  assert.deepEqual(found.side.arms, { how: 'auto', boxes: both });
  assert.deepEqual([[...atRest(made(found).design, 'side')], made(found).notes], [[...asPainted(found.side.art, COLORS)], []]);
});
test('legs that nobody drew from the side stand under the body there, wherever its arm is', () => {
  const rows = put(BODY, [8, 12, 'KK'], [12, 12, 'KK']), more = { kind: 'legs', legs: marked([8, 12, 9, 12], [12, 12, 13, 12]) }, claws = [...block(4, 4, 2, 4, 'A'), ...block(16, 4, 2, 4, 'A')];
  const under = c => { const { design } = armed([...claws, [8, 12, 'KK'], [12, 12, 'KK']], [[4, 4, 5, 7], [16, 4, 17, 7]], { ...more, side: { art: put(BODY, ...block(c, 5, 3, 4, 'P')), legs: { how: 'auto', boxes: [] }, arms: marked([c, 5, c + 2, 8]) } }), { side } = design.body; return side.legs.map(at => at - side.art[0].search(/[^.]/)); };
  assert.equal(rows.length, 14);
  for (const c of [3, 9, 15, 17]) assert.deepEqual(under(c), [2, 6], String(c));
});
test('what an arm of the side cannot do has a note', () => {
  // In the largest drawing there is no room for a joint outside it.
  const row = `.${'B'.repeat(47)}`, art = Array(12).fill(row), full = drawing(art, { colors: COLORS, arms: marked([1, 3, 2, 6]), side: { art: art.map((text, r) => (r > 2 && r < 7 ? `PP${text.slice(2)}` : text)), arms: { ...marked([0, 3, 1, 6]), turn: [[1, 12]] } } }), far = made(full);
  assert.ok(far.notes.includes('side-far'), String(far.notes));
  // One that begins under the body of one with legs goes up to its end.
  const legs = { kind: 'legs', legs: marked([8, 12, 8, 13]) }, low = armed([...block(4, 4, 2, 4, 'A'), ...block(16, 4, 2, 4, 'A'), ...block(8, 12, 1, 2, 'K')], [[4, 4, 5, 7], [16, 4, 17, 7]], { ...legs, side: { art: put(BODY, ...block(8, 12, 1, 2, 'K'), ...block(17, 12, 2, 2, 'P')), legs: marked([8, 12, 8, 13]), arms: marked([17, 12, 18, 13]) } });
  assert.deepEqual(low.notes, ['side-height']);
});
test('the side that is made from them, to go on with by hand, looks the same facing right, and facing left it has the left arm too', () => {
  for (const [what, squares, boxes] of [['different', [...block(5, 4, 1, 3, 'A'), ...block(16, 3, 5, 8, 'D')], [[5, 4, 5, 6], [16, 3, 20, 10]]], ['only right', block(16, 5, 2, 4, 'A'), [[16, 5, 17, 8]]], ['held out', [...block(2, 5, 4, 2, 'A'), ...block(16, 5, 4, 2, 'A')], [[2, 5, 5, 6], [16, 5, 19, 6]]],
    ['held out on the left', [...block(2, 4, 4, 3, 'A'), ...block(16, 5, 2, 4, 'A')], [[2, 4, 5, 6], [16, 5, 17, 8]]]]) {
    const { source, design } = armed(squares, boxes), next = setSide(source, { from: 'drawn', ...sideToPaint(source) });
    assert.deepEqual([[...atRest(made(next).design, 'side')], [...atRest(made(next).design)]], [[...atRest(design, 'side')], [...atRest(design)]], what);
    // Facing left the side made from the front shows the right arm. A drawn one has one arm in it, for both ways.
    const left = one => [...atRest(one, 'side', -1)], isSame = design.body.arms.only || !design.body.arms.right, turned = new Map(left(made(next).design)), wide = Math.max(...[...turned.keys()].map(at => parseInt(at)));
    if (isSame) assert.deepEqual([...turned], left(design), what); else assert.notDeepEqual([...turned], left(design), what);
    assert.deepEqual(new Map([...turned].map(([at, color]) => [at.replace(/^\d+/, c => wide - c), color])), atRest(design, 'side'), what);
  }
});
test('ready arms that differ, or one: in the companion and over the drawing', () => {
  const arms = { how: 'added', style: 'block', row: 3, width: 1, length: 3, color: COLORS.A, hand: COLORS.A, right: { row: 5, at: 1, width: 4, length: 6, color: COLORS.D, hand: COLORS.D } }, aside = { ...arms, right: { width: 4, length: 6, color: COLORS.D, hand: COLORS.D } };
  const source = cleanSource({ plan: 'free', by: 1, kind: 'noLegs', colors: { B: COLORS.B }, front: { art: BODY, eyes: { how: 'none' }, legs: { how: 'none' }, arms, hanging: { how: 'none' } }, side: { from: 'drawn', art: BODY, eyes: { how: 'none' }, legs: { how: 'none' }, arms: aside, hanging: { how: 'none' } }, picks: {} });
  assert.deepEqual([source.front.arms, source.side.arms], [arms, aside]);
  const got = made(source), { arms: built } = got.design.body;
  assert.deepEqual([built.row, built.right.row], [1, 3], 'as high as in the drawing, whose first two rows are empty');
  assert.deepEqual([addedIn(source, 'front', got).boxes.arms, addedIn(source, 'side', got).boxes.arms.map(([c0, r0, c1, r1]) => [c1 - c0 + 1, r0, r1])], [[[5, 3, 5, 5], [15, 5, 18, 10]], [[1, 3, 5]]]);
  const { right, ...one } = arms, alone = cleanSource({ ...source, front: { ...source.front, arms: { ...one, only: 'right' } }, side: { from: 'front' } });
  assert.deepEqual(addedIn(alone, 'front', made(alone)).boxes.arms, [[16, 3, 16, 5]]);
  // Only what is drawn has a color in it: "right" isn't where an eye looks.
  assert.deepEqual(Object.keys(got.design.body.palette), ['B']);
});
test('one on each side is found when they differ, one alone is not, and equal ones come first', () => {
  const claw = put(BODY, ...block(4, 4, 2, 3, 'A'), ...block(16, 6, 3, 4, 'D')), found = { boxes: [[4, 4, 5, 6], [16, 6, 18, 9]], sure: true }, none = { boxes: [], sure: false };
  assert.deepEqual([armsIn(claw), armsIn(put(BODY, ...block(16, 6, 3, 4, 'D')))], [found, none]);
  assert.deepEqual(armsIn(put(BODY, ...block(4, 4, 2, 3, 'A'), ...block(16, 3, 2, 2, 'K'), ...block(16, 7, 3, 4, 'D'))), none, 'three things: it is not clear which are arms');
  assert.deepEqual(armsIn(put(BODY, ...block(4, 4, 2, 3, 'A'), ...block(16, 4, 2, 3, 'A'), ...block(16, 9, 3, 2, 'K'))).boxes, [[4, 4, 5, 6], [16, 4, 17, 6]]);
  const before = drawing(BODY, { colors: COLORS, arms: { how: 'auto', boxes: [] } }), after = { ...before, front: { ...before.front, art: claw } };
  assert.deepEqual(foundAgain(after, 'front', before).front.arms, { how: 'auto', boxes: found.boxes });
});
