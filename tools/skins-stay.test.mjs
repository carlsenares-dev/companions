// Skins on a companion somebody made and goes on changing: whatever paint finds its place stays (engine/own-skin.js says for whom,
// engine/made-skin.js how, engine/stay.js where each square is now). Each kind of change once, and what is worn, what a skin is
// opened with and what is saved from it are the same.
//   node --test tools/skins-stay.test.mjs        RUNS=200 for more companions by chance, SEED=100 for others
import './lib/pretend-stage.mjs';                             // (the moves need a page: this one has no browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limbDrawings, squareColor } from '../engine/drawings.js';
import { fitSkin } from '../engine/own-skin.js';
import { lookFor } from '../engine/skins.js';
import { whereNow } from '../engine/stay.js';
import { openColoring } from '../maker/coloring.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as change from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { anySource, anyWalker, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { coloredFor, crowded, hopeless, skinId } from './lib/made-skins.mjs';

const RUNS = Number(process.env.RUNS) || 40, SEED = Number(process.env.SEED) || 0;
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const FIVE = ['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(name => [name, change.cleanSource(read(`./maker/${name}.json`))]);
const PINK = '#ff5fa2', GOLD = '#ffe08a', TEAL = '#1fa3a0', WHITE = '#f5f5f0', ID = skinId(1), MADE = 'my-000000007777';

// ---------- what is seen ----------
const drawingsIn = ({ body }) => new Map([['front', body.art], ['side', body.side.art], ...limbDrawings(body)]);
// The color of every square of one drawing, null for an empty one.
const seen = (design, id, key = 'front') => { const me = { design, look: lookFor(design, id) }; return drawingsIn(design).get(key).map((row, r) => [...row].map((_, c) => squareColor(me, key, c, r, 0)?.toLowerCase() ?? null)); };
const everything = (design, id) => Object.fromEntries([...drawingsIn(design).keys()].map(key => [key, seen(design, id, key)]));
const count = (grid, color) => grid.flat().filter(one => one === color).length;
const boxOf = rows => { const cs = [], rs = []; rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { cs.push(c); rs.push(r); } })); return [Math.min(...cs), Math.min(...rs), Math.max(...cs), Math.max(...rs)]; };

// ---------- companions with a skin ----------
const bare = source => { const { skins, ...design } = build(source, { name: 'Pebble' }).design; return design; };
function withSkin(source, does, id = ID) {
  const it = openColoring(bare(source), { id, name: 'Sunset' });
  does(it);
  const next = change.addSkin(source, it.result());
  assert.notEqual(next, source, 'it takes that skin');
  return next;
}
// Slanted stripes on everything, also on its arms and legs: pink, and gold between them.
const isPink = (c, r) => (c + r) % 6 < 2, isGold = (c, r) => (c + r) % 6 === 3;
const striped = it => { for (const { key, on } of it.drawings()) for (const [color, is] of [[PINK, isPink], [GOLD, isGold]]) it.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && is(c, r) ? [[c, r]] : []))), color); };
const built = source => { const { design, skins } = build(source, { name: 'Pebble' }); return { design, note: skins.find(({ id }) => id === ID) }; };
// As the editor does it: what is an arm, a leg or an eye is looked for again after each change.
const changed = (source, does) => ['front', 'side'].reduce((now, view) => foundAgain(now, view, source), does(source));

// (An outline that looks like the front eye keeps a square between them: the eyes stand elsewhere on a side made from the front.)
const turnsOtherwise = (source, { body }) => JSON.stringify(built(source).design.body.side.eyes) !== JSON.stringify(body.side.eyes);
const SMALL = ['BBBBBBBB', 'BBBBBBBB', 'BKBBBBKB', 'BBBWWBBB', 'BBBWWBBB', 'BBBBBBBB', '.DD..DD.', '.DD..DD.'];
const LEGS = marked([1, 6, 2, 7], [5, 6, 6, 7]), small = (rows = SMALL, more) => drawing(rows, { kind: 'legs', legs: LEGS, eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more });
const allOf = (rows, letters) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (letters.includes(ch) ? [[c, r]] : [])));
const area = (c0, r0, c1, r1) => { const out = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push([c, r]); return out; };

// ---------- one change after the other ----------

test('a large belly painted on it: what is beside the belly keeps all of its paint, and the belly is plain', () => {
  for (const [name, source] of FIVE) {
    const start = withSkin(source, striped), { art } = start.front, [c0, r0, c1, r1] = boxOf(art), [w, h] = [c1 - c0 + 1, r1 - r0 + 1];
    const belly = area(c0 + Math.round(w * 0.2), r0 + Math.round(h * 0.2), c0 + Math.round(w * 0.8) - 1, r0 + Math.round(h * 0.8) - 1).filter(([c, r]) => art[r][c] !== '.');
    const [was, now] = [start, change.paint(start, 'front', belly, WHITE)].map(built), before = seen(was.design, ID), after = seen(now.design, ID), rows = [was, now].map(({ design }) => design.body.art);
    assert.deepEqual(rows[0].map(row => row.length), rows[1].map(row => row.length), name);
    let same = 0, plain = 0;
    rows[1].forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === rows[0][r][c]) { if (ch !== '.') same++; assert.equal(after[r][c], before[r][c], `${name}: ${c}, ${r}`); } else { plain++; assert.equal(after[r][c], WHITE, `${name}: ${c}, ${r}`); }
    }));
    assert.ok(plain * 5 > same + plain, `${name}: more than a fifth of it is another drawing now (${plain} of ${same + plain})`);
    assert.ok(now.note.again.includes('front') && now.note.why === undefined, name);
    if (start.side?.from === 'front') assert.ok(count(seen(now.design, ID, 'side'), PINK) > 0 && now.note.again.includes('side'), `${name}: also in the side that is made from it`);
  }
});

