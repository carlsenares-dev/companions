// DRAWINGS sets the number of chains. DRAWING_SEED reruns one chain by its printed seed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import {
  cleanSource, createHistory, emptySource, paint, fill, changeColor, mergeColors, hasRoomFor,
  shift, resize, flip, move, setPart, setSide, setKind, setFirm, setFacing, pickMove, viewOf,
  PAINT_LETTERS,
} from '../maker/source.js';
import { armsIn, eyeAt, foundAgain, hangingIn, headOf, legsIn } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { cleanDesign } from '../engine/design-check.js';
import { readMade, writeMade } from '../engine/made-file.js';
import { lookFor } from '../engine/skins.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { env, loadAbilities, makeStage } from './lib/pretend-stage.mjs';

const { resetPose, setShape, snapShape } = await import('../engine/companion.js');
const { travelTo } = await import('../engine/travel.js');
const { sleep } = await import('../engine/acts.js');

const NAME = 'Paper lantern';
const ID = 'my-outside00001';
const RED = '#913722', BLUE = '#285a91', GOLD = '#d19329', DARK = '#18223a', WHITE = '#ffffff';
const palette = { R: RED, B: BLUE, G: GOLD, D: DARK, W: WHITE };
const none = { how: 'none' };
const limbColors = new Set(['arms', 'hands', 'legs', 'feet']);
const marked = (boxes, extra = {}) => ({ how: 'painted', boxes, ...extra });
const sourceOf = (art, { side, kind = 'noLegs', colors = palette, front = {}, profile = {}, ...options } = {}) => ({
  plan: 'free', by: 1, kind, colors, picks: {},
  front: { art, eyes: none, arms: none, legs: none, hanging: none, ...front },
  side: side ? { from: 'drawn', art: side, eyes: none, arms: none, legs: none, hanging: none, ...profile } : { from: 'plain' },
  ...options,
});
const fixture = file => readFileSync(new URL('./maker/' + file + '.json', import.meta.url), 'utf8');
const read = text => readMade(text, { id: ID, source: true });
const inFile = (design, source) => ({ format: 'companion', version: 1, design: { ...design, id: ID, group: 'Yours' }, source });
const problem = result => assert.ok(['empty', 'flat', 'too-big'].includes(result.problem), JSON.stringify(result));
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

function checked(design) {
  const clean = cleanDesign(design, { made: true });
  assert.deepEqual(clean.notes, []);
  assert.deepEqual(clean.design, design);
  return design;
}

function built(source, name = NAME) {
  const result = build(freeze(source), { name });
  assert.ok(result.design, JSON.stringify(result));
  checked(result.design);
  return result;
}

const grid = (w, h) => Array.from({ length: h }, () => Array(w).fill(null));
const pixelsOf = (art, colors) => art.map(row => [...row].map(ch => {
  if (ch === '.') return null;
  assert.ok(Object.hasOwn(colors, ch), `no paint for ${ch}`);
  return colors[ch].toLowerCase();
}));

function crop(pixels) {
  const occupied = [];
  pixels.forEach((row, y) => row.forEach((color, x) => {
    if (color) occupied.push([x, y, color]);
  }));
  return picture(occupied);
}

function picture(pixels) {
  assert.ok(pixels.length, 'a visible picture');
  const left = Math.min(...pixels.map(([x]) => x)), top = Math.min(...pixels.map(([, y]) => y));
  const right = Math.max(...pixels.map(([x]) => x)), bottom = Math.max(...pixels.map(([, y]) => y));
  const result = grid(right - left + 1, bottom - top + 1);
  for (const [x, y, color] of pixels) result[y - top][x - left] = color;
  return result;
}

function checkRig(rig, design) {
  assert.ok(rig.px.length, 'the rig draws something');
  for (const [x, y, tag] of rig.px) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `bad point ${x},${y}`);
    assert.equal(typeof tag, 'string', `bad color at ${x},${y}`);
    if (tag.startsWith('@')) {
      const letter = tag.replace(/^@[\^_~+]?/, '');
      assert.ok(limbColors.has(letter) || Object.hasOwn(design.body.palette, letter), `no color for ${tag}`);
    }
    assert.notEqual(tag.toLowerCase(), '#ff00ff');
  }
}

function resting(design, view, face = 1, pose = {}) {
  const rig = buildCompanion(design, {
    ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], view, face, pace: 0,
    eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', ...pose,
  }, 0);
  checkRig(rig, design);
  return picture(rig.px.map(([x, y, tag]) => {
    const color = tag.startsWith('@') ? design.body.palette[tag.slice(1)] : tag === 'E' ? lookFor(design).eye : tag;   // (E: the color of its eyes)
    assert.match(color, /^#[0-9a-f]{6}$/i);
    return [x, y, color.toLowerCase()];
  }));
}

function samePicture(design, view, expected) {
  const wanted = crop(expected);
  assert.deepEqual(resting(design, view), wanted, `${view} at rest`);
  if (view === 'side') {
    assert.deepEqual(resting(design, 'side', -1), wanted.map(row => row.slice().reverse()), 'facing left');
  }
}

