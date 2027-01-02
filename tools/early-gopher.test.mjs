// Gopher's own moves with more of itself: the others stand on its surface, inside its ends, and are gone afterwards;
// with no room, or nobody about, each has a way of its own.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-gopher.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';

const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 640, y: 500 }, NARROW = { id: 'narrow', kind: 'edge', x1: 400, x2: 490, y: 500 };
const kinds = () => [...props].map(p => p.kind);
const others = () => [...props].filter(p => p.kind === 'gophers').flatMap(p => p.list.filter(f => f.on));
function clean(me) {
  assert.deepEqual(kinds(), []);
  for (const k of ['rot', 'jump', 'sink']) assert.equal(me[k], 0, `${k} is ${me[k]}`);
  assert.equal(me.alpha, 1); assert.ok(!me.moving);
  for (const k of ['armL', 'armR']) assert.equal(me.pose[k], 'side');
}
async function inWorld(ids, options, play) {
  const world = await live(ids, options);
  try { await world.play(1500); await play(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}
async function whole(world, name, look = () => {}) {
  const me = world.me('gopher');
  world.runtime.on('frame', () => look(me));
  world.runtime.commands.run(me, g => ability(name).idle(g));
  await world.play(300);
  return world.until(() => me.idle, 40000);
}

test('the others stand on its window, also near its ends, and it stays where it is', async () => {
  for (const x of [335, 470, 605]) await inWorld(['gopher'], { surfaces: [SHORT], seed: `more ${x}` }, async world => {
    world.place('gopher', 'short', x);
    const me = world.me('gopher'), at = me.x;
    for (const name of ['handalong', 'afteryou', 'lastminute']) {
      const seen = [], heaps = [];
      await whole(world, name, () => {
        for (const f of others()) if (f.up < 1 && f.c.s === me.s) { seen.push(f.c.x); assert.equal(f.c.y, SHORT.y); }
        for (const p of props) if (p.kind === 'laterpile') for (const it of p.list) if (it.up < 1) heaps.push(at + it.x * me.s);
      });
      assert.ok(seen.length, `${name} at ${x}: never another one of it`);
      assert.ok(Math.min(...seen) >= SHORT.x1 + 20 && Math.max(...seen) <= SHORT.x2 - 20, `${name} at ${x}: from ${Math.min(...seen)} to ${Math.max(...seen)}`);
      if (name === 'lastminute') assert.ok(heaps.length, 'the pile never stood on the ground');
      clean(me);
      assert.equal(me.x, at);
    }
  });
});

test('where there is room for one, nobody else stands there', async () => {
  await inWorld(['gopher'], { surfaces: [NARROW], seed: 'one' }, async world => {
    world.place('gopher', 'narrow', 445);
    for (const name of ['handalong', 'afteryou', 'lastminute']) {
      const seen = new Set();
      await whole(world, name, me => { for (const p of props) seen.add(p.kind); for (const f of others()) assert.ok(f.c.s < me.s, `${name}: another one at ${f.c.x}`); });
      assert.ok(seen.has({ handalong: 'carrot', afteryou: 'cakeplate', lastminute: 'laterpile' }[name]), `${name} had ${[...seen]}`);
      clean(world.me('gopher'));
    }
  });
});

test('the carrot gets to the friend as green, and both are free when one is picked up', async () => {
  for (const who of [null, 'gopher', 'clawd']) await inWorld(['gopher', 'clawd'], { seed: `carrot ${who}` }, async world => {
    world.place('gopher', 'window', 600); world.place('clawd', 'window', 760);
    const me = world.me('gopher'), F = world.me('clawd');
    world.runtime.commands.run(me, g => ability('handalong').idle(g));
    const carrot = () => [...props].find(p => p.kind === 'carrot');
    await world.until(() => carrot() && carrot().left < 12, 20000);
    if (who) {
      const drop = world.pickUp(who);
      await world.play(700);
      assert.deepEqual(kinds().filter(k => ['carrot', 'gophers', 'mound'].includes(k)), []);
      drop();
    } else {
      await world.until(() => carrot().left === 0 && Math.abs(carrot().x - F.x) < 12, 10000);
      assert.ok(carrot().y < F.y - 5 * F.s, 'the green is on its head');
    }
    await world.until(() => me.idle && F.idle && me.anchor && F.anchor, 20000);
    clean(me); assert.equal(F.rot, 0); assert.equal(F.jump, 0);
  });
});

test('the seesaw stands on what it leaves, inside its ends, and it lands where it was going', async () => {
  const HIGH = { id: 'high', kind: 'edge', x1: 1000, x2: 1300, y: 250 };
  for (const x of [325, 470, 615]) await inWorld(['gopher'], { surfaces: [SHORT, HIGH], seed: `seesaw ${x}` }, async world => {
    const me = world.me('gopher'), seen = [];
    world.place('gopher', 'high', 1150);
    const there = { ledge: me.anchor.ledge, dx: 150, rest: 'stand' };
    world.place('gopher', 'short', x);
    world.runtime.on('frame', () => { for (const f of others()) seen.push(f.c.x); });
    world.runtime.commands.run(me, g => travelTo(there, g, 'seesaw'));
    await world.until(() => kinds().includes('seesaw'), 3000);
    await world.until(() => me.idle, 20000);
    assert.ok(Math.min(...seen) >= SHORT.x1 && Math.max(...seen) <= SHORT.x2, `from ${Math.min(...seen)} to ${Math.max(...seen)}`);
    assert.equal(me.x, 1150); assert.equal(me.y, HIGH.y); clean(me);
  });
});

test('with no room for a seesaw it burrows, and it falls when the place it flies to is gone', async () => {
  await inWorld(['gopher'], { surfaces: [NARROW, WINDOW], seed: 'no seesaw' }, async world => {
    const me = world.me('gopher');
    world.place('gopher', 'window', 900);
    const there = { ledge: me.anchor.ledge, dx: 800, rest: 'stand' };
    world.place('gopher', 'narrow', 445);
    let saw = false;
    world.runtime.on('frame', () => { saw ||= kinds().includes('seesaw'); });
    world.runtime.commands.run(me, g => travelTo(there, g, 'seesaw'));
    await world.play(300);
    await world.until(() => me.idle, 20000);
    assert.ok(!saw); assert.equal(me.x, 900); clean(me);
  });
  await inWorld(['gopher'], { surfaces: [WINDOW, { id: 'high', kind: 'edge', x1: 1000, x2: 1300, y: 250 }], seed: 'gone' }, async world => {
    const me = world.me('gopher');
    world.place('gopher', 'high', 1150);
    const there = { ledge: me.anchor.ledge, dx: 150, rest: 'stand' };
    world.place('gopher', 'window', 500);
    world.runtime.commands.run(me, g => travelTo(there, g, 'seesaw'));
    await world.until(() => Math.abs(me.rot) > 1, 10000);
    world.screen.surfaces.pop();
    await world.until(() => me.idle && me.anchor, 20000);
    assert.notEqual(me.anchor.ledge.id, 'high'); clean(me);
  });
});
