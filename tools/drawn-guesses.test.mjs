// What is guessed about a drawing from its colored squares, tried on many drawings: which parts of a face go along with the
// mouth on a side made from the front, which arms were painted going up, and where ready arms begin. In doubt nothing is
// guessed: the face stays as it is, the arm hangs, and ready arms begin where they do on any body.
//   node --test tools/drawn-guesses.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { over } from './lib/lollipop-cat.mjs';
import { added, readyOn } from '../maker/editor/marks.js';
import { build } from '../maker/plans/free.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';

const COLORS = { B: '#8b5a2b', W: '#ffffff', K: '#1b2a40', P: '#ff8fb0', D: '#5a3a1b', G: '#9aa3ad', R: '#e5484d', O: '#f79240', S: '#3db4f5', L: '#f6d9b0' };
const made = source => { const got = build(source, { name: 'Pebble' }); assert.ok(got.design, got.problem); return got.design; };
const rows = (n, text) => Array(n).fill(text);

// ---------- a face from the side ----------
const HEAD = ['...BBBBBBBBBB...', '..BBBBBBBBBBBB..', '.BBBBBBBBBBBBBB.', ...rows(9, 'B'.repeat(16)), '.BBBBBBBBBBBBBB.', '..BBBBBBBBBBBB..'];
const EYES = marked([3, 3, 4, 4], [11, 3, 12, 4]), LOOK = [[3, 3, 'KK'], [3, 4, 'KK'], [11, 3, 'KK'], [11, 4, 'KK']], MUZZLE = [6, 7, 8, 9].map(r => [5, r, 'WWWWWW']);
const NOSE = [7, 6, 'DD'], MOUTH = [7, 8, 'RR'], CHEEKS = [[2, 7, 'PP'], [12, 7, 'PP']];
// How a face looks from the side: { at(letter): its squares in reading order, by: how many columns its mouth went }.
function aside(more, { mouth = [7, 8, 8, 8], base = HEAD } = {}) {
  const { side: { art } } = made(drawing(over(over(base, LOOK), more), { colors: COLORS, eyes: EYES, ...(mouth && { mouth }) })).body;
  const at = ch => art.flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : [])));
  return { at, by: at('R').length ? at('R')[0][0] - 7 : null };
}
const inFront = (more, ch, base = HEAD) => over(base, more).flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : [])));
const moved = (squares, by) => squares.map(([c, r]) => [c + by, r]);