test('new squares have the plain color of the skin: the one somebody chose, or the one most of that color is painted in', () => {
  const chosen = withSkin(small(), it => { it.choose('B', GOLD); it.paint('front', [[0, 0]], PINK); }), more = s => change.paint(change.resize(s, 'front', { top: 1 }), 'front', area(2, 0, 5, 0), s.colors.B);
  const front = seen(built(changed(chosen, more)).design, ID);
  assert.deepEqual([front[0].slice(2, 6), front[1][0]], [Array(4).fill(GOLD), PINK]);
  // Nearly all of the body is pink: so is what is added to it. In a color the companion didn't have it has that one.
  const mostly = withSkin(small(), it => it.paint('front', allOf(SMALL, 'B').slice(3), PINK)), added = s => change.paint(more(s), 'front', [[3, 2]], TEAL), now = seen(built(changed(mostly, added)).design, ID);
  assert.deepEqual([now[0].slice(2, 6), now[2][3]], [Array(4).fill(PINK), TEAL]);
  // What somebody chose for it goes before what most of it is painted in.
  const both = withSkin(small(), it => { it.choose('B', GOLD); it.paint('front', allOf(SMALL, 'B').slice(3), PINK); });
  assert.deepEqual(seen(built(changed(both, more)).design, ID)[0].slice(2, 6), Array(4).fill(GOLD));
});

test('a color changed or two that become one: all paint stays on its very squares, whatever share of them has another letter now', () => {
  for (const [name, source] of FIVE) {
    const start = withSkin(source, striped), before = everything(built(start).design, ID), letters = Object.keys(start.colors);
    for (const letter of letters) {
      const { design, note } = built(changed(start, s => change.changeColor(s, letter, '#40c061')));
      for (const [key, grid] of Object.entries(everything(design, ID))) for (const color of [PINK, GOLD]) assert.deepEqual(grid.map(row => row.map(one => one === color)), before[key].map(row => row.map(one => one === color)), `${name}: ${letter} changed, ${key}`);
      assert.ok(!note?.again.length, `${name}: no drawing is another one`);
    }
    for (const from of letters) for (const into of letters) if (from !== into) {
      const { design } = built(change.mergeColors(start, from, into)), after = everything(design, ID), [was, now] = [built(start).design, design].map(drawingsIn);
      // (A side that is made from the front can have a square of another color then. That one is new.)
      const isThat = (key, c, r) => now.get(key)[r][c] === was.get(key)[r][c].replace(from, into), paintOf = (key, grid) => grid.map((row, r) => row.map((one, c) => isThat(key, c, r) && [PINK, GOLD].includes(one) && one));
      for (const [key, grid] of Object.entries(after)) if (before[key] && !(key === 'side' && turnsOtherwise(start, design))) assert.deepEqual(paintOf(key, grid), paintOf(key, before[key]), `${name}: ${from} becomes ${into}, ${key}`);
      assert.ok(now.get('front').every((row, r) => [...row].every((_, c) => isThat('front', c, r))), name);
    }
  }
});
test('an outline that becomes as dark as the eyes: a side made from the front turns a little less, and its paint goes along', () => {
  const [, source] = FIVE.find(([name]) => name === 'bit'), start = withSkin(source, striped), painted = grid => count(grid, PINK) + count(grid, GOLD), before = everything(built(start).design, ID);
  for (const does of [s => change.changeColor(s, 'D', '#101010'), s => change.mergeColors(s, 'D', 'K')]) {
    const { design } = built(changed(start, does)), after = everything(design, ID);
    assert.ok(turnsOtherwise(start, design));
    assert.equal(painted(after.front), painted(before.front));
    assert.ok(painted(after.side) >= 0.9 * painted(before.side), `${painted(after.side)} of ${painted(before.side)}`);
  }
});

test('an area filled with another color keeps its paint, also when it is nearly all of the drawing', () => {
  const start = withSkin(small(), striped), before = seen(built(start).design, ID);
  for (const color of [TEAL, small().colors.D]) {
    const { design, note } = built(changed(start, s => change.fill(s, 'front', [0, 0], color))), after = seen(design, ID);
    for (const one of [PINK, GOLD]) assert.deepEqual(after.map(row => row.map(is => is === one)), before.map(row => row.map(is => is === one)), color);
    assert.ok(note.again.includes('front'));
  }
});

test('erased: what is left keeps its paint, however little it is', () => {
  const start = withSkin(small(), striped), before = seen(built(start).design, ID);
  // Its upper rows gone, one after the other, each a stroke of its own.
  let now = start;
  for (let row = 0; row < 4; row++) {
    now = changed(now, s => change.paint(s, 'front', area(0, 0, 7, 0).map(([c]) => [c, s.front.art.length - 8 + row]), null));
    assert.deepEqual(seen(built(now).design, ID), before.slice(row + 1), `${row + 1} rows gone`);
  }
  // And back: Undo is the drawing as it was.
  assert.deepEqual(seen(built({ ...now, front: start.front }).design, ID), before);
});

test('more room, or the drawing moved in it: nothing changes; a hat put on top in one stroke moves nothing either', () => {
  for (const [name, source] of FIVE) {
    const start = withSkin(source, striped), was = built(start), before = seen(was.design, ID), h = start.front.art.length;
    if (h > 40) continue;
    const wide = s => change.resize(s, 'front', { top: 8, left: 2, right: 2 }), moved = s => change.shift(wide(s), 'front', 1, -3);
    for (const does of [wide, moved]) { const { design, note } = built(does(start)); assert.deepEqual([seen(design, ID), note], [before, undefined], name); }
    // (8 rows more than carry.js looks for a square in one direction, with the brim.)
    const top = Math.min(14, 48 - h), hat = s => change.paint(change.resize(s, 'front', { top }), 'front', area(...hatOn(start.front.art, top)), '#c03030');
    const { design } = built(hat(start)), after = seen(design, ID), more = after.length - before.length;
    assert.equal(more, top, name);
    for (const [r, row] of before.entries()) for (const [c, color] of row.entries()) if (color === PINK || color === GOLD) assert.equal(after[r + more][c], color, `${name}: ${c}, ${r}`);
  }
});
// The box of a hat three wide, from the first row down to the drawing, over the first square of its top row.
function hatOn(art, top) { const [, r0] = boxOf(art), c = art[r0].search(/[^.]/); return [c, 0, c, top + r0 - 1]; }

