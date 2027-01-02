// Interruptions on the runtime's clock, including while it has no frames.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { live } from './lib/live.mjs';

const { tapGlass } = await import('../engine/abilities/assist.js');
const { hooks } = await import('../engine/acts.js');
const { tick, wait, Cancelled } = await import('../engine/core.js');
const { createPlayer } = await import('../runtime/showme-play.js');

async function screen(t, ids, options = {}) {
  const world = await live(ids, options);
  t.after(async () => { await world.close(); assert.deepEqual(world.errors, []); });
  await world.until(() => world.runtime.inspect.cast.every(me => me.idle));
  return world;
}

for (const paused of [true, false]) {
  test(`old glass tap cleans up before the replacement ${paused ? 'during Pause' : 'between one-second frames'}`, async t => {
    const world = await screen(t, ['clippy'], { size: 5, alive: true });
    const { runtime } = world, me = world.me('clippy');
    runtime.commands.run(me, tapGlass);
    await world.until(() => me.s > 5);
    if (paused) runtime.pause();
    runtime.setOptions({ size: 7, alive: false });
    let began = false;
    runtime.commands.run(me, () => { began = true; });
    await setImmediate();
    assert.deepEqual([began, me.waits, me.s], [true, 0, 7], 'cleanup needs neither the watchdog nor a frame');
    await world.frame(1000);
    if (paused) runtime.resume();
    await world.frame(1000);
    assert.equal(me.s, 7);
  });
}

test('a size and Alive change during Pause also survives a glass tap that finishes on its own', async t => {
  const world = await screen(t, ['clippy'], { size: 5, alive: true });
  const { runtime } = world, me = world.me('clippy');
  runtime.commands.run(me, tapGlass);
  await world.until(() => me.s > 5);
  runtime.pause();
  runtime.setOptions({ size: 7, alive: false });
  await world.frame(1000);
  runtime.resume();
  await world.play(5000, 1000);
  await world.until(() => me.idle);
  await world.frame();
  assert.equal(me.s, 7);
});

test('an action waiting on a summoned companion cleans it up during Pause', async t => {
  const { puppet } = await import('../engine/abilities/cerberuscall.js');
  const world = await screen(t, ['bit']);
  const { runtime } = world, me = world.me('bit');
  let helper;
  runtime.commands.run(me, async g => {
    helper = puppet(g, me.design, me.s);
    try { await wait(5000, helper.gC); } finally { helper.remove(); }
  });
  await setImmediate();
  assert.equal(helper.c.waits, 1);
  runtime.pause();
  runtime.commands.run(me, async () => {});
  await setImmediate();
  assert.ok(me.idle && !helper.c.waits);
});

test('replacing one of two wakes the wait on its partner without advancing any other action', async t => {
  const world = await screen(t, ['clawd', 'duck', 'bit']);
  const { runtime } = world, [A, B, C] = runtime.inspect.cast;
  let ended = false, moved = false;
  runtime.commands.run(C, async g => { await tick(g); moved = true; });
  assert.ok(hooks.playWith(A, [B], async ([, friend]) => {
    try { await wait(5000, friend); } finally { ended = true; }
  }));
  await setImmediate();
  assert.equal(B.waits, 1);
  runtime.pause();
  runtime.commands.run(A, async () => {});
  await setImmediate();
  assert.deepEqual([ended, moved, A.idle, B.idle], [true, false, true, true]);
});

test('one the host is busy with (the chat) is asked to no game with a friend, and may be again afterwards', async t => {
  const world = await screen(t, ['clawd', 'duck']);
  const { commands } = world.runtime, A = world.me('duck'), B = world.me('clawd');
  commands.setBusy('clawd', true);
  let began = false;
  assert.equal(hooks.playWith(A, [B], async () => { began = true; }), false);
  await setImmediate();
  assert.deepEqual([began, B.idle, hooks.joins(B, A)], [false, true, false]);
  commands.setBusy('clawd', false);
  assert.ok(hooks.playWith(A, [B], async () => { began = true; }));
  await setImmediate();
  assert.equal(began, true);
});

