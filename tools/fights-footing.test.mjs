// Nobody in a duel is ever put somewhere: whoever a big attack lets go of in the air, and whoever is left when a duel is called off,
// comes down from where it was last seen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { feet, scene, steps } from './lib/ultra-bystanders.mjs';

const { duelOn } = await import('../engine/duel.js');
const { animate, wait } = await import('../engine/core.js');
const { spotPoint } = await import('../engine/companion.js');
const { clockNow } = await import('../engine/clock.js');

const FALL = 5;                            // the most a frame of a fall is here (its own pixels)
const UP = 160;

// Lifts all it is aimed at, a bit to the side as well, by how high they are (y) or by a jump, and lets go of them up there.
const lifts = by => async (g, targets, strike) => {
  const from = targets.map(o => ({ x: o.x, y: o.y }));
  for (const o of targets) {
    strike.claim?.(o);
    Object.assign(o, { moving: true, anchor: null, dest: null });
  }
  await animate(500, g, t => targets.forEach((o, i) => {
    o.x = from[i].x + 40 * t;
    if (by === 'jump') o.jump = UP * t; else o.y = from[i].y - UP * t;
  }));
  targets.forEach(o => strike(o));
  await wait(200, g);
};
// Follows whoever is given down to the ground: falls(me, pixels, its height) for each frame.
function landing(world, cast, note) {
  const faults = [];
  steps(world, cast, (me, far) => { if (far > FALL * me.s) faults.push(`${me.design.id} went ${far.toFixed()} px in a frame, ${note()}`); });
  return faults;
}

for (const by of ['y', 'jump']) for (const friendly of [true, false]) {
  test(`whoever is struck up in the air (${by}) comes down from there before it sits, ${friendly ? 'between friends' : 'and pops'}`, async () => {
    await scene('ares', async ({ world, D, B, C, E }) => {
      const faults = landing(world, [B, C, E], () => (D.ultra.on ? 'the attack still on' : 'the attack over')), high = new Set(), sat = new Set();
      world.runtime.on('drawn', () => {
        for (const me of [B, C, E]) {
          const at = me.anchor && spotPoint(me, me.anchor);
          if (me.alpha > .5 && (!at || at.y - feet(me) > 20)) high.add(me.design.id);
          if (!me.pose.sit || me.alpha < .5) continue;
          sat.add(me);
          if (!at || at.y - feet(me) > 4 * me.s) faults.push(`${me.design.id} sits in the air`);         // (a hiccup lifts it a little)
        }
      });
      await world.until(() => D.result && [B, C, E].every(me => me.idle), 35000);
      assert.deepEqual(faults, []);
      assert.deepEqual([...high].sort(), [B, C, E].map(me => me.design.id).sort(), 'all of them were up in the air');
      if (friendly) assert.ok(sat.has(B));
      assert.deepEqual(world.errors.map(String), []);
      for (const me of [B, C, E]) assert.ok(me.anchor && me.alpha === 1 && !me.rot && !me.jump, me.design.id);
    }, { ultra: lifts(by), during: ({ D }) => { D.friendly = friendly; } });
  });
}

for (const all of [true, false]) {
  test(`whoever an attack takes hold of and lifts in its first moment does nothing of its own until it is struck${all ? ', nor do the others it is aimed at' : ''}`, async () => {
    const faults = [];
    await scene('ares', async ({ world, D, B }) => {
      await world.until(() => D.ultra.struck.has(B), 5000);
      await world.until(() => D.result && B.idle, 35000);
      assert.deepEqual(faults, []);
      assert.deepEqual(world.errors.map(String), []);
    }, { all, during() {}, ultra: async (g, targets, strike) => {
      const held = targets.map(o => {
        strike.claim?.(o);
        Object.assign(o, { moving: true, anchor: null, dest: null, y: o.y - 120 });
        o.pose.armL = 'hold';
        return { o, x: o.x, y: o.y };
      });
      const t0 = clockNow();
      await animate(1800, g, () => {
        for (const { o, x, y } of held) if (o.x !== x || o.y - o.jump !== y || o.pose.armL !== 'hold') faults.push(`${o.design.id} after ${Math.round(clockNow() - t0)} ms: ${Math.round(o.y - o.jump - y)} px off, its arm ${o.pose.armL}`);
      });
      targets.forEach(o => strike(o));
    } });
  });
}

