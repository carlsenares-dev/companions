// Ares' wrath (engine/abilities/wrath.js) by itself, on a pretend screen: whoever it is for is struck once, wherever they stand, it takes
// as long as it should, the great spears are as tall as the screen, it doesn't blind, and it leaves nothing behind, also when it's cut
// short. (In a duel: tools/fights-ultra.test.mjs. Cut short by what a person does: tools/cut-moments.test.mjs.)
//   node --test tools/ultra-ares.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as breathe } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// ---------- a canvas that only counts ----------
const COLOR = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgb|hsl)a?\([\d\s.,%/-]+\)|[a-z]+)$/i;
const painted = { squares: 0, pictures: 0, whole: [], tall: 0 };        // since the frame began: rectangles, kept pictures placed, those over the whole screen, the tallest picture
let screen = null;                                                      // the context everything ends up on
class Context {
  constructor() { this.state = { globalAlpha: 1, fillStyle: '#000000' }; this.stack = []; }
  get globalAlpha() { return this.state.globalAlpha; }
  set globalAlpha(v) { assert.ok(v >= 0 && v <= 1.0001, `an alpha of ${v}`); this.state.globalAlpha = v; }
  get fillStyle() { return this.state.fillStyle; }
  set fillStyle(v) { assert.match(String(v), COLOR); this.state.fillStyle = v; }
  save() { this.stack.push({ ...this.state }); }
  restore() { assert.ok(this.stack.length, 'restored more often than saved'); this.state = this.stack.pop(); }
  fillRect(x, y, w, h) {
    assert.ok([x, y, w, h].every(Number.isFinite), `a rectangle at ${[x, y, w, h]}`);
    painted.squares++; painted.rects?.push([x, y, w, h, this.fillStyle]);
    if (this === screen && x <= 0 && y <= 0 && w >= env.W && h >= env.H) painted.whole.push({ color: this.fillStyle, alpha: this.globalAlpha });
  }
  drawImage(image, ...at) {
    assert.ok(image.width > 0 && image.height > 0 && at.every(Number.isFinite), `a picture of ${image.width} by ${image.height} at ${at}`);
    painted.pictures++;
    if (this === screen) painted.tall = Math.max(painted.tall, at[3] ?? 0);
  }
  clearRect(...at) { assert.ok(at.every(Number.isFinite)); }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
}
for (const name of ['setTransform', 'resetTransform', 'transform', 'translate', 'rotate', 'scale', 'beginPath', 'rect', 'clip', 'moveTo', 'lineTo', 'arc', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'strokeRect'])
  Context.prototype[name] = function (...at) { assert.ok(at.every(v => typeof v !== 'number' || Number.isFinite(v)), `${name}(${at})`); };
globalThis.document = { createElement: () => { const context = new Context(); return { width: 300, height: 150, getContext: () => context }; } };
globalThis.window = { devicePixelRatio: 1 };

// ---------- its clock and its screen ----------
const { useClock } = await import('../engine/clock.js');
let now = 1000, frames = [], timers = [];
useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ at: now + ms, cb }) });
const { env, startRun, Cancelled } = await import('../engine/core.js'), { initWorld, FLOOR } = await import('../engine/world.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js'), fx = await import('../engine/particles.js');
const { makeCompanion, drawCompanion, morph, cast } = await import('../engine/companion.js'), { registerDesigns } = await import('../engine/abilities.js');
const { lookFor } = await import('../engine/skins.js');
const { default: wrath } = await import('../engine/abilities/wrath.js');
const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['ares', 'clawd', 'duck', 'terminal'].map(id => [id, design(id)]));
registerDesigns(designs);

const DESK = [1920, 1080, 4], SMALL = [760, 480, 3];
// Ares at `x` and the others at theirs ([x, how far up]) on a screen of that size, all in screen pixels.
function scene([W, H, S], x, others, { seed = 'wrath', skin = null } = {}) {
  Math.random = randomFrom(seedOf(seed));
  props.clear(); fx.clear(); frames = []; timers = [];
  env.ctx = screen = new Context();
  Object.assign(env, { S, W, H });
  initWorld({ snapshot: () => ({ surfaces: [], occluders: [], floor: { y: H - 6, x1: 0, x2: W }, viewport: { width: W, height: H } }) });
  const put = (id, at, up = 0) => { const me = makeCompanion(designs[id], S); return Object.assign(me, { x: at, y: H - 6 - up, anchor: up ? null : { ledge: FLOOR, dx: at, rest: 'stand' } }); };
  const me = put('ares', x), foes = others.map(([at, up], i) => put(['clawd', 'duck', 'terminal'][i % 3], at, up));
  if (skin) me.look = lookFor(me.design, skin);
  cast.splice(0, cast.length, me, ...foes);
  draw();
  return { me, foes };
}
function draw() {
  Object.assign(painted, { squares: 0, pictures: 0, whole: [], tall: 0 });
  drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); fx.draw(now);
  assert.deepEqual([screen.stack.length, screen.globalAlpha], [0, 1], 'the canvas is as it was');
}
async function frame(ms = 16) {
  now += ms;
  for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
  const due = frames; frames = [];
  for (const cb of due) cb(now);
  await breathe();
  for (const c of cast) morph(c, now);
  draw();
}
const as = me => ({ rot: me.rot, jump: me.jump, tint: me.tint, moving: me.moving, alpha: me.alpha, x: me.x, y: me.y, s: me.s, pose: { ...me.pose } });
const OWN = ['storm', 'greatSpear', 'burningSpear'], lost = [];
process.on('unhandledRejection', e => lost.push(e));

