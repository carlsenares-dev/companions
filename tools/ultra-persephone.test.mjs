//   node --test tools/ultra-persephone.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0, images = 0;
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
  drawImage(image, ...at) {
    assert.ok(image.width > 0 && image.height > 0, 'an empty picture');
    const [x, y, w = image.width, h = image.height] = at.length === 8 ? at.slice(4) : at;
    if (this === env.ctx) images++;
    this.paint([x, y, w, h]);
  }
  paint(box) {
    assert.ok([...box, ...this.m, this.globalAlpha].every(Number.isFinite), `painted nowhere: ${box}`);
    assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1, `alpha ${this.globalAlpha}`);
    if (this !== env.ctx) return;
    painted++;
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
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { skinEffects, skinsFor, lookFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const { ability, loadAbilities, registerDesigns } = await import('../engine/abilities.js');
const { room } = await import('../engine/abilities/miss.js');
const fx = await import('../engine/particles.js');

const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const ids = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')), designs = Object.fromEntries(ids.map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: her and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'her high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'her at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many (or on `them`), frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
// `moved` is called with every frame when everything has moved, right before it is drawn. `off`: cut off as when she is taken off the screen: what is hers goes
// at once, before that frame is drawn, and she isn't there any more.
async function play({ who = 'persephone', screen: { W, H, S }, place = 'from the left', targets = 1, them, cut = Infinity, off = false, seed = 'a', evil = false, skin, step = 32, slips, accepts = () => true, each = () => {}, moved = () => {} }) {
  targets = them?.length ?? targets;
  const [mine, theirs, high] = PLACES[place], random = Math.random, rejected = [], lost = e => { rejected.push(e); };
  Math.random = randomFrom(seedOf(`${place}:${targets}:${seed}`));
  process.on('unhandledRejection', lost);
  let frames = [], timers = [];
  clock += 100000;
  useClock({ now: () => clock, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: clock + ms }); } });
  Object.assign(env, { ctx: new Canvas().getContext(), S, W, H });
  props.clear(); fx.clear();
  const top = { id: 'top', ownerId: 'win', kind: 'edge', x1: W * 0.02, x2: W * 0.98, y: H * 0.2 };
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 6, x1: 0, x2: W }, surfaces: high ? [top] : [], occluders: [{ l: 42, r: W - 90, t: 150, b: H - 50, z: 1 }] }) });
  const stand = (id, x, up) => {
    const c = makeCompanion(designs[id], S), ledge = up ? discoverLedges().find(l => l.id === 'top') : FLOOR;
    arrive(c, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
    return c;
  };
  const me = stand(who, mine, high === 'down');
  if (skin) me.look = (await import('../engine/skins.js')).lookFor(me.design, skin);
  if (evil) me.evil = { until: Infinity, chased: new Set() };
  const foes = Array.from({ length: targets }, (_, i) => stand(them?.[i] ?? ['terminal', 'clawd', 'duck'][i % 3], i ? (0.04 + 0.13 * i) % 0.96 : theirs, high === 'up' && !i));
  cast.splice(0, cast.length, ...foes, me);
  const states = () => foes.map(o => ({ sink: o.sink, jump: o.jump, rot: o.rot, tint: o.tint ?? null, alpha: o.alpha, look: o.look, moving: !!o.moving, x: o.x, y: o.y, eyes: o.pose.eyes, armL: o.pose.armL, armR: o.pose.armR })), before = states();
  const self = () => ({ x: me.x, y: me.y, anchor: me.anchor, pose: { ...me.pose }, shape: { ...me.shape }, jump: me.jump, rot: me.rot, tint: me.tint, moving: me.moving });
  const was = self();
  const struck = new Map(), t0 = clock, g = startRun(me), got = { me, foes, was, self, before, states, struck, most: 0, errors: rejected };
  let over = false;
  const claimed = new Set();
  const strike = o => { struck.set(o, [...struck.get(o) ?? [], clock - t0]); return accepts(o); };
  strike.claim = o => { assert.ok(!claimed.has(o) && o.anchor && !o.moving); claimed.add(o); };
  got.claimed = claimed;
  ability(me.design.fight.ultra).ultra(g, foes, strike, slips)
    .then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) rejected.push(e); });
  const frame = async (ms = 16) => {
    clock += ms;
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(o => o !== t); t.cb(); }
    const now = frames; frames = [];
    for (const cb of now) cb(clock);
    await setImmediate();
    for (const c of cast) { morph(c, clock); if (!got.ms) skinEffects(c, clock); }
    if (off && !got.ms && clock - t0 >= cut) { got.ms = clock - t0; cast.splice(cast.indexOf(me), 1); me.gen++; clearProps(me); }
    moved(clock - t0, got);
    painted = images = 0;
    drawStage(clock); for (const c of cast) drawCompanion(c, clock); drawStageFront(clock); fx.draw(clock);
    assert.equal(env.ctx.kept.length, 0, 'the canvas is given back as it was');
    if (painted > got.most) { got.most = painted; got.images = images; }
    each(clock - t0, got);
  };
  try {
    while (!over && !got.ms && clock - t0 < Math.min(off ? Infinity : cut, 20000)) await frame(step);
    got.ms ??= clock - t0;
    if (cut < Infinity && !off) me.gen++;                              // (somebody picks her up: the next frame ends it)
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

function clean(got) {
  assert.deepEqual(got.errors.map(e => e.stack), []);
  assert.deepEqual([got.left, got.later, got.effects], [[], [], 0]);
  assert.deepEqual(got.self(), got.was);
  assert.deepEqual(got.states(), got.before);
}

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} wide, ${place}: each flower lifts, shuts, bites once and lets go`, async () => {
    for (const targets of [1, 3, 8]) {
      const lifted = new Set(), shut = new Set(), out = new Set();
      const got = await play({ screen, place, targets, each(ms, { me, foes, struck }) {
        for (const prop of props) assert.ok(prop.owner === me, prop.kind);
        for (const foe of foes) {
          if (ms < 4800 && !foe.anchor && foe.moving && !foe.jump) lifted.add(foe);
          if (foe.sink && foe.bbox.t > env.H) shut.add(foe);
          if (struck.has(foe) && !foe.sink && foe.rot) out.add(foe);
        }
      } });
      clean(got);
      assert.equal(got.claimed.size, targets);
      assert.deepEqual([lifted.size, shut.size, got.struck.size, out.size], [targets, targets, targets, targets]);
      assert.ok(got.ms >= 7000 && got.ms <= 11000);
      for (const times of got.struck.values()) {
        assert.equal(times.length, 1);
        assert.ok(times[0] > got.ms * 0.6 && times[0] < got.ms * 0.7);
      }
    }
  });
}

test('all seven smaller flowers open clear of the main petals', async () => {
  for (const screen of SCREENS) {
    let seen = 0;
    const got = await play({ screen, targets: 8, each(ms, { foes: [foe, ...others] }) {
      if (ms !== 4480) return;
      const sorted = others.sort((a, b) => a.hit.x - b.hit.x);
      for (const [i, o] of sorted.entries()) {
        if (i) assert.ok(o.hit.x - sorted[i - 1].hit.x > screen.H * 0.15);
        if (Math.abs(o.hit.x - foe.hit.x) < screen.H * 0.35) assert.ok(o.bbox.t > foe.hit.y + screen.H * 0.23);
        seen++;
      }
    } });
    clean(got);
    assert.equal(seen, 7);
  }
});

test('the launch crosses the sky while the ledge stays under the landing spot', async () => {
  for (const screen of SCREENS) for (const place of ['at the left edge', 'at the right edge', 'from the right', 'from the left']) {
    let flight = 0, highest = screen.H;
    const got = await play({ screen, place, each(ms, { foes: [foe], before }) {
      assert.ok(Math.abs(foe.hit.x - foe.x) <= 1);
      if (!foe.sink) assert.ok(Math.abs(foe.hit.y - foe.y) <= 1);
      assert.equal(foe.jump, 0);
      if (ms < 7410 || ms > 8390) return;
      assert.ok(foe.hit.x >= 0 && foe.hit.x <= screen.W && !foe.sink);
      flight = Math.max(flight, Math.abs(foe.hit.x - before[0].x));
      highest = Math.min(highest, foe.hit.y);
    } });
    clean(got);
    assert.ok(flight > screen.H / 4 && highest < screen.H / 4, place);
  }
});

test('the bud opens and closes at the empty mark, even at the edge or on a window', async () => {
  for (const place of ['at the left edge', 'at the right edge', 'high above']) {
    let spot, opened = false, shut = false, missedAt;
    const got = await play({ screen: SCREENS[0], place, slips(foe, ms) {
      assert.ok(!spot && ms >= 350 && ms <= 500);
      spot = { x: foe.x, y: foe.y };
      foe.x = env.W / 2;
      missedAt = [...props].find(p => p.kind === 'queenbloom').t + 32 + ms;
      return spot;
    }, each(ms, { foes: [foe] }) {
      if (!spot) return;
      assert.equal(foe.x, env.W / 2);
      const head = [...props].find(p => p.kind === 'queenbloom')?.list[0].bloom;
      if (!head || head.size <= 1) return;
      assert.equal(head.root.x, spot.x);
      assert.equal(head.x, spot.x);
      if (head.open > 0.9 && head.y - 28 * head.size <= spot.y) opened = true;
      if (opened && !head.open && head.bite > 0.8) shut = true;
    } });
    assert.ok(opened && shut && got.ms - missedAt < 1200, place);
    assert.deepEqual([got.struck.size, got.claimed.size, got.errors, got.left], [0, 0, [], []]);
  }
});

test('the empty flower keeps its leaves and petals to the room it asks for', async () => {
  for (const screen of [...SCREENS, { W: 2560, H: 1440, S: 4 }]) {
    let spot, far = 0;
    const got = await play({ screen, slips(foe) {
      spot = { x: foe.x, y: foe.y };
      foe.x = 60;
      return spot;
    }, moved() {
      env.ctx.drawImage = function (pic, x, y) {
        Context.prototype.drawImage.call(this, pic, x, y);
        if (!spot || ![20, 24, 26].includes(pic.width)) return;    // (petals, cup and leaves)
        const [a, , c, , e] = this.m;
        for (const l of [x, x + pic.width]) for (const t of [y, y + pic.height]) far = Math.max(far, Math.abs(a * l + c * t + e - spot.x));
      };
    } });
    assert.ok(far > 0.4 * room() && far < room(), `${screen.W}: ${far} of ${room()}`);
    assert.deepEqual([got.errors, got.left], [[], []]);
  }
});

test('the empty flower shrinks away while a rescued Aphrodite is free at once', async () => {
  let first, previous, pictures = 0;
  const got = await play({ screen: SCREENS[0], them: ['aphrodite'], accepts: () => false,
    each(ms, { foes: [foe], struck, states, before }) {
      if (!struck.has(foe)) return;
      assert.deepEqual(states(), before);
      const bud = [...props].find(p => p.kind === 'queenbloom')?.list[0];
      if (!bud) return;
      assert.ok(!bud.burst && !bud.launch && foe.anchor);
      const { size, y } = bud.bloom;
      first ??= size;
      if (previous) assert.ok(size < previous.size && y > previous.y);
      if (size >= 0.1) {
        assert.ok(images >= 10, 'the petals are still visible');
        pictures++;
      }
      previous = { size, y };
    } });
  clean(got);
  assert.ok(pictures >= 12 && previous.size < first / 10);
  assert.ok(got.ms - got.struck.get(got.foes[0])[0] < 1200);
});

test('a refused bite has no pollen or flight, even beside two accepted bites', async () => {
  let checked = 0;
  const got = await play({ screen: SCREENS[0], targets: 3, accepts: o => o.design.id !== 'clawd',
    each(ms, { foes, states, before }) {
      if (ms < 6200 || ms >= 8300) return;
      const [first, second, third] = [...props].find(p => p.kind === 'queenbloom').list;
      assert.ok(first.burst && third.burst);
      assert.ok(!second.burst && !second.here && !second.launch);
      assert.deepEqual(states()[1], before[1]);
      assert.ok(foes[1].anchor);
      checked++;
    } });
  clean(got);
  assert.ok(checked > 50);
  assert.deepEqual([...got.struck.values()].map(times => times.length), [1, 1, 1]);
});

test('the flower of a watcher who is taken away folds back into the ground', async () => {
  for (const pickup of [3300, 4500, 6000, 7600]) {
    let at, last, cups = 0, folding = 0;
    const got = await play({ screen: SCREENS[1], targets: 3, step: 16, moved(ms, { foes: [, foe] }) {
      cups = 0;
      env.ctx.drawImage = function (pic, ...args) {
        Context.prototype.drawImage.call(this, pic, ...args);
        if (pic.width === 24) cups++;
      };
      if (at || ms < pickup) return;
      at = ms;
      last = { ...[...props].find(p => p.kind === 'queenbloom').list[1].bloom };
      foe.held = true;
      foe.x = -3000;
    }, each(ms, { foes: [, foe] }) {
      if (!at || ms > at + 1000) return;
      assert.equal(foe.x, -3000);
      if (ms > at + 700) {
        if (ms < 7500) assert.equal(cups, 2, `${ms}`);
        return;
      }
      const { size, x, root } = [...props].find(p => p.kind === 'queenbloom').list[1].bloom;
      if (ms < at + 560) assert.equal(cups, 3, `gone ${ms - at} ms after ${pickup}`);
      assert.ok(size <= last.size && Math.abs(x - last.x) < 12 && root.x === last.root.x);
      folding += size < last.size;
      last = { size, x, root };
    } });
    assert.ok(folding > 30);
    assert.deepEqual([got.errors, got.left], [[], []]);
  }
});

test('pollen stays at the bite and a seed never follows a guest taken away', async () => {
  for (const pickup of [6300, 8000, 8800]) {
    let seeds = [], bite, frames = 0;
    const got = await play({ screen: SCREENS[0], moved(ms, { foes: [foe] }) {
      const pen = env.ctx, draw = Context.prototype.drawImage;
      seeds = [];
      pen.drawImage = function (pic, ...args) {
        // (The anthers of a flower are as small, but end in gold.)
        if (pic.width === 4 && pic.height === 4 && pic.getContext().fillStyle !== '#FFBD32') seeds.push(this.m.slice(4));
        draw.call(this, pic, ...args);
      };
      if (ms < pickup || bite) return;
      bite = [...props].find(p => p.kind === 'queenbloom').list[0].burst;
      foe.held = true;
      foe.x = -3000;
    }, each(ms, { foes: [foe] }) {
      if (ms < pickup || ms > 9500) return;
      foe.held = false;
      assert.equal(foe.x, -3000);
      if (ms < 7100) {
        assert.equal(seeds.length, 6);
        const mean = seeds.reduce((sum, [x]) => sum + x, 0) / seeds.length;
        // The six seeds have different radii but share the same center.
        assert.ok(Math.abs(mean - bite.x) < 26 * bite.size);
      } else if (ms > 7790) assert.deepEqual(seeds, []);
      frames++;
    } });
    assert.ok(frames > 10);
    assert.deepEqual([got.errors, got.left], [[], []]);
  }
});

test('even without a target, in every outfit and in a rage', async () => {
  for (const options of [{ targets: 0 }, { evil: true }, ...Object.keys(designs.persephone.skins).map(skin => ({ skin }))]) {
    const got = await play({ screen: SCREENS[0], ...options });
    clean(got);
    assert.equal(got.struck.size, options.targets ?? 1);
  }
});

// Removing the goddess clears the stage before the next frame, sometimes between a change and its first picture.
const cuts = [...Array.from({ length: 60 }, (_, i) => 16 + 160 * i),
  ...[720, 2750, 3640, 4880, 5120, 6180, 7410, 8390, 9140].flatMap(t => [-32, -16, 0, 16, 32].map(d => t + d))];
for (const off of [false, true]) for (const slice of [0, 1, 2]) {
  test(`${off ? 'removed' : 'picked up'} through the seasons and at each turn (${slice + 1}/3)`, async () => {
    for (let i = slice; i < cuts.length; i += 3) {
      const got = await play({ screen: SCREENS[i % 2], place: Object.keys(PLACES)[i % 8], targets: 3, off, cut: cuts[i], step: 16 });
      clean(got);
      assert.ok(got.cut.every(o => o.jump === 0 && o.rot === 0 && o.sink === 0));
      for (const times of got.struck.values()) assert.equal(times.length, 1);
    }
  });
}

test('a spectator that starts another action keeps its new position, turn, jump, tint and pose', async () => {
  for (const at of [2000, 3800, 5200, 6230, 7400, 7900, 8550]) {
    let next;
    const got = await play({ screen: SCREENS[1], targets: 3, moved(ms, { foes: [, o], states }) {
      if (ms < at || next) return;
      startRun(o);
      Object.assign(o, { rot: 0.4, rotAround: 'center', sink: 0, jump: 17, tint: c => c, x: 880 });
      o.pose.eyes = 'left';
      next = states()[1];
    }, each(ms, { states, foes }) {
      if (!next) return;
      assert.deepEqual(states()[1], next);
      assert.equal(foes[1].rotAround, 'center');
      const scene = [...props].find(p => p.kind === 'queenbloom');
      if (scene) assert.equal(scene.list[1].here, false);
    } });
    assert.deepEqual([got.struck.size, got.errors, got.left], [3, [], []]);
  }
});

const groups = Array.from({ length: Math.ceil(ids.length / 8) }, (_, i) => ids.slice(8 * i, 8 * i + 8));
for (const slice of [0, 1, 2, 3]) test(`even the tallest hat disappears into the bud (${slice + 1}/4)`, async t => {
  let n = 0;
  for (const them of groups.filter((_, i) => i % 4 === slice)) {
    const got = await play({ screen: SCREENS[0], them, step: 160, cut: 6240, each(ms, { foes }) {
      if (ms !== 6080) return;
      for (const o of foes) {
        const { outfit, look } = o;
        const check = () => {
          drawCompanion(o, clock);
          assert.ok(o.bbox.t > env.H, o.design.id);
          n++;
        };
        for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
          o.outfit = { head, body }; check();
        }
        o.outfit = outfit;
        for (const skin of skinsFor(o.design)) { o.look = lookFor(o.design, typeof skin === 'string' ? skin : skin.id ?? skin.key); check(); }
        o.look = look;
      }
    } });
    assert.deepEqual(got.errors, []);
  }
  t.diagnostic(`${n} looks`);
  assert.ok(n > 1000);
});

test('screen fills and images at the busiest frame, beside Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const run = who => play({ who, screen, targets, step: 16 });
    const mine = await run('persephone'), his = await run('ares');
    assert.deepEqual([mine.errors, his.errors], [[], []]);
    t.diagnostic(`${screen.W} wide, ${targets} targets, ${mine.ms} ms, strike ${mine.struck.get(mine.foes[0])} ms. Queen ${mine.most} (${mine.images} pictures), Ares ${his.most} (${his.images} pictures)`);
    assert.ok(mine.most < 3000 && mine.most < his.most * 1.2);
  }
});

test('she directs the petals and follows the spit all the way down', async () => {
  const turns = Array.from({ length: 10 }, () => []);
  const got = await play({ screen: SCREENS[0], each(ms, { me }) {
    const i = Math.floor((ms - 3500) / 500);
    turns[i]?.push(me.rot);
  } });
  clean(got);
  // Near the top of a sway the turn is slight. Measure the full angle before rounding.
  for (const [i, seen] of turns.entries()) {
    assert.ok(Math.max(...seen) - Math.min(...seen) > 0.01, `standing still at ${3500 + 500 * i} ms`);
  }
});
