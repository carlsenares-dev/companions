// The arrow on a pretend screen, with the same clock and canvas for the storm beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live, designs, ids } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { initWorld, FLOOR } = await import('../engine/world.js');
const { makeCompanion, drawCompanion, morph, cast } = await import('../engine/companion.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { lookFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const small = [760, 480, 3], large = [1920, 1080, 5];
const places = [[0.2, 0.74], [0.8, 0.22], [0.45, 0.48], [0.2, 0.7, 'above'], [0.6, 0.3, 'below'], [0.7, 0.02], [0.02, 0.98]];
const state = ({ x, y, anchor, pose, shape, target, jump, bob, tint, rot, rotAround, alpha, moving, s, view, face }) =>
  ({ x, y, anchor, pose: { ...pose }, shape: { ...shape }, target: { ...target }, jump, bob, tint, rot, rotAround, alpha, moving, s, view, face });
let now = 0;

async function play({ who = 'cupid', screen = small, count = 1, place = places[0], cut = Infinity, off = false, skin, reject = false, change = false, step = 32 }) {
  const [W, H, S] = screen, [x, other, high] = place, y = H - 37;
  const ctx = document.createElement('canvas').getContext('2d');
  let squares = 0, pictures = 0, most = 0, images = 0;
  ctx.fillRect = (...box) => { if (!box.every(Number.isFinite)) assert.fail('square outside the world'); squares++; };
  ctx.drawImage = () => { pictures++; };
  Object.assign(env, { W, H, S, ctx });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
  const put = (id, at, up) => Object.assign(makeCompanion(designs[id], S), {
    x: at * W, y: up ? H * 0.21 : y, anchor: up ? null : { ledge: FLOOR, dx: at * W, rest: 'stand' },
  });
  const me = put(who, x, high === 'below');
  if (skin) me.look = lookFor(me.design, skin);
  const foes = Array.from({ length: count }, (_, i) => put(['terminal', 'duck', 'clawd'][i % 3], i ? i / 9 : other, !i && high === 'above'));
  cast.splice(0, cast.length, me, ...foes);
  props.clear(); fx.clear();
  const g = startRun(me), was = state(me), before = foes.map(state), times = [], random = Math.random;
  Math.random = randomFrom(seedOf('loop'));
  const start = now += 100000;
  let frames = [], timers = [], over = false, ended, interrupted = false, lit = 0, closed = 0;
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  const ms = () => now - start;
  try {
    const run = ability(me.design.fight.ultra).ultra(g, foes, o => {
      times.push([foes.indexOf(o), ms()]);
      return !reject && !o.held && !o.gen;
    }).then(() => { over = true; }, e => {
      over = true;
      if (!(e instanceof Cancelled)) throw e;
      interrupted = true;
    });
    run.catch(() => {});
    while (!over && ms() < 13000) {
      if (ms() >= cut && ended === undefined) {
        ended = times.length;
        me.gen++;
        if (off) { clearProps(me); cast.shift(); }
      }
      if (change && ms() >= 5000 && !foes[1].gen) {
        const o = foes[1];
        assert.ok(o.moving && o.y < H * 0.75, 'the spectator floats inside the loop');
        startRun(o);
        o.moving = false; o.x = 35; o.y = 90; o.pose.eyes = 'up'; o.rot = 0.15;
        before[1] = state(o);
      }
      now += step;
      for (const timer of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(timer), 1); timer.cb(); }
      const due = frames; frames = [];
      for (const cb of due) cb(now);
      await setImmediate();
      for (const c of cast) morph(c, now);
      squares = pictures = 0;
      if (cut === Infinity || ms() + step >= cut) {
        drawStage(now);
        for (const c of cast) drawCompanion(c, now);
        drawStageFront(now); fx.draw(now);
      }
      most = Math.max(most, squares);
      images = Math.max(images, pictures);
      if (who !== 'cupid') continue;
      for (const p of props) {
        assert.equal(p.owner, me);
        if (p.kind !== 'heartloop') continue;
        lit = Math.max(lit, p.blows.length);
        if (p.count === 360) {
          closed++;
          assert.equal(p.path[0].x, p.path.at(-1).x);
          assert.equal(p.path[0].y, p.path.at(-1).y);
        }
        for (const b of p.blows) assert.ok(foes.some(o => o.x === b.at.x), 'wings open on a target');
      }
    }
    assert.ok(over, 'finished');
    await run;
    if (who === 'cupid') {
      assert.equal(interrupted, cut < Infinity);
      assert.deepEqual(state(me), was);
      assert.deepEqual(foes.map(state), before);
      assert.deepEqual([[...props].map(p => p.kind), fx.count(), frames.length, timers.length], [[], 0, 0, 0]);
      if (interrupted) assert.equal(times.length, ended);
      else {
        assert.ok(ms() >= 7000 && ms() <= 11000);
        assert.ok(closed > 6);
        assert.equal(lit, reject ? 0 : count - Number(change));
        assert.deepEqual(times.map(([i]) => i).sort(), foes.map((_, i) => i));
        assert.ok(times[0][1] > 0.56 * ms() && times.at(-1)[1] < 0.76 * ms());
        assert.ok(times.at(-1)[1] - times[0][1] < 900);
      }
    }
    return { most, images, duration: ms() };
  } finally { useClock(null); Math.random = random; }
}

