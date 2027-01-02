// Poseidon's last resort, the white horses (engine/abilities/whitehorses.js), by itself on a pretend screen: whoever it is for is
// hit once, wherever they stand, in the time it may take, and nothing is left of it, also when it's cut off.
// (In a real duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-poseidon.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0;
class Context {
  constructor(canvas) { Object.assign(this, { canvas, m: [1, 0, 0, 1, 0, 0], kept: [], globalAlpha: 1, seen: new Set() }); }
  save() { this.kept.push([this.m, this.globalAlpha]); }
  restore() { assert.ok(this.kept.length, 'restored once too often'); [this.m, this.globalAlpha] = this.kept.pop(); }
  setTransform(...m) { this.m = m; }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  by(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.m; this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.by(1, 0, 0, 1, x, y); }
  scale(x, y) { this.by(x, 0, 0, y, 0, 0); }
  rotate(t) { this.by(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0); }
  fillRect(x, y, w, h) { this.paint([x, y, w, h]); }
  drawImage(image, x, y, w = image.width, h = image.height) { assert.ok(image.width > 0 && image.height > 0, 'an empty picture'); this.paint([x, y, w, h]); }
  paint(box) {
    assert.ok([...box, ...this.m, this.globalAlpha].every(Number.isFinite), `painted nowhere: ${box}`);
    assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1, `alpha ${this.globalAlpha}`);
    if (this === env.ctx) painted++;
  }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData(image) { this.image = image; }
}
for (const name of ['clearRect', 'beginPath', 'rect', 'clip', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'strokeRect', 'ellipse', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'fillText']) Context.prototype[name] = () => {};
class Canvas { constructor() { this.width = this.height = 300; this.context = new Context(this); } getContext() { return this.context; } }
globalThis.document = { createElement: () => new Canvas() };
globalThis.window = { devicePixelRatio: 1 };

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, arrive, cast } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { skinEffects } = await import('../engine/skins.js');
const { ability, loadAbilities, registerDesigns } = await import('../engine/abilities.js');
const fx = await import('../engine/particles.js');

const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['poseidon', 'ares', 'clawd', 'terminal', 'duck'].map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: him and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'him high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'him at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many, frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
async function play({ who = 'poseidon', screen: { W, H, S }, place = 'from the left', targets = 1, cut = Infinity, seed = 'a', evil = false, skin, each = () => {} }) {
  const [mine, theirs, high] = PLACES[place], random = Math.random, rejected = [], lost = e => { rejected.push(e); };
  Math.random = randomFrom(seedOf(`${place}:${targets}:${seed}`));
  process.on('unhandledRejection', lost);
  let frames = [], timers = [];
  clock += 100000;
  useClock({ now: () => clock, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: clock + ms }); } });
  Object.assign(env, { ctx: new Canvas().getContext(), S, W, H });
  props.clear(); fx.clear();
  const top = { id: 'top', ownerId: 'win', kind: 'edge', x1: W * 0.02, x2: W * 0.98, y: H * 0.2 };
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 6, x1: 0, x2: W }, surfaces: high ? [top] : [], occluders: [] }) });
  const stand = (id, x, up) => {
    const c = makeCompanion(designs[id], S), ledge = up ? discoverLedges().find(l => l.id === 'top') : FLOOR;
    arrive(c, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
    return c;
  };
  const me = stand(who, mine, high === 'down');
  if (skin) me.look = (await import('../engine/skins.js')).lookFor(me.design, skin);
  if (evil) me.evil = { until: Infinity, chased: new Set() };
  const foes = Array.from({ length: targets }, (_, i) => stand(['terminal', 'clawd', 'duck'][i % 3], i ? (0.04 + 0.13 * i) % 0.96 : theirs, high === 'up' && !i));
  cast.splice(0, cast.length, ...foes, me);
  const was = { x: me.x, y: me.y, anchor: me.anchor, pose: structuredClone(me.pose), shape: { ...me.shape } };
  const struck = new Map(), t0 = clock, g = startRun(me), got = { me, was, struck, most: 0, errors: rejected };
  let over = false;
  ability(me.design.fight.ultra).ultra(g, foes, o => { struck.set(o, [...struck.get(o) ?? [], clock - t0]); })
    .then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) rejected.push(e); });
  const frame = async (ms = 16) => {
    clock += ms;
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(o => o !== t); t.cb(); }
    const now = frames; frames = [];
    for (const cb of now) cb(clock);
    await setImmediate();
    for (const c of cast) { morph(c, clock); skinEffects(c, clock); }
    painted = 0;
    drawStage(clock); for (const c of cast) drawCompanion(c, clock); drawStageFront(clock); fx.draw(clock);
    assert.equal(env.ctx.kept.length, 0, 'the canvas is given back as it was');
    got.most = Math.max(got.most, painted);
    each(clock - t0, got);
  };
  try {
    while (!over && clock - t0 < Math.min(cut, 20000)) await frame();
    got.ms = clock - t0;
    if (cut < Infinity) me.gen++;                              // (somebody picks him up: the next frame ends it)
    await frame();
    assert.ok(over, 'it has come to an end');
    got.left = [...props].map(({ kind }) => kind);             // what is left at once,
    for (let k = 0; k < 66; k++) await frame(60);              // and after four seconds
    got.later = [...props].map(({ kind }) => kind);
    got.effects = fx.count();
    return got;
  } finally { process.off('unhandledRejection', lost); Math.random = random; useClock(null); }
}
// He stands as he stood.
function asBefore({ me, was }, said) {
  assert.deepEqual({ x: me.x, y: me.y, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, tint: me.tint ?? null, alpha: me.alpha, anchor: me.anchor },
    { x: was.x, y: was.y, rot: 0, jump: 0, bob: 0, moving: false, tint: null, alpha: 1, anchor: was.anchor }, said);
  for (const key of ['armL', 'armR', 'legs', 'eyes', 'grip', 'tail', 'wrist']) assert.deepEqual(me.pose[key] ?? null, was.pose[key] ?? null, `${said}: ${key}`);
}

