import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { checkPlayer, readKept, readMade, writeMade } from '../engine/made-file.js';
import { cleanPlay } from '../engine/own-file.js';
import { applyPlan } from '../engine/plans.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { squareColor } from '../engine/drawings.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { encodePng, openSkin, reopenSkin } from '../maker/skin/index.js';
import { normalize, readSkin } from '../maker/skin/read.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const ID = 'my-000000000001';
const letters = [...PAINT_LETTERS];
const [a, b, c] = letters;
const colors = { [a]: '#F71183', [b]: '#1EF743', [c]: '#370BCD' };
const pictures = Object.fromEntries(Object.entries(TEST_SKINS).map(([name, skin]) => [name, skin.draw()]));
const bytes = Object.fromEntries(await Promise.all(Object.entries(pictures).map(async ([name, picture]) =>
  [name, await encodePng(picture)])));
const open = (name, options) => openSkin(bytes[name], { confirmed: true, ...options });
const named = design => ({ id: ID, name: 'Outside', group: 'Yours', ...design });
const copy = value => JSON.parse(JSON.stringify(value));
const rowWith = (row, col, letter) => row.slice(0, col) + letter + row.slice(col + 1);
const rowsOf = (width, height, cell) => Array.from({ length: height }, (_, row) =>
  Array.from({ length: width }, (_, col) => cell(col, row)).join(''));
const only = (view, part, width, height, col, row, letter = a) => ({
  [view]: { [part]: rowsOf(width, height, (x, y) => x === col && y === row ? letter : '.') },
});

const viewNames = ['front', 'right', 'left'];
const openParts = (name, choices) => readSkin(normalize(pictures[name]), choices);
const reverseRows = rows => rows.map(row => [...row].reverse().join(''));
const inkOf = result => result.design.body.ink;
const stripInk = design => {
  const { ink, ...body } = design.body;
  return { ...design, body };
};

function sourceGrids(parts, cell) {
  return Object.fromEntries(viewNames.map(view => [
    view, Object.fromEntries(Object.entries(parts[view]).filter(([part]) => part !== 'face').map(([part, rows]) => [
      part, rowsOf(rows[0].length, rows.length, (col, row) => cell(view, part, col, row, rows[0].length)),
    ])),
  ]));
}

function drawingsOf(body) {
  const { art, arms, legs, side } = body;
  const drawings = {
    front: art, side: side.art, left: side.left?.art,
    arm: arms.art, armR: arms.artR, armSide: arms.sideArt,
    'leg.0': legs.art[0], 'leg.1': legs.art[1], legSide: legs.sideArt,
    leftArm: side.left?.arm, leftLeg: side.left?.leg,
  };
  for (const [view, drawing, ring] of [
    ['front', body, 'behind'], ['side', side, 'sideBehind'], ['left', side.left, 'leftBehind'],
  ]) {
    for (const [size, sized] of Object.entries(drawing?.sized ?? {})) drawings[`${view}@${size}`] = sized.art;
    for (const [index, [, , rows]] of (drawing?.behind ?? []).entries()) drawings[`${ring}.${index}`] = rows;
  }
  return Object.fromEntries(Object.entries(drawings).filter(([, rows]) => rows));
}

function* poses(design, eyesList = ['center']) {
  const sizes = new Map(Object.values(shapesOf(design)).map(shape => [JSON.stringify(shape), shape]));
  const angles = ['side', 0, 2, 3, 5];
  for (const dimensions of sizes.values()) for (const view of ['front', 'side']) {
    for (const face of [1, -1]) for (const eyes of eyesList) {
      for (const armL of angles) for (const armR of angles) {
        yield { ...dimensions, view, face, eyes, armL, armR, legs: 'stand' };
      }
    }
  }
}

const paintMark = value => value === '.' || value === undefined ? '.' : value;
const pointText = ({ view, face, bw, bh, armL, armR, eyes }) =>
  `${view} ${face} ${bw}x${bh} arms=${armL},${armR} eyes=${eyes}`;

function pixelLists(rig) {
  return [rig.px, ...rig.layers.filter(layer => layer.limb).map(layer => layer.limb.px)];
}

// Trace each source drawing through the rig with ordinary palette letters.
function markedDesign(design) {
  const marked = copy(stripInk(design));
  const drawings = drawingsOf(marked.body);
  const markers = new Map();
  const byCell = new Map();
  for (const [drawing, grid] of Object.entries(design.body.ink.drawings)) {
    const rows = drawings[drawing];
    assert.ok(rows, drawing);
    assert.equal(grid.length, rows.length, drawing);
    for (const [row, line] of grid.entries()) {
      assert.equal(line.length, rows[row].length, drawing);
      for (const [col, paint] of [...line].entries()) {
        if (paint === '.') continue;
        const under = rows[row][col];
        assert.notEqual(under, '.', `${drawing} ${col},${row}`);
        const pair = under + paint;
        if (!byCell.has(pair)) {
          const marker = String.fromCharCode(0x600 + markers.size);
          byCell.set(pair, marker);
          markers.set('@' + marker, ['@' + under, paint]);
          marked.body.palette[marker] = marked.body.palette[under];
        }
        rows[row] = rowWith(rows[row], col, byCell.get(pair));
      }
    }
  }
  return { marked, markers };
}

