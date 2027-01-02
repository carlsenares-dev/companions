// Night Watch with real rigs and an action clock. Count screen rectangles and
// pictures, including companions and effects, the same way for both attacks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { designs, ids, live } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { cast, makeCompanion, arrive, snapShape, morph, drawCompanion, rigOf, spotPoint, spanOf } = await import('../engine/companion.js');
const { findWay, getAway } = await import('../engine/getaway.js');
const { makeStage } = await import('./lib/pretend-stage.mjs');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const { duelOn } = await import('../engine/duel.js');
const { watch } = await import('../engine/fights.js');
const { rollFor } = await import('./lib/rolls.mjs');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const screens = [[760, 480, 3], [1920, 1080, 5]];
const places = [[0.18, 0.8], [0.83, 0.17], [0.48, 0.53], [0.3, 0.7, 1], [0.8, 0.16, 2], [0.48, 0.02], [0.01, 0.98]];
function state(o) {
  const { x, y, jump, rot, rotAround, tint, moving, anchor, dest, carrier, sink, alpha, s, pose, target } = o;
  return { x, y, jump, rot, rotAround, tint, moving, anchor, dest, carrier, sink, alpha, s, pose: { ...pose }, target };
}

let time = 0;
async function flight({ screen: [W, H, S] = screens[0], place: [left, right, high] = places[0], n = 1, who = 'athena',
  cut = Infinity, remove = false, change = Infinity, pickUp = false, count = false, skin, evil, every = 32, refuse = -1 } = {}) {
  const random = Math.random, ctx = document.createElement('canvas').getContext('2d');
  Math.random = randomFrom(seedOf('flight'));
  let frames = [], timers = [], over = false, error, calls = 0, peak = 0, darkest = 0, changed;
  const stack = [], claims = [], sound = [], signals = [];
  ctx.save = () => stack.push(ctx.globalAlpha);
  ctx.restore = () => { assert.ok(stack.length); ctx.globalAlpha = stack.pop(); };
  ctx.fillRect = (x, y, w, h) => {
    assert.ok(Number.isFinite(x + y + w + h + ctx.globalAlpha));
    if (w === W && ctx.fillStyle === '#0b0b37') darkest = Math.max(darkest, ctx.globalAlpha);
    if (time - began >= 6020 && time - began < 6450 && ctx.fillStyle === '#fffff4') sound.push(time);
    calls++;
  };
  ctx.drawImage = (image, ...args) => { assert.ok(image.width && image.height && args.every(Number.isFinite)); calls++; };
  Object.assign(env, { W, H, S, ctx });
  props.clear(); fx.clear();
  time += 100000;
  const began = time, hits = [], lifted = new Set();
  useClock({ now: () => time, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: time + ms }) });
  try {
    const top = { id: 'top', ownerId: 'desk', kind: 'edge', x1: 0, x2: W, y: H * 0.22 };
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: H - 34 }, surfaces: [top], occluders: [] }) });
    const stand = (id, x, up) => {
      const o = makeCompanion(designs[id], S);
      const ledge = up ? discoverLedges().find(l => l.id === 'top') : FLOOR;
      arrive(o, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(o);
      return o;
    };
    const me = stand(who, left, high === 2);
    if (skin) me.look = lookFor(me.design, skin);
    if (evil) me.evil = { until: Infinity, chased: new Set() };
    const foes = Array.from({ length: n }, (_, i) => stand(['terminal', 'clawd', 'duck'][i % 3], i ? 0.04 + i * 0.12 : right, !i && high === 1));
    cast.splice(0, cast.length, me, ...foes);
    const before = cast.map(state);
    const action = ability(me.design.fight.ultra);
    const shield = [];
    let impact, origin, rays = 0;
    if (refuse === 0 && n === 1) ctx.scale = (x, y) => {
      if (time - began >= 5990 && time - began < 7030 && x === y && y !== 1) shield.push(x);
    };
    if (pickUp) {
      ctx.translate = (x, y) => { origin = [x, y]; };
      ctx.scale = (x, y) => {
        if (changed && x === H / 132 && y === x) {
          assert.deepEqual(origin, impact, 'the peal stays on the shield');
          rays++;
        }
      };
    }
    const strike = o => {
      if (who === 'athena' && o !== changed?.o) {
        assert.ok(o.x >= 0 && o.x <= W && o.y <= H - 34 && o.y > H * 0.7);
        assert.ok(lifted.has(o));
      }
      hits.push([foes.indexOf(o), time - began]);
      if (pickUp) impact = [o.x, o.y];
      return foes.indexOf(o) !== refuse;
    };
    strike.claim = o => {
      assert.ok(o.anchor && !o.moving && !o.carrier, 'claimed before leaving its place');
      claims.push(foes.indexOf(o));
    };
    action.ultra(startRun(me), foes, strike).then(() => { over = true; }, e => { error = e; over = true; });
    const frame = async ms => {
      time += ms;
      for (const due of timers.filter(e => e.at <= time)) { timers.splice(timers.indexOf(due), 1); due.cb(); }
      for (const cb of frames.splice(0)) cb(time);
      await setImmediate();
      for (const o of cast) morph(o, time);
      if (time - began >= change && !changed) {
        const o = pickUp ? foes[0] : foes[1];
        startRun(o);
        if (pickUp) o.held = true;
        Object.assign(o, { rot: 0.75, jump: 5, x: 113, y: 207, moving: true, carrier: null });
        changed = { o, was: state(o) };
      }
      if (remove && time - began >= cut && cast.includes(me)) { cast.shift(); clearProps(me); me.gen++; }
      calls = 0;
      if (who === 'athena') for (const p of props) assert.equal(p.owner, me);
      drawStage(time);
      if (time - began >= 1200 && time - began < 4440) signals.push([me.pose.armR, me.pose.eyes, me.rot]);
      for (const o of foes) if (o.carrier?.by === me && o.moving && !o.anchor && o.y < H * 0.65) lifted.add(o);
      if (count) for (const o of cast) drawCompanion(o, time);
      drawStageFront(time); fx.draw(time);
      assert.equal(stack.length, 0);
      if (hits.some(([i]) => i === refuse)) assert.deepEqual(state(foes[refuse]), before[refuse + 1], 'set down at once');
      if (changed) assert.deepEqual(state(changed.o), changed.was);
      peak = Math.max(peak, calls);
    };
    while (!over && time - began < Math.min(cut, 14000)) await frame(every);
    const ms = time - began;
    if (!over && !remove) me.gen++;
    const delivered = hits.length;
    await frame(every);
    if (error && (!(error instanceof Cancelled) || cut === Infinity)) throw error;
    assert.ok(over);
    if (pickUp) assert.ok(rays > 20, 'the peal carries on after the pickup');
    if (who === 'athena') {
      assert.equal(hits.length, delivered);
      assert.equal(props.size, 0);
      assert.equal(fx.count(), 0);
      [me, ...foes].forEach((o, i) => { if (o !== changed?.o) assert.deepEqual(state(o), before[i]); });
      if (cut === Infinity) {
        // (With nobody struck she has nothing to tick off and stops there.)
        const spared = n === 1 && refuse === 0, whole = spared ? 9660 : ms;
        assert.ok(spared ? ms > 7230 && ms < 7300 : ms >= 7000 && ms <= 11000, `over after ${ms} ms`);
        assert.deepEqual(hits.map(([i]) => i), foes.map((_, i) => i));
        assert.ok(hits.every(([, when], i) => when > 0.58 * whole && when < 0.77 * whole && (!i || hits[i - 1][1] < when)));
        assert.ok(darkest > 0.2 && darkest <= 1 / 3);
      }
    }
    return { peak, ms, hits, claims, signals, sound: sound.length, shield };
  } finally { cast.length = 0; props.clear(); fx.clear(); useClock(null); Math.random = random; }
}

