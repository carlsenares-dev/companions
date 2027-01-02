// Which clothes a companion offers (wardrobe in engine/outfits.js), and the pieces drawn for one alone.
//   node --test tools/wardrobe.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { designs } from './lib/live.mjs';
import { OUTFITS, wardrobe } from '../engine/outfits.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { makeCompanion } from '../engine/companion.js';
import { applySettings } from '../engine/settings.js';

const REST = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0 };
const VIEWS = { front: 'normal', side: 'side' };
const drawn = (design, view, body, more = {}) => buildCompanion(design, { ...REST, ...shapesOf(design)[VIEWS[view]], view, face: 1, outfit: { head: 'none', body }, ...more }, 0);
const less = { ...designs.tux, wardrobe: { suit: true, scarf: { front: { on: ['r'] } }, nobodys: true } };

test('without a list of its own a design offers all shared clothes, with one only those it names', () => {
  const { wardrobe: _, clothes, ...plain } = designs.tux;
  assert.deepEqual(wardrobe(plain, 'body'), OUTFITS.body);
  assert.deepEqual(wardrobe(less, 'body'), { none: 'None', suit: OUTFITS.body.suit, scarf: OUTFITS.body.scarf });
  assert.deepEqual(wardrobe(less, 'head'), OUTFITS.head);
  assert.deepEqual(wardrobe({ ...less, clothes: { sash: 'Sash' } }, 'body'), { none: 'None', suit: OUTFITS.body.suit, scarf: OUTFITS.body.scarf, sash: 'Sash' });
});

test('a saved piece it no longer offers comes off, one it still has stays, and so does one of its own', () => {
  const me = makeCompanion({ ...less, clothes: { sash: 'Sash' } }, 4), wears = body => { applySettings(me, { outfit: { body, head: 'crown' } }); return me.outfit; };
  for (const [saved, worn] of [['chain', 'none'], ['nobodys', 'none'], ['toString', 'none'], ['suit', 'suit'], ['scarf', 'scarf'], ['sash', 'sash']]) assert.deepEqual(wears(saved), { body: worn, head: 'crown' }, saved);
});

// How wide the part of its body is that clothes go on, where that is not all of it ("dress"): from its first column to its last one.
const dressedWidth = ({ body }, view) => {
  const { art } = (view === 'side' && body.side) || body, at = (body.dress ? art : []).flatMap(row => [...row].flatMap((ch, c) => (body.dress.includes(ch) ? [c] : [])));
  return at.length ? Math.max(...at) - Math.min(...at) + 1 : null;
};

test('a piece drawn for one has as many rows and columns as its body has there', () => {
  let seen = 0;
  for (const design of Object.values(designs)) for (const [key, piece] of Object.entries(design.wardrobe ?? {})) if (piece !== true) for (const view of Object.keys(VIEWS)) {
    const { on, over, behind } = piece[view] ?? piece.front, { ar, bottom, L0, R0 } = drawn(design, view, 'none', { outfit: { head: 'none', body: key } }), at = `${design.id} ${view} ${key}`;
    assert.equal(on.length, bottom - ar + 1, `${at}: rows`);
    for (const line of on) assert.equal(line.length, dressedWidth(design, view) ?? R0 - L0 + 1, `${at}: ${line}`);
    for (const [, , rows] of [over, behind].filter(Boolean)) assert.equal(new Set(rows.map(line => line.length)).size, 1, `${at}: rows alike`);
    seen++;
  }
  assert.ok(seen >= 70, String(seen));
});

test('every piece in a list is one there is, and its sleeves and trouser legs have a color', () => {
  const wrong = [], colors = { suit: 'jlwtkp', hoodie: 'mhps', cape: 'oig', armor: 'lmdp', scarf: 'rdws', chain: 'gld' };
  assert.deepEqual(Object.keys(colors), Object.keys(OUTFITS.body).filter(key => key !== 'none'));
  for (const { id, wardrobe: has = {}, clothes = {}, body } of Object.values(designs)) for (const [key, piece] of Object.entries(has)) {
    if (!Object.hasOwn(colors, key) && !Object.hasOwn(clothes, key)) wrong.push(`${id}: no clothes are called ${key}`);
    for (const part of ['arms', 'legs']) if (piece[part] !== undefined && !(piece[part].length === 1 && (colors[key]?.includes(piece[part]) || Object.hasOwn(body.palette ?? {}, piece[part])))) wrong.push(`${id} ${key}: ${part} ${piece[part]}`);
  }
  assert.deepEqual(wrong, []);
});

test('a chain has its pendant in every shape, but on Clawd lying flat, who has it under him', () => {
  const gone = [];
  for (const design of Object.values(designs)) if (design.outfits?.includes('body') && design.wardrobe?.chain?.front) for (const [shape, size] of Object.entries(shapesOf(design))) for (const view of Object.keys(VIEWS)) {
    if (design.id === 'clawd' && shape === 'lie') continue;
    if (!drawn(design, view, 'chain', size).px.some(([, , tag]) => tag === '#FFE07A')) gone.push(`${design.id} ${view} ${shape}`);
  }
  assert.deepEqual(gone, []);
});