function checkRenderedPaint(design, context) {
  const { marked, markers } = markedDesign(design);
  const figure = applyPlan(named(design));
  const traced = applyPlan(named(marked));
  const original = lookFor(figure, 'original');
  let seen = 0;
  let turned = 0;
  for (const pose of poses(figure)) {
    const rig = buildCompanion(figure, pose, 0);
    const actual = pixelLists(rig).map(pixels => pixels.map(([x, y, tag, paint]) => [x, y, tag, paintMark(paint)]));
    const expected = pixelLists(buildCompanion(traced, pose, 0)).map(pixels => pixels.map(([x, y, tag]) =>
      [x, y, ...(markers.get(tag) ?? [tag, '.'])]));
    assert.deepEqual(actual, expected, `${context}: ${pointText(pose)}`);
    for (const [x, y, tag, paint] of actual.flat()) {
      if (paint === '.') continue;
      assert.equal(original.color(tag, x, y, 0, paint), design.body.ink.colors[paint], context);
      seen++;
    }
    turned += rig.layers.filter(layer => layer.limb?.angle).length;
  }
  assert.ok(seen && turned, context);
}

function checkFromParts(result, painted) {
  const grid = inkOf(result).drawings;
  const { front, right, left } = painted;
  assert.deepEqual(grid.front, [...front.head, ...front.body], 'front');
  assert.deepEqual(grid.arm, reverseRows(front.armR), 'front right arm');
  assert.deepEqual(grid.armR, front.armL, 'front left arm');
  assert.deepEqual(grid['leg.0'], front.legR, 'front right leg');
  assert.deepEqual(grid['leg.1'], front.legL, 'front left leg');
  assert.deepEqual(grid.armSide, right.arm, 'right arm');
  assert.deepEqual(grid.legSide, right.leg, 'right leg');
  assert.deepEqual(grid.leftArm, left.arm, 'left arm');
  assert.deepEqual(grid.leftLeg, left.leg, 'left leg');
  for (const [drawing, part] of [['side', right], ['left', left]]) {
    for (const [row, line] of part.body.entries()) {
      assert.equal(grid[drawing][8 + row], `..${line}..`, `${drawing} jacket row ${row}`);
    }
  }
}

function* axisSamples(before, after, index = 0, chosen = []) {
  if (index === before) {
    if (chosen.length === after) yield chosen;
    return;
  }
  const copies = after < before ? [0, 1] : after > before ? [1, 2] : [1];
  for (const count of copies) {
    const next = [...chosen, ...Array(count).fill(index)];
    const remaining = before - index - 1;
    const min = after < before ? 0 : remaining;
    const max = after > before ? remaining * 2 : remaining;
    if (next.length + min <= after && next.length + max >= after) {
      yield* axisSamples(before, after, index + 1, next);
    }
  }
}

function checkResize(design, context) {
  const drawings = drawingsOf(design.body);
  const ink = design.body.ink.drawings;
  const blank = rows => rows.map(row => '.'.repeat(row.length));
  const take = (rows, ys, xs) => ys.map(y => xs.map(x => rows[y][x]).join('')).join('\n');
  for (const [drawing, resized] of Object.entries(drawings)) {
    if (!drawing.includes('@')) continue;
    const view = drawing.split('@')[0];
    const original = drawings[view];
    const art = resized.join('\n');
    const paint = (ink[drawing] ?? blank(resized)).join('\n');
    const originalPaint = ink[view] ?? blank(original);
    const cols = [...axisSamples(original[0].length, resized[0].length)];
    let match = false;
    for (const ys of axisSamples(original.length, resized.length)) {
      if (cols.some(xs => take(original, ys, xs) === art && take(originalPaint, ys, xs) === paint)) {
        match = true;
        break;
      }
    }
    assert.ok(match, `${context}: ${drawing} samples the art and paint at the same rows and columns`);
  }
}

for (const name of Object.keys(pictures)) {
  test(`Every thirteenth square on the ${name} stays with its pixel through views, sizes, and arm turns.`, async () => {
    const colorByView = { front: a, right: b, left: c };
    const painted = sourceGrids(openParts(name, {}), (view, part, col, row, width) =>
      (row * width + col) % 13 === 0 ? colorByView[view] : '.');
    const first = await open(name, { colors, painted });
    assert.deepEqual(first.source.painted, painted);
    checkFromParts(first, painted);
    checkResize(first.design, name);
    checkRenderedPaint(first.design, name);
    const choices = { eyes: { c: 1, r: 6, w: 2, h: 1 }, arms: first.notes.arms === 'slim' ? 'wide' : 'slim' };
    const again = await reopenSkin(first.source, choices);
    assert.deepEqual(again.source.painted, painted);
    assert.deepEqual(again.source.eyes, choices.eyes);
    assert.equal(again.source.arms, choices.arms);
    checkFromParts(again, painted);
    checkResize(again.design, name);
    checkRenderedPaint(again.design, `${name} after changing eyes and arms`);
  });
}

test('Unused colors and dots leave all six companions exactly as they were before painting.', async () => {
  for (const name of Object.keys(pictures)) {
    const base = await open(name);
    const painted = sourceGrids(openParts(name, {}), () => '.');
    assert.equal(JSON.stringify((await open(name, { colors, painted })).design), JSON.stringify(base.design), name);
    assert.equal(JSON.stringify((await open(name, { colors })).design), JSON.stringify(base.design), name);
  }
});

