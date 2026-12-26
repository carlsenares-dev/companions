import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCompanion } from '../engine/rig.js';

// ARMS_RUNS=20000 gives a longer run. Each example has its own reproducible seed.
const runs = Number(process.env.ARMS_RUNS ?? 160);
const palette = { B: '#808080', a: '#fa9660', b: '#c51e20', c: '#5eafda', d: '#557dc2',
  e: '#beefa0', f: '#68a840' };

function example(seed) {
  let state = Math.imul(seed + 1, 0x9e3779b9);
  function integer(min, max) {
    state = Math.imul(1664525, state) + 1013904223 >>> 0;
    return min + Math.floor(state / 0x100000000 * (max - min + 1));
  }
  const rectangle = (ink, painted = true) => {
    const width = integer(1, 3) * 2 - 1, length = integer(1, 5);
    const rows = Array.from({ length }, (_, y) => Array.from({ length: width }, (_, x) =>
      x === 0 && y === 0 ? ink[0] : ink[integer(0, 2)]).join(''));
    return { row: integer(0, 4), at: -integer(0, 2), width, length, sleeve: integer(0, length),
      ...(painted && { rows }) };
  };
  const bw = integer(2, 5) * 2, bh = integer(5, 9);
  const only = [null, null, null, 'left', 'right'][integer(0, 4)];
  const painted = integer(0, 2) !== 0;
  const left = rectangle('ab.', painted), right = only ? null : rectangle('cd.', painted);
  const side = integer(0, 2) === 0 ? rectangle('ef.') : null;
  const sideCol = integer(0, Math.max(0, bw - Math.max(left.width, side?.width ?? 1)));
  // Keep the profile shoulder on its drawing. The hand-worked cases exercise
  // a joint displaced past the edge of a profile.
  const rowDifference = (right?.row ?? left.row) - left.row;
  const armRow = integer(Math.max(0, -rowDifference), Math.min(4, bh - 1 - rowDifference));
  const art = Array(bh).fill('B'.repeat(bw));
  const { rows, ...base } = left;
  const arm = { style: 'block', ...base, color: '#b02020', hand: '#ec8080', ...(rows && { art: rows }) };
  if (only) arm.only = only;
  if (right) {
    const { rows, ...geometry } = right;
    arm.right = { ...geometry, color: '#197b36', hand: '#8fdc7c' };
    if (rows) arm.artR = rows;
  }
  if (side) {
    const { rows, ...geometry } = side;
    arm.side = geometry;
    arm.sideArt = rows;
  }
  const design = { body: { kind: 'art', art, palette, arms: arm, eyes: { style: 'none', at: [] },
    legs: { style: 'none', length: 0 }, side: { art, armCol: sideCol, armRow } } };
  return { design, bw, bh, only, left, right, side, sideCol, armRow };
}

// Draw each unturned rectangle on graph paper. Column zero of the texture is the
// inner edge on the front, and the left edge in the right-facing profile.
function atRest({ bw, bh, only, left, right, side, sideCol, armRow }, { view, face, armL, armR }) {
  const cells = [];
  function rectangle(arm, shoulder, row, column, suffix = '') {
    for (let dy = 0; dy < arm.length; dy++) for (let dx = 0; dx < arm.width; dx++) {
      const letter = arm.rows?.[dy][dx];
      if (letter === '.') continue;
      const color = letter ?? ((dy < arm.sleeve ? 'arms' : 'hands') + suffix);
      cells.push([column(shoulder, dx), row - bh + dy, '@' + color]);
    }
  }

  if (view === 'side') {
    if (armR === 'none') return cells;
    const separateRight = face < 0 && right;
    const visible = side || separateRight || left;
    const center = -bw / 2 + sideCol + (left.width - 1) / 2;
    const start = side ? -bw / 2 + sideCol : center - (visible.width - 1) / 2;
    const row = side ? side.row : armRow + visible.row - left.row;
    rectangle(visible, start, row, (x, dx) => face > 0 ? x + dx : -1 - x - dx,
      !side && separateRight ? 'R' : '');
  } else {
    const moving = pose => pose !== 'none';
    if (only !== 'right' && moving(armL)) rectangle(left, -bw / 2 - 1 + left.at, left.row, (x, dx) => x - dx);
    if (only !== 'left' && moving(armR)) {
      const visible = right || left;
      rectangle(visible, bw / 2 - visible.at, visible.row, (x, dx) => x + dx, right ? 'R' : '');
    }
  }
  return cells;
}

test('Seeded arm designs match hand-placed rectangles in front and both profiles', () => {
  assert.ok(Number.isSafeInteger(runs) && runs >= 1, 'ARMS_RUNS must be a positive integer');
  for (let seed = 0; seed < runs; seed++) {
    const drawing = example(seed);
    for (const [view, face] of [['front', 1], ['front', -1], ['side', 1], ['side', -1]]) {
      for (const [armL, armR] of [['side', 'side'], ['down', 'down'], ['none', 'side'], ['side', 'none']]) {
        const pose = { view, face, bw: drawing.bw, bh: drawing.bh, leg: 0, legs: 'stand', armL, armR };
        const { px } = buildCompanion(drawing.design, pose, 0);
        const actual = px.filter(([, , tag]) => tag !== '@B').map(cell => cell.join(',')).sort();
        const expected = atRest(drawing, pose).map(cell => cell.join(',')).sort();
        assert.deepEqual(actual, expected,
          'seed ' + seed + ' ' + JSON.stringify(pose) + ' arms ' + JSON.stringify(drawing.design.body.arms));
      }
    }
  }
});
