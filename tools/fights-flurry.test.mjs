import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { targets } from './fights/targets.mjs';
import { attackOnce } from '../engine/fights.js';
import { groundLift, spanOf } from '../engine/companion.js';

// Begin beside Clawd. Watch the blows themselves, including ones too close together for a second burst of sparks.
async function strike(name, each = () => {}, settled = null, way = null) {
  const [id, move = 'own'] = targets[name], world = await live([id, 'clawd'], { seed: name, size: 6, home: { x: 1300, doorX: 1400, scale: 4 } });
  try {
    const [me, foe] = [id, 'clawd'].map(world.me), half = m => Math.max(...spanOf(m).map(Math.abs)) * m.s;
    world.place(id, 'window', 600);
    world.place('clawd', 'window', 600 + half(me) + half(foe) + 18);
    await world.play(100);
    const start = foe.x;
    let over = false, target, far = 0;
    const blows = [], began = ({ S }) => {
      target = S;
      const { get, set } = Object.getOwnPropertyDescriptor(S, 'hit');
      Object.defineProperty(S, 'hit', { get, set(value) {
        const falls = value && !S.hit;
        set.call(S, value);
        if (falls) blows.push({ x: me.x, at: foe.x, mode: S.mode });
      } });
    };
    world.runtime.commands.runPair(me, foe, async (a, b) => {
      try { await attackOnce(a, b, { move, began, after: 500, fate: way ? 'out' : 'hit', way }); } finally { over = true; }
    });
    await world.until(() => {
      if (blows.length) {
        far = Math.max(far, (foe.x - blows[0].at) / foe.s);
        each({ me, foe, world, blows, target });
      }
      return over;
    }, 12000);
    if (settled) await settled(world, me, foe);
    assert.deepEqual(world.errors.map(String), []);
    return { blows, far, target, back: (foe.x - start) / 6 };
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

test('a cat that missed its grab sits down without kicking', async () => {
  const { blows } = await strike('bunnykick', undefined, null, 'back');
  assert.deepEqual(blows.map(b => b.mode), ['off']);
});

for (const name of flurries) {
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

for (const name of ['basketgrab', 'lag', 'tardigrade', 'mantis-shrimp', 'axolotl', 'origami', 'goldtouch']) {
  test(`one short hop gets out of the way of ${name}`, async () => {
    const { blows, back } = await strike(name, undefined, null, 'back');
    assert.deepEqual(blows.map(b => b.mode), ['off']);
    assert.ok(back > 0 && back <= 11, `${back} pixels back`);
  });
}