test('Coloring parts of a skin leaves the imported body exactly as it was.', async () => {
  for (const name of Object.keys(pictures)) {
    const base = await open(name);
    const painted = sourceGrids(openParts(name, {}), (view, part, col, row) => view !== 'left' && col === 0 && row === 0 ? a : '.');
    delete painted.left;
    const colored = await open(name, { colors, painted });
    assert.ok(inkOf(colored));
    assert.equal(JSON.stringify(stripInk(colored.design)), JSON.stringify(base.design), name);
  }
});

test('Only colors visible somewhere on the companion are offered as its paint.', async () => {
  const result = await open('gardener', { colors, painted: only('front', 'body', 8, 5, 0, 0) });
  assert.deepEqual(inkOf(result).colors, { [a]: colors[a] });
  assert.deepEqual(result.source.colors, colors);
});

test('The hood square at the corner of the face also colors the adjoining pieces of the head ring.', async () => {
  const result = await open('keeper', { colors, painted: only('front', 'head', 8, 8, 0, 0) });
  const ink = inkOf(result).drawings;
  assert.equal(ink.front[0], a + '.......');
  assert.deepEqual(ink['behind.0'], [a + '.......']);
  assert.deepEqual(ink['behind.1'], [a, '.', '.', '.', '.', '.', '.', '.']);
  const rig = buildCompanion(result.design, { ...shapesOf(result.design).normal, view: 'front', face: 1, eyes: 'center', legs: 'stand' }, 0);
  assert.equal(rig.px.filter(square => square[3] === a).length, 3);
});

test('Two colored hood squares still show in the face columns when viewed from each side.', async () => {
  const ordinary = await open('courier');
  const picture = { ...pictures.courier, data: pictures.courier.data.slice() };
  for (let row = 48; row < 64; row++) for (let col = 32; col < 64; col++) {
    const offset = (row * 64 + col) * 4;
    if (picture.data[offset + 3]) picture.data.set([19, 170, 90, 255], offset);
  }
  const png = await encodePng(picture);
  const ownLeft = await openSkin(png, { confirmed: true });
  assert.equal(ordinary.design.body.side.left, undefined);
  assert.ok(ownLeft.design.body.side.left);
  const painted = only('front', 'head', 8, 8, 1, 0);
  painted.front.head[0] = '.' + a + b + '..' + b + a + '.';
  for (const [image, unpainted] of [[bytes.courier, ordinary], [png, ownLeft]]) {
    const body = unpainted.design.body;
    const result = await openSkin(image, { confirmed: true, colors, painted });
    for (const [drawing, side] of [['side', body.side], ['left', body.side.left]]) {
      if (!side) continue;
      const faceColumns = drawing === 'side' ? [1, 2] : [6, 5];
      assert.deepEqual([...side.art[0].slice(6)].map(letter => body.palette[letter]),
        faceColumns.map(col => body.palette[body.art[0][col]]), drawing);
      assert.equal(inkOf(result).drawings[drawing]?.[0], '......' + a + b, drawing);
    }
  }
});

test('The open eye takes the darkest face pixel’s paint and loses it when blinking or glancing.', async () => {
  const painted = only('front', 'head', 8, 8, 2, 4);
  painted.front.head[4] = '.' + b + a + '.....';
  const result = await open('gardener', { colors, painted });
  const { design } = result;
  assert.equal(inkOf(result).drawings.side[4][6], a);
  const show = (view, eyes) => buildCompanion(design, {
    ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], view, face: 1, eyes, legs: 'stand',
  }, 0).px.filter(square => square[3] === a || square[3] === b);
  assert.equal(show('front', 'center').length, 2);
  assert.equal(show('side', 'center').length, 1);
  assert.equal(show('front', 'closed').length, 0);
  assert.equal(show('side', 'closed').length, 0);
  assert.equal(show('front', 'left').length, 0);
});

test('A distinct left side keeps the face’s eye paint when there is no left paint grid.', async () => {
  const result = await open('gardener', { colors, painted: only('front', 'head', 8, 8, 5, 4) });
  assert.ok(result.design.body.side.left);
  assert.equal(inkOf(result).drawings.left?.[4]?.[6], a);
});

test('A mirrored left profile carries the right profile’s paint to the matching screen square.', async () => {
  const result = await open('keeper', { colors, painted: only('right', 'body', 4, 5, 0, 0) });
  const { design } = result;
  assert.equal(design.body.side.left, undefined);
  const show = face => buildCompanion(design, {
    ...shapesOf(design).side, view: 'side', face, eyes: 'center', legs: 'stand',
  }, 0).px.filter(square => square[3] === a);
  const right = show(1), left = show(-1);
  assert.equal(right.length, 1);
  const [col, row, tag] = right[0];
  assert.deepEqual(left, [[-col - 1, row, tag, a]]);
});