for (const close of ['Escape', 'Enter', 'Ctrl+Space']) {
  test(`chat closed with ${close} leaves both companions living`, async t => {
    const world = await screen(t, ['clawd', 'duck'], { alive: true });
    const { commands } = world.runtime, A = world.me('clawd'), B = world.me('duck');
    commands.setBusy('clawd', true);
    commands.run(A, async () => {});
    // Duck finishes a turn while the chat is still open.
    commands.run(B, g => wait(500, g));
    await world.play(1000);
    commands.setBusy('clawd', false);
    if (close === 'Enter') commands.run(A, g => wait(500, g));
    if (close === 'Escape') commands.run(A, async () => {});
    await world.play(1000);
    for (const me of [A, B]) assert.ok(me.waits && me.living === me.gen, me.design.id);
  });
}

test('a host placement starts life without a hop, including after removal from the hand', async t => {
  const { arrive } = await import('../engine/travel.js');
  const { FLOOR } = await import('../engine/world.js');
  const place = (me, why) => {
    if (why !== 'new') return false;
    arrive(me, { ledge: FLOOR, dx: 400, rest: 'stand' });
    return true;
  };
  const world = await screen(t, ['duck'], { alive: true, options: { companions: [], place } });
  const { runtime } = world, me = world.me('duck');
  for (const returning of [false, true]) {
    if (returning) {
      runtime.commands.hold('duck', { x: 200, y: 200, pointerId: 1 });
      await world.play(100);
      assert.ok(me.held);
      runtime.commands.remove('duck');
    }
    runtime.setOnScreen('duck', true);
    await world.frame();
    assert.deepEqual([me.x, me.jump, me.held, me.idle, me.living, me.waits], [400, 0, false, true, me.gen, 1]);
  }
});

test('initial placement skips the opening hop and a later placement keeps the host’s own run', async t => {
  const { arrive } = await import('../engine/travel.js');
  const { FLOOR } = await import('../engine/world.js');
  let host, began = false;
  const place = (me, why) => {
    if (why !== 'new') return false;
    arrive(me, { ledge: FLOOR, dx: 400, rest: 'stand' });
    host?.commands.run(me, async g => { began = true; await wait(2000, g); });
    return true;
  };
  const world = await live(['duck'], { options: { place } });
  t.after(async () => { await world.close(); assert.deepEqual(world.errors, []); });
  host = world.runtime;
  const me = world.me('duck');
  await world.frame();
  assert.ok(me.idle && !me.jump);
  host.commands.remove('duck');
  host.setOnScreen('duck', true);
  await world.play(100);
  assert.ok(began && !me.idle && me.waits);
});

test('closing the window before the first drag frame cannot take the companion back', async t => {
  const world = await screen(t, ['clawd'], { alive: true });
  world.place('clawd', 'window', 300);
  await world.frame();
  const drop = world.pickUp('clawd');
  world.screen.surfaces = [];
  await world.frame();
  world.send({ type: 'move', pointerId: 1, x: 700, y: 200 });
  await world.play(100);
  const me = world.me('clawd');
  assert.deepEqual([me.held, me.x], [true, 700]);
  drop();
  await world.until(() => !me.held && me.idle);
});

