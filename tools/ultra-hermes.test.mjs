// The long way round on a pretend screen. Count the same paint calls for Ares and Hermes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live, designs, ids } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, Cancelled, startRun } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { duelOn } = await import('../engine/duel.js');
const { duel } = await import('../engine/fights.js');
const { cast, makeCompanion, drawCompanion, morph, arrive, setShape, snapShape, rigOf } = await import('../engine/companion.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
const { parcelTop } = await import('../engine/abilities/express.js');
const { findWay, getAway } = await import('../engine/getaway.js');
const { makeStage } = await import('./lib/pretend-stage.mjs');
const { BoundsContext } = await import('./lib/bounds-canvas.mjs');
const { LoggedCanvas } = await import('./lib/logged-canvas.mjs');
const { squares } = await import('./fights/squares.mjs');
const { FLOOR, initWorld } = await import('../engine/world.js');
const fx = await import('../engine/particles.js');
await loadAbilities(designs);

const small = [760, 480, 3], big = [1920, 1080, 5];
const places = { left: [0.2, 0.8], right: [0.8, 0.2], close: [0.45, 0.50], above: [0.4, 0.4, 'foe'], below: [0.7, 0.35, 'me'], west: [0.55, 0.02], east: [0.2, 0.98] };
const crowd = ['terminal', 'clawd', 'duck', 'cerberus', 'bit', 'ghost', 'fox', 'cat'];
const state = c => {
  const { x, y, alpha, tint, rot, rotAround, jump, bob, moving, sink, anchor, s, view, face } = c;
  return { x, y, alpha, tint, rot, rotAround, jump, bob, moving, sink, anchor, s, view, face, pose: { ...c.pose }, shape: { ...c.shape }, target: { ...c.target } };
};

let now = 0;
async function play({ who = 'hermes', screen = small, place = 'left', count = 1, cut = Infinity, remove = false, skin, reject = false, change, prepare, claim, slips, checkFloor = false, step = 32 }) {
  const [W, H, S] = screen, [a, b, up] = places[place], floor = H - 31, random = Math.random;
  Math.random = randomFrom(seedOf('delivery'));
  const ctx = document.createElement('canvas').getContext('2d');
  Object.assign(env, { ctx, S, W, H });
  const calls = { rects: 0, pictures: 0 }, peak = { rects: 0, pictures: 0 };
  const saved = [], parcels = [], positions = new Map(), boxes = new Map(), bursts = [];
  let clipped = false, path, painting = false, checked = 0;
  // The box pivots at the middle of its base. Its wings turn on their own inside save/restore.
  let x = 0, y = 0;
  ctx.translate = (dx, dy) => { x += dx; y += dy; };
  ctx.save = () => saved.push([ctx.globalAlpha, clipped, x, y]);
  ctx.restore = () => { assert.ok(saved.length); [ctx.globalAlpha, clipped, x, y] = saved.pop(); };
  ctx.beginPath = () => { path = null; };
  ctx.rect = (...box) => { path = box; };
  ctx.clip = () => { clipped ||= path?.join() === [0, 0, W, floor].join(); };
  function aboveFloor() {
    if (!checkFloor || !painting) return;
    assert.ok(clipped, `outside the floor clip at ${now - start} ms`);
    checked++;
  }
  ctx.fillRect = (...nums) => {
    assert.ok(nums.every(Number.isFinite) && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    if (ctx.fillStyle === '#27386D' && now - start > 7600) signed = true;
    if (nums[2] >= W && nums[3] >= floor && who === 'hermes') assert.ok(ctx.globalAlpha <= 1 / 3);
    if (painting && ctx.fillStyle === '#FD9E30' && ctx.globalAlpha > 0) bursts.push(now - start);
    aboveFloor(); calls.rects++;
  };
  ctx.drawImage = (image, ...nums) => {
    assert.ok(image.width && image.height && nums.every(Number.isFinite));
    if (painting && image.width === 26 && image.height === 23 && ctx.globalAlpha > 0) {
      parcels.push(now - start);
      positions.set(now - start, [x, y]);
      boxes.set(now - start, [...boxes.get(now - start) ?? [], [x, y]]);
    }
    aboveFloor(); calls.pictures++;
  };
  let frames = [], timers = [], over = false, error, hidden = false, signed = false;
  const late = [], lost = e => late.push(String(e)), strikes = [], lifted = new Set();
  now += 100000;
  const start = now;
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push([now + ms, cb]) });
  process.on('unhandledRejection', lost);
  try {
    props.clear(); fx.clear();
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: floor }, surfaces: [], occluders: [] }) });
    const window = { kind: 'edge', id: 'high', geom: () => ({ x1: 0, x2: W, y: Math.round(H * 0.24) }) };
    function stand(id, at, high) {
      const me = makeCompanion(designs[id], S);
      arrive(me, { ledge: high ? window : FLOOR, dx: at * W, rest: 'stand' }); snapShape(me);
      return me;
    }
    const me = stand(who, a, up === 'me'), foes = crowd.slice(0, count).map((id, i) => stand(id, i ? i / 9 : b, !i && up === 'foe'));
    if (skin) me.look = lookFor(me.design, skin);
    cast.splice(0, cast.length, me, ...foes);
    const all = [...cast], before = all.map(state);
    prepare?.(me, foes);
    const strike = foe => {
      strikes.push([foes.indexOf(foe), now - start]);
      if (who === 'hermes' && !change) assert.deepEqual(state(foe), before[foes.indexOf(foe) + 1]);
      return !reject;
    };
    strike.claim = claim;
    ability(me.design.fight.ultra).ultra(startRun(me), foes, strike, slips).then(() => { over = true; }, e => { error = e; over = true; });
    async function frame(ms) {
      now += ms;
      for (const [at, cb] of timers.splice(0)) if (now >= at) cb(); else timers.push([at, cb]);
      for (const cb of frames.splice(0)) cb(now);
      await setImmediate();
      for (const c of cast) morph(c, now);
      change?.(now - start, foes, me);
      calls.rects = calls.pictures = 0;
      if (who === 'hermes') for (const p of props) assert.equal(p.owner, me);
      painting = true; drawStage(now); painting = false;
      for (const c of cast) drawCompanion(c, now);
      painting = true; drawStageFront(now); painting = false; fx.draw(now);
      assert.equal(saved.length, 0);
      if (calls.rects > peak.rects) Object.assign(peak, calls);
      hidden ||= !me.alpha;
      for (const foe of foes) if (foe.y < before[all.indexOf(foe)].y - 10) lifted.add(foe);
    }
    while (!over && now - start < Math.min(cut, 15000)) await frame(Math.min(step, cut - (now - start)));
    const duration = now - start;
    if (Number.isFinite(cut)) {
      if (remove) { cast.shift(); clearProps(me); }
      startRun(me);
      await frame(16);
      assert.ok(error instanceof Cancelled, String(error));
    } else if (error) throw error;
    assert.ok(over);
    if (who === 'hermes') {
      assert.equal(props.size, 0);
      assert.deepEqual(state(me), before[0]);
      if (!change) assert.deepEqual(all.map(state), before);
      await frame(4000);
      assert.deepEqual([props.size, fx.count(), frames.length, late], [0, 0, 0, []]);
    }
    if (checkFloor) assert.ok(checked > 1000);
    return { duration, strikes, peak, hidden, lifted, signed, parcels, positions, boxes, bursts };
  } finally {
    useClock(null); Math.random = random; process.off('unhandledRejection', lost);
    cast.length = 0; props.clear(); fx.clear();
  }
}

