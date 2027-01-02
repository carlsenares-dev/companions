// The skin import (maker/skin/, maker/plans/player.js), from a file's bytes to a design:
//   node --test tools/skin-to-design.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { checkSkinFile, decodePng, encodePng, looksLikeSkin, normalize, openSkin, readSkin, skinBytes } from '../maker/skin/index.js';
import { build } from '../maker/plans/player.js';
import { MAX_BYTES } from '../maker/skin/file.js';
import { chunk } from '../maker/skin/png.js';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { checkPlayer } from '../engine/made-file.js';
import { applyPlan } from '../engine/plans.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { toLab } from '../engine/color.js';

const skins = Object.fromEntries(Object.entries(TEST_SKINS).map(([id, t]) => [id, t.draw()]));
const convert = (picture, options) => build(readSkin(normalize(typeof picture === 'string' ? skins[picture] : picture), options));
// A picture with some pixels changed: edit(set(x, y, [r, g, b, a]), data).
const change = (id, edit) => { const p = skins[id], data = p.data.slice(); edit((x, y, rgba) => data.set(rgba, (y * p.width + x) * 4), data); return { ...p, data }; };
// A picture painted by a rule: color(x, y) gives [r, g, b, a].
const paint = (width, height, color) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(color(x, y), (y * width + x) * 4); return { width, height, data }; };
const pixel = (p, x, y) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
// k times as big, every pixel a block.
const bigger = (p, k) => paint(p.width * k, p.height * k, (x, y) => pixel(p, Math.floor(x / k), Math.floor(y / k)));
const colorsOf = (design, rows) => rows.map(row => [...row].map(ch => design.body.palette[ch] ?? null));
// The design, once it has an id and a name, may run as it is.
const fits = design => !!checkPlayer({ id: 'my-0123456789ab', name: 'Skin', ...design });
const drawn = design => { const { art, side, arms, legs } = design.body; return [art, side.art, arms.art, arms.artR, arms.sideArt, ...legs.art, legs.sideArt].map(rows => colorsOf(design, rows)); };
const file = async (picture, extra = []) => { const png = await encodePng(picture); return new Uint8Array(Buffer.concat([png.subarray(0, 33), ...extra, png.subarray(33)])); };

// ---------- the design ----------

test('every test skin gives a design the engine can draw, in every view and skin, with no letter missing', () => {
  for (const id of Object.keys(skins)) {
    const design = applyPlan(convert(id).design), b = design.body, shapes = shapesOf(design);
    for (const key of skinsFor(design)) for (const view of ['front', 'side']) for (const face of [1, -1]) for (const eyes of ['center', 'left', 'right', 'closed']) {
      const rig = buildCompanion(design, { ...shapes[view === 'side' ? 'side' : 'normal'], view, face, eyes, armL: 'side', armR: 'side', grip: 'sword', legs: 'stand' }, 0);
      for (const [c, r, tag] of rig.px) assert.notEqual(tag[0] === '#' ? tag : lookFor(design, key).color(tag, c, r, 0), '#FF00FF', `${id} ${key} ${view} ${tag}`);
    }
    for (const row of [...b.art, ...b.side.art]) assert.equal(row.length, 8);
    assert.deepEqual([b.art.length, b.side.art.length], [13, 13]);
  }
});

test('the design is the plan\'s body and nothing else', () => {
  for (const id of Object.keys(skins)) {
    const { design } = convert(id);
    assert.deepEqual(Object.keys(design), ['plan', 'body']);
    assert.equal(design.plan, 'player');
    assert.ok(fits(design), id);
  }
});

test('its letters are none that a move reads or the plan uses, also with as many colors as a skin can have', () => {
  let n = 1;
  const noise = paint(64, 64, () => { n = (n * 48271) % 2147483647; return [n & 255, (n >> 8) & 255, (n >> 16) & 255, 255]; });
  for (const picture of [...Object.values(skins), noise]) {
    const letters = Object.keys(convert(picture).design.body.palette);
    assert.ok(letters.length <= 200, `${letters.length} letters`);
    for (const ch of letters) assert.ok(ch.length === 1 && ch >= '\u00C0' && ch < '\u0240' && /\p{L}/u.test(ch), ch);
  }
});

test('no letter is on two of its parts: a person can color the jacket and leave the trousers', () => {
  const blue = [31, 58, 107, 255], sameBlue = paint(64, 64, (x, y) => (y < 16 ? [240, 192, 154, 255] : blue));   // (a head, and one color for all the rest)
  for (const picture of [...Object.values(skins), sameBlue]) {
    const { body } = convert(picture).design, { art, side, arms, legs } = body, shut = Object.entries(body.eyes.closed || {}).flat();
    const around = [body.behind, side.behind, side.left?.behind].flatMap(list => (list || []).map(([, , rows]) => rows)), views = [art, side.art, side.left?.art ?? []];
    const parts = { head: [views.map(rows => rows.slice(0, 8)), around, shut], top: [views.map(rows => rows.slice(8)), arms.art, arms.artR, arms.sideArt, side.left?.arm ?? []], legs: [legs.art, legs.sideArt, side.left?.leg ?? []] };
    const on = Object.values(parts).map(rows => new Set(rows.flat(Infinity).join('').replaceAll('.', '')));
    assert.equal(on[0].size + on[1].size + on[2].size, Object.keys(body.palette).length);
    for (const letters of on) { const seen = [...letters].filter(ch => !shut.includes(ch)).map(ch => body.palette[ch] + !body.paint?.includes(ch)); assert.equal(new Set(seen).size, seen.length, 'one for each color, of clothes and of skin'); }
  }
  const { body } = convert(sameBlue).design;
  assert.equal(body.palette[body.main], body.palette[body.legs.art[0][0][0]]);
  assert.notEqual(body.main, body.legs.art[0][0][0]);
  assert.ok(body.paint.includes(body.main) && body.paint.includes(body.legs.art[0][0][0]));
});