test('both Alive changes keep a drag, a Show me and a host action going', async t => {
  const world = await screen(t, ['clawd', 'duck', 'bit'], { alive: true });
  const { runtime } = world, { clawd, duck, bit } = runtime.inspect.all;
  runtime.commands.hold('clawd', { x: 200, y: 200, pointerId: 1 });
  runtime.commands.run(bit, g => wait(2000, g));
  const shown = runtime.showMe.play('duck', 'think');
  await world.until(() => duck.think);
  const runs = () => [clawd.gen, duck.gen, bit.gen], before = runs();
  for (const [alive, x] of [[false, 400], [true, 600]]) {
    runtime.setOptions({ alive });
    world.send({ type: 'move', pointerId: 1, x, y: 200 });
    await world.play(100);
    assert.deepEqual([runs(), clawd.held, clawd.x, duck.think], [before, true, x, true]);
  }
  world.send({ type: 'up', pointerId: 1, x: 600, y: 200 });
  await world.until(() => !clawd.held && duck.living === duck.gen && bit.living === bit.gen && !duck.think);
  assert.equal((await shown).played, true);
});

test('switching a page to Still leaves the drag and a moving Show me where they are', async t => {
  const { createStill } = await import('../web/still.js');
  const { travelTo } = await import('../engine/travel.js');
  const { FLOOR } = await import('../engine/world.js');
  let on = false;
  const still = createStill({ on: () => on });
  const world = await screen(t, ['clawd', 'duck'], { alive: true, options: { place: still.place } });
  const { runtime } = world, { clawd, duck } = runtime.inspect.all;
  still.attach(runtime);
  runtime.commands.hold('clawd', { x: 200, y: 200, pointerId: 1 });
  world.place('duck', 'floor', 200);
  const goal = { ledge: FLOOR, dx: 1200, rest: 'stand' };
  runtime.showMe.play('duck', 'far', { step: g => travelTo(goal, g, 'walk') });
  await world.until(() => duck.dest === goal && clawd.x === 200);
  on = true;
  runtime.setOptions({ alive: false });
  still.enter();
  world.send({ type: 'move', pointerId: 1, x: 500, y: 200 });
  await world.play(100);
  assert.ok(clawd.held && clawd.x === 500 && duck.dest === goal);
});

test('an Alive change before the first frame preserves an exact entry', async t => {
  const { FLOOR } = await import('../engine/world.js');
  const world = await screen(t, ['clawd'], { options: { companions: [] } });
  const { runtime } = world, me = world.me('clawd');
  const spot = { ledge: FLOOR, dx: 400, rest: 'stand' };
  assert.ok(runtime.commands.enter('clawd', { spot }));
  const run = me.gen;
  runtime.setOptions({ alive: true });
  assert.equal(me.gen, run);
  assert.equal(me.anchor, spot);
});

test('both Alive changes let a screen transfer finish in each direction', async t => {
  const world = await screen(t, ['clawd']);
  const { runtime } = world, { commands } = runtime, me = world.me('clawd');
  const switchTwice = async () => {
    const run = me.gen;
    for (const alive of [true, false]) {
      runtime.setOptions({ alive });
      await world.play(50);
      assert.equal(me.gen, run);
    }
  };
  const gone = commands.leave('clawd', 'bottom');
  await switchTwice();
  await world.until(() => !runtime.inspect.cast.includes(me));
  assert.ok(await gone);
  assert.ok(commands.enter('clawd', { side: 'left' }));
  await switchTwice();
  await world.until(() => me.idle && me.anchor);
  assert.ok(me.x > 0);
});

for (const ask of ['playWith', 'takeAlong']) {
  test(`a friend claimed in the same frame cannot use ${ask} from its old action`, async t => {
    const world = await screen(t, ['clawd', 'duck', 'bit']);
    const { commands } = world.runtime, [A, B, C] = world.runtime.inspect.cast, before = C.gen;
    const asked = [], began = [];
    commands.run(A, async g => {
      await tick(g);
      asked.push(hooks.playWith(A, [B], async () => { began.push('AB'); }));
    });
    commands.run(B, async g => {
      B.idle = true;
      await tick(g);
      asked.push(hooks[ask](B, [C], async () => { began.push('BC'); }));
    });
    await setImmediate();
    await world.frame();
    assert.deepEqual([asked, began, C.gen], [[true, false], ['AB'], before]);
  });
}