test('it is his, and has a name', () => {
  assert.equal(designs.poseidon.fight.ultra, 'whitehorses');
  assert.equal(ability('whitehorses').label, 'White horses');
});

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} x ${screen.H}, ${place}: everyone is hit once, in time, and nothing is left`, async () => {
    for (const targets of [1, 3, 8]) {
      const got = await play({ screen, place, targets }), said = `${targets}, ${place}`, times = [...got.struck.values()];
      assert.deepEqual(got.errors, [], said);
      assert.equal(times.length, targets, said);
      assert.ok(times.every(t => t.length === 1), `${said}: each once`);
      const first = times.length && Math.min(...times.flat()), last = Math.max(...times.flat()), foe = got.struck.get([...got.struck.keys()].find(o => o === cast[0]));
      assert.ok(got.ms >= 7000 && got.ms <= 11000, `${said}: ${got.ms} ms`);
      assert.ok(foe[0] > got.ms * 0.5 && foe[0] < got.ms * 0.75, `${said}: he is hit after ${foe[0]} of ${got.ms} ms`);
      assert.ok(first > got.ms * 0.45 && last - first < 2600, `${said}: from ${first} to ${last}`);
      assert.deepEqual([got.left.includes('sea'), got.later, got.effects], [false, [], 0], said);
      asBefore(got, said);
    }
  });
}

test('it takes as long with eight as with one', async () => {
  const [one, eight] = [await play({ screen: SCREENS[1], targets: 1 }), await play({ screen: SCREENS[1], targets: 8 })];
  assert.ok(Math.abs(one.ms - eight.ms) < 300, `${one.ms} and ${eight.ms} ms`);
});

test('nobody to hit, in every outfit, and in a rage: it goes through all the same', async () => {
  for (const options of [{ targets: 0 }, { evil: true }, ...Object.keys(designs.poseidon.skins).map(skin => ({ skin }))]) {
    const got = await play({ screen: SCREENS[0], ...options });
    assert.deepEqual([got.errors, got.later, got.struck.size], [[], [], options.targets ?? 1], JSON.stringify(options));
  }
});

for (const part of [0, 1, 2, 3]) test(`cut off at forty moments, it leaves nothing (${part + 1} of 4)`, async () => {
  for (let k = part; k < 40; k += 4) {
    const cut = 30 + k * 235, place = Object.keys(PLACES)[k % 8], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], place, targets: [1, 3, 8][k % 3], cut }), said = `after ${cut} ms, ${place}`;
    assert.deepEqual(got.errors, [], said);
    assert.ok([...got.struck.values()].every(t => t.length === 1), said);
    assert.deepEqual([got.left.includes('sea'), got.later, got.effects], [false, [], 0], said);
    asBefore(got, said);
  }
});

// Of what the sea is: how much of the screen it covers (its pictures, one dot a square), and how much of that is as good as white.
test('it is as high as the screen when it hits, never covers the screen for good, and does not blind', async () => {
  for (const screen of SCREENS) {
    let widest = 0, white = 0, highest = 0, at = 0;
    const got = await play({ screen, each: (t, { struck }) => {
      const sea = [...props].find(({ kind }) => kind === 'sea');
      if (!sea) return;
      const [behind, ahead] = sea.seen().map(({ dots }) => dots), all = behind.length;
      let n = 0, w = 0, top = all;
      for (let i = 0; i < all; i++) { const dot = ahead[i] || behind[i]; if (dot) { n++; if ((dot & 0xF0F0F0) === 0xF0F0F0) w++; if (i < top) top = i; } }
      widest = Math.max(widest, n / all); white = Math.max(white, w / all);
      if (struck.size && !at) at = t;
      if (at && t - at < 500) highest = Math.max(highest, 1 - top / all);
    } });
    assert.ok(highest > 0.93, `as high as ${highest} of the screen`);
    assert.ok(widest < 0.85, `it covers ${widest} of the screen`);
    assert.ok(white < 0.33, `${white} of the screen is white`);
    assert.deepEqual(got.errors, []);
  }
});

test('the horses come out of the wave, never before it is there', async () => {
  for (const screen of SCREENS) {
    let out = 0;
    const got = await play({ screen, each: (t, { struck }) => {
      const sea = [...props].find(({ kind }) => kind === 'sea');
      if (!sea || struck.size) return;
      for (const h of sea.horses) {
        const nose = h.a + 25 - (sea.front - 9);               // how far it looks out of the wave, which is hollow in the middle
        if (nose > 0 && h.a + 25 > 0) { out++; assert.ok(sea.high * (sea.rows - 4) > h.z, `after ${t} ms a horse at ${Math.round(h.z)} looks out of a wave ${Math.round(sea.high * (sea.rows - 4))} high`); }
      }
    } });
    assert.deepEqual(got.errors, []);
    assert.ok(out > 100, 'and they do come out');
  }
});

test('what a frame costs, beside the storm of Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const mine = await play({ screen, targets }), his = await play({ who: 'ares', screen, targets });
    t.diagnostic(`${screen.W} x ${screen.H}, ${targets}: ${mine.most} squares and pictures at the worst moment, Ares ${his.most}; ${mine.ms} ms, Ares ${his.ms}; hit after ${Math.min(...[...mine.struck.values()].flat())} ms`);
    assert.ok(mine.most < 3000, `${mine.most} in a frame`);
  }
});
