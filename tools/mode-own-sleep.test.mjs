import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids, WINDOW } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { ability, BUILT_IN } from '../engine/abilities.js';
import { sleepStyle } from '../engine/catalog.js';
import { trips } from '../engine/mode-trips.js';

const player = 'skin-gardener';
designs[player] = testDesign('gardener');
let start = 100000;

// Begin life already tired, on the floor 400 points from its left end.
// Give the two that hang an actual underside with room below it.
async function tired(id, mode, size, u, check, x = 400) {
  const screen = {
    viewport: { width: 1600 * u, height: 900 * u, dpr: 1 },
    surfaces: [{ ...WINDOW, x1: 100 * u, x2: 1500 * u, y: 300 * u }],
    undersides: [{ id: 'window:under', ownerId: 'window', x1: 100 * u, x2: 1500 * u, y: 640 * u, room: 240 * u }],
    floor: { y: 880 * u }, occluders: [],
  };
  const w = await live([id], { size, start: start += 1e6, options: { mode, pixelScale: u },
    host: { world: { snapshot: () => screen } } });
  const me = w.me(id);
  try {
    await w.until(() => me.idle);
    w.place(id, 'floor', x * u);
    let begun = 0, napping = false;
    Object.defineProperty(me, 'napping', {
      get() { return napping; },
      set(value) { if (value && !napping) begun++; napping = value; },
    });
    if (id === 'bat') me.pose.form = 'vampire';
    w.send({ type: 'idle', ms: 301000 });
    w.runtime.setOptions({ alive: true });
    await check(w, me, () => begun);
  } finally { await w.close(); assert.deepEqual(w.errors, []); }
}

for (const id of [...ids, player]) {
  const style = sleepStyle(designs[id]);
  if (BUILT_IN.has(style)) continue;
  test('first nap for ' + id, async t => {
    const plan = t.mock.method(trips, 'plan');
    for (const [mode, size] of [['ambient', 4], ['relaxed', 8]]) for (const u of [1, 2]) {
      plan.mock.resetCalls();
      await tired(id, mode, size, u, async (w, me, begun) => {
        const where = id + ' ' + mode + ' at scale ' + u;
        assert.ok(ability(style)?.sleep, style);
        for (const end = w.now + 20000; !me.sleeping && w.now < end;) await w.frame(40);
        assert.ok(me.sleeping, 'still awake after 20 seconds, ' + where + ', attempts ' + begun());
        assert.equal(begun(), 1, where);
        assert.ok(!me.napLater, where);
        if (['bat', 'ghost', 'spark', 'jellyfish'].includes(id)) {
          assert.deepEqual(plan.mock.calls.map(call => call.result), [false], where);
          assert.equal(me.anchor?.ledge.id, 'floor');
          assert.equal(me.x, 400 * u);
        }
        if (id === 'bat') {
          assert.equal(plan.mock.calls[0].arguments[1].rest, 'hang');
          assert.equal(me.pose.form, null);
          assert.equal(me.pose.variant, 'wrap');
        }
      });
    }
  });
}

test('a lost landing before sleep delays the next nap by a minute', async t => {
  // At x=140 the corner is only 104 points away. Lose it after a real flight.
  const land = t.mock.method(trips, 'land', () => undefined);
  await tired('spark', 'ambient', 4, 1, async (w, me, begun) => {
    await w.until(() => land.mock.callCount(), 10000);
    const flight = me.gen;
    await w.until(() => me.gen !== flight, 2000);
    assert.equal(me.napLater, w.now + 60000, 'lost landing needs a minute before another nap');
    land.mock.restore();
    await w.play(59000, 100);
    assert.equal(begun(), 1);
    assert.ok(!me.sleeping);
  }, 140);
});

test('a refused walk to a branch leaves the sloth snug on the floor', async t => {
  const plan = t.mock.method(trips, 'plan', () => false);
  await tired('sloth', 'ambient', 4, 1, async (w, me) => {
    for (const end = w.now + 20000; !me.sleeping && w.now < end;) await w.frame(40);
    assert.ok(me.sleeping, 'the sloth could not settle after a refused walk');
    assert.equal(plan.mock.callCount(), 1);
    assert.equal(me.anchor?.ledge.id, 'floor');
    assert.equal(me.pose.variant, 'snug');
  });
});