test('a body in one color gets a row on top: its feet stay where they are, and so does all paint', () => {
  // (With nothing but one letter in it nobody can tell whether a full row came on top or below.)
  const [, clawd] = FIVE.find(([name]) => name === 'clawd'), start = withSkin(clawd, striped), top = start.front.art.findIndex(row => /[^.]/.test(row)), row = start.front.art[top];
  const taller = changed(start, now => change.paint(change.resize(now, 'front', { top: 1 }), 'front', [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, top]])), clawd.colors[row.trim().replaceAll('.', '')[0]]));
  const before = seen(built(start).design, ID), after = seen(built(taller).design, ID);
  assert.equal(new Set(built(start).design.body.art.join('')).size, 1);
  assert.equal(after.length, before.length + 1);
  assert.deepEqual(after.slice(1), before);
  assert.equal(count(after.slice(0, 1), PINK) + count(after.slice(0, 1), GOLD), 0, 'the new row is plain');
});

test('a part moved or turned around: its paint goes along, and all else keeps its own', () => {
  // A patch of four colors with paint on two of its squares, on a body with a stripe.
  const rows = ['BBBBBBBBBBBB', 'BBBBBBBBBBBB', 'BWWLBBBBBBBB', 'BWGGBBBBBBBB', 'BLLWBBBBBBBB', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB'], source = drawing(rows);
  const start = withSkin(source, it => { it.paint('front', area(0, 6, 11, 6), GOLD); it.paint('front', [[1, 2], [3, 4], [2, 3]], PINK); });
  const moved = seen(built(change.move(start, 'front', [1, 2, 3, 4], 6, 1)).design, ID);
  assert.deepEqual([moved[3][7], moved[5][9], moved[4][8], count(moved, PINK)], [PINK, PINK, PINK, 3]);
  assert.deepEqual(moved[6], Array(12).fill(GOLD));
  // Also when it still lies on some of its old squares: the paint isn't left behind there.
  const near = withSkin(drawing(['BBBBBBBBBB', 'BBBBBBBBBB', 'BWWWWBBBBB', 'BWWWWBBBBB', 'BWWWWBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB']), it => it.paint('front', [[1, 2], [4, 4]], PINK));
  const by = seen(built(change.move(near, 'front', [1, 2, 4, 4], 2, 1)).design, ID);
  assert.deepEqual([by[3][3], by[5][6], count(by, PINK)], [PINK, PINK, 2]);
  const turned = seen(built(change.flip(start, 'front', [1, 2, 3, 4])).design, ID);
  assert.deepEqual(turned[6], Array(12).fill(GOLD), 'what wasn\'t turned');
  assert.ok(count(turned, PINK) >= 1);
});

test('a whole drawing turned around: its paint is turned with it, also with some strokes on it since', () => {
  // (One that looks the same turned around isn't another drawing, and nothing says that it was turned.)
  const rows = ['LLLL....', 'LLLLBB..', 'LLBBBBB.', '.BBWWBBB', '.BBWWBBB', '.BBBBBBB', '..BBB...', '..BBB...'], start = withSkin(drawing(rows), striped), before = seen(built(start).design, ID);
  const across = change.flip(start, 'front', [0, 0, 7, 7]), down = change.flip(start, 'front', [0, 0, 7, 7], 'down');
  assert.deepEqual(seen(built(across).design, ID), before.map(row => row.toReversed()));
  assert.deepEqual(seen(built(down).design, ID), before.toReversed());
  const since = seen(built(change.paint(across, 'front', [[3, 5], [4, 5]], TEAL)).design, ID);
  assert.deepEqual(since, before.map((row, r) => row.toReversed().map((one, c) => (r === 5 && (c === 3 || c === 4) ? TEAL : one))));
});

// What is seen of both legs in its front, and the same turned around: one drawing is both, and the right one is its mirror image.
const legsIn = front => [[1, 2], [5, 6]].map(cols => front.slice(6).map(row => cols.map(c => row[c]))), across = grid => grid.map(row => row.toReversed());

test('its kind and its legs: the paint of a leg is there while it is a part of the body, and again when it is a leg', () => {
  const start = withSkin(small(), striped), was = built(start).design, before = everything(was, ID);
  assert.deepEqual(Object.keys(before), ['front', 'side', 'leg'], 'both legs are one drawing');
  for (const does of [s => change.setPart(s, 'front', 'legs', NONE), s => change.setKind(s, 'noLegs'), s => change.setKind(s, 'floats', 3)]) {
    const next = does(start), { design, note } = built(next), front = seen(design, ID);
    for (const [r, row] of before.front.entries()) for (const [c, color] of row.entries()) if (color !== null) assert.equal(front[r][c], color, `${c}, ${r}`);
    if (design.body.art.length === 8) assert.deepEqual(legsIn(front), [before.leg, across(before.leg)], 'its legs are part of the body');
    assert.ok(note.again.includes('front'));
    assert.deepEqual(everything(built({ ...next, kind: start.kind, front: start.front }).design, ID), before, 'and back');
  }
});

test('only its legs or its arms are painted: they still are when they are part of the body, and the body is as it was', () => {
  const tall = small([...SMALL, SMALL.at(-1)], { legs: marked([1, 6, 2, 8], [5, 6, 6, 8]) }), start = withSkin(tall, it => it.paint('leg', [[0, 0], [0, 1], [1, 1]], PINK));
  const D = start.colors.D.toLowerCase(), leg = [[PINK, D], [PINK, PINK], [D, D]], plain = seen(bare(change.setKind(tall, 'noLegs')));
  assert.deepEqual(everything(built(start).design, ID).leg, leg);
  for (const does of [s => change.setPart(s, 'front', 'legs', NONE), s => change.setKind(s, 'noLegs')]) {
    const next = does(start), { design, note } = built(next), front = seen(design, ID);
    assert.deepEqual(legsIn(front), [leg, across(leg)]);
    assert.deepEqual(front.slice(0, 6), plain.slice(0, 6), 'nobody painted the body');
    assert.ok(note.again.includes('front'));
    // Somebody painted over a square since: that one has its new color, and all others keep their paint.
    const since = seen(built(change.paint(next, 'front', [[1, 6]], TEAL)).design, ID);
    assert.deepEqual(legsIn(since), [[[TEAL, D], leg[1], leg[2]], across(leg)]);
  }
  // The arms: the left one is the mirror image.
  const arms = marked([0, 1, 1, 4], [8, 1, 9, 4]), rows = ['..BBBBBB..', 'AABBBBBBAA', 'AABKBBKBAA', 'AABBBBBBAA', 'AABBWWBBAA', '..BBBBBB..'], armed = withSkin(drawing(rows, { arms, eyes: marked([3, 2, 3, 2], [6, 2, 6, 2]) }), it => it.paint('arm', [[0, 0], [0, 1]], PINK)), A = armed.colors.A.toLowerCase();
  assert.deepEqual(Object.keys(everything(built(armed).design, ID)).filter(key => /^arm/.test(key)), ['arm'], 'both arms are one drawing');
  const front = seen(built(change.setPart(armed, 'front', 'arms', NONE)).design, ID);
  assert.deepEqual([1, 2, 3, 4].map(r => [front[r].slice(0, 2), front[r].slice(8)]), [1, 2, 3, 4].map(r => (r < 3 ? [[A, PINK], [PINK, A]] : [[A, A], [A, A]])));
});

test('what is drawn since in the color of legs or arms that are part of the body now is neither', () => {
  const rows = [...Array(4).fill('.'.repeat(8)), ...Array(5).fill('B'.repeat(8)), '.BB..BB.', '.BB..BB.'], legs = marked([1, 9, 2, 10], [5, 9, 6, 10]);
  const booted = withSkin(drawing(rows, { kind: 'legs', legs, eyes: NONE }), it => { it.paint('leg', area(0, 0, 1, 0), GOLD); it.paint('leg', area(0, 1, 1, 1), PINK); });
  for (const [what, squares] of [['ears', [...area(0, 2, 1, 3), ...area(6, 2, 7, 3)]], ['a hat', area(0, 0, 7, 3)]]) {
    const after = seen(built(change.paint(change.setKind(booted, 'noLegs'), 'front', squares, '#3db4f5')).design, ID), top = after.slice(0, -2).flat().filter(Boolean);
    assert.deepEqual([[GOLD, PINK].map(color => top.filter(one => one === color).length), after.slice(-2)], [[0, 0], [GOLD, PINK].map(color => [null, color, color, null, null, color, color, null])], what);
  }
  const round = [...Array(6).fill('.'.repeat(12)), '..BBBBBBBB..', ...Array(3).fill('B'.repeat(12)), '..BBBBBBBB..', '..BBBBBBBB..'], arms = marked([0, 7, 1, 9], [10, 7, 11, 9]);
  const gloved = withSkin(drawing(round, { arms, eyes: NONE }), it => { it.paint('arm', area(0, 0, 1, 1), GOLD); it.paint('arm', area(0, 2, 1, 2), PINK); });
  const after = seen(built(change.paint(change.setPart(gloved, 'front', 'arms', NONE), 'front', area(2, 0, 9, 5), '#3db4f5')).design, ID), sides = row => [...row.slice(0, 2), ...row.slice(-2)];
  assert.deepEqual([after.flatMap(row => row.slice(2, -2)).filter(one => one === GOLD || one === PINK), after.slice(7, 10).map(sides)], [[], [GOLD, GOLD, PINK].map(color => Array(4).fill(color))]);
});

test('two arms that were a part of the body: their paint is on the side where it was', () => {
  const rows = ['..BBBBBB..', 'AABBBBBBAA', 'AABKBBKBAA', 'AABBBBBBAA', 'AABBWWBBAA', '..BBBBBB..'], start = withSkin(drawing(rows, { eyes: marked([3, 2, 3, 2], [6, 2, 6, 2]) }), it => it.paint('front', [[1, 1], [1, 2], [8, 1], [8, 2]], PINK)), A = start.colors.A.toLowerCase();
  const after = everything(built(change.setPart(start, 'front', 'arms', marked([0, 1, 1, 4], [8, 1, 9, 4]))).design, ID);
  // (One drawing for both, as the right one is seen: the squares beside the body are the painted ones.)
  assert.deepEqual([Object.keys(after).filter(key => /^arm(R|$)/.test(key)), after.arm], [['arm'], [[PINK, A], [PINK, A], [A, A], [A, A]]]);
});

test('two legs that were one drawing: each has its paint on the side where it was', () => {
  const start = withSkin(small(), it => it.paint('leg', [[0, 0]], PINK)), D = start.colors.D.toLowerCase(), after = everything(built(change.paint(start, 'front', [[5, 7], [6, 7]], null)).design, ID);
  assert.deepEqual([after['leg.0'], after['leg.1'][0]], [[[PINK, D], [D, D]], [D, PINK]]);
});

test('one of two different legs or arms gone: the one that is left keeps its own paint', () => {
  const rows = [...SMALL.slice(0, 6), '.DD..KK.', '.DD..KK.'], start = withSkin(small(rows), it => { it.paint('leg.0', area(0, 0, 1, 1), GOLD); it.paint('leg.1', area(0, 0, 1, 1), PINK); });
  for (const [col, color, left] of [[1, PINK, [5, 6, 6, 7]], [5, GOLD, [1, 6, 2, 7]]]) {
    const after = everything(built(change.setPart(change.paint(start, 'front', area(col, 6, col + 1, 7), null), 'front', 'legs', marked(left))).design, ID);
    assert.deepEqual([Object.keys(after).filter(key => key.startsWith('leg')), after.leg], [['leg'], [[color, color], [color, color]]], `the one at ${col} gone`);
    // And with a stroke on it since.
    const gone = change.setPart(change.paint(start, 'front', area(col, 6, col + 1, 7), null), 'front', 'legs', marked(left)), stroke = change.paint(gone, 'front', [[left[0], 7]], TEAL);
    assert.deepEqual(everything(built(stroke).design, ID).leg, [[color, color], [TEAL, color]], `the one at ${col} gone, the other changed`);
  }
  const armed = ['..BBBBBB..', 'AABBBBBBWW', 'AABKBBKBWW', 'AABBBBBBWW', 'AABBBBBBWW', '..BBBBBB..'], boxes = [[0, 1, 1, 4], [8, 1, 9, 4]];
  const both = withSkin(drawing(armed, { arms: marked(...boxes), eyes: marked([3, 2, 3, 2], [6, 2, 6, 2]) }), it => { it.paint('arm', area(0, 0, 1, 3), GOLD); it.paint('armR', area(0, 0, 1, 3), PINK); });
  for (const [gone, color] of [[0, PINK], [1, GOLD]]) {
    const [c0, r0, c1, r1] = boxes[gone], after = everything(built(change.setPart(change.paint(both, 'front', area(c0, r0, c1, r1), null), 'front', 'arms', marked(boxes[1 - gone]))).design, ID);
    assert.deepEqual([Object.keys(after).filter(key => /^arm(R|$)/.test(key)), new Set(after.arm.flat())], [['arm'], new Set([color])], `arm ${gone} gone`);
  }
});

test('one part gone, in another place or drawn anew: the others and the body keep their paint', () => {
  const start = withSkin(small(), striped), before = everything(built(start).design, ID);
  // One leg shorter by a square.
  const shorter = built(change.paint(start, 'front', [[5, 7], [6, 7]], null));
  assert.deepEqual(seen(shorter.design, ID).slice(0, 6), before.front.slice(0, 6));
  assert.deepEqual([seen(shorter.design, ID, 'leg.0'), seen(shorter.design, ID, 'leg.1')[0]], [before.leg, before.leg[0]], 'they were one drawing and are two now');
  // One leg gone: the other has what it had, whichever number it has now.
  for (const col of [1, 5]) {
    const now = change.setPart(change.paint(start, 'front', area(col, 6, col + 1, 7), null), 'front', 'legs', marked(col === 1 ? [5, 6, 6, 7] : [1, 6, 2, 7])), { design } = built(now), after = everything(design, ID);
    const legs = Object.keys(after).filter(key => key.startsWith('leg') && !key.startsWith('legSide'));
    assert.equal(legs.length, 1);
    assert.deepEqual(after[legs[0]], before.leg, `the one at ${col} gone`);
    assert.deepEqual(after.front.slice(0, 6), before.front.slice(0, 6));
  }
});

test('its side drawn by hand, made from the front again, or looking to the right: each has the paint of what it shows', () => {
  let right = 0;
  for (const [name, source] of FIVE) {
    if (source.side?.from !== 'front') continue;
    const start = withSkin(source, striped), before = everything(built(start).design, ID), paint = grid => count(grid, PINK) + count(grid, GOLD);
    const drawn = changed(start, s => change.setSide(s, { from: 'drawn' })), front = built(changed(start, s => change.setFacing(s, true)));
    assert.deepEqual(seen(built(drawn).design, ID), before.front, `${name}: its front is what it was`);
    for (const [what, { design }] of [['drawn', built(drawn)], ['to the right', front]]) assert.ok(paint(seen(design, ID, 'side')) * 2 > paint(before.side), `${name}, ${what}: ${paint(seen(design, ID, 'side'))} of ${paint(before.side)}`);
    if (JSON.stringify(front.design.body.side.art) === JSON.stringify(front.design.body.art)) { assert.deepEqual(seen(front.design, ID, 'side'), before.front, `${name}: it is its front now`); right++; }
    assert.deepEqual(everything(built(change.setSide(drawn, { from: 'front' })).design, ID), before, `${name}: and back`);
  }
  assert.ok(right > 1, `${right} look to the right`);
});

test('one stroke changes little: whatever was drawn before, its paint never goes all at once', () => {
  // A belly that grows row by row, on every one of them. In no step does a square beside the stroke change its color.
  // (On the dachshund one so wide is another color for all of its body.)
  for (const [name, source] of FIVE) if (name !== 'dachshund') {
    const start = withSkin(source, striped), [c0, r0, c1, r1] = boxOf(start.front.art), history = [start];
    for (let r = r0 + 2; r < r1 - 1; r++) history.push(change.paint(history.at(-1), 'front', area(c0 + 2, r, c1 - 2, r).filter(([c]) => start.front.art[r][c] !== '.'), WHITE));
    const grids = history.map(source => { const { design } = built(source); return [design.body.art, seen(design, ID)]; });
    for (let i = 1; i < grids.length; i++) {
      const [[was, before], [now, after]] = [grids[i - 1], grids[i]];
      if (was.length !== now.length) continue;
      now.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === was[r][c]) assert.equal(after[r][c], before[r][c], `${name}, row ${i}: ${c}, ${r}`); }));
    }
  }
});

