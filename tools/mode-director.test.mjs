import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Run a director frame in isolation. Between calls the players rest,
// unless the event itself has taken them.
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return result;
  const source = result.source.toString().replace('inspect: { all, cast,', `$&
    step(now) { alive = true; try { direct(now); } finally { alive = false; } },`);
  return { ...result, source };
} });
const { live } = await import('./lib/live.mjs');
const { screenMode } = await import('../engine/modes.js');
const { why, doing, during } = await import('../engine/records.js');
const { wait } = await import('../engine/core.js');
const { ownIdle } = await import('../engine/catalog.js');
const together = await import('../engine/together.js');

async function desk(t, mode = 'lively', extra = {}, ids = ['clawd', 'explorer', 'bit']) {
  const w = await live(ids, { options: { mode }, surfaces: [], ...extra });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  await w.until(() => w.runtime.inspect.cast.every(me => me.idle), 3000);
  ids.forEach((id, i) => w.place(id, 'floor', ids.length === 1 ? w.screen.width / 2 : 400 + i * 320));
  screenMode.events.opening = null; // Exercise the regular intervals in isolation.
  const { cast, clocks, step } = w.runtime.inspect;
  const timers = Object.fromEntries(clocks.map(timer => [timer.kind, timer]));
  const due = (...names) => { for (const name of names) timers[name].elapsed = timers[name].interval; };
  const advance = (ms = 0) => { w.pass(ms); step(w.now); };
  const active = () => [...screenMode.events.active].find(h => h.record);
  advance();
  return { w, cast, timers, due, advance, active };
}

test('eligible minutes include sleep and home but exclude chat, Still and disabled casts', async t => {
  const { w, cast: [a, b, c], timers, advance } = await desk(t);
  assert.equal(timers.party.interval, 300000);
  assert.ok(timers.duel.interval >= 1800000 && timers.duel.interval <= 3600000);
  assert.ok(timers.ball.interval >= 360000 && timers.ball.interval <= 600000);
  a.sleeping = b.atHome = true;
  advance(12000);
  assert.deepEqual(Object.values(timers).map(x => x.elapsed), [12000, 12000, 12000]);
  w.runtime.commands.setBusy('clawd', true);
  advance(1000);
  w.runtime.commands.setBusy('clawd', false);
  b.activity = c.activity = 'still';
  advance(2000);
  a.does = { ...a.does, 'party.host': false };
  advance(3000);
  assert.deepEqual(Object.values(timers).map(x => x.elapsed), [14000, 12000, 12000]);
  a.sleeping = b.atHome = false;
  b.activity = c.activity = null;
  b.mode = 'ambient';
  c.mode = 'relaxed';
  advance(1000);
  assert.equal(timers.ball.elapsed, 12000);
  assert.equal(timers.duel.elapsed, 12000);
  w.runtime.setOptions({ gatherings: 'never' });
  const before = timers.party.elapsed;
  advance(60000);
  assert.equal(timers.party.elapsed, before);
});

test('a refused party cannot give its time to basketball', async t => {
  const { w, cast: [a, , c], timers, due, advance, active } = await desk(t);
  w.runtime.commands.run(c, g => during(g, 'bug', () => wait(1000, g)));
  await w.until(() => doing(c)?.id === 'bug');
  assert.equal(doing(c).turn.owner.size, 'big');
  due('party');
  advance();
  assert.ok(!active() && timers.party.elapsed === 300000);
  assert.equal(timers.ball.elapsed, 0);
  assert.ok(!why(a, 'bug', [], null));
  await w.play(1500);
  advance();
  assert.equal(active()?.kind, 'party');
  await w.until(() => active()?.visible);
  assert.equal(timers.party.elapsed, 0);
  assert.ok(timers.party.interval >= 1200000);
  assert.equal(timers.ball.elapsed, 0);
});

