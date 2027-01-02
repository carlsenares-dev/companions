import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { clockNow } from '../engine/clock.js';
import { nap, aliveLoop, spots } from '../engine/acts.js';
import { FLOOR } from '../engine/world.js';
import { arrive } from '../engine/companion.js';
import { airSpot } from '../engine/wander.js';
import { naps } from '../engine/mode-rules.js';
import { asks, guestFor } from '../engine/abilities/playerbedshare.js';

const host = 'skin-gardener';
let startTime = 100000;
designs[host] = testDesign('gardener');
async function desk(t, mode, ids = ['clawd'], size = 4, pixelScale = 1) {
  const w = await live(ids, { size, width: 1600 * pixelScale, height: 880 * pixelScale + 20,
    options: { mode, pixelScale }, surfaces: [], start: startTime += 1e6 });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => w.runtime.inspect.cast.every(me => me.idle));
  ids.forEach((id, i) => w.place(id, 'floor', (800 + i * 35 * size) * pixelScale));
  const { commands, inspect } = w.runtime;
  return { w, commands, cast: inspect.cast, key: () => w.send({ type: 'key' }),
    start: me => commands.run(me, g => nap(g, inspect.state, { bed: false })) };
}

test('five quiet minutes start a life nap except in Wild', async t => {
  const { w, commands, cast } = await desk(t, 'ambient', ['clawd', 'chrome', 'terminal', 'explorer']);
  const modes = ['ambient', 'relaxed', 'lively', 'wild'];
  for (const [i, me] of cast.entries()) {
    me.mode = modes[i];
    assert.equal(naps.after(me, 45000), i === 3 ? Infinity : 300000);
    assert.equal(naps.after(me, 360000), i === 3 ? Infinity : 360000);
    commands.run(me, g => aliveLoop(g, { alive: () => true, idleFor: () => 300000 }));
  }
  await w.play(500);
  assert.deepEqual(cast.map(me => !!me.napState), [true, true, true, false]);
});

test('the first key during descent survives landing and a held key', async t => {
  const { w, commands, cast: [me], key } = await desk(t, 'ambient', ['spark']);
  t.mock.method(spots, 'near', () => ({ ledge: FLOOR, dx: 740, rest: 'stand' }));
  commands.run(me, g => {
    arrive(me, airSpot(me, 740, 810));
    return aliveLoop(g, { alive: () => true, idleFor: () => 300000 });
  });
  await w.frame();
  const rest = me.napState;
  assert.ok(rest && me.dest && !me.napping);
  key();
  const at = rest.wakeAt;
  assert.ok(at > clockNow() && at <= clockNow() + 60000);
  await w.frame(50);
  key();
  assert.equal(rest.wakeAt, at);
  await w.until(() => me.napping, 5000);
  assert.equal(me.napState, rest);
});

test('a deadline during the yawn starts waking on the frame it lies down', async t => {
  const { w, cast: [me], key, start } = await desk(t, 'lively');
  const changes = [];
  let asleep = me.sleeping;
  Object.defineProperty(me, 'sleeping', {
    get() { return asleep; },
    set(value) {
      if (!!value !== !!asleep) changes.push([value, clockNow()]);
      asleep = value;
    },
  });
  start(me);
  await w.frame();
  const random = Math.random;
  try { Math.random = () => 0; key(); } finally { Math.random = random; }
  const at = me.napState.wakeAt;
  await w.play(2500);
  assert.deepEqual(changes.map(([value]) => value), [true, false]);
  assert.ok(changes[0][1] > at);
  assert.equal(changes[1][1], changes[0][1]);
  await w.until(() => me.idle, 10000);
  assert.ok(!me.napLater, 'even a nap shorter than a frame reached sleep');
});

test('a pointer crossing is heard before the next frame and the nap clock pauses', async t => {
  const { w, cast: [me], start } = await desk(t, 'relaxed');
  start(me);
  await w.frame();
  const move = x => w.send({ type: 'move', x, y: 120 });
  move(90); move(690);
  assert.equal(me.napState.wakeAt, null);
  move(710);
  const at = me.napState.wakeAt;
  assert.ok(at > clockNow() && at <= clockNow() + 20000);
  w.runtime.pause();
  w.pass(300000);
  w.runtime.resume();
  assert.ok(clockNow() < at);
  assert.equal(me.napState.wakeAt, at);
  await w.until(() => me.idle, 30000);
  assert.ok(!me.napState);
});

test('a click wakes inside fifteen seconds and a pickup drops a pending wake', async t => {
  const { w, cast: [a, b], start, commands, key } = await desk(t, 'ambient', ['clawd', 'chrome']);
  start(a); start(b);
  await w.until(() => a.sleeping && b.sleeping);
  await w.frame();
  key();
  assert.ok(b.napState.wakeAt > clockNow());
  assert.ok(clockNow() - a.napState.since < 15000);
  commands.activate('clawd');
  assert.ok(a.wakeRequest);
  assert.ok(commands.hold('chrome', { x: 960, y: 320, pointerId: 1 }));
  assert.ok(!b.napState);
  await w.frame();
  assert.ok(!a.sleeping && b.held);
  w.send({ type: 'up', pointerId: 1 });
});

