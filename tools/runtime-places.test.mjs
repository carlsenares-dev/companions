// Changes of place in the running world, including a trip off the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { arrive, bodyHere, fitsHere, heightOf } from '../engine/companion.js';
import { chairBreak, sleep } from '../engine/acts.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { tapGlass } from '../engine/abilities/assist.js';
import { calls } from '../engine/pointer.js';
import { chase } from '../engine/pointer-moves.js';
import { play } from '../engine/pointer-play.js';
import { takesClick } from '../engine/clickable.js';

const covers = (region, p) => region.parts.some(b => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height);
for (const side of [-1, 1]) test(`pointer play stays on its side (${side}) with the nearest place taken`, async () => {
  const world = await live(['clawd', 'duck'], { height: 800, surfaces: [], size: 5 });
  try {
    const { runtime } = world, me = world.me('clawd'), p = { x: 500, y: 778, pointerId: 1 };
    await world.until(() => runtime.inspect.cast.every(o => o.idle));
    runtime.setCompanion('clawd', { does: { pointer: true } });
    world.place('clawd', 'floor', p.x + side * 120);
    world.place('duck', 'floor', p.x + side * 56);
    world.send({ type: 'move', ...p });
    await world.play(1600);
    assert.ok(calls(me));
    let regions, frames = 0;
    runtime.on('hitRegions', list => { regions = list; });
    runtime.commands.run(me, g => play(g));
    do {
      await world.frame();
      assert.ok((me.x - p.x) * side > 0);
      assert.ok(!takesClick(me.hit, p.x, p.y), `takes a click at x = ${me.x}`);
      assert.ok(!regions.some(r => covers(r, p)));
    } while (!me.idle && ++frames < 800);
    assert.ok(me.idle && frames > 20);
    assert.equal(world.send({ type: 'down', ...p }), false);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('with room above its head it can still go directly under the pointer', () => restingOnFloor(async (world, me, runtime) => {
  const p = { x: me.x + 120, y: me.y - 150, pointerId: 1 };
  world.send({ type: 'move', ...p });
  runtime.commands.run(me, g => play(g));
  await world.until(() => {
    assert.ok(!takesClick(me.hit, p.x, p.y));
    return me.x === p.x && me.jump > 0;
  }, 6000);
}));

test('a small move of the pointer can close the path before the next aim', () => restingOnFloor(async (world, me, runtime) => {
  const p = { x: me.x + 120, y: me.y - 10, pointerId: 1 };
  world.send({ type: 'move', ...p });
  runtime.commands.run(me, g => chase(g));
  await world.until(() => me.x > 815);
  p.x -= 20;
  world.send({ type: 'move', ...p });
  await world.until(() => {
    assert.ok(!takesClick(me.hit, p.x, p.y));
    return me.idle;
  });
  assert.ok(me.x < p.x - 40);
}));

test('a pointer moving into a play keeps its click', () => restingOnFloor(async (world, me, runtime) => {
  const p = { x: me.x + 120, y: me.y - 10, pointerId: 1 };
  world.send({ type: 'move', ...p });
  runtime.commands.run(me, g => play(g));
  await world.until(() => me.moving);
  let regions;
  runtime.on('hitRegions', list => { regions = list; });
  p.x = me.x;
  world.send({ type: 'move', ...p });
  await world.frame();
  assert.ok(takesClick(me.hit, p.x, p.y));
  assert.ok(!regions.some(r => covers(r, p)));
  assert.equal(world.send({ type: 'down', ...p }), false);
}));

for (const end of ['wake', 'interrupted', 'no room for a cap']) test(`a hat chosen during a nap is kept after another change and reload (${end})`, async () => {
  const storage = new Map(), tight = end === 'no room for a cap';
  const world = await live(['clawd'], { storage, size: 5, surfaces: [{ id: 'line', kind: 'edge', x1: 100, x2: 900, y: 400, room: 55 }] });
  try {
    const me = world.me('clawd'), { runtime } = world;
    await world.until(() => me.idle);
    world.place('clawd', tight ? 'line' : 'floor', 500);
    let awake = false;
    runtime.commands.run(me, g => sleep(g, () => awake, { bed: false, minMs: 0 }));
    await world.until(() => tight ? me.pose.eyes === 'closed' : me.sleeping);
    runtime.setCompanion('clawd', { outfit: { head: 'crown' } });
    await world.until(() => me.sleeping);
    assert.equal(me.outfit.head, tight ? 'crown' : 'nightcap');
    if (end === 'interrupted') runtime.commands.run(me, async () => {});
    else awake = true;
    await world.until(() => me.idle);
    assert.equal(me.outfit.head, 'crown');
    runtime.setCompanion('clawd', { size: 1 });
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
  const again = await live(['clawd'], { storage });
  try { assert.equal(again.me('clawd').outfit.head, 'crown'); } finally { await again.close(); }
});

for (const interrupt of [false, true]) test(`an individual resize survives a glass tap with Alive off (interrupt = ${interrupt})`, async () => {
  const world = await live(['clippy'], { size: 5, surfaces: [] });
  try {
    const me = world.me('clippy'), { runtime } = world;
    await world.until(() => me.idle);
    runtime.commands.run(me, tapGlass);
    await world.until(() => me.s === 6);
    runtime.setCompanion('clippy', { size: 2 });
    const sizes = [];
    runtime.on('draw', () => sizes.push(me.s));
    await world.play(200);
    if (interrupt) runtime.commands.run(me, async () => {});
    await world.until(() => me.idle);
    assert.equal(me.s, 7);
    await world.frame();
    assert.deepEqual([...new Set(sizes)], [7]);
    assert.equal(runtime.getCompanion('clippy').size, 2);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

async function restingOnFloor(check) {
  const world = await live(['clawd'], { surfaces: [], size: 5 });
  try {
    const me = world.me('clawd');
    await world.until(() => me.idle);
    world.place('clawd', 'floor', 800);
    await world.frame();
    await check(world, me, world.runtime);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
}
const inBed = g => sleep(g, () => false, { bed: true });

for (const kind of ['bed', 'chair']) test(`a new design cannot inherit the old one's ${kind}`, () => restingOnFloor(async (world, me, runtime) => {
  runtime.commands.run(me, kind === 'bed' ? inBed : chairBreak);
  await world.until(() => me.anchor?.ledge.kind === kind && (kind === 'chair' || me.sleeping));
  assert.ok(runtime.inspect.props.has(me[kind]));
  await runtime.replaceDesign('clawd', designs.duck);
  const duck = world.me('clawd');
  assert.notEqual(duck, me);
  await world.until(() => duck.idle);
  assert.equal(duck.anchor.ledge, FLOOR);
  world.screen.height += 200;
  await world.play(1000);
  assert.equal(duck.anchor.ledge, FLOOR);
  assert.equal(duck.y, world.screen.height - 20);
}));

test('a bed outside a smaller viewport releases its sleeper even without input', () => restingOnFloor(async (world, me, runtime) => {
  runtime.commands.run(me, inBed);
  await world.until(() => me.sleeping && me.bed);
  Object.assign(world.screen, { width: 300, height: 360 });
  await world.play(6000, 1000);
  assert.ok(!me.sleeping && !me.bed && me.anchor?.ledge === FLOOR);
  assert.ok(me.x > 0 && me.x < 300 && me.y === 340);
}));

test('a single key between one-second frames wakes a sleeper', () => restingOnFloor(async (world, me, runtime) => {
  runtime.commands.run(me, g => sleep(g, () => runtime.inspect.state.wakeUp(me), { bed: true, minMs: 0 }));
  await world.until(() => me.sleeping && me.bed);
  world.send({ type: 'key' });
  await world.frame(1000);
  assert.ok(!me.sleeping);
  assert.ok(!me.wakeRequest);
}));

for (const state of ['resting', 'sleeping', 'Still']) test(`a ${state} companion follows the end, size and rules of a changing seat`, async () => {
  const world = await live(['clawd'], { size: 5, alive: state === 'Still',
    surfaces: [{ id: 'seat', kind: 'edge', x1: 200, x2: 680, y: 400, at: 'x2', s: 5 }] });
  try {
    const me = world.me('clawd'), { runtime } = world;
    if (state === 'Still') runtime.setCompanion('clawd', { activity: 'still' });
    await world.until(() => me.idle);
    const ledge = discoverLedges().find(l => l.id === 'seat');
    arrive(me, { ledge, dx: 435, rest: 'sit' });
    if (state === 'sleeping') {
      runtime.commands.run(me, g => sleep(g, () => false, { bed: false }));
      await world.until(() => me.sleeping);
    }
    await world.frame();
    assert.ok(me.pose.sit && me.x === 635);
    const seat = world.screen.surfaces[0], gen = me.gen;
    Object.assign(seat, { x2: 800, s: 2, room: state === 'sleeping' ? 20 : 14, sit: false });
    discoverLedges();
    assert.ok(!fitsHere(me, ledge), 'its old size does not fit the new room');
    await world.play(900);
    assert.deepEqual([me.x, me.s, me.anchor.dx, me.anchor.rest, me.pose.sit], [782, 2, 582, 'stand', false]);
    assert.ok(fitsHere(me, ledge) && heightOf(me) <= seat.room);
    assert.equal(me.sleeping, state === 'sleeping');
    seat.x2 = 600;
    await world.frame();
    assert.equal(me.x, 582);
    assert.equal(me.gen, gen);
    seat.room = 10;
    await world.until(() => !me.sleeping && me.anchor?.ledge === FLOOR, 20000);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('Still steps back into view on the same floor and stays there', async () => {
  const world = await live(['clawd'], { width: 300, size: 2, alive: true, surfaces: [] });
  try {
    const me = world.me('clawd'), { runtime } = world;
    runtime.setCompanion('clawd', { activity: 'still' });
    await world.until(() => me.idle);
    world.place('clawd', 'floor', 25);
    const gen = me.gen;
    runtime.setOptions({ size: 8 });
    await world.play(26000, 50);
    assert.ok(me.idle && me.anchor.ledge === FLOOR && bodyHere(me).l >= 0);
    assert.equal(me.gen, gen + 1);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a hopper making no progress stays on this screen', async () => {
  const world = await live(['clippy'], { size: 2, surfaces: [] });
  try {
    const me = world.me('clippy');
    await world.until(() => me.idle);
    world.place('clippy', 'floor', 100);
    const off = world.runtime.on('draw', () => { me.x = 100; });
    let result;
    world.runtime.commands.leave('clippy', 'right').then(at => { result = at; });
    await world.play(3000, 100);
    off();
    assert.equal(result, null);
    assert.ok(world.runtime.inspect.cast.includes(me));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

for (const side of ['left', 'right']) test(`Clippy hops all the way off a wide screen to the ${side}`, async () => {
  const world = await live(['clippy'], { width: 6000, size: 2, surfaces: [] });
  try {
    const me = world.me('clippy'), right = side === 'right';
    await world.until(() => me.idle);
    world.place('clippy', 'floor', right ? 100 : 5900);
    let left;
    world.runtime.commands.leave('clippy', side).then(at => { left = at; });
    for (let k = 0; left === undefined && k < 1500; k++) await world.frame(500);
    assert.ok(left);
    assert.ok(right ? bodyHere(me).l >= world.screen.width : bodyHere(me).r <= 0, `left at ${left.x}`);
    assert.ok(!world.runtime.inspect.cast.includes(me));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
