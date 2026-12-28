import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { designs, ids, live } from './lib/live.mjs';
import { steps } from './lib/ultra-bystanders.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { Cancelled, env, startRun } from '../engine/core.js';
import { useClock } from '../engine/clock.js';
import { cast, makeCompanion, morph, drawCompanion } from '../engine/companion.js';
import { props, clearProps, drawStage, drawStageFront } from '../engine/stage.js';
import { initWorld, FLOOR } from '../engine/world.js';
import { wardrobe } from '../engine/outfits.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { bigAttack, duelOn } from '../engine/duel.js';
import { togetherOnce } from '../engine/fights.js';
import { togetherOf } from '../engine/fight-help.js';
import { thingBehind } from '../engine/cover.js';
import { sunOf } from '../engine/abilities/sunlight.js';
import { moonOf } from '../engine/abilities/moonlight.js';

await loadAbilities(designs);
const twins = ['apollo', 'artemis'];
const find = () => [...props].find(o => o.kind === 'eclipse');
const screens = [[760, 480, 3], [1920, 1080, 4], [2560, 1440, 5]];
const state = ({ x, y, jump, rot, rotAround, tint, s, sink, anchor, moving, alpha, pose, target, view, face, shape }) =>
  ({ x, y, jump, rot, rotAround, tint, s, sink, anchor, moving, alpha, pose: { ...pose }, target, view, face, shape: { ...shape } });
let clock = 0;