for (const screen of screens) test(`one catch and a peal each at ${screen[0]} × ${screen[1]}`, async () => {
  for (const place of places) for (const n of [1, 3, 8]) await flight({ screen, place, n });
});

test('Athena calls the owl, points her spear along the dive and draws it back', async () => {
  const { signals } = await flight();
  assert.ok(signals.some(([arm, eyes, lean]) => arm > 2.3 && eyes === 'up' && lean < 0));
  assert.ok(signals.some(([arm, , lean]) => arm > 1.5 && lean > 0.15));
  assert.ok(signals.at(-1)[0] < 0.1);
  for (let i = 0; i + 12 < signals.length; i++) {
    const arms = signals.slice(i, i + 12).map(([arm]) => arm);
    assert.ok(Math.max(...arms) - Math.min(...arms) > 0.01, 'still directing the owl');
  }
});

test('the owl claims each passenger once and leaves a new run alone', async () => {
  assert.deepEqual((await flight({ n: 3 })).claims, [0, 1, 2]);
  assert.deepEqual((await flight({ n: 3, change: 3000 })).claims, [0, 2]);
});

test('a refused blow lets go at once and the shield stays silent', async () => {
  const yes = await flight(), no = await flight({ refuse: 0 });
  assert.ok(yes.sound > 0);
  assert.equal(no.sound, 0);
  await flight({ n: 3, refuse: 1 });
});