test('one reservation per due interval, with no limit on another due kind', async t => {
  const { cast, due, advance, active } = await desk(t);
  const [a] = cast;
  for (const me of cast) me.idle = false;
  due('party');
  advance();
  assert.ok(!why(a, 'bug', [], null));
  assert.ok(why(a, { id: 'bug', asked: true }, [], null));
  advance(59999);
  assert.ok(!why(a, 'bug', [], null));
  advance(1);
  assert.ok(why(a, 'bug', [], null));
  advance(1);
  assert.ok(why(a, 'bug', [], null));
  for (const me of cast) me.idle = true;
  for (const me of cast.slice(1)) me.does = { ...me.does, 'party.host': false };
  a.idle = false;
  due('duel');
  advance();
  assert.equal(active()?.kind, 'duel');
});

test('a cold party waits without a turn while a duel can start', async t => {
  const load = Promise.withResolvers();
  let asked = 0;
  const { w, cast, timers, due, advance, active } = await desk(t, 'lively', {
    host: { together: async () => { asked++; return load.promise; } },
  });
  const [a] = cast;
  for (const me of cast) me.sleeping = true;
  due('party');
  advance();
  assert.equal(asked, 1);
  assert.ok(timers.party.pending && !active() && why(a, 'bug', [], null));
  for (const me of cast) me.sleeping = false;
  due('duel');
  advance();
  const h = active();
  assert.equal(h.kind, 'duel');
  load.resolve(together);
  await w.until(() => h.visible);
  const elapsed = timers.ball.elapsed;
  advance(10000);
  assert.equal(timers.ball.elapsed, elapsed);
  assert.ok(timers.party.elapsed >= timers.party.interval);
});

test('a failed download leaves a due party and retries after backoff', async t => {
  let tries = 0;
  const { w, timers, due, advance, active } = await desk(t, 'lively', {
    host: { together: async () => ++tries === 1 ? null : together },
  });
  due('party');
  advance();
  await w.frame();
  advance(100);
  assert.ok(!active() && timers.party.elapsed >= timers.party.interval && tries === 1);
  advance(600000);
  await w.frame();
  advance();
  assert.ok(tries === 2 && active()?.kind === 'party');
});

test('a real search without room spends only the party interval', async t => {
  const { w, timers, due, advance, active } = await desk(t, 'lively', { width: 120 }, ['clawd']);
  due('party');
  advance();
  const h = active();
  assert.equal(h.kind, 'party');
  await w.until(() => h.over, 3000);
  assert.equal(h.visible, false);
  assert.equal(timers.party.elapsed, 0);
  assert.equal(timers.ball.elapsed, 0);
});

for (const [mode, gap] of [['lively', 300000], ['wild', 45000]]) test(mode + ' uses end time and stable ties', async t => {
  const { w, due, advance, active, timers } = await desk(t, mode);
  if (mode === 'wild') assert.equal(timers.evil.interval, 900000);
  due('party', 'duel', 'ball');
  advance();
  const h = active();
  assert.equal(h.kind, 'party');
  assert.equal(h.asked, false);
  await w.until(() => h.visible);
  const interval = timers.party.interval;
  advance(5000);
  h.end();
  await w.play(1000);
  due('party');
  advance(gap - (w.now - h.ended) - 1);
  assert.equal(active(), undefined);
  assert.equal(timers.party.interval, interval);
  advance(1);
  assert.equal(active()?.kind, 'duel');
});

test('a watcher borrows the duel turn and Still keeps it out', async t => {
  const { w, cast: [a, b, friend], advance, active } = await desk(t);
  w.runtime.commands.startDuel(a, b);
  const h = active();
  await w.until(() => h.duel);
  friend.activity = 'still';
  advance();
  assert.ok(!doing(friend));
  friend.activity = null;
  advance();
  await w.until(() => h.duel.watchers.has(friend), 1000);
  assert.ok(h.tokens.has(friend) && doing(friend).turn === h.record.turn);
  h.end();
  await w.play(3000);
  assert.ok(friend.idle && !doing(friend) && !h.duel.watchers.has(friend));
});