test('picking up the asker during a preliminary fall frees both before the next frame', async t => {
  const world = await screen(t, ['clawd', 'duck']);
  const { runtime } = world, [A, B] = runtime.inspect.cast;
  runtime.commands.drop('duck', { x: 400, y: 100 });
  await world.until(() => B.fall);
  let began = false;
  assert.ok(hooks.takeAlong(A, [B], async () => { began = true; }));
  const group = B.gen;
  await world.until(() => B.fall?.g.n === group);
  runtime.commands.hold('clawd', { x: 200, y: 200, pointerId: 1 });
  await setImmediate();
  assert.ok(A.held && B.gen !== group && !began);
  await world.frame();
  assert.equal(A.x, 200);
  await world.until(() => B.idle);
  assert.ok(B.anchor);
});

test('picking up one while the other comes out of home cancels the pair before its duel', async t => {
  const world = await screen(t, ['clawd', 'duck'], { home: { x: 1300, doorX: 1400, scale: 4 } });
  const { runtime } = world, [A, B] = runtime.inspect.cast;
  Object.assign(B, { atHome: true, anchor: null, alpha: 0 });
  runtime.showMe.play('clawd', 'fight.duel', { with: 'duck' });
  await world.until(() => !B.atHome && B.moving);
  const group = B.gen;
  runtime.commands.hold('clawd', { x: 300, y: 100, pointerId: 1 });
  await world.play(100);
  assert.ok(A.held && A.x === 300 && B.gen !== group);
});

test('a disjoint duel cannot replace the pair during preparation or while fighting', async t => {
  const { duelOn } = await import('../engine/duel.js');
  const world = await screen(t, ['clawd', 'duck', 'clippy', 'bit'], { options: { companions: ['clawd', 'duck', 'clippy'] } });
  const { runtime } = world, { clawd, duck, clippy, bit } = runtime.inspect.all;
  runtime.commands.drop('duck', { x: 400, y: 100 });
  await world.until(() => duck.fall);
  runtime.commands.startDuel(clawd, duck);
  const second = () => runtime.showMe.play('clippy', 'fight.duel', { with: 'bit' });
  const firstTry = second();
  await world.play(100);
  assert.ok(duck.fall && !duelOn());
  assert.equal(runtime.inspect.cast.includes(bit), false);
  assert.deepEqual(await firstTry, { played: false, reason: 'partner' });
  await world.until(() => duelOn());
  const duel = duelOn(), again = second();
  await world.play(100);
  runtime.commands.remove('bit');
  assert.ok(duel.live() && duelOn() === duel && clippy.idle);
  assert.deepEqual(await again, { played: false, reason: 'partner' });
  runtime.commands.remove('duck');
  await world.until(() => clawd.idle);
  second();
  await world.until(() => duelOn()?.fighters.includes(bit));
});

for (const order of ['pickup first', 'Still first']) {
  test(`Still ends an evil spell and the game clock runs again, ${order}`, async t => {
    const world = await screen(t, ['clawd', 'duck'], { alive: true });
    const { runtime } = world, { commands, inspect } = runtime, me = world.me('duck');
    commands.turnEvil(me);
    await world.until(() => me.evil);
    const hold = () => commands.hold('duck', { x: 400, y: 200, pointerId: 1 });
    if (order === 'pickup first') { hold(); await world.play(100); }
    runtime.setCompanion('duck', { activity: 'still' });
    if (order === 'Still first') hold();
    assert.equal(me.evil, null);
    const before = inspect.clocks.play;
    await world.play(100);
    assert.ok(me.held && inspect.clocks.play > before);
    world.send({ type: 'up', pointerId: 1, x: 400, y: 200 });
    await world.until(() => !me.held && me.idle);
    assert.equal(me.evil, null);
  });
}

