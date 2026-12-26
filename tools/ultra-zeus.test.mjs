// Zeus's last resort (engine/abilities/skybreak.js) on a made-up screen, small and large: whoever it is for is struck once, wherever it
// stands, in time, with a rift as high as the screen behind it; and cut short at any moment, nothing of it stays.
//   node --test tools/ultra-zeus.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';

// ---------- a screen that only counts what is painted on it ----------
const DRAWS = ['fillRect', 'rect', 'drawImage'];
class Context {
  constructor(canvas) { this.canvas = canvas; this.globalAlpha = 1; this.fillStyle = '#000000'; this.saved = []; this.squares = 0; this.whole = []; }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
  save() { this.saved.push([this.globalAlpha, this.fillStyle]); }
  restore() { assert.ok(this.saved.length, 'nothing to restore'); [this.globalAlpha, this.fillStyle] = this.saved.pop(); }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  getImageData(x, y, w, h) { return this.createImageData(w, h); }
}
for (const name of ['setTransform', 'transform', 'translate', 'rotate', 'scale', 'clearRect', 'beginPath', 'closePath', 'moveTo', 'fill', 'clip', 'ellipse', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'stroke', 'strokeRect', 'resetTransform', 'lineTo']) Context.prototype[name] = () => {};
const painted = [];
Context.prototype.putImageData = image => { painted.push(image); };
for (const name of DRAWS) Context.prototype[name] = function (...given) {
  const numbers = given.filter(v => typeof v !== 'object');
  assert.ok(numbers.every(Number.isFinite), `${name}(${numbers})`);
  assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1, `see-through: ${this.globalAlpha}`);
  if (name === 'fillRect') { assert.match(this.fillStyle, /^(#[\da-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/-]+\))$/i); if (given[2] >= env.W && given[3] >= env.H) this.whole.push([this.fillStyle, this.globalAlpha]); }
  if (name === 'drawImage') assert.ok(given[0].width > 0 && given[0].height > 0, 'an empty picture');
  this.squares++;
};
globalThis.document = { createElement: () => { const canvas = { width: 300, height: 150 }, ctx = new Context(canvas); return Object.assign(canvas, { getContext: () => ctx }); } };
globalThis.window = { devicePixelRatio: 1 };

const { env, startRun, Cancelled } = await import('../engine/core.js'), { useClock } = await import('../engine/clock.js'), { initWorld, FLOOR } = await import('../engine/world.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js'), { cast, makeCompanion, drawCompanion, morph, snapShape } = await import('../engine/companion.js');
const { lightningOf } = await import('../engine/abilities/lightning.js'), { mixHex, hexToRgb } = await import('../engine/color.js');
const fx = await import('../engine/particles.js'), { randomFrom, seedOf } = await import('../preview/gallery/random.js');
const { default: skybreak } = await import('../engine/abilities/skybreak.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['zeus', 'ares', 'clawd', 'terminal', 'duck', 'bit', 'cerberus', 'ghost', 'fox', 'cat'].map(id => [id, read(id)]));
const FOES = ['terminal', 'clawd', 'duck', 'cerberus', 'ghost', 'fox', 'cat', 'bit'], SCREENS = [[760, 480, 3], [1920, 1080, 4]];

// ---------- time ----------
let now = 1000, frames = [], timers = [], late = [];
useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => { timers.push([now + ms, cb]); } });
process.on('unhandledRejection', e => { late.push(e); });

// Its maker at `x` and whoever it's for at `at` (each [x, how high above the floor], parts of the screen), on a screen of w by h.
function scene([w, h, S], x, at, { id = 'zeus', skin = null, seed = `${w} ${x} ${at}` } = {}) {
  Math.random = randomFrom(seedOf(String(seed)));
  Object.assign(env, { ctx: document.createElement().getContext(), W: w, H: h, S });
  initWorld({ snapshot: () => ({ surfaces: [], occluders: [], floor: { y: h - 6, x1: 0, x2: w }, viewport: { width: w, height: h } }) });
  props.clear(); fx.clear(); frames = []; timers = []; late = [];
  const put = (who, [part, up = 0]) => {
    const c = makeCompanion(who, S), y = h - 6 - up * h, ledge = up ? { id: `w${part}`, kind: 'edge', geom: () => ({ x1: 0, x2: w, y }) } : FLOOR;
    Object.assign(c, { x: part * w, y, anchor: { ledge, dx: part * w, rest: 'stand' } });
    snapShape(c);
    return c;
  };
  const me = put(designs[id], [x].flat()), foes = at.map((where, i) => put(designs[FOES[i]], where));
  if (skin) me.evil = { until: Infinity };
  cast.splice(0, cast.length, ...foes, me);
  return { me, foes, starts: foes.map(o => o.x), squares: 0, whole: [] };
}
// One picture later. The others back off from it, trembling, till they're struck, as in a duel (fights.js: awe).
async function step(world, struck = new Map(), t0 = 0) {
  now += 16;
  for (const [at, cb] of timers.splice(0)) if (at <= now) cb(); else timers.push([at, cb]);
  for (const cb of frames.splice(0)) cb(now);
  await setImmediate();
  const { me, foes, starts } = world, back = 9 * env.S * (1 - (1 - Math.min(1, (now - t0) / 2600)) ** 2);
  foes.forEach((o, i) => { if (!struck.has(o)) o.x = Math.max(4, Math.min(env.W - 4, starts[i] + (Math.sign(starts[i] - me.x) || 1) * back)); });
  for (const c of cast) morph(c, now);
  Object.assign(env.ctx, { squares: 0, whole: [] });
  drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); fx.draw(now);
  world.squares = Math.max(world.squares, env.ctx.squares);
  world.whole.push(env.ctx.whole);
  assert.equal(env.ctx.saved.length, 0, 'everything saved is restored');
}
const asIs = me => ({ x: me.x, y: me.y, alpha: me.alpha, tint: me.tint ?? null, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, sink: me.sink ?? 0,
  ...Object.fromEntries(['grip', 'wrist', 'armL', 'armR', 'legs', 'eyes', 'tail', 'sit', 'form'].map(key => [key, me.pose[key] ?? null])) });