test('Coloring only the left sleeve gives a mirrored companion a separate left profile with the same head ring.', async () => {
  const original = (await open('keeper')).design.body;
  assert.equal(original.side.left, undefined);
  const result = await open('keeper', { colors, painted: only('left', 'arm', 2, 5, 1, 0) });
  const { side } = result.design.body;
  assert.deepEqual(side.left.art, original.side.art);
  assert.deepEqual(side.left.behind, original.side.behind);
  assert.deepEqual(side.left.arm, original.arms.sideArt);
  assert.deepEqual(side.left.leg, original.legs.sideArt);
  assert.equal(inkOf(result).drawings.leftArm[0], '.' + a);
  assert.equal(inkOf(result).drawings.armSide, undefined);
  assert.ok(checkPlayer(named(result.design)));
});

test('A person can color the two mirrored legs and sleeves on an old skin independently.', async () => {
  const painted = { front: {
    ...only('front', 'armR', 2, 5, 0, 4, a).front,
    ...only('front', 'armL', 2, 5, 0, 4, b).front,
    ...only('front', 'legR', 4, 3, 0, 2, b).front,
    ...only('front', 'legL', 4, 3, 0, 2, a).front,
  } };
  const result = await open('keeper', { colors, painted });
  assert.equal(inkOf(result).drawings.arm[4], '.' + a);
  assert.equal(inkOf(result).drawings.armR[4], b + '.');
  assert.equal(inkOf(result).drawings['leg.0'][2], b + '...');
  assert.equal(inkOf(result).drawings['leg.1'][2], a + '...');
  checkRenderedPaint(result.design, 'independently painted old limbs');
});

test('A paint stripe at the center of the face doubles in the wider drawing and leaves its neighbors alone.', async () => {
  const result = await open('gardener', { colors, painted: only('front', 'head', 8, 8, 4, 6) });
  const ink = inkOf(result).drawings;
  for (const size of ['9x12', '9x11']) {
    assert.deepEqual(ink[`front@${size}`].filter(row => row.includes(a)), ['....' + a + a + '...'], size);
  }
});

test('A painted sleeve follows its chosen sleeve color in every shared skin while a second square keeps its own underlying color.', async () => {
  const parts = openParts('gardener', {});
  const painted = only('front', 'armL', 2, 5, 0, 4);
  painted.front.armL[4] = a + b;
  const follows = { [a]: { part: 'arm', color: parts.front.armL[0][0].color } };
  const result = await open('gardener', { colors, painted, follows });
  const design = applyPlan(named(result.design));
  const bare = applyPlan(named((await open('gardener')).design));
  const followLetter = design.body.arms.artR[0][0];
  assert.equal(design.body.ink.follows[a], followLetter);
  const skins = skinsFor(design);
  assert.ok(skins.includes('gold') && skins.includes('rainbow'));
  let different = 0;
  for (const skin of skins) for (const now of [0, 173, 419]) {
    const look = lookFor(design, skin), under = lookFor(bare, skin);
    const square = (figure, worn, col, row) => squareColor({ design: figure, look: worn }, 'armR', col, row, now);
    const first = square(design, look, 0, 4), second = square(design, look, 1, 4);
    assert.equal(first, skin === 'original' ? colors[a] : under.color('@' + followLetter, 0, 4, now), `${skin} at ${now}`);
    assert.equal(second, skin === 'original' ? colors[b] : square(bare, under, 1, 4), `${skin} at ${now}`);
    if (skin !== 'original' && first !== square(bare, under, 0, 4)) different++;
  }
  assert.ok(different > 0, 'the follower and underlying colors differ in shared skins');
});

test('A sleeve color that the import merges can still be followed in other skins.', async () => {
  let example;
  for (const name of Object.keys(pictures)) {
    const { design } = await open(name);
    const sleeve = openParts(name, {}).front.armL;
    for (const [row, cells] of sleeve.entries()) for (const [col, pixel] of cells.entries()) {
      const expected = design.body.arms.artR[row][col];
      if (!Object.values(design.body.palette).includes(pixel.color) && design.body.paint?.includes(expected)) {
        example ??= { name, row, col, color: pixel.color, expected };
      }
    }
  }
  assert.ok(example, 'a visible sleeve color was merged');
  const { name, row, col, color, expected } = example;
  const painted = only('front', 'armL', 2, 5, col, row);
  const result = await open(name, { colors, painted, follows: { [a]: { part: 'arm', color } } });
  assert.equal(inkOf(result).follows[a], expected, `${name} sleeve ${col},${row} in ${color}`);
});

const normal = await open('gardener', {
  colors, painted: only('front', 'body', 8, 5, 0, 0),
  follows: { [a]: { part: 'arm', color: openParts('gardener', {}).front.armL[0][0].color } },
});
const made = { design: named(normal.design), source: normal.source };
const saved = writeMade(made);
const options = { id: ID, source: true };
const playId = number => ID.slice(0, -2) + String(number).padStart(2, '0');
const playColors = { [a]: colors[a] };
const play = {
  id: ID, name: 'Wing dance', as: 'idle', view: 'front', times: 1,
  pictures: [{ art: ['....', '.' + a + a + '.', '.' + a + a + '.', '....'], ms: 100 }],
};

function stranger(change) {
  const file = JSON.parse(saved);
  change(file);
  return JSON.stringify(file);
}

function expectLocked(change, description) {
  const incoming = stranger(({ source }) => change(source));
  const held = Buffer.from(incoming, 'utf8');
  const read = readKept(held.toString('utf8'), options);
  assert.equal(read.kind, 'companion', description);
  assert.equal(read.locked, true, description);
  assert.deepEqual(read.design, made.design, description);
  assert.deepEqual(held, Buffer.from(incoming, 'utf8'), description);
  return read.source;
}

