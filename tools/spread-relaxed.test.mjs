// Relaxed: they spread over the whole screen as in Ambient, each in one trip by its own ways (engine/spread.js, `room` in engine/mode-trips.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// A test can start something of somebody's own life, which only its mode has a say in, and decide the roll that far trips have.
registerHooks({ load(url, context, next) {
  const result = next(url, context), put = (from, to) => ({ ...result, source: result.source.toString().replace(from, to) });
  if (url.endsWith('/runtime/index.js')) return put('inspect: { all, cast,', '$& run,');
  return url.endsWith('/mode-trips.js') ? put('Math.random() < check.travel.far', 'globalThis.farDraw() < check.travel.far') : result;
} });
globalThis.farDraw = Math.random;

const { desk, on, WINDOWS } = await import('./lib/spread-desk.mjs');
const { baseOf } = await import('../engine/companion.js');
const { ability } = await import('../engine/abilities.js');
const { can, ownTravel } = await import('../engine/catalog.js');
const { row, sizeOf } = await import('../engine/mode-rules.js');
const { order } = await import('../engine/modes.js');
const { trips } = await import('../engine/mode-trips.js');
const { roomier, stays } = await import('../engine/spread.js');
const { travelTo } = await import('../engine/travel.js');
const { doing } = await import('../engine/records.js');

const EIGHT = ['clawd', 'bit', 'chrome', 'ares', 'terminal', 'duo', 'cat', 'fox'];
const relaxed = (t, who, more) => desk(t, who, { mode: 'relaxed', ...more });
// Something of its own life, now: what only its mode decides. Until it is over, or until `most` ms have passed.
async function does(w, me, script, each = () => {}) {
  let over = false;
  assert.ok(w.runtime.inspect.run(me, 'far', async g => { await script(g); over = true; }));
  await w.until(() => { const trip = doing(me)?.trip; if (trip) each(trip); return over; }, 30000);
}
// In even distances along the bottom edge.
const even = (w, who) => who.forEach((id, i) => w.place(id, 'floor', 1600 * (i + 0.5) / who.length));
// The trips they made meanwhile that weren't along what they were on, each once.
function counted(people, which = () => true) {
  const seen = new Set();
  return { seen, look() { for (const me of people) { const trip = doing(me)?.trip; if (trip && trip.name !== 'walk' && which(trip)) seen.add(trip); } } };
}

test('they spread in Ambient and Relaxed, and only Ambient goes in steps', () => {
  assert.deepEqual(order.filter(mode => row(mode).travel.spreads), ['ambient', 'relaxed']);
  assert.deepEqual(order.filter(mode => row(mode).travel.steps), ['ambient']);
});

test('eight on the bottom edge with two free windows are on at least three surfaces after twenty minutes, and stay spread', async t => {
  const { people, minutes } = await relaxed(t, EIGHT, { surfaces: WINDOWS });
  await minutes(20);
  assert.ok(new Set(people.map(on)).size >= 3, people.map(on).join());
  let full = 0, n = 0;
  await minutes(20, () => {
    const rest = people.filter(me => me.anchor && !me.moving).map(on);
    if (rest.length < 4) return;
    n++; full += Math.max(...[...new Set(rest)].map(id => rest.filter(one => one === id).length)) / rest.length;
  });
  assert.ok(full / n < 0.6, 'on the fullest one ' + Math.round(full / n * 100) + ' %');
});

test('a place with more room is reached each time it is chosen, in one trip, without the roll that other far trips have', async t => {
  const { w, people: [me], minutes } = await relaxed(t, ['duck', 'duo', 'chrome', 'cat'], { alive: false, surfaces: [WINDOWS[1]] });
  await minutes(0.2);
  let rolls = 0, there = 0, others = 0;
  globalThis.farDraw = () => { rolls++; return 0.99; };
  t.after(() => { globalThis.farDraw = Math.random; });
  for (let k = 0; k < 6; k++) {
    w.place(me.design.id, 'floor', 200);
    await w.frame(50);
    const to = trips.pull(me);
    assert.equal(baseOf(to.spot).id, 'b');
    await does(w, me, g => trips.far(g, to), trip => assert.ok(!trip.step && trip.size !== 'big'));
    if (on(me) === 'b') there++;
    assert.equal(rolls, 0);
    w.place(me.design.id, 'floor', 200);
    await w.frame(50);
    await does(w, me, g => travelTo(to.spot, g, undefined, true, 'life'));
    if (on(me) === 'b') others++;
    assert.equal(rolls, 1, 'any other far trip has it');
    rolls = 0;
  }
  assert.deepEqual([there, others], [6, 0]);
});