// All of it, or up to `cut` ms.
async function play(world, move = skybreak, cut = Infinity, look = () => {}) {
  const { me, foes } = world, g = startRun(me), struck = new Map(), t0 = now, before = asIs(me);
  await step(world, struck, t0);
  let end = null, high = 0;
  move.ultra(g, foes, foe => {
    assert.ok(foes.includes(foe));
    struck.set(foe, [...struck.get(foe) ?? [], now - t0]);
  }).then(() => { end = 'done'; }, e => { end = e; });
  while (!end && now - t0 < Math.min(cut, 20000)) {
    await step(world, struck, t0);
    const sky = [...props].find(({ kind }) => kind === 'sky');
    // Behind whoever is struck there is a hole as high as the screen (or down to its feet, where it stands low).
    for (const q of sky?.rifts ?? []) if (q.open === 1 && q.shut === 0) {
      const row = Math.min(q.to - 1, Math.round(q.foe.y / sky.u) - 3), x = q.foe.x / sky.u;
      assert.ok(q.l[row] < x && q.r[row] > x, `it stands in it: ${x} of ${q.l[row]} to ${q.r[row]}`);
      high = Math.max(high, q.to * sky.u / env.H);
    }
    for (const q of sky?.rifts ?? []) if (q.open > 0 && q.to > 0) look(sky, q);
  }
  const ms = now - t0;
  if (cut < Infinity) { startRun(me); await step(world, struck, t0); await step(world, struck, t0); }
  return { me, before, end, ms, struck, high };
}
async function cleared(world, { me, before }, said) {
  assert.deepEqual([...props].map(({ kind }) => kind).filter(kind => ['sky', 'crackle', 'item'].includes(kind)), [], `${said}: gone at once`);
  assert.deepEqual(asIs(me), before, `${said}: as before`);
  for (let k = 0; k < 220; k++) await step(world, new Map(world.foes.map(o => [o, 1])));
  assert.deepEqual([[...props].map(({ kind }) => kind), fx.count(), late.map(String)], [[], 0, []], `${said}: nothing is left`);
}

