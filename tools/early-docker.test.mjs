// Moby Dock's, Foxi's and Binny's own moves: what they put into the world goes again, nothing of theirs stands past the
// end of a short window, a way of going somewhere ends there or falls with its goal, and what needs a friend lets go of
// it and has a way of its own when nobody is there.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-docker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { env } from '../engine/core.js';
import { cast } from '../engine/companion.js';
import { turnedAbout } from '../engine/abilities/whaleparts.js';

const OURS = ['boxinbox', 'cargo', 'gull', 'sea', 'island', 'flag', 'paperhat', 'globe', 'fox', 'frost', 'fireRing', 'spark', 'paws', 'scarf', 'binthing', 'arrows', 'bin'];
const left = () => [...props].map(p => p.kind).filter(k => OURS.includes(k));
const upright = me => {
  assert.equal(me.rot, 0); assert.equal(me.jump, 0); assert.equal(me.alpha, 1); assert.equal(me.sink || 0, 0); assert.ok(!me.moving);
  assert.ok(!me.pose.variant, `it kept the look ${me.pose.variant}`); assert.ok(!me.pose.swap, 'it kept its other letters');
};
// A world for one test, closed whatever happens.
async function inWorld(ids, options, play) {
  const world = await live(ids, options);
  try { await world.play(1500); await play(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}
// It does its idle `name` once, to the end, while look() watches every frame.
async function whole(world, id, name, look = () => {}) {
  const me = world.me(id);
  let on = true;
  world.runtime.on('frame', () => { if (on) look(me); });
  world.runtime.commands.run(me, g => ability(name).idle(g));
  await world.play(300);
  await world.until(() => me.idle, 40000);
  on = false;
}

const ALONE = { docker: ['boxinbox', 'onemorebox', 'landahoy'], firefox: ['nightside', 'foxaway', 'foxscarf'], 'recycle-bin': ['forgood', 'bringsback', 'goodasnew'] };
const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 560, y: 600 };

for (const [id, names] of Object.entries(ALONE)) test(`${id} by itself: on the middle and at both ends of a short window, and nothing stays`, async () => {
  for (const x of [335, 430, 525]) await inWorld([id], { surfaces: [SHORT], seed: `${id} ${x}` }, async world => {
    world.place(id, 'short', x);
    for (const name of names) {
      const at = world.me(id).x, stood = [];
      let most = 0;
      await whole(world, id, name, me => {
        most = Math.max(most, left().length);
        // Whoever stands on the window with its feet: the fox, the dodo, the note, the captain.
        for (const p of props) if (['fox', 'binthing', 'gull'].includes(p.kind) && Math.abs(p.y - me.y) < 0.5) stood.push(p.x);
        if (me.anchor) stood.push(me.x);
      });
      assert.ok(most > 0, `${name} at ${x}: there was nothing to see`);
      assert.ok(Math.min(...stood) >= SHORT.x1 && Math.max(...stood) <= SHORT.x2, `${name} at ${x}: from ${Math.min(...stood)} to ${Math.max(...stood)}`);
      assert.deepEqual(left(), [], `${name} at ${x} left something`);
      upright(world.me(id));
      if (name !== 'forgood') assert.equal(world.me(id).x, at, `${name}: it isn't where it was`);
    }
  });
});

test('with no room at all beside it, each has a way of its own', async () => {
  for (const [id, names] of Object.entries(ALONE)) await inWorld([id], { surfaces: [{ id: 'narrow', kind: 'edge', x1: 400, x2: 480, y: 600 }], seed: `narrow ${id}` }, async world => {
    world.place(id, 'narrow', 440);
    for (const name of names) {
      let most = 0;
      await whole(world, id, name, () => { most = Math.max(most, left().length); });
      assert.ok(most > 0, `${name}: there was nothing to see`);
      assert.deepEqual(left(), []); upright(world.me(id)); assert.equal(world.me(id).x, 440);
    }
  });
});

// What each does with a friend, and what is there while they're in the middle of it.
const TOGETHER = [['docker', 'landahoy', 'sea'], ['firefox', 'foxscarf', 'scarf'], ['recycle-bin', 'goodasnew', 'arrows']];

test('a friend is taken along, and both are where they were', async () => {
  for (const [id, name, middle] of TOGETHER) await inWorld([id, 'clawd'], { seed: `friend ${name}` }, async world => {
    world.place(id, 'window', 600); world.place('clawd', 'window', 700);
    const me = world.me(id), F = world.me('clawd');
    let met = false;
    world.runtime.commands.run(me, g => ability(name).idle(g));
    await world.until(() => { met ||= left().includes(middle) && !F.idle; return met; }, 20000);
    await world.until(() => me.idle && F.idle, 40000);
    assert.deepEqual(left(), []); upright(me); upright(F);
    assert.equal(F.anchor?.ledge.id, 'window'); assert.equal(me.anchor?.ledge.id, 'window');
  });
});

test('there is fox enough for both, close together', async () => {
  await inWorld(['firefox', 'clawd'], { seed: 'close' }, async world => {
    world.place('firefox', 'window', 600); world.place('clawd', 'window', 840);
    const me = world.me('firefox'), F = world.me('clawd');
    let near = Infinity;
    world.runtime.commands.run(me, g => ability('foxscarf').idle(g));
    await world.play(100);
    await world.until(() => { if ([...props].some(p => p.kind === 'scarf')) near = Math.min(near, Math.abs(me.x - F.x)); return me.idle && F.idle; }, 40000);
    assert.ok(near < (F.shape.bw / 2 + 6) * F.s + 1, `${near} from its friend at the closest`);
  });
});

test('when one of the two is picked up in the middle of it, the other is free and upright', async () => {
  for (const [id, name, middle] of TOGETHER) for (const who of [id, 'clawd']) await inWorld([id, 'clawd'], { seed: `${name} ${who}` }, async world => {
    world.place(id, 'window', 600); world.place('clawd', 'window', 700);
    const me = world.me(id), F = world.me('clawd');
    world.runtime.commands.run(me, g => ability(name).idle(g));
    await world.until(() => left().includes(middle), 20000);
    await world.play(500);
    const drop = world.pickUp(who);
    await world.play(100);
    assert.deepEqual(left(), [], `${name}, ${who} picked up`);
    drop();
    await world.until(() => me.idle && F.idle && me.anchor && F.anchor && !me.moving && !F.moving, 20000);
    upright(me); upright(F);
  });
});

test('the friend keeps the crown for a while, and then it is gone', async () => {
  await inWorld(['recycle-bin', 'clawd'], { seed: 'crown' }, async world => {
    world.place('recycle-bin', 'window', 600); world.place('clawd', 'window', 700);
    const crowns = () => [...props].filter(p => p.kind === 'papercrown');
    world.runtime.commands.run(world.me('recycle-bin'), g => ability('goodasnew').idle(g));
    await world.until(() => crowns().length, 20000);
    assert.equal(crowns()[0].wearer, world.me('clawd'));
    await world.play(5000);
    assert.equal(crowns().length, 1);
    await world.play(6000);
    assert.equal(crowns().length, 0);
  });
});

test('a crown goes when its wearer leaves the screen, and does not come back with it', async () => {
  await inWorld(['recycle-bin', 'clawd'], { seed: 'crown' }, async world => {
    world.place('recycle-bin', 'window', 600); world.place('clawd', 'window', 700);
    const crowns = () => [...props].filter(p => p.kind === 'papercrown');
    world.runtime.commands.run(world.me('recycle-bin'), g => ability('goodasnew').idle(g));
    await world.until(() => crowns().length && world.me('recycle-bin').idle, 20000);
    assert.equal(crowns().length, 1);
    world.runtime.setOnScreen('clawd', false);
    await world.until(() => !cast.includes(world.me('clawd')), 2000);
    await world.play(100);
    world.runtime.setOnScreen('clawd', true);
    await world.until(() => cast.includes(world.me('clawd')), 2000);
    await world.play(100);
    assert.equal(crowns().length, 0);
  });
});

test('a friend that is put somewhere else on the trip stays there, and the sea goes', async () => {
  await inWorld(['docker', 'clawd'], { surfaces: [WINDOW, HIGH], seed: 'ashore' }, async world => {
    const me = world.me('docker'), F = world.me('clawd');
    for (const after of [200, 1200, 5000]) {
      world.place('docker', 'window', 600); world.place('clawd', 'window', 720);       // (near enough to hop on)
      world.runtime.commands.run(me, g => ability('landahoy').idle(g));
      await world.until(() => F.moving && !F.anchor, 9000);
      await world.play(after);
      world.place('clawd', 'high', 1100);
      await world.until(() => { assert.deepEqual([F.x, F.y, F.moving], [1100, HIGH.y, false]); return me.idle && F.idle; }, 20000);
      assert.equal(F.anchor.ledge.id, 'high'); upright(me); upright(F); assert.deepEqual(left(), []);
    }
  });
});

test('the captain plants its flag beside itself, also when the window is moved just before', async () => {
  // (Where the captain and the first square of the flag are, a moment after it was planted; and after how long that was.)
  const planted = async movedAt => {
    let out = null;
    await inWorld(['docker'], { surfaces: [{ ...WINDOW }], seed: 'flag' }, async world => {
      const me = world.me('docker'), of = kind => [...props].find(p => p.kind === kind), window = world.screen.surfaces[0];
      world.place('docker', 'window', 500);
      world.runtime.commands.run(me, g => ability('landahoy').idle(g));
      const from = world.now;
      if (movedAt) { await world.play(movedAt); assert.ok(!of('flag')); window.x1 += 200; window.x2 += 200; }
      await world.until(() => of('flag'), 20000);
      const after = world.now - from;
      await world.play(400);
      const { ctx } = env, squares = [];
      env.ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect(x) { squares.push(x); } };
      try { of('flag').draw(env.now); } finally { env.ctx = ctx; }
      out = { after, off: Math.min(...squares) - of('gull').x, s: me.s };
      await world.until(() => me.idle, 20000);
    });
    return out;
  };
  const still = await planted(0);
  for (const before of [100, 400]) {
    const { off } = await planted(still.after - before);
    assert.ok(Math.abs(off - still.off) < 2 * still.s, `moved ${before} ms before: the flag is ${Math.round(off)} from the captain, not ${Math.round(still.off)}`);
  }
});