test('the face is kept pixel for pixel, and only clothes take the shared skins', () => {
  const { design } = convert('gardener'), face = colorsOf(design, design.body.art.slice(0, 8));
  face.forEach((row, r) => row.forEach((hex, c) => assert.equal(hex, '#' + pixel(skins.gardener, 8 + c, 8 + r).slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase())));
  const painted = new Set(design.body.paint);
  assert.ok([...design.body.art.slice(0, 8).join('')].every(ch => !painted.has(ch)));
  assert.ok(painted.has(design.body.main));
});

test('what makes a skin its own survives 12 rows becoming 5 and 3: belt, buckle, emblem, glove, boots, stripes', () => {
  const colors = id => drawn(convert(id).design).flat(2);
  for (const hex of ['#6A4122', '#F2C230', '#C9E86A', '#5A3418']) assert.ok(colors('gardener').includes(hex), hex);
  const { design } = convert('gardener');
  assert.deepEqual(colorsOf(design, design.body.arms.artR).at(-1), ['#8A5A33', '#8A5A33']);
  for (const hex of ['#EDEFF2', '#23395B', '#E3B43A']) assert.ok(colors('keeper').includes(hex), hex);
});

test('the second layer lies over the first, see-through parts blended, and stands out around the head', () => {
  const { design } = convert('courier'), goggles = colorsOf(design, design.body.art)[4][3];
  assert.equal(goggles, '#5E9883');                       // half of #2FD6C9 over the skin, #8D5A3C
  assert.deepEqual(design.body.behind.map(([c, r]) => [c, r]), [[0, -1], [-1, 0], [8, 0]]);
  assert.equal(convert('knight').design.body.behind, undefined);
});

test('an erased pixel of the first layer is drawn in the color it has, as the game does', () => {
  const holes = change('gardener', set => { set(8 + 3, 8 + 7, [10, 200, 30, 0]); set(8 + 4, 8 + 7, [0, 0, 0, 0]); set(20, 20, [200, 10, 30, 90]); });
  const { design } = convert(holes), colors = colorsOf(design, design.body.art);
  assert.deepEqual(colors[7].slice(3, 5), ['#0AC81E', '#000000']);
  assert.ok(!design.body.art.some(row => row.includes('.')));
});

test('a file without transparency: the plain corner color is empty, without one the second layer is left out', () => {
  const solid = fill => change('courier', (_, data) => { for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 255) data.set([...fill(i / 4), 255], i); });
  const white = convert(solid(() => [255, 255, 255])).design, noisy = convert(solid(i => [i % 251, 9, 9])).design;
  assert.ok(white.body.behind && !noisy.body.behind);
  assert.equal(colorsOf(white, white.body.art)[0][2], '#6B3FA0');   // the hood
  assert.equal(colorsOf(noisy, noisy.body.art)[0][2], '#F2E3C6');   // the hair under it
});

test('its left side has drawings of its own only when it differs from the right', () => {
  const { side, arms, palette } = convert('knight').design.body, colors = rows => rows.flatMap(row => [...row].map(ch => palette[ch]));
  assert.notDeepEqual(colors(side.left.arm), colors(arms.sideArt));     // one arm in steel, one in cloth
  const same = change('gardener', set => {                                // the right side, mirrored onto the left
    const copy = (x, y, w, h, tx, ty) => { for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) set(tx + w - 1 - c, ty + r, pixel(skins.gardener, x + c, y + r)); };
    copy(0, 8, 8, 8, 16, 8); copy(16, 20, 4, 12, 28, 20); copy(40, 20, 4, 12, 39, 52); copy(0, 20, 4, 12, 24, 52);
    copy(32, 8, 8, 8, 48, 8); copy(16, 36, 4, 12, 28, 36); copy(40, 36, 4, 12, 55, 52); copy(0, 36, 4, 12, 8, 52);
    copy(43, 20, 4, 12, 36, 52); copy(4, 20, 4, 12, 20, 52); copy(43, 36, 4, 12, 52, 52); copy(4, 36, 4, 12, 4, 52);
  });
  assert.equal(convert(same).design.body.side.left, undefined);
  // Facing left the engine draws it, mirrored.
  const { design } = convert('knight'), at = face => buildCompanion(design, { ...shapesOf(design).side, view: 'side', face, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }, 0);
  const seen = rig => new Set(rig.layers.flatMap(l => (l.limb ? l.limb.px : l.px)).map(q => q[2]));
  assert.ok([...side.left.arm.join('')].every(ch => seen(at(-1)).has('@' + ch)));
  assert.notDeepEqual([...seen(at(1))].sort(), [...seen(at(-1))].sort());
});