test('a nose on the edge of a muzzle goes with it, wherever on that edge it is', () => {
  const noses = { 'on the top edge': [NOSE], 'in the middle': [[7, 7, 'DD']], 'right above it': [[7, 5, 'DD']], 'half on it': [[7, 5, 'DD'], NOSE], 'in a corner': [[5, 6, 'DD']], 'all along the top': [[5, 6, 'DDDDDD']], 'on its lower edge': [[7, 9, 'DD']] };
  for (const [what, nose] of Object.entries(noses)) {
    const more = [...MUZZLE, ...nose, MOUTH], { at, by } = aside(more);
    assert.ok(by > 0, 'the mouth went toward the front');
    for (const ch of 'DW') assert.deepEqual(at(ch), moved(inFront(more, ch), by), `${what}: ${ch}`);
  }
});
test('what else is on a muzzle goes along too, and a muzzle that is the mouth takes its nose with it', () => {
  const more = [...MUZZLE, NOSE, MOUTH, [5, 7, 'P'], [10, 7, 'P'], [6, 9, 'S']], { at, by } = aside(more);
  for (const ch of 'DWPS') assert.deepEqual(at(ch), moved(inFront(more, ch), by), ch);
  for (const mouth of [[5, 6, 10, 9], [5, 7, 10, 9]]) {
    const own = [...MUZZLE, NOSE, MOUTH], got = aside(own, { mouth });
    for (const ch of 'DWR') assert.deepEqual(got.at(ch), moved(inFront(own, ch), got.by), `${mouth}: ${ch}`);
  }
});
test('where nobody knows the mouth, a nose stays on its muzzle, and goes toward the front over a light face as it does without one', () => {
  const { at } = aside([...MUZZLE, NOSE], { mouth: null }), white = at('W').filter(q => q[1] === 6).map(q => q[0]), nose = at('D').map(q => q[0]);
  assert.equal(nose.length, 2);
  assert.equal(white.filter(c => c < nose[0]).length, white.filter(c => c > nose[1]).length, 'in the middle of it');
  const light = [...[3, 4, 5, 6, 7, 8, 9].map(r => [1, r, 'L'.repeat(14)]), ...LOOK, NOSE], alone = aside([NOSE], { mouth: null }).at('D');
  assert.ok(alone[0][0] > 6, 'without a face of its own it goes');
  assert.deepEqual(aside(light, { mouth: null }).at('D'), alone);
});
test('nothing that moves covers another spot of the face: beside cheeks a muzzle stays where it is, with its nose and the mouth on it', () => {
  const more = [...MUZZLE, NOSE, MOUTH, ...CHEEKS], { at } = aside(more), across = squares => squares.map(q => q[0]), white = across(at('W'));
  assert.ok(Math.min(...white) < Math.min(...across(aside([...MUZZLE, NOSE, MOUTH]).at('W'))), 'without them it goes toward the front');
  assert.ok(at('P').some(q => q[0] < Math.min(...white)) && at('P').some(q => q[0] > Math.max(...white)), 'both cheeks show');
  assert.deepEqual([across(at('D')), at('D').length], [across(at('R')), 2], 'the nose is right over the mouth');
  assert.ok(across(at('D')).every(c => c > Math.min(...white) && c < Math.max(...white)));
  // Beside a muzzle that touches them they go along, all of them one thing.
  const joined = [...MUZZLE, NOSE, MOUTH, [3, 7, 'PP'], [11, 7, 'PP']], got = aside(joined);
  for (const ch of 'WDP') assert.deepEqual(got.at(ch), moved(inFront(joined, ch), got.by), ch);
});
test('a line from the nose to the mouth and whiskers that begin at the nose aren\'t torn apart', () => {
  // (In the mouth's color: one spot.)
  const line = [...MUZZLE, [7, 6, 'RR'], [7, 7, 'R'], [6, 8, 'RRRR']], got = aside(line, { mouth: [6, 8, 9, 8] });
  assert.deepEqual(got.at('R'), moved(inFront(line, 'R'), got.at('R')[0][0] - 7));
  const whiskers = [NOSE, MOUTH, [0, 6, 'WWWWWWW'], [9, 6, 'WWWWWWW']], { at } = aside(whiskers), row = at('W').concat(at('D')).map(q => q[0]).sort((a, b) => a - b);
  assert.equal(at('D').length, 2);
  assert.deepEqual(row, row.map((_, i) => row[0] + i), 'whisker, nose, whisker without a gap');
});
test('a face of another color stays when it reaches the edge or goes over the eyes, and its nose goes over it', () => {
  const below = [...[7, 8, 9, 10, 11].map(r => [0, r, 'W'.repeat(16)]), [1, 12, 'W'.repeat(14)], [2, 13, 'W'.repeat(12)]], face = [[2, 2, 'L'.repeat(12)], ...[3, 4, 5, 6, 7, 8, 9].map(r => [1, r, 'L'.repeat(14)]), ...LOOK];
  for (const [what, more] of Object.entries({ 'white from there down': [...below, [7, 7, 'DD'], MOUTH], 'a light face': [...face, NOSE, MOUTH] })) {
    const { at, by } = aside(more);
    assert.ok(by > 0, what);
    assert.deepEqual(at('D'), moved(inFront(more, 'D'), by), what);
  }
});
test('a body\'s own shading holds neither its mouth nor its nose back: a darker side, a crescent, a light belly', () => {
  const plain = aside([NOSE, MOUTH]), side = (from, ch) => HEAD.map(row => [...row].map((is, c) => (is === 'B' && c >= from ? ch : is)).join(''));
  const crescent = HEAD.map((row, r) => [...row].map((is, c) => (is === 'B' && (c + r > 17 || c > 13) ? 'O' : is)).join('')), belly = HEAD.map((row, r) => (r > 6 ? row.replaceAll('B', 'W') : row));
  assert.ok(plain.by > 0);
  for (const [what, base] of Object.entries({ ...Object.fromEntries([9, 10, 11, 12].flatMap(from => ['O', 'S'].map(ch => [`${ch} from column ${from}`, side(from, ch)]))), crescent, belly })) {
    const got = aside([NOSE, MOUTH], { base });
    assert.deepEqual([got.by, got.at('R'), got.at('D')], [plain.by, plain.at('R'), plain.at('D')], what);
  }
  // A muzzle is no shading: what is on it and can't go with it doesn't slide off it onto a darker side either.
  const { at } = aside([...MUZZLE, NOSE, MOUTH, ...CHEEKS], { base: side(11, 'O') }), white = at('W').map(q => q[0]);
  assert.ok(at('R').concat(at('D')).every(([c]) => c > Math.min(...white) && c < Math.max(...white)));
});

