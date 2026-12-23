// The pictures of limbs (drawLimb in engine/companion.js): one stays the same however the limb turns, so it's painted once and
// then only placed; new colors, another size and a finer screen get a picture of their own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from './lib/live.mjs';
import { env } from '../engine/core.js';
import { makeCompanion, drawCompanion } from '../engine/companion.js';
import { lookFor } from '../engine/skins.js';

// A screen that notes what is placed on it, and how often each of those was painted anew (its size set).
const painted = new Map(), create = document.createElement;
document.createElement = tag => {
  const canvas = create(tag); let wide = canvas.width;
  Object.defineProperty(canvas, 'width', { get: () => wide, set(v) { wide = v; painted.set(canvas, (painted.get(canvas) || 0) + 1); } });
  return canvas;
};
const total = () => [...painted.values()].reduce((a, b) => a + b, 0);
function draw(me, now) {
  const screen = create('canvas'), ctx = screen.getContext('2d'), placed = [], before = total(), old = env.ctx;
  ctx.drawImage = canvas => placed.push(canvas);
  env.ctx = ctx;
  try { drawCompanion(me, now); } finally { env.ctx = old; }
  return { placed, anew: total() - before };
}
const walker = (skin = 'original', s = 4) => {
  const me = Object.assign(makeCompanion(designs.ares, s), { x: 200, y: 200, look: lookFor(designs.ares, skin) });
  me.pose.legs = 'walk';
  return me;
};
const stride = (me, steps, from = 0) => Array.from({ length: steps }, (_, i) => { me.pose.stride = (from + i) * 0.4; return draw(me, 1000 + (from + i) * 30); });

test('whoever walks has its legs and arms painted once, and only placed from then on', () => {
  const me = walker(), first = stride(me, 3), rest = stride(me, 40, 3), sum = steps => steps.reduce((n, { anew }) => n + anew, 0);
  const pictures = new Set(first.flatMap(({ placed }) => placed));
  assert.equal(sum(first), pictures.size);
  assert.equal(sum(rest), 0);
  for (const { placed } of rest) { assert.equal(placed.length, 4); assert.ok(placed.every(canvas => pictures.has(canvas))); }
});

test('a second one that looks the same uses the same pictures; another color, size or screen has its own', () => {
  const [mine] = stride(walker(), 1), [same] = stride(walker(), 1);
  assert.equal(same.anew, 0);
  const others = [stride(walker('blue'), 1)[0], stride(walker('original', 5), 1)[0]];
  window.devicePixelRatio = 2;
  try { others.push(stride(walker(), 1)[0]); } finally { window.devicePixelRatio = 1; }
  for (const { anew, placed } of others) { assert.ok(anew > 0); assert.ok(placed.every(c => !mine.placed.includes(c))); }
  assert.equal(stride(walker(), 1)[0].anew, 0, 'and the first ones are still there');
});

test('a leg somebody painted a square on has a picture of its own, and the one without paint keeps its own', () => {
  const { zombie } = designs, rows = zombie.body.legs.art, MINE = 'my-aaaaaaaaaaaa';
  const painted = at => ({ ...zombie, skins: { ...zombie.skins, [MINE]: { label: 'Mine', ink: { colors: { a: '#ff5fa2' }, plain: {}, drawings: { leg: rows.map((row, r) => [...row].map(ch => (ch !== '.' && r === at ? 'a' : '.')).join('')) } } } } });
  const step = look => { const me = Object.assign(makeCompanion(zombie, 4), { x: 200, y: 200, look }); me.pose.legs = 'walk'; return stride(me, 1, 1)[0]; };
  const plain = step(lookFor(zombie, 'original')), all = [plain, step(lookFor(painted(0), MINE)), step(lookFor(painted(rows.length - 1), MINE))];
  for (const { anew, placed } of all) { assert.ok(anew > 0); assert.equal(new Set(placed).size, 1, 'both legs are the same picture'); }
  assert.equal(new Set(all.map(({ placed }) => placed[0])).size, 3);
  assert.equal(step(lookFor(zombie, 'original')).anew, 0);
});

test('the limbs of a skin that moves share one canvas and push nobody else out', () => {
  stride(walker(), 1);
  const gold = stride(walker('gold'), 400);
  assert.ok(gold.at(-1).placed.length > 1);
  assert.equal(new Set(gold.flatMap(({ placed }) => placed)).size, 1);
  assert.equal(stride(walker(), 1)[0].anew, 0);
});

test('there are never more than a few hundred pictures, and the ones in use stay', () => {
  const me = walker(), all = new Set();
  for (let i = 0; i < 500; i++) {
    for (const canvas of stride(walker('original', 3 + i / 500), 1)[0].placed) all.add(canvas);
    assert.equal(stride(me, 1, i)[0].anew, 0);
  }
  assert.ok(all.size <= 300, `${all.size} canvases`);
});