// The model stores a color at each square. It does not allocate or work with source letters.
function mapped(pixels, w, h, place) {
  const next = grid(w, h);
  pixels.forEach((row, y) => row.forEach((color, x) => {
    const [c, r] = place(x, y);
    if (next[r] && c >= 0 && c < w) next[r][c] = color;
  }));
  return next;
}

function flood(pixels, [x, y], color) {
  const previous = pixels[y][x];
  if (previous === color) return;
  const pending = [[x, y]];
  while (pending.length) {
    const [c, r] = pending.pop();
    if (pixels[r]?.[c] !== previous) continue;
    pixels[r][c] = color;
    pending.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
}

function inside([l, t, r, b], x, y) {
  return l <= x && x <= r && t <= y && y <= b;
}

function movePicture(pixels, box, dx, dy) {
  const next = pixels.map((row, y) => row.map((color, x) => inside(box, x, y) ? null : color));
  pixels.forEach((row, y) => row.forEach((color, x) => {
    if (color && inside(box, x, y) && next[y + dy] && x + dx >= 0 && x + dx < row.length) {
      next[y + dy][x + dx] = color;
    }
  }));
  return next;
}

function differentColor(source, color) {
  return Object.entries(source.colors).find(([, hex]) => hex.toLowerCase() !== color);
}

function generator(seed) {
  let state = seed >>> 0;
  return n => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * n);
  };
}

function randomDrawing(seed) {
  const random = generator(seed);
  const w = 5 + random(5), h = 5 + random(5);
  let source = setSide(emptySource('noLegs', w, h), { from: 'drawn' });
  const expected = { front: grid(w, h), side: grid(w, h) };
  const views = ['front', 'side'];
  const inks = [RED, BLUE, GOLD, DARK];
  for (const view of views) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (random(5) === 0) continue;
      const color = inks[random(inks.length)];
      source = paint(source, view, [[x, y]], color);
      expected[view][y][x] = color;
    }
  }

  for (let step = 0; step < 24; step++) {
    const view = views[random(2)], pixels = expected[view], width = pixels[0].length, height = pixels.length;
    const x = random(width), y = random(height);
    const box = [x, y, x + random(width - x), y + random(height - y)];
    const dx = random(5) - 2, dy = random(5) - 2;
    const ink = [...inks, null][random(inks.length + 1)];
    const before = freeze(source);
    const operation = random(9);
    try {
      switch (operation) {
        case 0:
        case 1:
          source = paint(before, view, [[x, y], [box[2], box[3]], [-1, y], [width, y]], ink);
          pixels[y][x] = pixels[box[3]][box[2]] = ink;
          break;
        case 2:
          source = fill(before, view, [x, y], ink);
          flood(pixels, [x, y], ink);
          break;
        case 3:
          source = shift(before, view, dx, dy);
          expected[view] = mapped(pixels, width, height, (c, r) => [c + dx, r + dy]);
          break;
        case 4: {
          const left = width === 4 ? 1 : dx < 0 ? -1 : 1;
          const top = height === 4 ? 1 : dy < 0 ? -1 : 1;
          source = resize(before, view, { left, top, right: 0, bottom: 0 });
          expected[view] = mapped(pixels, width + left, height + top, (c, r) => [c + left, r + top]);
          break;
        }
        case 5: {
          const across = random(2) === 0;
          source = flip(before, view, box, across ? 'across' : 'down');
          const [l, t, r, b] = box;
          expected[view] = mapped(pixels, width, height, (c, row) => {
            if (!inside(box, c, row)) return [c, row];
            return across ? [l + r - c, row] : [c, t + b - row];
          });
          break;
        }
        case 6:
          source = move(before, view, box, dx, dy);
          expected[view] = movePicture(pixels, box, dx, dy);
          break;
        case 7:
        case 8: {
          const intoColor = ink || GOLD;
          const entry = differentColor(before, intoColor);
          if (!entry) break;
          const [from, fromColor] = entry;
          const into = Object.keys(before.colors).find(key => before.colors[key].toLowerCase() === intoColor);
          if (operation === 8 && !into) break;
          source = operation === 7 ? changeColor(before, from, intoColor) : mergeColors(before, from, into);
          for (const v of views) expected[v] = expected[v].map(row => row.map(color => color === fromColor.toLowerCase() ? intoColor : color));
          break;
        }
      }
      for (const v of views) {
        assert.deepEqual(pixelsOf(viewOf(source, v).art, source.colors), expected[v], v);
      }
      assert.deepEqual(cleanSource(source), source, 'the edit remains clean');
      if (step % 8 === 7) {
        const result = build(freeze(source), { name: NAME });
        if (result.design) {
          checked(result.design);
          for (const v of views) samePicture(result.design, v, expected[v]);
        } else {
          problem(result);
          assert.ok(views.some(v => expected[v].flat().filter(Boolean).length < 4
            || expected[v].filter(row => row.some(Boolean)).length < 2
            || expected[v][0].filter((_, c) => expected[v].some(row => row[c])).length < 2), 'a substantial drawing must build');
        }
      }
    } catch (error) {
      throw new Error(`seed ${seed}, edit ${step + 1}, operation ${operation}, ${view}\n${error.message}`, { cause: error });
    }
  }
}

