// Hades' last resort, the hand from below (engine/abilities/handfrombelow.js), by itself on a pretend screen: whoever it is for is pulled
// under the ground, spat out and struck once, wherever they stand, in the time it may take, and nothing is left of it, also when it's cut off.
// (In a real duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-hades.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0, darkest = 0;                                          // (and how dark the dark from below is)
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
  fillRect(x, y, w, h) { if (this === env.ctx && this.fillStyle === '#04060A') darkest = Math.max(darkest, this.globalAlpha); this.paint([x, y, w, h]); }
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
const designs = Object.fromEntries(['hades', 'ares', 'clawd', 'terminal', 'duck'].map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: him and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'him high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'him at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many, frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
async function play({ who = 'hades', screen: { W, H, S }, place = 'from the left', targets = 1, cut = Infinity, seed = 'a', evil = false, skin, each = () => {} }) {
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
  const states = () => foes.map(o => ({ sink: o.sink, jump: o.jump, rot: o.rot, tint: o.tint ?? null, alpha: o.alpha, look: o.look, moving: !!o.moving, x: o.x, y: o.y, eyes: o.pose.eyes, armL: o.pose.armL, armR: o.pose.armR })), before = states();
  const was = { x: me.x, y: me.y, anchor: me.anchor, pose: structuredClone(me.pose), shape: { ...me.shape } };
  const struck = new Map(), t0 = clock, g = startRun(me), got = { me, foes, was, before, states, struck, most: 0, errors: rejected };
  let over = false;
  ability(me.design.fight.ultra).ultra(g, foes, o => { struck.set(o, [...struck.get(o) ?? [], clock - t0]); got.down = (got.down ?? true) && !o.sink && !o.jump && !o.rot; })
    .then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) rejected.push(e); });
  const frame = async (ms = 16) => {
    clock += ms;
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(o => o !== t); t.cb(); }
    const now = frames; frames = [];
    for (const cb of now) cb(clock);
    await setImmediate();
    for (const c of cast) { morph(c, clock); if (!got.ms) skinEffects(c, clock); }   // (once it's over, the flames of his crown don't count)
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
    got.cut = states();
    got.left = [...props].map(({ kind }) => kind);             // what is left at once,
    for (let k = 0; k < 66; k++) await frame(60);              // and after four seconds
    got.later = [...props].map(({ kind }) => kind);
    got.effects = fx.count();
    return got;
  } finally { process.off('unhandledRejection', lost); Math.random = random; useClock(null); }
}
const OWN = ['handfrombelow', 'souls'];
// He stands as he stood, and so do they (what the light of a look is made of aside).
function asBefore({ me, was, before, states }, said) {
  assert.deepEqual({ x: me.x, y: me.y, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, tint: me.tint ?? null, alpha: me.alpha, anchor: me.anchor },
    { x: was.x, y: was.y, rot: 0, jump: 0, bob: 0, moving: false, tint: null, alpha: 1, anchor: was.anchor }, said);
  for (const key of ['armL', 'armR', 'legs', 'eyes', 'grip', 'tail', 'wrist']) assert.deepEqual(me.pose[key] ?? null, was.pose[key] ?? null, `${said}: ${key}`);
  states().forEach((state, i) => { const { look, ...rest } = state, { look: its, ...as } = before[i]; assert.deepEqual(rest, as, `${said}: the ${i + 1}. of them`); assert.equal(look, its, `${said}: its own colors`); });
}

