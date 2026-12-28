// The player skins' rarer ways to travel (engine/abilities/playertree.js, playerfirework.js,
// playerbubble.js) and the calm one of building their own (playerbridge.js), on a pretend clock:
// they find out first whether there's room, arrive exactly where they were going, and leave nothing
// behind, wherever they're cut short. node --test tools/playerways.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

const nothing = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : nothing), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };   // (the engine makes its canvases as it loads)
globalThis.window = globalThis.window || {};

const { useClock } = await import('../engine/clock.js');
const { env, startRun, Cancelled } = await import('../engine/core.js');
const { initWorld, refreshWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { makeCompanion, spotPoint, morph, drawCompanion } = await import('../engine/companion.js');
const { arrive } = await import('../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { treeSpot, timber, default: tree } = await import('../engine/abilities/playertree.js');
const { rocketSpot, blastOff, default: firework } = await import('../engine/abilities/playerfirework.js');
const { bubbleSpot, floatDown } = await import('../engine/abilities/playerbubble.js');
const { cross } = await import('../engine/abilities/playerbridge.js');

// ---------- a pretend clock and screen ----------
let now = 1000, frames = [], waiting = [];
useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => waiting.push({ cb, at: now + ms }) });
const S = 4, W = 300, H = 200;                               // (W, H: the screen in a companion's pixels)
env.S = S; env.W = W * S; env.H = H * S; env.ctx = ctx;

// Windows are { id, x1, x2, rise }: how high their top is above the floor.
function desktop(...windows) {
  const y = env.H - 6 * S;
  const top = q => y - q.rise * S;
  initWorld({ snapshot: () => ({
    surfaces: windows.map(q => ({ id: q.id, ownerId: 'win ' + q.id, kind: 'edge', x1: q.x1 * S, x2: q.x2 * S, y: top(q) })),
    occluders: windows.map((q, i) => ({ id: 'win ' + q.id, l: q.x1 * S, r: q.x2 * S, t: top(q), b: y, z: i + 1 })),
    floor: { y, x1: 0, x2: env.W }, viewport: { width: env.W, height: env.H },
  }) });
  const ledge = id => (id === 'floor' ? FLOOR : discoverLedges().find(l => l.id === id));
  return { windows, spot: (id, x) => ({ ledge: ledge(id), dx: x * S - ledge(id).geom().x1, rest: 'stand' }) };
}
const row = 'AABBBBAA', design = { id: 'someone', moves: { walk: 'profile' }, body: { kind: 'art', main: 'A', palette: { A: '#2F7D3A', B: '#F2E6C8' }, art: Array(13).fill(row), eyes: { style: 'none', at: [] },
  arms: { style: 'block', row: 8, width: 2, length: 5 }, legs: { style: 'block', cols: [0, 4], width: 4, length: 3 }, side: { art: Array(13).fill(row), legs: [2, 2], armCol: 3 } } };
function someoneAt(spot) {
  props.clear(); frames = []; waiting = [];
  const me = makeCompanion(design, S);
  arrive(me, spot);
  return me;
}
async function step(me) {
  now += 1000 / 60;
  for (const w of waiting.filter(q => q.at <= now)) { waiting.splice(waiting.indexOf(w), 1); w.cb(); }
  const due = frames; frames = [];
  for (const cb of due) cb(now);
  await new Promise(r => setImmediate(r));
  refreshWorld(); morph(me, now);
  drawStage(now); drawCompanion(me, now); drawStageFront(now);
}
// Plays a trip to its end, or until `cut` ms, when something else begins. Returns how long it took.
async function play(me, spot, go, { cut = Infinity, meanwhile = nothing } = {}) {
  const from = me.anchor.ledge, t0 = now;
  let over = false, error = null, broken = false;
  Object.assign(me, { anchor: null, moving: true, dest: spot });
  go(spot, startRun(me), from).then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) error = e; });
  while (!over) {
    await step(me);
    meanwhile(now - t0);
    if (!broken && now - t0 > cut) { broken = true; startRun(me); }
    assert.ok(now - t0 < 15000, 'it ends');
  }
  if (error) throw error;
  return now - t0;
}
function clean(me, when) {
  const { legs, legsTurn, armL, armR, eyes, stride } = me.pose;
  assert.deepEqual({ rot: me.rot, jump: me.jump, bob: me.bob, around: me.rotAround, view: me.target.view, legs, legsTurn, armL, armR, eyes, stride: stride || 0 },
    { rot: 0, jump: 0, bob: 0, around: 'feet', view: 'front', legs: 'stand', legsTurn: 0, armL: 'side', armR: 'side', eyes: 'center', stride: 0 }, when);
  assert.deepEqual([...props].filter(p => p.owner === me).map(p => p.kind), [], `${when}: nothing of its own left`);
}
async function gone(me, when) {
  for (let k = 0; k < 260; k++) await step(me);
  assert.deepEqual([...props].map(p => p.kind), [], `${when}: nothing left on screen`);
}
const there = (me, spot) => { const p = spotPoint(me, spot); return Math.hypot(p.x - me.x, p.y - me.y) / S; };
const LONGEST = 7200;                                        // ms a trip may take