test('everybody who can be dressed has something to put on, and those four have all of it', () => {
  const has = id => Object.keys(wardrobe(designs[id], 'body')).filter(key => key !== 'none');
  for (const { id, outfits } of Object.values(designs)) if (outfits?.includes('body')) assert.ok(has(id).length > 0, id);
  for (const id of ['clawd', 'chrome', 'explorer', 'terminal']) assert.deepEqual(has(id), Object.keys(OUTFITS.body).filter(key => key !== 'none'), id);
});

test('a piece drawn for one is there in every shape, and none of it is lower than its feet', () => {
  const own = Object.values(designs).flatMap(design => Object.entries(design.wardrobe ?? {}).filter(([, piece]) => piece !== true).map(([key]) => [design, key]));
  for (const [design, key] of own) for (const [shape, size] of Object.entries(shapesOf(design))) for (const view of Object.keys(VIEWS)) {
    // (Two of its own squares can be at one place, a paw over the tail: each of them is its own, whichever is in front.)
    const bare = new Set(drawn(design, view, 'none', size).px.map(([c, r, tag]) => `${c},${r},${tag}`)), worn = drawn(design, view, key, size).px.filter(([c, r, tag]) => !bare.has(`${c},${r},${tag}`));
    assert.ok(worn.length > 3, `${design.id} ${view} ${shape} ${key}: ${worn.length}`);
    assert.ok(worn.every(([, r]) => r < 0), `${design.id} ${view} ${shape} ${key}: under the ground`);
  }
});

test('a scarf is in one piece in every shape: its loose end hangs from its band, also where a round body is narrow', () => {
  const colors = ['#D8343F', '#9E1F2C', '#F4F1EA', '#CFC6B8'];
  let seen = 0;
  for (const design of Object.values(designs)) if (design.outfits?.includes('body') && Object.hasOwn(wardrobe(design, 'body'), 'scarf')) for (const [shape, size] of Object.entries(shapesOf(design))) for (const view of Object.keys(VIEWS)) {
    const bare = new Map(drawn(design, view, 'none', size).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
    const left = new Set(drawn(design, view, 'scarf', size).px.filter(([c, r, tag]) => colors.includes(tag) && bare.get(`${c},${r}`) !== tag).map(([c, r]) => `${c},${r}`)), at = `${design.id} ${view} ${shape}`;
    assert.ok(left.size > 3, at);
    const from = [[...left][0]];
    left.delete(from[0]);
    while (from.length) { const [c, r] = from.pop().split(',').map(Number); for (const next of [`${c + 1},${r}`, `${c - 1},${r}`, `${c},${r + 1}`, `${c},${r - 1}`]) if (left.delete(next)) from.push(next); }
    assert.equal(left.size, 0, `${at}: ${[...left]}`);
    seen++;
  }
  assert.ok(seen > 100, String(seen));
});

test('a sleeve begins beside the body, and the hand stays bare', () => {
  for (const [armL, sleeve, hand] of [['side', [-1, 0], [-2, 0]], ['down', [-1, 1], [-2, 1]], ['up', [-1, -1], [-2, -2]]]) {
    const { px, L0, top } = drawn(designs.mail, 'front', 'suit', { armL }), row = top + designs.mail.body.arms.row;
    const last = ([dc, dr]) => px.filter(([c, r]) => c === L0 + dc && r === row + dr).at(-1)[2];
    assert.deepEqual([last(sleeve), last(hand)], ['#2E3038', '@arms'], armL);
  }
});

test('a capital letter in a piece is that color of the companion itself, any other one it has none for is nothing', () => {
  const piece = on => ({ ...designs.terminal, wardrobe: { chain: { front: { on } } } }), nothing = Array(4).fill('.'.repeat(12)), at = design => new Map(drawn(design, 'front', 'chain').px.map(([c, r, tag]) => [`${c},${r}`, tag]));
  const bare = at(piece(nothing)), covered = at(piece(['.D..........', '..Zq........', 'g...........', nothing[3]])), others = [...covered].filter(([square, tag]) => bare.get(square) !== tag);
  assert.deepEqual(others.map(([, tag]) => tag).sort(), ['#F2C230', '@D']);
  assert.equal(bare.get(others.find(([, tag]) => tag === '@D')[0]), '@P');                // (the top of its prompt)
  // Clothes of its own under a key nobody has colors for: nothing of them, and all the rest as ever.
  const mine = { ...designs.terminal, clothes: { sash: 'Sash' }, wardrobe: { sash: { front: { on: ['g'.repeat(12), ...nothing.slice(1)] } } } };
  assert.deepEqual(drawn(mine, 'front', 'sash').px, drawn(mine, 'front', 'none').px);
});