test('it is his, and has a name', () => {
  assert.equal(designs.hades.fight.ultra, 'handfrombelow');
  assert.equal(ability('handfrombelow').label, 'Hand from below');
});

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} x ${screen.H}, ${place}: everyone is pulled under and struck once, in time, and nothing is left`, async t => {
    for (const targets of [1, 3, 8]) {
      const under = new Set(), order = [], said = `${targets}, ${place}`;
      const got = await play({ screen, place, targets, each: (ms, { foes, struck }) => foes.forEach(o => { if (o.sink === 1) { if (struck.has(o)) order.push(o); under.add(o); } }) }), times = [...got.struck.values()];
      assert.deepEqual(got.errors, [], said);
      assert.equal(times.length, targets, said);
      assert.ok(times.every(t => t.length === 1), `${said}: each once`);
      assert.deepEqual([under.size, order.length, got.down], [targets, 0, true], `${said}: every one was under the ground, and stood on it again before it was struck`);
      const first = Math.min(...times.flat()), last = Math.max(...times.flat());
      assert.ok(got.ms >= 7000 && got.ms <= 11000, `${said}: ${got.ms} ms`);
      assert.ok(first > got.ms * 0.6 && last < got.ms * 0.9 && last - first < 900, `${said}: from ${first} to ${last} of ${got.ms}`);
      assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
      asBefore(got, said);
      t.diagnostic(`${said}: struck from ${first} to ${last} of ${got.ms} ms, at most ${got.most} squares and pictures in a frame`);
    }
  });
}

test('nobody to hit, in every outfit, and in a rage: it goes through all the same', async () => {
  for (const options of [{ targets: 0 }, { evil: true }, ...Object.keys(designs.hades.skins).map(skin => ({ skin }))]) {
    const got = await play({ screen: SCREENS[0], ...options });
    assert.deepEqual([got.errors, got.later, got.struck.size], [[], [], options.targets ?? 1], JSON.stringify(options));
  }
});

for (const part of [0, 1, 2, 3]) test(`cut off at forty moments, it leaves nothing, and everybody is above the ground (${part + 1} of 4)`, async () => {
  for (let k = part; k < 40; k += 4) {
    const cut = 30 + k * 250, place = Object.keys(PLACES)[k % 8], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], place, targets: [1, 3, 8][k % 3], cut }), said = `after ${cut} ms, ${place}`;
    assert.deepEqual(got.errors, [], said);
    assert.ok([...got.struck.values()].every(t => t.length === 1), said);
    assert.ok(got.cut.every(o => !o.sink && o.alpha === 1), `${said}: nobody stays down there`);
    assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
    asBefore(got, said);
  }
});

test('one that something else has begun for in the middle of it is let go of at once', async () => {
  for (const at of [4600, 5600, 6600, 8000]) {
    let taken = false;
    const got = await play({ screen: SCREENS[1], targets: 3, each: (ms, { foes: [o] }) => { if (ms > at && !taken) { taken = true; o.gen = (o.gen ?? 0) + 1; o.sink = 0; o.jump = 0; } else if (taken) assert.ok(!o.sink && !o.jump, `after ${ms} ms: ${o.sink} under, ${o.jump} up`); } });
    assert.deepEqual([got.errors, got.struck.size], [[], 3], `${at}`);
  }
});

// How much of the screen the hand is, from its pictures, one dot a square.
test('the hand is as high as the screen, for somebody on a window, too, comes only out of the ground, and is never all over the screen', async () => {
  for (const screen of SCREENS) for (const place of ['from the left', 'high above']) {
    let highest = 0, widest = 0, low = 0;
    darkest = 0;
    const got = await play({ screen, place, each: () => {
      const scene = [...props].find(({ kind }) => kind === 'handfrombelow');
      if (!scene) return;
      const [back, front] = scene.seen(), { cols } = scene;
      let n = 0;
      for (let i = 0; i < back.length; i++) if (back[i] || front[i]) { n++; const y = Math.floor(i / cols) * scene.u; highest = Math.max(highest, screen.H - y); low = Math.max(low, y + scene.u - scene.holes[0].y); }
      widest = Math.max(widest, n / back.length);
    } });
    assert.deepEqual(got.errors, []);
    assert.ok(highest > 0.93 * screen.H, `${place}: ${highest} of ${screen.H} high`);
    assert.ok(darkest > 0.2 && darkest < 0.334, `${place}: ${darkest} dark`);
    assert.ok(low <= 0, `${place}: ${low} pixels of it under the ground`);
    assert.ok(widest > (place === 'high above' ? 0.025 : 0.05) && widest < 0.4, `${place}: ${widest} of the screen`);
  }
});

test('what a frame costs, beside the storm of Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const mine = await play({ screen, targets }), his = await play({ who: 'ares', screen, targets });
    t.diagnostic(`${screen.W} x ${screen.H}, ${targets}: ${mine.most} squares and pictures at the worst moment, Ares ${his.most}; ${mine.ms} ms, Ares ${his.ms}`);
    assert.ok(mine.most < 3000 && mine.most < his.most * 1.2, `${mine.most} in a frame, Ares ${his.most}`);
  }
});