// ---------- which rule holds ----------

test('one of ours keeps to its own rule, with the very same drawing and skin: only what somebody made does this', () => {
  const [, source] = FIVE[0], start = withSkin(source, striped), [c0, r0, c1, r1] = boxOf(start.front.art), next = change.paint(start, 'front', area(c0 + 3, r0 + 2, c1 - 3, r1 - 2), WHITE);
  const { body } = bare(next), [skin] = start.skins, drawingsOf = design => Object.keys(fitSkin(skin, design).skin.ink.drawings);
  assert.deepEqual(drawingsOf({ id: 'bit', body }), [], 'more than a fifth of its front is another one: plain');
  for (const design of [{ id: MADE, body }, { body }]) assert.deepEqual(drawingsOf(design).slice(0, 2), ['front', 'side']);
  assert.deepEqual(fitSkin(skin, { id: MADE, body }), fitSkin(skin, { body }), 'built, saved or on screen');
});

test('another companion altogether: the skin waits, with its note', () => {
  const [, lamp] = FIVE[4], source = change.addSkin(lamp, withSkin(small(), striped).skins[0]), { design, note } = built(source);
  assert.deepEqual([Object.hasOwn(design.skins ?? {}, ID), note.why], [false, 'another']);
  assert.equal(source.skins.length, 1);
});

