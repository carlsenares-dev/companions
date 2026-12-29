import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

registerHooks({ load(url, context, next) {
  const r = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return r;
  return { ...r, source: r.source.toString().replace('inspect: { all, cast,', '$& run, runGroup,') };
} });
const { live, WINDOW } = await import('./lib/live.mjs');
const { doing, admit, during } = await import('../engine/records.js');
const { wait, startRun, Cancelled } = await import('../engine/core.js');
const { calls } = await import('../engine/pointer.js');
const { screenMode } = await import('../engine/modes.js');
const { discoverLedges } = await import('../engine/world.js');
const { travelTo } = await import('../engine/travel.js');
const { trips } = await import('../engine/mode-trips.js');
const { nap, aliveLoop, hooks } = await import('../engine/acts.js');

async function desk(t, mode = 'lively', looks) {
  const ids = ['clawd', 'explorer', 'bit'];
  const w = await live(ids, { options: { mode, looks }, surfaces: [{ ...WINDOW, ownerId: 'desk' }] });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  const { inspect: rt, commands } = w.runtime;
  await w.until(() => rt.cast.every(me => me.idle));
  ids.forEach((id, i) => w.place(id, 'floor', 480 + i * 320));
  await w.frame();
  return { w, rt, commands, change: commands.setMode, members: rt.cast };
}
const hold = g => wait(10000, g);

test('a plain runtime stays plain', async t => {
  const { rt, change } = await desk(t, null);
  assert.equal(change('wild'), false);
  assert.equal(rt.mode, null);
});

test('one notification after the cut and fractional clock transfer', async t => {
  const { w, rt, change, members: [a] } = await desk(t);
  const ball = rt.clocks.find(q => q.kind === 'ball');
  ball.elapsed = ball.interval * .75;
  const seen = [];
  w.runtime.on('mode', mode => seen.push([mode, rt.mode, doing(a)?.id, rt.clocks.length]));
  rt.run(a, 'bug', hold);
  await w.frame();
  assert.ok(doing(a).turn.owner);
  assert.equal(change('other'), false);
  assert.ok(change('lively') && !seen.length);
  assert.ok(change('relaxed'));
  assert.deepEqual(seen, [['relaxed', 'relaxed', 'stop', 1]]);
  assert.ok(Math.abs(rt.clocks[0].elapsed / rt.clocks[0].interval - .75) < 1e-10);
  change('lively');
  assert.equal(rt.clocks[0].interval, 300000);
  await w.play(3000);
  assert.ok(a.idle && !doing(a));
});

test('destroy during a change leaves no work for the next runtime', async t => {
  const w = await live(['clawd'], { options: { mode: 'lively' } });
  const { inspect, commands } = w.runtime;
  const [a] = inspect.cast;
  try {
    await w.until(() => a.idle);
    inspect.run(a, 'bug', hold);
    await w.frame();
    assert.equal(doing(a)?.id, 'bug');
    commands.setMode('ambient');
    assert.equal(doing(a)?.id, 'stop');
  } finally { await w.close(); }
  assert.deepEqual(w.errors.map(String), []);
  const next = await desk(t, null);
  assert.equal(commands.setMode('wild'), false);
  await next.w.play(3000);
  assert.ok(!screenMode.events && !next.rt.props.size && next.members.every(me => me.idle));
});

test('a quiet inner action cannot conceal its outer group', async t => {
  const { w, rt, change, commands, members: [a, b, c] } = await desk(t);
  rt.runGroup([a, b], { id: 'game', turn: true, size: 'big' }, ([g]) => during(g, 'look', hold));
  commands.run(c, hold);
  await w.until(() => doing(a)?.id === 'look');
  const group = doing(a).outer, n = c.gen;
  assert.equal(group.runs.size, 2);
  change('ambient');
  assert.ok(group.over && !group.turn.owner);
  await w.play(3000);
  assert.ok(a.idle && b.idle && c.gen === n && doing(c).asked);
});

test('the strictest member decides while an allowed action plays on', async t => {
  const { w, rt, change, members: [a, b, c] } = await desk(t, 'lively', { clawd: { mode: 'lively' } });
  assert.equal(a.mode, 'lively');
  rt.runGroup([a, b], { id: 'game', size: 'medium' }, ([g]) => hold(g));
  rt.run(c, { id: 'game', size: 'small' }, hold);
  await w.frame();
  const group = doing(a), quiet = doing(c);
  assert.ok(group && group === doing(b) && quiet);
  change('relaxed');
  assert.ok(doing(a) === group && doing(c) === quiet);
  change('ambient');
  assert.ok(group.over && doing(c) === quiet);
  await w.play(3000);
  assert.ok(a.idle && b.idle && doing(c) === quiet);
});

test('a stale decision asks again before changing a run', async t => {
  const { rt, change, members: [a] } = await desk(t);
  const request = admit(a, 'bug'), gen = a.gen;
  assert.ok(request);
  change('ambient');
  assert.equal(rt.run(a, request, hold), false);
  assert.equal(a.gen, gen);
});

test('a rest replaced in the frame the pointer calls ends with its run', async t => {
  const { w, members: [a] } = await desk(t);
  const g = startRun(a), random = Math.random;
  w.send({ type: 'move', pointerId: 1, pointerType: 'mouse', x: a.bbox.r + 28, y: a.bbox.t + 4 });
  Math.random = () => .99; // Rest without a fidget.
  try {
    const rest = aliveLoop(g, { alive: () => true, idleFor: () => 0 });
    const finished = assert.rejects(rest, Cancelled);
    const frame = w.frame(1600);
    await Promise.resolve(); // The tick has ended, dwell has yet to resume.
    startRun(a);
    await Promise.all([frame, finished]);
    assert.ok(calls(a));
  } finally { Math.random = random; }
});