function sourceAccepted(change, description) {
  const incoming = stranger(({ source }) => change(source));
  const { problem, locked, source } = readMade(incoming, options);
  assert.deepEqual([problem, locked], [undefined, undefined], description);
  assert.deepEqual(source, JSON.parse(incoming).source, description);
}

function expectRefused(change, description) {
  const incoming = stranger(({ design }) => change(design));
  const design = JSON.parse(incoming).design;
  assert.equal(Boolean(checkPlayer(design)), false, description);
  assert.deepEqual(readMade(incoming, options), { problem: 'refused' }, description);
  assert.deepEqual(readKept(incoming, options), { problem: 'refused' }, description);
}

test('A painted file opens with the same design and source and writes the same bytes again.', async () => {
  const result = await open('gardener', {
    ...normal.source, colors: { ...colors, ...playColors }, plays: [play], picks: { idle: [ID, playId(2)] },
  });
  const expectedPlay = cleanPlay(play, colors).play;
  assert.ok(expectedPlay);
  assert.deepEqual(result.source.plays, [expectedPlay]);
  assert.deepEqual(result.source.picks, { idle: [ID, playId(2)] });
  assert.equal(result.design.plays, undefined);
  const original = { design: named(result.design), source: result.source };
  const text = writeMade(original);
  assert.deepEqual(readMade(text, options), original);
  assert.deepEqual(readKept(text, options), { kind: 'companion', locked: false, ...original });
  assert.equal(writeMade(readMade(text, options)), text);
  const again = await reopenSkin(result.source, { eyes: 'none', arms: 'wide' });
  for (const field of ['colors', 'follows', 'painted', 'plays', 'picks']) {
    assert.deepEqual(again.source[field], result.source[field], field);
  }
  assert.equal(again.source.skin, result.source.skin);
});

test('The original saved skin still opens and writes the same bytes.', async () => {
  const text = await readFile(new URL('skin/saved-1.json', import.meta.url), 'utf8');
  const older = readMade(text, { source: true });
  assert.equal(older.locked, undefined);
  assert.equal(older.design.body.ink, undefined);
  assert.equal(writeMade(older), text);
});

test('A stranger’s file can carry 32 solid paint colors and is locked at 33.', () => {
  const palette = count => Object.fromEntries(letters.slice(0, count).map((letter, index) =>
    [letter, '#' + (0xff0020 + index).toString(16).toUpperCase()]));
  sourceAccepted(source => { source.colors = palette(32); }, '32 colors');
  const held = expectLocked(source => { source.colors = palette(33); }, '33 colors');
  assert.equal(Object.keys(held.colors).length, 32);
  for (const value of [null, [], 32, 'red']) expectLocked(source => { source.colors = value; }, JSON.stringify(value));
});

test('Only the first 16 paint letters stay on squares when a stranger uses 17 in reverse order.', async () => {
  const palette = Object.fromEntries(letters.slice(0, 17).reverse().map((letter, i) =>
    [letter, '#' + (0x123400 + i).toString(16).toUpperCase()]));
  const grid = count => rowsOf(8, 8, (col, row) => {
    const index = row * 8 + col;
    return index < count ? letters[count - index - 1] : '.';
  });
  const add = (source, count) => {
    delete source.follows;
    source.colors = palette;
    source.painted = { front: { head: grid(count) } };
  };
  sourceAccepted(source => add(source, 16), '16 painted letters');
  const held = expectLocked(source => add(source, 17), '17 painted letters');
  const expected = grid(17).map(row => row.replaceAll(letters[16], '.'));
  assert.deepEqual(held.painted.front.head, expected);
  const result = await open('gardener', { colors: palette, painted: { front: { head: grid(17) } } });
  assert.deepEqual(inkOf(result).drawings.front.slice(0, 8), expected);
});

test('A stranger’s file can name every paintable view and part with exactly its own row and column counts.', () => {
  const grids = sourceGrids(openParts('gardener', {}), () => a);
  sourceAccepted(source => { source.painted = grids; }, 'all view and part sizes');
  for (const [view, parts] of Object.entries(grids)) for (const [part, rows] of Object.entries(parts)) {
    for (const invalid of [[...rows, rows[0]], rows.slice(1), [rows[0] + a, ...rows.slice(1)],
      [rows[0].slice(1), ...rows.slice(1)], [1, ...rows.slice(1)], {}, '...', null]) {
      const description = `${view}.${part}=${JSON.stringify(invalid)}`;
      const held = expectLocked(source => { source.painted = { [view]: { [part]: invalid } }; }, description);
      assert.equal(held?.painted?.[view]?.[part], undefined, description);
    }
  }
});

test('A wrong paint letter drops that part and leaves a valid part in the same stranger’s file.', () => {
  const good = only('front', 'body', 8, 5, 0, 0).front.body;
  for (const wrong of ['?', '☃', letters.at(-1), ' ']) {
    const held = expectLocked(source => {
      source.painted.front.head = rowsOf(8, 8, (col, row) => col === 0 && row === 0 ? wrong : '.');
    }, wrong);
    assert.deepEqual(held.painted, { front: { body: good } }, wrong);
  }
  for (const value of [3, null, [], '.']) {
    expectLocked(source => { source.painted = value; }, JSON.stringify(value));
    expectLocked(source => { source.painted.right = value; }, JSON.stringify(value));
  }
});