test('expiry needs no hunt while the evil one is held', async t => {
  const world = await screen(t, ['clawd', 'duck'], { alive: true });
  const { commands, inspect } = world.runtime, me = world.me('duck');
  commands.turnEvil(me);
  await world.until(() => me.evil);
  commands.hold('duck', { x: 400, y: 200, pointerId: 1 });
  await world.play(100);
  const before = inspect.clocks.play;
  me.evil.until = world.now;
  await world.frame();
  assert.ok(!me.evil && me.held && inspect.clocks.play > before);
});

test('replacing an evil Show me during another duel ends the spell', async t => {
  const { duelOn } = await import('../engine/duel.js');
  const world = await screen(t, ['clawd', 'duck', 'cat'], { alive: true });
  const { runtime } = world, { clawd, duck, cat } = runtime.inspect.all;
  runtime.setCompanion('cat', { activity: 'still' });
  runtime.commands.startDuel(clawd, duck);
  await world.until(() => duelOn());
  const spell = runtime.showMe.play('cat', 'fight.evil');
  await world.until(() => cat.evil);
  assert.ok(duelOn());
  runtime.showMe.play('cat', 'think');
  await world.until(() => cat.think);
  assert.equal(cat.evil, null);
  await world.frame();
  assert.equal((await spell).reason, 'replaced');
  runtime.commands.remove('duck');
  const before = runtime.inspect.clocks.play;
  await world.until(() => runtime.inspect.clocks.play > before);
});

test('a stalled visitor cancels the walk without disappearing', async t => {
  const world = await screen(t, ['clippy'], { size: 2, surfaces: [] });
  const me = world.me('clippy'), gone = [];
  const player = createPlayer({ dismiss: visitor => gone.push(visitor) });
  world.place('clippy', 'floor', 100);
  const off = world.runtime.on('draw', () => { me.x = 100; });
  let error;
  world.runtime.commands.run(me, async g => {
    try { await player.leave(g); } catch (e) { error = e; }
  });
  await world.play(3000, 100);
  off();
  assert.ok(error instanceof Cancelled);
  assert.deepEqual(gone, []);
  assert.equal(me.alpha, 1);
});

test('only the current departure can dismiss a visitor already out of sight', async () => {
  const me = { atHome: true, gen: 2 }, gone = [];
  const player = createPlayer({ dismiss: visitor => gone.push(visitor) });
  await player.leave({ me, n: 1 });
  assert.deepEqual(gone, []);
  await player.leave({ me, n: 2 });
  assert.deepEqual(gone, [me]);
});

test('at five minutes a visitor abandons the original destination and walks out', async t => {
  const { travelTo } = await import('../engine/travel.js');
  const { FLOOR } = await import('../engine/world.js');
  const world = await screen(t, ['clawd'], { width: 6000, size: 2, surfaces: [], options: { companions: [] } });
  const { runtime } = world, me = world.me('clawd');
  const goal = { ledge: FLOOR, dx: 5500, rest: 'stand' };
  let answer;
  runtime.showMe.play('clawd', 'far', { step(g) {
    world.place('clawd', 'floor', 100);
    return travelTo(goal, g, 'walk');
  } }).then(result => { answer = result; });
  await setImmediate();
  await world.play(299000, 1000);
  assert.ok(!answer && me.dest === goal && me.moving);
  await world.frame(1001);
  assert.ok(answer?.played);
  assert.equal(me.dest, null, 'the expired walk has released its destination');
  const x = me.x;
  await world.play(20000, 1000);
  assert.ok(me.x < x, 'leaving over the nearer edge');
  await world.play(40000, 100);
  assert.equal(runtime.inspect.cast.includes(me), false);
});

test('the Show me deadline leaves a later host action in place', async t => {
  const world = await screen(t, ['clawd']);
  const { runtime } = world, me = world.me('clawd');
  runtime.showMe.play('clawd', 'think');
  await world.until(() => me.think);
  runtime.commands.run(me, g => wait(400000, g));
  const run = me.gen;
  await setImmediate();
  await world.frame(301000);
  assert.ok(me.gen === run && me.waits);
});