test('after a rescue the shield turns and shrinks back to Athena', async () => {
  const { shield } = await flight({ refuse: 0, every: 16 });
  assert.ok(shield.length >= 64 && shield[0] > 2 && shield.at(-1) < 0.02);
  for (let i = 1; i < shield.length; i++) {
    const change = shield[i - 1] - shield[i];
    assert.ok(change >= 0 && change < 0.18, 'no sudden change in size');
  }
});

for (const remove of [false, true]) test(remove ? 'taken off screen before paint' : 'cut short after paint', async () => {
  const cuts = Array.from({ length: 60 }, (_, i) => 16 + i * 160);
  for (const at of [3840, 5440, 5990, 6153, 6316, 7150, 7476]) for (let i = -2; i <= 2; i++) cuts.push(at + i * 16);
  for (const cut of cuts) await flight({ cut, remove, every: 16, n: 3, place: places[3] });
});

test('a new run before or during the flight keeps its own position and pose', async () => {
  for (const change of [700, 3820, 4090, 5510, 6180, 6300]) await flight({ change, n: 3 });
});

test('picking up the passenger just after impact leaves the peal on the shield', async () => {
  await flight({ pickUp: true, change: 6032, every: 16 });
});

const half = o => Math.max(...spanOf(o).map(Math.abs)) * o.s;
// Ares leaves on that side of his place in the last moment. look(owl) follows each owl painted until the blow: { x, y } its talons,
// { bank, u } its lean and the size of its squares.
async function escape({ width: [W, H, s], sill, at: [left, right], side, label }, look) {
  const kit = {
    span(o, ledge) {
      const g = ledge.geom();
      return { g, lo: g.x1 + half(o), hi: g.x2 - half(o) };
    },
    face() {}, crowded: () => false, drop: () => assert.fail('lost the ground'),
  };
  const w = W / s, h = H / s, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const stage = makeStage({ w, h, s, canvas, windows: sill ? [{ id: 'sill', x1: 0.12 * w, x2: 0.98 * w, rise: sill.rise }] : [] });
  try {
    const by = stage.add(designs.athena, sill?.both ? 'sill' : 'floor', left * w);
    const foe = stage.add(designs.ares, sill ? 'sill' : 'floor', right * w);
    const move = ability(by.design.fight.ultra), place = { x: foe.x, y: foe.y };
    const way = findWay(foe, by, place, move.clear(by, foe).filter(q => q.side === side), kit);
    assert.ok(way?.low, label);
    let x, y, bank, u, blow, gone, done;
    // The owl turns about its talons, then translates to its head.
    ctx.stack = [];
    ctx.reset = () => {};
    ctx.rotate = a => { bank = a; };
    ctx.scale = k => { u = k; };
    ctx.translate = (a, b) => {
      if (a === 0 && b === -40 && stage.now() <= blow) look({ x, y, bank, u }, foe, place, stage.now());
      x = a; y = b;
    };
    stage.run(by, async g => {
      await move.ultra(g, [foe], () => assert.fail('struck'), (_, ms) => {
        blow = stage.now() + ms;
        gone = getAway(startRun(foe), by, place, way, ms, kit);
        return place;
      });
      await gone;
      done = true;
    });
    await stage.play(7500, () => done || stage.errors.length);
    assert.deepEqual(stage.errors.map(String), [], label);
    assert.ok(done && (foe.x - place.x) * side > 0 && foe.anchor, label);
  } finally { stage.done(); }
}

