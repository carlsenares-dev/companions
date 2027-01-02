// What goes on without a jump when a duel takes another turn: somebody put down right after it was broken off lands where it was let go,
// whoever is cut off in a step up to the other stays where it was seen last, what misses glides clear of the one that got out of its way, and
// two by the side of the screen eye each other without trembling.
//   node --test tools/fights-goes-on.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { AttackCanvas, shownBox } from './lib/attacks-fair-canvas.mjs';
import { ink, install } from './lib/attacks-fair-hooks.mjs';
install();
globalThis.document = { createElement: () => new AttackCanvas(true) };
const { live, designs } = await import('./lib/live.mjs');
const { loadAbilities } = await import('../engine/abilities.js');
const { spanOf } = await import('../engine/companion.js');
const { attackOnce, duel } = await import('../engine/fights.js');
await loadAbilities(designs);

const ledge = (x1, x2, y) => [{ id: 'w', kind: 'edge', x1, x2, y }];
// That attack once. look(): after every frame, with what the attack is (null: not begun); true: enough.
async function once(world, [A, B], how, look) {
  let over = false, it = null;
  world.runtime.commands.runPair(A, B, async (a, b) => { try { await attackOnce(a, b, { ...how, began(now) { it ??= now; } }); } finally { over = true; } });
  for (let i = 0; i < 700 && !over; i++) { await world.frame(); if (look?.(it)) return; }
}

test('put down by a person right after a duel was broken off, it lands where it was let go', async () => {
  for (const third of [false, true]) for (const wait of [80, 400, 800]) {
    const world = await live(['bit', 'byte', ...(third ? ['chrome'] : [])], { width: 760, height: 480, size: 5, surfaces: ledge(40, 720, 350), seed: 'put down' });
    try {
      world.place('bit', 'w', 250); world.place('byte', 'w', 470);
      if (third) world.place('chrome', 'w', 340);
      await world.play(96);
      const a = world.me('bit'), b = world.me('byte'), from = world.now;
      await once(world, [a, b], { move: 'shove', fate: 'hit' }, () => world.now - from > 140);
      world.runtime.commands.run(a, async () => {});
      await world.play(wait);
      const x = b.x - 35;
      world.runtime.commands.drop('bit', { x, y: 130 });
      await world.until(() => a.fall, 1000);
      await world.until(() => !a.fall, 4000);
      assert.ok(Math.abs(a.x - x) < 2, `${third ? 'with a third one, ' : ''}after ${wait} ms: at ${Math.round(a.x)}, let go at ${Math.round(x)}`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('cut off in a step up to the other, it stays where it was seen last', async () => {
  for (const [id, move] of [['sloth', 'swipe'], ['frankenstein', 'own'], ['ziggy', 'own']]) {
    const world = await live([id, 'bit'], { width: 760, height: 480, size: 5, surfaces: ledge(40, 720, 280), seed: 'step-cut' });
    try {
      world.place(id, 'w', 280); world.place('bit', 'w', 420);
      await world.play(96);
      const a = world.me(id);
      let was = null;
      await once(world, [a, world.me('bit')], { move, fate: 'hit' }, it => { if (it && a.moving && a.x >= 294 && a.anchor && it.S.firstAt === undefined) was = a.x; return was !== null; });
      assert.ok(was !== null, `${id} is cut off in its step`);
      world.runtime.commands.run(a, async () => {});
      for (let i = 0; i < 12; i++) { await world.frame(); assert.ok(Math.abs(a.x - was) < 4, `${id}: from ${Math.round(was)} to ${Math.round(a.x)} in frame ${i + 1}`); was = a.x; }
    } finally { await world.close(); }
  }
});

test('what comes down on somebody who got out of the way glides clear of it', async () => {
  const wrong = [];
  for (const [id, move, kind] of [['docker', 'ship', 'container'], ['mona-lisa', 'own', 'monapicture']]) for (const other of ['nessie', 'bit', 'cerberus']) for (const width of [440, 700]) {
    const canvas = new AttackCanvas(), world = await live([id, other], { canvas, width, height: 480, size: 7, surfaces: ledge(0, width, 280), seed: 'dodge-box' });
    try {
      ink.trial = { wants: () => true, things: new Set(), picked() {}, blow() {} };
      const [A, B] = [world.me(id), world.me(other)];
      world.place(id, 'w', 48); world.place(other, 'w', width * 0.56);
      await world.play(96);
      let last = null, most = 0, seen = 0;
      await once(world, [A, B], { move, fate: 'out', way: 'hop' }, it => {
        const marks = it?.S.mode === 'off' ? canvas.ctx.list.filter(mark => mark.who?.kind === kind) : [];
        if (!marks.length) { last = null; return; }
        const box = shownBox(marks), x = (box[0] + box[2]) / 2;
        if (last !== null) most = Math.max(most, Math.abs(x - last));
        last = x; seen++;
      });
      assert.ok(seen > 5, `${id} and ${other}: ${seen} frames of it`);
      if (most > 32) wrong.push(`${id} and ${other}, ${width} wide: ${Math.round(most)} px in one frame`);
    } finally { ink.trial = null; await world.close(); }
  }
  assert.deepEqual(wrong, []);
});

test('by the side of the screen nobody trembles while they eye each other', async () => {
  const wrong = [];
  for (const [a, b] of [['nessie', 'cerberus'], ['cerberus', 'nessie']]) for (const wide of [250, 310]) {
    const width = 760, x1 = width - wide, world = await live([a, b], { width, height: 480, size: 5, surfaces: ledge(x1, width, 275), seed: 'narrow-edge' });
    try {
      const [A, B] = [world.me(a), world.me(b)], half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
      world.place(a, 'w', x1 + Math.min(wide / 2 - 5, half(A))); world.place(b, 'w', width - Math.min(wide / 2 - 5, half(B)));
      await world.play(96);
      let over = false;
      const ways = new Map([A, B].map(me => [me, { x: me.x, dir: 0, turns: 0 }]));
      world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await duel(gA, gB, { shown: true, alone: true, hits: [4, 4] }); } finally { over = true; } });
      for (let i = 0; i < 1300 && !over; i++) {
        await world.frame();
        for (const [me, was] of ways) {
          const d = me.x - was.x, dir = Math.sign(d);
          if (dir && was.dir && dir !== was.dir && Math.abs(d) > 0.5) was.turns++;
          Object.assign(was, { x: me.x, dir });
        }
      }
      for (const [me, { turns }] of ways) if (turns > 24) wrong.push(`${me.design.id} beside ${me === A ? b : a}, ${wide} wide: ${turns} times to and fro`);
    } finally { await world.close(); }
  }
  assert.deepEqual(wrong, []);
});