test('A follower can name any of the four parts and locks the file if its part, paint letter, or solid color is wrong.', () => {
  for (const part of ['head', 'body', 'arm', 'leg']) {
    sourceAccepted(source => { source.follows = { [a]: { part, color: '#ABCDEF' } }; }, part);
  }
  const good = made.source.follows[a];
  for (const wrong of [{ ...good, part: 'legL' }, { ...good, part: 0 }, { ...good, color: '#00112280' },
    { ...good, color: '#123' }, { ...good, color: true }, { ...good, extra: true },
    { part: 'arm' }, { color: '#001122' }, 'arm', null, [], {}]) {
    const held = expectLocked(source => { source.follows[b] = wrong; }, JSON.stringify(wrong));
    assert.deepEqual(held.follows, wrong?.extra ? { [a]: good, [b]: good } : { [a]: good });
  }
  for (const value of [[], null, true, 'red']) expectLocked(source => { source.follows = value; }, JSON.stringify(value));
  expectLocked(source => { source.follows[letters.at(-1)] = good; }, 'undeclared follower');
});

test('Only solid six-digit paint colors survive in a stranger’s source.', () => {
  for (const wrong of ['#00112200', '#001122FF', '#123', '001122', '#00zz22', 1, [], null]) {
    const held = expectLocked(source => { source.colors[b] = wrong; }, JSON.stringify(wrong));
    assert.equal(held.colors[b], undefined);
    assert.equal(held.colors[a], colors[a]);
  }
});

test('Prototype property names cannot stand for a paint letter, part, view, or drawing.', () => {
  for (const word of ['__proto__', 'constructor', 'toString']) {
    const put = (object, value) => Object.defineProperty(object, word, { value, enumerable: true, configurable: true });
    const grid = made.source.painted.front.body;
    const target = made.source.follows[a];
    for (const [location, change] of [
      ['source color', source => put(source.colors, '#123456')],
      ['source follower letter', source => put(source.follows, target)],
      ['source followed part', source => { source.follows[a].part = word; }],
      ['source view', source => put(source.painted, { body: grid })],
      ['source part', source => put(source.painted.front, grid)],
    ]) expectLocked(change, `${location}: ${word}`);
    for (const [location, change] of [
      ['ink color', ink => put(ink.colors, '#123456')],
      ['ink drawing', ink => put(ink.drawings, ink.drawings.front)],
      ['ink follower letter', ink => put(ink.follows, ink.follows[a])],
      ['body follower letter', ink => { ink.follows[a] = word; }],
    ]) expectRefused(design => change(design.body.ink), `${location}: ${word}`);
  }
});

test('Sixteen different animations can wait in a painted file and a seventeenth locks it.', () => {
  const plays = Array.from({ length: 17 }, (_, i) => ({ ...play, id: playId(i + 1) }));
  sourceAccepted(source => { source.plays = plays.slice(0, 16); }, '16 plays');
  const held = expectLocked(source => { source.plays = plays; }, '17 plays');
  assert.equal(held.plays.length, 16);
  for (const value of [null, 'idle', {}, 1, [false]]) expectLocked(source => { source.plays = value; }, JSON.stringify(value));
});

test('A repeated animation ID locks the file and keeps the first animation.', () => {
  const held = expectLocked(source => { source.plays = [play, { ...play, name: 'Other' }]; }, 'repeated play ID');
  assert.deepEqual(held.plays, [play]);
});

test('Animation pictures and times at their documented limits can wait with the skin.', () => {
  const rect = (width, height) => rowsOf(width, height, () => a);
  const frame = (ms, width = 4, height = 4) => ({ ms, art: rect(width, height) });
  for (const pictures of [[frame(80)], [frame(5000, 48, 48)], Array.from({ length: 24 }, () => frame(80))]) {
    sourceAccepted(source => { source.plays = [{ ...play, pictures }]; }, `${pictures.length} frames at ${pictures[0].ms} ms`);
  }
  for (const pictures of [[], [frame(79)], [frame(5001)], [frame('80')], [frame(80, 49, 48)], [frame(80, 50, 48)], [frame(80, 48, 49)],
    Array.from({ length: 25 }, () => frame(80)), [frame(80), frame(80, 6, 4)], [null], {}, [{ ...frame(80), art: ['????'] }]]) {
    const held = expectLocked(source => { source.plays = [{ ...play, pictures }]; }, `invalid pictures: ${JSON.stringify(pictures).slice(0, 160)}`);
    assert.equal(held?.plays?.length ?? 0, 0);
  }
});

test('A source animation can repeat twenty times or run for twenty seconds and is dropped beyond those limits.', () => {
  const update = (source, times, durations) => {
    source.plays = [{ ...play, times, pictures: durations.map(ms => ({ ...play.pictures[0], ms })) }];
  };
  sourceAccepted(source => update(source, 20, [100]), '20 repetitions');
  sourceAccepted(source => update(source, 1, [5000, 5000, 5000, 5000]), '20 seconds');
  for (const [times, durations] of [[0, [100]], [21, [100]], ['1', [100]], [1, [5000, 5000, 5000, 4921, 80]]]) {
    const held = expectLocked(source => update(source, times, durations), JSON.stringify([times, durations]));
    assert.equal(held?.plays?.length ?? 0, 0);
  }
});

