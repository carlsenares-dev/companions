import test from 'node:test';
import assert from 'node:assert/strict';
import { startRun, puppetRun, paced, stoppable } from '../engine/core.js';
import { doing, open, close, during, handOn, apart, cleans, settling } from '../engine/records.js';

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
  const { live } = await import('./lib/live.mjs');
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
