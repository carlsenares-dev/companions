import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { ability } from '../engine/abilities.js';
import { clicked } from '../engine/acts.js';
import { can, ownTravel } from '../engine/catalog.js';
import * as fx from '../engine/particles.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';

test('a drop across an ordinary edge works with a fresh or reused surface id', async () => {
  const edge = { id: 'edge', kind: 'edge', x1: 200, x2: 800, y: 400 };
  const live = await startLive({ designs: { bit: design('bit') },
    options: { alive: false, companions: ['bit'] }, surfaces: [{ ...edge, byHand: true, near: 8 }] });
  const { runtime, screen, until, all: { bit } } = live;
  try {
    assert.ok(await until(() => bit.idle));
    const handle = discoverLedges({ byHand: true }).find(l => l.id === edge.id);
    assert.equal(handle.near, 8);
    for (const id of ['fresh', edge.id]) {
      screen.surfaces = [{ ...edge, id }];
      if (id === edge.id) assert.equal(discoverLedges().find(l => l.id === id), handle);
      const y = edge.y + 15 - (bit.shape.bh + bit.shape.leg) * bit.s;
      assert.equal(runtime.commands.drop('bit', { x: 500, y }), true);
      assert.ok(await until(() => bit.idle));
      assert.equal(bit.anchor?.ledge.id, id);
    }
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});

test('a companion with all its own travel switched off uses the plain floor fallback', async () => {
  const live = await startLive({ designs: { ghost: design('ghost') },
    options: { alive: false, companions: ['ghost'] } });
  const { runtime, until, all: { ghost } } = live;
  const ways = ownTravel(ghost.design);
  const trip = ability(ways[0]), original = trip.travel;
  let calls = 0;
  trip.travel = async () => { calls++; };
  try {
    assert.ok(await until(() => ghost.idle));
    runtime.setCompanion('ghost', { does: Object.fromEntries(ways.map(way => [way, false])) });
    assert.ok(ways.every(way => !can(ghost, way)));
    const goal = ghost.x < 600 ? 800 : 400;
    runtime.commands.run(ghost, g => travelTo({ ledge: FLOOR, dx: goal, rest: 'stand' }, g, 'walk'));
    assert.ok(await until(() => ghost.idle));
    assert.equal(calls, 0);
    assert.equal(ghost.x, goal);
    assert.deepEqual(live.errors, []);
  } finally { trip.travel = original; await live.stop(); }
});

test('Show me reports when a known companion or its partner cannot be downloaded', async () => {
  const asked = [];
  const live = await startLive({ designs: { elf: design('elf') },
    catalog: ['elf', 'duck', 'santa'].map(id => ({ id, name: id })),
    load: async ids => { asked.push(...ids); throw new Error('Offline'); },
    options: { alive: false, companions: ['elf'] } });
  const { runtime } = live;
  try {
    const failed = { played: false, reason: 'failed' };
    const answers = await Promise.allSettled([
      runtime.showMe.play('duck', 'think'),
      runtime.showMe.play('elf', 'helpsanta'),
    ]);
    assert.deepEqual(answers, [failed, failed].map(value => ({ status: 'fulfilled', value })));
    assert.deepEqual(asked.sort(), ['duck', 'santa']);
    await assert.rejects(runtime.showMe.play('unknown', 'think'), /Unknown companion/);
  } finally { await live.stop(); }
});

for (const interruption of ['removal', 'pickup', 'none']) {
  test(`delayed click hearts after a clock jump with ${interruption}`, async () => {
    const live = await startLive({ designs: { bit: design('bit') },
      options: { alive: false, companions: ['bit'] } });
    const { runtime, step, until, all: { bit } } = live;
    try {
      assert.ok(await until(() => bit.idle));
      fx.clear();
      runtime.commands.run(bit, clicked);
      assert.ok(await until(() => fx.count() > 0));
      assert.equal(fx.count(), 1);
      if (interruption === 'removal') runtime.removeDesign('bit');
      if (interruption === 'pickup') assert.ok(runtime.commands.hold('bit', { x: 500, y: 200, pointerId: 1 }));
      fx.clear();
      await step(1, 3_600_000);
      assert.equal(fx.count(), interruption === 'none' ? 2 : 0);
      assert.deepEqual(live.errors, []);
    } finally { await live.stop(); }
  });
}