const WHERE = {
  'to the right': [0.3, [[0.7]]], 'to the left': [0.7, [[0.25]]], 'right beside it': [0.5, [[0.54]]], 'on a window high above': [0.3, [[0.6, 0.72]]], 'on a window half way up': [0.6, [[0.35, 0.45]]],
  'on a low window': [0.4, [[0.7, 0.2]]], 'at the edge of the screen': [0.5, [[0.99]]], 'both at the edge': [0.02, [[0.07]]], 'below it': [[0.5, 0.7], [[0.4]]], 'right above it': [0.5, [[0.5, 0.5]]],
  'three': [0.45, [[0.75], [0.15], [0.6, 0.6]]], 'eight': [0.5, [[0.7], [0.1], [0.2, 0.7], [0.3], [0.4, 0.3], [0.62], [0.8, 0.5], [0.95]]],
};
for (const screen of SCREENS) test(`everyone is struck once, wherever they stand, in time, and all is as before (${screen.slice(0, 2).join(' by ')})`, async t => {
  for (const [said, [x, at]] of Object.entries(WHERE)) {
    const world = scene(screen, x, at), saw = await play(world);
    assert.equal(saw.end, 'done', `${said}: ${saw.end?.stack ?? saw.end}`);
    const hits = world.foes.map(o => saw.struck.get(o) ?? []);
    assert.deepEqual(hits.map(all => all.length), at.map(() => 1), said);
    assert.ok(saw.ms >= 7000 && saw.ms <= 11000, `${said}: ${saw.ms} ms`);
    const first = Math.min(...hits.flat()) / saw.ms, last = Math.max(...hits.flat()) / saw.ms;
    assert.ok(first > 0.52 && last < 0.78, `${said}: struck from ${first.toFixed(2)} to ${last.toFixed(2)} of it`);
    assert.ok(saw.high > 0.75, `${said}: ${saw.high} of the screen's height`);
    t.diagnostic(`${said}: ${saw.ms} ms, struck at ${hits.flat().join(', ')}, at most ${world.squares} squares a picture`);
    await cleared(world, saw, said);
  }
});

test('it never gets darker than by a third, and light over the whole screen comes once', async () => {
  const world = scene(SCREENS[1], 0.5, WHERE.eight[1]);
  await play(world);
  const [dark, lit] = [0, 1].map(k => world.whole.map(all => all.map(([, alpha]) => alpha)[k] ?? 0));
  assert.ok(Math.max(...dark) <= 1 / 3 && Math.max(...lit) <= 0.15, `${Math.max(...dark)} dark, ${Math.max(...lit)} light`);
  assert.ok(world.whole.every(all => all.length <= 2));
  assert.equal(lit.filter((v, i) => v > (lit[i - 1] ?? 0)).length, 1, 'it only ever goes out');
});

test('it paints no more squares than Ares\'s storm does against one, and not many more for each one more', async t => {
  for (const at of [WHERE['to the right'][1], WHERE.three[1], WHERE.eight[1]]) {
    const [zeus, ares] = [['zeus', skybreak], ['ares', wrath]].map(([id, move]) => async () => { const world = scene(SCREENS[1], 0.45, at, { id }); await play(world, move); return world; });
    const mine = await zeus(), his = await ares();
    t.diagnostic(`against ${at.length}: ${mine.squares} squares a picture at most, Ares ${his.squares}`);
    assert.ok(mine.squares <= Math.max(his.squares, 1200 + 420 * at.length), `${mine.squares} against ${at.length}, and Ares ${his.squares}`);
  }
});

