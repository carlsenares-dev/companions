import assert from 'node:assert/strict';
import test from 'node:test';
import { live } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js');
const { plains, watch } = await import('../engine/fights.js');
const { props } = await import('../engine/stage.js');

const WINDOW = { id: 'desk', kind: 'edge', x1: 290, x2: 1350, y: 680 };
const FAN = 'bit';

// How Ares ends it against somebody who isn't a god (plan: atTheBow in engine/who-wins.js).
const BIG = { big: true, together: false, help: false, pair: null }, BLOW = { ...BIG, big: false };

async function realDuel(id, { plan = BIG, separate = false, fan = false }, run) {
  const world = await live(fan ? ['ares', id, FAN] : ['ares', id], { seed: 'real last exchange', surfaces: [WINDOW], options: { gatherings: 'never' } });
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await world.close(); } };
  try {
    const god = world.me('ares'), other = world.me(id), watcher = world.me(FAN);
    world.place('ares', WINDOW.id, 650);
    world.place(id, separate ? 'floor' : WINDOW.id, 825);
    if (fan) world.place(FAN, 'floor', 210);
    await world.play(200);
    const random = Math.random;
    Math.random = () => 0.8;
    world.runtime.commands.startDuel(god, other, { plan });
    await world.until(() => duelOn());
    Math.random = random;
    const D = duelOn();
    if (fan) {
      world.runtime.commands.run(watcher, g => watch(g, D));
      await world.until(() => D.watchers.has(watcher));
    }
    await world.until(() => D.endAt < Infinity);
    const hits = Math.min(...D.fighters.map(me => D.f.get(me).hp));
    for (const me of D.fighters) D.f.get(me).hp = hits;
    D.endAt = world.now;
    if (fan) Math.random = () => 0.3;
    const end = async (beforeCut = []) => {
      await world.until(() => !duelOn() && [god, other, watcher].filter(Boolean).every(me => me.idle), 25000);
      assert.deepEqual(beforeCut.filter(prop => props.has(prop)).map(prop => prop.kind), [], 'duel props left after a cut');
      // When a window closes, Ares may leave a brief crack on the floor from its subsequent landing.
      await world.play(1600);
      assert.deepEqual(world.errors.map(String), []);
      assert.deepEqual([...props].map(prop => prop.kind), []);
      return D.result;
    };
    return await run({ world, D, god, other, watcher, end, close, random });
  } finally { await close(); }
}

function click(world, me) {
  const { l, r, t, b } = me.bbox;
  const at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
  assert.ok(world.send({ type: 'down', ...at }));
  world.send({ type: 'up', ...at });
}

function clean(me) {
  assert.equal(me.tint ?? null, null, `${me.design.id} tint`);
  assert.ok(!me.pose.sit || ['sit', 'lounge', 'chair'].includes(me.anchor?.rest), `${me.design.id} has settled its pose`);
  assert.notEqual(me.pose.legs, 'kick', `${me.design.id} legs`);
  assert.notEqual(me.pose.armL, 'up', `${me.design.id} arms`);
  assert.notEqual(me.pose.armR, 'up', `${me.design.id} arms`);
}

for (const id of ['cerberus', 'medusa']) for (const separate of [false, true]) {
  test(`Ares closes in and ${id} reacts ${separate ? 'across surfaces' : 'on the same surface'}`, async () => {
    await realDuel(id, { plan: BLOW, separate }, async ({ world, D, god, other, end }) => {
      const attacker = D.f.get(god), defender = D.f.get(other);
      const moveIds = plains(god, false).map(m => m.id);
      let followed = false, reacted = false;
      await world.until(() => {
        followed ||= D.goes === god;
        reacted ||= defender.doing === 'too late';
        return D.result;
      });
      assert.ok(moveIds.includes(attacker.lastMove), `expected a close blow, got ${attacker.lastMove}`);
      assert.ok(reacted, `${id} reacts before the blow`);
      if (separate) assert.ok(followed, 'Ares went after the other one');
      assert.equal((await end()).winner, god);
    });
  });
}

// (Of two gods with as many hits left Ares ends it here. What was won against somebody who isn't one stays won.)
for (const gods of [false, true]) for (const cut of ['pick up', 'click', 'close window']) {
  test(`${cut} clears the pose and tint of the downed ${gods ? 'god' : 'challenger'}`, async () => {
    await realDuel(gods ? 'zeus' : 'cerberus', {}, async ({ world, D, god, other, end }) => {
      await world.until(() => D.f.get(other).down && other.pose.sit && !D.result, 14000);
      assert.ok(other.tint, 'the blow still has a tint to clear');
      const beforeCut = [...props];
      if (cut === 'pick up') world.pickUp(other.design.id)();
      if (cut === 'click') click(world, other);
      if (cut === 'close window') world.screen.surfaces.length = 0;
      const { off = false, winner = null } = await end(beforeCut);
      assert.deepEqual([off, winner], gods ? [true, null] : [false, god]);
      clean(other);
      assert.ok(Object.isFrozen(other.rig));
    });
  });
}

test('whoever is carried out of the duel goes on hanging from the hand while the other one finds its way out of it', async () => {
  await realDuel('cerberus', {}, async ({ world, D, god, other, end }) => {
    await world.until(() => D.f.get(other).down && other.pose.sit && !D.result, 14000);
    const drop = world.pickUp(other.design.id), from = world.now;
    assert.ok(other.held, 'the press reserves the fighter immediately');
    while (world.now - from < 4500) {
      await world.frame();
      assert.deepEqual([other.held, other.pose.legs, other.pose.armL, other.rotAround], [true, 'kick', 'up', 'top'], `after ${world.now - from} ms`);
    }
    assert.equal(other.tint ?? null, null, 'nor does it show the blow any more');
    assert.ok(!duelOn(), 'the duel is over by then');
    drop();
    assert.equal((await end()).winner, god);
    clean(other);
  });
});

test('Ares and its watcher clean up at forty cuts across the real ultra', async () => {
  const span = await realDuel('cerberus', { fan: true }, async ({ world, D, god, other, watcher, end, random }) => {
    await world.until(() => D.ultra);
    Math.random = random;
    const start = world.now;
    await world.until(() => !D.ultra.on);
    const duration = world.now - start;
    assert.deepEqual([...D.ultra.struck], [other, watcher]);
    assert.equal((await end()).winner, god);
    return duration;
  });
  for (let i = 0; i < 40; i++) {
    await realDuel('cerberus', { fan: true }, async ({ world, D, god, other, watcher, end, close, random }) => {
      await world.until(() => D.ultra);
      Math.random = random;
      await world.play(i * (span - 80) / 39);
      assert.ok(D.ultra.on, `still running at cut ${i}`);
      const struck = [...D.ultra.struck];
      const beforeCut = [...props];
      if (i % 3 === 0) {
        await close();
        assert.equal(duelOn(), null);
      } else {
        if (i % 3 === 1) world.pickUp(god.design.id)();
        else world.screen.surfaces.length = 0;
        const { off = false, winner = null } = await end(beforeCut);
        assert.deepEqual([off, winner], struck.includes(other) ? [false, god] : [true, null]);
        for (const me of [god, other, watcher]) clean(me);
      }
      assert.deepEqual([...D.ultra.struck], struck, `no extra impacts at cut ${i}`);
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors.map(String), []);
    });
  }
});