test('it wears sunglasses from every side, also with eyes put elsewhere or none', () => {
  for (const [id, eyes] of [...Object.keys(skins).map(id => [id, 'auto']), ['knight', { c: 0, r: 2, w: 1, h: 1 }], ['courier', { c: 2, r: 5, w: 2, h: 2 }], ['gardener', 'none']]) {
    const { design, notes } = convert(id, { eyes }), row = (notes.patch || { r: 4 }).r;
    const lens = (view, face, glasses = true) => buildCompanion(design, { ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], view, face, glasses, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }, 0);
    const dark = rig => [...new Set(rig.px.filter(([, , tag]) => tag === '#121212' || tag === '#C4E8FF').map(([c, r]) => `${c} ${r}`))].map(at => at.split(' ').map(Number));
    for (const face of [1, -1]) {
      const seen = dark(lens('side', face)), rows = new Set(seen.map(([, r]) => r)), first = dark(lens('front', face)).map(([, r]) => r);
      assert.deepEqual([seen.length, rows.size], [6, 2], `${id} ${face}`);            // one lens, 3 x 2
      assert.equal(Math.min(...rows), Math.min(...first), `${id}: as high as from the front`);
      assert.deepEqual(design.body.side.eyes, [[6, row]]);
      // Without glasses the places draw nothing.
      const { eyes: places, ...side } = design.body.side, bare = { ...design, body: { ...design.body, side } };
      assert.deepEqual(lens('side', face, false).px, buildCompanion(bare, { ...shapesOf(design).side, view: 'side', face, glasses: false, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }, 0).px);
    }
  }
});

test('squashed and lying down, the face keeps its eyes and mouth', () => {
  for (const [id, mouth] of [['courier', 6], ['keeper', 6], ['knight', 6]]) {
    const { design, notes } = convert(id), { art, sized } = design.body;
    const wide = row => row.slice(0, 4) + row[4] + row.slice(4);
    for (const [size, rows] of [['9x12', 12], ['9x11', 11]]) {
      const drawing = sized[size].art;
      assert.ok(drawing.length === rows && drawing.every(row => row.length === 9));
      for (const r of [...Array.from({ length: notes.patch.h }, (_, i) => notes.patch.r + i), mouth]) assert.ok(drawing.slice(0, 7).includes(wide(art[r])), `${id} ${size}, row ${r}`);
    }
  }
  // An eye in the row the engine doubles gets a stretched drawing of its own too.
  assert.equal(convert('gardener').design.body.sized['7x14'], undefined);
  assert.equal(convert('gardener', { eyes: { c: 1, r: 6, w: 2, h: 1 } }).design.body.sized['7x14'].art.length, 14);
});

// ---------- arms and eyes, found and chosen ----------

test('slim and wide arms are told apart, and left limbs a file lacks are the right ones mirrored', () => {
  assert.equal(convert('gardener').notes.arms, 'slim');
  for (const id of ['courier', 'soot', 'knight', 'keeper']) assert.equal(convert(id).notes.arms, 'wide', id);
  // One erased pixel in the strip a slim arm doesn't use doesn't make a wide arm slim.
  assert.equal(convert(change('knight', set => set(55, 25, [0, 0, 0, 0]))).notes.arms, 'wide');
  // An old file saved at 64 x 64, its lower half empty, gives the same companion.
  const padded = { width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4) };
  padded.data.set(skins.keeper.data);
  assert.deepEqual(drawn(convert(padded).design), drawn(convert('keeper').design));
  assert.deepEqual([convert('keeper').notes.old, convert(padded).notes.old], [true, false]);
  const { arms, legs } = convert('keeper').design.body;
  assert.deepEqual(arms.art, arms.artR);
  assert.deepEqual(legs.art[1], legs.art[0].map(row => [...row].reverse().join('')));
});

test('wide or slim can be chosen, for old files too', () => {
  for (const id of ['gardener', 'keeper', 'knight']) {
    const auto = convert(id), other = auto.notes.arms === 'slim' ? 'wide' : 'slim';
    assert.deepEqual(convert(id, { arms: auto.notes.arms }).design, auto.design, id);
    assert.equal(convert(id, { arms: other }).notes.arms, other);
    assert.ok(fits(convert(id, { arms: other }).design));
  }
  // Read as slim, an arm's front is columns 44 to 46 and the outside of the left arm starts a column earlier.
  const stripes = change('knight', set => { for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) for (const [u, v] of [[40, 20], [32, 52]]) set(u + x, v + y, [x * 16, 100, 100, 255]); });
  const reds = (arms, part) => { const { design } = convert(stripes, { arms }); return [...new Set(colorsOf(design, part(design.body)).flat().map(hex => parseInt(hex.slice(1, 3), 16) / 16))].sort((a, b) => a - b); };
  assert.ok(reds('wide', b => b.side.left.arm).every(x => x >= 8 && x < 12) && reds('slim', b => b.side.left.arm).every(x => x >= 7 && x < 11));
  assert.ok(reds('slim', b => b.side.left.arm).includes(7) || !reds('wide', b => b.side.left.arm).includes(7));
  assert.throws(() => convert('knight', { arms: 'thin' }), RangeError);
});