test('the canvas for turned containers gets its size a few times, not for each of them', async () => {
  await inWorld(['docker'], { size: 8, seed: 'canvas' }, async world => {
    let canvas = null, times = 0;
    turnedAbout(0, 0, 10, 1, () => { canvas = env.ctx.canvas; });
    for (const side of ['width', 'height']) {
      let size = canvas[side];
      Object.defineProperty(canvas, side, { get: () => size, set(v) { size = v; times++; } });
    }
    world.place('docker', 'window', 800);
    let tower = false;
    await whole(world, 'docker', 'onemorebox', () => { tower ||= left().includes('gull'); });
    assert.ok(tower && times < 20, `${times} times`);
  });
});


const WAYS = [['docker', 'breach'], ['firefox', 'catchtheworld'], ['recycle-bin', 'throwsitself']];
const HIGH = { id: 'high', kind: 'edge', x1: 900, x2: 1300, y: 360 };

test('each way of going somewhere ends right there, up and down', async () => {
  for (const [id, way] of WAYS) await inWorld([id], { surfaces: [WINDOW, HIGH], seed: way }, async world => {
    const me = world.me(id);
    world.place(id, 'high', 1100);
    const up = { ledge: me.anchor.ledge, dx: 200, rest: 'stand' };
    world.place(id, 'window', 500);
    const down = { ledge: me.anchor.ledge, dx: me.x - WINDOW.x1, rest: 'stand' };
    for (const [spot, x, y] of [[up, 1100, HIGH.y], [down, 500, WINDOW.y]]) {
      let seen = 0;
      world.runtime.on('frame', () => { seen = Math.max(seen, left().length); });
      world.runtime.commands.run(me, g => travelTo(spot, g, way));
      await world.play(200);
      await world.until(() => me.idle, 15000);
      assert.ok(seen, `${way}: another way was taken`);
      assert.equal(me.x, x); assert.equal(me.y, y); upright(me); assert.deepEqual(left(), []);
    }
  });
});

test('its goal gone on the way there, it is whole again and falls onto what is below', async () => {
  for (const [id, way] of WAYS) for (const after of [300, 1500, 2600, 3600]) await inWorld([id], { surfaces: [WINDOW, HIGH], seed: `${way} ${after}` }, async world => {
    const me = world.me(id);
    world.place(id, 'high', 1100);
    const spot = { ledge: me.anchor.ledge, dx: 200, rest: 'stand' };
    world.place(id, 'window', 500);
    world.runtime.commands.run(me, g => travelTo(spot, g, way));
    await world.play(after);
    world.screen.surfaces = world.screen.surfaces.filter(s => s.id !== 'high');
    await world.until(() => me.idle && me.anchor && !me.moving, 15000);
    assert.notEqual(me.anchor.ledge.id, 'high'); upright(me); assert.deepEqual(left(), []);
  });
});
