import { design, startLive } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { arrive, travelTo } from '../engine/travel.js';
import { duel } from '../engine/fights.js';
import { FLOOR, discoverLedges } from '../engine/world.js';
import { duelOn } from '../engine/duel.js';

const sample = ({ x, y, s, jump, alpha, shape, pose, face, view, rot }) => [x, y, s, jump, alpha, shape, face, view, rot, pose.variant, pose.armL, pose.armR, pose.legs, pose.pack];
async function film(ids, shoot, frames) {
  const designs = Object.fromEntries(ids.map(id => [id, design(id)]));
  const surfaces = [{ id: 'shelf', kind: 'edge', x1: 610, x2: 960, y: 440 }];
  const live = await startLive({ designs, surfaces, options: { companions: ids, alive: false } });
  try {
    await live.step(5);
    const actors = ids.map(id => live.all[id]), hash = createHash('sha256'), ctx = live.canvas.getContext('2d');
    ctx.marks = [];
    actors.forEach((me, i) => arrive(me, { ledge: FLOOR, dx: 280 + 80 * i, rest: 'stand' }));
    shoot(live, actors);
    for (let i = 0; i < frames; i++) {
      await live.step();
      hash.update(JSON.stringify([actors.map(sample), [...ctx.colors].sort(), ctx.marks]));
    }
    assert.deepEqual(live.errors, []);
    assert.ok(actors.every(me => !me.moving));
    assert.equal(duelOn(), null);
    console.log(ids.join(','), hash.digest('hex'));
  } finally { await live.stop(); }
}
for (const id of ['bit', 'clawd', 'chrome', 'duck', 'terminal', 'dog', 'frog', 'fox', 'tux', 'jellyfish']) {
  await film([id], ({ runtime }, [me]) => {
    const ledge = discoverLedges().find(one => one.id === 'shelf');
    assert.ok(ledge);
    runtime.commands.run(me, g => travelTo({ ledge, dx: 170, rest: 'stand' }, g, undefined, true));
  }, 300);
}
await film(['bit', 'duck'], ({ runtime }, [a, b]) => runtime.commands.runPair(a, b, (gA, gB) => duel(gA, gB, { hits: [4, 3] })), 1500);
