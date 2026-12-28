// Something new begins for one that a jump of its own (me.jump) has well up in the air: it falls from there, whatever the move it was
// in puts back as it stops, and then the new thing begins. A small hop just ends, as ever. In the real runtime.
//   node --test tools/cut-in-the-air.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';

const { tick, isCurrent } = await import('../engine/core.js'), { baseOf } = await import('../engine/travel.js');
const SCREEN = { width: 1600, height: 900, size: 4, surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 600 }] };
const feet = me => me.y - me.jump, on = me => (me.anchor && !me.moving ? baseOf(me.anchor).id : null);
const HIGH = 160, STEP = 40;                                   // screen pixels: how high it is, and the most it may drop in a frame

// What a move does when it's cut: leaves its jump as it is, or puts itself down.
const leap = (high, putsDown) => async g => { try { while (true) { g.me.jump = high; await tick(g); } } finally { if (putsDown && isCurrent(g) === false) g.me.jump = 0; } };
async function desk(ids = ['bit'], seed = 'cut') {
  const world = await live(ids, { ...SCREEN, seed, options: { gatherings: 'never' } });
  ids.forEach((id, k) => world.place(id, 'window', 500 + 400 * k));
  await world.play(200);
  return world;
}
// The next frames: how far it drops in one at the most, whether it fell, and after how many it is on something again.
async function follows(world, me, most = 200) {
  let last = feet(me), drop = 0, fell = false, landed = null;
  for (let k = 1; k <= most && landed === null; k++) {
    await world.frame();
    drop = Math.max(drop, feet(me) - last); last = feet(me); fell ||= !!me.fall;
    if (on(me) && me.jump === 0 && !me.fall) landed = k;
  }
  return { drop, fell, landed };
}

// (The cat takes its time in the air, the stick glides down on its cap, and a yo-yo on its string: not when somebody waits for an answer.)
for (const id of ['cat', 'usb', 'yoyo']) test(`${id}, which has its own long way down, is back on its feet in less than a second after a click`, async () => {
  const world = await desk([id]), me = world.me(id);
  try {
    world.runtime.commands.run(me, leap(HIGH, true));
    await world.until(() => me.jump === HIGH, 1000);
    let began = false;
    world.runtime.commands.run(me, async g => { began = on(me) === 'window' && me.anchor.rest === 'stand'; await tick(g); });
    const took = await world.until(() => began, 6000);
    assert.ok(took < 1000, `${took} ms`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

for (const putsDown of [false, true]) {
  const how = putsDown ? 'a move that puts it down as it stops' : 'a move that leaves its jump as it is';
  test(`clicked at the top of ${how}, it falls from there onto what it was on`, async () => {
    const world = await desk(), me = world.me('bit');
    try {
      world.runtime.commands.run(me, leap(HIGH, putsDown));
      await world.until(() => me.jump === HIGH, 1000);
      world.runtime.commands.activate('bit');
      const { drop, fell, landed } = await follows(world, me);
      assert.ok(drop < STEP, `${drop} px in one frame`);
      assert.equal(fell, true);
      assert.ok(landed !== null, 'it is on something again');
      assert.equal(on(me), 'window');
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });

  test(`what comes next waits until it is down, after ${how}, also when that begins with a jump`, async () => {
    const world = await desk(), me = world.me('bit');
    try {
      world.runtime.commands.run(me, leap(HIGH, putsDown));
      await world.until(() => me.jump === HIGH, 1000);
      let began = null;
      world.runtime.commands.run(me, async g => { began = { y: feet(me), on: on(me) }; me.jump = HIGH / 2; await tick(g); me.jump = 0; });
      await world.until(() => began, 3000);
      assert.deepEqual(began, { y: 600, on: 'window' });
    } finally { await world.close(); }
  });

  test(`called together with another one at the top of ${how}, it comes down first and the other one waits`, async () => {
    const world = await desk(['bit', 'clawd']), [A, B] = ['bit', 'clawd'].map(world.me);
    try {
      world.runtime.commands.run(A, leap(HIGH, putsDown));
      await world.until(() => A.jump === HIGH, 1000);
      let began = null;
      world.runtime.commands.runPair(A, B, async gA => { began = [feet(A), feet(B)]; await tick(gA); });
      let last = feet(A), drop = 0;
      await world.until(() => { drop = Math.max(drop, feet(A) - last); last = feet(A); return began; }, 3000);
      assert.ok(drop < STEP, `${drop} px in one frame`);
      assert.deepEqual(began, [600, 600]);
    } finally { await world.close(); }
  });

  test(`the other one of two is clicked while this one is at the top of ${how}: it falls from there`, async () => {
    const world = await desk(['bit', 'clawd']), [A, B] = ['bit', 'clawd'].map(world.me);
    try {
      // (Its script waits for both of them, so it ends for both as soon as one is called away.)
      world.runtime.commands.runPair(A, B, async (gA, gB) => { try { while (true) { B.jump = HIGH; await tick(gB); await tick(gA); } } finally { if (putsDown) B.jump = 0; } });
      await world.until(() => B.jump === HIGH, 1000);
      world.runtime.commands.activate('bit');
      let last = feet(B), drop = 0;
      await world.until(() => { drop = Math.max(drop, feet(B) - last); last = feet(B); return on(B) && B.jump === 0 && B.idle; }, 6000);
      assert.ok(drop < STEP, `${drop} px in one frame`);
      assert.deepEqual([on(B), world.errors], ['window', []]);
    } finally { await world.close(); }
  });

  test(`a small hop just ends, without a fall, after ${how}`, async () => {
    const world = await desk(), me = world.me('bit');
    try {
      const high = 6 * me.s;                                   // (as high as the dino hops for joy)
      world.runtime.commands.run(me, leap(high, putsDown));
      await world.until(() => me.jump === high, 1000);
      let began = 0;
      world.runtime.commands.run(me, async g => { began = 1; await tick(g); });
      const { fell, landed } = await follows(world, me, 5);
      assert.deepEqual([began, fell, landed], [1, false, 1]);
    } finally { await world.close(); }
  });

  test(`picked up at the top of ${how}, it is in the hand at once`, async () => {
    const world = await desk(), me = world.me('bit');
    try {
      world.runtime.commands.run(me, leap(HIGH, putsDown));
      await world.until(() => me.jump === HIGH && me.bbox?.b < 600 - HIGH / 2, 1000);
      const drop = world.pickUp('bit');
      await world.play(60);
      assert.deepEqual([me.held, !!me.fall], [true, false]);
      drop();
      await world.until(() => on(me), 5000);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });

  test(`out of sight at the top of ${how}, nobody sees it fall: it is where it was`, async () => {
    const world = await desk(), me = world.me('bit');
    try {
      const up = leap(HIGH, putsDown);
      world.runtime.commands.run(me, g => { me.alpha = 0; return up(g); });
      await world.until(() => me.jump === HIGH, 1000);
      world.runtime.commands.run(me, async g => { await tick(g); });
      const { fell, landed } = await follows(world, me, 5);
      assert.deepEqual([fell, landed], [false, 1]);
    } finally { await world.close(); }
  });
}
