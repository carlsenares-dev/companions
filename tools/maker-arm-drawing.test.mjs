import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { armsKind } from '../engine/arms.js';
import { cleanDesign, NAMES } from '../engine/design-check.js';
import { readMade, writeMade } from '../engine/made-file.js';
import { colorOf } from '../engine/pixels.js';
import { cleanSource } from '../engine/made-source.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { armsIn } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const colors = {
  B: '#54738a', L: '#c25442', H: '#e5a331', R: '#4e9a43', S: '#8b60b1',
  E: '#20202b', F: '#b28950', T: '#569fb1',
};

// A plain B rectangle anchors the picture. The other rectangles are the painter's marks.
function front(arms, { left = 6, top = 2, width = 4, height = 7, ...options } = {}) {
  const grid = Array.from({ length: 16 }, () => Array(24).fill('.'));
  for (let r = top; r < top + height; r++) {
    for (let c = left; c < left + width; c++) grid[r][c] = 'B';
  }
  const boxes = arms.map(([c, r, rows]) => {
    rows.forEach((row, y) => [...row].forEach((ch, x) => { grid[r + y][c + x] = ch; }));
    return [c, r, c + rows[0].length - 1, r + rows.length - 1];
  });
  return drawing(grid.map(row => row.join('')), { colors, arms: marked(...boxes), ...options });
}

const cases = {
  'arms with different heights, widths, lengths, distances and sleeve drawings': front([
    [4, 4, ['L', 'H', 'L']],
    [11, 8, ['RRSRR', 'RS.SR', 'RSSRR', 'SSRRR', 'RRRSS', 'SSSSS', 'RRSRS', 'SRSRS']],
  ]),
  'an arm below the body': front([[5, 6, ['L', 'H']]], { height: 3 }),
  'an arm above the body': front([[5, 0, ['L', 'H']]]),
  'a left arm alone': front([[4, 4, ['LH', '.L', 'HL']]]),
  'a right arm alone': front([[10, 4, ['RS', 'R.', 'SS']]]),
  'thin arms with different rows, distances and colors': front([[3, 4, ['LL']], [10, 6, ['RR']]]),
  'a thin left arm alone': front([[4, 4, ['LL']]]),
  'a thin right arm alone': front([[10, 4, ['RR']]]),
  'arms painted pointing sideways': front([[3, 4, ['HLL', 'L.H']], [10, 6, ['RRRS', 'SR.R', 'SSRR']]]),
};

function built(source, name = 'Pixel drawing') {
  const result = build(source, { name });
  assert.ok(result.design, JSON.stringify(result.problem));
  return result;
}