test('an invitation that returns immediately can repeat only after a frame', async t => {
  const { w, members: [a] } = await desk(t);
  const random = Math.random, weather = hooks.weather, seen = [];
  const notice = Object.assign(() => seen.push(w.now), { id: 'look' });
  hooks.weather = { falling: () => false, notice: () => notice };
  Math.random = () => .99;
  try {
    const finished = aliveLoop(startRun(a), { alive: () => true, idleFor: () => 0 }).catch(e => e);
    const first = w.now;
    await Promise.resolve();
    await w.play(48);
    startRun(a);
    assert.ok(await finished instanceof Cancelled);
    assert.deepEqual(seen, [first, first + 16, first + 32, first + 48]);
  } finally { Math.random = random; hooks.weather = weather; }
});

test('pointer permission and a new rest follow the new mode', async t => {
  const { w, rt, change, members: [a, b] } = await desk(t);
  rt.run(a, { id: 'pointer', size: 'small' }, hold);
  await w.frame();
  a.playingPointer = true;
  change('ambient');
  assert.ok(!a.playingPointer && b.restAgain);
});

for (const mode of ['wild', 'lively', 'relaxed']) test('midair change from ' + mode, async t => {
  const { w, rt, change, members: [a] } = await desk(t, mode);
  const top = { ledge: discoverLedges().find(l => l.id === 'window'), dx: 390, rest: 'stand' };
  rt.run(a, { id: 'flight', size: 'medium' }, g => travelTo(top, g, 'jetpack'));
  await w.until(() => doing(a)?.trip && a.y < 740, 4000);
  const trip = doing(a).trip, y = a.y - a.jump + a.bob;
  assert.equal(trip.name, 'jetpack');
  assert.ok(!trip.near && trip.distance >= 380 && trip.size === 'medium');
  change('ambient');
  await w.frame();
  assert.ok(Math.abs(a.y - y) < 30);
  await w.play(2000);
  assert.ok(a.anchor && !a.moving && a.idle && !doing(a));
});

test('the way chosen after standing up has to fit the new mode', async t => {
  const { w, rt, change, members: [a] } = await desk(t);
  const ledge = discoverLedges().find(l => l.id === 'window');
  rt.run(a, 'near', g => {
    a.pose.sit = true;
    return travelTo({ ledge, dx: 390, rest: 'stand' }, g, 'jetpack');
  });
  await w.until(() => a.moving && a.dest && doing(a)?.id === 'near');
  change('ambient');
  await w.play(1000);
  assert.ok(a.idle && a.anchor.ledge.id === 'floor' && !a.pose.pack);
});

test('a small far trip still has to fit Ambient', async t => {
  const { w, rt, change, members: [a] } = await desk(t);
  rt.run(a, 'near', hold);
  await w.frame();
  const r = doing(a);
  r.trip = { name: 'hop', size: 'small', distance: 125, near: false };
  change('ambient');
  assert.ok(r.over);
});

test('a rescue and a crossing keep their tokens', async t => {
  const { w, rt, change, members: [a, b] } = await desk(t);
  rt.run(a, 'near', hold);
  rt.run(b, 'leave', hold);
  await w.frame();
  doing(a).trip = { name: 'hook', size: 'big', rescue: true };
  const old = [a.gen, b.gen];
  change('ambient');
  assert.deepEqual([a.gen, b.gen], old);
});

test('a nap in preparation has a Wild deadline', async t => {
  const { w, rt, change, members: [a] } = await desk(t);
  rt.run(a, 'nap', g => nap(g, rt.state, { bed: false }));
  await w.until(() => a.napState && !a.sleeping);
  const napState = a.napState;
  change('wild');
  assert.ok(napState.wakeAt <= w.now + 5000 && napState.wakeAt >= w.now);
  await w.play(5120);
  assert.ok(!a.sleeping);
});

test('floor age survives modes without climbing', async t => {
  const { w, change, members: [a] } = await desk(t, 'ambient');
  a.living = a.gen;
  trips.floorTime(a, w.now + 1199000);
  change('lively');
  trips.floorTime(a, w.now + 1200000);
  assert.ok(!trips.due(a));
  change('relaxed');
  trips.floorTime(a, w.now + 1201000);
  trips.floorTime(a, w.now + 1202100);
  assert.ok(trips.due(a));
});

test('gently lets a big action end and prevents a repeat', async t => {
  const { w, rt, change, members: [a] } = await desk(t, 'wild');
  let ended = false;
  rt.run(a, 'bug', async g => { await wait(1500, g); ended = true; });
  await w.frame();
  const r = doing(a);
  change('ambient', { gently: true });
  assert.equal(doing(a) === r, true);
  await w.play(2000);
  assert.ok(ended && r.over && !rt.run(a, 'bug', hold));
});

test('an automatic party ends while a requested party stays', async t => {
  const { w, change, commands, members: [a, b] } = await desk(t);
  w.place('explorer', 'floor', a.x + 60);
  commands.startParty(a);
  const h = [...screenMode.events.active][0];
  await w.until(() => doing(b)?.outer?.id === 'makeRoom' || doing(b)?.id === 'makeRoom', 2000);
  const aside = doing(b);
  assert.ok(aside.asked);
  change('ambient');
  assert.ok(doing(b) !== aside);
  await w.until(() => h.party);
  assert.ok(h.asked && !h.over && h.party.on);
  h.end();
  await w.play(3000);
  w.runtime.setOptions({ alive: true });
  change('wild');
  const current = () => [...screenMode.events.active].find(e => e.kind === 'party' && e.visible);
  await w.until(current, 10000);
  const auto = current();
  change('ambient');
  assert.ok(!auto.asked && auto.over && !auto.record.turn.owner);
});
