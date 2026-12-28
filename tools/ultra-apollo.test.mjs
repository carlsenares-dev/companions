// The whole Sun wheel on a pretend canvas, including both sides of each strike.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live, designs, ids } from './lib/live.mjs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { BoundsContext } from './lib/bounds-canvas.mjs';
import { makeStage } from './lib/pretend-stage.mjs';
import { FRAME, scene } from './lib/ultra-bystanders.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { initWorld, FLOOR } = await import('../engine/world.js');
const { cast, makeCompanion, drawCompanion, morph, putAt } = await import('../engine/companion.js');
const { drawStage, drawStageFront, props, clearProps } = await import('../engine/stage.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { wardrobe } = await import('../engine/outfits.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { findWay, getAway } = await import('../engine/getaway.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const desk = [1920, 1080, 4], small = [760, 480, 3];
const places = [
  [0.2, 0.75], [0.8, 0.25], [0.5, 0.54], [0.5, 0.5], [0.3, 0.8, 0.2],
  [0.8, 0.02], [0.1, 0.98], [0.6, 0.3, 1, 0.22],
];
const state = ({ x, y, rot, rotAround, jump, bob, tint, moving, s, sink, anchor, view, face, alpha, shape, target, pose }) =>
  ({ x, y, rot, rotAround, jump, bob, tint, moving, s, sink, anchor, view, face, alpha, shape: { ...shape }, target, pose: { ...pose } });
let clock = 0;

async function play({ who = 'apollo', size = desk, where = places[0], count = 1, skin, cut = Infinity, remove, draw = true, leave, refuse, step = 16, model, checkPicture } = {}) {
  const [W, H, S] = size, [x, other, high = 1, start = 1] = where;
  const ctx = document.createElement('canvas').getContext('2d'), stack = [], random = Math.random;
  let frames = [], timers = [], squares = 0, pictures = 0, most = 0, images = 0;
  ctx.save = () => stack.push(ctx.globalAlpha);
  ctx.restore = () => { assert.ok(stack.length); ctx.globalAlpha = stack.pop(); };
  ctx.getTransform = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  ctx.fillRect = (...args) => {
    assert.ok(args.every(Number.isFinite));
    if (who === 'apollo' && args[2] >= W) assert.ok(ctx.globalAlpha <= 1 / 3);
    squares++;
  };
  ctx.drawImage = (image, ...args) => {
    assert.ok(image.width && image.height && args.every(Number.isFinite));
    pictures++;
  };
  Math.random = randomFrom(seedOf('sun wheel'));
  clock += 100000;
  useClock({ now: () => clock, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: clock + ms }) });
  Object.assign(env, { W, H, S, ctx });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 24, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
  const put = (id, q, h) => Object.assign(makeCompanion(designs[id], S), {
    x: W * q, y: (H - 24) * h, anchor: h === 1 ? { ledge: FLOOR, dx: W * q, rest: 'stand' } : null,
  });
  const me = put(who, x, start);
  if (skin) me.look = lookFor(me.design, skin);
  const foes = Array.from({ length: count }, (_, i) =>
    put(model ?? ['terminal', 'duck', 'clawd'][i % 3], i ? (i - 0.6) / (count - 1) : other, i ? i % 3 === 1 ? 0.42 : 1 : high));
  cast.splice(0, cast.length, me, ...foes);
  const before = [me, ...foes].map(state), hits = [], t0 = clock;
  const scene = () => [...props].find(o => o.kind === 'sunwheel');
  let done = false, error, changed, last, peak = 0;
  const changes = [];
  function strike(foe) {
    hits.push({ foe, time: clock - t0 });
    if (who === 'apollo' && !changed) {
      const w = scene().wheel;
      assert.equal(w.x, foe.x, 'the rim is over the target');
      assert.ok(Math.abs(w.y - foe.y) <= w.r + 2 * S, 'high enough to reach it');
    }
    return !refuse;
  }
  async function frame() {
    clock += step;
    const due = frames; frames = [];
    for (const t of timers.filter(o => o.at <= clock)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
    for (const cb of due) cb(clock);
    await setImmediate();
    for (const o of cast) morph(o, clock);
    const t = clock - t0, sc = scene();
    if (leave && t >= leave && !changed) {
      const o = foes[1];
      const old = sc.list.find(one => one.foe === o).picture;
      if (old) {
        o.alpha = 0;
        old.tint = () => assert.fail('drew the old silhouette after another run began');
      }
      startRun(o);
      o.rot = 0.42; o.tint = () => '#AA77CC'; o.pose.armL = 'up';
      changed = state(o);
    }
    if (who === 'apollo' && !done) {
      assert.ok(sc && [...props].every(o => o.owner === me));
      peak = Math.max(peak, sc.wheel.r);
      const next = [me.pose.grip, me.moving, me.view, me.face, me.pose.eyes, hits.length].join();
      if (next !== last) changes.push(t);
      last = next;
      for (const o of sc.list) {
        if (refuse || (changed && o.foe === foes[1] && leave < o.at)) assert.equal(o.picture, undefined);
        if (changed && o.foe === foes[1]) assert.equal(o.seen().here, false);
      }
      if (checkPicture && t >= 7370) {
        const o = sc.list[0];
        o.foe.alpha = 0;
        checkPicture(o.picture, () => sc.drawFront(clock));
        o.foe.alpha = 1;
        checkPicture = null;
      }
    }
    if (!draw && t + step < cut) return;
    squares = pictures = 0;
    drawStage(clock);
    for (const o of cast) drawCompanion(o, clock);
    drawStageFront(clock); fx.draw(clock);
    assert.deepEqual([stack.length, ctx.globalAlpha], [0, 1]);
    most = Math.max(most, squares); images = Math.max(images, pictures);
  }
  try {
    const move = ability(me.design.fight.ultra);
    const finished = move.ultra(startRun(me), foes, strike).then(() => { done = true; }, e => { error = e; done = true; });
    while (!done && clock - t0 < Math.min(cut, 12000)) await frame();
    const ms = clock - t0;
    if (cut < Infinity) {
      if (remove) { clearProps(me); cast.splice(cast.indexOf(me), 1); }
      me.gen++;
      const n = hits.length;
      await frame();
      assert.equal(hits.length, n);
      assert.ok(error instanceof Cancelled, String(error));
    } else if (error) throw error;
    assert.ok(done, 'ended');
    await finished;
    if (who === 'apollo') {
      assert.deepEqual([...props].map(o => o.kind), []);
      assert.deepEqual([frames.length, timers.length, fx.count()], [0, 0, 0]);
      if (changed) before[2] = changed;
      assert.deepEqual([me, ...foes].map(state), before);
    }
    return { ms, most, images, hits, foes, changes, peak };
  } finally {
    useClock(null); Math.random = random; props.clear(); fx.clear(); cast.length = 0;
  }
}

for (const size of [small, desk]) test('the rim rolls across each body once at ' + size[0], async () => {
  for (const where of places) for (const count of [1, 3, 8]) {
    const { ms, hits, foes, peak } = await play({ size, where, count });
    assert.ok(ms >= 7000 && ms <= 11000);
    assert.ok(peak >= size[1] * 0.28);
    assert.deepEqual(foes.map(o => hits.filter(h => h.foe === o).length), foes.map(() => 1));
    assert.ok(hits.every(({ time }, i) => time >= 0.55 * ms && time <= 0.76 * ms && (!i || hits[i - 1].time < time)));
  }
});

test('pick up or remove Apollo across the ride and on either side of every change of pose or strike', async () => {
  const opts = { size: small, count: 8 }, { changes, ms } = await play(opts);
  const moments = new Set([...Array.from({ length: 60 }, (_, i) => Math.floor(i * ms / 60)), ...changes.flatMap(t => [t - 16, t])]);
  for (const cut of moments) for (const remove of [false, true]) await play({ ...opts, cut, remove, draw: false });
});

test('when his window moves and closes Apollo falls from its last position', async () => {
  const stage = makeStage({ windows: [{ id: 'shelf', x1: 20, x2: 140, rise: 50 }], canvas: new LoggedCanvas() });
  try {
    const me = stage.add(designs.apollo, 'shelf', 50), foe = stage.add(designs.bit, 'floor', 230);
    const job = stage.run(me, g => ability('sunwheel').ultra(g, [foe], () => true));
    await stage.play(400);
    Object.assign(stage.wins[0], { x1: 95, x2: 215, rise: 75 });
    await stage.play(100);
    assert.ok([...props].some(p => p.kind === 'sunwheel'));
    const { x, y } = me;
    assert.equal(x, 125 * stage.s);
    stage.wins.length = 0;
    await stage.play(80);
    await job;
    assert.deepEqual(stage.errors, []);
    assert.equal(me.x, x);
    assert.ok(me.y >= y && me.y < y + 10 * stage.s, `fell from ${y} to ${me.y}`);
    assert.ok(await stage.play(8000, () => me.anchor?.ledge === FLOOR));
  } finally { stage.done(); }
});

test('put on a spot in the middle of the ride he keeps it, also when he had something else to do right before', async () => {
  // (From the ground to his seat, up there, and on his way down again.)
  for (const ms of [48, 3000, 5000, 8000, 8400]) for (const clicked of [false, true]) await scene('apollo', async ({ world, runtime, A, C, D }) => {
    const { ledge } = C.anchor, spot = { ledge, dx: 1240 - ledge.geom().x1, rest: 'sit' }, was = new Set();
    await world.play(ms);
    assert.ok(D.ultra.on);
    if (clicked) runtime.commands.run(A, async () => {});
    runtime.commands.remove('apollo');
    runtime.commands.enter('apollo', { spot });
    for (let t = 0; t < 400; t += FRAME) { was.add(A.anchor ? `${A.anchor.rest} on ${A.anchor.ledge.id} at ${Math.round(A.x)}` : 'nowhere'); await world.frame(); }
    assert.deepEqual([...was], ['sit on shelf at 1240'], `after ${ms} ms${clicked ? ', clicked before' : ''}`);
    assert.deepEqual(world.errors.map(String), []);
  }, { name: 'sunwheel' });
});

test('he plays his two notes only over somebody he has beaten, and is done soon when there is nobody', async () => {
  for (const beaten of [true, false]) {
    const stage = makeStage({ canvas: new LoggedCanvas(), fps: 60 });
    try {
      const me = stage.add(designs.apollo, 'floor', 60), foe = stage.add(designs.aphrodite, 'floor', 215);
      let hit, notes = 0, over;
      stage.run(me, async g => {
        await ability('sunwheel').ultra(g, [foe], () => { hit = stage.now(); return beaten; });
        over = stage.now();
      });
      await stage.play(12000, () => {
        const scene = [...props].find(p => p.kind === 'sunwheel');
        // By then the spark is gone, and nothing else is in front of anybody.
        if (scene?.t > 8870 && scene.t < 9300) {
          const { ctx } = env, { fillRect } = ctx;
          ctx.fillRect = () => { notes++; };
          try { scene.drawFront(stage.now()); } finally { ctx.fillRect = fillRect; }
          assert.equal(typeof me.pose.armR, beaten ? 'number' : 'string', 'waves to somebody');
        }
        return over;
      });
      assert.deepEqual(stage.errors, []);
      assert.equal(notes > 0, beaten);
      assert.ok(beaten ? over - hit > 3000 : over - hit < 1250, `over ${over - hit} ms after the blow`);
    } finally { stage.done(); }
  }
});

test('no souvenir for a refused strike or somebody with a new run', async () => {
  for (const opt of [{ refuse: true }, { leave: 3000 }, { leave: 7300 }]) {
    const { hits } = await play({ count: 3, ...opt });
    assert.equal(hits.length, 3);
  }
});

test('when Aphrodite is saved the sun keeps rolling past her and shrinks on its way out', async () => {
  const stage = makeStage({ canvas: new LoggedCanvas(), fps: 30 });
  try {
    const me = stage.add(designs.apollo, 'floor', 60), foe = stage.add(designs.aphrodite, 'floor', 215);
    const { ctx } = env, draw = ctx.drawImage;
    let disc, painted = false, hits = 0, away = 0, previous;
    ctx.drawImage = (image, ...args) => {
      if (image === disc) painted = true;
      draw(image, ...args);
    };
    const job = stage.run(me, g => ability('sunwheel').ultra(g, [foe], target => {
      assert.equal(target, foe);
      hits++;
      const scene = [...props].find(o => o.kind === 'sunwheel');
      disc = scene.art.disc();
      previous = scene.wheel;
      return false;
    }));
    await stage.play(10000, () => {
      if (!hits || away === 15) return;
      const scene = [...props].find(o => o.kind === 'sunwheel');
      assert.ok(scene && painted, 'sun disappeared at the refused strike');
      assert.equal(scene.list[0].picture, undefined);
      const { wheel } = scene;
      if (wheel !== previous) {
        assert.ok(wheel.x > previous.x && wheel.r < previous.r);
        away++;
      }
      previous = wheel;
      painted = false;
    });
    await job;
    assert.deepEqual(stage.errors, []);
    assert.deepEqual([hits, away], [1, 15]);
  } finally { stage.done(); }
});

test('the light stays where the blow was when somebody is picked up right after it', async () => {
  const stage = makeStage({ canvas: new LoggedCanvas(), fps: 60 });
  try {
    const me = stage.add(designs.apollo, 'floor', 60), foe = stage.add(designs.terminal, 'floor', 220);
    let hit;
    stage.run(me, g => ability('sunwheel').ultra(g, [foe], () => { hit = [foe.x, foe.y]; return true; }));
    await stage.play(9000, () => hit);
    const scene = [...props].find(p => p.kind === 'sunwheel'), { ctx } = env, { translate } = ctx;
    foe.held = true; foe.x += 200; foe.y -= 100;
    for (let i = 0; i < 40; i++) {
      await stage.play(16);
      const seen = [];
      ctx.translate = (x, y) => { if (x === hit[0] && y === hit[1]) seen.push(scene.t); };
      try { scene.draw(stage.now()); scene.drawFront(stage.now()); } finally { ctx.translate = translate; }
      assert.equal(seen.length, 2, `behind and in front at ${scene.t}`);
    }
  } finally { stage.done(); }
});

// Measure the gold rim of the glasses in screen coordinates, after the canvas turns.
class Sunglasses extends BoundsContext {
  drawImage() {} // Ignore the companion's own layers.
  fillRect(x, y, w, h) {
    if (this.fillStyle === '#F6A42F') this.rim = { box: this.box(x, y, w, h), alpha: this.globalAlpha };
  }
}

test('the sunglasses turn with the head and fade on both the opponent and its afterimage', async () => {
  const stage = makeStage({ canvas: new LoggedCanvas(), fps: 30 });
  try {
    const me = stage.add(designs.apollo, 'floor', 60), foe = stage.add(designs.terminal, 'floor', 220);
    const job = stage.run(me, g => ability('sunwheel').ultra(g, [foe], () => true));
    await stage.play(7500);
    const scene = [...props].find(p => p.kind === 'sunwheel');
    const rim = () => {
      const { ctx } = env, pen = new Sunglasses();
      env.ctx = pen;
      try { scene.drawFront(stage.now()); return pen.rim; }
      finally { env.ctx = ctx; }
    };
    const { box: [l, t, r, b], alpha } = rim();
    assert.equal(alpha, 1);
    foe.rotAround = 'center';
    const { x, pivot } = putAt(foe, foe.rig, foe.x, foe.y);
    foe.rot = Math.PI / 2;
    const turned = rim().box.map(Math.round);
    assert.deepEqual(turned, [x + pivot - b, pivot + l - x, x + pivot - t, pivot + r - x]);
    foe.rot = 0;
    await stage.play(850);
    const fading = rim().alpha;
    assert.ok(fading > 0 && fading < 1);
    foe.alpha = 0;
    assert.equal(rim().alpha, fading);
    assert.equal(scene.list[0].picture.alpha, fading);
    // A pickup ends the effect for good, even if the wearer is back before the fade ends.
    foe.held = true;
    assert.equal(rim(), undefined);
    foe.held = false;
    foe.alpha = 1;
    assert.equal(rim(), undefined);
    await stage.play(250);
    assert.equal(rim(), undefined);
    await stage.play(1500);
    await job;
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

// The gap between the moving body and the disc, including takeoff and landing.
async function overSun([W, H, s], y, both = false, x = W / 2) {
  const windows = y ? [{ id: 'shelf', x1: 0, x2: W / s, rise: (H - y) / s - 6 }] : [];
  const stage = makeStage({ w: W / s, h: H / s, s, windows, fps: y ? 30 : 60, canvas: new LoggedCanvas() });
  try {
    const by = stage.add(designs.apollo, both ? 'shelf' : 'floor', (x < W / 2 ? 120 : W - 120) / s);
    const me = stage.add(designs.clawd, y ? 'shelf' : 'floor', x / s);
    const sun = ability('sunwheel'), ways = sun.clear(by, me);
    const kit = { span: () => null, crowded: () => false, face() {}, drop: () => assert.fail('lost the floor') };
    if (y) {
      assert.deepEqual(ways.map(w => w.side), [0], 'neither into the oncoming wheel nor along its exit');
      if (!findWay(me, by, me, ways, kit)) {
        assert.ok(ways[0].over > y - (me.shape.bh + me.shape.leg + 3) * s);
        return false;
      }
    }
    let leap, gap = Infinity;
    const ride = stage.run(by, g => sun.ultra(g, [me], () => assert.fail('struck'), (target, ms) => {
      const place = { x: me.x, y: me.y }, way = findWay(me, by, place, ways, kit);
      assert.ok(way);
      const blow = stage.now() + ms;
      leap = stage.run(me, run => getAway(run, by, place, way, blow - stage.now(), kit));
      return place;
    }));
    await stage.play(3000);
    stage.stand(me, { ...me.anchor, dx: me.anchor.dx + Math.sign(me.x - by.x) * 9 * s });
    await stage.play(6000, () => {
      const wheel = [...props].find(o => o.kind === 'sunwheel')?.wheel;
      if (leap && wheel) {
        const feet = me.y - me.jump;
        const dx = Math.max(0, Math.abs(wheel.x - me.x) - me.shape.bw * me.s / 2);
        const dy = Math.max(0, wheel.y - feet, feet - (me.shape.bh + me.shape.leg) * me.s - wheel.y);
        gap = Math.min(gap, Math.hypot(dx, dy) - wheel.r);
      }
    });
    await Promise.all([ride, leap]);
    assert.deepEqual(stage.errors, []);
    assert.ok(gap > 0 && gap < Infinity, `${W}×${H} at ${x},${y} both ${both}: nearest rim at ${gap} px`);
    return true;
  } finally { stage.done(); }
}

test('after backing towards the sun on a small screen Clawd rises clear of the rim', async () => {
  assert.ok(await overSun([760, 496, 6]));  // floor at 460
});

test('on a tall screen the leap from the floor clears the sun that comes down from above', async () => {
  for (const [W, H, s] of [[760, 1440, 3], [1080, 1920, 4], [960, 1040, 4]]) for (const x of [0.3, 0.5, 0.7]) {
    assert.ok(await overSun([W, H, s], 0, false, W * x));
  }
});

test('the rise clears the rim that comes on in the meantime, wherever one stands', async () => {
  // (The middle of each screen, where it is nearest just as one has to leap off.)
  for (const [size, from, to] of [[[760, 496, 4], 376, 400], [[760, 496, 6], 390, 426], [[1280, 1048, 4], 632, 672]]) {
    for (let x = from; x <= to; x += 8) assert.ok(await overSun(size, 0, false, x));
  }
});

test('on a window the leap clears the approaching sun, alone or with Apollo on the same ledge', async () => {
  for (const size of [small, desk, [760, 1440, 3]]) for (const both of [false, true]) {
    const [W, H] = size;
    let leaps = 0;
    // Include low ledges on a wide screen and heights where only a tall screen has room.
    for (const height of [0.12, 0.24, 0.4, 0.5, 0.6, 0.8, 0.88]) {
      const x = height === 0.88 ? 0.5 : both ? 0.32 : 0.68;
      if (await overSun(size, H * height, both, W * x)) leaps++;
    }
    assert.ok(leaps, `no leap at ${W}×${H}, both ${both}`);
  }
});

test('a late frame still shows each hit at the right spot', async () => {
  const { hits } = await play({ step: 83, count: 8 });
  assert.equal(hits.length, 8);
});

test('the wheel paints in every outfit', async () => {
  for (const skin of Object.keys(designs.apollo.skins)) await play({ skin, size: [760, 480, 5] });
});

test('the afterimage includes the whole companion in every outfit and skin', async t => {
  let looks = 0;
  for (const model of ids) {
    await play({ model, step: 200, draw: false, checkPicture(picture, paint) {
      const design = designs[model];
      const check = () => {
        picture.bbox = null;
        paint();
        const b = picture.bbox;
        assert.ok(b && b.l < b.r && b.t < b.b && b.b <= env.H, model);
        looks++;
      };
      for (const head of Object.keys(wardrobe(design, 'head'))) for (const body of Object.keys(wardrobe(design, 'body'))) {
        picture.outfit = { head, body };
        check();
      }
      picture.outfit = { head: 'none', body: 'none' };
      for (const skin of skinsFor(design)) { picture.look = lookFor(design, skin); check(); }
    } });
  }
  assert.ok(looks > 40 * ids.length);
  t.diagnostic(looks + ' looks');
});

test('peak rectangles and pictures on the same screen as Wrath', async t => {
  for (const count of [1, 8]) for (const who of ['apollo', 'ares']) {
    const { most, images } = await play({ who, count });
    t.diagnostic(who + ' vs ' + count + ' peak ' + most + ' rectangles, ' + images + ' pictures');
    if (who === 'apollo') assert.ok(most < 3500);
  }
});

test('Apollo gets the ordinary god advantage, including the one chance in ten of losing', async () => {
  for (const roll of [0.099, 0.101]) {
    const world = await live(['apollo', 'bit'], { options: { gatherings: 'never' } });
    try {
      world.place('apollo', 'floor', 520); world.place('bit', 'floor', 1090);
      await world.play(200);
      const god = world.me('apollo'), other = world.me('bit');
      world.runtime.commands.runPair(god, other, (a, b) => {
        const random = Math.random;
        Math.random = () => roll;
        try { return duel(a, b, { hits: [3, 3] }); }
        finally { Math.random = random; }
      });
      await world.until(() => !!duelOn()?.favor, 3000);
      assert.equal(duelOn().favor.god, god);
      assert.equal(duelOn().favor.winner, roll < 0.1 ? other : god);
    } finally { await world.close(); }
  }
});
