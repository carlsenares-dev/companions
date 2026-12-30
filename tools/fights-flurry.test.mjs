import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { targets } from './fights/targets.mjs';
import { clockNow } from '../engine/clock.js';
import { stoppable, Cancelled } from '../engine/core.js';
import { ability } from '../engine/abilities.js';
import { attackOnce, duel, duelOn } from '../engine/fights.js';
import { groundLift, spanOf } from '../engine/companion.js';

// Begin beside Clawd. Watch the blows themselves, including ones too close together for a second burst of sparks.
async function strike(name, each = () => {}, settled = null, { way = null, final = false } = {}) {
  const [id, move = 'own'] = targets[name], world = await live([id, 'clawd'], { seed: name, size: 6, home: { x: 1300, doorX: 1400, scale: 4 } });
  try {
    const [me, foe] = [id, 'clawd'].map(world.me), half = m => Math.max(...spanOf(m).map(Math.abs)) * m.s;
    world.place(id, 'window', 600);
    world.place('clawd', 'window', 600 + half(me) + half(foe) + 18);
    await world.play(100);
    const start = foe.x;
    let over = false, target, fight, far = 0;
    const blows = [], saves = [], began = ({ D, S }) => {
      fight = D;
      target = S;
      if (final) {
        D.f.get(foe).hp = S.power;
        D.saves = () => { saves.push({ touches: blows.length, alive: S.alive }); return false; };
      }
      const { get, set } = Object.getOwnPropertyDescriptor(S, 'hit');
      Object.defineProperty(S, 'hit', { get, set(value) {
        const falls = value && !S.hit;
        set.call(S, value);
        if (falls) blows.push({ x: me.x, at: foe.x, mode: S.mode, hp: D.f.get(foe).hp });
      } });
    };
    world.runtime.commands.runPair(me, foe, async (a, b) => {
      try { await attackOnce(a, b, { move, began, after: 500, fate: way ? 'out' : 'hit', way, final }); } finally { over = true; }
    });
    await world.until(() => {
      if (blows.length) {
        far = Math.max(far, (foe.x - blows[0].at) / foe.s);
        each({ me, foe, world, blows, target, duel: fight });
      }
      return over;
    }, 12000);
    if (settled) await settled(world, me, foe);
    assert.deepEqual(world.errors.map(String), []);
    return { blows, far, target, fight, saves, back: (foe.x - start) / 6 };
  } finally { await world.close(); }
}

const flurries = ['bident', 'toast', 'sockstomp', 'patpat', 'tribite', 'henpeck', 'tailslam', 'double', 'switchswat', 'thrust', 'peck', 'ziggy', 'pounce'];
for (const name of [...flurries, 'burrow', 'pinch', 'bunnykick', 'ricochet']) {
  test(`${name} interrupted after contact leaves both free of the attack`, async () => {
    for (const cut of ['hand', 'called off', 'home', 'window']) {
      let interrupted = false, first;
      await strike(name, ({ world, me, foe, target }) => {
        first ??= world.now;
        if (interrupted || world.now - first < (name === 'pinch' ? 510 : 96)) return;
        interrupted = true;
        assert.ok(!target.done);
        const { commands } = world.runtime;
        if (cut === 'hand') assert.ok(commands.hold(foe.design.id, { x: 1000, y: 200, pointerId: 1 }));
        if (cut === 'called off') commands.run(me, async () => {});
        if (cut === 'home') world.runtime.showMe.play(me.design.id, 'home');
        if (cut === 'window') {
          if (name === 'thrust') assert.ok(![...world.runtime.inspect.props].some(p => p.kind === 'cracks'));
          world.screen.surfaces = [];
        }
      }, async (world, me, foe) => {
        assert.ok(interrupted, cut);
        if (cut === 'hand') world.send({ type: 'up', pointerId: 1, x: 1000, y: 200 });
        await world.until(() => (cut !== 'home' || me.atHome) && [me, foe].every(m => m.idle || m.atHome), 60000);
        await world.play(400);
        if (cut === 'home') assert.ok(me.atHome);
        for (const m of [me, foe]) if (!m.atHome) {
          const p = m.pose;
          assert.deepEqual([m.jump, m.rot, m.bob, m.sink, p.tilt, p.wrist, p.grip, p.hold, p.variant, m.tint, p.legs, p.nod],
            [0, 0, 0, 0, 0, 0, null, null, null, null, 'stand', 0], `${m.design.id} after ${cut}`);
        }
        const { props } = world.runtime.inspect;
        // Ares cracks the floor on landing (descend). The cracks fade over 1800 * sqrt(0.55) ms.
        if (name === 'thrust' && cut === 'window') {
          const cracks = [...props].find(p => p.kind === 'cracks' && p.owner === me);
          if (cracks) await world.until(() => !props.has(cracks), 1400);
        }
        assert.deepEqual([...props].map(p => p.kind), [], cut);
      });
    }
  });
}

