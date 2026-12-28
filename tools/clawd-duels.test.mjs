// Both of Clawd's last resorts in the runtime, with a window that goes away and with another god.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { scene, feet } from './lib/ultra-bystanders.mjs';
import { props } from '../engine/stage.js';
import { duelOn } from '../engine/duel.js';

const { ultraOnce } = await import('../engine/fights.js');

test('a watcher running on a window falls from there when it closes during the charge', async () => {
  await scene('clawd', async ({ world, C, D, floorY }) => {
    await world.until(() => C.moving && D.ultra.claimed.has(C));
    assert.equal(C.along?.id, 'shelf');
    const y = feet(C), gen = C.gen;
    world.screen.surfaces.length = 0;
    await world.frame();
    assert.ok(Math.abs(feet(C) - y) < 4 * C.s);
    await world.until(() => C.gen !== gen && feet(C) > y + 10);
    assert.ok(feet(C) < floorY);
    await world.until(() => !D.ultra.on, 13000);
    assert.ok(!D.ultra.struck.has(C));
    assert.deepEqual(world.errors.map(String), []);
  }, { name: 'ultrathink' });
});

test('ultracode: beside or over the other one near the top of the screen Clawd is never pushed from one place to another', async () => {
  for (const [id, from, to, y] of [['robot', 160, 496, 90], ['bit', 272, 384, 81], ['robot', 1264, 1088, 117]]) {
    const world = await live(['clawd', id], { surfaces: [{ id: 'high', kind: 'edge', x1: 20, x2: 1580, y }], seed: `${id} ${from}`, options: { gatherings: 'never' } });
    try {
      world.place('clawd', 'high', from);
      world.place(id, 'high', to);
      const clawd = world.me('clawd'), other = world.me(id);
      await world.until(() => clawd.idle && other.idle);
      let D, over = false, last = null, most = 0;
      world.runtime.commands.runPair(clawd, other, async (gA, gB) => {
        const all = ultraOnce(gA, gB, { ultra: 'ultracode' });
        D = duelOn();
        await all;
        over = true;
      });
      world.runtime.on('drawn', () => {
        if (!D?.ultra?.on) return;
        const at = [clawd.x, feet(clawd)];
        if (last) most = Math.max(most, Math.hypot(at[0] - last[0], at[1] - last[1]));
        last = at;
      });
      await world.until(() => over, 40000);
      assert.ok(D.ultra.struck.has(other));
      assert.ok(most > 0 && most < 22 * clawd.s, `beside ${id}: ${Math.round(most)} pixels from one picture to the next`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

for (const name of ['ultracode', 'ultrathink']) test(`${name} releases its opponent before a friendly or evil knockout and leaves only the winner's hit after a miss`, async () => {
  for (const evil of [null, 'zeus', 'clawd']) for (const tries of [true, false]) {
    const world = await live(['clawd', 'zeus'], { alive: !!evil, seed: `${name} ${evil} ${tries}`, options: { gatherings: 'never' } });
    try {
      world.place('clawd', 'floor', 520);
      world.place('zeus', 'floor', 970);
      await world.play(250);
      const clawd = world.me('clawd'), zeus = world.me('zeus');
      if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
      world.runtime.commands.startDuel(clawd, zeus);
      await world.until(() => duelOn()?.endAt < Infinity);
      const D = duelOn(), loss = tries ? clawd : zeus, win = tries ? zeus : clawd;
      for (const f of D.f.values()) f.calm = true;
      await world.until(() => [...D.f.values()].every(f => !f.attack && !f.hurt && !f.heldBy && f.me.anchor && !f.me.moving), 9000);
      D.f.get(clawd).ultra = name;
      D.f.get(win).hp = 3;
      D.f.get(loss).hp = 2;
      D.gods.tries = tries;
      D.endAt = world.now;
      const attacks = new Set();
      let held = false, early = false, sat = false, popped = false, played = false;
      world.runtime.on('drawn', () => {
        const U = D.ultra;
        if (!U) return;
        attacks.add(U);
        played ||= [...props].some(p => p.kind === name);
        if (!tries && U.on && U.claimed.has(zeus) && !U.struck.has(zeus)) {
          held = true;
          early ||= !!(zeus.pose.sit || D.f.get(zeus).down || zeus.alpha < 0.5);
        }
        sat ||= !!(loss.pose.sit && loss.anchor && D.f.get(loss).down);
        popped ||= !!D.result && loss.alpha === 0;
      });
      const pops = loss.design.id === evil;
      await world.until(() => D.result && !duelOn() && (pops ? popped && !loss.evil && loss.alpha === 1 : sat), 45000);
      assert.deepEqual([...attacks].map(u => [u.by.design.id, u.struck.size]), tries ? [['clawd', 0], ['zeus', 1]] : [['clawd', 1]]);
      assert.deepEqual([played, held, early, popped], [true, !tries, false, pops]);
      assert.equal(D.result.winner.design.id, win.design.id);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});
