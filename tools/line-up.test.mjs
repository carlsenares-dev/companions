// How large the companions of the menu's big picture stand there, and where (ui/menu/line-up.js, maker/scene-world.js).
//   node --test tools/line-up.test.mjs
import { design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chutePixels } from '../engine/props.js';
import { lookFor } from '../engine/skins.js';
import { bodyOf, hangsAt, lineUp, sizeAlone } from '../ui/menu/line-up.js';
import { SCENES, layOut, sizeIn } from '../maker/scene-world.js';

const some = (count, one = {}) => Array.from({ length: count }, (_, i) => ({ id: `c${i}`, left: 9, right: 9, up: 20, more: 0, ...one }));
const VIEW = { width: 866, floor: 280, size: 5 };
// Each one's box in the picture, by its place.
function boxes(all, { size, rows, slots }, { width, floor }) {
  return all.map(one => {
    const { at, row } = slots.get(one.id), s = Math.max(Math.min(size, 2), size + one.more), y = row ? rows[row - 1] : floor;
    return { l: at * width - one.left * s, r: at * width + one.right * s, t: y - one.up * s, b: y, row };
  });
}
const apart = all => all.every((a, i) => all.every((b, k) => i === k || a.r <= b.l + 0.01 || b.r <= a.l + 0.01 || a.b <= b.t + 0.01 || b.b <= a.t + 0.01));

test('beside each other they have the size of the screen for as long as they fit, else the largest that does', () => {
  for (const size of [2, 3, 4, 5, 6, 8]) assert.equal(lineUp(some(3), { ...VIEW, size }).size, size);
  assert.equal(lineUp(some(1), { ...VIEW, size: 8, floor: 100 }).size, 4, 'no larger than the picture is high');
  const seven = lineUp(some(7), { ...VIEW, size: 8 });
  assert.deepEqual([seven.size, seven.rows], [6, []]);
});

test('they stand in the order they came in, in the picture, and nobody covers another', () => {
  for (const count of [1, 2, 5, 9, 15, 24, 40]) for (const width of [586, 866, 1200]) for (const size of [2, 5, 8]) {
    const view = { ...VIEW, width, size }, all = some(count).map((one, i) => ({ ...one, left: 6 + i % 5, right: 7 + i % 4, up: 14 + i % 11, more: i % 7 === 3 ? 1 : 0 })), line = lineUp(all, view), where = boxes(all, line, view), about = `${count} in ${width}, size ${size}`;
    assert.equal(line.slots.size, count, about);
    assert.ok(where.every(({ l, r, t }) => l >= -0.01 && r <= width + 0.01 && t >= -8), about);
    assert.ok(apart(where), about);
    // (From left to right and from the top row down.)
    const read = where.map(({ l, row }, i) => ({ l, row, i })).sort((a, b) => b.row - a.row || a.l - b.l).map(({ i }) => i);
    assert.deepEqual(read, all.map((_, i) => i), about);
  }
});

test('one row that would make them tiny becomes two, about as wide as each other', () => {
  const { size, rows, slots } = lineUp(some(20), VIEW), inRow = row => [...slots.values()].filter(slot => slot.row === row).length;
  assert.ok(size > 2, `size ${size}`);
  assert.equal(rows.length, 1);
  assert.ok(Math.abs(inRow(0) - inRow(1)) <= 1);
});

test('half a size is seen where the screen has the pixels for it, and nowhere else', () => {
  assert.equal(lineUp(some(3), { ...VIEW, size: 2.5, by: 2 }).size, 2.5);
  assert.equal(lineUp(some(3), { ...VIEW, size: 3.5, by: 1 }).size, 3);
  assert.equal(lineUp(some(3), { ...VIEW, size: 7.5, by: 2 }).size, 7);
});

test('more than there is room for: all are there, at the smallest size, and inside', () => {
  const all = some(200), line = lineUp(all, VIEW), where = boxes(all, line, VIEW);
  assert.deepEqual([line.size, line.slots.size], [2, 200]);
  assert.ok(where.every(({ l, r, t }) => l >= -0.01 && r <= VIEW.width + 0.01 && t >= -8));
});