test('eyes: found, placed, or none', () => {
  const shut = design => Object.keys(design.body.eyes.closed || {}).length;
  assert.deepEqual(['gardener', 'keeper', 'courier', 'soot', 'knight'].map(id => Object.values(convert(id).notes.patch).join()), ['1,4,2,1', '1,4,2,1', '1,4,2,1', '1,4,2,1', '1,3,2,2']);
  assert.equal(convert('reefling').notes.patch, null);
  assert.equal(shut(convert('reefling').design), 0);
  assert.equal(shut(convert('reefling', { eyes: { c: 1, r: 2, w: 1, h: 1 } }).design), 4);   // two in front, one on each side
  const without = convert('gardener', { eyes: 'none' });
  assert.deepEqual([shut(without.design), without.design.body.eyes.gaze, without.notes.eyes, without.notes.patch], [0, undefined, 'none', null]);
  // Shut, they're skin with a darker line, or the darker glass of goggles.
  const lids = id => { const { body } = convert(id).design; return [...new Set(Object.values(body.eyes.closed).map(ch => body.palette[ch]))].map(toLab); };
  const near = (id, hex) => lids(id).every(v => Math.hypot(v[1] - toLab(hex)[1], v[2] - toLab(hex)[2]) < 0.04);
  assert.ok(near('gardener', '#F1BE98') && near('courier', '#5E9883') && !near('courier', '#8D5A3C'));
  // Looking left or right, white and iris change places in each eye, and nothing else changes.
  const { body } = convert('gardener').design, row = [...body.art[4]], look = way => row.map(ch => body.palette[body.eyes.gaze[way][ch] ?? ch]);
  const [W, E, S] = ['#FFFFFF', '#2F7D4F', '#F0C09A'];
  assert.deepEqual([row.map(ch => body.palette[ch]), look('left'), look('right')], [[S, W, E, S, S, E, W, S], [S, E, W, S, S, E, W, S], [S, W, E, S, S, W, E, S]]);
});

test('a placed eye can be anywhere in the left half of the face, up to 3 x 4; anything else is an error', () => {
  for (const eyes of [{ c: 0, r: 0, w: 1, h: 1 }, { c: 3, r: 7, w: 1, h: 1 }, { c: 1, r: 4, w: 3, h: 4 }, { c: 0, r: 2, w: 3, h: 4 }]) {
    const { design, notes } = convert('knight', { eyes });
    assert.deepEqual([notes.eyes, notes.patch], ['found', eyes]);
    assert.ok(fits(design) && Object.keys(design.body.eyes.closed).length >= eyes.w * eyes.h * 2);
  }
  for (const eyes of [null, 'left', {}, { c: 2, r: 4, w: 3, h: 1 }, { c: 1, r: 7, w: 1, h: 2 }, { c: -1, r: 4, w: 1, h: 1 }, { c: 1, r: 4, w: 0, h: 1 }, { c: 0, r: 0, w: 4, h: 1 }, { c: 0, r: 0, w: 1, h: 5 }, { c: 1.5, r: 4, w: 1, h: 1 }]) assert.throws(() => convert('knight', { eyes }), RangeError, JSON.stringify(eyes));
});

test('the notes say how sure the eyes are', () => {
  assert.deepEqual(Object.keys(skins).map(id => convert(id).notes.eyes), ['found', 'found', 'unsure', 'unsure', 'none', 'found']);
  // Eyes hardly darker than the skin around them: none taken, but not sure that there are none.
  const faint = change('gardener', set => { for (const x of [1, 2, 5, 6]) set(8 + x, 8 + 4, [220, 174, 136, 255]); });
  assert.deepEqual([convert(faint).notes.eyes, convert(faint).notes.patch], ['unsure', null]);
});

// ---------- the picture's size ----------

test('bigger files give the same companion, other sizes are refused', () => {
  for (const id of ['gardener', 'keeper', 'courier']) for (const k of [2, 4, 8]) {
    assert.deepEqual(normalize(bigger(skins[id], k)), { ...skins[id] }, `${id} x${k}`);
    assert.deepEqual(convert(bigger(skins[id], k)).design, convert(id).design);
  }
  for (const [width, height] of [[64, 65], [32, 32], [64, 16], [96, 96], [1024, 1024], [0, 0], [64, 128]]) assert.throws(() => normalize({ width, height, data: new Uint8ClampedArray(16) }), RangeError);
  assert.throws(() => normalize({ width: 64, height: 64, data: new Uint8ClampedArray(16) }), RangeError);
});

test('a bigger picture is averaged once, in whole numbers: again it stays as it is', () => {
  let n = 7;
  const rough = p => { const big = bigger(p, 2); for (let i = 0; i < big.data.length; i++) { n = (n * 48271) % 2147483647; big.data[i] += (n % 41) - 20; } return big; };
  for (const id of Object.keys(skins)) {
    const big = rough(skins[id]), once = normalize(big);
    assert.deepEqual([once.width, once.height, once.data.length], [64, skins[id].height, 64 * skins[id].height * 4]);
    assert.deepEqual(normalize(once), once);
    assert.deepEqual(convert(once).design, convert(big).design);
  }
  // See-through pixels count less: one red pixel among three erased ones stays red, a quarter as solid.
  const corner = paint(128, 128, (x, y) => (x === 0 && y === 0 ? [250, 0, 0, 255] : [0, 0, 0, 0]));
  assert.deepEqual(pixel(normalize(corner), 0, 0), [250, 0, 0, 64]);
});

// ---------- is it a skin? ----------

// The same skin with a solid ground of one color where it's see-through; `shows` says where.
const onGround = (picture, ground, shows = () => true) => paint(64, picture.height, (x, y) => (pixel(picture, x, y)[3] || !shows(x, y) ? pixel(picture, x, y) : ground));
const GROUNDS = [[255, 255, 255, 255], [0, 0, 0, 255], [90, 140, 90, 255]];

test('an old skin without transparency, put on a 64 x 64 canvas, gives the same companion', async () => {
  for (const id of Object.keys(skins)) for (const ground of GROUNDS) {
    const old = onGround({ width: 64, height: 32, data: skins[id].data.slice(0, 64 * 32 * 4) }, ground), wide = paint(64, 64, (x, y) => (y < 32 ? pixel(old, x, y) : [0, 0, 0, 0]));
    assert.equal(looksLikeSkin(wide), 'yes', id);
    const { design } = await openSkin(await file(wide), { arms: 'wide' });
    assert.deepEqual(drawn(design), drawn(convert(old).design), `${id} ${ground}`);
  }
});