test('the owl dives vertically between the two low escapes from a window', async t => {
  let flights = 0;
  for (const [W, H, S] of screens) for (const both of [false, true]) for (const side of [-1, 1]) {
    // Sample both the rise above the floor and the distance from the top.
    for (const fraction of [0.12, 0.24, 0.36, 0.48, 0.6]) for (const top of [false, true]) {
      const s = top ? Math.min(S, Math.floor(fraction * H / 30)) : S, h = H / s;
      const rise = top ? h * (1 - fraction) - 6 : h * fraction, label = [W, H, s, both, side, fraction, top].join(' ');
      let frames = 0;
      await escape({ width: [W, H, s], sill: { rise, both }, at: [both ? 0.18 : 0.06, side > 0 ? 0.4 : 0.68], side, label }, ({ x, y, bank, u }, foe, place, now) => {
        frames++;
        assert.ok(Math.abs(x - place.x) < 1 && Math.abs(bank) < 0.01, label + ' sideways dive');
        const head = foe.y - foe.jump + rigOf(foe, now).hatTop * foe.s;
        assert.ok(y + 3 * u < head || Math.abs(foe.x - x) > 24 * u + half(foe), label + ' in the claws');
      });
      assert.ok(frames >= 25, label);
      flights++;
    }
  }
  t.diagnostic(`${flights} escapes from a sill`);
});

// How many of 81 points of a companion's body lie on the owl's breast or on its face (which turns back towards upright on its neck).
function onOwl({ x, y, bank, u }, o) {
  let n = 0;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const a = (i / 4 - 1) * (o.shape.bw / 2 - 1) * o.s, b = (j / 8 - 0.5) * (o.shape.bh + o.shape.leg - 2) * o.s, r = o.rot - bank;
    const mid = o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s / 2 - y, side = o.x - x;
    const p = (side * Math.cos(bank) + mid * Math.sin(bank) + a * Math.cos(r) - b * Math.sin(r)) / u;
    const q = (mid * Math.cos(bank) - side * Math.sin(bank) + a * Math.sin(r) + b * Math.cos(r)) / u + 40;
    const lean = -0.7 * bank, c = p * Math.cos(lean) + q * Math.sin(lean), d = q * Math.cos(lean) - p * Math.sin(lean);
    if (Math.hypot(p, q - 14) < 24 || Math.hypot(c / 32, d / 22) < 1) n++;
  }
  return n;
}

test('beside the edge of the screen the owl leaves the only way out free', async t => {
  let most = 0, flights = 0;
  for (const width of [...screens, [1600, 900, 4]]) for (const side of [-1, 1]) for (const edge of [0.02, 0.05, 0.08, 0.11, 0.14]) {
    const label = [...width, side, edge].join(' ');
    let frames = 0;
    await escape({ width, at: [0.5, side > 0 ? edge : 1 - edge], side, label }, (owl, foe) => {
      if (!foe.moving) return;
      frames++;
      const touched = onOwl(owl, foe);
      most = Math.max(most, touched);
      assert.ok(touched < 8, `${label}: ${touched} of 81 on the owl`);
    });
    assert.ok(frames >= 15, label);
    flights++;
  }
  t.diagnostic(`${flights} escapes beside the edge, at most ${most} of 81 points on the owl`);
});