// ---------- drawings that show quickly one after the other ----------

const STEP = ['..HHHHHH..', '..HEHHEH..', '..HHMMHH..', '..BBBBBB..', '.ABBWWBBA.', '.ABBWWBBA.', '..BBBBBB..', '..F....F..'], swap = (rows, r, row) => rows.map((old, i) => (i === r ? row : old));
const PALETTE = { H: '#a03020', E: '#101010', M: '#701818', B: '#3060a0', A: '#305090', W: '#f0f0f0', F: '#303030', G: '#40a040' };
const idling = (steps, id = MADE) => ({ id, name: 'Pebble', colors: {}, body: { kind: 'art', palette: PALETTE, main: 'B', eyes: { style: 'none', at: [] }, art: steps[0], variants: Object.fromEntries(steps.slice(1).map((art, i) => [`step${i}`, { art }])),
  cycle: { variants: ['', ...steps.slice(1).map((_, i) => `step${i}`)], every: 200 }, side: { art: steps[0], eyes: [] } } });
const steps = design => ['front', ...Object.keys(design.body.variants).map(look => `front.${look}`)];
const onSteps = (was, does) => { const it = openColoring(was, { id: ID, name: 'Sunset' }); does(it); return it.result(); };

test('the steps of its idle animation: none is plain between painted ones, however much one of them changed', () => {
  const moving = [STEP, swap(STEP, 1, '..HMHHMH..'), swap(STEP, 2, '..HMMMMH..')], skin = onSteps(idling(moving), it => { for (const key of steps(idling(moving))) it.paint(key, area(2, 3, 7, 3), PINK); it.paint('front', area(2, 6, 7, 6), GOLD); });
  // Half of one step in other letters, of another nearly all; and one that was put in between.
  const belly = rows => rows.map((row, r) => (r > 3 && r < 7 ? row.replace(/[AB]/g, 'G') : row)), hardly = rows => rows.map((row, r) => (r === 3 || r === 7 ? row : [...row].map((ch, c) => (ch === '.' ? '.' : 'EMAWF'[(3 * c + 5 * r) % 5])).join('')));
  for (const [what, now] of Object.entries({ half: [moving[0], belly(moving[1]), moving[2]], 'nearly all': [moving[0], hardly(moving[1]), moving[2]], 'the first': [belly(moving[0]), moving[1], moving[2]], 'one more': [...moving, swap(moving[1], 0, '..HHEEHH..')] })) {
    const design = idling(now), { skin: fitted } = fitSkin(skin, design), worn = { ...design, skins: { [ID]: fitted } };
    for (const key of steps(design)) {
      assert.ok(fitted.ink.drawings[key], `${what}: ${key} has a grid`);
      const rows = design.body.variants[key.slice(6)]?.art ?? design.body.art, grid = rows.map((row, r) => [...row].map((_, c) => squareColor({ design: worn, look: lookFor(worn, ID) }, key, c, r, 0)));
      assert.deepEqual(grid[3].slice(2, 8), Array(6).fill(PINK), `${what}: ${key} has its stripe`);
    }
    // One of ours is plain in all of them then, or painted in all.
    const ours = Object.keys(fitSkin(skin, idling(now, 'bit')).skin.ink.drawings).filter(key => key.startsWith('front'));
    assert.ok([0, now.length].includes(ours.length), what);
  }
  // A step that is another drawing altogether has it in the same places, from edge to edge.
  const other = Array.from({ length: 8 }, (_, r) => (r < 5 ? '....' : 'GGGG').padStart(10, '.')), { skin: { ink: far } } = fitSkin(onSteps(idling(moving), it => { for (const key of steps(idling(moving))) it.paint(key, area(0, 3, 9, 7), PINK); }), idling([moving[0], other, moving[2]]));
  assert.ok(/[^.]/.test(far.drawings['front.step0'].join('')), 'painted like the others');
  // The same done to all of them: the same squares keep their paint in all of them.
  const { skin: { ink } } = fitSkin(skin, idling(moving.map(belly))), stripes = steps(idling(moving)).map(key => ink.drawings[key].map((row, r) => (r === 3 ? row : '')).join(''));
  assert.deepEqual(new Set(stripes).size, 1);
});