test('a skin with everything in the second layer is never refused', async () => {
  const second = (x, y) => (y < 16 ? x >= 32 && [x - 32, y] : y >= 32 && y < 48 && [x, y - 16]);
  for (const id of Object.keys(skins)) for (const ground of [...GROUNDS, [0, 0, 0, 0]]) {
    const picture = paint(64, 64, (x, y) => { const from = second(x, y), p = from && pixel(skins[id], ...from); return p && p[3] ? p : ground; });
    assert.equal(looksLikeSkin(picture), 'unsure', `${id} ${ground}`);
    const sure = await openSkin(await file(picture), { confirmed: true });
    // (Between the eyes: its own color, or the one it was merged into.)
    const got = toLab(colorsOf(sure.design, sure.design.body.art)[4][3]), its = toLab('#' + pixel(skins[id], 11, 12).slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''));
    assert.ok(Math.hypot(...got.map((v, i) => v - its[i])) < 0.03, id);
  }
});

test('a missing left arm and leg is one in the ground\'s color too: they\'re the right ones mirrored', () => {
  const left = (x, y) => y >= 48 && x >= 16 && x < 48, without = change('knight', (set) => { for (let y = 48; y < 64; y++) for (let x = 16; x < 48; x++) set(x, y, [0, 0, 0, 0]); });
  const want = drawn(convert(without).design);
  for (const ground of GROUNDS) assert.deepEqual(drawn(convert(onGround(without, ground)).design), want, `${ground}`);
  assert.notDeepEqual(want, drawn(convert('knight').design));
  // One painted pixel, and it has an arm of its own.
  const some = onGround(without, GROUNDS[0]); some.data.set([200, 0, 0, 255], (54 * 64 + 37) * 4);
  assert.notDeepEqual(drawn(convert(some).design), want);
  assert.ok(left(37, 54));
});

const inside = (x, y, size, r) => Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) < r * size;
const ICONS = {
  'a disc on nothing': size => paint(size, size, (x, y) => (inside(x, y, size, 0.48) ? [40, 120, 230, 255] : [0, 0, 0, 0])),
  'a ring in a colored square': size => paint(size, size, (x, y) => (inside(x, y, size, 0.3) && !inside(x, y, size, 0.18) ? [255, 255, 255, 255] : [230, 90, 60, 255])),
  'a shaded square': size => paint(size, size, (x, y) => [Math.round((x / size) * 255), Math.round((y / size) * 255), 140, 255]),
  'one color': size => paint(size, size, () => [90, 90, 90, 255]),
  'a rounded square with a sign': size => paint(size, size, (x, y) => { const at = v => Math.max(0, Math.abs(v + 0.5 - size / 2) - 0.3 * size) / (0.2 * size); return Math.hypot(at(x), at(y)) > 1 ? [0, 0, 0, 0] : inside(x, y, size, 0.2) ? [255, 255, 255, 255] : [30, 110, 220, 255]; }),
  'nothing': size => paint(size, size, () => [0, 0, 0, 0]),
  'a photo': size => paint(size, size, (x, y) => [128 + Math.round(90 * Math.sin(x / size * 7)), 128 + Math.round(90 * Math.cos(y / size * 5)), (x * 31 + y * 17) % 256, 255]),
};

test('an icon isn\'t a skin, at 64 and at 256 pixels', async () => {
  for (const [what, draw] of Object.entries(ICONS)) for (const size of [64, 256]) {
    assert.equal(looksLikeSkin(normalize(draw(size))), 'no', `${what}, ${size}`);
    const { refused } = await openSkin(await file(draw(size)), { confirmed: true });
    assert.equal(refused?.code, 'not-skin', what);
  }
});

test('a skin is one: every test skin, any size, without transparency, with holes and with dots beside it', () => {
  for (const id of Object.keys(skins)) assert.equal(looksLikeSkin(normalize(skins[id])), 'yes', id);
  assert.equal(looksLikeSkin(normalize(bigger(skins.courier, 4))), 'yes');
  const solid = change('courier', (_, data) => { for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 255) data.set([255, 255, 255, 255], i); });
  assert.equal(looksLikeSkin(solid), 'yes');
  assert.equal(looksLikeSkin(change('gardener', set => { for (let i = 0; i < 40; i++) set(i % 8, 8 + Math.floor(i / 8), [0, 0, 0, 0]); })), 'yes');
  assert.equal(looksLikeSkin(change('gardener', set => { for (let i = 0; i < 20; i++) set(56 + (i % 8), 20 + Math.floor(i / 8), [200, 0, 0, 255]); })), 'yes');
});

test('what could be either is "unsure", and goes on only when a person says it is a skin', async () => {
  // A black figure in a file with a black ground, a pale face.
  const night = paint(64, 64, (x, y) => (x >= 8 && x < 16 && y >= 8 && y < 16 ? (y === 12 && x % 5 === 0 ? [40, 40, 200, 255] : [230, 200, 180, 255]) : [0, 0, 0, 255]));
  // A skin with writing in every second unused place.
  const signed = change('gardener', set => { for (let y = 0; y < 8; y++) for (let x = 24; x < 40; x++) if ((x + y) % 2) set(x, y, [x * 6, 0, y * 30, 255]); for (let y = 20; y < 32; y++) for (let x = 56; x < 64; x++) set(x, y, [x * 3, y * 7, 0, 255]); });
  for (const picture of [night, signed]) {
    assert.equal(looksLikeSkin(picture), 'unsure');
    const asked = await openSkin(await file(picture)), sure = await openSkin(await file(picture), { confirmed: true });
    assert.deepEqual(Object.keys(asked), ['unsure']);
    assert.equal(asked.unsure.code, 'unsure');
    assert.ok(fits(sure.design) && sure.source && sure.notes);
  }
});