// The whole of it, and what was seen of it.
async function whole(size, x, others, options = {}) {
  const { me, foes } = scene(size, x, others, options), before = as(me), t0 = now, struck = new Map(), list = [...foes], saw = { most: 0, mean: 0, pictures: 0, tall: 0, whole: [] };
  let done = false, failed = null, n = 0;
  (options.move ?? wrath).ultra(startRun(me), list, foe => {
    struck.set(foe, [...(struck.get(foe) ?? []), now - t0]);
    return true;
  }).then(() => { done = true; }, e => { failed = e; done = true; });
  while (!done) {
    await frame(options.every);
    n++;
    saw.mean += painted.squares; if (painted.squares > saw.most) Object.assign(saw, { most: painted.squares, at: now - t0 });
    saw.pictures = Math.max(saw.pictures, painted.pictures); saw.tall = Math.max(saw.tall, painted.tall);
    saw.whole.push([now - t0, painted.whole]);
    assert.ok(now - t0 < 20000, 'it ends');
  }
  if (failed) throw failed;
  return { ...saw, mean: saw.mean / n, me, foes, list, before, struck, ms: now - t0 };
}
// Nothing left: of its own at once, and of the dust and the cracks in the ground a little later.
async function nothingLeft(said) {
  assert.deepEqual([...props].filter(p => OWN.includes(p.kind)), [], said);
  for (let k = 0; k < 110; k++) await frame(32);
  assert.deepEqual([[...props].map(p => p.kind), fx.count(), lost.map(String)], [[], 0, []], said);
}

const PLACES = { 'on the left': [1200, [[300, 0]]], 'on the right': [500, [[1500, 0]]], 'right beside it': [900, [[960, 0]]], 'in the same place': [900, [[900, 0]]], 'on a window high above': [600, [[1300, 760]]],
  'at the left edge': [900, [[12, 0]]], 'at the right edge, high up': [900, [[1912, 600]]], 'at the top of the screen': [900, [[700, 1060]]], 'two of them': [900, [[400, 0], [1500, 300]]],
  three: [900, [[300, 0], [1200, 0], [1700, 500]]], eight: [900, [[1000, 0], [200, 0], [400, 300], [600, 0], [1200, 700], [1400, 0], [1600, 0], [1900, 0]]] };

for (const [name, size] of [['1920 by 1080', DESK], ['760 by 480', SMALL]]) test(`everyone is struck once and in time, and all is as before: ${name}`, async t => {
  const [W, H] = size, kx = W / 1920, ky = H / 1080;
  for (const [where, [x, others]] of Object.entries(PLACES)) {
    const said = `${where}, ${name}`, got = await whole(size, x * kx, others.map(([a, up]) => [a * kx, up * ky]), { seed: said });
    assert.deepEqual(got.foes.map(foe => got.struck.get(foe)?.length), got.foes.map(() => 1), said);
    const hits = [...got.struck.values()].flat(), first = Math.min(...hits), last = Math.max(...hits);
    assert.ok(got.ms > 7000 && got.ms < 11000, `${said}: ${got.ms} ms`);
    assert.ok(first / got.ms > 0.5 && last / got.ms < 0.72, `${said}: struck from ${first} to ${last} of ${got.ms} ms`);
    assert.ok(got.tall > H, `${said}: the spear is ${got.tall} tall`);
    assert.deepEqual(as(got.me), got.before, said);
    assert.deepEqual(got.list, got.foes, `${said}: the list it was given stays as it is`);
    t.diagnostic(`${said}: ${got.ms} ms, struck at ${first} to ${last}; at most ${got.most} squares and ${got.pictures} pictures a frame (at ${got.at}), ${Math.round(got.mean)} squares on the average`);
    assert.ok(got.most < 3500, `${said}: ${got.most} squares in one frame`);
    await nothingLeft(said);
  }
});

