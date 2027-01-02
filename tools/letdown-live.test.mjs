import test from 'node:test';
import assert from 'node:assert/strict';
import { startLive } from './live-runtime.mjs';
import { designs, falls, ways } from './lib/ways-down.mjs';
import { fallDown, travelTo, wayDown } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';
import { props } from '../engine/stage.js';

const anybody = ways.zombie ? 'zombie' : Object.keys(ways)[0];
const surface = (id, y, x1 = 150) => ({ id, kind: 'edge', ownerId: id, x1, x2: 1050, y, sit: false });

async function run(id, { early, dy, trip, hand }) {
  const high = surface('high', 140), low = surface('low', 720);
  // The host offers a line that accepts a drop as a by-hand edge (nearestSurface in world.js).
  if (hand) Object.assign(low, { byHand: true, s: 2 });
  const live = await startLive({ designs: { [id]: designs[id] }, options: { gatherings: 'never', alive: false, companions: [id] },
    surfaces: trip ? [high, low] : [low] });
  const me = live.all[id], { step, until, runtime, screen } = live;
  try {
    await step(3);
    assert.equal(wayDown(me), ways[id]);
    let finished = false;
    runtime.commands.run(me, async g => {
      Object.assign(me, { x: 600, y: 140, anchor: null });
      if (trip) {
        const ledge = discoverLedges().find(l => l.id === 'low');
        await travelTo({ ledge, dx: 480, rest: 'stand' }, g, ways[id]);
      } else await fallDown(g, { dropped: true, byHand: hand });
      finished = true;
    });
    assert.ok(await until(() => me.fall?.own && me.y > 260, 100), 'started ' + id);
    if (early) screen.surfaces = [low, surface('mid', 490)];
    if (dy) screen.surfaces = [{ ...low, x1: low.x1 + 40, x2: low.x2 + 40, y: low.y + dy }];
    for (let k = 0; k < 420 && !finished; k++) {
      const { x, y, s } = me;
      await step();
      const speed = falls(id) ? 350 : 85;
      assert.ok(Math.abs(me.y - y) <= s * (1.5 + speed * 0.033), id + ' jumped from ' + y + ' to ' + me.y);
      assert.ok(Math.abs(me.x - x) <= s * (1.5 + 65 * 0.033), id + ' moved from ' + x + ' to ' + me.x);
    }
    assert.deepEqual(live.errors, []);
    assert.ok(finished, 'landed ' + id);
    assert.equal(me.anchor?.ledge.id, early ? 'mid' : 'low');
    assert.equal(me.y, early ? 490 : 720 + (dy ?? 0));
    assert.equal(me.x, trip ? 670 : 600);
    assert.equal(me.rot, 0);
    assert.equal(me.jump, 0);
    assert.ok(!me.fall);
    assert.ok(![...props].some(p => p.owner === me));
  } finally { await live.stop(); }
}

for (const id of Object.keys(ways)) {
  test(id + ' lands on a surface that appears on the way', () => run(id, { early: true }));
  test(id + ' follows a moving surface', () => run(id, { dy: -30 }));
}
test('a surface moves away during a fall', () => run(anybody, { dy: 30 }));
test('a trip follows the same spot as it moves sideways and down', () => run(anybody, { trip: true, dy: 30 }));
test('a drop by hand onto a line of text', () => run(anybody, { hand: true }));
