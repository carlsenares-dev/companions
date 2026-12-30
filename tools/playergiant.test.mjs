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

// ---------- the edges of its blocks ----------
const { drawBlock, BLOCKS } = await import('../engine/abilities/playerblocks.js'), { hexToRgb, toLinear } = await import('../engine/color.js');
const bright = hex => { const [r, g, b] = hexToRgb(hex).map(v => toLinear(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// A canvas that knows what was painted on it: `apart` is how far apart in brightness the colors of one block were, at most, and `drew` the
// canvases drawn onto it.
function sheet() {
  const canvas = { width: 0, height: 0, apart: 0, drew: [] };
  let block = [];
  const ctx = { ...Object.fromEntries(['scale', 'translate', 'rotate', 'setTransform', 'clearRect', 'beginPath', 'rect', 'clip'].map(k => [k, () => {}])), globalAlpha: 1, save() { block = []; }, restore() {},
    drawImage(q) { canvas.drew.push(q); canvas.apart = Math.max(canvas.apart, q.apart); },
    fillRect() { assert.match(ctx.fillStyle, /^(#[0-9A-F]{6}|rgba.*)$/i); if (ctx.fillStyle[0] === '#') block.push(bright(ctx.fillStyle)); else block.push(0, 1); canvas.apart = Math.max(canvas.apart, Math.max(...block) - Math.min(...block)); } };
  canvas.getContext = () => ctx;
  return canvas;
}
const FLASH = 0.1;                         // brightness going up and down by this much is a flash (WCAG 2.3.1)

test('soft edges: no block has two colors so far apart that it flashes as it goes past, whatever its color and kind', () => {
  screen(300, 200);
  const me = builder(100), part = v => v.toString(16).padStart(2, '0');
  let n = 7, crisp = 0;
  const next = () => (n = n * 16807 % 2147483647) % 256;
  const colors = ['#FFFFFF', '#000000', '#FFFF00', '#00FF00', '#0000FF', '#FF0000', '#808080', ...Array.from({ length: 1500 }, () => '#' + part(next()) + part(next()) + part(next()))];
  for (const { id } of BLOCKS) for (const cloth of colors) {
    const [soft, hard] = [true, false].map(soft => { const q = sheet(); drawBlock(me, 0, 0, { kind: id, cloth, soft, ctx: q.getContext() }); return q.apart; });
    assert.ok(soft < FLASH, `${id} in ${cloth}: ${soft.toFixed(3)}`);
    assert.ok(soft > 0.002, `${id} in ${cloth}: one still sees where it ends`);
    if (hard >= FLASH) crisp++;
  }
  assert.ok(crisp > 0.8 * colors.length * BLOCKS.length, `crisp ones are further apart (${crisp})`);
});

test('a giant has crisp edges as long as it stands still, and soft ones as soon as it moves', () => {
  const real = document.createElement;
  document.createElement = sheet;
  try {
    screen(300, 200);
    const me = builder(100), at = { x: 150 * S, y: env.H - 6 }, screenOf = sheet();
    const big = giantOf(me, () => at, 2, 1), P = big.pose;
    env.ctx = screenOf.getContext();
    // So many ms more, and how far apart the colors of what is drawn in the last picture are, at most.
    const after = (ms, moves = () => {}) => { for (const end = now + ms; now < end;) { now += 1000 / 60; moves(now); screenOf.drew = []; big.draw(now); } return Math.max(...screenOf.drew.map(q => q.apart)); };
    while (!big.built()) assert.ok(after(17) < FLASH || big.built(), 'while it is built');
    assert.ok(after(500) > FLASH, 'it stands still');
    assert.ok(after(150, t => { P.armL = Math.sin(t / 50); }) < FLASH, 'an arm swings');
    assert.ok(after(500) > FLASH, 'still again');
    assert.ok(after(150, t => { P.rot = 0.1 * Math.sin(t / 90); }) < FLASH, 'it sways');
    assert.ok(after(500) > FLASH, 'still again');
    assert.ok(after(150, () => { at.y -= 4; }) < FLASH, 'what it stands on moves');
    P.eyes = 'left';
    assert.ok(after(500) > FLASH, 'still again, looking somewhere else');
    assert.ok(after(500, t => { P.armR = 0.02 * Math.sin(t / 900); }) > FLASH, 'it hardly moves');
    big.crumble(40, () => [0, env.W]);
    assert.ok(after(100) < FLASH, 'its blocks tumble');
    assert.ok(after(2500) > FLASH, 'they lie in a heap');
  } finally { document.createElement = real; }
});

test('on the move no background shows through where its blocks meet, and its outline stays as it is', () => {
  screen(300, 200);
  const me = builder(100), S1 = 1 / me.s;
  for (const { cells } of takeApart(me).parts) for (const soft of [true, false]) {
    // Every pixel that is painted when each of its pixels is one on the screen (x is in halves, so twice as many across).
    const painted = new Set(); let at = [0, 0];
    const ctx = { save() {}, restore() {}, translate: (x, y) => { at = [x, y]; }, fillRect(x, y, w, h) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) painted.add(`${Math.round(at[0] + x + i)},${Math.round(at[1] + y + j)}`); } };
    for (const { x, y, color, inner } of cells) drawBlock(me, x, y, { size: S1, kind: 'own', cloth: color, soft, square: soft ? inner : [], ctx });
    const has = (x, y) => cells.some(q => Math.abs(q.x - x) < 1 && Math.abs(q.y - y) < 1);
    let meet = 0, open = 0;
    for (const q of cells) if (has(q.x + 9, q.y) && has(q.x, q.y + 7) && has(q.x + 9, q.y + 7)) {
      const x = Math.round(q.x - 5) + 9; meet++;
      if (![q.y - 1, q.y].every(y => painted.has(`${x},${y}`))) open++;
    }
    assert.equal(open, soft ? 0 : meet, `${soft ? 'soft' : 'crisp'}: ${open} of ${meet} open`);
    // (The outline: the outer corners are round either way.)
    const top = Math.min(...cells.map(q => q.y)), left = Math.min(...cells.filter(q => q.y === top).map(q => q.x));
    assert.ok(!painted.has(`${Math.round(left - 5)},${top - 7}`), 'its upper left corner is round');
  }
});
