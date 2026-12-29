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

test('a placement during the opening bounce stays put between frames too', async () => {
  const world = await desk(['bit', 'duck'], 'placement');
  try {
    await world.frame();
    world.place('bit', 'left', 400);
    world.place('duck', 'left', 700);
    let peak = 0;
    for (let i = 0; i < 50; i++) {
      await world.frame();
      for (const [id, x] of [['bit', 400], ['duck', 700]]) {
        const me = world.me(id);
        assert.deepEqual([me.x, me.y], [x, 270], id);
        if (id === 'duck') peak = Math.max(peak, me.jump / me.s);
      }
    }
    assert.ok(peak > 2 && peak <= 3, `the duck hops in place: ${peak}`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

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

test('a run past the other that goes on step by step from wherever it is goes over its head too, and arrives', () => beside(({ A, B, keep }) => {
  const x0 = B.x, end = x0 + 200;
  Object.assign(A, { moving: true, dest: { ...A.anchor, dx: A.anchor.dx + end - A.x }, anchor: null });
  let high = 0, frames = 0, back = 0;
  for (; A.x < end && frames < 400; frames++) {
    const was = A.x;
    A.x += 3; keep();
    if (A.x < was - 1) back++;
    if (Math.abs(A.x - x0) < 30) high = Math.max(high, A.jump);
  }
  assert.ok(A.x >= end && B.x === x0, `after ${frames} frames it is at ${A.x}, the other at ${B.x}`);
  assert.ok(high >= (B.shape.bh + B.shape.leg) * B.s && back === 0, `over its head it was ${high} up, and ${back} times it went back`);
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

test('one that slid off the other\'s head stands beside it from then on, and goes on from there step by step', () => beside(({ A, B, keep }) => {
  // (It comes down on it, a little to its left.)
  const from = Math.sign(A.x - B.x) || 1, top = (B.shape.bh + B.shape.leg) * B.s;
  Object.assign(A, { x: B.x + from * 4 * A.s, jump: top });
  let x = A.x;
  const went = [];
  for (let n = 0; n < 40; n++) { const was = x; A.jump = Math.max(0, top - n * top / 24); [x] = keep(); went.push((x - was) * from / A.s); }
  assert.ok(Math.abs(A.x - B.x) > 8 * A.s && A.jump === 0, 'it slid off and stands beside it');
  assert.ok(Math.max(...went) < 4 && Math.min(...went) > -0.05, `out to the side, and never into it again: ${went.map(w => w.toFixed(1))}`);
  for (let n = 0; n < 30; n++) { const was = x; A.x += from * 2; [x] = keep(); assert.ok(Math.abs(x - was) <= 2.01, `step ${n}: ${was} to ${x}`); }
}));

test('one that slid off the other\'s head right at an edge stands no further out than there is something to stand on', () => beside(({ world, A, B }) => {
  const top = (B.shape.bh + B.shape.leg) * B.s, x1 = A.x - A.anchor.dx, x = B.x + 4 * A.s, edge = B.x + 7 * A.s, stands = () => x1 + A.anchor.dx;
  const keep = keeper(A, B, { room: (me, way) => (me === A && way > 0 ? Math.max(0, edge - me.x) : 1000) });
  world.pass(16); keep(world.now);
  // (Down on its head, and while it slides off there the other one steps up against it.)
  A.anchor = { ...A.anchor, dx: x - x1 }; Object.assign(A, { x, jump: top });
  let slid = 0, out = 0;
  for (let n = 0; n < 120; n++) {
    A.jump = Math.max(0, top - n * top / 24); if (n > 24) B.x += 1;
    world.pass(16); keep(world.now); slid = Math.max(slid, A.x); out = Math.max(out, stands());
  }
  assert.ok(slid > edge, `it is drawn at ${slid} for a moment, past the edge at ${edge}`);
  assert.ok(out <= edge + 0.01, `it stood at ${out}, and the edge is at ${edge}`);
  assert.ok(A.x <= edge + 0.01 && A.jump === 0, `at last it is drawn at ${A.x}`);
}));

test('a way to somewhere else that never ends doesn\'t hold up the duel', async () => {
  const { ability } = await import('../engine/abilities.js'), { tick } = await import('../engine/core.js');
  const world = await desk(['bit', 'dino'], 'for ever'), ways = ['endlessrun', 'bigjump'].map(ability), was = ways.map(way => way.travel);
  let ran = 0;
  for (const way of ways) way.travel = async (spot, g) => { ran++; for (;;) await tick(g); };
  try {
    world.place('bit', 'left', 300); world.place('dino', 'left', 760);
    await world.play(200);
    const [A, B] = ['bit', 'dino'].map(world.me), t0 = world.now;
    world.runtime.commands.startDuel(A, B);
    await world.until(() => {
      const D = duelOn(), f = D?.f.get(B);
      if (f && !ran && B.anchor && f.doing === 'measures') f.leaves ??= { ledge: D.ledges().find(l => l.id === 'right'), dx: 760, rest: 'stand' };   // (far: a leap doesn't get there)
      return world.now - t0 > 1500 && A.idle && B.idle;
    }, 60000);
    assert.ok(ran > 0, 'it never went that way');
    assert.deepEqual(world.errors.map(String), []);
  } finally { ways.forEach((way, i) => { way.travel = was[i]; }); await world.close(); }
});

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

test('at the side of the screen neither counts as hidden while they fight, also on a line that goes on past it', async () => {
  let near = 0;
  for (const [a, b] of [['phoenix', 'clawd'], ['mona-lisa', 'duck'], ['bit', 'cat'], ['bee', 'frog']]) for (const right of [false, true]) {
    const line = right ? { x1: 480, x2: 930 } : { x1: -30, x2: 420 }, at = right ? [840, 700] : [60, 200];
    const world = await live([a, b], { surfaces: [{ id: 'past', kind: 'edge', y: 450, ...line }], width: 900, height: 900, size: 5, seed: `side ${a} ${right}`, options: { gatherings: 'never' } });
    try {
      world.place(a, 'past', at[0]); world.place(b, 'past', at[1]);
      await world.play(200);
      const both = [a, b].map(world.me), t0 = world.now;
      let D = null;
      world.runtime.commands.startDuel(...both);
      await world.until(() => {
        D ??= duelOn();
        if (duelOn()) for (const me of both) { assert.ok(!me.lost, `${me.design.id} (against ${a === me.design.id ? b : a}) at ${Math.round(me.x)}`); near += Math.min(me.x, 900 - me.x) < 9 * me.s; }
        return world.now - t0 > 1500 && both.every(me => me.idle);
      }, 90000);
      assert.ok(D.result && !D.result.off, `${a} and ${b}: it stopped by itself`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
  assert.ok(near > 100, `right at the side in ${near} pictures`);
});

test('where there is hardly room for two, neither is pushed over the edge, and the duel is decided', async () => {
  let fights = 0;
  for (const [a, b] of [['bit', 'chrome'], ['clawd', 'duck'], ['ares', 'cat'], ['frog', 'bee'], ['dino', 'fox']]) for (const wide of [110, 170, 240]) {
    const world = await live([a, b], { surfaces: [{ id: 'narrow', kind: 'edge', x1: 600, x2: 600 + wide, y: 450 }], width: 1600, height: 900, size: 5, seed: `narrow ${a} ${wide}`, options: { gatherings: 'never' } });
    try {
      world.place(a, 'narrow', 640); world.place(b, 'narrow', 560 + wide);
      await world.play(200);
      const [A, B] = [a, b].map(world.me), t0 = world.now;
      let D = null;
      world.runtime.commands.startDuel(A, B);
      await world.until(() => { D ??= duelOn(); return world.now - t0 > 1500 && A.idle && B.idle; }, 90000);
      assert.ok(D.result && !D.result.off, `${a} and ${b} on ${wide} pixels: it stopped by itself`);
      assert.deepEqual(world.errors.map(String), []);
      fights++;
    } finally { await world.close(); }
  }
  assert.equal(fights, 15);
});

// (An app's window is read anew whenever something in it changes, and its lines can have other names and other ends then: runtime/README.md,
// "When its ground goes away". Whoever is on one keeps the old name while the duel goes on, and the place where that one began.)
test('a line with another name in the middle of a duel is as long as it is now: nobody backs off past where it begins or ends', async () => {
  let fights = 0;
  const line = (name, x1, x2) => ({ id: `app:${name}`, ownerId: 'app', kind: 'edge', x1, x2, y: 450 }), app = { id: 'app', l: 300, r: 1600, t: 200, b: 900, z: 1 };
  for (const right of [false, true]) for (const [a, b] of [['snowman', 'clawd'], ['frog', 'bit'], ['android', 'duck']]) {
    const world = await live([a, b], { surfaces: [line('old', 400, 1500)], occluders: [app], width: 1900, height: 1500, size: 5, seed: `named ${a} ${right}`, options: { gatherings: 'never' } });
    try {
      world.place(a, 'app:old', right ? 1150 : 750); world.place(b, 'app:old', 950);
      await world.play(200);
      const [A, B] = [a, b].map(world.me), t0 = world.now;
      let D = null, end = null, fell = null;
      world.runtime.commands.startDuel(A, B);
      await world.until(() => {
        D ??= duelOn();
        // One that shoots, backing off to its end of the line: that is right behind it now.
        if (end === null && duelOn() && world.now > D.start && D.f.get(A).doing === 'measures' && A.anchor && !A.moving) {
          end = Math.round(A.x) + (right ? 5 : -5);
          world.screen.surfaces = [right ? line('new', 400, end) : line('new', end, 1500)];
        }
        // (Whoever falls has another run at once, and the duel is over with that.)
        if (D?.result?.off && fell === null) {
          const past = [A, B].find(me => (right ? me.x > end : me.x < end));
          fell = `${past ? `${past.design.id} falls at ${Math.round(past.x)}` : 'it stopped by itself'}, ${Math.round(world.now - D.start)} ms into the duel`;
        }
        return world.now - t0 > 1500 && A.idle && B.idle;
      }, 90000);
      assert.ok(end !== null, `${a} and ${b}: the line never got another name`);
      assert.equal(fell, null, `${a} and ${b}, the line ${right ? 'ends' : 'begins'} at ${end} now`);
      assert.ok(D.result, `${a} and ${b}: it was never decided`);
      assert.deepEqual(world.errors.map(String), []);
      fights++;
    } finally { await world.close(); }
  }
  assert.equal(fights, 6);
});