// ---------- files ----------

const codeOf = bytes => { try { checkSkinFile(new Uint8Array(bytes)); return 'ok'; } catch (err) { return err.code; } };

test('files: a skin goes through without its extras, everything else is refused before it is unpacked', async () => {
  const plain = await file(skins.knight);
  const extra = await file(skins.knight, [chunk('gAMA', new Uint8Array([0, 0, 0x27, 0x10])), chunk('iCCP', new Uint8Array(40).fill(65)), chunk('acTL', new Uint8Array(8)), chunk('tEXt', new Uint8Array(Buffer.from('Comment\0hello')))]);
  assert.ok(extra.length > plain.length);
  assert.deepEqual(checkSkinFile(extra).png, plain);
  assert.deepEqual(checkSkinFile(new Uint8Array(Buffer.concat([plain, Buffer.from('trailing')]))).png, plain);
  const huge = Buffer.from(plain); huge.writeUInt32BE(60000, 16); huge.writeUInt32BE(60000, 20);
  assert.equal(codeOf(huge), 'size');
  assert.equal(codeOf(Buffer.from('GIF89a..............')), 'not-png');
  assert.equal(codeOf(Buffer.alloc(0)), 'not-png');
  assert.equal(codeOf(Buffer.alloc(MAX_BYTES + 1)), 'too-big');
  for (const cut of [20, 40, plain.length - 6, plain.length - 12]) assert.equal(codeOf(plain.subarray(0, cut)), 'damaged', `cut at ${cut}`);
});

test('a damaged or cut-off file is refused with a code and a sentence', async () => {
  const plain = await file(skins.knight), code = async bytes => { const { refused, ...rest } = await openSkin(new Uint8Array(bytes)); assert.deepEqual(rest, {}); assert.match(refused.text, /^[A-Z].*\.$/); return refused.code; };
  const flip = at => { const bytes = plain.slice(); bytes[at] ^= 0xFF; return bytes; };
  assert.equal(await code(flip(60)), 'damaged');                                    // a wrong checksum
  assert.equal(await code(plain.subarray(0, 200)), 'damaged');
  const packed = raw => new Uint8Array(Buffer.concat([plain.subarray(0, 33), chunk('IDAT', raw), chunk('IEND')]));
  assert.equal(await code(packed(new Uint8Array([1, 2, 3, 4]))), 'damaged');        // the checksum is right, what's inside isn't
  assert.equal(await code(packed(zlib.deflateSync(Buffer.alloc(100)))), 'damaged'); // too few pixels
  assert.equal(await code(packed(zlib.deflateSync(Buffer.alloc((64 * 4 + 1) * 64, 9)))), 'damaged');   // no such row filter
  assert.equal(await code(packed(zlib.deflateSync(Buffer.alloc((64 * 4 + 1) * 64)).subarray(0, 12))), 'damaged');   // cut off inside
  assert.equal(await code(await file(paint(65, 64, () => [1, 1, 1, 255]))), 'size');
  assert.equal(await code(Buffer.from('not a picture')), 'not-png');
  assert.equal(await code(new Uint8Array(MAX_BYTES + 1)), 'too-big');
});

// The knight's pixels as they are stored: every row as it is, a 0 before it.
const knightRows = Buffer.concat(Array.from({ length: 64 }, (_, y) => [Buffer.from([0]), Buffer.from(skins.knight.data.slice(y * 256, y * 256 + 256))]).flat());
const knightFile = async (...middle) => new Uint8Array(Buffer.concat([(await file(skins.knight)).subarray(0, 33), ...middle, chunk('IEND')]));

test('all pixels there are enough: what follows them doesn\'t matter', async () => {
  const want = (await openSkin(await file(skins.knight))).design, good = zlib.deflateSync(knightRows);
  const wrongEnd = Buffer.from(good); wrongEnd[wrongEnd.length - 1] ^= 255;
  const endings = { 'padding of zeros': [good, Buffer.alloc(40)], 'other padding': [good, Buffer.alloc(3000, 7)], 'a wrong checksum': [wrongEnd], 'no checksum': [good.subarray(0, -4)], 'half a checksum': [good.subarray(0, -2)],
    'more rows': [zlib.deflateSync(Buffer.concat([knightRows, Buffer.alloc(5000, 1)]))], 'a wrong checksum far behind': [wrongEnd, Buffer.alloc(100000, 9)] };
  for (const [what, parts] of Object.entries(endings)) assert.deepEqual((await openSkin(await knightFile(chunk('IDAT', Buffer.concat(parts))))).design, want, what);
  for (const cut of [5, 30, 1500]) assert.equal((await openSkin(await knightFile(chunk('IDAT', good.subarray(0, good.length - 4 - cut))))).refused?.code, 'damaged', `${cut} bytes missing`);
});

