import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { design as shipped, startLive } from './live-runtime.mjs';
import { asDrawing } from '../engine/block.js';
import { cleanDesign } from '../engine/design-check.js';
import { layPlays } from '../engine/lay-plays.js';
import { cleanOwnSkin, cleanPlay } from '../engine/own-file.js';
import { colorOf } from '../engine/pixels.js';
import { shapeIn } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { buildCompanion } from '../engine/rig.js';
import { squareColor } from '../engine/drawings.js';
import { evilLook, lookFor, SKINS } from '../engine/skins.js';
import { standingFigure } from '../engine/standing.js';
import { build } from '../maker/plans/free.js';
import { PAINT_LETTERS } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { effective } from '../runtime/own.js';
import { anyWalker } from './lib/drawn-sources.mjs';

const ID = 'my-000000000001';
const idOf = n => 'my-' + String(n + 1).padStart(12, '0');
const views = ['front', 'side'];
const inView = ({ body }, view) => view === 'side' ? body.side : body;
const solid = color => color.slice(0, 7).toLowerCase();
const occupied = ch => ch !== '.' && ch !== ' ';
const colorGrid = (w, h, letter = 'A') => Array(h).fill(letter.repeat(w));
const point = (c, r) => c + ',' + r;
const papers = { A: '#637484', B: '#c25521', C: '#215fc2', D: '#3e9b65' };

function paper(art = colorGrid(8, 4), fields = {}, more = {}) {
  return {
    id: ID, name: 'Paper',
    body: { kind: 'art', art, palette: { ...papers }, eyes: { style: 'none', at: [] },
      arms: { style: 'none' }, legs: { cols: [], length: 0 }, ...fields },
    ...more,
  };
}

function play(colors, arts, { times = 1, ...fields } = {}) {
  const raw = { id: ID, name: 'Paper dance', as: 'idle', view: 'front', times,
    pictures: arts.map((art, i) => Array.isArray(art) ? { art, ms: 100 + i } : art), ...fields };
  const clean = cleanPlay(raw, colors);
  assert.ok(clean?.play, `cleanPlay accepts ${raw.id} ${raw.as} ${raw.view}`);
  return clean.play;
}

function kept(result, ids = [ID]) {
  assert.deepEqual(result.left, []);
  assert.deepEqual(result.design.plays?.map(p => p.id), ids);
  return result.design;
}

function checkMade(design) {
  const checked = cleanDesign(design, { made: true });
  assert.deepEqual(checked.notes, []);
  assert.deepEqual(checked.design, design);
}

function pictureLook(design, index = 0, record = design.plays[0]) {
  return inView(design, record.view).variants[record.steps[index][0]];
}

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// Use the rig's ordered layers. A tilted rectangle covers fractions of squares, so mark the
// area it can touch when comparing the standing grid with the unrotated squares of the rig.
function raster(rig, look, now = 0) {
  const pixels = new Map(), turned = new Set();
  for (const layer of rig.layers) {
    for (const [c, r, tag, ink] of layer.px ?? []) {
      const color = colorOf(tag, c, r, now, look, ink);
      if (color.length === 9 && color.endsWith('00')) continue;
      pixels.set(point(c, r), { c, r, tag, color: solid(color) });
    }
    if (!layer.limb) continue;
    const { pivot: [x, y], ox, oy, w, n, angle } = layer.limb;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const corners = [[ox, oy], [ox + w, oy], [ox, oy + n], [ox + w, oy + n]];
    const xs = corners.map(([c, r]) => x + c * cos - r * sin);
    const ys = corners.map(([c, r]) => y + c * sin + r * cos);
    for (let r = Math.floor(Math.min(...ys)); r < Math.ceil(Math.max(...ys)); r++)
      for (let c = Math.floor(Math.min(...xs)); c < Math.ceil(Math.max(...xs)); c++) turned.add(point(c, r));
  }
  return { pixels, turned };
}

function rigAt(design, view, shape, pose = {}, now = 0) {
  const look = lookFor(design);
  return buildCompanion(design, { view, face: 1, eyes: 'center', eyeColors: look.eyes, armL: 'side', armR: 'side',
    legs: 'stand', pace: 0, outfit: { head: 'none', body: 'none' }, ...shape, ...pose }, now);
}

// The clock's hands and the body's cycling or flickering overlay can keep moving over a picture.
function withoutMotion(design) {
  const { hands, flicker, cycle, ...body } = design.body;
  return { ...design, body };
}

function restRig(design, view) {
  const art = inView(design, view).art;
  const leg = design.shapes?.[view === 'side' ? 'side' : 'normal']?.[2] ?? design.body.legs?.length ?? 1;
  return rigAt(withoutMotion(design), view, { bw: art[0].length, bh: art.length, leg });
}

function painted(art, colors, left, bottom) {
  return new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => occupied(ch)
    ? [[point(left + c, bottom + 1 - art.length + r), colors[ch]]] : [])));
}