for (const screen of [small, big]) for (const place of Object.keys(places)) {
  test(`${screen[0]} wide, ${place}: all deliveries at once and everyone back on their feet`, async () => {
    for (const count of [1, 3, 8]) {
      const { duration, strikes, hidden, lifted } = await play({ screen, count, place });
      assert.ok(hidden && duration >= 7000 && duration <= 11000);
      assert.equal(lifted.size, count);
      assert.ok(strikes[0][1] / duration > 0.60 && strikes[0][1] / duration < 0.73);
      assert.deepEqual(strikes, Array.from({ length: count }, (_, i) => [i, strikes[0][1]]));
    }
  });
}

test('the streaks, sandal, parcels and falling feathers stay above the dock', async () => {
  await play({ screen: big, count: 8, checkFloor: true });
});

test('a side view on the way in never returns at the end of the delivery', async () => {
  await play({ prepare(me) {
    setShape(me, 'side', 'side');
    snapShape(me);
    setShape(me, 'normal');
    assert.equal(me.view, 'side');
  } });
});

test('a cut never brings back a cheer that ended before the claim', async () => {
  for (const cut of [4600, 5700, 6550]) {
    const claimed = [];
    await play({ count: 3, cut, prepare(me, [, spectator]) {
      spectator.jump = 9;
      spectator.pose.armL = spectator.pose.armR = 'up';
    }, change(ms, [, spectator]) {
      if (ms > 200 && ms < 300) {
        spectator.jump = 0;
        spectator.pose.armL = spectator.pose.armR = 'side';
      }
      if (ms > 4400 && ms < cut && spectator.pose.armL !== 'side') assert.ok(claimed.includes(spectator));
    }, claim(foe) {
      assert.deepEqual([foe.jump, foe.rot, foe.pose.armL, foe.pose.armR], [0, 0, 'side', 'side']);
      claimed.push(foe);
    } });
    assert.equal(new Set(claimed).size, 3);
    assert.equal(claimed.length, 3);
    for (const foe of claimed) assert.deepEqual([foe.jump, foe.rot, foe.pose.armL, foe.pose.armR], [0, 0, 'side', 'side']);
  }
});