// The ability alone. Every prop is drawn through the stage, on a canvas
// that checks dimensions and the balance of saves and restores.
async function play({ size = screens[0], place = [.2, .5, .8, 1], count = 1, step = 32, skins = [], model = 'terminal',
  cut = Infinity, remove = 0, leave = Infinity, replace = 1, pickup, refused = false, draw = true, contact } = {}) {
  const [W, H, S] = size, ground = H - 19, [left, x, right, level] = place;
  const ctx = document.createElement('canvas').getContext('2d'), stack = [], frames = [], hits = [], changes = [];
  let rects = 0, images = 0, most = 0, peak = 0, dark = 0, painting = false, taken, lights = [];
  const off = -3000;
  ctx.translate = x => { if (painting) lights.push(x); if (painting && taken) assert.ok(x > off / 2, 'the burst followed the hand'); };
  ctx.save = () => stack.push(ctx.globalAlpha);
  ctx.restore = () => { assert.ok(stack.length); ctx.globalAlpha = stack.pop(); };
  ctx.getTransform = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  ctx.fillRect = (...args) => {
    assert.ok(args.every(Number.isFinite) && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    if (painting && taken) assert.ok(args[0] > off / 2, 'a star followed the hand');
    if (args[2] >= W) dark = Math.max(dark, ctx.globalAlpha);
    rects++;
  };
  ctx.drawImage = (image, ...args) => {
    assert.ok(image.width && image.height && args.every(Number.isFinite));
    images++;
  };
  const start = clock += 100000;
  useClock({ now: () => clock, frame: cb => frames.push(cb) });
  Object.assign(env, { ctx, W, H, S });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: ground, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
  const put = (id, x, y) => Object.assign(makeCompanion(designs[id], S), {
    x, y, anchor: y === ground ? { ledge: FLOOR, dx: x, rest: 'stand' } : null,
  });
  const pair = twins.map((id, i) => put(id, (i ? right : left) * W, level * ground));
  skins.forEach((skin, i) => { if (skin) pair[i].look = lookFor(pair[i].design, skin); });
  const others = Array.from({ length: count }, (_, i) => i
    ? put(i % 2 ? 'duck' : 'clawd', W * i / count, ground * (i % 2 ? .4 : 1)) : put(model, x * W, level * ground));
  const all = [...pair, ...others], before = all.map(state);
  cast.splice(0, cast.length, ...all);
  let done = false, error, last, changed, radius = 0, claimed = false, height = 0;
  const fresh = me => {
    startRun(me);
    me.pose.eyes = 'sleep'; me.rot = .41; me.jump = 3; me.tint = () => '#BBDDFF';
    before[all.indexOf(me)] = state(me);
  };
  function strike(me) {
    const sc = find();
    hits.push({ me, ms: clock - start });
    if (me === others[0]) {
      assert.equal(sc.impact.x, me.x);
      assert.ok(sc.impact.y < me.y && sc.impact.y >= me.y - (me.shape.bh + me.shape.leg) * me.s);
      contact?.(me, sc);
    }
    return !refused && me !== changed;
  }
  strike.claim = me => {
    assert.ok(!claimed && !refused && me === others[0]);
    assert.deepEqual(state(me), before[2]);
    claimed = true;
  };
  async function frame() {
    clock += step;
    const t = clock - start;
    if (t >= leave && !changed) fresh(changed = others[replace]);
    // Let go again after one frame, without changing gen. The attack must
    // never resume its hold or draw on the companion at its new position.
    if (taken) taken.held = false;
    else if (pickup !== undefined && hits.some(h => h.me === others[pickup])) {
      taken = others[pickup];
      Object.assign(taken, { held: true, x: off, rot: .65, y: 120 });
      before[2 + pickup] = state(taken);
    }
    for (const cb of frames.splice(0)) cb(clock);
    await setImmediate();
    if (done) return;
    const sc = find();
    assert.ok(sc && sc.owner === pair[0] && sc.aboveFloor);
    assert.ok([...props].every(p => p.owner === pair[0]));
    if (t === step) {
      assert.deepEqual(sc.day, sunOf(pair[0]));
      assert.deepEqual(sc.night, moonOf(pair[1]));
    }
    assert.ok(sc.center.y >= sc.r && sc.center.y + sc.r <= ground);
    radius = Math.max(radius, sc.r);
    for (const me of cast) morph(me, clock);
    const next = [...pair.flatMap(o => [o.view, o.face, o.pose.grip, o.pose.eyes, o.pose.legs,
      typeof o.pose.armR, o.pose.armL, o.moving]), hits.length, others[0].moving].join();
    if (others[0] !== changed) {
      assert.equal(others[0].jump, 0);
      if (others[0].moving) assert.ok(claimed);
      height = Math.max(height, before[2].y - others[0].y);
    }
    if (next !== last) changes.push(t);
    last = next;
    if (draw) {
      rects = images = 0;
      lights = [];
      painting = true;
      drawStage(clock);
      painting = false;
      assert.ok(images <= (sc.marks[0].done ? 3 : 2), 'two lights, plus the rim at impact');
      if (sc.t > 1340 && sc.t < 1430) {
        assert.equal(lights.length, 2);
        assert.ok(Math.abs(lights[0] - lights[1]) > 2 * sc.r, 'the lights come from two sides');
        assert.ok(lights.every(x => x > 0.4 * sc.r && x < W - 0.4 * sc.r), 'and more than half of each is seen');
      }
      for (const me of cast) drawCompanion(me, clock);
      drawStageFront(clock);
      assert.deepEqual([stack.length, ctx.globalAlpha], [0, 1]);
      most = Math.max(most, rects); peak = Math.max(peak, images);
    }
  }
  try {
    const run = ability('eclipse').together.play(...pair.map(startRun), others, strike)
      .catch(e => { error = e; }).finally(() => { done = true; });
    while (!done && clock - start < Math.min(cut, 8100)) await frame();
    if (cut < Infinity) {
      const me = pair[remove], n = hits.length;
      clearProps(me); cast.splice(cast.indexOf(me), 1); fresh(me);
      await frame();
      assert.equal(hits.length, n);
      assert.ok(error instanceof Cancelled, String(error));
    } else if (error) throw error;
    assert.ok(done);
    await run;
    if (pickup !== undefined) assert.equal(taken, others[pickup]);
    assert.deepEqual([...props].map(o => o.kind), []);
    assert.equal(frames.length, 0);
    assert.deepEqual(all.map(state), before);
    return { ms: clock - start, hits, others, changes, most, peak, radius, dark, height };
  } finally { cast.length = 0; props.clear(); useClock(null); }
}

test('the same two bowstrings, whichever twin is the duelist', () => {
  const [a, b] = twins.map(id => ({ design: designs[id] }));
  for (const args of [[a, b], [b, a]]) {
    const move = togetherOf(...args);
    assert.equal(move.owner, a);
    assert.equal(move.stand, 'across');
    assert.equal(move.thrown, true);
    assert.equal(move.play, ability('eclipse').together.play);
  }
});

for (const size of screens) test('one contact on each body at ' + size[0], async t => {
  const edge = 15 / size[0];
  const places = [[.2, .5, .8, 1], [.8, .5, .2, 1], [.44, .5, .56, .54], [.3, .5, .7, .19],
    [0, edge, .8, 1], [1, 1 - edge, .1, 1]];
  for (const place of places) for (const count of [1, 3, 8]) {
    const { ms, hits, others, most, peak, radius, dark, height } = await play({ size, place, count, step: count === 3 ? 83 : 32 });
    assert.ok(ms >= 5000 && ms <= 8000);
    assert.ok(radius >= size[1] * .12);
    assert.equal(hits.length, others.length);
    for (const o of others) assert.equal(hits.filter(h => h.me === o).length, 1);
    assert.ok(hits[0].ms > .6 * ms && hits[0].ms < .85 * ms);
    assert.ok(hits.every(h => h.ms >= hits[0].ms && h.ms <= hits[0].ms + 600));
    if (place[3] === 1) assert.ok(height > size[1] * .24);
    assert.ok(most < 3500 && peak < 10 && dark > 0 && dark <= 1 / 3);
    if (place === places[0]) t.diagnostic(count + ' targets, peak ' + most + ' rectangles, ' + peak + ' pictures');
  }
});

test('each twin removed at sixty moments and both sides of each change', async () => {
  const opts = { count: 8, step: 16, draw: false }, { ms, changes } = await play(opts);
  const moments = new Set([...Array.from({ length: 60 }, (_, i) => i * ms / 60), ...changes.flatMap(t => [t - 16, t])]);
  for (const cut of moments) for (const remove of [0, 1]) await play({ ...opts, remove, cut });
});

test('a refused hit, no targets, and a watcher starting a new run', async () => {
  for (const leave of [100, 3930, 4300, 4860]) {
    const { hits } = await play({ count: 3, leave });
    assert.equal(hits.length, 3);
  }
  assert.equal((await play({ count: 0 })).hits.length, 0);
  const refused = await play({ count: 3, refused: true });
  assert.equal(refused.hits.length, 3);
  assert.equal(refused.height, 0);
  await play({ replace: 0, leave: 4500 });
});

test('a pickup after contact leaves the burst behind and ends the tumble or the watcher’s star', async () => {
  for (const pickup of [0, 1]) await play({ pickup, count: 3, step: 16 });
});

test('the two lights in their own outfits', async () => {
  for (const [i, id] of twins.entries()) for (const skin of Object.keys(designs[id].skins)) {
    await play({ skins: i ? [null, skin] : [skin], model: 'ares' });
  }
});

test('contact is inside every opponent, hats and all', async t => {
  let checked = 0;
  for (const model of ids) await play({ model, step: 200, draw: false, contact(me, scene) {
    const { design, look, outfit } = me;
    function check() {
      drawCompanion(me, clock);
      const { l, r, t, b } = me.bbox, { x, y } = scene.impact;
      assert.ok(l <= x && x <= r && t <= y && y <= b, model);
      checked++;
    }
    for (const head of Object.keys(wardrobe(design, 'head'))) for (const body of Object.keys(wardrobe(design, 'body'))) {
      me.outfit = { head, body }; check();
    }
    me.outfit = outfit;
    for (const skin of skinsFor(design)) { me.look = lookFor(design, skin); check(); }
    me.look = look;
  } });
  assert.ok(checked > 40 * ids.length);
  t.diagnostic(checked + ' looks');
});

test('on a narrow window either twin can bring the other, in front of windows', async () => {
  const ledge = { id: 'rail', ownerId: 'desk', kind: 'edge', x1: 100, x2: 660, y: 306 };
  const desk = { id: 'desk', z: 1, l: 90, r: 670, t: 306, b: 445 };
  const cover = { id: 'over', z: 2, l: 140, r: 630, t: 25, b: 365 };
  for (const order of [twins, [...twins].reverse()]) {
    const names = [...order, 'bit'];
    const world = await live(names, { size: 3, width: 760, height: 480, surfaces: [ledge], occluders: [desk], layered: true });
    try {
      world.screen.attacksInFront = true;
      names.forEach((id, i) => world.place(id, 'rail', [225, 535, 380][i]));
      await world.play(160);
      let result;
      const all = names.map(world.me);
      world.runtime.commands.runGroup(all, async tokens => { result = await togetherOnce(...tokens); });
      await world.until(find, 2500);
      assert.ok(all.every(me => bigAttack().includes(me)));
      const D = duelOn();
      world.screen.occluders = [desk, cover];
      await world.play(2300);
      assert.ok(all.every(me => !me.behind.length));
      assert.deepEqual(thingBehind(find()), []);
      world.screen.occluders = [desk];
      await world.until(() => result !== undefined, 18000);
      assert.ok(result && D.ultra.struck.has(all[2]));
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

// Who bobs and hops goes up and down across the height from which the eclipse comes from below instead of from above.
test('it comes from above or from below, and stays with that', async () => {
  for (const [foe, y] of [['bit', 371], ['bit', 373], ['ghost', 378], ['ghost', 382], ['bit', 180], ['bit', 700]]) {
    const names = [...twins, foe], world = await live(names, { surfaces: [{ id: 'shelf', kind: 'edge', x1: 80, x2: 1520, y }] });
    try {
      names.forEach((id, i) => world.place(id, 'shelf', [560, 1040, 800][i]));
      await world.play(96);
      const all = names.map(world.me), sides = new Set();
      world.runtime.commands.runGroup(all, tokens => togetherOnce(...tokens));
      await world.until(find, 2500);
      const scene = find();
      while (find()) {
        if (scene.center) sides.add(Math.sign(scene.impact.y - scene.center.y));
        await world.frame();
      }
      assert.ok(scene.marks[0].hit);
      assert.equal(sides.size, 1, `${foe} at ${y}`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('the twins turn back before it is over, narrow in the middle of it, and not in its last frame', async () => {
  for (const x of [[200, 560, 380], [560, 200, 380]]) {
    const names = [...twins, 'terminal'], world = await live(names, { width: 760, height: 480, size: 3, surfaces: [] });
    try {
      names.forEach((id, i) => world.place(id, 'floor', x[i]));
      await world.play(160);
      const all = names.map(world.me), seen = [[], []];
      let after = 0;
      world.runtime.on('drawn', () => {
        const t = find()?.t ?? (seen[0].length ? Infinity : 0);
        if (t < 4700 || t === Infinity && ++after > 2) return;
        seen.forEach((frames, i) => { const { view, face, shape: { bw } } = all[i]; frames.push({ t, view, face, bw }); });
      });
      world.runtime.commands.runGroup(all, tokens => togetherOnce(...tokens));
      await world.until(() => after > 2, 18000);
      for (const [i, frames] of seen.entries()) {
        const { normal, side } = all[i].shapes, turned = frames.findIndex(f => f.view === 'side');
        assert.ok(frames.every(({ view, face }, j) => view === (j < turned ? 'front' : 'side') && face === frames[0].face), 'one turn');
        assert.ok(frames[turned].t < 5200, `${names[i]} turns at ${frames[turned].t}`);
        assert.ok(frames[turned].bw < Math.min(normal.bw, side.bw), 'narrow in the middle of it');
        assert.ok(frames.every(({ bw }, j) => !j || Math.abs(bw - frames[j - 1].bw) <= 1), 'a column at a time');
      }
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

// Use the runtime's input and settling paths as well as cancelling the ability directly.
const interruptions = {
  pickup: (world, me) => world.pickUp(me.design.id),
  click(world, me) {
    const { l, r, t, b } = me.bbox;
    const at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
    assert.equal(world.send({ type: 'down', ...at }), me.design.id);
    world.send({ type: 'up', ...at });
  },
  replace(world, me) { world.runtime.commands.run(me, async () => {}); },
};

for (const [how, interrupt] of Object.entries(interruptions)) {
  test(`eclipse interrupted by ${how} at thirty moments for each participant`, async () => {
    const faults = [], names = [...twins, 'terminal'];
    const { ms } = await play({ step: 16, draw: false });
    for (const id of names) for (let i = 0; i < 30; i++) {
      const world = await live(names, { width: 760, height: 480, size: 3, surfaces: [] });
      try {
        names.forEach((name, j) => world.place(name, 'floor', [200, 560, 380][j]));
        await world.play(160);
        const all = names.map(world.me);
        world.runtime.commands.runGroup(all, tokens => togetherOnce(...tokens));
        await world.until(find, 2500);
        await world.play(ms * i / 30, 48);
        await world.play(32);
        const scene = find(), when = `${id} at ${Math.round(scene.t)} ms`;
        const struck = duelOn().ultra.struck.size;
        const stop = steps(world, all, (me, px) => {
          if (px > 20) faults.push(`${when}, ${me.design.id} moved ${px.toFixed()} px in one frame`);
        });
        const drop = interrupt(world, world.me(id));
        await world.play(160);
        stop();
        assert.ok(!find(), when);
        assert.equal(scene.marks.filter(m => m.hit).length, struck, when);
        drop?.();
        await world.until(() => all.every(me => me.idle && me.anchor && !me.moving), 10000);
        for (const me of all) {
          assert.ok(!me.rot && !me.jump && !me.pose.grip && me.alpha === 1, when + ' ' + me.design.id);
        }
        assert.deepEqual(world.errors.map(String), [], when);
      } finally { await world.close(); }
    }
    assert.deepEqual(faults, []);
  });
}