test('above a window the owl never hangs still before it strikes', async t => {
  let least = Infinity;
  for (const [W, H, s] of screens) for (const up of [0.3, 0.55]) for (const slips of [() => null, o => ({ x: o.x, y: o.y })]) {
    const w = W / s, h = H / s, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const stage = makeStage({ w, h, s, canvas, windows: [{ id: 'sill', x1: 0.12 * w, x2: 0.98 * w, rise: up * h }] });
    try {
      const by = stage.add(designs.athena, 'floor', 0.1 * w), foe = stage.add(designs.terminal, 'sill', 0.6 * w), frames = [];
      let y, u, wing, beat, over = false, blow;
      ctx.stack = [];
      ctx.reset = () => {};
      ctx.scale = k => { u = k; };
      ctx.rotate = a => { if (wing) beat = a; };
      ctx.translate = (a, b) => {
        if (a === 0 && b === -40) frames.push({ y, u, now: stage.now() });
        wing = a === 15 && b === 6;
        y = b;
      };
      stage.run(by, async g => {
        const began = stage.now();
        await ability('owlfall').ultra(g, [foe], () => true, (o, ms) => { blow = stage.now() + ms; return slips(o); });
        assert.ok(blow - began > 3800 && blow - began < 3900, 'the blow comes when it always came');
        over = true;
      });
      await stage.play(11000, () => { const last = frames.at(-1); if (last) last.beat ??= beat; return over || stage.errors.length; });
      assert.deepEqual(stage.errors.map(String), []);
      const dive = frames.filter(({ now }) => now > blow - 700 && now <= blow);
      assert.ok(over && dive.length > 35);
      // In squares, over 50 ms: how far the talons go, and the middle of a wing, 60 squares from its joint.
      for (let i = 3; i < dive.length; i++) {
        const [a, b] = [dive[i - 3], dive[i]], moved = Math.abs(b.y - a.y) / b.u + 60 * Math.abs(b.beat - a.beat);
        least = Math.min(least, moved);
        assert.ok(moved > 0.4, `${W} x ${H}, ${up} up: still ${Math.round(blow - b.now)} ms before the blow`);
      }
    } finally { stage.done(); }
  }
  t.diagnostic(`at least ${least.toFixed(2)} squares every 50 ms`);
});

test('Athena in each outfit and in a rage', async () => {
  for (const skin of Object.keys(designs.athena.skins)) await flight({ skin });
  await flight({ evil: true });
});

test('the claws clear even a tall crest or hat on the smallest screen', t => {
  let looks = 0, tallest = 0;
  Object.assign(env, { W: 760, H: 480, S: 5 });
  for (const id of ids) {
    const o = makeCompanion(designs[id], 5);
    const check = () => {
      const rig = rigOf(o, time), tall = -rig.hatTop * o.s;
      assert.ok(tall >= -rig.top * o.s && 0.36 * env.H + tall < env.H - 34 - 12 * env.W / 262, id);
      tallest = Math.max(tall, tallest); looks++;
    };
    for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
      o.outfit = { head, body }; check();
    }
    o.outfit = { head: 'none', body: 'none' };
    for (const skin of skinsFor(o.design)) { o.look = lookFor(o.design, skin); check(); }
  }
  t.diagnostic(`${looks} looks, tallest ${tallest} px`);
});

test('screen rectangles and pictures per frame beside the storm of Ares', async t => {
  for (const screen of screens) for (const n of [1, 8]) {
    const both = { screen, n, every: 16, count: true };
    const mine = await flight(both), his = await flight({ ...both, who: 'ares' });
    t.diagnostic(`${screen[0]} × ${screen[1]} with ${n}, peak Athena ${mine.peak}, Ares ${his.peak}, first hit ${mine.hits[0][1]} of ${mine.ms} ms`);
    assert.ok(mine.peak < 3000 && mine.peak < his.peak * 1.2);
  }
});