test('one that somebody left plain stays plain, and so do those that show with it', () => {
  const moving = [STEP, swap(STEP, 1, '..HMHHMH..')], was = idling(moving), skin = onSteps(was, it => it.paint('front', area(2, 3, 7, 3), PINK)), plain = { ...skin, drawings: { ...skin.drawings, front: { on: STEP, plain: true }, 'front.step0': { on: moving[1], plain: true } } };
  const now = idling(moving.map(rows => swap(rows, 5, '.AGGGGGGA.')));
  assert.deepEqual(Object.keys(fitSkin(skin, now).skin.ink.drawings).filter(key => key.startsWith('front')), ['front', 'front.step0']);
  const one = { ...plain, drawings: { ...plain.drawings, front: skin.drawings.front } };
  for (const left of [plain, one]) assert.deepEqual(Object.keys(fitSkin(left, now).skin.ink.drawings).filter(key => key.startsWith('front')), []);
});

// ---------- opened again ----------

const STROKES = {
  belly: s => { const [c0, r0, c1, r1] = boxOf(s.front.art); return change.paint(s, 'front', area(c0 + 2, r0 + 2, c1 - 2, r1 - 2).filter(([c, r]) => s.front.art[r][c] !== '.'), WHITE); },
  erased: s => { const [c0, r0, c1] = boxOf(s.front.art); return change.paint(s, 'front', area(c0, r0, c1, r0), null); },
  fill: s => { const [c0, r0, c1, r1] = boxOf(s.front.art); return change.fill(s, 'front', [(c0 + c1) >> 1, (r0 + r1) >> 1], '#40c061'); },
  merged: s => { const [a, b] = Object.keys(s.colors); return b ? change.mergeColors(s, b, a) : s; },
  shifted: s => change.shift(s, 'front', 1, -1), taller: s => change.resize(s, 'front', { top: 2 }),
  flipped: s => change.flip(s, 'front', boxOf(s.front.art)), moved: s => { const [c0, r0, c1] = boxOf(s.front.art); return change.move(s, 'front', [c0, r0, c1, r0 + 2], 0, 2); },
  noLegs: s => change.setKind(s, 'noLegs'), floats: s => change.setKind(s, 'floats', 3), legs: s => change.setKind(s, 'legs'),
  armsGone: s => change.setPart(s, 'front', 'arms', NONE), armsAdded: s => change.setPart(s, 'front', 'arms', { how: 'added', style: 'block', row: s.front.art.length >> 1, color: '#806040', width: 2, length: 4 }), legsGone: s => change.setPart(s, 'front', 'legs', NONE),
  sideDrawn: s => change.setSide(s, { from: 'drawn' }), sidePlain: s => change.setSide(s, { from: 'plain' }), right: s => change.setFacing(s, true),
};