test('cut short, including removal before the next frame and both sides of each change', async () => {
  const edges = [280, 920, 960, 1400, 3100, 3300, 3450, 3560, 4030, 4850, 5310, 5390, 5830, 6000, 6410, 6860, 7490, 7800, 9050];
  const times = [...Array.from({ length: 60 }, (_, i) => Math.round(9200 * (i + 0.5) / 60)), ...edges.flatMap(t => [t - 1, t, t + 1])];
  for (const [i, cut] of times.entries()) {
    const { strikes } = await play({ count: 3, cut, remove: !!(i % 2), step: 97 });
    assert.equal(strikes.length, cut < 6410 ? 0 : 3, `at ${cut}`);
  }
});

test('the last turn goes straight into the fall and Hermes waves the parcel off', async () => {
  const fall = [], wave = new Set();
  await play({ step: 16, change(ms, [foe], me) {
    if (ms > 5820 && ms < 6180) {
      assert.equal(foe.jump, 0);
      fall.push(foe.y);
    }
    if (ms > 7000 && ms < 9100) wave.add(me.pose.armL);
  } });
  assert.ok(fall.length > 20 && fall.slice(1).every((y, i) => y > fall[i]));
  assert.ok(wave.size > 20);
});

test('a refused parcel rebounds without the fan of gold or a signed slip', async () => {
  for (const reject of [true, false]) {
    const { strikes, parcels, signed, bursts } = await play({ reject });
    assert.equal(strikes.length, 1);
    const at = strikes[0][1];
    assert.ok(parcels.includes(at - 32) && parcels.includes(at) && parcels.includes(at + 320));
    assert.deepEqual([bursts.includes(at), signed], [!reject, !reject]);
  }
});

test('the parcel bounces where the other god stood, without claiming or striking it', async () => {
  let asked = 0, contact, place;
  const { duration, parcels, positions, strikes, signed, bursts } = await play({
    step: 25,
    claim() { assert.fail('claimed'); },
    slips(foe, ms) {
      asked++;
      contact = ms;
      place = { x: foe.x, y: foe.y };
      foe.x -= 250;
      return place;
    },
    change(ms, [foe]) {
      if (place) assert.equal(foe.x, place.x - 250);
    },
  });
  assert.equal(asked, 1);
  assert.ok(contact >= 350 && contact <= 500);
  assert.ok(parcels.some(ms => ms < 4850) && parcels.some(ms => ms > 5200));
  assert.deepEqual(positions.get(4850), [place.x, place.y]);
  assert.ok(duration < 6050);
  assert.deepEqual([strikes, signed, bursts], [[], false, []]);
});

test('on a window the leap stays on screen and clear of the parcel and both wings', async () => {
  const attack = ability('express');
  // (Very large companions on a small screen need the room for their somersault even below half its height.)
  for (const [W, H, S, ...levels] of [[...small, 0.12, 0.24, 0.36, 0.48, 0.60], [...big, 0.12, 0.24, 0.36, 0.48, 0.60], [760, 480, 6, 0.50, 0.55]]) for (const level of levels) {
    // At the highest sill use a size that leaves room for the landing.
    const s = level === 0.12 && W === 760 ? 2 : S, w = W / s, h = H / s;
    for (const both of [false, true]) for (const side of [-1, 1]) {
      const said = `${W} wide, y=${level}, both=${both}, side=${side}`;
      const boxes = [], ctx = new BoundsContext();
      ctx.drawImage = (image, ...rect) => {
        if (image.width === 26 && image.height === 23 || image.width === 25 && image.height === 20) boxes.push(ctx.box(...rect));
      };
      const stage = makeStage({ s, w, h, canvas: { getContext: () => ctx },
        windows: [{ id: 'sill', x1: 0, x2: w, rise: h * (1 - level) - 6 }] });
      try {
        const me = stage.add(designs.hermes, both ? 'sill' : 'floor', w * (0.5 - side * 0.4));
        const foe = stage.add(designs[w < 130 ? 'ares' : 'zeus'], 'sill', w * (w < 130 ? 0.5 - side * 0.25 : 0.5)), run = startRun(foe);
        const kit = { span: (o, ledge) => ({ lo: 10 * s, hi: W - 10 * s, g: ledge.geom() }),
          crowded: () => false, face() {}, drop() { assert.fail(said); } };
        let gone, seen = 0;
        const job = stage.run(me, g => attack.ultra(g, [foe], () => assert.fail(said), (o, ms) => {
          const place = { x: o.x, y: o.y }, ways = attack.clear(me, o).filter(way => way.side === side);
          const way = findWay(o, me, place, ways, kit);
          assert.ok(way, said);
          gone = getAway(run, me, place, way, ms, kit);
          gone.catch(() => {});
          return place;
        }));
        await stage.play(7000, () => {
          if (boxes.length) {
            seen++;
            for (const cell of squares(foe, stage.now())) {
              const x = Math.round(cell / 10000), y = cell - x * 10000;
              assert.ok(y >= 0, `${said}: above the screen`);
              for (const [l, t, r, b] of boxes) assert.ok(x * s >= r || (x + 1) * s <= l || y * s >= b || (y + 1) * s <= t, said);
            }
            boxes.length = 0;
          }
        });
        await Promise.all([job, gone]);
        assert.deepEqual(stage.errors.map(String), [], said);
        assert.ok(seen > 40 && foe.anchor && (foe.x - W / 2) * side > 0, said);
      } finally { stage.done(); }
    }
  }
});