const BIG = rollFor({ big: true, together: false }, { god: 'athena' });
test('the gods’ advantage, a spectator in the wings and a fall if Athena leaves', async t => {
  for (const cut of [false, true]) {
    const world = await live(['athena', 'terminal', 'duck'], { seed: 'night watch', options: { gatherings: 'never' } });
    try {
      const [me, foe, fan] = ['athena', 'terminal', 'duck'].map(world.me);
      world.place('athena', 'floor', 520); world.place('terminal', 'floor', 980); world.place('duck', 'floor', 160);
      await world.play(200);
      const random = Math.random;
      Math.random = () => BIG;
      world.runtime.commands.startDuel(me, foe);
      await world.until(() => duelOn());
      Math.random = random;
      const D = duelOn();
      assert.equal(D.favor?.god, me);
      assert.equal(D.favor.winner, me);
      world.runtime.commands.run(fan, g => watch(g, D));
      await world.until(() => D.watchers.has(fan) && D.endAt < Infinity);
      D.f.get(me).hp = D.f.get(foe).hp = 1;
      D.endAt = world.now;
      Math.random = () => 0.3;
      await world.until(() => D.ultra);
      Math.random = random;
      await world.until(() => fan.moving && fan.carrier?.by === me && foe.carrier?.by === me, 7000);
      if (cut) {
        await world.play(980);
        const height = fan.y;
        world.runtime.setOnScreen('athena', false);
        await world.frame();
        assert.ok(Math.abs(fan.y - height) < 70, 'falls from the last visible height');
      }
      await world.until(() => !duelOn() && fan.idle && foe.idle, 25000);
      assert.deepEqual([...D.ultra.struck], cut ? [] : [foe, fan]);
      if (cut) {
        assert.ok(D.result.off);
        // Watching ends with the duel. touchDown clears fall before the
        // landing squash finishes and arrive puts both feet on the window.
        const delay = await world.until(() => fan.anchor && !fan.moving, 4000);
        assert.equal(fan.anchor.ledge.id, 'window');
        t.diagnostic(`Spectator settled ${delay} ms after both actions finished`);
      } else assert.equal(D.result.winner, me);
      assert.deepEqual(world.errors.map(String), []);
      for (const o of [foe, fan]) {
        const spot = o.anchor && spotPoint(o, o.anchor);
        assert.ok(spot && !o.moving && Math.abs(spot.y - o.y) < 1,
          `${o.design.id} at ${o.y}, ground ${spot?.y}, moving ${o.moving}, falling ${!!o.fall}, cut ${cut}`);
      }
      assert.ok(![...props].some(p => p.kind === 'nightWatch'));
    } finally { await world.close(); }
  }
});