test('what is worn, what a skin is opened with and what is saved from it are the same, after every kind of change', () => {
  const sources = [...FIVE, ...Array.from({ length: RUNS }, (_, i) => [`any ${SEED + i}`, i % 2 ? anySource(SEED + i) : anyWalker(SEED + i)])];
  let opened = 0;
  for (const [n, [name, source]] of sources.entries()) {
    const kept = coloredFor(source, n + 1, { id: ID, share: 0.6 }), start = kept && change.addSkin(source, kept);
    if (!start || start === source) continue;
    for (const [what, does] of Object.entries(STROKES).filter((_, i) => n < FIVE.length || (i + n) % 5 === 0)) {
      const next = changed(start, does), got = next !== start && build(next, { name: 'Pebble' }), design = got?.design;
      if (!design || !Object.hasOwn(design.skins, ID)) continue;
      const about = `${name}, ${what}`, { skins, ...plain } = design, worn = everything(design, ID), again = openColoring({ id: MADE, ...plain }, { skin: kept }), look = skin => everything({ ...plain, skins: { [ID]: skin } }, ID);
      opened++;
      assert.equal(again.another, false, about);
      assert.deepEqual(look(again.worn()), worn, `${about}: opened`);
      assert.equal(again.result(), kept, `${about}: nothing was colored, so it's what it was`);
      // One square colored, on the drawing that has most of them. Only that one is another one, and it's so once it's saved, too.
      const on = plain.body.art, [c0, r0] = [on.findIndex(row => /[^.]/.test(row))].map(r => [on[r].search(/[^.]/), r])[0];
      again.paint('front', [[c0, r0]], '#010203');
      const now = look(again.worn()), result = again.result();
      now.front[r0][c0] = worn.front[r0][c0];
      if (!isFollowed(now, worn)) assert.deepEqual(now.front, worn.front, `${about}: one square more`);
      assert.deepEqual(look(fitSkin(result, plain).skin), look(again.worn()), `${about}: saved`);
      const file = change.replaceSkin(next, result);
      if (file !== next) assert.deepEqual(everything(built(file).design, ID), look(again.worn()), `${about}: in its source`);
    }
  }
  assert.ok(opened > sources.length, `${opened} opened`);
});
// (The plain color of a letter is what most of its squares have: one square more can be what makes it another.)
const isFollowed = (now, was) => now.front.flat().filter((color, i) => color !== was.front.flat()[i]).length > 0 && new Set(now.front.flat().filter((color, i) => color !== was.front.flat()[i])).size === 1;

test('opened again it says which paint has no place any more: that of a leg that is gone, not that of one in the body', () => {
  const start = withSkin(small(), striped), [skin] = start.skins, open = source => { const { skins, ...design } = build(source, { name: 'Pebble' }).design; return openColoring(design, { skin }); };
  assert.deepEqual(open(start).lost, []);
  assert.deepEqual(open(change.setPart(start, 'front', 'legs', NONE)).lost, []);
  const gone = open(change.setPart(change.paint(start, 'front', allOf(SMALL, 'D'), null), 'front', 'legs', NONE)).lost;
  assert.ok(gone.length > 0 && gone.every(key => key.startsWith('leg')), gone.join(' '));
});

// ---------- how much is looked for ----------

test('a file from somebody that asks for as much as it can: it opens soon, and always looks the same', () => {
  const full = hopeless(4, 160), started = performance.now(), { design } = build(full, { name: 'Pebble' }), took = performance.now() - started;
  assert.ok(limbDrawings(design.body).length >= 40 && full.skins.every(({ drawings }) => Object.keys(drawings).length === 160) && hasRoom(full, 'Pebble'), 'it is a file that can be');
  assert.equal(Object.keys(design.skins).length, 4);
  // (Without a limit it takes more than six seconds where this takes a third of one.)
  assert.ok(took < 2500, `${took.toFixed(0)} ms`);
  // The limit counts squares and no time, so nothing depends on what was looked for before.
  const worn = skins => skins.map(skin => [skin.id, JSON.stringify(fitSkin(skin, { body: design.body }).skin)]);
  assert.deepEqual(new Map(worn(full.skins.toReversed())), new Map(worn(full.skins)));
});

test('the largest drawings with many colors are within that limit: turned around, with strokes on them since', () => {
  const { front, side } = crowded(), start = withSkin(drawing(front.art, { colors: crowded().colors, side: { from: 'drawn', art: side.art } }), striped), before = everything(built(start).design, ID), all = [0, 0, 47, 47], strokes = area(20, 9, 23, 9);
  assert.deepEqual([before.front.length, before.front[0].length], [48, 48]);
  const next = ['front', 'side'].reduce((s, view) => change.paint(change.flip(s, view, all), view, strokes, TEAL), start), after = everything(built(next).design, ID);
  for (const [view, art] of [['front', front.art], ['side', side.art]]) {
    const [c0, r0] = boxOf(art);                                         // (empty edges are cut off, as many on both sides here)
    assert.deepEqual(after[view], across(before[view]).map((row, r) => row.map((one, c) => (strokes.some(([x, y]) => x === c + c0 && y === r + r0) ? TEAL : one))), view);
  }
  // With a side that is made from the front, painted another way there: the front turned around looks like that side as well.
  for (const [w, h] of [[46, 42], [46, 46], [48, 48]]) {
    const whole = [0, 0, w - 1, h - 1], one = withSkin(change.setSide(crowded(w, h), { from: 'front' }), it => { const { on } = it.drawings().find(({ key }) => key === 'front'); it.paint('front', area(0, 0, (on[0].length >> 1) - 1, on.length - 1), PINK); });
    const was = built(one).design, now = built(change.paint(change.flip(one, 'front', whole), 'front', [[w >> 1, 12]], TEAL)).design, [a, b] = [across(seen(was, ID)), seen(now, ID)];
    const wrong = a.flatMap((row, r) => row.filter((color, c) => color !== b[r][c])).length;
    assert.ok(wrong <= 1, `${w} x ${h}: ${wrong} squares have another color`);
  }
});

// ---------- where each square is now ----------

const HERE = -1;
const placesOf = (on, rows) => { const { places } = whereNow(on, rows), w = on[0].length; return rows.map((row, r) => Array.from(row, (ch, c) => { const place = places[r * row.length + c]; return place < 0 ? null : [place % w, Math.floor(place / w)]; })); };