const rest = { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', pace: 0, outfit: { head: 'none', body: 'none' } };
const hex = (look, tag, c, r) => colorOf(tag, c, r, 0, look).toLowerCase();
function atRest(design, view = 'front', face = 1) {
  const shape = shapesOf(design)[view === 'front' ? 'normal' : 'side'];
  return buildCompanion(design, { ...rest, ...shape, view, face }, 0);
}

function painted(art, palette) {
  return art.flatMap((row, r) => [...row].flatMap((ch, c) => ch === '.' ? [] : [[c, r, palette[ch].toLowerCase()]]));
}

function squareMap(pixels) {
  const cells = new Map();
  for (const [c, r, color] of pixels) cells.set(`${c},${r}`, color);
  return cells;
}

function assertPicture(design, source, view = 'front', face = 1) {
  const look = lookFor(design), { px } = atRest(design, view, face);
  const measured = px.map(([c, r, tag]) => [c, r, hex(look, tag, c, r)]);
  const expected = painted(source[view].art, source.colors).map(([c, r, color]) => [c * face, r, color]);
  // The rig uses a ground-relative origin. Align by the unchanged body color so a displaced arm cannot move the origin.
  const anchor = cells => {
    const body = cells.filter(([, , color]) => color === colors.B);
    assert.ok(body.length, 'the body must still be visible');
    return [Math.min(...body.map(([c]) => c)), Math.min(...body.map(([, r]) => r))];
  };
  const relative = cells => {
    const [left, top] = anchor(cells);
    return squareMap(cells.map(([c, r, color]) => [c - left, r - top, color]));
  };
  const got = relative(measured), want = relative(expected);
  const keys = new Set([...want.keys(), ...got.keys()]);
  const differences = [...keys].filter(key => got.get(key) !== want.get(key));
  assert.deepEqual(differences.map(key => [key, want.get(key) ?? '.', got.get(key) ?? '.']), [],
    `${view}, facing ${face} (column and row relative to the body, painted color, built color)`);
}

function checkedInPoses(design) {
  const first = cleanDesign(design, { made: true });
  assert.deepEqual(first.notes.filter(({ path }) => path.startsWith('body.arms')), []);
  assert.deepEqual(first.design, design);
  assert.deepEqual(cleanDesign(first.design, { made: true }), { design, notes: [] });
  const look = lookFor(design);
  const arms = [...NAMES.arms, 'none', 0.37];
  const gestures = arms.flatMap(armL => arms.map(armR => [armL, armR]));
  for (const [size, shape] of Object.entries(shapesOf(design))) {
    const view = /^(side|lean)/.test(size) ? 'side' : 'front';
    for (const face of [-1, 1]) {
      for (const [armL, armR] of gestures) {
        const pose = { ...rest, ...shape, view, face, armL, armR };
        const label = `${size}, facing ${face}, arms ${armL} and ${armR}`;
        const { px, layers, hand } = buildCompanion(design, pose, 0);
        assert.ok(px.length && layers.length, label);
        for (const point of [hand.L, hand.R]) assert.ok(point?.every(Number.isFinite), label);
        for (const [c, r, tag] of px) {
          assert.ok(Number.isInteger(c) && Number.isInteger(r), label);
          assert.match(hex(look, tag, c, r), /^#[0-9a-f]{6,8}$/i, label);
        }
      }
    }
  }
}

for (const [name, source] of Object.entries(cases)) {
  test(`the painted front keeps ${name} square for square`, () => {
    const { design, notes } = built(source);
    assert.deepEqual(notes.filter(note => note.startsWith('arms-')), []);
    assertPicture(design, source);
  });
  test(`the rig draws ${name} from a clean design in each pose`, () => {
    checkedInPoses(built(source).design);
  });
}


test('single and thin painted arms are limbs that the pose can move', () => {
  for (const [name, kind, only] of [
    ['a left arm alone', 'block', 'left'],
    ['a right arm alone', 'block', 'right'],
    ['thin arms with different rows, distances and colors', 'stick', undefined],
    ['a thin left arm alone', 'stick', 'left'],
    ['a thin right arm alone', 'stick', 'right'],
  ]) {
    const { design } = built(cases[name]);
    assert.equal(armsKind(design.body), kind, name);
    assert.equal(design.body.arms.only, only, name);
    const neutral = atRest(design);
    const raised = buildCompanion(design, {
      ...rest, ...shapesOf(design).normal, view: 'front', face: 1, armL: 'up', armR: 'up',
    }, 0);
    assert.notDeepEqual(raised.hand, neutral.hand, name);
  }
});

test('arms painted sideways use the held-out pose at rest', () => {
  const { design } = built(cases['arms painted pointing sideways']);
  assert.equal(armsKind(design.body), 'block');
  assert.equal(design.body.arms.rest, 'hold');
  assert.equal(design.body.arms.right?.rest ?? design.body.arms.rest, 'hold');
});

test('new unequal and lone arms survive writing and reopening a companion', () => {
  for (const source of [Object.values(cases)[0], cases['a right arm alone'], cases['a thin left arm alone']]) {
    const { design } = built(source);
    const saved = { ...design, id: 'my-armpixels001', group: 'Yours' };
    const reopened = readMade(writeMade({ design: saved, source }), { source: true });
    assert.deepEqual(reopened, { design: saved, source });
    assert.deepEqual(built(reopened.source, reopened.design.name).design, design);
  }
});

test('a painted side arm has its own drawing and size for either facing', () => {
  const source = front([[4, 4, ['LH', 'LH', 'HH']]], {
    side: {
      art: ['......', '.BBBB.', '.BBRR.', '.BBSR.', '.BBRS.', '.BBSR.', '.BBBB.', '......'],
      arms: marked([3, 2, 4, 5]),
    },
  });
  const { design } = built(source);
  assert.equal(design.body.arms.only, 'left');
  assert.equal(design.body.arms.side?.length, 4);
  assertPicture(design, source, 'side', 1);
  assertPicture(design, source, 'side', -1);
  checkedInPoses(design);
});

test('the finder takes unequal protrusions on both sides', () => {
  const rows = ['..BBBB...', '..BBBB...', 'LLBBBB...', '..BBBBRRR', '..BBBBRRR', '..BBBBRRR', '..BBBB...', '..BBBB...'];
  assert.deepEqual(armsIn(rows)?.boxes, [[0, 2, 1, 2], [6, 3, 8, 5]]);
});

test('the finder leaves a lone protrusion for the painter to mark', () => {
  const rows = ['..BBBB...', '..BBBB...', 'LLBBBB...', '..BBBB...', '..BBBB...', '..BBBB...'];
  assert.deepEqual(armsIn(rows)?.boxes ?? [], []);
});

const fixture = name => readFileSync(new URL(name, import.meta.url), 'utf8');
// Designs produced by the public builder before per-arm fields were introduced. (Two of them have a side that is made
// from the front, bit and the jellyfish: that is as sideFromFront in maker/plans/free.js makes it now.)
const earlier = JSON.parse(fixture('./lib/maker-kept-designs.json'));
// (They don't say yet where a mouth that was marked is.)
const withoutMouth = ({ body: { mouths, side: { mouths: aside, ...side }, ...body }, ...design }) => ({ ...design, body: { ...body, side } });
for (const [name, expected] of Object.entries(earlier)) {
  test(`${name} still builds the design from its kept drawing`, () => {
    const source = cleanSource(JSON.parse(fixture(`./maker/${name}.json`)));
    const { design } = built(source, name);
    assert.equal(!!design.body.mouths, !!source.front.mouth);
    assert.deepEqual(withoutMouth(design), expected);
    checkedInPoses(design);
  });
}

test('the saved companion reopens and rebuilds with its original arm joints and empty row', () => {
  const text = fixture('./maker/saved-free-1.json');
  const saved = JSON.parse(text);
  const reopened = readMade(text, { source: true });
  assert.deepEqual(reopened, { source: saved.source, design: saved.design });
  const { source } = reopened;
  const { id, group, ...bodyAndMoves } = saved.design;
  const rebuilt = built(source, bodyAndMoves.name).design;
  assert.deepEqual(withoutMouth(rebuilt), bodyAndMoves);
  checkedInPoses(rebuilt);
});

test('eight empty squares are preserved, and a ninth is reported and clamped', () => {
  const limit = front([[2, 2, ['L', 'H']]], { left: 11 });
  const beyond = front([[1, 2, ['L', 'H']]], { left: 11 });
  const inside = built(limit), outside = built(beyond);
  assert.deepEqual(inside.notes, []);
  assertPicture(inside.design, limit);
  // The format allows an offset of eight. At nine the warning accounts for the one-square displacement.
  assert.deepEqual(outside.notes, ['arms-far']);
  assertPicture(outside.design, limit);
  checkedInPoses(outside.design);
});

test('seeded unequal, lone and thin drawings retain their painted squares and clean designs', () => {
  const runs = Number(process.env.ARM_EDITOR_RUNS ?? 18);
  assert.ok(Number.isSafeInteger(runs) && runs > 0, 'ARM_EDITOR_RUNS must be a positive integer');
  for (let seed = 1; seed <= runs; seed++) {
    let bits = seed;
    const int = n => {
      bits = (Math.imul(bits, 22695477) + 1) >>> 0;
      return Math.floor(bits / 2 ** 32 * n);
    };
    const thin = seed % 3 === 0;
    const rows = (arm, hand) => {
      if (thin) return [arm.repeat(2)];
      const width = 1 + int(3), height = 3 + int(4);
      return Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => {
        if (r === 0 || c === 0) return arm;
        return [arm, hand, '.'][int(3)];
      }).join(''));
    };
    const l = rows('L', 'H'), r = rows('R', 'S');
    const arms = [
      ...(seed % 4 !== 1 ? [[6 - l[0].length - int(3), 2 + int(5), l]] : []),
      ...(seed % 4 !== 2 ? [[10 + int(3), 2 + int(5), r]] : []),
    ];
    const source = front(arms);
    try {
      const { design, notes } = built(source);
      assert.deepEqual(notes.filter(note => note.startsWith('arms-')), []);
      assertPicture(design, source);
      assert.deepEqual(cleanDesign(design, { made: true }), { design, notes: [] });
    } catch (error) {
      throw new Error(`seed ${seed}, arm paintings ${JSON.stringify(arms)}`, { cause: error });
    }
  }
});
