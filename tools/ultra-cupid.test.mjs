// The arrow on a pretend screen, with the same clock and canvas for the storm beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live, designs, ids } from './lib/live.mjs';
import { scene, feet, steps } from './lib/ultra-bystanders.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, lerp, startRun, Cancelled } = await import('../engine/core.js');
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
const middle = ({ x, y, shape, s }) => ({ x, y: y - (shape.bh + shape.leg) * s / 2 });
let now = 0;

async function play({ who = 'cupid', screen = small, count = 1, place = places[0], cut = Infinity, off = false, skin, reject = false, hover = false, carry = null, change = false, step = 32 }) {
  const [W, H, S] = screen, [x, other, high] = place, y = H - 37;
  const ctx = document.createElement('canvas').getContext('2d');
  let squares = 0, pictures = 0, most = 0, images = 0, inks = new Set(), spots = new Set(), gone = Infinity;
  ctx.fillRect = (...box) => { if (!box.every(Number.isFinite)) assert.fail('square outside the world'); squares++; inks.add(ctx.fillStyle); };
  ctx.translate = (x, y) => { spots.add(`${x},${y}`); };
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
  if (hover) me.jump = 13 * S;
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
    if (hover) assert.equal(feet(me), y - 13 * S, 'no drop as he takes off');
    while (!over && ms() < 13000) {
      if (ms() >= cut && ended === undefined) {
        ended = times.length;
        me.gen++;
        if (off) { clearProps(me); cast.shift(); }
      }
      if (reject && ms() >= 1800 && ms() < 1800 + step) {
        const foe = foes[0];
        foe.x += 9 * foe.s;
        foe.anchor.dx = foe.x;
        before[0] = state(foe);
      }
      if (carry && ms() >= carry.at && ms() < carry.at + 2 * step) {
        const foe = foes[carry.who];
        foe.held = ms() < carry.at + step;
        foe.x = W - 30;
        before[carry.who] = state(foe);
      }
      if (change && ms() >= 5000 && !foes[1].gen) {
        const o = foes[1];
        assert.ok(o.moving && o.y < H * 0.75, 'the spectator floats inside the loop');
        startRun(o);
        o.moving = false; o.x = 35; o.y = 90; o.pose.eyes = 'up'; o.rot = 0.15;
        before[1] = state(o);
      }
      const lastFeet = feet(me);
      now += step;
      for (const timer of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(timer), 1); timer.cb(); }
      const due = frames; frames = [];
      for (const cb of due) cb(now);
      await setImmediate();
      if (hover && ms() <= 32) assert.ok(Math.abs(feet(me) - (y - 13 * S)) < S);
      if (hover && ms() > 8960) assert.ok(Math.abs(feet(me) - lastFeet) < 3 * S, 'no second hop on landing');
      for (const c of cast) morph(c, now);
      squares = pictures = 0;
      inks.clear(); spots.clear();
      const shown = cut === Infinity || ms() + step >= cut;
      if (shown) {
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
        if (reject && p.t > p.end + 960) {
          assert.equal(me.x, was.x, 'back on his ledge after a rescue');
          assert.ok(!me.pose.sit && !p.perched, 'no thumbs-up over an empty perch');
        }
        if (reject && p.t > p.end && p.t < p.end + 900) {
          const age = p.t - p.end;
          assert.ok(inks.has(p.colors[2]), 'the heart lights up only for a hit');
          if (age < 440) assert.ok(p.shot?.size > 0, 'the arrow is still seen');
          if (p.shot) {
            assert.ok(p.shot.size <= gone, 'only ever smaller');
            gone = p.shot.size;
            if (age > 100) assert.ok(p.shot.tip.y < middle(foes.at(-1)).y - 20, 'sprung back up');
          } else assert.ok(gone < 1, 'shrunk away first');
        }
        if (p.t >= 5220 && p.t <= 5490) {
          const { tip } = p.shot;
          assert.ok(Math.hypot(tip.x - p.path[0].x, tip.y - p.path[0].y) > 1, 'straight into the dive as the heart closes');
        }
        if (p.count === 360) {
          closed++;
          assert.equal(p.path[0].x, p.path.at(-1).x);
          assert.equal(p.path[0].y, p.path.at(-1).y);
        }
        if (carry?.who === 0 && ms() > carry.at + 50) assert.ok(!p.perched, 'a released opponent is never his perch again');
        else if (!carry) for (const b of p.blows) assert.ok(foes.some(o => o.x === b.at.x), 'wings open on a target');
        if (shown) for (const b of p.blows) if (p.t > b.time && p.t - b.time < (b.small ? 600 : 1030)) {
          assert.ok(spots.has(`${Math.round(b.at.x)},${Math.round(b.at.y)}`), 'the wings stay where the arrow struck');
        }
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
        assert.ok(ms() >= (reject ? 6800 : 7000) && ms() <= 11000);
        assert.ok(closed > 6);
        assert.equal(lit, reject ? 0 : count - Number(change));
        assert.deepEqual(times.map(([i]) => i).sort(), foes.map((_, i) => i));
        assert.ok(times[0][1] >= 5700 && times[0][1] < 5700 + step, 'the dive takes 510 ms');
        assert.ok(ms() - times.at(-1)[1] >= (reject ? 1100 : carry?.who === 0 ? 2000 : 3350) - step);
        if (reject) assert.ok(ms() - times.at(-1)[1] < 1200, 'home, and over');
        assert.ok(times.at(-1)[1] - times[0][1] < 900);
      }
    }
    return { most, images, duration: ms() };
  } finally { useClock(null); Math.random = random; cast.length = 0; }
}