test('every square of the same drawing is where it was, and none is two', () => {
  const random = randomFrom(seedOf('squares')), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  for (let i = 0; i < 60; i++) {
    const w = whole(3, 14), h = whole(3, 14), make = () => Array.from({ length: h }, () => Array.from({ length: w }, () => (random() < 0.15 ? '.' : 'ABC'[whole(0, 2)])).join('')), on = make(), rows = i % 3 ? on.map(row => [...row].map(ch => (random() < 0.2 ? 'ABCD.'[whole(0, 4)] : ch)).join('')) : make();
    if (!/[^.]/.test(on.join('')) || !/[^.]/.test(rows.join(''))) continue;
    assert.ok(placesOf(on, on).every((row, r) => row.every((at, c) => (on[r][c] === '.' ? at === null : at[0] === c && at[1] === r))));
    const { places, like } = whereNow(on, rows), found = [...places].filter(place => place > HERE);
    assert.equal(new Set(found).size, found.length, 'no square is two');
    assert.ok(found.every(place => on.join('')[place] !== '.') && [...places].every((place, at) => place < 0 || rows.join('')[at] !== '.'));
    assert.ok(like >= 0 && like <= 1);
  }
});

test('a row less or more, and a part that was moved: what stayed is where it was, and what was moved went along', () => {
  const on = ['AAAAAA', 'AAAAAA', 'AABAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA'], at = (rows, dx, dy, of = on) => placesOf(of, rows).map((row, r) => row.map((place, c) => (rows[r][c] === '.' ? null : place && place[0] === c + dx && place[1] === r + dy)));
  const all = (h, w, is) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => is(c, r)));
  assert.deepEqual(at(on.slice(1), 0, 1), all(5, 6, () => true), 'the first row erased');
  assert.deepEqual(at(on.slice(0, 5), 0, 0), all(5, 6, () => true), 'the last one');
  assert.deepEqual(at(['AAAAAA', ...on], 0, -1), all(7, 6, (c, r) => (r === 0 ? null : true)), 'one more on top');
  // An arm, four rows further down.
  const arm = down => Array.from({ length: 9 }, (_, r) => `${['CC', 'CD', 'DC', 'DD'][r - 1 - down] ?? '..'}${[2, 3, 7].includes(r) ? 'ABBA' : 'AAAA'}`), moved = at(arm(4), 0, -4, arm(0)), stayed = at(arm(4), 0, 0, arm(0));
  assert.deepEqual([5, 6, 7, 8].map(r => moved[r].slice(0, 2)), Array(4).fill([true, true]));
  assert.ok(stayed.every(row => row.slice(2).every(Boolean)));
});

test('an area in another color is that area still, a color painted over a part of one is new', () => {
  const on = ['AAAAAAAA', 'AAABAAAA', 'AAAAAABA', 'AAAAAAAA', 'CCCCCCCC'], all = (rows, letter) => placesOf(on, rows).flatMap((row, r) => row.filter((at, c) => rows[r][c] === letter));
  const filled = on.map(row => row.replaceAll('A', 'D'));
  assert.equal(all(filled, 'D').filter(Boolean).length, 30);
  assert.equal(all(on.map(row => row.replaceAll('A', 'C')), 'C').filter(Boolean).length, 38, 'also in the color of what is beside it');
  // The same with some strokes on it since.
  const since = filled.map((row, r) => (r === 3 ? 'DDEEEDDD' : row));
  assert.deepEqual([all(since, 'D').filter(Boolean).length, all(since, 'E').filter(Boolean).length], [27, 0]);
  // A belly over most of it, with the spot that was there under it. The spot is no belly.
  const belly = ['AAAAAAAA', 'ADDDDDDA', 'ADDDDDDA', 'AAAAAAAA', 'CCCCCCCC'], places = placesOf(on, belly);
  assert.ok(places.every((row, r) => row.every((at, c) => (belly[r][c] === 'D' ? at === null : at[0] === c && at[1] === r))));
});

test('a body in one color that is wider on both sides now is in the middle', () => {
  const body = Array(6).fill('BBBBBB'), wider = Array(6).fill('BBBBBBBB');
  assert.deepEqual(placesOf(body, wider)[3], [null, [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], null]);
  // Two more on each side, and one on one side only: that one can't be told, and it's on the right.
  assert.deepEqual(placesOf(body, body.map(row => `BB${row}BB`))[0], [null, null, [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], null, null]);
  assert.deepEqual(placesOf(body, body.map(row => `${row}B`))[0], [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], null]);
});

test('a cap of twelve rows in the colors of the body put on top: every square of the body is still its own', () => {
  const on = Array.from({ length: 30 }, (_, r) => Array.from({ length: 20 }, (_, c) => 'BBD'[(Math.floor(c / 3) + Math.floor(r / 4)) % 3]).join('')), cap = Array.from({ length: 12 }, (_, r) => 'BBD'[Math.floor(r / 4) % 3].repeat(20)), places = placesOf(on, [...cap, ...on]);
  assert.deepEqual(places.slice(12), on.map((row, r) => [...row].map((_, c) => [c, r])));
  assert.ok(places.slice(0, 12).flat().every(place => place === null), 'and none of it is on the cap');
});

test('the largest drawing, all of it: found in time', () => {
  const [one, two] = [0, 1].map(n => build(crowded(48, 48, n ? 'BDKWPGLA' : 'ALGPWKDB')).design.body.art), noise = seed => { const random = randomFrom(seedOf(seed)); return Array.from({ length: 48 }, () => Array.from({ length: 48 }, () => 'ABCDEFGH'[Math.floor(random() * 8)]).join('')); };
  for (const [on, rows] of [[one, two], [noise('a'), noise('b')], [Array(48).fill('A'.repeat(48)), Array(48).fill('AB'.repeat(24))]]) {
    let least = Infinity;
    for (let i = 0; i < 3; i++) { const row = `${'.'.repeat(i)}${rows[0].slice(i)}`, t = performance.now(); whereNow(on, [row, ...rows.slice(1)]); least = Math.min(least, performance.now() - t); }
    assert.ok(least < 150, `${least.toFixed(0)} ms`);
  }
});