// What holds for each of them, on a desktop where there's room for it.
function travels(name, make, go) {
  test(`${name}: arrives exactly where it was going, in good time`, async () => {
    const { me, spot } = make(), took = await play(me, spot, go);
    assert.ok(there(me, spot) < 0.6, `${there(me, spot)} away`);
    assert.ok(took < LONGEST, `took ${took} ms`);
    clean(me, 'at the end');
    await gone(me, 'at the end');
  });
  test(`${name}: cut short at any moment, it cleans up`, async () => {
    for (let cut = 60; cut < 7000; cut += 370) {
      const { me, spot } = make();
      await play(me, spot, go, { cut });
      clean(me, `cut short after ${cut} ms`);
      await gone(me, `cut short after ${cut} ms`);
    }
  });
  test(`${name}: a window that moves takes it along, and one that goes away doesn't hold it up`, async () => {
    for (const at of [500, 2000, 3500, 4800]) {
      const { me, spot, world, moves } = make(), q = world.windows.find(w => w.id === moves);
      await play(me, spot, go, { meanwhile: ms => { if (ms > at && ms < at + 400) { q.x1 += 0.3; q.x2 += 0.3; } } });
      assert.ok(there(me, spot) < 1.2, `moved after ${at} ms: ${there(me, spot)} away`);
      const other = make(), list = other.world.windows;
      await play(other.me, other.spot, go, { meanwhile: ms => { if (ms > at) list.length = 0; } });
      clean(other.me, `its window gone after ${at} ms`);
    }
  });
}

// ---------- the tower that tips over ----------
const besideWindow = (more = {}, x = 60) => {
  const world = desktop({ id: 'a', x1: 100, x2: 200, rise: 70, ...more }), me = someoneAt(world.spot('floor', x)), spot = world.spot('a', (more.x1 ?? 100) + 26);
  return { world, me, spot, moves: 'a' };
};
travels('the tree', besideWindow, (spot, g, from) => timber(spot, g, from));

test('the tree: only where there is room for it', () => {
  // (Show me asks the same, `goes`: it shows the tree, not the way it takes instead.)
  const room = ({ me, spot }) => { const plan = treeSpot(me, spot, me.anchor.ledge); assert.equal(tree.goes(me, spot, me.anchor.ledge), !!plan); return plan; };
  const plan = room(besideWindow());
  assert.equal(plan.dir, 1);
  assert.ok(plan.x < 100 * S && plan.over > 0, 'it stands outside, and its end comes to lie on the window');
  assert.equal(room(besideWindow({ rise: 15 })), null, 'the window is too low');
  assert.equal(room(besideWindow({ rise: 150 })), null, 'the window is too high');
  assert.equal(room(besideWindow({ x1: 8, x2: 292 }, 20)), null, 'no ground beside the window');
  assert.equal(room(besideWindow({ x1: 230, x2: 299 }, 20)), null, 'too far to walk');
  // Close under the screen's upper edge there's no sky for the tower, though the way up is the same.
  const world = desktop({ id: 'low', x1: 0, x2: 90, rise: 100 }, { id: 'high', x1: 100, x2: 200, rise: 168 });
  assert.equal(room({ me: someoneAt(world.spot('low', 60)), spot: world.spot('high', 126) }), null, 'no sky');
  // A window in front, over the place it would step off onto.
  const covered = desktop({ id: 'a', x1: 100, x2: 200, rise: 70 }, { id: 'front', x1: 110, x2: 140, rise: 120 });
  assert.equal(room({ me: someoneAt(covered.spot('floor', 60)), spot: covered.spot('a', 126) }), null, 'covered');
});

// ---------- the firework ----------
travels('the firework', besideWindow, (spot, g, from) => blastOff(spot, g, from));

test('the firework: only where there is room for it', () => {
  const room = ({ me, spot }) => { const plan = rocketSpot(me, spot, me.anchor.ledge); assert.equal(firework.goes(me, spot, me.anchor.ledge), !!plan); return plan; };
  const plan = room(besideWindow());
  assert.equal(plan.side, 1);
  assert.ok(plan.x > 60 * S && plan.x < 100 * S, 'between it and the window');
  assert.equal(room(besideWindow({ rise: 15 })), null, 'the window is too low');
  assert.equal(room(besideWindow({ rise: 172 })), null, 'no sky above the window');
  assert.equal(room(besideWindow({ x1: 230, x2: 299 }, 20)), null, 'too far');
  assert.equal(room(besideWindow({}, 290 - 5)), null, 'too far from the other side');
  // On a window hardly wider than itself there's no place for a rocket.
  const world = desktop({ id: 'narrow', x1: 40, x2: 62, rise: 20 }, { id: 'a', x1: 100, x2: 200, rise: 90 });
  assert.equal(room({ me: someoneAt(world.spot('narrow', 51)), spot: world.spot('a', 126) }), null, 'no ground for it');
  // By the screen's edge it goes on the other side.
  const edge = besideWindow({ x1: 60, x2: 160 }, 12);
  assert.equal(rocketSpot(edge.me, edge.spot, edge.me.anchor.ledge).side, 1);
});

