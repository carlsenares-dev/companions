import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { duelOn, watch } from '../engine/fights.js';
import { props } from '../engine/stage.js';

const gods = ['ares', 'zeus', 'poseidon', 'clawd', 'aphrodite', 'apollo', 'artemis'];
for (const a of gods) for (const b of gods) if (a !== b) {
  test(`${a} decides the duel against ${b} with one attack`, async () => {
    const world = await live([a, b, 'duck'], { seed: a + b, options: { gatherings: 'never' } });
    try {
      world.place(a, 'floor', 520);
      world.place(b, 'floor', 970);
      world.place('duck', 'floor', 1400);
      await world.play(250);
      const [A, B, C] = [a, b, 'duck'].map(world.me);
      world.runtime.commands.startDuel(A, B);
      await world.until(() => duelOn());
      const D = duelOn(), seen = new Set();
      world.runtime.commands.run(C, g => watch(g, D));
      await world.until(() => D.endAt < Infinity);
      assert.ok(D.gods);
      // (Nothing is under way any more that could still take a hit.)
      for (const f of D.f.values()) f.calm = true;
      await world.until(() => [...D.f.values()].every(f => !f.attack && !f.hurt && !f.heldBy && f.me.anchor), 9000);
      D.f.get(A).hp = gods.indexOf(a) % 2 ? 3 : 2;
      D.f.get(B).hp = 2;
      D.gods.last = A;
      D.endAt = world.now;
      let down = false, knee = false;
      world.runtime.on('drawn', () => {
        if (D.ultra) seen.add(D.ultra);
        down ||= !!(B.pose.sit && B.anchor && D.f.get(B).down);
        knee ||= [...props].some(p => p.kind === 'knee');
      });
      await world.until(() => D.result && A.idle && B.idle && C.idle, 35000);
      assert.deepEqual(world.errors.map(String), []);
      assert.equal(seen.size, 1);
      assert.equal(D.result.winner, A, `${D.result.winner?.design.id} won, ${[...D.f.values()].map(f => `${f.me.design.id} ${f.hp}`)}, last ${D.gods.last?.design.id}, ${D.hits} hits`);
      assert.equal(D.ultra.by, A);
      assert.deepEqual([...D.ultra.struck], [B]);
      assert.ok(down && !knee && !B.pose.sit);
      assert.ok(A.anchor && B.anchor && A.alpha === 1 && B.alpha === 1);
    } finally { await world.close(); }
  });
}
