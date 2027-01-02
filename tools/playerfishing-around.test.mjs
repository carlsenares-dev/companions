// The player skins' quiet fishing (engine/abilities/playerfishing.js) where something changes around it: its window, another one in front,
// another companion, text beside it. Its own course is in playerfishing.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import fishing from '../engine/abilities/playerfishing.js';
import { props } from '../engine/stage.js';

const id = 'skin-gardener';
designs[id] = testDesign('gardener');
const edge = { id: 'w', ownerId: 'w', kind: 'edge', x1: 120, x2: 480, y: 420 };
const windowBox = { id: 'w', l: 120, r: 480, t: 420, b: 800, z: 1 };

const rod = me => [...props].find(p => p.owner === me && p.kind === 'fishing');
async function scene(t, { at = 'w', x = 450, others = [], ...options } = {}) {
  const world = await live([id, ...others], {
    size: 3, surfaces: [edge], occluders: [{ ...windowBox }], layered: true,
    ...options,
  });
  t.after(() => world.close());
  await world.until(() => world.runtime.inspect.cast.every(me => me.idle));
  world.place(id, at, x);
  return [world, world.me(id)];
}

test('a window narrowing during the approach invalidates the fishing destination immediately', async t => {
  const [world, me] = await scene(t, { x: 390 });
  world.runtime.commands.run(me, fishing.idle);
  await world.until(() => me.moving && me.x > 394);
  assert.equal(me.dest.dx, 333);
  world.screen.surfaces[0].x2 = world.screen.occluders[0].r = 459;
  const x = me.x;
  await world.play(160);
  assert.deepEqual(world.errors, []);
  assert.ok(me.idle && Math.abs(me.x - x) <= 3,
    `expected the approach to stop at x=${x}, got x=${me.x} and idle=${me.idle}`);
});

test('quiet fishing releases the puddle when another companion is put next to the float', async t => {
  const [world, me] = await scene(t, { at: 'floor', x: 660, others: ['bit'] });
  world.place('bit', 'floor', 1100);
  world.runtime.commands.run(me, fishing.idle);
  await world.until(() => rod(me)?.hung === 0);
  const k = rod(me), { x } = k.at(k.tip());
  world.place('bit', 'floor', x);
  await world.play(160);
  assert.equal(!!rod(me), false, 'the puddle and tackle should clear when the spot becomes occupied');
  assert.deepEqual(world.errors, []);
});

test('whoever only walks past the puddle ends nothing', async t => {
  const [world, me] = await scene(t, { at: 'floor', x: 660, others: ['bit'] });
  const { travelTo } = await import('../engine/travel.js'), { FLOOR } = await import('../engine/world.js');
  world.place('bit', 'floor', 900);
  world.runtime.commands.run(me, fishing.idle);
  await world.until(() => rod(me)?.hung === 0);
  const k = rod(me), { x } = k.at(k.tip()), bit = world.me('bit');
  world.runtime.commands.run(bit, g => travelTo({ ledge: FLOOR, dx: 300 - FLOOR.geom().x1, rest: 'stand' }, g, 'walk'));
  await world.until(() => bit.moving && bit.x < x);
  assert.equal(rod(me), k);
  assert.deepEqual(world.errors, []);
});

test('a new foreground window crossing the puddle stops the move', async t => {
  const [world, me] = await scene(t, { x: 300 });
  world.runtime.commands.run(me, fishing.idle);
  await world.until(() => rod(me)?.hung === 0);
  const k = rod(me), { x } = k.at(k.tip()), { y, s } = me;
  world.screen.occluders.push({ id: 'dialog', l: x + s, r: x + 4 * s, t: y - 4 * s, b: y + 4 * s, z: 2 });
  await world.play(160);
  assert.equal(!!rod(me), false, 'partial cover of the puddle counts even when the owner remains visible');
  assert.deepEqual(world.errors, []);
});

test('the floor fallback keeps its rod off text on a windowless page', async t => {
  const x = 660, y = 880, s = 3;
  const text = { id: 'text', l: x + 8 * s, r: x + 10 * s, t: y - 21 * s, b: y - 10 * s, z: 1 };
  const [world, me] = await scene(t, {
    at: 'floor', x, layered: false, occluders: [text],
    surfaces: [{ id: 'text-top', ownerId: 'text', kind: 'text', x1: text.l, x2: text.r, y: text.t, sit: false }],
    floor: { rest: [[0, text.l], [text.r, 1600]] },
  });
  const { env } = await import('../engine/core.js');
  const { BoundsContext } = await import('./lib/bounds-canvas.mjs');
  const recorder = new BoundsContext(null);
  let covered = false;
  const paint = recorder.paint;
  recorder.paint = function (box, style) {
    const [l, top, r, b] = box, [cl, ct, cr, cb] = this.clipBox;
    covered ||= this.globalAlpha > 0 && Math.max(l, cl, text.l) < Math.min(r, cr, text.r)
      && Math.max(top, ct, text.t) < Math.min(b, cb, text.b);
    paint.call(this, box, style);
  };
  world.runtime.commands.run(me, fishing.idle);
  for (let i = 0; i < 180 && !covered; i++) {
    await world.frame();
    const k = rod(me);
    if (!k) continue;
    const ctx = env.ctx;
    env.ctx = recorder;
    try { k.draw(world.now); } finally { env.ctx = ctx; }
  }
  assert.equal(covered, false, 'no tackle square should overlap the text');
  assert.deepEqual(world.errors, []);
});
