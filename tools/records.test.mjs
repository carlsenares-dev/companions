import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { Cancelled, startRun, puppetRun, paced, stoppable } from '../engine/core.js';
import { doing, admit, open as start, close, during, handOn, apart, cleans, settling } from '../engine/records.js';

function open(gs, what, continued) {
  return start(gs, admit(gs[0].me, what, gs.slice(1).map(g => g.me)), continued);
}

test('nested actions restore their parent and leave no turn behind', async () => {
  const me = {}, g = startRun(me), child = { gen: 1 };
  puppetRun(g, child);
  const a = open([g], { id: 'sing', turn: true });
  const result = Promise.resolve(7);
  const same = during(paced(g, 2), 'dance', () => {
    const b = doing(child);
    assert.equal(b.id, 'dance');
    assert.equal(b.outer, a);
    assert.equal(b.turn.owner, a);
    return result;
  });
  assert.equal(same, result);
  await result;
  assert.equal(doing(me), a);
  assert.throws(() => during(g, 'oops', () => { throw Error('oops'); }));
  close(a, g);
  assert.equal(a.turn.owner, null);
  assert.equal(doing(child), null);
  assert.equal(doing(me), null);
});

test('when the asker leaves, a busy partner finishes independently of the old turn', () => {
  const a = {}, b = { idle: false };
  const group = open([a, b].map(startRun), { id: 'fight.duel', turn: true });
  startRun(a);
  assert.equal(doing(a), null);
  assert.ok(group.over);
  assert.equal(group.turn.owner, null);
  const end = doing(b);
  assert.equal(end.id, 'stop');
  assert.equal(end.turn, undefined);
  startRun(b);
  assert.ok(end.over);
  assert.equal(doing(b), null);
});

test('a group inherits the inner action and takes ownership before the old run stops', async () => {
  const me = {}, friend = {}, g = startRun(me), a = open([g], { id: 'sing', turn: true });
  let b, newer;
  await during(stoppable(g, () => false), 'dance', async () => {
    b = handOn([me, friend]);
    assert.deepEqual([...b.runs.values()], [2, 1]);
    assert.equal(a.turn.owner, b);
    newer = startRun(me);
    open([newer, startRun(friend)], 'dance', b);
  });
  assert.ok(a.over);
  assert.equal(doing(me), b);
  assert.equal(doing(friend), b);
  startRun(friend);
  assert.equal(b.runs.size, 1);
  assert.equal(doing(friend), null);
  assert.equal(b.turn.owner, b);
  close(b, newer);
  assert.equal(b.turn.owner, null);
});

test('two sleepers keep their own signals and a late end leaves their replacements alone', () => {
  const a = { wakeRequest: true }, b = {}, gs = [a, b].map(startRun);
  const meeting = open(gs, { id: 'share', turn: true });
  apart(gs, (me, wake) => {
    assert.equal(meeting.turn.owner, meeting);
    assert.equal(wake, me === a ? true : undefined);
    open([startRun(me)], 'nap');
  });
  assert.ok(meeting.over);
  assert.equal(meeting.turn.owner, null);
  close(meeting, gs[0]);
  const nap = doing(b);
  startRun(a);
  assert.equal(doing(b), nap);
  assert.equal(nap.id, 'nap');
  assert.equal(nap.turn, undefined);
  startRun(b);
  assert.ok(nap.over);
});

test('late completion cannot end the replacement or reset its nap', async () => {
  const me = {}, old = startRun(me);
  settling(old);
  const wait = Promise.withResolvers();
  const task = during(old, 'nap', () => wait.promise);
  const first = doing(me);
  const next = startRun(me);
  assert.ok(first.over);
  assert.ok(cleans(old), 'the new run still waits for cleanup');
  const current = open([next], 'nap');
  settling(next);
  wait.resolve();
  await task;
  assert.ok(!cleans(old));
  assert.equal(doing(me), current);
  assert.ok(!current.over);
  close(current, next);
});