test('it never blinds: a third darker at most, and no more than three flashes in a second', async () => {
  const { whole: covers } = await whole(DESK, 900, PLACES.eight[1]), flashes = [];
  let was = 0;
  for (const [at, all] of covers) {
    const dark = all.find(({ color }) => color === '#1A0608')?.alpha ?? 0, light = Math.max(0, ...all.filter(({ color }) => color !== '#1A0608').map(({ alpha }) => alpha));
    assert.ok(dark < 0.34 && light < 0.2, `at ${at}: ${dark} dark, ${light} light`);
    if (light > was) flashes.push(at);
    was = light;
  }
  assert.ok(flashes.length > 0);
  for (const at of flashes) assert.ok(flashes.filter(other => other >= at && other < at + 1000).length <= 3, `flashes at ${flashes}`);
});

test('its fire sways: once it has shot up no flame jumps from one picture to the next', async () => {
  const { me, foes } = scene(DESK, 900, [[400, 0]]), t0 = now, ground = env.H - 6;
  let done = false, hit = null, before = new Map(), most = 0, tallest = 0, pictures = 0;
  wrath.ultra(startRun(me), [...foes], () => { hit = now; return true; }).then(() => { done = true; });
  while (!done) {
    painted.rects = [];
    await frame();
    assert.ok(now - t0 < 20000, 'it ends');
    // The columns of the burst: squares that stand on each other from the ground up, by where they are across the screen.
    const tops = new Map();
    for (const [x, y, w, h] of painted.rects) if (Math.abs(x - foes[0].x) < 0.2 * env.W && y + h <= ground + 1 && h > 0 && (Math.abs(y + h - ground) < 1 || Math.abs((tops.get(`${x} ${w}`) ?? NaN) - y - h) < 1)) tops.set(`${x} ${w}`, y);
    if (hit !== null && now - hit > 200 && now - hit < 1200) {
      pictures++;
      for (const [at, top] of tops) if (before.has(at)) { most = Math.max(most, Math.abs(top - before.get(at))); tallest = Math.max(tallest, ground - top); }
    }
    before = tops;
  }
  delete painted.rects;
  assert.ok(pictures > 50 && tallest > 0.6 * env.H, `the fire is looked at: ${pictures} pictures, ${tallest} high`);
  assert.ok(most < 0.12 * env.H, `the most a flame changes in 16 ms: ${most} of ${env.H}`);
});

test('in every outfit, and with frames that come late', async () => {
  for (const skin of [null, ...Object.keys(designs.ares.skins)]) {
    const got = await whole(SMALL, 300, [[500, 0]], { seed: `skin ${skin}`, skin, every: skin ? 16 : 90 });
    assert.equal(got.struck.size, 1, `${skin}`);
    await nothingLeft(`${skin}`);
  }
});

test('one that walks off meanwhile is struck where it is', async () => {
  const { me, foes: [foe] } = scene(DESK, 500, [[900, 0]]), t0 = now;
  let at = null, done = false;
  wrath.ultra(startRun(me), [foe], () => { at = [...props].find(p => p.kind === 'greatSpear').x; return true; }).then(() => { done = true; });
  while (!done) { if (at === null && now - t0 > 3000) foe.x += 3; await frame(); }
  assert.ok(Math.abs(at - foe.x) < 12 * 4, `it came down at ${at}, the other was at ${foe.x}`);
});

test('the point of the spear waits over the head of whoever it is for, however high up that one is', async () => {
  for (const up of [0, 300, 600, 760, 900, 1000]) {
    const { me, foes: [foe] } = scene(DESK, 600, [[1300, up]]);
    let done = false, seen = 0;
    wrath.ultra(startRun(me), [foe], () => true).then(() => { done = true; });
    while (!done) {
      await frame();
      const spear = [...props].find(p => p.kind === 'greatSpear');
      if (spear?.peek > 0 && !spear.fall) { seen++; assert.ok(!spear.passed(), `${up} up: it went past before it fell`); }
    }
    assert.ok(seen > 5, `${up} up: it was seen waiting`);
  }
});

test('cut short at any moment, nothing stays behind', async () => {
  for (const [size, x, others] of [[DESK, 900, PLACES.three[1]], [SMALL, 300, [[500, 0]]]]) for (let k = 0; k < 40; k++) {
    const { me, foes } = scene(size, x, others, { seed: `cut ${k}` }), before = as(me), t0 = now, cut = 40 + k * 235, said = `cut at ${cut} ms`;
    let failed = null;
    const run = wrath.ultra(startRun(me), foes, () => true).catch(e => { failed = e; });
    while (now - t0 < cut && !failed) await frame(32);
    startRun(me);                                                       // something else to do: the run before ends
    await frame(); await run;
    assert.ok(failed === null || failed instanceof Cancelled, `${said}: ${failed?.stack}`);
    assert.deepEqual(as(me), before, said);
    await nothingLeft(said);
  }
});