// ---------- arms that were painted going up ----------
const BLOCK = rows(14, '....GGGGGGGGGG....'), CHIBI = [...rows(8, '...OOOOOOOOOOOO...'), ...rows(6, '.....OOOOOOOO.....')], ROBOT = [...rows(5, '.....GGGGGGGG.....'), '.......GGGG.......', ...rows(8, '....GGGGGGGGGG....')];
const eyesAt = (r, a = 6, b = 10) => ({ how: 'added', style: 'pupil', at: [[a, r], [b, r]], color: COLORS.K }), column = (c, r, text, wide = 1) => [...text].map((ch, i) => [c, r + i, ch.repeat(wide)]);
const twoArms = (body, r, text, eyes) => drawing(over(body, [...column(2, r, text, 2), ...column(14, r, text, 2)]), { colors: COLORS, eyes, arms: marked([2, r, 3, r + text.length - 1], [14, r, 15, r + text.length - 1]) });
const oneArm = (body, more, box, eyes = eyesAt(3, 5, 11)) => drawing(over(body, more), { colors: COLORS, eyes, arms: marked(box) });
const lifts = source => { const { arms } = made(source).body; return [!!arms.lift, !!(arms.right?.lift ?? arms.lift)]; };
const CANDY = [[0, 2, 'RRR'], [0, 3, 'RRR'], [0, 4, 'RRR'], ...column(1, 5, 'KKKK'), [1, 9, 'OOOO']];

test('an arm that lies along the body from its top down hangs, whatever its colors', () => {
  const coat = BLOCK.map(row => row.replaceAll('G', 'S')), belt = BLOCK.map((row, r) => (r === 9 ? row.replaceAll('G', 'R') : row)), shirt = [...rows(6, '....OOOOOOOOOO....'), ...rows(4, '....SSSSSSSSSS....'), ...rows(4, '....OOOOOOOOOO....')], waist = ROBOT.map((row, r) => (r === 8 || r === 9 ? '......GGGGGG......' : row));
  const hanging = {
    'a gray robot with dark arms and gray hands': twoArms(BLOCK, 5, 'DDDDG', eyesAt(2)), 'without eyes': twoArms(BLOCK, 5, 'DDDDG', NONE), 'beside its eyes': twoArms(BLOCK, 3, 'DDDDG', eyesAt(3)),
    'white sleeves, gloves like the coat': twoArms(coat, 5, 'WWWWS', eyesAt(2)), 'three colors': twoArms(BLOCK, 5, 'WDDPG', eyesAt(2)), 'one color': twoArms(BLOCK, 5, 'GGGGG', eyesAt(2)),
    'gloves like the belt': twoArms(belt, 5, 'DDDDR', eyesAt(2)), 'the same without eyes': twoArms(belt, 5, 'DDDDR', NONE), 'bare arms beside a shirt': twoArms(shirt, 6, 'OOOOO', eyesAt(2)), 'a waist between shoulder and hip': twoArms(waist, 6, 'DDDDGG', eyesAt(1)),
    'hands on its hips': drawing(over(ROBOT, [[3, 6, 'D'], [2, 7, 'D'], [1, 8, 'D'], [2, 9, 'D'], [3, 10, 'G'], [14, 6, 'D'], [15, 7, 'D'], [16, 8, 'D'], [15, 9, 'D'], [14, 10, 'G']]), { colors: COLORS, eyes: eyesAt(1), arms: marked([1, 6, 3, 10], [14, 6, 16, 10]) }),
    'beside a ball, from its eyes down': drawing(over(['......GGGGGG......', ...rows(2, '....GGGGGGGGGG....'), ...rows(6, '...GGGGGGGGGGGG...'), '....GGGGGGGGGG....', '......GGGGGG......'], [...column(1, 4, 'DDDDD', 2), [1, 9, 'GGG'], ...column(15, 4, 'DDDDD', 2), [14, 9, 'GGG']]), { colors: COLORS, eyes: eyesAt(4), arms: marked([1, 4, 3, 9], [14, 4, 16, 9]) }),
    'a hand on its belly': drawing(over(BLOCK, [...column(2, 6, 'DDDDP', 2), [4, 10, 'PP'], ...column(14, 6, 'DDDDP', 2), [12, 10, 'PP']]), { colors: COLORS, eyes: eyesAt(2), arms: marked([2, 6, 3, 10], [14, 6, 15, 10]) }),
  };
  for (const [what, source] of Object.entries(hanging)) assert.deepEqual(lifts(source), [false, false], what);
});
test('one that goes up from the body and only touches the head with what it holds is raised', () => {
  const raised = {
    'a lollipop': oneArm(CHIBI, CANDY, [0, 2, 2, 9]), 'without eyes': oneArm(CHIBI, CANDY, [0, 2, 2, 9], NONE), 'a wand right along the head': oneArm(CHIBI, [...column(2, 1, 'RRKKKKKK'), [2, 9, 'OOO']], [2, 1, 2, 9]),
    'beside a body without a neck': oneArm(rows(14, '...OOOOOOOOOOOO...'), [...CANDY.slice(0, 3), ...column(1, 5, 'KKK'), [1, 8, 'OO']], [0, 2, 2, 8]), 'an arm straight up, beside nothing further up': oneArm(CHIBI, [...column(1, 3, 'OOOOO'), [1, 8, 'OOOO']], [1, 3, 2, 8]),
    'a stick straight up past the neck': oneArm(ROBOT, [[2, 0, 'RRR'], [2, 1, 'RRR'], [2, 2, 'RRR'], ...column(3, 3, 'KKKK'), [3, 7, 'G']], [2, 0, 4, 7], eyesAt(2, 6, 11)), 'a small lollipop beside the mouth': oneArm(CHIBI, [[1, 5, 'RR'], [1, 6, 'RR'], ...column(1, 7, 'KK'), [1, 9, 'OOOO']], [1, 5, 2, 9]),
  };
  for (const [what, source] of Object.entries(raised)) assert.equal(lifts(source)[0], true, what);
});
test('told to raise its arms, a robot turns them, hands up', () => {
  const design = made(twoArms(BLOCK, 5, 'DDDDG', eyesAt(2))), look = lookFor(design);
  const hands = arm => { const { px, top } = buildCompanion(design, { armL: arm, armR: arm, legs: 'stand', eyes: 'center', view: 'front', face: 1, outfit: { head: 'none', body: 'none' }, pace: 0, ...shapesOf(design).normal }, 0), rows = tint => px.filter(([c, , tag]) => (c < -5 || c > 4) && look.color(tag, 0, 0, 0).toLowerCase() === tint).map(q => q[1] - top); return [Math.max(...rows(COLORS.G)), Math.max(...rows(COLORS.D))]; };
  const [[hand, arm], [raisedHand, raisedArm]] = ['side', 'up'].map(hands);
  assert.ok(hand > arm && raisedHand < raisedArm && raisedHand < hand, `${hand}, ${arm}, then ${raisedHand}, ${raisedArm}`);
});