test('Twelve idle choices and their missing animations can wait in a painted source.', () => {
  const idle = Array.from({ length: 13 }, (_, i) => playId(i + 1));
  sourceAccepted(source => { source.picks = { idle: idle.slice(0, 12), walk: ID, fly: ID, sleep: ID, attack: ID }; }, '12 waiting idles');
  const held = expectLocked(source => { source.picks = { idle }; }, '13 idles');
  assert.deepEqual(held.picks.idle, idle.slice(0, 12));
  for (const picks of [null, [], 1, { idle: ID }, { idle: [1] }, { walk: [ID] }, { walk: 'missing' }, { jump: ID }]) {
    expectLocked(source => { source.picks = picks; }, JSON.stringify(picks));
  }
});

test('A later source version keeps its bytes and still shows the companion.', () => {
  assert.equal(made.source.by, 1);
  const held = expectLocked(source => { source.by = 2; }, 'version 2');
  assert.equal(held.by, 2);
  for (const value of [0, '1', null]) expectLocked(source => { source.by = value; }, JSON.stringify(value));
});

test('A stranger’s design can use 16 ink colors but a seventeenth refuses the whole companion.', () => {
  const use = (design, count) => {
    const ink = design.body.ink;
    ink.colors = Object.fromEntries(letters.slice(0, count).map((letter, index) =>
      [letter, '#' + (0xf00300 + index).toString(16).toUpperCase()]));
    ink.drawings.front = ink.drawings.front.map((row, y) => [...row].map((paint, x) =>
      letters[y * row.length + x < count ? y * row.length + x : 0]).join(''));
  };
  const incoming = stranger(({ design }) => use(design, 16));
  const back = readMade(incoming, options);
  assert.equal(Object.keys(back.design.body.ink.colors).length, 16);
  assert.deepEqual(back.design, JSON.parse(incoming).design);
  expectRefused(design => use(design, 17), '17 colors');
});

test('A stranger’s design is refused when its ink or any of its three fields has the wrong type.', () => {
  for (const value of [null, [], true, 'ink', 1]) {
    expectRefused(design => { design.body.ink = value; }, `ink=${JSON.stringify(value)}`);
    for (const field of ['colors', 'drawings', 'follows']) {
      expectRefused(design => { design.body.ink[field] = value; }, `${field}=${JSON.stringify(value)}`);
    }
  }
});

test('A stranger’s design is refused for a translucent or malformed ink color.', () => {
  for (const value of ['#010203FF', '#01020380', '#123', 'red', null, []]) {
    expectRefused(design => { design.body.ink.colors[a] = value; }, JSON.stringify(value));
  }
});

test('A body ink grid must match a drawing’s width and height exactly and use only its declared letters.', () => {
  const grid = made.design.body.ink.drawings.front;
  assert.deepEqual(readMade(writeMade({ design: made.design })).design, made.design);
  for (const value of [[...grid, grid[0]], grid.slice(1), [grid[0] + '.', ...grid.slice(1)],
    [grid[0].slice(1), ...grid.slice(1)], [42, ...grid.slice(1)], [rowWith(grid[0], 0, '?'), ...grid.slice(1)], grid.join(''), {}]) {
    expectRefused(design => { design.body.ink.drawings.front = value; }, JSON.stringify(value));
  }
  for (const drawing of ['right', 'front@8x99', 'armSide.unknown', 'front.idle', 'behind.99']) {
    expectRefused(design => { design.body.ink.drawings[drawing] = grid; }, drawing);
  }
});

test('A stranger cannot paint a transparent square in the ring around the head.', async () => {
  let example;
  for (const name of Object.keys(pictures)) {
    const { design } = await open(name);
    for (const [drawing, rows] of Object.entries(drawingsOf(design.body))) {
      if (!/behind/i.test(drawing)) continue;
      const row = rows.findIndex(line => line.includes('.'));
      if (row >= 0) example ??= { design, drawing, rows, row, col: rows[row].indexOf('.') };
    }
  }
  assert.ok(example, 'a fixture has an empty ring square');
  const { design, drawing, rows, row, col } = example;
  const grid = rows.map(line => '.'.repeat(line.length));
  const validRow = rows.findIndex(line => /[^.]/.test(line));
  grid[validRow] = rowWith(grid[validRow], rows[validRow].search(/[^.]/), a);
  const painted = named(copy(design));
  painted.body.ink = { colors: { [a]: colors[a] }, follows: {}, drawings: { [drawing]: grid } };
  assert.ok(readMade(writeMade({ design: painted })).design);
  grid[row] = rowWith(grid[row], col, a);
  assert.deepEqual(readMade(writeMade({ design: painted })), { problem: 'refused' });
});

test('A follower in a stranger’s design may name a drawn body letter but cannot name a plan letter or make an unused letter count.', () => {
  assert.ok(checkPlayer(made.design));
  const fresh = [...'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞ'].find(letter => !Object.hasOwn(made.design.body.palette, letter));
  assert.ok(fresh);
  for (const value of [fresh, '\u0240', 'arms', 1, null, []]) {
    expectRefused(design => { design.body.ink.follows[a] = value; }, JSON.stringify(value));
  }
  expectRefused(design => { design.body.ink.follows[b] = design.body.ink.follows[a]; }, 'undeclared ink letter');
  expectRefused(design => {
    design.body.palette[fresh] = '#112233';
    design.body.ink.follows[a] = fresh;
  }, 'a palette letter used only as a follower target');
});