for (const screen of [small, large]) test(`one great heart on ${screen[0]} pixels, on either side, beside, on a window and at the edge`, async () => {
  for (const place of places) for (const count of [1, 3, 8]) await play({ screen, count, place });
});

test('a hand takes the opponent or a watcher away just after the hit and puts it down elsewhere', async () => {
  await play({ carry: { who: 0, at: 5900 }, step: 16 });
  await play({ carry: { who: 2, at: 6100 }, count: 3, step: 16 });
});

test('he takes off from his hover and lands on the ledge', () => play({ hover: true, step: 16 }));

test('interrupted or removed throughout the flight and either side of the blows', async () => {
  const moments = new Set(Array.from({ length: 60 }, (_, i) => 16 + 152 * i));
  // The frames on both sides of takeoff, the lift, closing the loop, the dive,
  // each contact, the landing, the thumbs-up and the return to his ledge.
  for (const at of [600, 2290, 2610, 3250, 4900, 5190, 5640, 5700, 5990, 6280, 7240, 7390, 8410, 9629]) {
    moments.add(Math.floor(at / 16) * 16);
    if (at < 9620) moments.add(Math.ceil(at / 16) * 16);
  }
  for (const cut of moments) {
    for (const off of [false, true]) await play({ cut, off, count: 3, step: 16 });
  }
});

test('every coloring, a spectator in a new run and a refused blow', async () => {
  for (const skin of Object.keys(designs.cupid.skins)) await play({ skin, count: 3, change: true });
  for (const count of [1, 3]) for (const place of places.slice(0, 2)) await play({ count, place, reject: true, step: 16 });
});

test('the arrow pins the vacated spot even if the other god crosses the screen', async () => {
  const [W, H, S] = small;
  Object.assign(env, { W, H, S, ctx: document.createElement('canvas').getContext('2d') });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces: [], occluders: [] }) });
  let frames = [];
  useClock({ now: () => now, frame: cb => frames.push(cb) });
  try {
    for (const x of [25, W - 25]) {
      const me = Object.assign(makeCompanion(designs.cupid, S), { x: W / 2, y: H - 6 });
      const foe = Object.assign(makeCompanion(designs.zeus, S), { x, y: H - 6 });
      cast.splice(0, cast.length, me, foe);
      let due, pinned = 0;
      const flight = ability('heartloop').ultra(startRun(me), [foe], () => assert.fail('struck'), (target, ms) => {
        assert.equal(due, undefined);
        assert.equal(target, foe);
        assert.equal(target.moving, false);
        assert.equal(target.y, H - 6);
        due = now + ms;
        target.x = W - x;
        return { x, y: H - 6 };
      });
      while (frames.length) {
        now += 16;
        const dueFrames = frames;
        frames = [];
        for (const cb of dueFrames) cb(now);
        await setImmediate();
        if (now >= due && now < due + 200) {
          const shot = [...props].find(p => p.kind === 'heartloop').shot;
          assert.deepEqual(shot.tip, { x, y: H - 6 });
          pinned++;
        }
      }
      await flight;
      assert.ok(pinned >= 12 && now - due <= 1200);
    }
  } finally { useClock(null); cast.length = 0; }
});

// How many of nine by nine points on somebody lie under the arrow, or only under its head.
function covered({ tip, a, length, size }, { l, r, t, b }, headOnly) {
  const c = Math.cos(a), s = Math.sin(a), long = length / size;
  let n = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const dx = (lerp(l, r, i / 8) - tip.x) / size, dy = (lerp(t, b, j / 8) - tip.y) / size;
    const back = -(dx * c + dy * s), side = Math.abs(dy * c - dx * s);
    if (back >= 0 && back <= 16 ? side <= Math.min(9, back * 0.7) : !headOnly && back > 16 && back < long && side <= (back > long - 20 ? 6 : 1.5)) n++;
  }
  return n;
}

