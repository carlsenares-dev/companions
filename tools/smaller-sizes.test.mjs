// Sizes under 3 (2 and 2.5): what is written stays readable, the limits, and the sizes next to the others.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design, startLive } from './live-runtime.mjs';
import { env, readable } from '../engine/core.js';
import { SIZES, scaleOf } from '../engine/companion.js';
import { bubbleOf } from '../engine/speech.js';
import { clockNow } from '../engine/clock.js';
import { Cancelled, startRun } from '../engine/core.js';
import { spawnBabies } from '../engine/acts.js';
import { props } from '../engine/stage.js';
import { unitOf as badgeUnit } from '../engine/abilities/badge.js';
import { number } from '../engine/abilities/countsheep.js';
import { tagProp } from '../engine/abilities/percent.js';
import { sizesFor } from '../maker/stage-world.js';
import { nextSize } from '../ui/size.js';

// env as the runtime sets it for a size: `unit` canvas pixels per step of size.
const setSize = (size, unit) => Object.assign(env, { S: unit === 1 ? size : Math.round(size * unit), unit });
// Every rectangle that a bubble over a companion (its box: bbox) is drawn with.
function bubble(text, bbox, { W = 600, H = 400 } = {}) {
  const rects = [], ctx = { fillStyle: '', fillRect: (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); } };
  Object.assign(env, { ctx, W, H });
  bubbleOf({ alpha: 1, bbox }, text).drawFront();
  const ink = rects.filter(r => r.color === '#1E1E24');
  return { dot: ink[0].w, l: Math.min(...rects.map(r => r.x)), t: Math.min(...rects.map(r => r.y)),
    r: Math.max(...rects.map(r => r.x + r.w)), b: Math.max(...rects.map(r => r.y + r.h)) };
}

test('a bubble\'s letters are never smaller than at size 3, on every kind of screen', () => {
  const box = { l: 280, r: 320, t: 300, b: 340 }, dots = unit => [2, 2.5, 3, 5].map(size => { setSize(size, unit); return bubble('Hello!', box).dot; });
  assert.deepEqual(dots(1), [1, 1, 1, 2]);
  assert.deepEqual(dots(1.25), [1, 1, 1, 2]);
  assert.deepEqual(dots(1.5), [2, 2, 2, 3]);
  assert.deepEqual(dots(2), [2, 2, 2, 4]);
  assert.deepEqual(dots(3), [4, 4, 4, 6]);
});

test('at size 2 a bubble stands right above the head and stays on the screen', () => {
  for (const unit of [1, 2]) {
    setSize(2, unit);
    const s = env.S, tall = 15 * s, wide = 12 * s, W = 700, H = 500;
    for (const [x, y] of [[W / 2, H - 10], [wide / 2, H - 10], [W - wide / 2, H - 10], [W / 2, tall + 4], [wide / 2, tall + 4], [W - wide / 2, tall + 4]]) {
      const bbox = { l: x - wide / 2, r: x + wide / 2, t: y - tall, b: y };
      const q = bubble('It looks like you\'re writing a letter. Would you like help?', bbox, { W, H }), at = `${unit}: ${x}, ${y}`;
      assert.ok(q.l >= 0 && q.t >= 0 && q.r <= W && q.b <= H, `${at}: off the screen ${JSON.stringify(q)}`);
      if (y > 200) assert.ok(q.b <= bbox.t && bbox.t - q.b <= 2 * s, `${at}: ${bbox.t - q.b} above its head`);
    }
  }
});

test('what is written on its own keeps at least size 3\'s scale, and from size 3 on nothing changes', () => {
  for (const [unit, three] of [[1, 3], [1.25, 4], [2, 6]]) {
    setSize(2, unit);
    assert.deepEqual([readable(), readable(2), readable(three + 2)], [three, three, three + 2], `at ${unit}`);
    for (const size of [3, 4, 8]) { setSize(size, unit); assert.deepEqual([readable(), readable(2)], [env.S, 2], `${size} at ${unit}`); }
  }
});

test('the size goes from 2 to 8, otherwise the default, at the start and when it is changed', async t => {
  const live = async size => {
    const world = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never', size } });
    t.after(world.stop);
    return world.runtime;
  };
  for (const [size, is] of [[2, 2], [1, 5], [-3, 5], [3, 3], [8, 8], [9, 5], ['2.5', 2.5], [[6], 5], [true, 5], ['6px', 5]]) {
    const runtime = await live(size);
    assert.equal(runtime.getOptions().size, is, `starting at ${size}`);
    runtime.setOptions({ size: 4 }); runtime.setOptions({ size });
    assert.equal(runtime.getOptions().size, is, `set to ${size}`);
    await runtime.destroy();
  }
});

