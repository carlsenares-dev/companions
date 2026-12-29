// The giant of the player skins (engine/abilities/playergiant.js): node --test tools/playergiant.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { testDesign } from './skin/test-design.mjs';

// Canvases that draw nothing (the engine makes some as it loads).
const context = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: context }) };
globalThis.window = { devicePixelRatio: 1 };
let now = 1000;
performance.now = () => now;

const { env } = await import('../engine/core.js'), { initWorld, FLOOR } = await import('../engine/world.js'), { props } = await import('../engine/stage.js');
const { makeCompanion } = await import('../engine/companion.js');
const { default: giant, stageFor } = await import('../engine/abilities/playergiant.js'), { takeApart, giantOf } = await import('../engine/abilities/playergiantbody.js');

const S = 4, skin = testDesign('gardener');
function screen(w, h, windows = [], { keepFree } = {}) {
  env.ctx = context(); Object.assign(env, { S, W: w * S, H: h * S });
  const edges = windows.map((q, i) => ({ id: `w${i}`, ownerId: `win:${i}`, kind: 'edge', x1: q.x1 * S, x2: q.x2 * S, y: q.y * S }));
  initWorld({ snapshot: () => ({ surfaces: edges, occluders: edges.map((q, i) => ({ id: q.ownerId, l: q.x1, r: q.x2, t: q.y, b: (windows[i].bottom ?? h) * S, z: i + 1 })),
    floor: { y: h * S - 6, x1: 0, x2: w * S }, keepFree, viewport: { width: env.W, height: env.H } }) });
}
function builder(x) {
  const me = makeCompanion(skin, S);
  Object.assign(me, { x: x * S, y: env.H - 6, anchor: { ledge: FLOOR, dx: x * S, rest: 'stand' } });
  return me;
}
// What it takes up, standing and as it falls: [left, right] on screen.
const span = (stage, made) => { const x = stage.ledge.geom().x1 + stage.dx, back = made.half * stage.u, over = made.tall * stage.u; return stage.dir > 0 ? [x - back, x + over] : [x - over, x + back]; };

test('it fits on the screen, standing and fallen over, wherever its builder stands', () => {
  for (const [w, h] of [[400, 260], [260, 170], [170, 120]]) for (let x = 10; x < w; x += 20) {
    screen(w, h);
    const me = builder(x), made = takeApart(me), stage = stageFor(me, made);
    assert.ok(stage, `${w} by ${h}: a stage at ${x}`);
    const [l, r] = span(stage, made);
    assert.ok(l >= 0 && r <= env.W, `${w} by ${h}, at ${x}: from ${l} to ${r}`);
    assert.ok(made.tall * stage.u < env.H, 'under the top of the screen');
  }
});

test('no room, no giant; and it is for fun alone', () => {
  screen(60, 60);
  const me = builder(30), made = takeApart(me);
  assert.equal(stageFor(me, made), null);
  assert.equal(giant.ultra, undefined);
});

test('never where a window is in front of the floor', () => {
  screen(400, 260, [{ x1: 0, x2: 230, y: 20 }]);
  const me = builder(245), made = takeApart(me), stage = stageFor(me, made);
  assert.ok(stage);
  assert.ok(span(stage, made)[0] >= 230 * S, 'beside the window');
});

test('where text is kept free, on the top of a window only where no other window is behind it', () => {
  // The front window reaches down to the bottom, so its top is all there is; behind it, one as wide as the screen or only on its left.
  const front = { x1: 20, x2: 380, y: 200 }, stage = (behind, keepFree) => {
    screen(400, 260, [{ x1: 0, x2: behind, y: 30 }, front], { keepFree });
    const me = builder(200), made = takeApart(me), it = stageFor(me, made);
    return it && { on: it.ledge.id, left: span(it, made)[0] };
  };
  assert.equal(stage(400, false)?.on, 'w1', 'without that, over the one behind');
  assert.equal(stage(400, true), null, 'no room beside the one behind');
  const beside = stage(150, true);
  assert.equal(beside?.on, 'w1');
  assert.ok(beside.left >= 150 * S - 1, `beside it: from ${beside.left}`);
});

test('let go at any moment, it is gone soon and leaves nothing behind', () => {
  for (const cut of [50, 700, 1900, 2600, 4200]) {
    screen(400, 260); props.clear();
    const me = builder(200), made = takeApart(me), stage = stageFor(me, made), t0 = now;
    const big = giantOf(me, () => ({ x: stage.dx, y: env.H - 6 }), stage.u, stage.dir, made);
    const until = t => { while (now - t0 < t) { now += 16; for (const p of [...props]) p.draw?.(now); for (const p of [...props]) p.drawFront?.(now); } };
    until(Math.min(cut, 2300));
    if (cut > 2300) { assert.ok(big.built()); big.crumble(stage.dir * 62, () => [0, env.W]); until(cut); }
    assert.equal(props.size, 1, `at ${cut}: it is there`);
    big.letGo();
    until(cut + 4000);
    assert.equal(props.size, 0, `let go at ${cut}`);
  }
});

test('both the flying pixels and the ones in place are plain in their own color', async t => {
  const { bringBlocks } = await import('../engine/own-blocks.js');
  const { readFile } = await import('node:fs/promises');
  const { block } = JSON.parse(await readFile(new URL('./blocks/stripe.json', import.meta.url)));
  const old = document.createElement;
  t.after(() => { document.createElement = old; bringBlocks([]); props.clear(); });
  screen(400, 260);
  const me = builder(200), body = takeApart(me);
  bringBlocks([block]);
  function painted(kind) {
    me.block = kind;
    const sheets = [];
    document.createElement = () => {
      const ctx = context(), paint = [];
      ctx.fillRect = (...rect) => paint.push([ctx.fillStyle, ...rect]);
      ctx.drawImage = () => paint.push('picture');
      sheets.push(paint);
      return { getContext: () => ctx };
    };
    const big = giantOf(me, () => ({ x: 800, y: env.H - 6 }), 3, 1, body, { fly: 100, takes: 100 });
    const parts = sheets.length;
    big.draw(now + 50);
    assert.ok(sheets.slice(parts).some(calls => calls.length));
    big.draw(now + 250);
    assert.ok(sheets.slice(0, parts).every(calls => calls.length));
    props.delete(big);
    return sheets;
  }
  assert.deepEqual(painted('block:' + block.id), painted('linen'));
});

test('its canvases stay small, however big it is and however sharp the screen', () => {
  const made = [], real = document.createElement;
  document.createElement = () => { const c = real(); made.push(c); return c; };
  window.devicePixelRatio = 3;
  try {
    screen(400, 260); props.clear();
    const me = Object.assign(builder(200), { s: 10 }), body = takeApart(me);
    const big = giantOf(me, () => ({ x: 800, y: env.H - 6 }), 10, 1, body);
    for (let k = 0; k < 200; k++) { now += 16; for (const p of [...props]) p.draw?.(now); }
    big.crumble(62, () => [0, env.W]);
  } finally { document.createElement = real; window.devicePixelRatio = 1; }
  const largest = Math.max(...made.map(c => c.width * c.height)), all = made.reduce((sum, c) => sum + c.width * c.height, 0);
  assert.ok(largest < 3.1e6 && all < 16e6, `the largest has ${Math.round(largest / 1e6)} million pixels, all of them ${Math.round(all / 1e6)}`);
});
