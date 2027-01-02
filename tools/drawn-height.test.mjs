// Everybody is drawn within the height it asks for (heightOf: what is above a place has to leave that much room), in every hat, standing and
// sitting; and nobody is higher than the menu has room for, which draws all of them at one scale and a higher one smaller than the rest.
// A thing held upright by an arm two squares wide lies on half rows: it counts as high as it is drawn. (web/check-world.mjs and
// tools/webkit/page-picker.js look at the same in a browser.)
//   node --test tools/drawn-height.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, props, env } from './lib/pretend-stage.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';

const { drawCompanion, heightOf, makeCompanion } = await import('../engine/companion.js');
const { EVEN } = await import('../ui/menu/pics.js');
const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(read('index.json').map(id => [id, read(`${id}/design.json`)]));
await loadAbilities(Object.values(designs));
const { lanceProp } = await import('../engine/abilities/quixoteparts.js');

// The box around what draw() draws, in squares of size s from the feet at x, y.
function boxOf(draw, { x, y, s }) {
  const ctx = new BoundsCanvas().getContext('2d'), was = env.ctx;
  env.ctx = ctx;
  try { draw(); } finally { env.ctx = was; }
  const [l, t, r, b] = ctx.bounds.map(v => Math.round(v * 100) / 100);      // (a turned one is a hair off)
  return { left: (l - x) / s, top: (t - y) / s, right: (r - x) / s, bottom: (b - y) / s };
}

test('everybody is drawn within the height it asks for', () => {
  const s = 2, high = [];
  for (const [id, design] of Object.entries(designs)) for (const head of ['none', 'tophat', 'crown', 'nightcap']) for (const sit of [false, true]) {
    const me = Object.assign(makeCompanion(design, s), { x: 120, y: 200 });
    me.outfit = { body: 'none', head };
    me.pose.sit = sit;
    const { top } = boxOf(() => drawCompanion(me, 1000), me);
    if (-top * s > heightOf(me) + 0.01) high.push(`${id} in ${head}${sit ? ', sitting' : ''}: ${-top} squares, and it asks for ${heightOf(me) / s}`);
  }
  assert.deepEqual(high, []);
});

test('nobody is too high for its picture in the menu', () => {
  const { h, over, even } = EVEN.pick, room = (h + over) / even, high = [];
  for (const [id, design] of Object.entries(designs)) {
    const me = Object.assign(makeCompanion(design, 2), { x: 120, y: 200 }), { top, bottom } = boxOf(() => drawCompanion(me, 1000), me);
    if (bottom - top > room) high.push(`${id}: ${bottom - top} squares, and there is room for ${room.toFixed(1)}`);
  }
  assert.deepEqual(high, []);
});

test("Don Quixote's lance is where he held it when he lets go of it, and stands on the ground", () => {
  for (const s of [2, 3, 4]) {
    const stage = makeStage({ s, w: 300, h: 160, seed: 'lance' }), me = stage.add(designs['don-quixote'], 'floor', 100);
    try {
      const held = boxOf(() => drawCompanion(me, 1000), me), lance = lanceProp(me, 1), alone = () => boxOf(() => lance.draw(1000), me);
      assert.equal(alone().top, held.top, `size ${s}: its tip`);
      assert.ok(Math.abs(alone().right - held.right) < 0.5, `size ${s}: its ribbon at ${alone().right}, and it was at ${held.right}`);
      lance.stands(1);
      assert.equal(alone().bottom, 0, `size ${s}: on the ground`);
    } finally { props.clear(); stage.done(); }
  }
});
