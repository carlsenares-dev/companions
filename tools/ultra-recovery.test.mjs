import assert from 'node:assert/strict';
import test from 'node:test';
import { scene } from './lib/ultra-bystanders.mjs';
import { tick } from '../engine/core.js';
import { watch } from '../engine/fights.js';

test('a strike reports whether it landed and cannot hit someone whose run changed', async () => {
  let strike, finished = false;
  const ultra = async (g, targets, hit) => {
    strike = hit;
    while (!finished) await tick(g);
  };
  await scene('ares', async ({ world, runtime, A, B, C, E, D }) => {
    assert.equal(strike(B), true, 'the opponent took the blow');
    assert.equal(strike(B), false, 'the same target cannot take it twice');
    assert.equal(strike(A), false, 'the attacker was never a target');
    const rewatch = async me => {
      let started = false;
      runtime.commands.run(me, g => { started = true; return watch(g, D); });
      await world.until(() => started && D.watchers.has(me));
    };
    await rewatch(C);
    await rewatch(E);
    assert.equal(strike(C), false, 'another run stays out of reach, even while watching');
    finished = true;
    await world.until(() => !D.ultra.on);
    assert.deepEqual([...D.ultra.struck], [B], 'the strikes still due skip the new watcher runs');
  }, { ultra });
});

test('an interrupted attack restores unstruck spectators and drops them from where they were', async () => {
  const tint = color => color, attackTint = () => '#ff0000';
  const ultra = async (g, [, C, E]) => {
    Object.assign(C, { alpha: 0, tint: attackTint, rot: 1, rotAround: 'center', s: 14, moving: true, anchor: null, y: 650 });
    C.shape.bh = 1;
    C.target.bh = 1;
    Object.assign(E, { sink: 3, y: E.y + 35, moving: true, anchor: null });
    while (true) await tick(g);
  };
  await scene('ares', async ({ world, runtime, A, C, E, D, own, floorY }) => {
    runtime.setOnScreen(A.design.id, false);
    await world.until(() => C.alpha === 1 && C.tint === tint, 1000);
    assert.ok(C.y < floorY && C.y >= 650 && C.moving, 'still falling from its visible height');
    assert.equal(C.rot, 0);
    assert.equal(C.s, own.get(C).s);
    assert.equal(C.look.color, own.get(C).color);
    assert.equal(C.shape.bh, own.get(C).front.bh);
    assert.equal(E.sink, 0);
    assert.equal(E.y, floorY);
    assert.equal(E.anchor?.ledge.id, 'floor');
    await world.until(() => !D.ultra.on && C.anchor?.ledge.id === 'floor');
    assert.equal(C.y, floorY);
    assert.equal(C.rotAround, 'feet');                        // (on its way down it turns as that way has it)
    assert.deepEqual(world.errors, []);
  }, {
    prepare: ({ runtime, C }) => {
      runtime.setCompanion(C.design.id, { skin: 'pirate', size: 2 });
      assert.equal(runtime.getCompanion(C.design.id).skin, 'pirate');
      assert.equal(runtime.getCompanion(C.design.id).size, 2);
      C.tint = tint;
    },
    ultra,
  });
});

test('recovery leaves the body and pose to a new run or the hand', async () => {
  let done = false;
  const ultra = async (g, [, , E]) => {
    E.tint = () => '#ff0000';
    while (!done) await tick(g);
  };
  await scene('ares', async ({ world, runtime, C, E, D, own }) => {
    const tint = () => '#258060';
    const pose = { rot: 0.4, rotAround: 'top', alpha: 0.75, s: 5, tint };
    runtime.commands.run(C, async g => {
      Object.assign(C, pose, { moving: true, anchor: null });
      C.pose.eyes = 'down';
      while (true) await tick(g);
    }, { snap: false });
    await world.frame();
    const drop = world.pickUp(E.design.id);
    await world.until(() => C.tint === tint && E.held);
    await world.play(100);                    // (the hand has it up)
    const held = { x: E.x, y: E.y, s: E.s, rotAround: E.rotAround };
    done = true;
    await world.until(() => !D.ultra.on);
    for (const [field, value] of Object.entries(pose)) assert.equal(C[field], value, field);
    assert.equal(C.pose.eyes, 'down');
    assert.ok(E.held);
    for (const [field, value] of Object.entries(held)) assert.equal(E[field], value, field);
    assert.equal(E.tint, own.get(E).tint, 'the hand no longer inherits the attack tint');
    drop();
  }, { ultra });
});
