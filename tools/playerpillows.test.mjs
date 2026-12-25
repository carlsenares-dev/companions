// The pillow fight of the player skins (engine/abilities/playerpillows.js): node --test tools/playerpillows.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { testDesign } from './skin/test-design.mjs';

const context = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: context }) };
globalThis.window = { devicePixelRatio: 1 };

const { env } = await import('../engine/core.js'), { initWorld, discoverLedges } = await import('../engine/world.js'), { makeCompanion } = await import('../engine/companion.js');
const { edgeFor } = await import('../engine/abilities/playerpillows.js');

const S = 4, H = 200, skin = testDesign('gardener');
// windows: { x1, x2, y } in companion pixels, the last one in front; w: the screen's width.
function two(windows, w = 300, on = 0) {
  env.ctx = context(); Object.assign(env, { S, W: w * S, H: H * S });
  initWorld({ snapshot: () => ({ surfaces: windows.map((q, i) => ({ id: `w${i}`, ownerId: `win:${i}`, kind: 'edge', x1: q.x1 * S, x2: q.x2 * S, y: q.y * S })),
    occluders: windows.map((q, i) => ({ id: `win:${i}`, l: q.x1 * S, r: q.x2 * S, t: q.y * S, b: (q.bottom ?? H) * S, z: i + 1 })),
    floor: { y: H * S - 6, x1: 0, x2: w * S }, viewport: { width: env.W, height: env.H } }) });
  const ledge = discoverLedges().find(l => l.id === `w${on}`), q = windows[on];
  return [0.35, 0.65].map(k => Object.assign(makeCompanion(skin, S), { x: (q.x1 + k * (q.x2 - q.x1)) * S, y: q.y * S, anchor: { ledge, dx: k * (q.x2 - q.x1) * S, rest: 'stand' } }));
}

test('it falls off the end that has room for the pool', () => {
  assert.equal(edgeFor(...two([{ x1: 60, x2: 220, y: 100 }])).dir, -1);              // (both ends do: the nearer one)
  assert.equal(edgeFor(...two([{ x1: 0, x2: 160, y: 100 }])).dir, 1);
  assert.equal(edgeFor(...two([{ x1: 130, x2: 298, y: 100 }])).dir, -1);
});

test('no window top it can fall off, no fight', () => {
  assert.equal(edgeFor(...two([{ x1: 0, x2: 300, y: 100 }])), null, 'as wide as the screen');
  assert.equal(edgeFor(...two([{ x1: 60, x2: 220, y: 185 }])), null, 'hardly a drop');
  assert.equal(edgeFor(...two([{ x1: 60, x2: 220, y: 12 }])), null, 'no room for their heads');
  assert.equal(edgeFor(...two([{ x1: 100, x2: 140, y: 100 }])), null, 'too narrow for two');
});

test('it lands on what is under it out there, in sight', () => {
  const place = edgeFor(...two([{ x1: 0, x2: 150, y: 80 }, { x1: 120, x2: 300, y: 140 }]));
  assert.equal(place.below.id, 'w1', 'another window');
  assert.equal(edgeFor(...two([{ x1: 0, x2: 150, y: 80 }, { x1: 120, x2: 190, y: 12 }])), null, 'a window in front of the end');
  assert.equal(edgeFor(...two([{ x1: 0, x2: 150, y: 80 }, { x1: 158, x2: 290, y: 12 }])), null, 'a window in front of where it lands');
});

test('the window goes away as the first one plunges: the other falls too, it doesn\'t wait up there', async () => {
  const { makeStage, props } = await import('./lib/pretend-stage.mjs'), { fight } = await import('../engine/abilities/playerpillows.js');
  const { hooks } = await import('../engine/acts.js'), { testDesign } = await import('./skin/test-design.mjs');
  const { loadAbilities } = await import('../engine/abilities.js'), someone = testDesign('gardener');
  await loadAbilities({ [someone.id]: someone });
  for (const deep of [4, 40, 90]) {                          // (how far down the first one is by then, its pixels)
    const stage = makeStage({ s: 4, w: 300, h: 200, seed: 5, windows: [{ id: 'w', x1: 0, x2: 120, rise: 94, foot: 40 }] });
    try {
      const me = stage.add(someone, 'w', 80), friend = stage.add(someone, 'w', 55), top = me.y, place = edgeFor(me, friend);
      assert.ok(place, 'there is room for a fight');
      hooks.playWith(me, [friend], gs => fight(gs, place));
      assert.ok(await stage.play(20000, () => me.y > top + deep * 4), 'it falls off the edge');
      stage.wins.length = 0;
      const gone = stage.now();
      assert.ok(await stage.play(700, () => friend.y > top + 4), `${deep} down: the other is still up there ${Math.round(stage.now() - gone)} ms later`);
      assert.ok(await stage.play(20000, () => !me.busy && !friend.busy), `${deep} down: still busy`);
      if (stage.errors.length) throw stage.errors[0];
      for (const who of [me, friend]) assert.equal(who.anchor?.ledge.id, 'floor', `${deep} down: on the floor`);
      await stage.play(5000, () => false);
      assert.deepEqual([...props].map(p => p.kind), [], `${deep} down: nothing left behind`);
    } finally { stage.done(); }
  }
});

test('picked up while the other is still on its way, and dropped back there: it stays where it landed', async () => {
  const { makeStage, hooks } = await import('./lib/pretend-stage.mjs'), { fight } = await import('../engine/abilities/playerpillows.js');
  const { testDesign } = await import('./skin/test-design.mjs'), someone = testDesign('gardener');
  const stage = makeStage({ s: 4, w: 300, h: 200, seed: 3, windows: [{ id: 'w', x1: 0, x2: 120, rise: 94, foot: 40 }] });
  try {
    const me = stage.add(someone, 'w', 108), friend = stage.add(someone, 'w', 12), place = edgeFor(me, friend);
    assert.ok(place, 'there is room for it');
    hooks.playWith(me, [friend], gs => fight(gs, place));
    assert.ok(await stage.play(5000, () => me.anchor && !me.moving && friend.moving), 'it is there first');
    stage.pickUp(me);
    await stage.play(100, () => false);
    stage.letGo(me);
    assert.ok(await stage.play(30000, () => !me.busy && !friend.busy), 'both are free again');
    await stage.play(1000, () => false);
    if (stage.errors.length) throw stage.errors[0];
    for (const who of [me, friend]) { assert.ok(who.anchor, `${who === me ? 'it' : 'the other'} stands on something`); assert.equal(who.moving, false); }
  } finally { stage.done(); }
});
