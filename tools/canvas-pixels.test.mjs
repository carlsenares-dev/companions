// How many pixels the canvas has for a point of the page is its world's to say, and can be fewer than the screen has: every
// picture that is made first and then put on the canvas has as many. It can change in the middle of a move.
//   node --test tools/canvas-pixels.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { PaintedCanvas, design, startLive } from './live-runtime.mjs';
import { density, env, onPixel, tick } from '../engine/core.js';
import { stream } from '../engine/abilities/water.js';
import { lightsProp } from '../engine/abilities/lightslide.js';
import { drawTile } from '../engine/abilities/tiles.js';
import { props } from '../engine/stage.js';

// Every picture put on a canvas from here on: how many of its pixels go on a point, across.
const placed = [], { drawImage } = Object.getPrototypeOf(new PaintedCanvas().getContext());
Object.getPrototypeOf(new PaintedCanvas().getContext()).drawImage = function (canvas, ...to) {
  if (to.length === 4) placed.push(canvas.width / to[2]);
  return drawImage.call(this, canvas, ...to);
};
const options = { companions: ['bit'], alive: false, gatherings: 'never', size: 3 };

test('without a runtime it is the screen’s, with one what its world says', async t => {
  t.after(() => { globalThis.devicePixelRatio = 1; });
  globalThis.devicePixelRatio = 2;
  assert.equal(density(), 2);
  const { runtime, screen, step, stop } = await startLive({ designs: { bit: design('bit') }, dpr: 1, options });
  assert.equal(density(), 1, 'fewer than the screen has');
  screen.viewport = { width: 1200, height: 800 };
  await step(1);
  assert.equal(density(), 2, 'a world that says nothing');
  screen.viewport = { width: 1200, height: 800, dpr: 1 };
  await step(1);
  assert.equal(density(), 1);
  assert.equal(runtime.getOptions().size, 3);
  await stop();
  assert.deepEqual([env.dpr, density()], [null, 2], 'and the screen’s again afterwards');
});

test('lowering the stage resolution leaves the screen density, the size and the spot alone', async () => {
  const { canvas, screen, all: { bit }, step, stop } = await startLive({ designs: { bit: design('bit') }, dpr: 2, options });
  try {
    await step(60);
    const here = () => [bit.x, bit.y, bit.s, env.W, env.H, density()];
    const before = here();
    screen.viewport = { ...screen.viewport, renderDpr: 0.5 };
    await step(1);
    assert.deepEqual([canvas.width, canvas.height], [600, 400]);
    assert.deepEqual(here(), before);
    delete screen.viewport.renderDpr;
    await step(1);
    assert.deepEqual([canvas.width, canvas.height], [2400, 1600]);
    assert.deepEqual(here(), before);
  } finally { await stop(); }
});

test('one that is turned is drawn in the canvas’s pixels, not the screen’s, and goes on when those change', async t => {
  t.after(() => { globalThis.devicePixelRatio = 1; });
  globalThis.devicePixelRatio = 2;
  const { runtime, canvas, screen, step, all: { bit }, stop } = await startLive({ designs: { bit: design('bit') }, dpr: 1, options });
  await step(60);
  let turns = 0;
  runtime.commands.run(bit, async g => { for (;;) { bit.rot = 0.3 + turns++ / 1000; await tick(g); } });
  await step(5);
  const { gen, x, y, s } = bit;
  for (const dpr of [1, 2, 1]) {
    screen.viewport = { ...screen.viewport, dpr };
    await step(1);
    placed.length = 0;
    const before = turns;
    await step(3);
    assert.equal(canvas.width, 1200 * dpr);
    assert.ok(placed.length >= 3 && placed.every(n => Math.abs(n - dpr) < 0.05), `${dpr} to a point: ${placed}`);
    assert.ok(turns > before, 'it goes on');
    assert.deepEqual([bit.gen, bit.x, bit.y, bit.s], [gen, x, y, s], 'the same move, where it was');
  }
  await stop();
});

test('squares drawn half a square off end on whole pixels of the canvas, at sizes with odd squares too', () => {
  assert.deepEqual([[1.5, 1], [1.5, 2], [1.5, 1.25], [-4.5, 1]].map(([v, d]) => onPixel(v, d)), [2, 1.5, 1.5, -4]);
  const was = { ...env }, edges = [], me = { x: 300, y: 200, s: 3, shape: {} };
  const ctx = { globalAlpha: 1, fillRect: (...r) => edges.push(...r) };
  for (const quiet of ['save', 'restore', 'translate', 'scale', 'rotate', 'beginPath', 'fill', 'arc']) ctx[quiet] = () => {};
  const things = {
    water: () => stream(me, t => ({ x: 100 + 90 * t, y: 200 - 60 * t }), ['#111111', '#222222', '#333333', '#444444'], { from: 0, to: 1 }),
    lights: () => Object.assign(lightsProp(me, { x: 100, y: 100 }, { x: 190, y: 130 }, 3), { shown: 1 }),
    tile: () => ({ draw: () => drawTile(ctx, 3, { n: 0 }) }),
  };
  try {
    for (const dpr of [1, 2]) for (const [name, make] of Object.entries(things)) {
      Object.assign(env, { ctx, dpr, S: 3 });
      edges.length = 0;
      const prop = make();
      (prop.draw ?? prop.drawFront)(1000);
      assert.ok(edges.length > 30, `${name}: ${edges.length}`);
      assert.deepEqual(edges.filter(v => !Number.isInteger(v * dpr)), [], `${name} with ${dpr} to a point`);
      props.delete(prop);
    }
  } finally { Object.assign(env, was); }
});

test('the engine asks for the screen’s pixels in one place only', () => {
  const asks = readdirSync(new URL('../engine/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.js'))
    .filter(file => /devicePixelRatio/.test(readFileSync(new URL(`../engine/${file}`, import.meta.url), 'utf8')));
  assert.deepEqual(asks, ['core.js']);
});