test('a small file that unpacks into 200 MB is given to the unpacker in small slices, and only its start', async () => {
  const bytes = await knightFile(chunk('IDAT', zlib.deflateSync(Buffer.concat([knightRows, Buffer.alloc(200e6)]))));
  assert.ok(bytes.length < MAX_BYTES);
  const want = (await openSkin(await file(skins.knight))).design, Real = globalThis.DecompressionStream, given = [];
  // (Browsers unpack all of one write before they hand any of it over, so its size is what counts. Node doesn't.)
  globalThis.DecompressionStream = class {
    constructor(format) {
      const real = new Real(format), writer = real.writable.getWriter();
      writer.closed.catch(() => {});
      this.readable = real.readable;
      this.writable = new WritableStream({ write(part) { given.push(part.length); return writer.write(part); }, close: () => writer.close(), abort: why => writer.abort(why) });
    }
  };
  try { assert.deepEqual((await openSkin(bytes)).design, want); } finally { globalThis.DecompressionStream = Real; }
  assert.ok(Math.max(...given) <= 1024, `${Math.max(...given)} bytes at once`);
  assert.ok(given.reduce((a, b) => a + b, 0) < bytes.length / 2);
});

test('a browser that can\'t unpack a PNG gets an answer of its own', async () => {
  const bytes = await file(skins.gardener), { CompressionStream: pack, DecompressionStream: unpack } = globalThis, missing = (...names) => names.forEach(name => { globalThis[name] = undefined; });
  try {
    missing('CompressionStream', 'DecompressionStream');
    const { refused, ...rest } = await openSkin(bytes);
    assert.deepEqual([refused, rest], [{ code: 'too-old', text: 'This needs a newer browser. On a Mac, update macOS. (macOS 13.3+)' }, {}]);
    assert.equal((await openSkin(new Uint8Array(Buffer.from('not a picture')))).refused.code, 'not-png');   // what's wrong with the file comes first
    globalThis.CompressionStream = pack;
    assert.equal((await openSkin(bytes)).refused.code, 'too-old');
    assert.ok((await openSkin(bytes, { decode: () => skins.gardener })).design);   // a decoder of the page's own doesn't need it
  } finally { Object.assign(globalThis, { CompressionStream: pack, DecompressionStream: unpack }); }
});

test('the list of see-through colors has to fit the picture, be there once and come in its place', () => {
  const list = n => chunk('tRNS', new Uint8Array(n)), colors = chunk('PLTE', new Uint8Array(12)), pixels = chunk('IDAT', new Uint8Array(8));
  const code = (kind, ...parts) => { const head = Buffer.from(pngOf(64, 32, { kind, bits: 8 }, () => [0]).subarray(0, 33)); return codeOf(Buffer.concat([head, ...parts, chunk('IEND')])); };
  for (const [kind, fits, others] of [[0, [2], [0, 1, 3, 6, 100000]], [2, [6], [0, 2, 5, 7, 768]], [3, [1, 3, 4], [0, 5, 256, 100000]]]) {
    for (const n of fits) assert.equal(code(kind, ...(kind === 3 ? [colors] : []), list(n), pixels), 'ok', `kind ${kind}, ${n}`);
    for (const n of others) assert.equal(code(kind, ...(kind === 3 ? [colors] : []), list(n), pixels), 'damaged', `kind ${kind}, ${n}`);
    const [n] = fits, before = kind === 3 ? [colors] : [];
    assert.equal(code(kind, ...before, list(n), list(n), pixels), 'damaged', `kind ${kind}, twice`);
    assert.equal(code(kind, ...before, pixels, list(n)), 'damaged', `kind ${kind}, after the pixels`);
    assert.equal(code(kind, list(n), colors, pixels), 'damaged', `kind ${kind}, before the palette`);
  }
  // Pixels with an opacity of their own have no use for one: it's left out, whatever is in it.
  for (const kind of [4, 6]) assert.equal(code(kind, list(100000), pixels), 'ok');
  assert.ok(!Buffer.from(checkSkinFile(pngOf(64, 32, { kind: 6, bits: 8, extra: [list(6)] }, () => [1, 1, 1, 1])).png).includes('tRNS'));
});

// A PNG in any of the format's kinds: samples are the numbers stored for a pixel, `bits` deep.
function pngOf(width, height, { kind, bits, interlaced = false, extra = [] }, samples) {
  const passes = interlaced ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]], lines = [];
  for (const [x0, y0, dx, dy] of passes) for (let y = y0; y < height; y += dy) {
    let row = '';
    for (let x = x0; x < width; x += dx) for (const v of samples(x, y)) row += v.toString(2).padStart(bits, '0');
    if (row) lines.push(0, ...(row.match(/.{1,8}/g).map(b => parseInt(b.padEnd(8, '0'), 2))));
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([bits, kind, 0, 0, interlaced ? 1 : 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), ...extra, chunk('IDAT', zlib.deflateSync(Buffer.from(lines))), chunk('IEND')]));
}

