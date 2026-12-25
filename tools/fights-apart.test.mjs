// Two that fight never stand inside each other: as they are drawn, in every frame of a whole duel, whatever moves them.
// Run: node --test tools/fights-apart.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { overlap } from './fights/squares.mjs';

const { duelOn } = await import('../engine/duel.js');
const { keeper } = await import('../engine/bodies.js');
const { env } = await import('../engine/core.js');
const { spanOf } = await import('../engine/companion.js');

const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const desk = (ids, seed) => live(ids, { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed, options: { gatherings: 'never' } });

// A duel of these two from its beginning until both are done with it; look(now, D, A, B) after every frame drawn.
async function duel(a, b, seed, look) {
  const world = await desk([a, b], seed);
  try {
    world.place(a, 'left', 300); world.place(b, 'left', 760);
    await world.play(200);
    const [A, B] = [a, b].map(world.me);
    world.runtime.commands.startDuel(A, B);
    let D = null;
    world.runtime.on('drawn', now => { D ??= duelOn(); if (D) look(now, D, A, B); });
    const t0 = world.now;
    await world.until(() => world.now - t0 > 1500 && A.idle && B.idle, 90000);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
}

// Up close and from afar, wide and small, with ways of their own through the air, under the ground and through walls.
for (const [a, b] of [['ares', 'artemis'], ['bit', 'chrome'], ['clawd', 'cerberus'], ['bee', 'dino'], ['pegasus', 'duck'], ['qubit', 'cat'], ['gopher', 'spider'], ['frog', 'unicorn']]) {
  test(`${a} and ${b} are never drawn over each other in a duel, but in the hold of an attack`, async () => {
    for (const seed of [1, 2]) {
      let frames = 0;
      const over = [];
      await duel(a, b, `apart:${seed}`, (now, D, A, B) => {
        frames++;
        if (!D.over && D.fighters.some(me => D.f.get(me).heldBy)) return;
        const o = overlap(A, B, now);
        if (o.n) over.push(`${Math.round(now - D.start)} ms: ${o.n} squares, ${o.wide} wide`);
      });
      assert.ok(frames > 200, `only ${frames} frames`);
      assert.ok(over.length <= frames * 0.002, `${over.length} of ${frames} frames, seed ${seed}: ${over.slice(0, 5).join('; ')}`);
    }
  });
}

// What keeps them apart, by itself: one stands there, the other is moved by whatever moves it.
async function beside(script) {
  const world = await desk(['bit', 'chrome'], 'keeper');
  try {
    world.place('bit', 'left', 400); world.place('chrome', 'left', 700);
    await world.play(500);
    const [A, B] = ['bit', 'chrome'].map(world.me), keep = keeper(A, B);
    Object.assign(A, { jump: 0, bob: 0 });                             // (it hops where it stands: on the ground, to begin with)
    const near = (Math.max(...spanOf(A).map(Math.abs)) + Math.max(...spanOf(B).map(Math.abs)) + 3) * env.S;
    await script({ world, A, B, near, keep: () => { world.pass(16); keep(world.now); return [A.x, A.jump]; } });
  } finally { await world.close(); }
}

test('one that walks into the other stops at its side, and goes on where it was held back once the other is gone', () => beside(({ A, B, near, keep }) => {
  const x0 = B.x;
  Object.assign(A, { moving: true, anchor: null, along: true });
  for (let x = 400; x <= 700; x += 4) { A.x = x; keep(); assert.ok(A.x <= x && B.x === x0, `at ${x}: ${A.x}, and the other at ${B.x}`); }
  assert.ok(A.x < x0 - 40 && x0 - A.x < near, `it stands at ${A.x}, the other at ${x0}`);
  B.x = 1500; B.anchor = null; B.moving = true;
  keep();
  assert.equal(A.x, 700);
}));

test('one that comes out on the other\'s far side went over its head, not through it', () => beside(({ A, B, near, keep }) => {
  Object.assign(A, { moving: true, anchor: null, along: true });
  for (let x = 400; x <= 640; x += 4) { A.x = x; keep(); }
  let high = 0, last = A.x;
  for (let k = 0; k < 20; k++) {
    A.x = B.x + near;
    const [x, jump] = keep();
    assert.ok(Math.abs(x - last) < 60, `a step of ${x - last}`);
    last = x;
    if (Math.abs(x - B.x) < 30) high = Math.max(high, jump);
  }
  assert.ok(high >= (B.shape.bh + B.shape.leg) * B.s, `over its head it was ${high} up`);
  assert.deepEqual([A.x, A.jump], [B.x + near, 0]);
}));

test('one in the air over the other\'s head is lifted, not pushed aside, and a hold leaves both where they are', () => beside(({ A, B, keep }) => {
  Object.assign(A, { moving: true, anchor: null, x: B.x, jump: (B.shape.bh + B.shape.leg - 1) * B.s });
  const [x, jump] = keep();
  assert.equal(x, B.x);
  assert.ok(jump > (B.shape.bh + B.shape.leg - 1) * B.s);
  const free = keeper(A, B, { free: () => true });
  Object.assign(A, { x: B.x, jump: 0 });
  free(1e6);
  assert.deepEqual([A.x, A.jump], [B.x, 0]);
}));

test('whoever watches leaves the two the ground they need', async () => {
  const world = await live(['ares', 'dino', 'duck'], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: 'watch', alive: true, options: { gatherings: 'never' } });
  try {
    world.place('ares', 'left', 250); world.place('dino', 'left', 800); world.place('duck', 'left', 520);
    await world.play(100);
    const [A, B, C] = ['ares', 'dino', 'duck'].map(world.me);
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn()?.watchers.has(C));
    let near = 0, frames = 0;
    const t0 = world.now;
    while (duelOn() && world.now - t0 < 12000) {
      await world.frame();
      if (world.now - t0 < 4000) continue;
      frames++;
      if ([A, B].some(o => o.alpha > 0.5 && Math.abs(o.y - C.y) < 24 && Math.abs(o.x - C.x) < 24 * 6)) near++;
    }
    assert.ok(frames > 100 && near < frames * 0.15, `it stood close to one of them in ${near} of ${frames} frames`);
  } finally { await world.close(); }
});
