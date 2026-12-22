// The race over two bridges of the player skins (engine/abilities/playerrace.js): node --test tools/playerrace.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { testDesign } from './skin/test-design.mjs';

const context = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: context }) };
globalThis.window = { devicePixelRatio: 1 };

const { env } = await import('../engine/core.js'), { initWorld, discoverLedges } = await import('../engine/world.js'), { makeCompanion } = await import('../engine/companion.js');
const { trackFor } = await import('../engine/abilities/playerrace.js');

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

// Where a point of the race is on screen, in companion pixels: so far from the edge it starts at.
const from = (track, r) => { const q = track.ledge.geom(); return ((track.dir > 0 ? q.x2 : q.x1) / S) + track.dir * r; };

test('over to the other window when one is in reach', () => {
  const track = trackFor(...two([{ x1: 10, x2: 90, y: 100, bottom: 160 }, { x1: 200, x2: 290, y: 106, bottom: 160 }]));
  assert.equal(track.dir, 1);
  assert.equal(track.finish.ledge.id, 'w1');
  assert.equal(track.pool.ledge.id, 'floor', 'the pool goes between them');
});

test('without one, down to the floor, all of it on the screen', () => {
  for (const [x1, x2] of [[0, 80], [100, 200], [225, 298]]) {
    const track = trackFor(...two([{ x1, x2, y: 100, bottom: 160 }]));
    if (x1 === 100) { assert.equal(track, null, 'too little room on either side'); continue; }
    assert.equal(track.finish.ledge.id, 'floor');
    const end = from(track, track.n * 10 + 12);
    assert.ok(end > 8 && end < 292, `the finish is at ${end}`);
  }
});

test('no race without open air, a fall or headroom', () => {
  assert.equal(trackFor(...two([{ x1: 0, x2: 80, y: 180 }])), null, 'hardly a fall');
  assert.equal(trackFor(...two([{ x1: 0, x2: 80, y: 40 }])), null, 'no headroom for the upper bridge');
  assert.equal(trackFor(...two([{ x1: 0, x2: 40, y: 100 }])), null, 'no room for the two of them and the stairs');
  assert.equal(trackFor(...two([{ x1: 0, x2: 80, y: 100 }, { x1: 110, x2: 298, y: 30 }])), null, 'a window in the way');
});

// On a stage with a clock: its window goes away `at` ms into it, on the way up or later.
test('the window goes away in the middle of it: both fall, and are free again', async () => {
  const { makeStage, hooks, props } = await import('./lib/pretend-stage.mjs'), { race } = await import('../engine/abilities/playerrace.js');
  for (const at of [100, 400, 633, 900, 1500, 2500, 4000, 5500, 8000, 11000]) {
    const stage = makeStage({ s: S, w: 300, h: 200, seed: at, windows: [{ id: 'w', x1: 0, x2: 80, rise: 94, foot: 40 }] });
    try {
      // (Both where they start from already.)
      const me = stage.add(skin, 'w', 71), friend = stage.add(skin, 'w', 33), track = trackFor(me, friend), t0 = stage.now();
      assert.ok(track, 'there is room for a race');
      hooks.playWith(me, [friend], gs => race(gs, track));
      let hung = 0;                                        // (how long either is still up there, frame by frame)
      const over = await stage.play(24000, () => {
        const el = stage.now() - t0;
        if (el > at) stage.wins.length = 0;
        if (el > at + 100 && [me, friend].some(o => !o.jump && Math.abs(o.y - 100 * S) < 1)) hung += 1000 / 60;
        return el > at + 200 && !me.busy && !friend.busy;
      });
      if (stage.errors.length) throw stage.errors[0];
      assert.ok(over, `${at} ms: still busy`);
      // (Later it's out on its own blocks, and goes on.)
      if (at < 1000) assert.ok(hung < 700, `${at} ms: in the air for ${Math.round(hung)} ms`);
      for (const who of [me, friend]) assert.equal(who.anchor?.ledge.id, 'floor', `${at} ms: down on the floor`);
      await stage.play(4000, () => false);
      assert.deepEqual([...props].map(p => p.kind), [], `${at} ms: nothing left behind`);
    } finally { stage.done(); }
  }
});

test('what it was going to land on goes away: it comes down right there, not off to the side', async () => {
  const { landingAt } = await import('../engine/abilities/playerplunge.js');
  const [me] = two([{ x1: 10, x2: 90, y: 60, bottom: 90 }, { x1: 100, x2: 220, y: 120 }]);
  const low = discoverLedges().find(l => l.id === 'w1'), at = landingAt(me, { ledge: low, dx: 60 * S });
  assert.deepEqual(at(), { x: 160 * S, y: 120 * S });
  const floor = H * S - 6;
  two([{ x1: 10, x2: 90, y: 60, bottom: 90 }]);
  assert.equal(low.geom(), null);
  assert.deepEqual(at(), { x: 160 * S, y: floor });
});

test('picked up while the other is still on its way, and dropped back there: it stays where it landed', async () => {
  const { makeStage, hooks } = await import('./lib/pretend-stage.mjs'), { race } = await import('../engine/abilities/playerrace.js');
  const stage = makeStage({ s: 4, w: 300, h: 200, seed: 3, windows: [{ id: 'w', x1: 0, x2: 80, rise: 94, foot: 40 }] });
  try {
    const me = stage.add(skin, 'w', 71), friend = stage.add(skin, 'w', 10), track = trackFor(me, friend);
    assert.ok(track, 'there is room for it');
    hooks.playWith(me, [friend], gs => race(gs, track));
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