test('whoever gets away on the same window goes away from Hermes, not through him', async () => {
  const attack = ability('express'), [W, H, s] = big, w = W / s, h = H / s;
  for (const dir of [-1, 1]) {
    const stage = makeStage({ s, w, h, canvas: new LoggedCanvas(), windows: [{ id: 'sill', x1: 0, x2: w, rise: h * 0.7 - 6 }] });
    try {
      const me = stage.add(designs.hermes, 'sill', w * (0.5 - dir * 0.12)), foe = stage.add(designs.zeus, 'sill', w / 2), run = startRun(foe);
      const kit = { span: (o, ledge) => ({ lo: 10 * s, hi: W - 10 * s, g: ledge.geom() }), crowded: () => false, face() {}, drop: () => assert.fail('lost the window') };
      let gone, nearest = Infinity;
      const job = stage.run(me, g => attack.ultra(g, [foe], () => assert.fail('struck'), (o, ms) => {
        const place = { x: o.x, y: o.y }, ways = attack.clear(me, o), way = findWay(o, me, place, ways, kit);
        // (There is room on both sides.)
        for (const one of ways) assert.ok(findWay(o, me, place, [one], kit), `no room ${one.side}`);
        gone = getAway(run, me, place, way, ms, kit);
        return place;
      }));
      await stage.play(7000, () => { if (gone) nearest = Math.min(nearest, dir * (foe.x - me.x)); });
      await Promise.all([job, gone]);
      assert.deepEqual(stage.errors.map(String), []);
      assert.ok(dir * (foe.x - W / 2) > 0 && nearest > 20 * s, `${nearest} px beside him`);
    } finally { stage.done(); }
  }
});

test('picked up at impact, the recipient leaves the rebound and receipt where they landed', async () => {
  const normal = await play({});
  const hit = normal.strikes[0][1];
  const carried = await play({ change(ms, [foe]) {
    if (ms === hit) {
      startRun(foe);
      Object.assign(foe, { held: true, x: 70, y: 120 });
    }
  } });
  assert.ok(normal.positions.has(hit) && normal.positions.has(hit + 320));
  assert.deepEqual(carried.positions, normal.positions);
  assert.ok(carried.signed);
});

test('only an accepted delivery leaves a signature after the knockout', async () => {
  for (const reject of [false, true]) {
    const { signed } = await play({ reject, change(ms, [foe]) { if (ms > 7000) foe.alpha = 0; } });
    assert.equal(signed, !reject);
  }
});

test('a bystander leaving in midair', async () => {
  for (const at of [2400, 5300, 6180, 6900]) {
    let own;
    const { strikes } = await play({ count: 3, change(ms, [, foe]) {
      if (ms < at) return;
      if (!own) {
        startRun(foe);
        Object.assign(foe, { x: 118, y: 170, rot: 0.2, jump: 3, moving: false, tint: () => '#123456' });
        foe.pose.eyes = 'left'; own = state(foe);
      }
      assert.deepEqual(state(foe), own);
    } });
    assert.equal(strikes.length, 3);
  }
});