test('the record follows the meeting across real run replacements and clears at rest', async t => {
  const { hooks } = await import('../engine/acts.js');
  const { wait } = await import('../engine/core.js');
  const world = await live(['clawd', 'bit']);
  t.after(() => world.close());
  const a = world.me('clawd'), b = world.me('bit');
  await world.until(() => a.idle && b.idle);
  let group, began = false;
  world.runtime.commands.run(a, g => during(g, { id: 'sing', turn: true }, () => {
    group = doing(a);
    hooks.playWith(a, [b], ([first]) => { began = true; return wait(600, first); }, { alone: true });
  }));
  await world.until(() => began, 2000);
  assert.equal(doing(b), group);
  assert.equal(group.turn.owner, group);
  world.runtime.commands.run(b);
  assert.equal(doing(a), group);
  assert.ok(!group.over);
  await world.until(() => a.idle && b.idle, 2000);
  assert.ok(group.over);
  assert.equal(doing(a), null);
  assert.equal(doing(b), null);
  assert.deepEqual(world.errors, []);
});

test('the hunt is part of the requested evil spell', async t => {
  const world = await live(['clawd', 'bit'], { alive: true });
  t.after(() => world.close());
  const me = world.me('clawd');
  await world.until(() => me.idle);
  world.runtime.showMe.play('clawd', 'fight.evil');
  await world.until(() => doing(me)?.id === 'hunt', 15000);
  assert.equal(doing(me).asked, true);
  assert.equal(doing(me).by, me);
});

test('a transfer between screens is automatic in both directions', async t => {
  const world = await live(['clawd']);
  t.after(() => world.close());
  const { commands, inspect } = world.runtime, me = world.me('clawd');
  await world.until(() => me.idle);
  const gone = commands.leave('clawd', 'bottom');
  assert.equal(doing(me).id, 'leave');
  assert.equal(doing(me).asked, false);
  await world.until(() => !inspect.cast.includes(me));
  assert.ok(await gone);
  assert.ok(commands.enter('clawd', { side: 'left' }));
  assert.equal(doing(me).id, 'enter');
  assert.equal(doing(me).asked, false);
});

test('a snowball hit names the companion that threw it', async t => {
  const { snowballDesk } = await import('./lib/snowball-desk.mjs');
  const { createHits } = await import('../engine/weather/hits.js');
  const { SNOW_WEATHER } = await import('../engine/weather/snow.js');
  const desk = await snowballDesk(['bit', 'clawd'], { windows: [] });
  t.after(() => desk.close());
  const from = desk.me('clawd'), target = desk.me('bit');
  await desk.until(() => target.idle && target.anchor);
  const hits = createHits({ kind: SNOW_WEATHER, host: desk.given });
  assert.equal(hits.hit(target, { from, x: target.x, y: target.y - 5, r: 2, vx: 400 }), 'stop');
  assert.equal(doing(target).id, 'hit');
  assert.equal(doing(target).by, from);
});

test('late idle and nap cleanup leave the new activity, outfit and wake request alone', async t => {
  const { aliveLoop, nap } = await import('../engine/acts.js');
  const { registerAbilities } = await import('../engine/abilities.js');
  const { useClock } = await import('../engine/clock.js');
  useClock({ now: () => 1, frame() {} });
  t.after(() => useClock(null));
  t.mock.method(Math, 'random', () => 0.53);      // choose an idle move of its own
  registerAbilities({ lateIdle: { room: () => true, idle() {} } });
  const me = { design: { moves: { idle: ['lateIdle'] } }, pose: {} };
  const idle = aliveLoop(startRun(me), { alive: () => true, idleFor: () => 0 });
  assert.equal(me.atIt, me.gen);
  const next = startRun(me);
  settling(next);
  me.atIt = next.n;
  await assert.rejects(idle, Cancelled);
  assert.equal(me.atIt, next.n);

  const asleep = nap(next, {}, { way: { cutShort() { assert.fail('old nap took off the new outfit'); } } });
  settling(startRun(me));
  Object.assign(me, { napGear: 'cap', beneath: 'blanket', nextPicture: 123, napping: true, wakeRequest: true });
  await assert.rejects(asleep, Cancelled);
  assert.deepEqual([me.napGear, me.beneath, me.nextPicture, me.napping, me.wakeRequest], ['cap', 'blanket', 123, true, true]);
});