test('one that is larger than the others on the screen is here, too, and takes its room', () => {
  const all = some(3).map((one, i) => ({ ...one, more: i === 1 ? 2 : 0 })), line = lineUp(all, { ...VIEW, size: 4 }), [a, b] = boxes(all, line, VIEW);
  assert.deepEqual([line.size, b.b - b.t, a.b - a.t], [4, 6 * 20, 4 * 20]);
});

test('alone it fills the picture, and a hat doesn\'t make it smaller', () => {
  const view = { width: 866, floor: 266, unit: 1, dpr: 2 }, bare = sizeAlone({ up: 14, side: 8, bare: 14 }, view);
  assert.equal(bare, 11);
  const small = { ...view, floor: 150 };
  assert.equal(sizeAlone({ up: 20, side: 8, bare: 14 }, small), sizeAlone({ up: 14, side: 8, bare: 14 }, small));
  assert.ok(sizeAlone({ up: 14, side: 8, bare: 14 }, view, true) < bare, 'under its parachute there is less room');
});

test('under its parachute all of that is in the picture, as it swings, also over a tall hat', () => {
  const rows = -Math.min(...chutePixels(1, 0, [-8, 9], [8, 9]).canopy.map(([, row]) => row));
  for (const [width, floor] of [[866, 266], [560, 195], [300, 120]]) for (const up of [9, 14, 28]) {
    const s = sizeAlone({ up, side: 8, bare: up }, { width, floor, unit: 1, dpr: 2 }, true), y = hangsAt(up, floor, s);
    assert.ok(y - (up + rows) * s >= s && floor - y >= s, `${up} high in ${width} x ${floor}: from ${y - (up + rows) * s} to ${floor - y} over the floor`);
  }
});

test('a screen with a broken number of pixels: whole ones of its own, and about as large', () => {
  const body = { up: 20, side: 10, bare: 20 }, plain = sizeIn('wide', { width: 866, floor: 266, unit: 1, dpr: 1 }, body), fine = sizeIn('wide', { width: 866 * 1.5, floor: 266 * 1.5, unit: 1.5, dpr: 1 }, body);
  assert.ok(Number.isInteger(fine));
  assert.ok(Math.abs(fine / 1.5 - plain) <= 1, `${fine / 1.5} and ${plain}`);
});

test('in every scene the floor is there, and what one can stand on is inside the picture, in small ones too', () => {
  for (const scene of SCENES) for (const [width, floor] of [[866, 266], [586, 186], [300, 120]]) {
    const view = { width, floor, unit: 1, dpr: 1 }, S = scene === 'line' ? 4 : sizeIn(scene, view, { up: 20, side: 9, bare: 20 }), { world } = layOut(scene, view, S, { rows: scene === 'line' ? [floor / 2] : [], beam: scene === 'wide' });
    const about = `${scene} in ${width} x ${floor}`;
    assert.ok(world.floor.y === floor && world.floor.x2 - world.floor.x1 > 20 * S, about);
    for (const { x1, x2, y } of world.surfaces) assert.ok(x1 >= 0 && x2 <= width && x1 < x2 && y < floor && y > 0, about);
  }
  const { world } = layOut('wide', { width: 866, floor: 266, unit: 1 }, 5);
  assert.deepEqual([world.undersides, world.surfaces.map(({ id }) => id)], [[], ['tall', 'low', 'low:text']], 'the beam is only there when a move needs it');
});

test('how much room one takes goes by what it wears, and is worked out once', () => {
  const bit = design('bit'), look = lookFor(bit), bare = bodyOf(bit, look, { head: 'none', body: 'none' }), crowned = bodyOf(bit, look, { head: 'crown', body: 'none' });
  assert.ok(crowned.up > bare.up && bare.left > 0 && bare.right > 0);
  assert.equal(bodyOf(bit, look, { head: 'none', body: 'none' }), bare);
});