test('every kind of PNG is read, interlaced ones too', async () => {
  const at = (x, y, n) => (x * 7 + y * 3) % n, read = async (options, samples) => decodePng(checkSkinFile(pngOf(64, 32, options, samples)).png);
  const want = color => paint(64, 32, color);
  for (const interlaced of [false, true]) {
    for (const bits of [1, 2, 4, 8]) {
      const n = 2 ** bits, gray = (x, y) => Math.round((at(x, y, n) * 255) / (n - 1)), colors = Array.from({ length: n }, (_, i) => [i, 255 - i, (i * 5) % 256]);
      assert.deepEqual(await read({ kind: 0, bits, interlaced }, (x, y) => [at(x, y, n)]), want((x, y) => [gray(x, y), gray(x, y), gray(x, y), 255]), `gray, ${bits} bits`);
      const extra = [chunk('PLTE', new Uint8Array(colors.flat())), chunk('tRNS', new Uint8Array([7]))];
      assert.deepEqual(await read({ kind: 3, bits, interlaced, extra }, (x, y) => [at(x, y, n)]), want((x, y) => [...colors[at(x, y, n)], at(x, y, n) ? 255 : 7]), `palette, ${bits} bits`);
    }
    const rgb = (x, y) => [x * 4, y * 8, 9], hole = [chunk('tRNS', new Uint8Array([0, 4, 0, 8, 0, 9]))];
    assert.deepEqual(await read({ kind: 2, bits: 8, interlaced, extra: hole }, rgb), want((x, y) => [...rgb(x, y), x === 1 && y === 1 ? 0 : 255]));
    assert.deepEqual(await read({ kind: 4, bits: 8, interlaced }, (x, y) => [x, y]), want((x, y) => [x, x, x, y]));
    assert.deepEqual(await read({ kind: 6, bits: 16, interlaced }, (x, y) => [...rgb(x, y), y].map(v => v * 257)), want((x, y) => [...rgb(x, y), y]));
  }
  // Rows stored as differences, each of the five ways: Node's own packing of the same bytes.
  const p = skins.knight, line = 64 * 4, raw = Buffer.alloc((line + 1) * 64);
  for (let y = 0; y < 64; y++) {
    const way = y % 5; raw[y * (line + 1)] = way;
    for (let i = 0; i < line; i++) {
      const v = (dx, dy) => (i - dx < 0 || y - dy < 0 ? 0 : p.data[(y - dy) * line + i - dx]), a = v(4, 0), b = v(0, 1), c = v(4, 1), q = a + b - c;
      const near = [a, b, c].reduce((best, w) => (Math.abs(q - w) < Math.abs(q - best) ? w : best));
      raw[y * (line + 1) + 1 + i] = p.data[y * line + i] - [0, a, b, (a + b) >> 1, near][way];
    }
  }
  const head = (await file(p)).subarray(0, 33);
  assert.deepEqual(await decodePng(new Uint8Array(Buffer.concat([head, chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND')]))), { ...p });
});

test('writing and reading a picture keeps every pixel, the color of see-through ones too', async () => {
  const every = paint(256, 256, (x, y) => [x, 255 - x, 77, y]);
  assert.deepEqual(await decodePng(await encodePng(every)), every);
});

// ---------- the whole way ----------

test('the kept picture, opened again with the choices, gives the same design', async () => {
  // 128 wide with rough, half see-through pixels: the averages aren't whole numbers.
  let n = 3;
  const rough = bigger(skins.courier, 2);
  for (let i = 0; i < rough.data.length; i++) { n = (n * 48271) % 2147483647; if (rough.data[i - (i % 4) + 3]) rough.data[i] += (n % 61) - 30; }
  const all = [...Object.values(skins).map(p => [p, {}]), [rough, {}], [rough, { eyes: { c: 0, r: 3, w: 2, h: 2 }, arms: 'slim' }], [skins.gardener, { eyes: 'none', arms: 'wide' }]];
  for (const [picture, choices] of all) {
    const first = await openSkin(await file(picture), choices), { source } = first;
    assert.deepEqual({ ...source, skin: null }, { plan: 'player', by: 1, skin: null, eyes: choices.eyes ?? 'auto', arms: choices.arms ?? 'auto' });
    const saved = JSON.parse(JSON.stringify(source)), again = await openSkin(skinBytes(saved), { eyes: saved.eyes, arms: saved.arms });
    assert.deepEqual(again.design, first.design);
    assert.deepEqual(await decodePng(skinBytes(again.source)), await decodePng(skinBytes(source)));
    assert.equal((await decodePng(skinBytes(source))).width, 64);
  }
});

test('the kept picture has only its pixels, and is small', async () => {
  const { source } = await openSkin(await file(skins.knight, [chunk('tEXt', new Uint8Array(Buffer.from('Author\0someone')))]));
  assert.ok(!atob(source.skin).includes('someone') && source.skin.length < 8192, `${source.skin.length} letters`);
  let n = 5;
  const noise = change('knight', (_, data) => { for (let i = 0; i < data.length; i++) { n = (n * 48271) % 2147483647; if (data[i - (i % 4) + 3] === 255 && i % 4 < 3) data[i] = n & 255; } });
  assert.ok((await openSkin(await file(noise))).source.skin.length < 32768);
});

test('the command writes over no companion there is', () => {
  const tool = fileURLToPath(new URL('./skin-to-design.mjs', import.meta.url)), at = new URL('../companions/cat/design.json', import.meta.url), before = fs.readFileSync(at);
  try {
    const run = spawnSync(process.execPath, [tool, 'no-such-file.png', '--id', 'cat'], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /companion "cat" is there already/);
    assert.deepEqual(fs.readFileSync(at), before);
  } finally { fs.writeFileSync(at, before); }
});

test('a page can bring its own decoder; what it gives is checked', async () => {
  const bytes = await file(skins.gardener), given = [];
  const own = await openSkin(bytes, { decode: png => { given.push(png); return skins.gardener; } });
  assert.deepEqual(own.design, (await openSkin(bytes)).design);
  assert.deepEqual(given, [checkSkinFile(bytes).png]);
  for (const decode of [() => { throw new Error('no'); }, async () => { throw new Error('no'); }, () => skins.keeper]) assert.equal((await openSkin(bytes, { decode })).refused.code, 'damaged');
});
