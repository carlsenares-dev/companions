// Artemis' last resort, the moon as her bow (engine/abilities/moonbow.js), by itself on a pretend screen: her arrow goes through everyone it is
// for, once, wherever they stand, in the time it may take, she is back where she was, and nothing is left of it, also when it's cut off.
// (In a real duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-artemis.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0, darkest = 0;                                          // (and how dark the night is)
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
  fillRect(x, y, w, h) { if (this === env.ctx && this.fillStyle === '#0A0E2A') darkest = Math.max(darkest, this.globalAlpha); this.paint([x, y, w, h]); }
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
const designs = Object.fromEntries(['artemis', 'ares', 'clawd', 'terminal', 'duck'].map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: her and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'her high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'her at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many, frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
async function play({ who = 'artemis', screen: { W, H, S }, place = 'from the left', targets = 1, cut = Infinity, seed = 'a', evil = false, skin, each = () => {} }) {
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
    for (const c of cast) { morph(c, clock); if (!got.ms) skinEffects(c, clock); }   // (once it's over, what a look does by itself doesn't count)
    painted = 0;
    drawStage(clock); for (const c of cast) drawCompanion(c, clock); drawStageFront(clock); fx.draw(clock);
    assert.equal(env.ctx.kept.length, 0, 'the canvas is given back as it was');
    got.most = Math.max(got.most, painted);
    each(clock - t0, got);
  };
  try {
    while (!over && clock - t0 < Math.min(cut, 20000)) await frame();
    got.ms = clock - t0;
    if (cut < Infinity) me.gen++;                              // (somebody picks her up: the next frame ends it)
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
const OWN = ['moonbow', 'moonflowers'];
// She stands as she stood, and so do they.
function asBefore({ me, was, before, states }, said) {
  assert.deepEqual({ x: me.x, y: me.y, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, tint: me.tint ?? null, alpha: me.alpha, anchor: me.anchor },
    { x: was.x, y: was.y, rot: 0, jump: 0, bob: 0, moving: false, tint: null, alpha: 1, anchor: was.anchor }, said);
  poseAsBefore({ me, was, before, states }, said);
}
function poseAsBefore({ me, was, before, states }, said) {
  assert.deepEqual([me.rot, me.jump, me.bob, !!me.moving, me.tint ?? null, me.alpha, me.dest ?? null], [0, 0, 0, false, null, 1, null], said);
  for (const key of ['armL', 'armR', 'legs', 'eyes', 'grip', 'wrist', 'stride', 'variant']) assert.deepEqual(me.pose[key] || null, was.pose[key] || null, `${said}: ${key}`);
  states().forEach((state, i) => { const { look, ...rest } = state, { look: its, ...as } = before[i]; assert.deepEqual(rest, as, `${said}: the ${i + 1}. of them`); assert.equal(look, its, `${said}: its own colors`); });
}
const sceneNow = () => [...props].find(({ kind }) => kind === 'moonbow');

test('it is hers, and has a name', () => {
  assert.equal(designs.artemis.fight.ultra, 'moonbow');
  assert.equal(ability('moonbow').label, 'Moon bow');
});

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} x ${screen.H}, ${place}: everyone is struck once, in time, by an arrow with room to fly, and nothing is left`, async t => {
    for (const targets of [1, 3, 8]) {
      const said = `${targets}, ${place}`, saw = { off: 0, long: 0, steep: 0, gap: Infinity };
      const got = await play({ screen, place, targets, each: (ms, { me, foes }) => {
        const scene = sceneNow();
        if (!scene?.O) return;
        if (scene.still) { saw.long = scene.arrow.long; saw.gap = scene.along(foes[0].x) - scene.arrow.a; saw.steep = scene.angle; saw.at = [me.x, me.y]; saw.moon = scene.O; }
        if (scene.loosed < Infinity && me.anchor === null) saw.off = Math.max(saw.off, -me.x, me.x - screen.W, -me.y, me.y - screen.H);
      } }), times = [...got.struck.values()];
      assert.deepEqual(got.errors, [], said);
      assert.equal(times.length, targets, said);
      assert.ok(times.every(t => t.length === 1), `${said}: each once`);
      const first = Math.min(...times.flat()), last = Math.max(...times.flat());
      assert.ok(got.ms >= 7000 && got.ms <= 11000, `${said}: ${got.ms} ms`);
      assert.ok(first > got.ms * 0.55 && last < got.ms * 0.8 && last - first < 600, `${said}: from ${first} to ${last} of ${got.ms}`);
      assert.ok(saw.gap > 0.04 * screen.W, `${said}: ${saw.gap} pixels from the arrow on the string to whom it is for`);
      assert.ok(saw.long > 0.2 * screen.W && Math.abs(saw.steep) < 0.6, `${said}: ${saw.long} long, ${saw.steep} down`);
      assert.ok(saw.off <= 0, `${said}: she is ${saw.off} pixels off the screen`);
      assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
      asBefore(got, said);
      t.diagnostic(`${said}: struck from ${first} to ${last} of ${got.ms} ms, the arrow ${Math.round(saw.long)} long, at most ${got.most} squares and pictures in a frame`);
    }
  });
}

test('nobody to hit, in every outfit, and in a rage: it goes through all the same', async () => {
  for (const options of [{ targets: 0 }, { evil: true }, ...Object.keys(designs.artemis.skins).map(skin => ({ skin }))]) {
    const got = await play({ screen: SCREENS[0], ...options });
    assert.deepEqual([got.errors, got.later, got.struck.size], [[], [], options.targets ?? 1], JSON.stringify(options));
  }
});

for (const part of [0, 1, 2, 3]) test(`cut off at forty moments, it leaves nothing (${part + 1} of 4)`, async () => {
  for (let k = part; k < 40; k += 4) {
    const cut = 30 + k * 225, place = Object.keys(PLACES)[k % 8], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], place, targets: [1, 3, 8][k % 3], cut }), said = `after ${cut} ms, ${place}`, { me, was } = got;
    assert.deepEqual(got.errors, [], said);
    assert.ok([...got.struck.values()].every(t => t.length === 1), said);
    assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
    // (Up in the air she stands on nothing, and falls from there by herself: comesDown in runtime/index.js.)
    if (me.anchor) asBefore(got, said); else { poseAsBefore(got, said); assert.ok(me.x > 0 && me.x < env.W && me.y > 0 && me.y <= env.H, `${said}: at ${me.x}, ${me.y}`); }
    assert.ok(me.anchor === was.anchor || me.anchor === null, said);
  }
});

test('the breath before the shot is one: nothing moves by itself, and nothing flies about', async () => {
  const seen = [];
  await play({ screen: SCREENS[1], each: (ms, { me }) => { const scene = sceneNow(); if (scene?.still) seen.push([ms, scene.clock, scene.moon.k, me.x, me.y, scene.arrow.a, scene.arrow.y, fx.count()]); } });
  assert.ok(seen.at(-1)[0] - seen[0][0] > 700, `${seen.length} frames`);
  const later = seen.filter(([ms]) => ms > seen[0][0] + 440);
  for (const [, ...what] of later) assert.deepEqual(what, later[0].slice(1));
  assert.equal(later[0].at(-1), 0, 'nothing in the air');
});

test('the hunt comes before the arrow, and parts around whoever it is for', async () => {
  for (const screen of SCREENS) {
    const over = new Set(), under = new Set();
    let ran = 0;
    const got = await play({ screen, each: (ms, { foes, struck }) => {
      const scene = sceneNow();
      if (!scene || scene.loosed === Infinity || struck.size) return;
      const foe = foes[0], x = scene.along(foe.x), y = foe.y - (foe.shape.bh + foe.shape.leg) * foe.s / 2;
      let n = 0;
      for (let i = 0; i < 8; i++) { const q = scene.runner(i, clock); if (!q) continue; n++; if (Math.abs(q.a - x) < 0.04 * screen.W) (q.y < y ? over : under).add(i); }
      ran = Math.max(ran, n);
    } });
    assert.deepEqual(got.errors, []);
    assert.ok(ran >= 5 && over.size >= 2 && under.size >= 2 && ![...over].some(i => under.has(i)), `${ran} at once, ${[...over]} on one side, ${[...under]} on the other`);
  }
});

test('the moon is as high as the screen, bends as she draws, and the night is never too dark', async () => {
  for (const screen of SCREENS) {
    darkest = 0;
    const steps = new Set();
    let high = 0, bent = Infinity;
    await play({ screen, each: () => { const scene = sceneNow(); if (!scene || scene.string < 1) return; const h = 2 * scene.horn(scene.moon.k).y; if (scene.loosed === Infinity) { steps.add(Math.round(scene.moon.k * 6)); high = Math.max(high, h); bent = Math.min(bent, h); } } });
    assert.ok(high > 0.9 * screen.H && high <= screen.H && bent < 0.9 * high && steps.size === 7, `${high} of ${screen.H}, bent ${bent}, in ${steps.size} drawings`);
    assert.ok(darkest > 0.2 && darkest < 0.334, `${darkest} dark`);
  }
});

test('what a frame costs, beside the storm of Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const mine = await play({ screen, targets }), his = await play({ who: 'ares', screen, targets });
    t.diagnostic(`${screen.W} x ${screen.H}, ${targets}: ${mine.most} squares and pictures at the worst moment, Ares ${his.most}; ${mine.ms} ms, Ares ${his.ms}`);
    assert.ok(mine.most < 3000 && mine.most < his.most * 1.2, `${mine.most} in a frame, Ares ${his.most}`);
  }
});