const saved = () => fixture('saved-free-1');
const simpleArt = ['RRRR', 'R..R', 'R.GR', 'RRRR'];
const simpleDesign = () => built(sourceOf(simpleArt)).design;

function sourceWithMarks() {
  const art = ['.......', '.DRR.B.', '.DRR.B.', '.RRR.B.', '.GRR.B.', '.......'];
  return cleanSource(sourceOf(art, {
    kind: 'legs',
    front: {
      eyes: marked([[1, 1, 1, 2]], { keep: true }),
      arms: marked([[5, 1, 5, 4], [1, 3, 1, 4]], { turn: [[11, 3], [3, 9]] }),
      legs: marked([[1, 4, 3, 4]]),
      hanging: marked([[5, 3, 5, 4]]),
      mouth: [2, 2, 3, 2], head: { cols: [1, 3], top: 1 },
    },
  }));
}

function marksIn(source) {
  const { art, ...marks } = source.front;
  return marks;
}

function hostileCases() {
  const source = sourceOf(simpleArt);
  const design = simpleDesign();
  const colors = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [String.fromCharCode(0x0400 + i), RED]));
  const proto = JSON.parse('{"__proto__":{"outsideDrawingPoison":true}}');
  const huge = 1e100;
  const sources = [
    ['wrong types', [null, 3, [], 'NaN', { ...source, front: true }, { ...source, colors: null }]],
    ['prototype keys', [{ ...source, ...proto }, { ...source, colors: { ...palette, ...proto } }]],
    ['color flood', [{ ...source, colors }]],
    ['ragged rows', [sourceOf(['RRRR', 'R', 'RRRRR', 'RRRR']), sourceOf(['RRRR', 0, null, 'RRRR'])]],
    ['missing letters', [sourceOf(['RRR☃', 'R..R', 'R.@R', 'RRRR']), sourceOf(['RRRЖ', 'R..R', 'R..R', 'RRRR'], { colors: { ...palette, Ж: GOLD } })]],
    ['out-of-range boxes', [sourceOf(simpleArt, { front: { eyes: marked([[0, 0, huge, huge], [-huge, -huge, 1, 1], ['NaN', 0, 1, 1]]) } })]],
    ['very long rows', [sourceOf(['R'.repeat(1 << 20), ...simpleArt])]],
    ['huge height', [sourceOf(simpleArt, { kind: 'floats', height: huge })]],
  ];
  const designs = [
    ['wrong types', { ...design, body: [] }],
    ['prototype keys', { ...design, body: { ...design.body, palette: { ...design.body.palette, ...proto } } }],
    ['color flood', { ...design, body: { ...design.body, palette: colors } }],
    ['ragged rows and unknown letter', { ...design, body: { ...design.body, art: ['RRR☃', '.', ...simpleArt] } }],
    ['huge shape and out-of-range mark', { ...design, shapes: { normal: [huge, huge, huge] }, body: { ...design.body, head: { cols: [-huge, huge], top: 'NaN' } } }],
    ['very long name', { ...design, name: 'x'.repeat(1 << 20) }],
  ];
  const cases = [];
  for (const [label, examples] of sources) for (const [i, example] of examples.entries()) {
    cases.push([`cleanSource: ${label} ${i + 1}`, () => {
      const cleaned = cleanSource(example);
      if (cleaned === null) return;
      assert.deepEqual(cleanSource(cleaned), cleaned);
      for (const v of [cleaned.front, cleaned.side].filter(v => v?.art)) {
        assert.ok(v.art.every(row => row.length === v.art[0].length));
        pixelsOf(v.art, cleaned.colors);
      }
      const result = build(cleaned, { name: NAME });
      if (result.design) checked(result.design);
      else problem(result);
    }]);
    const file = inFile(design, example);
    const input = JSON.stringify(file);
    cases.push([`readMade source: ${label} ${i + 1}`, () => {
      const opened = read(input);
      if (opened.problem) assert.ok(['damaged', 'refused'].includes(opened.problem));
      else {
        assert.deepEqual(opened.design, file.design);
        if (example != null && !isDeepStrictEqual(opened.source, example)) {
          assert.equal(opened.locked, true);
        }
      }
    }]);
  }
  for (const [label, designInput] of designs) {
    const input = JSON.stringify(inFile(designInput, source));
    cases.push([`readMade design: ${label}`, () => {
      const opened = read(input);
      if (opened.design) {
        assert.equal(opened.locked, true);
        const { id, group, ...body } = opened.design;
        checked(body);
      } else assert.ok(['damaged', 'refused'].includes(opened.problem));
    }]);
  }
  for (const input of ['{"version":NaN}', '{"format":"companion","version":1,"design":NaN}', ' '.repeat(1 << 20)]) {
    cases.push([`readMade invalid text (${input.length} characters)`, () => assert.equal(read(input).problem, 'damaged')]);
  }
  return cases;
}