test('there is one heaven behind the sky, however many rifts it is seen through', async () => {
  for (const said of ['three', 'eight']) {
    const world = scene(SCREENS[1], ...WHERE[said]);
    painted.length = 0;
    await play(world);
    const heaven = painted.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a)), dark = hexToRgb(mixHex(lightningOf(world.me)[2], 0.5)), at = new Set();
    for (let i = 0; i < heaven.width * heaven.height; i++) if (dark.every((v, j) => heaven.data[i * 4 + j] === Math.round(v))) at.add(i % heaven.width);
    // (Between the columns of its temples it's dark: they stand together, not one in each rift.)
    assert.ok(at.size > 10 && Math.max(...at) - Math.min(...at) < heaven.width * 0.5, `${said}: temples from ${Math.min(...at)} to ${Math.max(...at)} of ${heaven.width}`);
  }
});

test('heaven is there in every bit of a rift, wherever whoever it opens behind stands', async () => {
  const places = [...Object.entries(WHERE), ['at the very top', [0.25, [[0.5, 0.9]]]], ['at the very top, to the left', [0.8, [[0.45, 0.88]]]], ['with its head over the edge', [0.2, [[0.5, 0.93]]]]];
  for (const screen of SCREENS) for (const [said, where] of places) {
    const world = scene(screen, ...where), rows = Math.ceil(env.H / Math.ceil(Math.max(2 * world.me.s, env.H / 135))), bare = new Set();
    painted.length = 0;
    let seen = 0;
    await play(world, skybreak, Infinity, (sky, { l, r, to }) => {
      const heaven = painted.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a)), high = heaven.height / 4, sunk = high - rows - Math.round((high - rows) * sky.sunk);
      // (Between its broken edges: two cells of them on the left, one on the right.)
      for (let row = 0; row < to; row++) for (let c = Math.max(0, l[row] + 2); c < Math.min(heaven.width, r[row] - 1); c++) {
        seen++;
        if (!heaven.data[((row + sunk) * heaven.width + c) * 4 + 3]) bare.add(`${c},${row}`);
      }
    });
    assert.ok(seen > 1000, `${said}: ${seen} looked at`);
    assert.equal(bare.size, 0, `${said}: nothing behind the sky at ${[...bare].slice(0, 5).join(' ')}`);
  }
});

test('evil or with nobody there it works as well', async () => {
  const evil = scene(SCREENS[0], 0.3, [[0.7]], { skin: 'evil' });
  assert.equal((await play(evil)).end, 'done');
  const alone = scene(SCREENS[0], 0.3, []), saw = await play(alone);
  assert.equal(saw.end, 'done', String(saw.end?.stack));
});

test('cut short at any moment, nothing of it stays', async () => {
  for (const [n, where] of [[1, WHERE['to the right']], [3, WHERE.three]]) for (let k = 0; k < 40; k++) {
    const world = scene(SCREENS[k % 2], ...where, { seed: `cut ${k}` }), said = `${n}, after ${60 + k * 210} ms`, saw = await play(world, skybreak, 60 + k * 210);
    if (saw.end !== 'done') { for (let i = 0; i < 3 && !saw.end; i++) await step(world); }
    assert.ok([...saw.struck.values()].every(all => all.length === 1), said);
    assert.deepEqual(late.map(String), [], said);
    await cleared(world, saw, said);
  }
});

test('what it stops with is only that it was cut short', async () => {
  const world = scene(SCREENS[0], 0.3, [[0.7]]), { me, foes } = world, g = startRun(me);
  const run = skybreak.ultra(g, foes, () => {}).then(() => null, e => e);
  for (let k = 0; k < 100; k++) await step(world);
  startRun(me);
  await step(world);
  assert.ok((await run) instanceof Cancelled);
});