test('minus and plus go by a half below 4 where the screen has two pixels to a point, else to the next whole size', () => {
  const walk = (from, by, dpr) => { const sizes = [from]; for (let size = from; (size = nextSize(size, by, dpr)) !== sizes.at(-1);) sizes.push(size); return sizes; };
  for (const dpr of [2, 3]) {
    assert.deepEqual(walk(2, 1, dpr), [2, 2.5, 3, 3.5, 4, 5, 6, 7, 8]);
    assert.deepEqual(walk(8, -1, dpr), [8, 7, 6, 5, 4, 3.5, 3, 2.5, 2]);
  }
  for (const dpr of [1, 1.25, 1.75, undefined]) {
    assert.deepEqual(walk(2, 1, dpr), [2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(walk(8, -1, dpr), [8, 7, 6, 5, 4, 3, 2]);
    assert.deepEqual([nextSize(2.5, 1, dpr), nextSize(2.5, -1, dpr), nextSize(3.5, 1, dpr), nextSize(3.5, -1, dpr)], [3, 2, 4, 3], 'from a half');
  }
  // (a page's own size may be anything)
  assert.deepEqual([nextSize(2.7, 1, 2), nextSize(2.7, -1, 2), nextSize(4.3, -1, 2), nextSize(4.3, 1, 2)], [3, 2.5, 4, 5]);
});

test('a half size is drawn in whole pixels of the screen, and at the next whole size where a point has one', async t => {
  const start = async (size, dpr, pixelScale) => {
    const world = await startLive({ designs: { bit: design('bit') }, dpr, options: { companions: ['bit'], alive: false, gatherings: 'never', size, ...(pixelScale && { pixelScale }) } });
    t.after(world.stop);
    return world;
  };
  for (const [size, dpr, S] of [[2.5, 1, 3], [3.5, 1, 4], [2.5, 2, 2.5], [3.5, 2, 3.5], [2.5, 3, 8 / 3], [3, 1, 3], [3, 1.25, 3], [5, 1.5, 5]]) {
    const { runtime, all } = await start(size, dpr);
    assert.deepEqual([env.S, all.bit.s, runtime.getOptions().size], [S, S, size], `${size} at ${dpr}`);
    await runtime.destroy();
  }
  // The host's own scale: whole canvas pixels, as ever.
  for (const [size, pixelScale, S] of [[2, 2, 4], [2.5, 2, 5], [2, 1.25, 3], [3, 1.25, 4], [3, 0.83, 2]]) {
    const { runtime } = await start(size, 2, pixelScale);
    assert.deepEqual([env.S, env.unit], [S, pixelScale], `${size} times ${pixelScale}`);
    await runtime.destroy();
  }
  // The page goes to another screen, or is zoomed.
  const { runtime, all, screen, step } = await start(2.5, 2);
  screen.viewport = { ...screen.viewport, dpr: 1 };
  await step(2);
  assert.deepEqual([env.S, all.bit.s, runtime.getOptions().size], [3, 3, 2.5]);
  screen.viewport = { ...screen.viewport, dpr: 2 };
  await step(2);
  assert.deepEqual([env.S, all.bit.s], [2.5, 2.5]);
});

test('a companion\'s own size next to the others is in order at every size, and none is under 2 pixels', () => {
  const steps = Object.keys(SIZES).map(Number).sort((a, b) => a - b);
  for (const unit of [1, 1.25, 1.5, 2, 3]) for (const size of [2, 2.5, 3, 3.5, 4]) {
    setSize(size, unit);
    const scales = steps.map(step => scaleOf({ size: step })), at = `${size} at ${unit}: ${scales}`;
    assert.deepEqual(scales, [...scales].sort((a, b) => a - b), at);
    assert.ok(scales[0] >= 2 && scales[2] === env.S && scales[3] > env.S && scales[4] > scales[3], at);
  }
});

// What it gave before there were smaller sizes: [min, max, pixelScale, the runtime's size for min - 1, min, min + 1 and max].
test('the editor\'s stage has the sizes it always had', () => {
  const had = { 1: [2, 7, 2.49 / 3, [3, 3, 3 / 0.83, 8]], 1.5: [3, 9, 3.49 / 3, [3, 3, 12 / 3.49, 27 / 3.49]], 2.25: [4, 12, 4.49 / 3, [3, 3, 15 / 4.49, 8]], 2.5: [5, 15, 5.49 / 3, [3, 3, 18 / 5.49, 8]] };
  for (const [unit, [min, max, pixelScale, options]] of Object.entries(had)) {
    const now = sizesFor(Number(unit));
    assert.deepEqual([now.min, now.max, now.pixelScale], [min, max, pixelScale], unit);
    [min - 1, min, min + 1, max].forEach((size, i) => assert.ok(Math.abs(now.option(size) - options[i]) < 1e-9, `${size} at ${unit}: ${now.option(size)}`));
  }
});

test('a sign or a number that stands on its own keeps size 3\'s letters at size 2, a badge\'s get smaller with it', () => {
  // The largest square of its letters, and where they begin and end over the ground, for what `draw` puts up.
  const drawn = (size, unit, put) => {
    setSize(size, unit);
    const rects = [], ctx = new Proxy({ globalAlpha: 1, fillStyle: '', fillRect: (x, y, w, h) => { rects.push({ y, w, h }); } }, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });
    Object.assign(env, { ctx, W: 900, H: 600 });
    const s = env.S, me = { s, x: 400, y: 500, alpha: 1, face: 1, bbox: { l: 400 - 7 * s, r: 400 + 7 * s, t: 500 - 15 * s, b: 500 }, shape: { bw: 14 }, look: { color: () => '#123456' } }, before = new Set(props);
    put(me);
    for (const prop of [...props]) if (!before.has(prop)) { prop.drawFront(clockNow() + 400); props.delete(prop); }
    return { dot: Math.min(...rects.map(r => r.h)), ends: (me.y - Math.max(...rects.map(r => r.y + r.h))) / s };
  };
  const count = me => number(me, 3, me.x, me.y - 24 * me.s), nines = me => { tagProp(me, '99.9%'); };
  for (const unit of [1, 2]) for (const [what, put] of [['a number', count], ['a sign', nines]]) {
    const small = drawn(2, unit, put), usual = drawn(3, unit, put);
    assert.equal(small.dot, usual.dot, `${what} at ${unit}: letters`);
    if (put === count) assert.ok(small.ends >= usual.ends - 1, `${what} at ${unit}: ${small.ends} rows over the ground, ${usual.ends} at size 3`);
  }
  setSize(2, 2);
  assert.equal(badgeUnit(env.S), 2);
});

test('a picture that is small because it has to be (the gallery, a film) has its words as small', () => {
  setSize(2, 1);
  env.READ_S = 0;
  try { assert.deepEqual([readable(), readable(1)], [2, 1]); } finally { env.READ_S = 3; }
});

test('at a half size nobody gets bigger by hopping, and a line of text still makes one smaller', async t => {
  const { runtime, all, step, stop } = await startLive({ designs: { duck: design('duck'), usb: design('usb') }, dpr: 2, options: { companions: ['duck', 'usb'], alive: false, gatherings: 'never', size: 2.5 } });
  t.after(stop);
  const seen = new Set();
  for (let i = 0; i < 150; i++) { await step(); seen.add(all.duck.s).add(all.usb.s); }   // (they arrive with a hop)
  assert.deepEqual([...seen], [2.5]);
  const { duck } = all;
  for (const [put, is] of [[3, 2.5], [2.5, 2.5], [2, 2], [4, 4]]) { duck.s = put; assert.equal(duck.s, is, `${put}`); }
  runtime.setCompanion('duck', { size: 1 });
  assert.equal(duck.s, 3.5);
  runtime.setOptions({ size: 3 });
  for (const s of [2, 3, 4, 5]) { duck.s = s; assert.equal(duck.s, s, 'at a whole size as put'); }
});

test('babies are smaller than the one they belong to at every size', async t => {
  const { runtime, all, step, until, stop } = await startLive({ designs: { clawd: design('clawd') }, options: { companions: ['clawd'], alive: false, gatherings: 'never', size: 2 } });
  t.after(stop);
  const { clawd } = all;
  assert.ok(await until(() => clawd.anchor && !clawd.moving), 'it stands');
  for (const [size, baby] of [[2, 1], [3, 2], [4, 2], [8, 4]]) {
    runtime.setOptions({ size }); clawd.babies.length = 0;
    spawnBabies(startRun(clawd)).catch(e => { if (!(e instanceof Cancelled)) throw e; });
    assert.ok(await until(() => clawd.babies.length), `one comes at ${size}`);
    assert.equal(clawd.babies[0].c.s, baby, `at ${size}`);
    await step(60);
  }
});