test('A body ink cannot give every square of a letter a plain color or carry an unknown field.', () => {
  for (const value of [{ [made.design.body.main]: '#ABCDEF' }, {}, null, true]) {
    expectRefused(design => { design.body.ink.plain = value; }, JSON.stringify(value));
  }
  expectRefused(design => { design.body.ink.extra = true; }, 'extra ink field');
  expectRefused(design => { design.body.painted = made.source.painted; }, 'extra body field');
});

test('An animation or a drawing for one in a stranger’s design refuses the painted companion.', () => {
  expectRefused(design => { design.plays = [play]; }, 'animation');
  expectRefused(design => { design.plays = []; }, 'empty animation field');
  expectRefused(design => { design.body.variants = { [ID]: { art: design.body.art } }; }, 'animation drawing');
  expectRefused(design => { design.body.sized['9x12'].extra = true; }, 'other sized drawing field');
});

test('One wrong design value refuses the whole file while one wrong source value locks its original bytes.', () => {
  expectRefused(design => { design.body.arms.sleeve = -1; }, 'one wrong design value');
  const held = expectLocked(source => { source.painted.front.body[0] = '?.......'; }, 'one wrong source value');
  assert.equal(held?.painted?.front?.body, undefined);
  const text = stranger(({ source }) => { source.painted.front.body[0] = '?.......'; });
  assert.ok(text.includes('?.......'));
  assert.ok(!writeMade(readMade(text, options)).includes('?.......'));
  assert.equal(readMade(text).locked, true);
  assert.equal(readMade(text).source, null);
});

test('A repeated envelope field is detected even if a stranger spells one copy with a JSON escape.', () => {
  for (const field of ['design', 'source', 'version', '\\u0076ersion']) {
    const repeated = `{"${field}":null,` + saved.slice(1);
    assert.equal(readKept(repeated, options).problem, 'damaged', field);
  }
});

function* fieldPaths(object, base = []) {
  for (const [field, value] of Object.entries(object)) {
    const path = [...base, field];
    yield path;
    if (value && typeof value === 'object') yield* fieldPaths(value, path);
  }
}

test('One thousand random edits either refuse the file or leave a companion that draws in every pose.', t => {
  const count = Number(process.env.PAINT_OUTSIDE ?? 1000);
  assert.ok(Number.isSafeInteger(count) && count >= 1, 'PAINT_OUTSIDE must be a positive integer');
  let state = 0x7f4a7c15;
  const pick = limit => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
  const start = JSON.parse(saved);
  const paths = [...fieldPaths(start)];
  const paintPaths = [...fieldPaths(start.design.body.ink, ['design', 'body', 'ink']),
    ...fieldPaths(start.source.painted, ['source', 'painted'])];
  const mutations = [
    (parent, field) => { delete parent[field]; },
    (parent, field) => { parent[field] = [null, true, 17, [], {}, '?'][pick(6)]; },
    (parent, field, value) => {
      if (Array.isArray(value)) parent[field] = [...value, value[pick(value.length)]];
      else if (typeof value === 'string') parent[field] = rowWith(value, pick(value.length), '?');
      else parent[field] = [value];
    },
    (parent, field, value) => {
      if (value && typeof value === 'object' && !Array.isArray(value)) Object.defineProperty(value, '__proto__', { value: {}, enumerable: true });
      else parent[field] = typeof value === 'number' ? value + 1 : String(value).slice(1);
    },
  ];
  let accepted = 0, refused = 0;
  for (let i = 0; i < count; i++) {
    const changed = copy(start);
    const pool = i % 2 ? paths : paintPaths;
    const path = pool[pick(pool.length)];
    const parent = path.slice(0, -1).reduce((object, field) => object[field], changed);
    const field = path.at(-1), mutation = pick(mutations.length);
    mutations[mutation](parent, field, parent[field]);
    const incoming = JSON.stringify(changed);
    if (incoming === saved) {
      i--;
      continue;
    }
    const description = `edit ${i} at ${path.join('.')} with mutation ${mutation}`;
    const result = readMade(incoming, options);
    if (result.problem) {
      assert.ok(['refused', 'damaged', 'newer'].includes(result.problem), description);
      refused++;
      continue;
    }
    accepted++;
    const design = applyPlan(result.design);
    const look = lookFor(design, 'original');
    for (const pose of poses(design, ['center', 'closed', 'left', 'right'])) {
      assert.doesNotThrow(() => {
        const rig = buildCompanion(design, pose, 0);
        assert.ok(rig.px.length);
        for (const [col, row, tag, paint] of pixelLists(rig).flat()) {
          if (tag.startsWith('#')) continue;
          assert.ok(look.color(tag, col, row, 0, paint));
        }
      }, `${description}: ${pointText(pose)}`);
    }
  }
  if (count >= 1000) assert.ok(accepted > 0 && refused > 0);
  t.diagnostic(`${accepted} drawn, ${refused} refused`);
});