function assertPixels(actual, expected, message, except = new Set()) {
  const differences = [];
  for (const location of new Set([...expected.keys(), ...actual.keys()])) {
    if (!except.has(location) && expected.get(location) !== actual.get(location)) {
      differences.push([location, expected.get(location), actual.get(location)]);
    }
  }
  assert.equal(differences.length, 0, `${message}: ${JSON.stringify(differences.slice(0, 5))} (column,row / expected / actual)`);
}

const colorsOf = pixels => new Map([...pixels].map(([location, { color }]) => [location, color]));

function comparePicture(design, figure, index = 0, pose = {}) {
  const record = design.plays[0], shape = shapeIn(design, record, index);
  const rig = rigAt(withoutMotion(design), record.view, shape, { variant: record.steps[index][0], ...pose });
  const { pixels, turned } = raster(rig, lookFor(design));
  assert.equal(turned.size, 0, 'a whole picture has no turned limbs');
  assertPixels(colorsOf(pixels), painted(figure.art, figure.colors, rig.L0, rig.bottom), 'drawn picture');
  return rig;
}

function roundTrip(design, view, palette, made = false) {
  const figure = standingFigure(design, view, { colors: palette });
  if (!inView(design, view)?.art || design.body.kind !== 'art') {
    assert.equal(figure, null);
    return 'no drawing';
  }
  const rig = restRig(design, view), { pixels, turned } = raster(rig, lookFor(design));
  const bodyW = inView(design, view).art[0].length;
  const visible = [...pixels.values()];
  const lowest = Math.max(...visible.map(pixel => pixel.r));
  const hasRoom = visible.every(({ c, r }) =>
    c >= rig.L0 + ((rig.R0 - rig.L0 + 1) - 48) / 2 && c < rig.L0 + ((rig.R0 - rig.L0 + 1) + 48) / 2 &&
    r >= lowest - 47);
  if (!figure) {
    assert.ok(!hasRoom || !visible.length || turned.size, 'a visible figure fitting in 48 × 48 should have a grid');
    return 'outside the grid';
  }
  const { art, colors, follows, parts, under } = figure;
  assert.ok(art.length >= 2 && art.length <= 48);
  const w = art[0].length;
  assert.ok(w >= 4 && w <= 48 && art.every(row => row.length === w));
  if (bodyW >= 4) assert.equal(w % 2, bodyW % 2, 'width parity');
  assert.ok([...art.at(-1)].some(occupied), 'the last row has an occupied square');
  assert.ok(Object.values(colors).every(color => /^#[0-9a-f]{6}$/.test(color)));
  assert.deepEqual(Object.keys(parts).sort(), ['arms', 'eyes', 'hanging', 'legs', 'tail']);
  for (const [part, groups] of Object.entries(parts)) for (const group of groups) {
    assert.ok(group.length, part);
    assert.equal(new Set(group.map(([c, r]) => point(c, r))).size, group.length, part);
    for (const [c, r] of group) assert.ok(colors[art[r]?.[c]], `${part} [${c}, ${r}] is visible`);
  }

  const left = rig.L0 - Math.floor((w - (rig.R0 - rig.L0 + 1)) / 2);
  const bottom = rig.bottom + under;
  const grid = painted(art, colors, left, bottom);
  const identities = new Set(visible.map(({ tag, color }) =>
    !palette && /^@.$/u.test(tag) && Object.hasOwn(design.body.palette, tag.slice(1)) ? tag : color));
  const capped = identities.size > (palette ? 64 : 32);
  if (capped) {
    const coverage = cells => new Map([...cells.keys()].map(at => [at, 'paint']));
    assertPixels(coverage(grid), coverage(pixels), 'standing outline after color reduction', turned);
  } else {
    assertPixels(grid, colorsOf(pixels), 'standing grid', turned);
  }
  if (!turned.size && pixels.size) assert.equal(bottom, lowest, 'under');
  if (!palette && !capped) for (const [location, { tag, c, r }] of pixels) {
    if (turned.has(location)) continue;
    if (/^@.$/u.test(tag) && Object.hasOwn(design.body.palette, tag.slice(1))) {
      assert.equal(follows[art[r - bottom + art.length - 1]?.[c - left]], tag.slice(1), `follows at ${location}`);
    }
  }

  const request = play(colors, [art], { view });
  const result = layPlays(design, [request], { colors, follows });
  if (grid.size < 4) {
    assert.deepEqual(result.left, [{ id: ID, why: 'empty' }]);
    assert.deepEqual(result.design, design);
    return 'too little visible';
  }
  const answer = kept(result);
  const frame = pictureLook(answer);
  assert.equal(frame.arms, false);
  assert.deepEqual(frame.legs, []);
  assert.equal(frame.hanging, false);
  if (view === 'side') assert.equal(frame.tail, false);
  comparePicture(answer, figure);
  if (made) checkMade(answer);
  return 'played';
}

const catalogue = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
for (const name of catalogue) {
  const design = asDrawing(shipped(name));                     // (of a block, Clawd's body, the drawing there is of it)
  test(`${name} stands and plays in both views`, t => {
    const failures = [];
    for (const view of views) try {
      const outcome = roundTrip(design, view);
      if (outcome !== 'played') t.diagnostic(`${name} ${view}: ${outcome}`);
    } catch (error) { failures.push(`${view}: ${error.message}`); }
    assert.deepEqual(failures, []);
  });
}

const raised = ['AAAAAAAA', 'AAAAAAAA', '..AAAA..', '..AAAA..'];
const handsAndFeet = [
  ['one arm', paper(undefined, { arms: { only: 'right', row: 1, color: '#b02020' } }), 'arms', 1, 0],
  ['six legs', paper(colorGrid(12, 3), { legs: { cols: [0, 2, 4, 7, 9, 11], length: 2, color: '#143257' } }), 'legs', 6, 2],
  ['no legs', paper(), 'legs', 0, 0],
  ['no view', paper(), 'tail', 0, 0],
  ['48 wide', paper(colorGrid(48, 2)), 'arms', 0, 0],
  ['1 × 1', paper(['A']), 'legs', 0, 0],
];
for (const [name, design, part, length, under] of handsAndFeet) test(name, () => {
  const figure = standingFigure(design, 'front');
  assert.equal(figure.parts[part].length, length);
  assert.equal(figure.under, under);
  if (name === 'no view') assert.equal(standingFigure(design, 'side'), null);
  if (name === '1 × 1') {
    assert.deepEqual(figure.art.map(row => row.length), [5, 5]);
    assert.equal(figure.art.join('').replaceAll('.', '').length, 8, '4 × 2 drawing padded to keep its odd width');
  }
  roundTrip(design, 'front');
});

test('a block stands as a figure like any other; a drawing that needs more than 48 columns has no standing grid', () => {
  for (const [view, w] of [['front', 16], ['side', 13]]) { const { art } = standingFigure(shipped('clawd'), view); assert.deepEqual([art.length, [...new Set(art.map(row => row.length))]], [5, [w]], view); }
  assert.equal(standingFigure(paper(colorGrid(48, 4), { arms: { row: 1, color: '#b02020' } }), 'front'), null);
});

test('a separately drawn left side does not become the right-facing picture', () => {
  const right = ['AAAB', 'AAAA'], left = ['CAAA', 'AAAA'];
  const design = paper(undefined, { side: { art: right, left: { art: left } } });
  const figure = standingFigure(design, 'side');
  assert.deepEqual(figure.art.map(row => [...row].map(ch => figure.follows[ch]).join('')), right);
  roundTrip(design, 'side');
});

test('see-through colors read as solid and identical colors still follow their own letters', () => {
  const design = paper(['AABB', 'AAAB'], { palette: { A: '#C4632580', B: '#c46325' } });
  const original = standingFigure(design, 'front');
  const [a, , b] = original.art[0];
  assert.notEqual(a, b);
  assert.deepEqual(original.colors, { [a]: '#c46325', [b]: '#c46325' });
  assert.deepEqual(original.follows, { [a]: 'A', [b]: 'B' });
  const colors = { Y: '#c46325', C: '#c46325' };
  const given = standingFigure(design, 'front', { colors });
  assert.deepEqual(given.art, ['CCCC', 'CCCC']);
  assert.deepEqual(given.follows, { C: 'A' });
  roundTrip(design, 'front');
});

const eyeColor = '#101125';
const eyesAt = [[2, 1], [7, 1]];
const withEyes = paper(colorGrid(12, 4), { eyes: { style: 'notch', at: eyesAt, color: eyeColor, lid: papers.A } });
const faceColors = { A: papers.A, E: eyeColor };
const movedEyes = dx => colorGrid(12, 4).map((row, r) => [...row].map((ch, c) =>
  r === 1 && eyesAt.some(([x]) => x + dx === c) ? 'E' : ch).join(''));
const attach = (base, arts, colors = papers, fields, follows) =>
  layPlays(base, [play(colors, arts, fields)], { colors, follows });

for (const dx of [0, 1, 2, 3, 4]) test(`engine eyes moved ${dx} squares`, () => {
  const standing = standingFigure(withEyes, 'front');
  assert.deepEqual(standing.parts.eyes, [[[2, 1]], [[7, 1]]]);
  for (const [c, r] of eyesAt) assert.equal(standing.follows[standing.art[r][c]], undefined);
  const art = movedEyes(dx), result = kept(attach(withEyes, [art], faceColors));
  assert.deepEqual(pictureLook(result).eyes, dx <= 3 ? eyesAt.map(([c, r]) => [c + dx, r]) : []);
  comparePicture(result, { art, colors: faceColors });
  if (dx <= 3) {
    const look = lookFor(withEyes);
    const rig = rigAt(withEyes, 'front', { bw: 12, bh: 4, leg: 0 }, { eyes: 'closed' });
    const ink = raster(rig, look).pixels.get(point(rig.L0 + 2, rig.top + 1)).color;
    comparePicture(result, { art, colors: { ...faceColors, E: ink } }, 0, { eyes: 'closed' });
  } else comparePicture(result, { art, colors: faceColors }, 0, { eyes: 'closed' });
});

test('one frame without eyes keeps the other frame painted', () => {
  const art = [movedEyes(1), colorGrid(12, 4)];
  const result = kept(attach(withEyes, art, faceColors));
  art.forEach((rows, i) => {
    assert.deepEqual(pictureLook(result, i).eyes, []);
    comparePicture(result, { art: rows, colors: faceColors }, i, { eyes: 'closed' });
  });
});

test('painted eyes move two squares and blink while a mouth in the same color stays', () => {
  const palette = { A: papers.A, B: eyeColor, K: eyeColor };
  const main = ['AAAAAAAA', 'ABAAABAA', 'AAAAAAAA', 'AAAKAAAA'];
  const design = paper(main, { palette, eyes: { style: 'none', at: [], closed: { B: 'A' } } });
  const standing = standingFigure(design, 'front');
  assert.deepEqual(standing.parts.eyes, [[[1, 1]], [[5, 1]]]);
  assert.equal(standing.follows[standing.art[3][3]], 'K');
  const art = ['AAAAAAAA', 'AAAEAAAE', 'AAAAAAAA', 'AAAEAAAA'];
  const colors = { ...faceColors };
  const result = kept(attach(design, [art], colors));
  comparePicture(result, { art, colors });
  comparePicture(result, { art: [...art.slice(0, 1), 'AAAAAAAA', ...art.slice(2)], colors }, 0, { eyes: 'closed' });
});

test('painted eyes stay ordinary paint when a second frame has no eyes', () => {
  const main = ['AAAA', 'ABBA', 'AAAA'];
  const design = paper(main, { eyes: { style: 'none', at: [], closed: { B: 'A' } } });
  const result = kept(attach(design, [main, colorGrid(4, 3)]));
  comparePicture(result, { art: main, colors: papers }, 0, { eyes: 'closed' });
});

const made = design => cleanDesign(design, { made: true }).design;
const base = () => made(paper(undefined, { variants: { curled: { art: colorGrid(8, 2) } },
  side: { art: colorGrid(8, 4) } }));
const floats = (height = 4) => paper(raised, {
  legs: { style: 'none', length: height },
  hanging: { parts: [{ at: [1, 1], art: ['B', 'B', 'B'] }] },
}, { moves: { walk: 'none', travel: ['swim'] } });

for (const overhang of [false, true]) test(overhang
  ? 'a floating play stays at the standing body height when its arm goes through the floor'
  : 'a floating play with a hanging part starts at the standing body height', async () => {
  const design = overhang ? paper(colorGrid(4, 2), {
    arms: { style: 'block', only: 'right', row: 1, width: 1, length: 3, color: papers.C },
    legs: { style: 'none', length: 1 },
  }, { moves: { walk: 'none', travel: ['swim'] } }) : floats();
  const figure = standingFigure(design, 'front');
  if (!overhang) assert.deepEqual(figure.parts.hanging, [[[1, 2], [1, 3]]]);
  assert.equal(figure.under, overhang ? 2 : 0);
  roundTrip(design, 'front');
  const laid = kept(attach(design, [figure.art], figure.colors, {}, figure.follows));
  const live = await startLive({ designs: { [ID]: withPlays({ ...laid, id: ID }) },
    surfaces: [{ id: 'desk', kind: 'edge', x1: 80, x2: 1100, y: 440, sit: false }],
    options: { companions: [ID], alive: false, gatherings: 'never', size: 4, language: 'en',
      initialSpots: { [ID]: { surfaceId: 'desk', at: 0.3 } } } });
  try {
    assert.ok(await live.until(() => live.all[ID]?.rig && live.runtime.inspect.free(live.all[ID]), 180));
    const me = live.all[ID], originalBottom = me.rig.bottom;
    const completion = live.runtime.showMe.play(ID, ID + '.' + ID);
    const [[first]] = laid.plays[0].steps;
    // (Its pose is set in one frame, and drawn in the next.)
    assert.ok(await live.until(() => me.pose.variant === first && me.rig.R0 - me.rig.L0 + 1 === figure.art[0].length && me.rig.bottom - me.rig.top + 1 === figure.art.length, 180));
    const bodyBottom = me.rig.bottom - figure.under;
    assert.deepEqual({ pictureBottom: me.rig.bottom, bodyBottom }, {
      pictureBottom: overhang ? 0 : originalBottom,               // (a row under the ground, as its arm is at rest)
      bodyBottom: originalBottom,
    }, `standing body bottom is ${originalBottom}, and the figure extends ${figure.under} rows below it`);
    let done = false;
    completion.then(() => { done = true; });
    assert.ok(await live.until(() => done, 30));
    assert.deepEqual(live.failed(), []);
    assert.deepEqual(live.errors, []);
  } finally {
    await live.stop();
  }
});

const rejectColors = { ...papers, X: '#eaac17' };
const refusal = [
  ['kind', { as: 'fly' }, [colorGrid(8, 4, 'X'), colorGrid(8, 4, 'X')]],
  ['size', {}, [colorGrid(5, 2, 'X')]],
  ['empty', {}, [['XX..', 'X...']]],
];
for (const [why, fields, art] of refusal) test(`a sole ${why} refusal leaves the whole design alone`, () => {
  const design = base();
  assert.deepEqual(attach(design, art, rejectColors, fields), { design, left: [{ id: ID, why }] });
});

test('missing view, floating walk and wrong fly dimensions each refuse the play', () => {
  for (const [design, why, fields, art] of [
    [paper(), 'size', { view: 'side' }, [colorGrid(8, 4, 'X')]],
    [floats(), 'kind', { as: 'walk', stride: 2 }, Array(2).fill(colorGrid(8, 4, 'X'))],
    [floats(), 'size', { as: 'fly' }, Array(2).fill(colorGrid(8, 3, 'X'))],
  ]) assert.deepEqual(attach(design, art, rejectColors, fields), { design, left: [{ id: ID, why }] });
});

test('a picture with four visible squares needs four even with the eyes shut', () => {
  const design = made(paper(['AAAA', 'B...'], {
    palette: { ...papers, T: '#215fc200' }, eyes: { style: 'none', at: [], closed: { B: 'T' } },
  }));
  assert.deepEqual(design.body.eyes.closed, { B: 'T' });
  const result = attach(design, [['AAA.', 'B...']], papers, {}, { A: 'A', B: 'B' });
  const record = result.design.plays?.[0];
  const closed = record && rigAt(result.design, 'front', shapeIn(result.design, record, 0), {
    variant: record.steps[0][0], eyes: 'closed',
  });
  const visible = closed && raster(closed, lookFor(result.design)).pixels.size;
  assert.deepEqual({ ...result, visible }, { design, left: [{ id: ID, why: 'empty' }], visible: undefined });
});

test('a picture must show in each skin of the companion', () => {
  const design = made(paper(undefined, {}, { skins: { hidden: { label: 'Hidden', colors: { B: '#c2552100' } } } }));
  assert.ok(design.skins?.hidden);
  assert.deepEqual(attach(design, [colorGrid(4, 2, 'B')]), { design, left: [{ id: ID, why: 'empty' }] });
});

test('one play that exceeds the existing made drawing budget gives room and leaves no paint', () => {
  const size = 48;
  const variants = Object.fromEntries(Array.from({ length: 42 }, (_, i) => {
    const rows = colorGrid(size, size);
    rows[i] = 'B' + rows[i].slice(1);
    return ['pose' + i, { art: rows }];
  }));
  const design = made(paper(colorGrid(size, size), { variants }));
  assert.equal(Object.keys(design.body.variants).length, 42, 'the existing drawings fit in a made design');
  checkMade(design);
  // 43 × 48 × 48 plus 32 × 29 spends exactly 100,000 squares.
  checkMade(kept(attach(design, [colorGrid(32, 29, 'X')], rejectColors)));
  // Shrinking one old look to 47 × 47 leaves 98,977 squares before the new 32 × 32 frame.
  const tighter = freeze(made(paper(colorGrid(size, size), {
    variants: { ...variants, pose41: { art: colorGrid(47, 47) } },
  })));
  assert.equal(Object.keys(tighter.body.variants).length, 42);
  checkMade(tighter);
  assert.deepEqual(attach(tighter, [colorGrid(32, 32, 'X')], rejectColors),
    { design: tighter, left: [{ id: ID, why: 'room' }] });
});

test('a duplicate play id gives room and the earlier play wins', () => {
  const design = base();
  const first = play(rejectColors, [colorGrid(4, 2, 'A')]);
  const second = play(rejectColors, [colorGrid(4, 2, 'X')]);
  const only = layPlays(design, [first], { colors: rejectColors }).design;
  assert.deepEqual(layPlays(design, [first, second], { colors: rejectColors }), {
    design: only, left: [{ id: ID, why: 'room' }],
  });
  const reverse = layPlays(design, [second, first], { colors: rejectColors });
  assert.deepEqual(reverse.left, [{ id: ID, why: 'room' }]);
  assert.notDeepEqual(reverse.design, only);
});

test('mixed refusals leave no records, looks or palette entries and preserve pick order', () => {
  const design = base();
  const good = [
    play(rejectColors, [colorGrid(4, 2, 'A')], { id: idOf(9), view: 'side' }),
    play(rejectColors, [colorGrid(4, 2, 'C')], { id: idOf(7) }),
  ];
  const bad = refusal.map(([, fields, arts], i) => play(rejectColors, arts, { ...fields, id: idOf(i) }));
  const duplicate = play(rejectColors, [colorGrid(4, 2, 'X')], { id: good[0].id });
  const colors = { colors: rejectColors };
  const expected = kept(layPlays(design, good, colors), good.map(p => p.id));
  const actual = layPlays(design, [bad[0], good[0], bad[1], duplicate, bad[2], good[1]], colors);
  assert.deepEqual(actual, { design: expected, left: [
    { id: bad[0].id, why: 'kind' }, { id: bad[1].id, why: 'size' },
    { id: duplicate.id, why: 'room' }, { id: bad[2].id, why: 'empty' },
  ] });
  checkMade(expected);
});

test('an oversized set of looks is refused whole and leaves room for a later small play', () => {
  const design = made(paper());
  const distinct = n => Array.from({ length: n }, (_, i) =>
    ['BAAAAAAA', i.toString(2).padStart(8, '0').replaceAll('0', 'A').replaceAll('1', 'B')]);
  const set = [24, 23, 2, 1].map((n, i) => play(rejectColors, distinct(n)
    .map(art => i === 2 ? ['XXXXXXXX', art[1]] : art), { id: idOf(i) }));
  const colors = { colors: rejectColors };
  const winners = [set[0], set[1], set[3]];
  const accepted = kept(layPlays(design, winners, colors), winners.map(p => p.id));
  assert.deepEqual(layPlays(design, set, colors), { design: accepted, left: [{ id: set[2].id, why: 'room' }] });
  checkMade(accepted);
});

test('equal pictures share a look, but a different head needs its own look', () => {
  const design = base(), art = colorGrid(8, 2, 'X');
  const head = { cols: [2, 5], top: 0 }, otherHead = { cols: [1, 4], top: 0 };
  const result = kept(attach(design, [{ art, ms: 80, head }, { art, ms: 90, head }, { art, ms: 110, head: otherHead }],
    rejectColors, { back: true, times: 3 }));
  assert.deepEqual(result.plays, [{ id: ID, label: 'Paper dance', as: 'idle', view: 'front', back: true, times: 3,
    steps: [[ID + '-0', 80], [ID + '-0', 90], [ID + '-1', 110]] }]);
  assert.deepEqual(pictureLook(result).head, head);
  assert.deepEqual(pictureLook(result, 2).head, otherHead);
  checkMade(result);
});

test('laying in the same, different or no plays is pure and removes old looks and colors', () => {
  const design = freeze(base());
  const first = play(rejectColors, [colorGrid(4, 2, 'X')]);
  const other = play(rejectColors, [colorGrid(4, 2, 'A')], { id: idOf(1), view: 'side' });
  const inputs = freeze({ plays: [first], paint: { colors: rejectColors, follows: { A: 'A' } } });
  const before = structuredClone({ design, inputs });
  const answer = freeze(kept(layPlays(design, inputs.plays, inputs.paint)));
  assert.deepEqual(layPlays(design, inputs.plays, inputs.paint), { design: answer, left: [] });
  assert.deepEqual(layPlays(answer, inputs.plays, inputs.paint), { design: answer, left: [] });
  assert.deepEqual(layPlays(answer, [other], inputs.paint), layPlays(design, [other], inputs.paint));
  assert.deepEqual(layPlays(answer, [], inputs.paint), { design, left: [] });
  assert.deepEqual(layPlays(design, [], inputs.paint), { design, left: [] });
  assert.deepEqual({ design, inputs }, before);
});

const freshColors = Object.fromEntries([...PAINT_LETTERS].map((letter, n) =>
  [letter, '#' + ((n * 0x3e3779 + 0x71a821) & 0xffffff).toString(16).padStart(6, '0')]));
const colorRows = (w, n) => Array.from({ length: Math.ceil(n / w) }, (_, r) =>
  PAINT_LETTERS.slice(r * w, Math.min(n, (r + 1) * w)).padEnd(w, '.'));

for (const count of [64, 65]) test(`standing with ${count} visible colors and a 64-letter source palette`, () => {
  const extra = '#71a822';
  const art = [...colorRows(16, 64), ...colorRows(16, 64)];
  const design = paper(art, { palette: freshColors,
    ...(count === 65 && { legs: { cols: [0], length: 1, color: extra } }),
  });
  const result = standingFigure(design, 'front', { colors: freshColors });
  const used = new Set([...result.art.join('')].filter(occupied));
  assert.equal(used.size, 64);
  assert.ok([...used].every(ch => PAINT_LETTERS.includes(ch)));
  assert.deepEqual(result.colors, freshColors);
  if (count === 64) assert.deepEqual(result.art, design.body.art);
  else assert.deepEqual(result.art, [...design.body.art, 'A' + '.'.repeat(15)]);
});

test('64 new picture colors can coexist with the original body color', () => {
  const design = made(paper(colorGrid(8, 2), { palette: { A: papers.A } }));
  const art = colorRows(8, 64), result = kept(attach(design, [art], freshColors));
  assert.equal(new Set(Object.values(result.body.palette)).size, 65);
  assert.equal(result.body.palette.A, papers.A);
  comparePicture(result, { art, colors: freshColors });
  checkMade(result);
});

function checkSkin(base, animated, skin) {
  const look = lookFor(base, skin), newLook = lookFor(animated, skin);
  assert.equal(newLook.main, look.main, skin + ' main');
  const normal = [{ design: base, look }, { design: animated, look: newLook }];
  const evil = normal.map(me => ({ ...me, evil: true }));
  assert.equal(evilLook(animated, newLook).main, evilLook(base, look).main, skin + ' evil main');
  for (const [before, after] of [normal, evil]) for (const view of views) {
    const rows = inView(look.design || base, view)?.art ?? [];
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
      if (!occupied(rows[r][c])) continue;
      for (const now of [0, 1234]) {
        const prior = squareColor(before, view, c, r, now), later = squareColor(after, view, c, r, now);
        if (prior !== later) assert.equal(later, prior, `${base.id} ${skin} ${before.evil ? 'evil ' : ''}${view} [${c}, ${r}] at ${now}`);
      }
    }
  }
}

test('adding 32 picture colors leaves every shared skin and its evil colors as drawn', () => {
  const failures = [];
  for (const name of catalogue) {
    const design = shipped(name);
    if (design.body.kind !== 'art') continue;
    const art = colorRows(design.body.art[0].length % 2 ? 9 : 8, 32);
    try {
      const result = kept(attach(design, [art], freshColors));
      for (const skin of Object.keys(SKINS)) if (!design.skins?.[skin]?.off) checkSkin(design, result, skin);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('a fitted personal skin keeps its body colors and its painted squares in evil too', () => {
  const base = shipped('bit');
  const color = Object.keys(base.body.palette).find(ch => base.body.art.some(row => row.includes(ch)));
  const art = base.body.art, own = cleanOwnSkin({ id: ID, name: 'Evening', from: 'gold', palette: base.body.palette,
    colors: { [color]: '#a138f0' }, inks: { a: '#fa4698' },
    drawings: { front: { on: art, ink: art.map(row => [...row].map(ch => ch === color ? 'a' : '.').join('')) } } });
  assert.equal(own.left, false);
  assert.ok(own.skin);
  const dress = design => {
    const fitted = effective(design, { skins: [own.skin] }, error => { throw error; });
    assert.deepEqual(fitted.gone, []);
    assert.ok(fitted.design.skins[ID]);
    return fitted.design;
  };
  const dressed = dress(base), animated = kept(attach(base, [colorRows(base.body.art[0].length % 2 ? 9 : 8, 32)], freshColors));
  assert.ok(art.some((row, r) => [...row].some((ch, c) =>
    squareColor({ design: dressed, look: lookFor(dressed, ID) }, 'front', c, r, 0) === '#fa4698')), 'the fitted ink is visible');
  checkSkin(dressed, dress(animated), ID);
  checkSkin(dressed, kept(attach(dressed, [colorRows(base.body.art[0].length % 2 ? 9 : 8, 32)], freshColors)), ID);
});

const oneSeed = process.env.LAY_SEED === undefined ? undefined : Number(process.env.LAY_SEED);
const seeds = count => oneSeed === undefined ? Array.from({ length: count }, (_, n) => n) : [oneSeed];
const replay = seed => `LAY_SEED=${seed} node --test tools/lay-plays-outside.test.mjs`;

test('seeded made drawings stand, play and pass the made design check', t => {
  let played = 0, built = 0;
  const failures = [], count = Number(process.env.LAY_DRAWINGS ?? 200);
  for (const seed of seeds(count)) {
    const source = anyWalker(seed);
    const { design } = build(source, { name: 'Paper walker' });
    if (!design) continue;
    built++;
    for (const view of views) try {
      if (roundTrip(design, view, source.colors, true) === 'played') played++;
    } catch (error) { failures.push(`${view}, ${replay(seed)}: ${error.message}`); }
  }
  t.diagnostic(`${played} plays from ${built} drawings. For example, replay seed 0 with ${replay(0)}`);
  assert.equal(failures.length, 0, failures.slice(0, 8).join('\n'));
  if (oneSeed === undefined) assert.ok(played >= count, 'most made drawings provide playable views');
});

test('seeded hostile but readable plays are quick, pure and produce checked designs', { timeout: 10000 }, t => {
  const start = performance.now(), failures = [];
  for (const seed of seeds(500)) try {
    const random = randomFrom(seedOf(`lay ${seed}`));
    const n = limit => Math.floor(random() * limit);
    const design = freeze(base());
    const raw = Array.from({ length: 1 + n(7) }, (_, i) => {
      const w = [1, 4, 5, 8, 47, 48][n(6)], h = [1, 2, 4, 48][n(4)];
      const as = ['idle', 'fly', 'sleep', 'walk', 'attack', 'dance'][n(6)];
      const colors = PAINT_LETTERS + '.'.repeat(1 + n(95));
      return { id: idOf(n(2) ? i : 0), name: 'Paper ' + i, as, view: views[n(2)], stride: 2, times: 1, hit: 0,
        back: !!n(2), pictures: Array.from({ length: 2 + n(5) }, () => ({
          art: Array.from({ length: h }, () => Array.from({ length: w }, () => colors[n(colors.length)]).join('')),
          ms: 80 + n(100), head: { cols: [0, w - 1], top: h - 1 },
        })) };
    });
    const plays = freeze(raw.flatMap(p => cleanPlay(p, freshColors)?.play ?? []));
    assert.ok(plays.length);
    const paint = freeze({ colors: { ...freshColors }, follows: { A: 'A', B: 'missing', C: 'constructor' } });
    const before = structuredClone([design, plays, paint]);
    const result = layPlays(design, plays, paint);
    assert.deepEqual(layPlays(design, plays, paint), result);
    assert.deepEqual([design, plays, paint], before);
    assert.equal((result.design.plays?.length ?? 0) + result.left.length, plays.length);
    checkMade(result.design);
  } catch (error) {
    failures.push(`${replay(seed)}: ${error.message}`);
  }
  t.diagnostic(`Seeded batch took ${Math.round(performance.now() - start)} ms.`);
  assert.ok(performance.now() - start < 10000, 'the seeded batch takes less than 10 seconds');
  assert.equal(failures.length, 0, failures.slice(0, 6).join('\n'));
});

test('16 readable plays of 24 dense 48 × 48 pictures are bounded', { timeout: 6000 }, t => {
  const first = colorRows(48, 64)[0];
  const plays = freeze(Array.from({ length: 16 }, (_, i) => play(freshColors, Array.from({ length: 24 }, (_, frame) =>
    Array.from({ length: 48 }, (_, r) => first.slice((i + r + frame) % 48) + first.slice(0, (i + r + frame) % 48))),
  { id: idOf(i) })));
  assert.ok(plays.every(p => p.pictures.length === 24 && p.pictures.every(frame => frame.art.length === 48)));
  const design = freeze(base());
  const start = performance.now(), result = layPlays(design, plays, { colors: freshColors });
  const elapsed = performance.now() - start;
  t.diagnostic(`The maximum-sized input took ${Math.round(elapsed)} ms to lay in.`);
  assert.ok(elapsed < 6000);
  assert.equal((result.design.plays?.length ?? 0) + result.left.length, 16);
  assert.ok(result.left.length > 0 && result.left.every(({ why }) => why === 'room'));
  checkMade(result.design);
});

test('parts omit hidden hanging squares and a floor gap gives negative under', () => {
  const design = freeze(paper(['AAAA', 'AAAA', '....'], {
    hanging: { parts: [{ at: [1, 0], art: ['B', 'B'] }] },
  }));
  const art = structuredClone(design);
  const a = standingFigure(design, 'front'), b = standingFigure(design, 'front');
  assert.deepEqual(a, b);
  assert.deepEqual(design, art);
  assert.deepEqual(a.parts.hanging, []);
  assert.equal(a.under, -1);
  roundTrip(design, 'front');
});

test('a diagonally turned tail becomes visible steps behind the body', () => {
  const design = paper(colorGrid(8, 4), {
    side: { art: colorGrid(8, 4), tail: { at: [0, 0], art: Array(6).fill('B'), angle: 45 } },
  });
  const result = standingFigure(design, 'side');
  assert.equal(result.parts.tail.length, 1);
  const tail = result.parts.tail[0];
  assert.ok(new Set(tail.map(([c]) => c)).size > 1, 'tail crosses columns');
  assert.ok(new Set(tail.map(([, r]) => r)).size > 1, 'tail crosses rows');
  for (const [c, r] of tail) assert.equal(result.follows[result.art[r][c]], 'B');
  roundTrip(design, 'side');
});

test('a followed letter survives even when another body letter has the same color', () => {
  const design = paper(['AABB', 'AABB'], { palette: { A: papers.A, B: papers.A } });
  const colors = { X: papers.A, Y: papers.A, Z: papers.B };
  const result = kept(attach(design, [['XXYY', 'ZYYY']], colors, {}, { X: 'A', Y: 'B', Z: 'gone' }));
  const art = pictureLook(result).art;
  assert.equal(pictureLook(result).art[0], 'AABB');
  assert.equal(result.body.palette[art[1][0]], papers.B);
});

for (const name of ['clock', 'mantis-shrimp']) test(`${name} keeps drawing its moving detail over a picture`, t => {
  const design = shipped(name), figure = standingFigure(design, 'front');
  const animated = kept(attach(design, [figure.art], figure.colors, {}, figure.follows));
  const record = animated.plays[0], shape = shapeIn(animated, record, 0), variant = record.steps[0][0];
  const draw = now => colorsOf(raster(rigAt(animated, 'front', shape, { variant }, now), lookFor(animated), now).pixels);
  if (name === 'clock') {
    t.mock.method(Date, 'now', () => new Date(2026, 11, 22, 12, 0).getTime());
    const noon = draw(0);
    t.mock.method(Date, 'now', () => new Date(2026, 11, 22, 12, 15).getTime());
    assert.notDeepEqual(draw(0), noon);
  } else {
    const initial = draw(0);
    assert.ok([620, 1240, 1860, 2480].some(at => !isDeepStrictEqual(draw(at), initial)));
  }
});
