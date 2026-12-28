// Clawd's and Chromie's own moves: what they leave behind, the room at the ends of a window, the version for
// one alone, and being cut short. Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-clawd.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, WINDOW } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { can, ownTravel } from '../engine/catalog.js';
import { env, clockNow } from '../engine/core.js';
import { hooks } from '../engine/acts.js';
import { discoverLedges } from '../engine/world.js';
import { lookFor } from '../engine/skins.js';
import { sentOut } from '../engine/abilities/littlehelpers.js';
import { asking } from '../engine/abilities/mayi.js';
import { peekaboo } from '../engine/abilities/nobodyatall.js';
import { coat } from '../engine/abilities/paintover.js';
import { thinking, WORDS } from '../engine/abilities/noodling.js';

const MOVES = ['clawd', 'chrome'].flatMap(id => designs[id].moves.idle.map(key => [id, key]));
const mine = me => [...props].filter(p => p.owner === me).map(p => p.kind);
// Standing as it stands before anything has happened to it, with nothing of its own on the screen.
function asBefore(me, what) {
  const { eyes, legs, armL, armR, variant, glasses, swap } = me.pose;
  assert.deepEqual({ eyes, legs, armL, armR, variant, glasses, swap: swap ?? null, rot: me.rot, jump: me.jump, bob: me.bob, tint: me.tint ?? null, moving: me.moving, around: me.rotAround },
    { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', variant: null, glasses: false, swap: null, rot: 0, jump: 0, bob: 0, tint: null, moving: false, around: 'feet' }, what);
  assert.deepEqual(mine(me), [], `${what}: still there`);
  assert.ok(me.anchor, `${what}: it stands on nothing`);
}
const NARROW = { id: 'narrow', kind: 'edge', x1: 600, x2: 684, y: 300 };

// In the middle of a window, at both its ends and on one hardly wider than itself: it never stands past an end,
// it's back where it was, and nothing is left of it.
for (const [id, key] of MOVES) {
  test(`${id}: ${key} alone, wherever it stands`, async () => {
    const world = await live([id], { surfaces: [WINDOW, NARROW], seed: key });
    try {
      await world.play(500);
      const me = world.me(id);
      for (const [surface, x] of [['window', 800], ['window', 138], ['window', 1462], ['narrow', 642]]) {
        world.place(id, surface, x);
        await world.play(200);
        const q = me.anchor.ledge.geom();
        world.runtime.commands.run(me, g => ability(key).idle(g));
        await world.play(100);
        assert.ok(!me.idle);
        const ms = await world.until(() => {
          assert.ok(me.x - 4 * me.s >= q.x1 && me.x + 4 * me.s <= q.x2, `${key} at ${x} on the ${surface}: it's at ${me.x}`);
          const half = me.shape.bw * me.s / 2;
          assert.ok(half <= 8 * me.s || (me.x - half >= q.x1 && me.x + half <= q.x2), `${key} at ${x} on the ${surface}: ${me.shape.bw} wide`);
          return me.idle;
        }, 20000);
        assert.ok(ms > 3000 && ms < 16000, `${key} took ${ms} ms`);
        await world.play(200);
        asBefore(me, `${key} at ${x} on the ${surface}`);
        assert.ok(Math.abs(me.x - x) < 1, `${key}: from ${x} to ${me.x}`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
}

// Every word Clawd thinks, and the biggest thought.
test('Clawd thinks every word, and is itself again', async () => {
  const world = await live(['clawd'], { seed: 'words' });
  try {
    await world.play(500);
    const me = world.me('clawd');
    for (const [k, word] of WORDS.entries()) {
      world.place('clawd', 'window', k % 2 ? 138 : 1462);
      world.runtime.commands.run(me, g => thinking(g, { words: [word], big: k === 0 }));
      await world.play(100);
      await world.until(() => me.idle, 15000);
      asBefore(me, word[0]);
    }
    await world.play(9000);
    assert.equal(me.look, lookFor(me.design), 'the paint of the biggest thought is still on');
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('Clawd has its own color again when it is taken away while a thought makes it hot', async () => {
  const world = await live(['clawd'], { seed: 'hot' }), hot = WORDS.filter(([word]) => word === 'Simmering...');
  try {
    await world.play(500);
    const me = world.me('clawd');
    assert.equal(hot.length, 1);
    for (const after of [0, 700, 1400]) {
      world.place('clawd', 'window', 800);
      world.runtime.commands.run(me, g => thinking(g, { words: hot }));
      await world.until(() => me.tint, 9000);
      await world.play(after);
      assert.ok(me.tint, `${after} ms later it is still hot`);
      world.runtime.commands.run(me, async () => {});
      await world.play(100);
      assert.equal(me.tint, null, `after ${after} ms`);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The three scenes with a friend, played to the end and cut short at any moment by somebody who picks one of the
// two up: the friend has its own hat and eyes, stands on something, and nothing hangs in the air.
const SCENES = [['clawd', sentOut, 9000], ['clawd', asking, 9000], ['chrome', peekaboo, 11000]];
for (const [id, scene, long] of SCENES) {
  test(`${id}: ${scene.name} with a friend, to the end`, async () => {
    const world = await live([id, 'gopher'], { seed: scene.name });
    try {
      await world.play(500);
      const me = world.me(id), F = world.me('gopher');
      for (const [x, at] of [[800, 1100], [1462, 1100], [138, 520]]) {
        world.place(id, 'window', x); world.place('gopher', 'window', at);
        await world.play(200);
        assert.ok(hooks.playWith(me, [F], scene));
        await world.play(400);
        await world.until(() => me.idle && F.idle, 25000);
        await world.play(200);
        asBefore(me, scene.name); asBefore(F, `the friend of ${scene.name}`);
        assert.ok(Math.abs(me.x - F.x) >= (me.shapes.normal.bw + F.shapes.normal.bw) / 2 * me.s, `they stand in each other: ${me.x} and ${F.x}`);
        assert.equal(F.outfit.head, 'none');
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
  test(`${id}: ${scene.name}, cut short`, async () => {
    for (let ms = 700; ms < long + 2500; ms += 900) {
      const world = await live([id, 'gopher'], { seed: `${scene.name} ${ms}` });
      try {
        await world.play(500);
        const me = world.me(id), F = world.me('gopher'), taken = ms % 1800 < 900 ? 'gopher' : id;
        world.place(id, 'window', 800); world.place('gopher', 'window', 1100);
        await world.play(200);
        assert.ok(hooks.playWith(me, [F], scene));
        await world.play(ms);
        const drop = world.pickUp(taken);
        await world.play(600);
        drop();
        await world.until(() => me.idle && F.idle, 20000);
        await world.play(300);
        asBefore(me, `${scene.name}, ${taken} taken after ${ms} ms`); asBefore(F, `the friend, ${taken} taken after ${ms} ms`);
        assert.equal(F.outfit.head, 'none', `the friend keeps the hat (${ms} ms)`);
        assert.equal('restoreHead' in F, false);
        assert.equal(me.look, lookFor(me.design), `${id} is still drawn as somebody else (${ms} ms)`);
        assert.deepEqual(world.errors, []);
      } finally { await world.close(); }
    }
  });
}

test('the friend is brought beside Clawd, and set down there', async () => {
  const world = await live(['clawd', 'gopher'], { seed: 'brought' });
  try {
    await world.play(500);
    const me = world.me('clawd'), F = world.me('gopher');
    world.place('clawd', 'window', 700); world.place('gopher', 'window', 1080);
    let high = 0;
    world.runtime.on('frame', () => { if (F.moving) high = Math.max(high, 500 - F.y); });
    const show = world.runtime.showMe.run('clawd', 'littlehelpers');
    assert.ok(show);
    await world.play(500);
    await world.until(() => F.moving, 15000);
    await world.until(() => !F.moving, 5000);
    assert.ok(high >= 2 * me.s, `carried only ${high} over the ground`);
    assert.ok(F.x > me.x && F.x - me.x < 30 * me.s, `set down at ${F.x}, with Clawd at ${me.x}`);
    assert.equal(F.y, 500);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The host can put it on another window meanwhile: it stays there, and Clawd's helpers go home.
test('a friend that is put somewhere else while it is carried stays there', async () => {
  const world = await live(['clawd', 'gopher'], { surfaces: [WINDOW, NARROW], seed: 'brought' });
  try {
    await world.play(500);
    const me = world.me('clawd'), F = world.me('gopher');
    world.place('clawd', 'window', 700); world.place('gopher', 'window', 1080);
    assert.ok(world.runtime.showMe.run('clawd', 'littlehelpers'));
    await world.until(() => F.moving, 15000);
    await world.play(400);
    world.place('gopher', 'narrow', 642);
    await world.until(() => { assert.deepEqual([F.x, F.y, F.moving], [642, 300, false]); return me.idle && F.idle; }, 20000);
    asBefore(me, 'Clawd'); asBefore(F, 'the friend');
    assert.equal(F.anchor.ledge.id, 'narrow');
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// A skin chosen while it's nobody at all is the one it has afterwards.
test('Chromie takes off its disguise and wears the skin chosen meanwhile', async () => {
  const world = await live(['chrome'], { seed: 'skin' });
  try {
    await world.play(500);
    const me = world.me('chrome'), blue = lookFor(me.design, 'blue');
    world.runtime.commands.run(me, g => peekaboo([g]));
    await world.play(2500);
    assert.notEqual(me.look, lookFor(me.design));
    assert.equal(me.look.key, 'original');
    me.look = blue;
    await world.play(100);
    await world.until(() => me.idle, 15000);
    assert.equal(me.look, blue);
    // In the skin that wears the hat anyway it takes it off for the while, and has it again.
    const dark = me.look = lookFor(me.design, 'incognito');
    world.runtime.commands.run(me, g => peekaboo([g]));
    await world.play(700);
    assert.equal(me.look.wear, null);
    await world.until(() => me.idle, 15000);
    assert.equal(me.look, dark);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// A coat of paint that fades off under the disguise is gone when it takes that off.
test('Chromie does not come back with paint on that was gone long ago', async () => {
  const world = await live(['chrome'], { seed: 'paint' });
  try {
    await world.play(500);
    const me = world.me('chrome'), own = me.look, painted = coat(me, 'blue', 800);
    painted.progress = 1;
    world.runtime.commands.run(me, g => peekaboo([g]));
    let hidden = false;
    await world.until(() => { if (clockNow() >= painted.until) hidden ||= !me.look.coat && me.look !== own; return me.idle; }, 15000);
    assert.ok(hidden, 'the paint was gone while it was disguised');
    await world.play(500);
    assert.equal(me.look, own);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The picture Chromie guesses at stands on its window, inside its ends, or hangs over its head on the screen.
test('the picture that loads has room', async () => {
  const world = await live(['chrome'], { surfaces: [WINDOW, NARROW, { id: 'top', kind: 'edge', x1: 60, x2: 160, y: 90 }], seed: 'picture' });
  const translate = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')).translate;
  try {
    await world.play(500);
    const me = world.me('chrome');
    for (const [surface, x] of [['window', 138], ['window', 1462], ['narrow', 642], ['top', 110]]) {
      world.place('chrome', surface, x);
      const q = me.anchor.ledge.geom(), seen = [];
      world.runtime.commands.run(me, g => ability('guessload').idle(g));
      await world.until(() => mine(me).includes('loadingPicture'), 3000);
      await world.play(500);
      const frame = [...props].find(p => p.kind === 'loadingPicture');
      const proto = Object.getPrototypeOf(env.ctx);
      proto.translate = function (tx, ty) { seen.push([tx, ty]); };
      frame.drawFront(0);
      proto.translate = translate;
      const half = 15 * Math.round(env.S * 0.5), [tx, ty] = seen[0] || [];
      if (surface === 'window') assert.ok(ty === q.y && tx - half >= q.x1 && tx + half <= q.x2, `at ${x} on the window it stands at ${tx}, ${ty}`);
      else assert.ok(tx - half >= 0 && tx + half <= env.W && ty - 2 * half >= 0, `on the ${surface} one it hangs at ${tx}, ${ty}`);
      await world.until(() => me.idle, 15000);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// Their own way to travel is one of several.
test('Clawd and Chromie keep the general ways to travel beside their own', async () => {
  for (const [id, own] of [['clawd', 'todosteps'], ['chrome', 'skipstone']]) {
    const world = await live([id], { surfaces: [WINDOW, { id: 'high', kind: 'edge', x1: 900, x2: 1400, y: 200 }], seed: `ways ${id}` });
    try {
      await world.play(500);
      const me = world.me(id);
      assert.deepEqual(ownTravel(me.design), [own]);
      for (const way of [own, 'jetpack', 'hook', 'wormhole', 'skywindows', 'parachute']) assert.ok(can(me, way), `${id} can't use ${way}`);
      // Sent up there again and again, it goes its own way at times and at others one of theirs.
      const travel = ability(own).travel;
      let went = 0, trips = 0;
      ability(own).travel = (...a) => { went++; return travel(...a); };
      try {
        for (; trips < 14; trips++) {
          world.place(id, 'floor', 300);
          world.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high'), dx: 250, rest: 'stand' }, g));
          await world.play(100);
          await world.until(() => me.idle, 20000);
          assert.equal(me.anchor.ledge.id, 'high');
        }
      } finally { ability(own).travel = travel; }
      assert.ok(went > 0 && went < trips, `${own} on ${went} of ${trips} trips`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// The way itself: up, down, across and up to a window right under the top of the screen, and nothing is left in the air.
test('their own ways to travel arrive, on the screen all the time, and clear up behind them', async () => {
  for (const [id, own] of [['clawd', 'todosteps'], ['chrome', 'skipstone']]) {
    const world = await live([id], { surfaces: [WINDOW, { id: 'top', kind: 'edge', x1: 900, x2: 1400, y: 70 }, { id: 'side', kind: 'edge', x1: 20, x2: 120, y: 420 }], seed: `trips ${id}` });
    try {
      await world.play(500);
      const me = world.me(id);
      for (const [from, x, to, dx] of [['floor', 300, 'top', 250], ['top', 1300, 'floor', 60], ['window', 200, 'side', 50], ['side', 70, 'window', 1350], ['floor', 940, 'top', 40]]) {
        world.place(id, from, x);
        world.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === to), dx, rest: 'stand' }, g, own));
        await world.play(100);
        const ms = await world.until(() => {
          assert.ok(me.x > 0 && me.x < env.W && me.y - me.jump > 0, `${own} from ${from} to ${to}: at ${me.x}, ${me.y - me.jump}`);
          return me.idle;
        }, 15000);
        assert.ok(ms < 7000, `${own} from ${from} to ${to} took ${ms} ms`);
        assert.equal(me.anchor.ledge.id, to);
        assert.ok(Math.abs(me.anchor.dx - dx) < 1);
        await world.play(1200);
        asBefore(me, `${own} from ${from} to ${to}`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// The tab over a pest, and over another companion in a duel: gone when it's done, and gone when it's cut short.
test('Chromie closes the tab on a pest, and takes it along when it is picked up', async () => {
  for (const cut of [0, 400, 900, 1500, 1900, 2150]) {
    const world = await live(['chrome'], { seed: `tab ${cut}` });
    try {
      await world.play(500);
      const me = world.me('chrome');
      world.place('chrome', 'window', 700);
      const { spawnPest } = await import('../engine/pests.js');
      let mite = null;
      world.runtime.commands.run(me, async g => { mite = spawnPest(g, me.anchor, 'bug'); delete mite.rise; await ability('closetab').attack(g, mite); });
      if (cut) { await world.play(cut); const drop = world.pickUp('chrome'); await world.play(300); drop(); }
      await world.play(100);
      await world.until(() => me.idle, 15000);
      if (!cut) assert.equal(mite.alive, false);
      assert.ok(!props.has(mite));
      asBefore(me, `the tab, cut after ${cut} ms`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});
test('with the pest right beside it, Chromie hops back to the cross, but not past the end of the window', async () => {
  const { spawnPest } = await import('../engine/pests.js');
  for (const [x, dir] of [[WINDOW.x1 + 24, 1], [WINDOW.x2 - 24, -1]]) {
    const world = await live(['chrome'], { seed: `end ${dir}` });
    try {
      await world.play(500);
      const me = world.me('chrome');
      world.place('chrome', 'window', x);
      await world.play(100);
      let mite = null, least = 0;
      world.runtime.commands.run(me, async g => {
        mite = spawnPest(g, me.anchor, 'bug'); delete mite.rise;
        mite.x = x + dir * 30; mite.dx = mite.x - WINDOW.x1;
        await ability('closetab').attack(g, mite);
      });
      await world.until(() => { least = Math.min(least, (me.x - x) * dir); return me.idle; }, 15000);
      assert.equal(mite.alive, false);
      assert.ok(least >= -1, `it went ${-least} px past where it stood at the end`);
      assert.equal(me.anchor.ledge.id, 'window');
      asBefore(me, 'the tab at the end');
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});
test('a duel between Clawd and Chromie comes to an end', async () => {
  const world = await live(['clawd', 'chrome'], { seed: 'duel' });
  try {
    await world.play(500);
    world.place('clawd', 'window', 700); world.place('chrome', 'window', 900);
    world.runtime.commands.startDuel(world.me('clawd'), world.me('chrome'));
    await world.play(1000);
    await world.until(() => world.me('clawd').idle && world.me('chrome').idle, 180000);
    assert.ok(![...props].some(p => p.kind === 'shutTab'));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