if (!isMainThread) {
  for (const [label, run] of hostileCases()) {
    parentPort.postMessage({ start: label });
    const start = performance.now();
    let error = null;
    try {
      run();
      assert.equal(Object.prototype.outsideDrawingPoison, undefined);
    } catch (failure) {
      error = String(failure);
    }
    parentPort.postMessage({ label, ms: performance.now() - start, error });
  }
}

if (isMainThread && process.env.DRAWING_SEED === undefined) {
  test('a bucket follows four-connected squares and palette changes reach both drawings', () => {
    let source = emptySource('noLegs', 4, 4);
    source = paint(source, 'front', [[0, 0], [1, 0], [0, 1], [1, 1], [2, 2], [3, 2], [2, 3], [3, 3]], RED);
    source = setSide(source, { from: 'drawn' });
    source = fill(freeze(source), 'front', [0, 0], BLUE);
    const blue = Object.keys(source.colors).find(ch => source.colors[ch] === BLUE);
    source = changeColor(freeze(source), blue, GOLD);
    const red = Object.keys(source.colors).find(ch => source.colors[ch] === RED);
    source = paint(freeze(source), 'side', [[2, 2]], GOLD);
    source = mergeColors(freeze(source), red, blue);
    const want = pixelsOf(['GG..', 'GG..', '..GG', '..GG'], palette);
    const { design } = built(source);
    for (const view of ['front', 'side']) {
      assert.deepEqual(pixelsOf(viewOf(source, view).art, source.colors), want);
      samePicture(design, view, want);
    }
    assert.equal(paint(source, 'front', [[0, 0]], GOLD), source);
    assert.equal(fill(source, 'front', [0, 0], GOLD), source);
    assert.ok(hasRoomFor(source, RED));
  });

  test('shift and cut or grow edges carry every mark and half-square arm dots', () => {
    const source = freeze(sourceWithMarks());
    const shifted = shift(source, 'front', -1, 1);
    assert.deepEqual(marksIn(shifted), {
      eyes: marked([[0, 2, 0, 3]], { keep: true }),
      arms: marked([[4, 2, 4, 5], [0, 4, 0, 5]], { turn: [[9, 5], [1, 11]] }),
      legs: marked([[0, 5, 2, 5]]), hanging: marked([[4, 4, 4, 5]]),
      mouth: [1, 3, 2, 3], head: { cols: [0, 2], top: 2 },
    });
    const resized = resize(source, 'front', { left: -2, top: -2, right: 1, bottom: 1 });
    const marks = marksIn(resized);
    assert.deepEqual(marks.eyes.boxes ?? [], []);
    assert.deepEqual(marks.arms, marked([[3, 0, 3, 2]], { turn: [null] }));
    assert.deepEqual(marks.legs, marked([[0, 2, 1, 2]]));
    assert.deepEqual(marks.hanging, marked([[3, 1, 3, 2]]));
    assert.deepEqual(marks.mouth, [0, 0, 1, 0]);
    assert.deepEqual(marks.head, { cols: [0, 1], top: 0 });
    assert.equal(resized.side, source.side);
    const off = shift(source, 'front', -7, 0);
    for (const part of ['arms', 'legs', 'eyes', 'hanging']) assert.deepEqual(off.front[part].boxes ?? [], [], part);
    assert.equal(off.front.mouth, undefined);
    assert.equal(off.front.head, undefined);
  });

  test('flipping and moving the whole marked selection carry boxes and their dots', () => {
    const source = freeze(sourceWithMarks());
    const flipped = flip(source, 'front', [1, 1, 5, 4], 'across');
    const marks = marksIn(flipped);
    assert.deepEqual(marks.eyes, marked([[5, 1, 5, 2]], { keep: true }));
    assert.deepEqual(marks.arms, marked([[1, 1, 1, 4], [5, 3, 5, 4]], { turn: [[3, 3], [11, 9]] }));
    assert.deepEqual(marks.legs, marked([[3, 4, 5, 4]]));
    assert.deepEqual(marks.hanging, marked([[1, 3, 1, 4]]));
    assert.deepEqual(marks.mouth, [3, 2, 4, 2]);
    assert.deepEqual(marks.head, { cols: [3, 5], top: 1 });
    const moved = move(freeze(flipped), 'front', [1, 1, 5, 4], 3, -2);
    assert.deepEqual(moved.front.eyes.boxes ?? [], []);
    assert.deepEqual(moved.front.arms, marked([[4, 0, 4, 2]], { turn: [null] }));
    assert.deepEqual(moved.front.legs, marked([[6, 2, 6, 2]]));
    assert.deepEqual(moved.front.hanging, marked([[4, 1, 4, 2]]));
    assert.deepEqual(moved.front.mouth, [6, 0, 6, 0]);
    assert.equal(moved.front.head, undefined);
  });

  test('an arm clipped at the left edge still flips vertically with its dot', () => {
    const source = cleanSource(sourceOf(['RR..', 'RB..', '....', '....'], {
      front: { arms: marked([[0, 0, 1, 1]], { turn: [[3, 1]] }) },
    }));
    const clipped = shift(freeze(source), 'front', -1, 0);
    const result = flip(freeze(clipped), 'front', [0, 0, 1, 2], 'down');
    assert.deepEqual(result.front.art, ['....', 'B...', 'R...', '....']);
    assert.deepEqual(result.front.arms, marked([[0, 1, 0, 2]], { turn: [[1, 5]] }));
  });

  test('a first-version file rebuilds and a second save gives the same bytes', () => {
    const original = JSON.parse(saved());
    const opened = readMade(saved(), { id: original.design.id, source: true });
    assert.deepEqual(opened, { design: original.design, source: original.source });
    const { id, group, ...design } = opened.design;
    // (Since then a design also says where its mouth is.)
    const { mouths, side: { mouths: aside, ...side }, ...body } = built(opened.source, design.name).design.body;
    assert.deepEqual([body, side], (({ side, ...body }) => [body, side])(design.body));
    assert.deepEqual([mouths.length, aside.length], [1, 1]);
    const first = writeMade(opened);
    const again = readMade(first, { id, source: true });
    assert.deepEqual(again, opened);
    assert.equal(writeMade(again), first);
  });

  test('saved auto boxes open unchanged', () => {
    const source = sourceOf(['RRRRRR', 'RDRRDR', 'RRRRRR', '.R..R.'], {
      kind: 'legs', front: { eyes: { how: 'auto', boxes: [[0, 0, 0, 0]] }, legs: { how: 'auto', boxes: [[1, 3, 1, 3], [4, 3, 4, 3]] } },
    });
    const design = simpleDesign();
    const file = inFile(design, source);
    const text = JSON.stringify(file);
    const opened = read(text);
    assert.equal(opened.locked, undefined);
    assert.deepEqual(opened.design, file.design);
    assert.deepEqual(opened.source.front.eyes, source.front.eyes);
    assert.deepEqual(opened.source.front.legs, source.front.legs);
    assert.deepEqual(readMade(text, { id: ID }), { design: opened.design, source: null });
    assert.deepEqual(foundAgain(opened.source, 'front', opened.source), opened.source);
    const changed = paint(freeze(opened.source), 'front', [[2, 3]], RED);
    const guessed = foundAgain(changed, 'front', opened.source);
    assert.deepEqual(guessed.front.art, changed.front.art);
    assert.deepEqual(guessed.front.legs.boxes, [[1, 3, 2, 3], [4, 3, 4, 3]]);
  });

  const upgrades = [
    ['envelope field', file => { file.frames = []; }],
    ['design field', file => { file.design.editor = true; }],
    ['nested design field', file => { file.design.body.eyes.future = { values: [1] }; }],
    ['nested source field', file => { file.source.front.eyes.future = { values: [1] }; }],
    ['drawn side field', file => { file.source.side.arms.future = []; }],
    ['extra position element', file => { file.source.front.mouth = [0, 0, 1, 0, 99]; }],
    ['source plan', file => { file.source.plan = 'frames'; }],
    ['source kind', file => { file.source.kind = 'spins'; }],
    ['source move', file => { file.source.picks.sleep = 'mystery'; }],
    ['design move', file => { file.design.moves.idle.push('mystery'); }],
    ['nested move field', file => { file.design.moves.future = { values: [1] }; }],
    ['future by', file => { file.source.by++; }],
    ['future version', file => { file.version++; }],
  ];

  for (const [label, change] of upgrades) {
    test(`an older app protects a file with ${label}`, async () => {
      const file = structuredClone(inFile(simpleDesign(), sourceOf(simpleArt, { side: simpleArt })));
      const savedDesign = structuredClone(file.design);
      change(file);
      const text = JSON.stringify(file);
      const opened = read(text);
      if (label === 'future version') {
        assert.deepEqual(opened, { problem: 'newer' });
        return;
      }
      assert.equal(opened.locked, true);
      assert.deepEqual(opened.design, savedDesign, 'the saved design still opens');
      const runtime = readMade(text, { id: ID });
      assert.deepEqual(runtime, { design: opened.design, source: null, locked: true });
      const stage = makeStage({});
      try {
        const me = stage.add(runtime.design, 'floor', 100);
        await stage.play(35, () => { checkRig(me.rig, runtime.design); });
        assert.deepEqual(stage.errors, []);
      } finally {
        stage.done();
      }
    });
  }

  test('a bare drawn design opens without an editor source', () => {
    const file = inFile(simpleDesign());
    const opened = read(JSON.stringify(file));
    assert.deepEqual(opened, { design: file.design, source: null });
    assert.deepEqual(resting(opened.design, 'front'), pixelsOf(simpleArt, palette));
  });

  test('hostile inputs stay bounded and leave only usable data', async t => {
    const worker = new Worker(new URL(import.meta.url));
    let timer, pending = 'worker startup';
    const failures = await new Promise((resolve, reject) => {
      const errors = [];
      const deadline = ms => {
        clearTimeout(timer);
        timer = setTimeout(() => reject(new Error(`timed out during ${pending}`)), ms);
      };
      deadline(3000);
      worker.on('message', entry => {
        if (entry.start) {
          pending = entry.start;
          deadline(600);
        } else {
          if (entry.error || entry.ms > 350) errors.push(`${entry.label}: ${entry.error ?? `${entry.ms.toFixed(0)} ms`}`);
          deadline(1000);
        }
      });
      worker.once('error', reject);
      worker.once('exit', code => code === 0 ? resolve(errors) : reject(new Error(`worker exited with ${code}`)));
    }).finally(async () => {
      clearTimeout(timer);
      await worker.terminate();
    });
    for (const failure of failures) t.diagnostic(failure);
    assert.deepEqual(failures, []);
  });

  test('a tap and bottom runs distinguish eyes, feet and fringe', () => {
    const art = ['..RRRRRRRR..', '.RRRRRRRRRR.', '.RDRRRRRRDR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '..RR....RR..', '..RR....RR..'];
    const eye = eyeAt(art, [2, 2]);
    assert.deepEqual(eye.box, [2, 2, 2, 2]);
    assert.deepEqual(eye.twin, [9, 2, 9, 2]);
    assert.equal(typeof eye.sure, 'boolean');
    const feet = [[2, 5, 3, 6], [8, 5, 9, 6]];
    for (const guess of [legsIn(art), hangingIn(art)]) {
      assert.deepEqual(guess.boxes, feet);
      assert.equal(typeof guess.sure, 'boolean');
    }
    const arms = armsIn(art);
    assert.equal(typeof arms.sure, 'boolean');
    const head = headOf(art, [eye.box, eye.twin]);
    assert.equal(head.top, 0);
    assert.ok(head.cols[0] <= 2 && head.cols[1] >= 9);
  });

  const awkward = {
    '4 × 4 in one color': sourceOf(Array(4).fill('RRRR')),
    'all painted eyes': sourceOf(['WDDW', 'DDDD', 'WDDW', 'DDDD'], { front: { eyes: marked([[0, 0, 3, 3]], { keep: true }) } }),
    'legs wider than the body': sourceOf(['.RR.', '.RR.', 'GGGG', 'GGGG'], { kind: 'legs', front: { legs: marked([[0, 2, 3, 3]]) } }),
    'hole and separate blobs': sourceOf(['RRR..B', 'R.R...', 'RRR...', '......', '.G....']),
    '48 × 48 with 64 colors': (() => {
      const colors = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, '#' + (0x123400 + 257 * i).toString(16)]));
      const art = Array.from({ length: 48 }, (_, y) => Array.from({ length: 48 }, (_, x) => PAINT_LETTERS[(48 * y + x) % 64]).join(''));
      return sourceOf(art, { colors, side: art.map(row => [...row].reverse().join('')) });
    })(),
  };

  test('a body of one row or one column is refused as flat', () => {
    for (const art of [['....', 'RRRR', '....', '....'], ['.R..', '.R..', '.R..', '.R..']]) {
      assert.equal(build(cleanSource(sourceOf(art)), { name: NAME }).problem, 'flat');
    }
  });

  for (const [label, input] of Object.entries(awkward)) {
    test(`${label} keeps its pixels and renders every shape`, async () => {
      const source = cleanSource(input);
      assert.ok(source);
      if (label.startsWith('48')) {
        assert.equal(Object.keys(source.colors).length, 64);
        assert.equal(hasRoomFor(source, WHITE), false);
      }
      const { design } = built(source);
      await onStage(design);
      samePicture(design, 'front', pixelsOf(input.front.art, input.colors));
      if (input.side.art) samePicture(design, 'side', pixelsOf(input.side.art, input.colors));
      if (label === 'all painted eyes') assert.notDeepEqual(resting(design, 'front', 1, { blink: true }), resting(design, 'front'));
    });
  }

  test('two differently painted feet retain their colors in both views', () => {
    const art = ['RRRR', 'RRRR', 'G..B', '....'];
    const legs = marked([[0, 2, 0, 2], [3, 2, 3, 2]]);
    const { design } = built(cleanSource(sourceOf(art, {
      side: art, kind: 'legs', front: { legs }, profile: { legs },
    })));
    samePicture(design, 'front', pixelsOf(art, palette));
    samePicture(design, 'side', pixelsOf(art, palette));
  });

  test('drawn side feet with unequal front widths on a 4 × 4 canvas', () => {
    const art = ['RRRR', 'RRRR', 'G.BB', '....'];
    const side = ['RRRR', 'RRRR', 'G..B', '....'];
    const { design } = built(cleanSource(sourceOf(art, {
      side, kind: 'legs',
      front: { legs: marked([[0, 2, 0, 2], [2, 2, 3, 2]]) },
      profile: { legs: marked([[0, 2, 0, 2], [3, 2, 3, 2]]) },
    })));
    samePicture(design, 'front', pixelsOf(art, palette));
    samePicture(design, 'side', pixelsOf(side, palette));
  });

  test('painted vertical arms retain their different colors at rest', () => {
    const art = ['..RRRR..', '..RRRR..', '.GRRRRB.', '.BRRRRG.', '..RRRR..'];
    const arms = marked([[1, 2, 1, 3], [6, 2, 6, 3]], { turn: [[3, 5], [13, 5]] });
    const { design } = built(cleanSource(sourceOf(art, { front: { arms } })));
    samePicture(design, 'front', pixelsOf(art, palette));
  });

  test('a floating fringe hangs at the painted columns in both rest views', () => {
    const art = ['.RRRR.', 'RRRRRR', 'RRRRRR', '.G..B.', '.G..B.'];
    const side = ['.BBBB.', 'BBBBBB', 'BBBBBB', '..R.G.', '..R.G.'];
    const { design } = built(cleanSource(sourceOf(art, {
      side, kind: 'floats', height: 4,
      front: { hanging: marked([[1, 3, 1, 4], [4, 3, 4, 4]]) },
      profile: { hanging: marked([[2, 3, 2, 4], [4, 3, 4, 4]]) },
    })));
    samePicture(design, 'front', pixelsOf(art, palette));
    samePicture(design, 'side', pixelsOf(side, palette));
  });

  test('an overlapping hanging mark leaves squares in place and side-only arms stay painted', () => {
    const art = ['RRRR', 'RGRR', 'RGRR', 'RRRR'];
    const side = ['RRRR', 'RRBR', 'RRBR', 'RRRR'];
    const { design, notes } = built(cleanSource(sourceOf(art, {
      kind: 'floats', height: 3, side,
      front: { hanging: marked([[1, 1, 1, 2]]) },
      profile: { arms: marked([[2, 1, 2, 2]]) },
    })));
    for (const code of ['hanging-in', 'side-only']) assert.ok(JSON.stringify(notes).includes(`"${code}"`), JSON.stringify(notes));
    samePicture(design, 'front', pixelsOf(art, palette));
    samePicture(design, 'side', pixelsOf(side, palette));
  });

  test('large eye marks respect the added-letter budget', () => {
    const letters = [...PAINT_LETTERS];
    const colors = Object.fromEntries(letters.map((ch, i) => [ch, '#' + (0x123400 + 257 * i).toString(16)]));
    const art = Array.from({ length: 16 }, (_, y) => letters.slice((y % 8) * 8, (y % 8 + 1) * 8).join('').repeat(2));
    const eyes = marked([[0, 0, 7, 7], [8, 8, 15, 15]], { keep: true });
    const { design } = built(cleanSource(sourceOf(art, { colors, front: { eyes } })));
    samePicture(design, 'front', pixelsOf(art, colors));
    const added = Object.keys(design.body.palette).filter(ch => !Object.hasOwn(colors, ch));
    for (const ch of added) assert.doesNotMatch(ch, /[\u0240-\u024f]/u);
    assert.ok(added.length <= 64);
    checkRig(buildCompanion(design, { ...shapesOf(design).normal, view: 'front', blink: true }, 0), design);
  });

  test('a one-column eye on the edge stays visible and blinks', () => {
    const art = ['DRRR', 'DRRR', 'RRRR', 'RRRR'];
    const { design } = built(cleanSource(sourceOf(art, { front: { eyes: marked([[0, 0, 0, 1]]) } })));
    samePicture(design, 'front', pixelsOf(art, palette));
    assert.notDeepEqual(resting(design, 'front', 1, { blink: true }), resting(design, 'front'));
  });

  test('history restores the identical objects, holds 200 undo steps and cuts a discarded future', () => {
    const initial = freeze(emptySource('noLegs', 48, 48));
    const history = createHistory(initial, { steps: 200 });
    const states = [initial];
    for (let i = 0; i < 205; i++) {
      const previous = states.at(-1), next = freeze(paint(previous, 'front', [[i % 48, Math.floor(i / 48)]], RED));
      assert.notEqual(next, previous);
      assert.equal(next.side, previous.side);
      history.push(next);
      states.push(next);
    }
    assert.equal(history.now(), states[205]);
    for (let i = 204; i >= 5; i--) {
      assert.equal(history.can().undo, true, `undo to ${i}`);
      history.undo();
      assert.equal(history.now(), states[i]);
    }
    assert.deepEqual(history.can(), { undo: false, redo: true });
    history.undo();
    assert.equal(history.now(), states[5]);
    for (let i = 6; i <= 205; i++) {
      assert.equal(history.can().redo, true, `redo to ${i}`);
      history.redo();
      assert.equal(history.now(), states[i]);
    }
    assert.equal(history.can().redo, false);
    history.undo();
    const replacement = freeze(paint(history.now(), 'front', [[0, 8]], GOLD));
    history.push(replacement);
    assert.deepEqual(history.can(), { undo: true, redo: false });
    history.redo();
    assert.equal(history.now(), replacement);
    history.undo();
    assert.equal(history.now(), states[204]);
    history.redo();
    assert.equal(history.now(), replacement);
  });

  test('firm and facing options survive editing, saving and a hop', async () => {
    let source = cleanSource(sourceOf(simpleArt));
    source = setKind(freeze(source), 'floats', 7);
    assert.equal(source.height, 7);
    source = setKind(freeze(source), 'noLegs');
    source = setFacing(freeze(source), true);
    assert.equal(source.faces, 'right');
    source = setFirm(freeze(source), true);
    source = pickMove(freeze(source), 'sleep', 'sit');
    source = pickMove(freeze(source), 'hop', 'bounce');
    const { design } = built(source);
    const opened = read(writeMade(inFile(design, source)));
    assert.deepEqual(opened.source, source);
    assert.equal(design.body.faces, 'right');
    assert.equal(design.moves.sleep, 'sit');
    assert.ok(design.moves.no.includes('lean'));
    const shape = shapesOf(design);
    for (const size of Object.values(shape)) assert.deepEqual(size, shape.normal);
    await onStage({ ...design, id: ID }, { moves: ['hop'], firm: true });
  });

  for (const file of ['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp']) {
    test(`${file} turns, blinks, wears a hat and moves on the pretend stage`, async () => {
      const source = cleanSource(JSON.parse(fixture(file)));
      assert.ok(source);
      const { design } = built(source);
      const moves = [source.kind === 'floats' ? design.moves.travel[0] : 'walk', 'sleep'];
      if (design.moves.hop) moves.push('hop');
      await onStage({ ...design, id: ID }, { moves });
    });
  }
}