test('a parcel on its way to a bystander who is taken away flies off again', async () => {
  let at, x;
  const { boxes, strikes } = await play({ screen: big, count: 3, step: 16, change(ms, [, foe]) {
    if (ms < 6200 || at) return;
    at = ms; x = foe.x;
    startRun(foe);
    Object.assign(foe, { x: 118, y: 170 });
  } });
  assert.equal(strikes.length, 3);
  const own = ms => boxes.get(ms)?.find(([X]) => Math.abs(X - x) < 60);
  const [, before] = own(at - 16);
  let last = before;
  for (let ms = at; ms < at + 200; ms += 16) {
    const box = own(ms);
    assert.ok(box, `gone after ${ms - at} ms`);
    assert.ok(box[1] <= last + 1, `on down at ${ms}`);
    last = box[1];
  }
  assert.ok(last < before - 60 && !own(at + 320), 'up and away');
});

test('the herald changes colors, and can even have an empty round', async () => {
  await play({ count: 0 });
  for (const skin of Object.keys(designs.hermes.skins)) await play({ skin, step: 64 });
});

test('the parcel stops above the highest row, including crests, hats and ears', t => {
  let count = 0;
  for (const id of ids) {
    const design = designs[id], foe = makeCompanion(design, 4);
    Object.assign(foe, { y: 430, jump: 14, bob: 1 });
    const check = () => {
      foe.rig = rigOf(foe, now);
      const top = parcelTop(foe);
      assert.ok(Number.isFinite(top) && foe.rig.px.every(([, r]) => top <= 417 + r * foe.s), id);
      count++;
    };
    for (const head of Object.keys(OUTFITS.head)) for (const body of Object.keys(OUTFITS.body)) {
      foe.outfit = { head, body }; check();
    }
    foe.outfit = { head: 'none', body: 'none' };
    for (const skin of skinsFor(design)) {
      foe.look = lookFor(design, typeof skin === 'string' ? skin : skin.id ?? skin.key);
      check();
    }
  }
  t.diagnostic(`${count} looks`);
});

test('peak screen calls for the same cast and clock', async t => {
  for (const count of [1, 8]) for (const who of ['hermes', 'ares']) {
    const { peak } = await play({ who, count, screen: big, step: 16 });
    t.diagnostic(`${who} against ${count}: ${peak.rects} fillRect and ${peak.pictures} drawImage at peak`);
    if (who === 'hermes') assert.ok(peak.rects < 6000);
  }
});

test('the duel favors Hermes against an ordinary opponent', async () => {
  const world = await live(['hermes', 'bit']);
  try {
    const god = world.me('hermes'), other = world.me('bit');
    world.place('hermes', 'floor', 350); world.place('bit', 'floor', 910);
    await world.play(200);
    world.runtime.commands.runPair(god, other, (a, b) => {
      const random = Math.random;
      Math.random = () => 0.5;
      try { return duel(a, b); } finally { Math.random = random; }
    });
    await world.until(() => !!duelOn(), 2000);
    assert.equal(duelOn().favor?.god, god);
    assert.equal(duelOn().favor.winner, god);
  } finally { await world.close(); }
});

test('only a released recipient goes down, even in an evil duel', async () => {
  for (const evil of [null, 'hermes', 'zeus']) {
    const world = await live(['hermes', 'zeus'], { alive: !!evil, options: { gatherings: 'never' } });
    try {
      const me = world.me('hermes'), foe = world.me('zeus');
      world.place('hermes', 'floor', 520); world.place('zeus', 'floor', 970);
      await world.play(250);
      if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
      world.runtime.commands.startDuel(me, foe);
      await world.until(() => duelOn()?.endAt < Infinity);
      const D = duelOn(), f = D.f.get(foe);
      D.gods.tries = false;
      for (const fighter of D.f.values()) fighter.calm = true;
      await world.until(() => [...D.f.values()].every(o => !o.attack && !o.hurt && !o.heldBy && o.me.anchor && !o.me.moving), 9000);
      D.f.get(me).hp = 3; f.hp = 2; D.endAt = world.now;
      let lifted = false, sat = false, popped = false;
      await world.until(() => {
        if (D.ultra?.claimed.has(foe) && !D.ultra.struck.has(foe)) {
          lifted ||= !foe.anchor && foe.moving;
          assert.ok(!f.down && !foe.pose.sit && foe.alpha === 1 && foe.jump === 0);
        }
        sat ||= !!(f.down && foe.pose.sit && foe.anchor);
        popped ||= !!D.result && foe.alpha === 0;
        return D.result && !duelOn() && (evil !== 'zeus' || popped && !foe.evil && foe.alpha === 1);
      }, 45000);
      assert.deepEqual([lifted, D.ultra.struck.has(foe), sat, popped], [true, true, evil !== 'zeus', evil === 'zeus']);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});
