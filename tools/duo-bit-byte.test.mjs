import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { designs, ids, live } from './lib/live.mjs';
import { env, startRun, wait } from '../engine/core.js';
import { useClock } from '../engine/clock.js';
import { makeCompanion, cast, drawCompanion, arrive, snapShape } from '../engine/companion.js';
import { initWorld, FLOOR } from '../engine/world.js';
import { props, drawStage } from '../engine/stage.js';
import { loadAbilities, ability } from '../engine/abilities.js';
import { OUTFITS } from '../engine/outfits.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { togetherOnce } from '../engine/fights.js';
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
    const run = move.play(startRun(bit), startRun(byte), targets, o => {
      hits.push([o.design.id, now - 100000]);
      return takes(o);
    }).then(() => { over = true; });
    await check({ bit, byte, other, targets, hits, frame, tiles, colors, paint });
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
  assert.ok(!designs.byte.fight?.with?.bit);
});

for (const screen of screens) for (const side of [-1, 1]) {
  test(`the ninth bit, the rollover and the catch at the edge, ${screen[0]} wide, facing ${side}`, async () => {
    await play({ screen, side }, async ({ bit, byte, other, hits, frame, tiles, colors, paint }) => {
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
      assert.ok(bit.jump > screen[1]*.3);
      assert.equal(byte.pose.swap?.[7], 'W');
      await frame(3060);
      assert.equal(byte.pose.swap?.[7], 'o');
      await frame(4079);
      assert.equal(hits.length, 0);
      await frame(4080);
      assert.deepEqual(hits, [['ares', 4080]]);
      assert.equal(tiles[0][0], other.x);
      await frame(4680);
      const rising = other.jump;
      assert.ok(side*other.rot < Math.PI);
      await frame(4760);
      assert.ok(other.jump > screen[1]*.3 && Math.abs(other.rot - side*Math.PI) < .001);
      assert.deepEqual([bit.pose.eyes, byte.pose.eyes], ['up', 'up']);
      const peak = other.jump;
      await frame(4840);
      assert.ok(rising < peak && other.jump < peak && side*other.rot > Math.PI, 'keep turning through the top');
      await frame(5440);
      assert.equal(other.jump, 0);
      assert.equal(other.rot, 0);
      assert.ok(other.pose.sit && other.pose.eyes === 'closed');
      await frame(5550);
      assert.ok(other.jump > 0, 'bounce once on landing');
      for (let i = 0; i < 8; i++) {
        await frame(5846 + i*72);
        const lit = Array.from({ length: 8 }, (_, j) => !byte.pose.swap?.[j]);
        assert.equal(lit.filter(Boolean).length, i+1);
        assert.ok(lit[side > 0 ? 2 : 6], 'the nearest cell comes home first');
      }
      await frame(6500);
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
  await play({ watchers, takes: o => o.design.id !== 'ares' && o.design.id !== 'duck' }, async ({ targets, frame, hits }) => {
    const [, cat] = targets;
    await frame(3500);
    startRun(cat);
    cat.rot = .45;
    await frame(4080);
    await frame(4800);
    assert.deepEqual(hits.map(([id]) => id), ['ares', ...watchers]);
    for (const o of targets) {
      assert.equal(o.jump, 0);
      assert.equal(o.rot, o === cat ? .45 : 0);
    }
  });
  await play({}, async ({ other, frame }) => {
    await frame(4550);
    startRun(other);
    other.jump = 0;
    other.rot = 0;
    await frame(4900);
    assert.deepEqual([other.jump, other.rot], [0,0]);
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
async function duel({ who, at, reverse = false, window = false }, check) {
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
      await world.runtime.setOnScreen(who, false);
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
      assert.ok(D.result.ko && !D.bowed);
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
    await world.until(() => o.jump > 100, 1000);
    assert.equal(D.ultra.struck.size, 1);
    assert.ok(scene());
  });
});

for (const who of ['bit', 'byte', 'ares']) test('taking away ' + who + ' on every frame and at sixty offsets', async () => {
  for (let at = 0; at < 6800; at += 16) await duel({ who, at, reverse: at%32 === 0 });
  for (let i = 0; i < 60; i++) await duel({ who, at: 7 + i*112, reverse: i%2 === 0 });
});

for (const [fighter, helper] of [['bit', 'byte'], ['byte', 'bit']]) test(helper + ' opens the guard for the real shared finish', async () => {
  const storage = new Map([['gods.wins', '4']]);
  const world = await live(['ares', fighter, helper], { storage, options: { gatherings: 'never' } });
  try {
    const [god, winner, friend] = ['ares', fighter, helper].map(world.me);
    for (const [me, x] of [[god, 740], [winner, 930], [friend, 310]]) world.place(me.design.id, 'floor', x);
    await world.play(250);
    world.runtime.commands.startDuel(god, winner);
    await world.until(duelOn, 2000);
    const D = duelOn();
    D.favor.roll = .5;
    await world.until(() => Number.isFinite(D.endAt), 6000);
    for (const f of D.f.values()) f.hp = 3;
    D.endAt = world.now;
    await world.until(scene, 10000);
    assert.equal(D.help.me, friend);
    assert.ok(D.help.hit);
    await world.play(4750);
    assert.ok(scene() && D.ultra.struck.has(god) && god.jump > 100 && Math.cos(god.rot) < -.95,
      'the god took the blow before turning upside down');
    await world.play(1020);
    assert.ok(god.pose.sit && god.pose.eyes === 'closed' && god.jump === 0);
    await world.until(() => D.result && winner.idle, 20000);
    assert.deepEqual(world.errors.map(String), []);
    assert.equal(D.result.winner, winner);
    assert.ok(D.result.ko && !D.bowed);
    assert.deepEqual([...D.ultra.struck], [god]);
    assert.equal(storage.get('gods.wins'), '0');
  } finally { await world.close(); }
});