for (const screen of [small, large]) test(`one great heart on ${screen[0]} pixels, on either side, beside, on a window and at the edge`, async () => {
  for (const place of places) for (const count of [1, 3, 8]) await play({ screen, count, place });
});

test('interrupted or removed throughout the flight and either side of the blows', async () => {
  const moments = new Set(Array.from({ length: 60 }, (_, i) => 16 + 160 * i));
  // The frames on both sides of takeoff, the lift, closing the loop, the dive,
  // each contact, the landing, the thumbs-up and the return to his ledge.
  for (const at of [600, 2290, 2610, 3250, 5190, 5510, 5960, 6020, 6310, 6600, 7560, 7710, 8730, 9949]) {
    moments.add(Math.floor(at / 16) * 16);
    if (at < 9940) moments.add(Math.ceil(at / 16) * 16);
  }
  for (const cut of moments) {
    for (const off of [false, true]) await play({ cut, off, count: 3, step: 16 });
  }
});

test('every coloring, a spectator in a new run and a refused blow', async () => {
  for (const skin of Object.keys(designs.cupid.skins)) await play({ skin, count: 3, change: true });
  await play({ count: 3, reject: true });
});

test('the perch follows the top of every opponent including ears, crowns and hats', async t => {
  const [W, H, S] = large;
  Object.assign(env, { W, H, S, ctx: document.createElement('canvas').getContext('2d') });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces: [], occluders: [] }) });
  let frames = [], tried = 0;
  useClock({ now: () => now, frame: cb => frames.push(cb) });
  const step = async ms => {
    now += ms;
    const due = frames; frames = [];
    for (const cb of due) cb(now);
    await Promise.resolve();
  };
  try {
    for (const id of ids) {
      const me = Object.assign(makeCompanion(designs.cupid, S), { x: 200, y: H - 6 });
      const foe = Object.assign(makeCompanion(designs[id], S), { x: W / 2, y: H - 6 });
      cast.splice(0, cast.length, me, foe);
      const flight = ability('heartloop').ultra(startRun(me), [foe], () => true);
      await step(7400);
      for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
        foe.outfit = { head, body };
        drawCompanion(foe, now);
        await step(16);
        assert.ok(Math.abs(me.y - foe.bbox.t) < 1 && me.x === foe.x, `${id} in ${head} and ${body}`);
        tried++;
      }
      await step(1500);
      await flight;
    }
    t.diagnostic(`${tried} landings`);
  } finally { useClock(null); }
});

test('peak cost beside Wrath of Ares including companions and particles', async t => {
  for (const screen of [small, large]) for (const count of [1, 8]) {
    for (const who of ['cupid', 'ares']) {
      const { most, images, duration } = await play({ screen, count, who, step: 16 });
      t.diagnostic(`${who} ${screen[0]} x ${screen[1]} against ${count} in ${duration} ms, at most ${most} rectangles and ${images} pictures`);
      if (who === 'cupid') assert.ok(most < (count === 1 ? 1900 : 4000), `${most} rectangles`);
    }
  }
});

test('a closing window interrupts Cupid in flight without taking him back to the ledge', async () => {
  const world = await live(['cupid', 'bit'], { options: { gatherings: 'never' } });
  try {
    world.place('cupid', 'window', 600); world.place('bit', 'floor', 980);
    await world.play(200);
    world.runtime.showMe.play('cupid', 'fight.ultra', { with: 'bit' });
    await world.until(() => [...props].some(p => p.kind === 'heartloop' && p.count > 240));
    const me = world.me('cupid'), { x, y } = me;
    world.screen.surfaces.length = 0;
    await world.play(64);
    assert.ok(![...props].some(p => p.kind === 'heartloop'));
    assert.ok(Math.hypot(me.x - x, me.y - y) < 70);
    await world.until(() => !duelOn() && me.idle);
    assert.equal(me.anchor?.ledge.id, 'floor');
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('the duel favors Cupid against an ordinary opponent', async () => {
  const world = await live(['cupid', 'bit'], { options: { gatherings: 'never' } });
  try {
    world.place('cupid', 'floor', 520); world.place('bit', 'floor', 900);
    await world.play(200);
    const me = world.me('cupid');
    world.runtime.commands.runPair(me, world.me('bit'), (a, b) => {
      const real = Math.random;
      Math.random = () => 0.11;
      try { return duel(a, b); } finally { Math.random = real; }
    });
    await world.until(() => duelOn());
    assert.equal(duelOn().favor?.god, me);
    assert.equal(duelOn().favor.winner, me);
    assert.equal(duelOn().f.get(me).ultra, 'heartloop');
  } finally { await world.close(); }
});