test('a god who leaps aside on a window never goes through the arrow', async () => {
  const [width, height, size] = [1600, 900, 4];
  let tried = 0;
  for (const id of ['ares', 'aphrodite']) for (const [from, to, y, wide] of [[0.7, 0.3, 0.2], [0.7, 0.3, 0.12, true], [0.1, 0.3, 0.2, true], [0.7, 0.3, 0.3, true], [0.3, 0.95, 0.2, true], [0.3, 0.7, 0]]) {
    const surfaces = y ? [{ id: 'shelf', kind: 'edge', x1: width * (wide ? 0.02 : to - 0.2), x2: width * (wide ? 0.98 : to + 0.2), y: y * height }] : [];
    const world = await live(['cupid', id], { width, height, size, surfaces, seed: `${id}${from}${to}`, options: { gatherings: 'never' } });
    try {
      const [a, z] = ['cupid', id].map(world.me);
      const stand = () => { world.place('cupid', wide ? 'shelf' : 'floor', from * width); world.place(id, y ? 'shelf' : 'floor', to * width); };
      stand();
      await world.play(250);
      world.runtime.commands.startDuel(a, z);
      await world.until(() => duelOn()?.endAt < Infinity);
      const D = duelOn();
      for (const f of D.f.values()) f.calm = true;
      await world.until(() => [...D.f.values()].every(o => !o.attack && !o.hurt && !o.heldBy && o.me.anchor && !o.me.moving));
      stand();
      D.f.get(a).hp = 2;
      D.f.get(z).hp = 3;
      D.gods.tries = true;
      D.endAt = world.now;
      let looked = 0, last;
      await world.until(() => {
        const s = [...props].find(o => o.kind === 'heartloop'), age = s?.t - 2290;
        if (!s) return looked || D.ultra?.by === z;           // (no way out from there: it isn't tried)
        if (!s.shot || !D.ultra.claimed.has(z) || age < -330) return false;
        looked++;
        // (As it shoots off, the feathers may still pass behind whoever stood in its way.)
        const n = covered(s.shot, z.bbox, age < -250);
        assert.ok(n <= 3, `${id} at ${y}, ${from} to ${to}: ${n} of 81 in the arrow ${Math.round(age)} ms from the blow`);
        if (y && last && age > -60 && age < 0) assert.ok(Math.abs(s.shot.tip.x - last.x) < (s.shot.tip.y - last.y) / 2, 'down from above');
        last = s.shot.tip;
        return false;
      }, 40000);
      assert.ok(!looked || looked > 40);
      tried += !!looked;
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
  assert.ok(tried > 7, `${tried} of 12`);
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
      await step(7080);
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
  } finally { useClock(null); cast.length = 0; }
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

test('the duel leaves both watchers in the thread until Cupid lowers them', async () => {
  await scene('cupid', async ({ world, B, C, E, D }) => {
    const targets = [B, C, E], lifted = new Set(), faults = [];
    const stop = steps(world, targets, (o, distance) => {
      if (!D.ultra.on || D.ultra.struck.has(o)) return;
      if (distance > 5 * o.s) faults.push([o.design.id, distance]);
      if (o.moving && !o.dest && o.anchor && feet(o) < o.anchor.ledge.geom().y - o.s) {
        lifted.add(o.design.id);
        if (!D.ultra.claimed.has(o)) faults.push([o.design.id, 'lifted before claimed']);
        if (o.jump) faults.push([o.design.id, 'hopping']);
      }
    });
    await world.until(() => D.ultra.struck.size === 3, 10000);
    stop();
    assert.deepEqual(faults, []);
    assert.deepEqual([...lifted].sort(), ['bit', 'byte', 'duck']);
    assert.deepEqual(world.errors.map(String), []);
  }, { prepare({ world }) { world.screen.surfaces[0].y = 700; } });
});

for (const evil of [false, true]) test(`the ${evil ? 'evil' : 'friendly'} opponent only goes down after the lift`, async () => {
  const world = await live(['cupid', 'bit'], { alive: evil, seed: 'cupid landing', options: { gatherings: 'never' } });
  try {
    const me = world.me('cupid'), foe = world.me('bit');
    world.place('cupid', 'floor', 450);
    world.place('bit', 'floor', 880);
    await world.play(200);
    if (evil) foe.evil = { until: Infinity, chased: new Set() };
    let D;
    world.runtime.commands.runPair(me, foe, (a, b) => {
      const done = duel(a, b, { shown: true, hits: [1, 9], plan: { big: true, together: false } });
      D = duelOn();
      return done;
    });
    await world.until(() => D?.endAt < Infinity);
    D.endAt = world.now;
    await world.until(() => D?.ultra?.claimed.has(foe), 6500);
    const floor = foe.anchor.ledge.geom().y, fighter = D.f.get(foe);
    let rose = false, popped = false, dazed = false, saluted = false;
    while (!D.ultra.struck.has(foe) && D.ultra.on) {
      rose ||= foe.y < floor - 100;
      assert.ok(!fighter.down && !foe.pose.sit && foe.alpha === 1);
      await world.frame();
    }
    assert.ok(rose && D.ultra.struck.has(foe));
    assert.equal(feet(foe), floor);
    world.runtime.on('drawn', () => {
      popped ||= foe.alpha === 0;
      dazed ||= !!(fighter.down && foe.pose.sit);
      saluted ||= !!(D.ultra?.on && me.pose.sit);
    });
    await world.until(() => D.result && !duelOn(), 25000);
    assert.deepEqual([popped, dazed, saluted], [evil, !evil, !evil]);
    if (evil) await world.until(() => foe.alpha === 1, 9000);
    assert.ok(foe.alpha === 1 && !foe.evil);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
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