test('who has only large ways of its own gets there as well, the quiet way', async t => {
  const who = ['bit', 'ares', 'bee', 'frog', 'santa', 'terminal'], { w, people, minutes } = await relaxed(t, who, { alive: false, surfaces: [WINDOWS[1]] });
  await minutes(0.2);
  for (const me of people) {
    assert.ok(ownTravel(me.design).filter(id => can(me, id) && !ability(id).down).every(id => sizeOf(me, { id }) === 'big'), me.design.id + ' is what this is about');
    even(w, who);
    await w.frame(50);
    const ledge = baseOf(trips.pull(me).spot), sizes = new Set();
    await does(w, me, g => trips.far(g, { spot: { ledge, dx: 300, rest: 'stand' } }), trip => sizes.add(trip.size));
    assert.equal(on(me), 'b', me.design.id);
    assert.deepEqual([...sizes], ['small'], me.design.id);
    assert.ok(me.alpha === 1 && !me.rot && !me.jump, me.design.id);
  }
});

test('two with one bar stay calm: each has a place of its own, and then they hardly change over', async t => {
  const { people, minutes } = await relaxed(t, ['clawd', 'cat'], { surfaces: [{ id: 'bar', kind: 'edge', x1: 200, x2: 1400, y: 300 }] });
  await minutes(20);
  const away = counted(people, trip => !['hop', 'route'].includes(trip.name));
  let apart = 0, n = 0;
  await minutes(60, () => { away.look(); if (people.every(me => me.anchor && !me.moving)) { n++; if (on(people[0]) !== on(people[1])) apart++; } });
  assert.ok(away.seen.size <= 16, away.seen.size + ' times in an hour');
  assert.ok(apart / n > 0.5, 'apart ' + Math.round(apart / n * 100) + ' % of the time');
});

test('a window that opens starts nothing, nor one that comes and goes all the time: nobody sets out for the room there', async t => {
  const { w, people, minutes } = await relaxed(t, ['bit', 'ares', 'clawd', 'chrome'], { surfaces: [] }), { far } = trips;
  let setOut = 0;
  trips.far = (...a) => { setOut++; return far(...a); };
  t.after(() => { trips.far = far; });
  await minutes(1);
  w.screen.surfaces = [WINDOWS[1]];
  await w.frame(50);
  for (const me of people) assert.equal(roomier(me), null, me.design.id);
  let open = true, next = w.now + 20000;
  await minutes(18, () => { if (w.now >= next) { open = !open; next = w.now + (open ? 20000 : 30000); w.screen.surfaces = open ? [WINDOWS[1]] : []; } });
  assert.equal(setOut, 0);
  w.screen.surfaces = [WINDOWS[1]];
  await minutes(14);
  assert.ok(stays(1000, 190) > 0.9 && setOut > 0, `once it stays, somebody does: ${setOut} times`);
});

test('with the screen in Ambient and back in the middle of such a trip, nothing breaks', async t => {
  const who = ['bit', 'clawd', 'cat', 'ares'], { w, people, minutes } = await relaxed(t, who, { alive: false, surfaces: [WINDOWS[1]] });
  await minutes(0.2);
  let amid = 0;
  for (const me of people) for (let k = 0; k < 5; k++) {
    even(w, who);
    await w.frame(50);
    const to = trips.pull(me);
    assert.ok(to, me.design.id);
    assert.ok(w.runtime.inspect.run(me, 'far', g => trips.far(g, to)));
    await w.until(() => me.moving, 5000);
    for (let n = 0; n < 3 + 5 * k; n++) await w.frame(50);
    if (me.moving) amid++;
    assert.ok(w.runtime.commands.setMode('ambient'));
    for (let n = 0; n < 3; n++) await w.frame(50);
    assert.ok(w.runtime.commands.setMode('relaxed'));
    await w.until(() => me.idle && me.anchor && !me.moving, 20000);
    assert.ok(me.alpha === 1 && !me.rot && !me.jump && !me.dest && ['floor', 'b'].includes(on(me)), me.design.id + ' ' + k);
    assert.ok(!trips.underway(me));
  }
  assert.ok(amid >= 12, amid + ' of 20 were on their way');
});

test('one that is relaxed on a screen where somebody is on its way in steps waits for nobody', async t => {
  const { w, people: [a, b], minutes } = await desk(t, ['clawd', 'cat', 'bit', 'chrome', 'duo'], { alive: false, surfaces: WINDOWS });
  await minutes(0.2);
  w.runtime.commands.setModeOf('cat', 'relaxed');
  await w.frame(50);
  await does(w, a, g => trips.far(g, trips.pull(a)));
  assert.ok(trips.underway(a));
  assert.equal(trips.pull(w.me('bit')), null);
  assert.ok(trips.pull(b));
});