for (const id of ['clawd', 'clock']) test('a shared bed skips a Wild ' + id, async t => {
  const { w } = await desk(t, 'relaxed', [host, id]);
  const a = w.me(host), b = w.me(id);
  assert.equal(guestFor(a)?.o, b);
  b.mode = 'wild';
  assert.equal(guestFor(a), null);
  b.mode = 'lively';
  assert.equal(guestFor(a)?.o, b);
});

async function pair(t, size = 4, pixelScale = 1, side = 1) {
  const data = await desk(t, 'relaxed', [host, 'clawd'], size, pixelScale);
  const { w, start } = data, a = w.me(host), b = w.me('clawd');
  if (side < 0) w.place('clawd', 'floor', (800 - 35 * size) * pixelScale);
  start(a);
  await w.play(300);
  const rest = a.napState, guest = guestFor(a);
  assert.ok(rest && guest?.o === b);
  assert.equal(guest.d, side);
  assert.ok(asks(a, guest, () => w.runtime.inspect.state.wakeUp(a)));
  assert.equal(a.napState, rest);
  assert.ok(b.napState);
  const states = [rest, b.napState];
  const bed = () => [...w.runtime.inspect.props].find(p => p.kind === 'playerbed' && p.sleepers);
  return { ...data, a, b, states, bed };
}

for (const side of [-1, 1]) test('a size 8 guest gets under the blanket on side ' + side, async t => {
  const { w, a, b, bed } = await pair(t, 8, 2.5, side);
  await w.until(() => bed() && a.sleeping && b.sleeping, 25000);
  assert.ok(bed().sleepers.has(a) && bed().sleepers.has(b));
});

test('a shared bed carries both wake times through the second handover', async t => {
  const { w, key, a, b, states, bed } = await pair(t);
  const random = Math.random;
  try { Math.random = () => .99; key(); } finally { Math.random = random; }
  const times = states.map(nap => nap.wakeAt);
  assert.equal(Math.abs(times[0] - times[1]), 1000);
  await w.until(() => bed() && a.sleeping && b.sleeping, 18000);
  assert.equal(a.napState, states[0]);
  assert.equal(b.napState, states[1]);
  key();
  assert.deepEqual(states.map(nap => nap.wakeAt), times);
  await w.until(() => !a.sleeping || !b.sleeping, 22000);
  assert.ok(a.sleeping !== b.sleeping);
  await w.until(() => a.idle && b.idle, 10000);
  assert.ok(!a.napState && !b.napState);
  assert.ok(!a.napLater && !b.napLater, 'sharing did not abandon either nap');
});

test('two waking together keep both places until their feet touch down', async t => {
  const { w, a, b, bed } = await pair(t);
  await w.until(() => bed() && a.sleeping && b.sleeping, 25000);
  const both = bed(), leapt = new Set();
  a.wakeRequest = b.wakeRequest = true;
  await w.frame();
  assert.ok(!a.sleeping && !b.sleeping);
  for (let i = 0; i < 625 && (!a.idle || !b.idle); i++) {
    await w.frame();
    for (const me of [a, b]) if (me.moving && me.jump > 0) {
      leapt.add(me);
      assert.ok(both.sleepers.has(me) && !both.going && w.runtime.inspect.props.has(both), 'bed gone during exit');
    }
  }
  assert.equal(leapt.size, 2);
  assert.ok(a.idle && b.idle && !both.sleepers.size);
  await w.play(1000);
  assert.ok(!w.runtime.inspect.props.has(both));
});

test('interrupting the shared approach clears both naps', async t => {
  const { w, commands, a, b } = await pair(t);
  await w.play(300);
  commands.run(b, async () => {});
  await w.until(() => a.idle && b.idle, 10000);
  assert.ok(!a.napState && !b.napState);
  assert.ok(a.napLater > w.now && b.napLater > w.now, 'neither reached sleep');
});

test('a floor covered during the yawn delays the next nap by a minute', async t => {
  const { w, cast: [me] } = await desk(t, 'ambient');
  const asleep = t.mock.method(naps, 'asleep');
  w.send({ type: 'idle', ms: 301000 });
  w.runtime.setOptions({ alive: true });
  await w.until(() => me.napping && !me.sleeping, 3000);
  w.screen.occluders = [{ id: 'cover', z: 1, l: 0, r: 1600, t: 600, b: 900 }];
  await w.until(() => asleep.mock.callCount(), 5000);
  assert.ok(me.lost && !me.sleeping);
  await w.until(() => !me.napState, 5000);
  assert.equal(me.napLater, w.now + 60000);
  await w.play(59000, 100);
  assert.equal(asleep.mock.callCount(), 1);
  assert.ok(!me.napping);
});
