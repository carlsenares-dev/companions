import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { designs, ids, live } from './lib/live.mjs';
import { feet, steps } from './lib/ultra-bystanders.mjs';
import { env, startRun, wait } from '../engine/core.js';
import { useClock } from '../engine/clock.js';
import { makeCompanion, cast, drawCompanion, arrive, snapShape } from '../engine/companion.js';
import { initWorld, FLOOR } from '../engine/world.js';
import { props, drawStage } from '../engine/stage.js';
import { loadAbilities, ability } from '../engine/abilities.js';
import { OUTFITS } from '../engine/outfits.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { togetherOnce, watch } from '../engine/fights.js';
import { goNear, hooks } from '../engine/acts.js';
import { duelOn, bigAttack } from '../engine/duel.js';
import { togetherOf } from '../engine/fight-help.js';
import { thingBehind } from '../engine/cover.js';

await loadAbilities(designs);
const scene = () => [...props].find(o => o.kind === 'overflow');
const screens = [[760, 480, 3], [1920, 1080, 5], [2560, 1440, 6]];

// The move alone, with the same clock for the actors and the stage. Record where
// the eight keys are painted so the test can see what actually hit the target.
async function play({ screen = screens[0], side = 1, foe = 'ares', watchers = [], takes = () => true } = {}, check) {
  const [W,H,S] = screen, ctx = document.createElement('canvas').getContext('2d');
  Object.assign(env, { W,H,S,ctx });
  let now = 100000, frames = [], over = false, calls = 0;
  useClock({ now: () => now, frame: cb => frames.push(cb) });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H-40, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
  const put = (id, x) => {
    const me = makeCompanion(designs[id], S);
    arrive(me, { ledge: FLOOR, dx: side > 0 ? x : W-x, rest: 'stand' });
    snapShape(me);
    return me;
  };
  const bit = put('bit', W*.35), byte = put('byte', W*.15), other = put(foe, W-15);
  const targets = [other, ...watchers.map((id,i) => put(id, W*(i+1)/9))], hits = [];
  cast.splice(0, cast.length, bit, byte, ...targets);
  const tiles = [], colors = new Set();
  ctx.translate = (x,y) => tiles.push([x,y]);
  ctx.fillRect = (...box) => {
    assert.ok(box.every(Number.isFinite) && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    if (box[2] >= W) assert.ok(ctx.globalAlpha <= 1/3, 'the desktop stays readable at every height');
    calls++;
    colors.add(ctx.fillStyle);
  };
  const paint = () => {
    tiles.length = calls = 0;
    colors.clear();
    drawStage(now);
    assert.ok(calls < 1500, 'too many rectangles in a frame');
  };
  const frame = async ms => {
    now = 100000 + ms;
    for (const cb of frames.splice(0)) cb(now);
    await setImmediate();
    paint();
  };
  try {
    for (const me of cast) drawCompanion(me, now);
    const move = togetherOf(byte, bit);
    assert.equal(move.owner, bit);
    assert.equal(move.stand, 'beside');
    const claims = [];
    const strike = o => {
      hits.push([o.design.id, now - 100000]);
      return takes(o);
    };
    strike.claim = o => claims.push([o.design.id, hits.length, o.y, o.moving]);
    const run = move.play(startRun(bit), startRun(byte), targets, strike).then(() => { over = true; });
    await check({ bit, byte, other, targets, hits, claims, frame, tiles, colors, paint });
    await frame(6800);
    assert.ok(over);
    await run;
    assert.equal(scene(), undefined);
    assert.equal(bit.jump, 0);
    assert.ok(!byte.pose.swap);
    assert.equal(other.jump, 0);
    assert.equal(other.rot, 0);
  } finally { cast.length = 0; props.clear(); useClock(null); }
}

test('the ability comes from Bit alone', () => {
  assert.equal(designs.bit.fight.with.byte, 'overflow');
  assert.ok(ability('overflow').together.play);
  assert.equal(ability('overflow').together.thrown, true);
  assert.ok(!designs.byte.fight?.with?.bit);
});

for (const screen of screens) for (const side of [-1, 1]) {
  test(`the ninth bit, the rollover and the catch at the edge, ${screen[0]} wide, facing ${side}`, async () => {
    await play({ screen, side }, async ({ bit, byte, other, hits, claims, frame, tiles, colors, paint }) => {
      const ground = other.y;
      assert.equal(scene().owner, bit);
      assert.equal(scene().aboveFloor, true);
      for (let n = 0; n <= 8; n++) {
        await frame(441 + n*180);
        for (let i = 0; i < 8; i++) assert.equal(byte.pose.swap?.[i], i < n ? undefined : 'o');
      }
      await frame(2140);
      assert.equal(tiles.length, 8);
      assert.equal(bit.jump, 0);
      const original = [...colors];
      bit.look = lookFor(bit.design, 'black');
      byte.look = lookFor(byte.design, 'chocolate');
      paint();
      assert.notDeepEqual([...colors], original);
      await frame(2630);
      assert.ok(ground - bit.y > screen[1]*.3 && !bit.jump && bit.moving && !bit.anchor);
      assert.equal(byte.pose.swap?.[7], 'W');
      await frame(3060);
      assert.equal(byte.pose.swap?.[7], 'o');
      await frame(4079);
      assert.equal(hits.length, 0);
      await frame(4080);
      assert.deepEqual(hits, [['ares', 4080]]);
      assert.equal(tiles[0][0], other.x);
      await frame(4680);
      const rising = ground - other.y;
      assert.ok(side*other.rot < Math.PI);
      await frame(4760);
      assert.ok(ground - other.y > screen[1]*.3 && Math.abs(other.rot - side*Math.PI) < .001);
      assert.ok(other.moving && !other.jump && !other.anchor);
      assert.deepEqual([bit.pose.eyes, byte.pose.eyes], ['up', 'up']);
      const peak = ground - other.y;
      await frame(4840);
      assert.ok(rising < peak && ground - other.y < peak && side*other.rot > Math.PI, 'keep turning through the top');
      await frame(5440);
      assert.equal(other.jump, 0);
      assert.equal(other.rot, 0);
      assert.ok(other.pose.sit && other.pose.eyes === 'closed');
      await frame(5550);
      assert.ok(other.y < ground, 'bounce once on landing');
      for (let i = 0; i < 8; i++) {
        await frame(5846 + i*72);
        const lit = Array.from({ length: 8 }, (_, j) => !byte.pose.swap?.[j]);
        assert.equal(lit.filter(Boolean).length, i+1);
        assert.ok(lit[side > 0 ? 2 : 6], 'the nearest cell comes home first');
      }
      await frame(6500);
      assert.equal(other.y, ground);
      assert.ok(!other.moving && other.anchor);
      assert.deepEqual(claims, [['ares', 0, ground, false]]);
      assert.deepEqual(hits, [['ares', 4080]]);
    });
  });
}

test('Bit lands where the window moved and every frame fits the paint budget with eight targets', async () => {
  const watchers = ['cat', 'duck', 'terminal', 'clawd', 'bee', 'zeus', 'hermes'];
  await play({ screen: screens[2], watchers }, async ({ bit, byte, other, frame }) => {
    const dx = bit.x - byte.x;
    for (let ms = 16; ms < 6800; ms += 16) {
      if (ms === 2656) for (const o of [byte, other]) { o.y -= 200; o.x -= 100; }
      await frame(ms);
      if (ms === 3408) {
        assert.equal(bit.y, byte.y);
        assert.equal(bit.x, byte.x+dx);
        assert.equal(bit.jump, 0);
      }
    }
  });
});

test('one strike each, including a lost watcher, no control over anyone else’s run', async () => {
  const watchers = ['cat', 'duck', 'terminal', 'clawd', 'bee', 'zeus', 'hermes'];
  await play({ watchers, takes: o => o.design.id !== 'ares' && o.design.id !== 'duck' }, async ({ targets, frame, hits, colors }) => {
    const [, cat] = targets;
    await frame(3500);
    startRun(cat);
    cat.rot = .45;
    await frame(4080);
    for (const t of [4200, 4800, 5600]) {
      await frame(t);
      assert.equal(colors.size, 0, 'no impact, wheel or stars on a refused target');
    }
    assert.deepEqual(hits.map(([id]) => id), ['ares', ...watchers]);
    for (const o of targets) {
      assert.equal(o.jump, 0);
      assert.equal(o.rot, o === cat ? .45 : 0);
    }
  });
  await play({}, async ({ other, frame }) => {
    await frame(4550);
    startRun(other);
    other.y = 123;
    other.jump = 0;
    other.rot = 0;
    await frame(4900);
    assert.deepEqual([other.y, other.jump, other.rot], [123,0,0]);
  });
});

test('the bottom cell meets the top of every outfit, and a wide body stays in front', async t => {
  let checked = 0;
  for (const foe of ids) await play({ foe }, async ({ other, frame, paint, tiles }) => {
    await frame(4080);
    const outfits = Object.keys(OUTFITS.head).flatMap(head => Object.keys(OUTFITS.body).map(body => ({ head, body })));
    const looks = skinsFor(other.design).map(s => lookFor(other.design, typeof s === 'string' ? s : s.id ?? s.key));
    const own = { outfit: other.outfit, look: other.look };
    for (const item of [...outfits.map(outfit => ({ outfit })), ...looks.map(look => ({ look }))]) {
      Object.assign(other, own, item);
      drawCompanion(other, 104080);
      paint();
      const [[x,y], , [left]] = tiles;
      const bottom = y + Math.abs(left-x) * .335;
      const top = other.y + Math.min(...other.rig.px.map(([,r]) => r)) * other.s;
      assert.ok(Math.abs(bottom-top) < 3*other.s, `${foe} in ${other.outfit.head}: cell at ${bottom}, top at ${top}`);
      assert.equal(other.alpha, 1);
      checked++;
    }
  });
  t.diagnostic(`${checked} outfits and skins`);
});

// Real duel recovery. Skip straight to the cut on the pretend clock, then let
// the runtime draw the pose before taking one of the three off the screen.
async function duel({ who, at, reverse = false, window = false, cut }, check) {
  const pair = reverse ? ['byte','bit'] : ['bit','byte'];
  const ledge = { id: 'shelf', ownerId: 'desk', kind: 'edge', x1: 400, x2: 1000, y: 460 };
  const occluders = window ? [{ id: 'desk', l: 396, r: 1004, t: 460, b: 680, z: 2 }] : [];
  const world = await live([...pair, 'ares'], { surfaces: [ledge], layered: window, occluders, options: { gatherings: 'never' } });
  try {
    const [a,b,o] = [...pair, 'ares'].map(world.me);
    const place = window ? 'shelf' : 'floor';
    for (const [me,x] of [[a,690],[b,490],[o,870]]) world.place(me.design.id, place, reverse ? 1400-x : x);
    const { commands } = world.runtime;
    let done = false;
    commands.run(b, async gB => {
      commands.runPair(a, o, async (g, gO) => {
        try { await togetherOnce(g, gB, gO); } finally { done = true; }
      });
      while (!done) await wait(16, gB);
    });
    await world.until(scene, 2000);
    const D = duelOn();
    assert.ok([a,b,o].every(me => bigAttack().includes(me)));
    if (who) {
      if (at) await world.frame(at);
      await world.frame(0);
      if (cut) await cut(world, world.me(who));
      else await world.runtime.setOnScreen(who, false);
    } else await check(world, D, o);
    await world.until(() => done, 13000);
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(!scene());
    assert.ok(!world.me('byte').pose.swap, 'no partial count left on Byte, even off screen');
    for (const me of world.runtime.inspect.cast) {
      assert.equal(me.alpha, 1);
      assert.equal(me.rot, 0, `${me.design.id} after ${who} left at ${at}`);
      assert.ok(!me.pose.swap);
    }
    if (!who) {
      assert.equal(D.result.winner, a);
      assert.ok(D.result.assisted && !D.bowed && D.f.get(o).down);
    }
  } finally { await world.close(); }
}

for (const reverse of [false, true]) test('both orders on a short window, Byte leads: ' + reverse, async () => {
  await duel({ reverse, window: true }, async (world, D, o) => {
    world.screen.attacksInFront = !reverse;
    world.screen.occluders.push({ id: 'above', l: 440, r: 970, t: 60, b: 310, z: 3 });
    await world.play(1200);
    assert.equal(thingBehind(scene()).includes('above'), reverse);
    for (const me of bigAttack()) assert.equal(me.behind.includes('above'), reverse);
    await world.until(() => D.ultra.struck.has(o), 5000);
    await world.until(() => o.y < 360, 1000);
    assert.equal(D.ultra.struck.size, 1);
    assert.ok(scene());
  });
});

for (const who of ['bit', 'byte', 'ares']) test('taking away ' + who + ' on every frame and at sixty offsets', async () => {
  for (let at = 0; at < 6800; at += 16) await duel({ who, at, reverse: at%32 === 0 });
  for (let i = 0; i < 60; i++) await duel({ who, at: 7 + i*112, reverse: i%2 === 0 });
});

const cuts = {
  hand(world, me) { return world.pickUp(me.design.id); },
  click(world, me) {
    const { l, r, t, b } = me.bbox, at = { x: (l+r)/2, y: (t+b)/2, pointerId: 1 };
    assert.equal(world.send({ type: 'down', ...at }), me.design.id);
    world.send({ type: 'up', ...at });
  },
  run(world, me) { world.runtime.commands.run(me, async () => {}); },
};
for (const who of ['bit', 'byte', 'ares']) for (const [how, interrupt] of Object.entries(cuts)) {
  test(`${who} comes down from the last visible frame after a ${how}`, async () => {
    let high = 0;
    for (let i = 0; i < 30; i++) {
      const at = 80 + i*224;
      await duel({ who, at, reverse: !!(i%2), async cut(world, me) {
        const all = world.runtime.inspect.cast, gen = me.gen;
        high = Math.max(high, 880 - feet(me));
        const jumps = [];
        steps(world, all, (o, distance) => {
          if (distance > 32) jumps.push([at, o.design.id, Math.round(distance)]);
        });
        const release = interrupt(world, me);
        if (release) {
          await world.until(() => me.held, 500);
          await world.play(300);
          release();
        }
        await world.until(() => !scene() && all.every(o => o.idle), 13000);
        assert.notEqual(me.gen, gen);
        assert.deepEqual(jumps, []);
        for (const o of all) assert.ok(o.anchor && !o.moving && !o.jump && !o.sink && o.s === 4);
      } });
    }
    assert.ok(high > (who === 'byte' ? 8 : 300), 'caught in midair');
  });
}

test('a tumble keeps other games out and a Show me starts with a fall', async () => {
  await duel({ who: 'ares', at: 4512, async cut(world, me) {
    assert.ok(me.moving && feet(me) < 600);
    assert.equal(hooks.takeAlong(world.me('byte'), [me], async () => {}), false);
    const jumps = [];
    const stop = steps(world, [me], (_, distance) => { if (distance > 32) jumps.push(distance); });
    // goNear can leave the landing spot again before the next drawn frame.
    let answer, landed;
    world.runtime.showMe.play('ares', 'near', { step(g) {
      stop();
      landed = [g.me.anchor?.ledge.id, feet(g.me)];
      return goNear(g);
    } }).then(result => { answer = result; });
    await world.until(() => landed || answer, 5000);
    assert.deepEqual(landed, ['floor', 880]);
    assert.ok(!scene());
    assert.deepEqual(jumps, []);
    await world.until(() => answer && me.idle, 20000);
    assert.ok(answer.played);
  } });
});

// `evil`: who of them is.
async function finish(fighter, helper, { evil = null, spectator = false } = {}) {
  const storage = new Map([['gods.wins', '4']]);
  const world = await live(['ares', fighter, helper, ...(spectator ? ['cat'] : [])], { storage, alive: !!evil, options: { gatherings: 'never' } });
  try {
    const [god, winner, friend] = ['ares', fighter, helper].map(world.me);
    if (spectator) world.place('cat', 'floor', 1380);
    for (const [me, x] of [[god, 740], [winner, 930], [friend, 310]]) world.place(me.design.id, 'floor', x);
    await world.play(250);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set(), calmDown() {} };
    world.runtime.commands.startDuel(god, winner);
    await world.until(duelOn, 2000);
    const D = duelOn();
    D.favor.pair = 'hits';
    await world.until(() => Number.isFinite(D.endAt), 6000);
    const random = Math.random;
    if (spectator) {
      world.runtime.commands.run(world.me('cat'), g => watch(g, D));
      // Include everyone watching in the choice at the start of unleash.
      Math.random = () => !D.ultra && D.f.get(winner).doing === 'attacks together' ? 0 : random();
    }
    for (const f of D.f.values()) f.hp = 3;
    D.endAt = world.now;
    await world.until(scene, 10000);
    Math.random = random;
    assert.equal(D.help.me, friend);
    assert.ok(D.help.hit);
    await world.play(4750);
    assert.ok(scene() && D.ultra.struck.has(god) && god.y < winner.y - 100 && Math.cos(god.rot) < -.95,
      'the god took the blow before turning upside down');
    await world.play(1020);
    assert.equal(!!god.pose.sit, !evil);
    assert.ok(god.pose.eyes === 'closed' && god.jump === 0);
    if (evil) {
      let sits = 0, seated = false;
      await world.until(() => {
        if (god.pose.sit && !seated) sits++;
        seated = god.pose.sit;
        return god.alpha === 0;
      }, 6000);
      assert.equal(sits, 1);
      await world.until(() => D.result && !god.evil && god.alpha === 1, 12000);
    } else {
      await world.until(() => {
        if (!D.result) assert.ok(god.pose.sit && !god.jump, 'stays seated until helped up');
        if (!D.result && !D.ultra.on) assert.equal(god.tint?.('#336699') ?? '#336699', '#336699', 'no second hit flash during the cheers');
        return D.result && winner.idle;
      }, 20000);
    }
    assert.deepEqual(world.errors.map(String), []);
    assert.equal(D.result.winner, winner);
    assert.ok(D.result.assisted && (evil ? !D.met && !!D.result.ko === (evil === 'ares') : D.met) && !D.bowed);
    assert.deepEqual([...D.ultra.struck].map(o => o.design.id), spectator ? ['ares', 'cat'] : ['ares']);
    if (spectator) {
      const cat = world.me('cat');
      await world.until(() => cat.idle, 10000);
      assert.ok(cat.anchor && cat.alpha === 1 && !cat.tint);
      assert.deepEqual(world.errors.map(String), []);
    }
    assert.equal(storage.get('gods.wins'), '0');
  } finally { await world.close(); }
}

test('Byte opens the guard for the real shared finish', () => finish('bit', 'byte'));
test('Bit opens the guard for the real shared finish', () => finish('byte', 'bit'));
test('the pair against an evil opponent makes it sit once before it pops', () => finish('bit', 'byte', { evil: 'ares' }));
test('an evil one of the pair makes the opponent sit once before it pops', async () => {
  await finish('bit', 'byte', { evil: 'bit' });
  await finish('byte', 'bit', { evil: 'byte' });
});
test('a spectator struck by a flying zero recovers outside the two fighter runs', () => finish('bit', 'byte', { spectator: true }));