// ---------- where ready arms begin ----------
const bars = (...widths) => { const w = Math.max(...widths) + 2; return widths.map(n => `${'.'.repeat(Math.floor((w - n) / 2))}${'B'.repeat(n)}${'.'.repeat(w - n - Math.floor((w - n) / 2))}`); };
// A round body: an ellipse, in every row as wide as `part` says (0 at its top to 1 at its bottom).
const oval = (w, h, part = () => 1) => bars(...Array.from({ length: h }, (_, r) => { const y = (2 * r + 1 - h) / h, n = Math.round(Math.sqrt(1 - y * y) * part((y + 1) / 2) * w / 2) * 2; return Math.max(2, n); }));
const beginAt = (art, kind = 'block') => readyOn(added(drawing(art, { colors: COLORS }), 'front', 'arms', kind), 'front').boxes.arms[0][1];
const usual = high => Math.round(high * 0.45);

test('on a round body, and on one that goes on narrowing to its bottom, ready arms begin where they do on any body', () => {
  const round = {
    'a ball': oval(16, 16), 'a small ball': bars(4, 8, 8, 10, 10, 10, 10, 8, 8, 4), 'an egg': oval(14, 18, t => 0.7 + 0.3 * Math.min(1, t * 1.6)), 'an egg on its tip': oval(14, 18, t => 1 - 0.35 * t), 'an oval': oval(20, 12), 'a tall one': oval(12, 22), 'a drop': oval(14, 18, t => Math.min(1, 0.15 + 1.3 * t)),
    'a heart': bars(10, 14, 14, 14, 12, 12, 10, 8, 6, 4, 2), 'a cone': bars(12, 12, 10, 10, 8, 8, 6, 6, 4, 4, 2), 'a diamond': bars(2, 4, 6, 8, 10, 12, 14, 12, 10, 8, 6, 4, 2), 'a block': bars(...rows(12, 12)),
  };
  for (const [what, art] of Object.entries(round)) assert.equal(beginAt(art), usual(art.length), what);
  assert.equal(beginAt(oval(16, 16)), 7, 'the eighth row');
});
test('under a head they begin at the shoulders: a step, a chin, a neck, a body that is round at the bottom or like a V', () => {
  const head = [8, 12, 12, 12, 12, 12, 12];
  for (const [what, [row, art]] of Object.entries({
    'a step': [7, bars(...head, 8, 8, 8, 8, 8)], 'a step of one square': [7, bars(...head, 10, 10, 10, 10, 10)], 'round at the bottom': [7, bars(...head, 8, 8, 8, 8, 6, 4)], 'like a V': [6, bars(10, 14, 14, 14, 14, 14, 10, 10, 8, 8, 6, 6)],
    'a chin': [7, bars(8, 12, 12, 12, 12, 12, 10, 8, 8, 8, 8, 8)], 'a neck': [6, bars(10, 10, 10, 10, 10, 4, 8, 8, 8, 8, 8, 8)], 'a mushroom': [6, bars(6, 12, 16, 16, 16, 16, 6, 6, 6, 6, 6)],
  })) assert.equal(beginAt(art), row, what);
});
test('on a body that is split they begin over that, or beside all of it, never both on one piece', () => {
  const pieces = (...all) => all.map(([leg, gap]) => { const one = 'B'.repeat(leg), out = '.'.repeat((14 - 2 * leg - gap) / 2); return `${out}${one}${'.'.repeat(gap)}${one}${out}`; });
  const split = {
    'a tooth': [7, [...bars(10, 12, 12, 12, 12, 10, 10), ...pieces([4, 2], [3, 4], [2, 6])]], 'a jellyfish': [6, [...bars(6, 10, 12, 12, 12, 10), ...Array(6).fill('...B.B..B.B...')]],
    'legs nobody framed': [7, [...bars(12, 12, 12, 12, 12, 12, 12), ...Array(5).fill(pieces([4, 4])[0])]],
    // (These are split from higher up than arms begin: there they're beside all of it.)
    'a ring': [7, [...bars(8, 12, 12), ...Array(5).fill(pieces([3, 6])[0]), ...bars(12, 12, 8)]], 'a thin ring': [7, [...bars(8, 12), ...Array(8).fill(pieces([2, 8])[0]), ...bars(12, 8)]],
  };
  for (const [what, [at, art]] of Object.entries(split)) for (const kind of ['block', 'thin']) {
    const source = added(drawing(art, { colors: COLORS }), 'front', 'arms', kind), [left, right] = readyOn(source, 'front').boxes.arms, row = source.front.art[left[1]];
    assert.ok(left[1] < at && right[1] === left[1], `${what}, ${kind}: over row ${at}, not at ${left[1]}`);
    assert.ok(left[2] < row.indexOf('B') && right[0] > row.lastIndexOf('B'), `${what}, ${kind}: ${left} and ${right} beside ${row}`);
  }
  // A tail that goes up beside a body is no other half of it: both arms are on the body.
  const tail = [...Array(6).fill('BBBBB......BB.'), ...Array(2).fill('BBBBBBBBBBBBB.')];
  for (const kind of ['block', 'thin']) {
    const source = added(drawing(tail, { colors: COLORS }), 'front', 'arms', kind), [left, right] = readyOn(source, 'front').boxes.arms, first = source.front.art[0].indexOf('B');
    assert.deepEqual([left[2], right[0]], [first - 1, first + 5], `a tail, ${kind}`);
  }
  // Two ears at the top are no split, and nor is a chimney beside the top of a roof.
  const cat = bars(12, 12, 12, 12, 12, 12, 8, 8, 8, 8, 8), ears = ['.BB........BB.', '.BB........BB.'], chimney = ['.........BB...', '......BB.BB...'];
  assert.deepEqual([ears, chimney].map(over => beginAt([...over, ...cat])), [ears, chimney].map(over => beginAt(cat) + 2));
});
test('on a bowl, a bulb and a balloon, which get narrower bit by bit, they begin where they do on any body', () => {
  for (const [what, art] of Object.entries({ 'a bowl': bars(18, 18, 18, 16, 14, 10, 10), 'a bulb': bars(6, 10, 12, 14, 14, 14, 14, 12, 10, 8, 6, 6, 6, 4), 'a balloon': bars(6, 10, 12, 14, 14, 14, 14, 12, 10, 6, 2, 4) })) assert.equal(beginAt(art), usual(art.length), what);
});