// ---------- the soap bubble ----------
const onWindow = (more = {}, x = 125, to = 70) => {
  const world = desktop({ id: 'a', x1: 100, x2: 200, rise: 90, ...more }), me = someoneAt(world.spot('a', x));
  return { world, me, spot: world.spot('floor', to), moves: 'a' };
};
travels('the soap bubble', onWindow, (spot, g, from) => floatDown(spot, g, from));

test('the soap bubble: only where there is room for it', () => {
  const room = ({ me, spot }) => bubbleSpot(me, spot, me.anchor?.ledge);
  const plan = room(onWindow());
  assert.equal(plan.dir, -1);
  assert.ok(plan.lane < 100 * S - 11 * S, 'down beside the window, not in front of it');
  assert.equal(room(onWindow({ rise: 25 })), null, 'not high enough');
  assert.equal(room(onWindow({ rise: 175 })), null, 'too high, and no sky');
  // Down onto a lower window in front, but there's no screen left beside the upper one's edge.
  const wide = desktop({ id: 'a', x1: 5, x2: 290, rise: 90 }, { id: 'low', x1: 15, x2: 100, rise: 40 });
  assert.equal(room({ me: someoneAt(wide.spot('a', 20)), spot: wide.spot('low', 50) }), null, 'nowhere past the edge');
  assert.equal(room(onWindow({ x1: 20, x2: 280 }, 150, 150)), null, 'too far to the edge');
  // Dropped, it stands on nothing: that's for the paddling pool.
  const falling = onWindow();
  assert.equal(bubbleSpot(falling.me, falling.spot, undefined), null, 'falling');
});

// ---------- its own bridge, the calm way ----------
const overGap = (gap = 42) => {
  const world = desktop({ id: 'a', x1: 20, x2: 80, rise: 80 }, { id: 'b', x1: 80 + gap, x2: 280, rise: 80 });
  return { world, me: someoneAt(world.spot('a', 60)), spot: world.spot('b', 100 + gap), moves: 'b' };
};
const calmly = (spot, g, from) => cross(spot, g, from, { calm: true });
travels('the bridge, calm', overGap, calmly);
travels('the bridge, calm, from below', () => {
  const world = desktop({ id: 'a', x1: 100, x2: 200, rise: 26 });
  return { world, me: someoneAt(world.spot('floor', 66)), spot: world.spot('a', 120), moves: 'a' };
}, calmly);

test('the bridge, calm: crouched on upright legs and slow all the way, never on the run, and it never slips', async () => {
  // How it is out there, over a gap wide enough to slip in: as fast as it gets (its pixels a second), and how often it
  // faces the front, turns its legs, or hangs over nothing.
  const { random } = Math;
  const out = async go => {
    const { me, spot } = overGap(90), seen = { fastest: 0, front: 0, crouched: 0, steps: 0, tilted: 0 };
    let x = null;
    await play(me, spot, go, { meanwhile: () => {
      // (Its feet: bent forward, its hips aren't over them.)
      const feet = me.x + me.shape.leg * Math.sin(me.rot) * -S, there = me.x > 84 * S && me.x < 155 * S && !me.jump;
      if (there && x !== null) {
        seen.steps++; seen.fastest = Math.max(seen.fastest, Math.abs(feet - x) / S * 60);
        if (me.view === 'front') seen.front++;
        if (me.pose.legsTurn) seen.crouched++;
        if (Math.abs(me.rot * me.face + me.pose.legsTurn) > 1e-9) seen.tilted++;
      }
      x = there ? feet : null;
    } });
    assert.ok(there(me, spot) < 0.6);
    return { ...seen, slipped: !!me.slipped };
  };
  try {
    Math.random = () => 0.01;                                // (the luck with which it slips wherever it can)
    const calm = await out(calmly), plain = await out((spot, g, from) => cross(spot, g, from));
    assert.ok(calm.steps > 200 && calm.crouched === calm.steps, `crouched in ${calm.crouched} of ${calm.steps} pictures`);
    assert.deepEqual([calm.front, calm.tilted, calm.slipped], [0, 0, false]);
    assert.ok(calm.fastest < 26, `${calm.fastest} a second`);
    assert.ok(plain.slipped && plain.front && !plain.crouched && plain.fastest > 40, 'the usual one runs, waves and slips');
  } finally { Math.random = random; }
});