// What ends a duel in the middle of a big attack, or right after it.
const cuts = {
  'something else to do': (world, me) => { world.runtime.commands.run(me, async () => {}); },
  'off the screen': (world, me) => { world.runtime.setOnScreen(me.design.id, false); },
  'in the hand': (world, me) => { assert.ok(world.runtime.commands.hold(me.design.id, { x: me.x, y: feet(me) - 40, pointerId: 1 })); },
};
for (const [how, cut] of Object.entries(cuts)) for (const who of ['A', 'B']) for (const when of [200, 400, 'over']) {
  test(`everybody falls from where they were seen: ${who} ${how}, ${when === 'over' ? 'once the attack is over' : `${when} ms into it`}`, async () => {
    await scene('ares', async stage => {
      const { world, D, B, C, E } = stage;
      if (when === 'over') await world.until(() => !D.ultra.on, 3000); else await world.play(when);
      const up = [B, C, E].filter(me => me.alpha > .5 && !me.anchor), heights = new Map(up.map(me => [me, feet(me)])), began = new Map();
      assert.ok(up.includes(B));
      const picked = how === 'in the hand' ? stage[who] : null, faults = landing(world, [stage.A, B, C, E].filter(me => me !== picked), () => 'cut');
      let frame = 0;
      world.runtime.on('drawn', () => { frame++; for (const me of up) if (!began.has(me) && feet(me) > heights.get(me) + .5) began.set(me, frame); });
      cut(world, stage[who]);
      await world.play(600);
      if (picked) world.send({ type: 'cancel', pointerId: 1, x: picked.x, y: 200 });
      await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 35000);
      assert.deepEqual(faults, []);
      // (Each that is still there falls with the others, none a while after them: a fighter at once, whoever watches as soon as the attack has ended.)
      const first = up.filter(me => me !== stage[who]).map(me => began.get(me));
      assert.ok(Math.max(...first) - Math.min(...first) <= 4, `they began to fall in frames ${first}`);
      for (const me of world.runtime.inspect.cast) assert.ok(me.anchor && me.alpha === 1 && !me.rot && !me.jump && me.s === stage.own.get(me).s, me.design.id);
      assert.deepEqual(world.errors.map(String), []);
    }, { ultra: async (g, targets, strike) => {
      // (Whatever it had them up with is put back at once as it ends: that isn't where they were seen.)
      const from = targets.map(o => ({ x: o.x, y: o.y, anchor: o.anchor }));
      try { await lifts('jump')(g, targets, when === 'over' ? strike : Object.assign(() => false, strike)); }
      finally { if (when !== 'over') targets.forEach((o, i) => Object.assign(o, { ...from[i], jump: 0, moving: false })); }
    } });
  });
}

// One that hovers in an ordinary duel, and the other is gone from one moment to the next.
for (const [id, other] of [['bee', 'bit'], ['jellyfish', 'cat']]) for (const how of Object.keys(cuts)) {
  test(`${id} in the air comes down from there when ${other} is ${how}`, async () => {
    let seen = 0;
    for (const moment of [1, 2, 3, 4]) {
      const world = await live([id, other], { seed: `${id}:${moment}`, options: { gatherings: 'never' } });
      try {
        world.place(id, 'floor', 560);
        world.place(other, 'floor', 940);
        await world.play(200);
        const [A, B] = [id, other].map(world.me);
        world.runtime.commands.startDuel(A, B);
        await world.until(() => duelOn()?.endAt < Infinity, 9000);
        await world.play(700 * moment);
        await world.until(() => !duelOn() || duelOn().result || (A.jump > 9 * A.s && !duelOn().f.get(A).heldBy), 40000);
        if (!duelOn() || duelOn().result) continue;                       // (it was over before)
        seen++;
        const faults = landing(world, [A], () => `${moment}`);
        cuts[how](world, B);
        await world.play(500);
        if (how === 'in the hand') world.send({ type: 'cancel', pointerId: 1, x: B.x, y: 200 });
        await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 35000);
        assert.deepEqual(faults, []);
        assert.ok(A.anchor && A.alpha === 1 && !A.rot);
        assert.deepEqual(world.errors.map(String), []);
      } finally { await world.close(); }
    }
    assert.ok(seen >= 3, `${seen} of 4 up in the air`);
  });
}