test('Ferris scuttles after the first pinch before bringing the claw down again', async () => {
  const steps = new Set();
  const { blows } = await strike('pinch', ({ me, blows }) => { if (blows.length === 1) steps.add(me.pose.legs); });
  assert.deepEqual(blows.map(b => b.mode), ['on', 'on']);
  assert.ok(blows[1].x - blows[0].x > 6 * 6 && steps.has('walkA') && steps.has('walkB'), JSON.stringify(blows));
});

test('Ferris puts the claw away if the other has been taken too far', async () => {
  let moved = false;
  const { blows } = await strike('pinch', ({ world }) => {
    if (!moved) world.place('clawd', 'window', 1300);
    moved = true;
  });
  assert.equal(blows.length, 1);
});

test('one burst out of the burrow throws the other up once', async () => {
  let high = 0;
  const { blows } = await strike('burrow', ({ me, foe }) => { high = Math.max(high, (me.y - foe.y) / foe.s); });
  assert.deepEqual(blows.map(b => b.mode), ['on']);
  assert.ok(high > 20, `only ${high} pixels up`);
});

test('Corner rebounds from its opponent only once', async () => {
  const { blows } = await strike('ricochet');
  assert.deepEqual(blows.map(b => b.mode), ['on']);
});

// Look as the ability returns, before the duel or the runtime can tidy up for it.
for (const [name, what] of [['ricochet', 'Corner removes its frame'], ['pinch', 'Ferris puts both feet down']]) {
  test(`${what} even when cut short`, async () => {
    const [id] = targets[name], world = await live([id, 'clawd'], { seed: name, size: 6 });
    try {
      world.place(id, 'floor', 500);
      world.place('clawd', 'floor', 860);
      await world.play(100);
      const me = world.me(id), foe = world.me('clawd'), { props } = world.runtime.inspect;
      const frame = () => [...props].find(p => p.kind === 'ricochet' && p.owner === me);
      let cut = false, after;
      world.runtime.commands.run(me, async g => {
        try {
          await ability(name).attack(stoppable(g, () => cut), { foe, alive: true, x: foe.x, s: foe.s, back: 3 });
        } catch (e) {
          if (!(e instanceof Cancelled)) throw e;
          after = { frame: !!frame(), legs: me.pose.legs, bob: me.bob };
        }
      });
      await world.until(() => name === 'ricochet' ? frame()?.open > 0 : me.pose.legs === 'walkB' && me.bob < 0, 2000);
      cut = true;
      await world.until(() => after, 500);
      assert.deepEqual(after, { frame: false, legs: 'stand', bob: 0 });
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  });
}

test('a cat that missed its grab sits down without kicking', async () => {
  const { blows } = await strike('bunnykick', undefined, null, { way: 'back' });
  assert.deepEqual(blows.map(b => b.mode), ['off']);
});

for (const name of flurries) {
  test(`${name} delivers every touch and takes the last hits only at the finish`, async () => {
    const ordinary = await strike(name);
    const { blows, fight, saves, target, far } = await strike(name, undefined, null, { final: true });
    assert.ok(blows.length > 1);
    assert.equal(blows.length, ordinary.blows.length);
    assert.ok(blows.every(b => b.hp === target.power && b.mode === 'on'), JSON.stringify(blows));
    assert.deepEqual(saves, [{ touches: blows.length, alive: false }]);
    assert.equal(fight.hits, 1);
    assert.equal(fight.f.get(fight.fighters[1]).hp, 0);
    assert.equal(fight.result?.ko, true);
    assert.ok(far > 6, `only ${far} pixels back`);
  });

  test(`${name} rocks the other in place until the last blow sends it flying`, async () => {
    const tilts = new Set(), legs = new Set();
    const { blows, far } = await strike(name, ({ foe, target }) => {
      if (target.alive && target.mode === 'on' && foe.pose.eyes === 'closed') {
        tilts.add(foe.rot);
        if (foe.rot) {
          assert.equal(foe.rotAround, 'center');
          assert.ok(foe.jump >= foe.s * groundLift(foe, foe.rot), 'a corner went below the ground');
        }
        if (foe.jump > 0) legs.add(foe.pose.legs);
      }
    });
    assert.ok(blows.length > 1 && blows.every(b => b.mode === 'on' && Math.abs(b.at - blows[0].at) < 6), JSON.stringify(blows));
    assert.ok(legs.has('kick') && tilts.size > 1, `feet ${[...legs]}, tilts ${[...tilts]}`);
    assert.ok(far > 6, `only ${far} pixels back`);
  });

  test(`${name} breaks off if the other is moved away between blows`, async () => {
    let moved = false;
    const { blows, target } = await strike(name, ({ world }) => {
      if (!moved) world.place('clawd', 'floor', 1250);
      moved = true;
    });
    assert.equal(blows.length, 1);
    assert.ok(target.broken);
  });
}

test('cut short between pats, a deciding flurry costs nothing and the duel goes on', async () => {
  const world = await live(['frankenstein', 'clawd'], { seed: 'last pat', size: 6 });
  try {
    const me = world.me('frankenstein'), foe = world.me('clawd');
    world.place('frankenstein', 'floor', 600);
    world.place('clawd', 'floor', 740);
    await world.play(200);
    world.runtime.commands.runPair(me, foe, (a, b) => duel(a, b, { hits: [1, 1], shown: true }));
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = duelOn(), f = D.f.get(me), o = D.f.get(foe);
    f.stands = o.stands = false;
    f.next = D.calm = 0;
    o.next = Infinity;
    // On its own last hit it chooses its own attack. Let that one through.
    const random = Math.random;
    Math.random = () => 0.95;
    try { await world.until(() => f.attack, 5000); } finally { Math.random = random; }
    const S = f.attack;
    assert.equal(S.id, 'own');
    assert.ok(S.final);
    await world.until(() => S.connected && foe.rotAround === 'center', 3000);
    f.act.cut = true;
    await world.until(() => S.done && o.doing !== 'is hit', 1000);
    assert.equal(o.hp, 1);
    assert.equal(D.hits, 0);
    assert.equal(D.decided, undefined);
    assert.equal(foe.jump, 0);
    await world.until(() => !duelOn(), 60000);
    assert.ok(D.result.ko);                    // (by any attack, also a big one, which isn't among D.hits)
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('a dodged flurry leaves its attacker open for the full pause after a miss', async () => {
  let checked = false;
  await strike('patpat', ({ me, target, duel }) => {
    if (!target.done || checked) return;
    checked = true;
    assert.ok(target.broken && target.missed && !target.connected);
    const f = duel.f.get(me), now = clockNow(), pause = (f.next - now) * f.bold;
    assert.ok(f.open > now);
    assert.ok(duel.calm > now);
    assert.ok(pause >= 500 && pause <= 1300, `waited ${pause} ms`);
  }, null, { way: 'back' });
  assert.ok(checked);
});

for (const name of ['sockstomp', 'basketgrab', 'lag', 'tardigrade', 'mantis-shrimp', 'axolotl', 'origami', 'goldtouch']) {
  test(`one short hop gets out of the way of ${name}`, async () => {
    const { blows, back } = await strike(name, undefined, null, { way: 'back' });
    assert.deepEqual(blows.map(b => b.mode), ['off']);
    assert.ok(back > 0 && back <= 11, `${back} pixels back`);
  });
}