// Ares comes between Aphrodite and the blow of Night Watch. look({ t, god, foe, ares, D }) in every frame of the attack and until he sets off.
async function rescue({ screen: [width, height, size], at }, look) {
  const names = ['athena', 'aphrodite', 'ares'], world = await live(names, { surfaces: [], width, height, size, options: { gatherings: 'never' }, seed: 'rescue' });
  try {
    names.forEach((id, i) => world.place(id, 'floor', at[i] * width));
    await world.play(250);
    const [god, foe, ares] = names.map(world.me);
    world.runtime.commands.startDuel(god, foe);
    await world.until(() => duelOn()?.endAt < Infinity, 20000);
    const D = duelOn(), fighters = [...D.f.values()], from = ares.x;
    for (const f of fighters) f.calm = true;
    await world.until(() => fighters.every(f => !f.attack && !f.hurt && !f.heldBy && f.me.anchor && !f.me.moving), 20000);
    D.f.get(god).hp = 3;
    D.f.get(foe).hp = 1;
    Object.assign(D.gods, { tries: false, saved: true });
    D.endAt = world.now;
    let began;
    world.runtime.on('drawn', () => {
      if ([...props].some(p => p.kind === 'nightWatch')) began ??= world.now;
      if (began) look({ t: world.now - began, god, foe, ares, D });
    });
    await world.until(() => began && Math.abs(ares.x - from) > 40, 40000);
    assert.equal(D.help?.me, ares);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
}
const rescues = [{ screen: [1600, 900, 4], at: [0.375, 0.6, 0.78] }, { screen: [760, 480, 3], at: [0.4, 0.63, 0.84] }];

test('Aphrodite comes down from the shield as soon as Ares has stopped the blow', async () => {
  for (const where of rescues) {
    let was, blow, floats = 0, landed;
    await rescue(where, ({ t, foe, ares }) => {
      const feet = foe.y - foe.jump;
      if (t >= 5990) blow ??= feet;
      if (blow && !landed) {
        assert.ok(feet >= was - 1 && feet - was < 30, `from ${was} to ${feet} at ${t} ms`);
        floats = feet - was < 0.1 && feet < ares.y - 2 ? floats + 1 : 0;
        assert.ok(floats * 16 < 300, `hangs in the air at ${t} ms`);
        if (feet >= ares.y - 0.5) landed = t;
      }
      was = feet;
    });
    assert.ok(blow < landed - 100 && landed < 7500, `on the floor at ${landed} ms`);
  }
});

test('after a rescue Athena ticks nothing off and Ares sets off as soon as Aphrodite has landed', async () => {
  for (const where of rescues) {
    let over, off;
    await rescue(where, ({ t, god, foe, ares, D }) => {
      off = t;
      if (over) return;
      assert.ok(![...props].some(p => p.kind === 'owl') && god.pose.eyes !== 'down', `counts at ${t} ms`);
      if (D.ultra?.on) return;
      over = t;
      assert.ok(foe.anchor && !foe.moving && !foe.fall && foe.y === ares.y, 'she is still in the air');
    });
    assert.ok(over < 8200 && off < 8600, `over at ${over} ms, Ares sets off at ${off} ms`);
  }
});

for (const evil of [null, 'athena', 'zeus', 'helper']) {
  test(`Night Watch lets go before the knockout (${evil ?? 'friendly'})`, async () => {
    const helper = evil === 'helper', ids = helper ? ['athena', 'bit', 'byte'] : ['athena', 'zeus'];
    const world = await live(ids, { alive: !helper && !!evil, storage: new Map([['gods.wins', '4']]), options: { gatherings: 'never' }, seed: 'owl lands' });
    const random = Math.random;
    try {
      ids.forEach((id, i) => world.place(id, 'floor', [740, 930, 310][i]));
      await world.play(250);
      const [me, ...others] = ids.map(world.me), [foe] = others;
      if (evil && !helper) world.me(evil).evil = { until: Infinity, chased: new Set() };
      if (helper) Math.random = () => rollFor({ pair: null, help: true, big: true }, { wins: 4, god: 'athena' });
      world.runtime.commands.startDuel(me, foe);
      await world.until(() => duelOn());
      Math.random = random;
      const D = duelOn();
      await world.until(() => Number.isFinite(D.endAt), 6000);
      if (D.gods) D.gods.tries = false;
      D.f.get(me).hp = 3;
      D.f.get(foe).hp = 2;
      D.endAt = world.now;
      const carried = new Set(), sat = new Set(), errors = new Set();
      let popped = false;
      world.runtime.on('drawn', () => {
        if (D.ultra?.by !== me) return;
        for (const o of others) {
          if (o.carrier?.by === me) {
            carried.add(o);
            if (!D.ultra.claimed.has(o) || D.ultra.struck.has(o) || o.jump || o.pose.sit || o.alpha < 1) errors.add('wrong hold');
          }
          if (!D.ultra.struck.has(o)) continue;
          if (o.alpha === 0) popped = true;
          if (o.pose.sit && D.ultra.on && evil !== 'zeus') {
            sat.add(o);
            if (!o.anchor || o.jump || Math.abs(spotPoint(o, o.anchor)?.y - o.y) > 1) errors.add('sat in the air');
          }
        }
      });
      await world.until(() => D.result && !duelOn(), 36000);
      assert.equal(D.result.winner?.design.id, 'athena');
      assert.equal(carried.size, others.length);
      assert.equal(D.ultra.struck.size, others.length);
      assert.equal(sat.size, evil === 'zeus' ? 0 : others.length);
      assert.equal(popped, evil === 'zeus');
      if (helper) assert.ok(D.help.up);
      assert.deepEqual([...errors, ...world.errors.map(String)], []);
    } finally { Math.random = random; await world.close(); }
  });
}