for (const kind of ['ball', 'evil']) test('a ' + kind + ' start spends only its own interval', async t => {
  const { w, due, advance, active, timers } = await desk(t, 'wild');
  due(kind);
  advance();
  const h = active();
  assert.equal(h.kind, kind);
  assert.ok(timers[kind].elapsed && h.record.turn.owner === h.record);
  await w.until(() => h.visible, 1500);
  assert.equal(timers[kind].elapsed, 0);
  assert.ok(Number.isFinite(timers[kind].last));
  assert.equal(timers.party.last, -Infinity);
  h.end();
  await w.play(3000);
  assert.ok(!h.record.turn.owner && !active());
});

test('a single Wild companion cannot spend time toward evil or a duel', async t => {
  const { timers, advance } = await desk(t, 'wild', {}, ['clawd']);
  advance(1000);
  assert.deepEqual(Object.values(timers).map(x => x.elapsed), [1000, 0, 0, 0]);
});

test('Wild starts the next kind every ten seconds and releases cold requests on the first picture', async t => {
  const cold = () => new Promise(() => {});
  const { w, advance } = await desk(t, 'lively', { host: { together: cold, fights: cold } }, ['explorer', 'bit', 'clawd']);
  w.runtime.commands.setMode('wild');
  const events = screenMode.events, { due } = events.opening;
  advance();
  assert.deepEqual([...due], ['party']);
  advance(9999);
  assert.deepEqual([...due], ['party']);
  advance(1);
  assert.deepEqual([...due], ['party', 'duel']);
  const pending = [...events.active];
  assert.equal(pending.length, 2);
  assert.ok(pending.every(h => !h.record));
  advance(10000);
  assert.deepEqual([...due], ['party', 'duel', 'bug', 'own']);
  await w.until(() => !events.opening, 1000);
  assert.ok([...w.runtime.inspect.props].some(p => p.kind === 'pest'));
  assert.ok(pending.every(h => h.over));
});

for (const next of ['duel', 'solo']) test('a host still walking yields the Wild opening to a ' + next, async t => {
  const extra = next === 'solo' ? { host: { fights: () => new Promise(() => {}) } } : {};
  const { w, advance, active, timers, cast: [host, ...others] } = await desk(t, 'lively', extra);
  w.place('clawd', 'floor', 48);
  for (const me of others) me.does = { ...me.does, 'party.host': false };
  w.runtime.commands.setMode('wild');
  const start = w.now;
  advance();
  const party = active();
  assert.equal(party.parent, host);
  await w.until(() => doing(host)?.id === 'walk', 1000);
  advance(start + 9999 - w.now);
  assert.ok(!party.visible && !party.over);
  advance(1);
  if (next === 'solo') {
    assert.ok(!party.over && screenMode.events.opening.due.has('duel'));
    advance(10000);
  }
  assert.ok(party.over && !host.hosting);
  assert.equal(timers.party.last, -Infinity);
  if (next === 'duel') assert.equal(active()?.kind, 'duel');
  else assert.ok(screenMode.events.opening.busy);
  await w.until(() => !screenMode.events.opening, 3000);
});

test('a walking host keeps the Wild opening when no other move can start', async t => {
  const { w, advance, active, cast } = await desk(t, 'lively');
  w.place('clawd', 'floor', 48);
  for (const me of cast) {
    me.does = { ...me.does, 'party.host': me === cast[0], 'fight.duel': false, pests: false };
    for (const id of ownIdle(me.design)) me.does[id] = false;
  }
  w.runtime.commands.setMode('wild');
  advance();
  const party = active();
  await w.until(() => doing(party.parent)?.id === 'walk', 1000);
  advance(10000);
  assert.ok(screenMode.events.opening.due.has('own'));
  assert.ok(!party.over && !party.visible && party.parent.hosting);
  await w.until(() => party.visible, 15000);
  assert.ok(!screenMode.events.opening);
});

test('a solo opening without pests starts a big move directly', async t => {
  const { w, advance, cast: [a] } = await desk(t, 'lively', {}, ['clawd']);
  a.does = { ...a.does, pests: false };
  w.runtime.commands.setMode('wild');
  advance();
  assert.equal(doing(a)?.size, 'big');
  await w.until(() => !screenMode.events.opening, 1000);
  assert.equal(doing(a)?.id, 'littlehelpers');
});