if (isMainThread) {
  const count = Number(process.env.DRAWINGS ?? 12);
  const only = process.env.DRAWING_SEED;
  assert.ok(Number.isSafeInteger(count) && count > 0, 'DRAWINGS must be a positive integer');
  assert.ok(only === undefined || /^\d+$/.test(only) && Number(only) <= 0xffffffff, 'DRAWING_SEED must be a uint32');
  const seeds = only === undefined ? Array.from({ length: count }, (_, i) => (0xc001d00d + Math.imul(i, 0x9e3779b9)) >>> 0) : [Number(only)];
  test(`${seeds.length} seeded editor chain(s) preserve their painted squares`, t => {
    let failures = 0;
    for (const seed of seeds) {
      try {
        randomDrawing(seed);
      } catch (error) {
        failures++;
        if (failures <= 8) t.diagnostic(`DRAWING_SEED=${seed}\n${error.message}`);
      }
    }
    assert.equal(failures, 0, `${failures} of ${seeds.length} chains failed`);
  });
}

async function onStage(design, { moves = [], firm = false } = {}) {
  const shapeNames = ['normal', 'squash', 'stretch', 'tall', 'side', 'sideSquash', 'lean', 'lie', 'sideLie'];
  assert.deepEqual(Object.keys(shapesOf(design)).sort(), shapeNames.slice().sort());
  if (moves.length) await loadAbilities({ [ID]: design });
  const stage = makeStage({ seed: 'paint', s: 2, fps: 30 });
  const canvas = Object.getPrototypeOf(env.ctx);
  const drawPaint = canvas.paint;
  canvas.paint = function (...args) {
    assert.doesNotMatch(this.fillStyle, /#ff00ff|undefined|NaN/i);
    return drawPaint.apply(this, args);
  };
  try {
    const me = stage.add(design, 'floor', 100);
    const frame = () => {
      checkRig(me.rig, design);
      for (const value of [me.x, me.y, me.jump, me.shape.bw, me.shape.bh, me.shape.leg, ...Object.values(me.bbox)]) {
        assert.ok(Number.isFinite(value), `non-finite frame value ${value}`);
      }
      if (stage.errors.length) throw stage.errors[0];
    };
    for (const shape of shapeNames) {
      const view = /^(side|lean)/.test(shape) ? 'side' : 'front';
      for (const face of view === 'side' ? [1, -1] : [1]) {
        resetPose(me);
        setShape(me, shape, view, face);
        snapShape(me);
        me.pose.eyes = 'closed';
        me.outfit = { head: 'tophat' };
        await stage.play(34, () => {
          frame();
          assert.ok(me.rig.hatTop < me.rig.top, `hat in ${shape}`);
          return true;
        });
      }
    }

    for (const action of moves) {
      let moved = false, leapt = false, slept = false;
      const start = me.x;
      const job = stage.run(me, g => {
        if (action === 'sleep') return sleep(g, () => true, { minMs: 400, bed: true });
        return travelTo({ ledge: stage.ledge('floor'), dx: start + 24 * stage.s, rest: 'stand' }, g, action);
      });
      assert.ok(await stage.play(25000, () => {
        frame();
        moved ||= Math.abs(me.x - start) > stage.s;
        leapt ||= me.jump > 0;
        slept ||= me.pose.eyes === 'sleep' || me.pose.eyes === 'closed';
        if (firm) {
          assert.equal(me.shape.bw, me.shapes.normal.bw);
          assert.equal(me.shape.bh, me.shapes.normal.bh);
        }
        return !me.busy;
      }), `${action} finishes`);
      await job;
      if (action === 'sleep') assert.ok(slept, 'closes its eyes to sleep');
      else assert.ok(moved, `${action} covers ground`);
      if (action === 'hop') assert.ok(leapt, 'its hop leaves the floor');
    }
  } finally {
    canvas.paint = drawPaint;
    stage.done();
  }
}
