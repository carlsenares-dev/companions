// Something new begins for one that a jump of its own (me.jump) has well up in the air: it falls from there, whatever the move it was
// in puts back as it stops, and then the new thing begins. A small hop just ends, as ever. In the real runtime.
//   node --test tools/cut-in-the-air.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';

const { tick, isCurrent } = await import('../engine/core.js'), { baseOf } = await import('../engine/travel.js');
const { hooks } = await import('../engine/hooks.js'), { alongEdge } = await import('../engine/edges.js');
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

// A jump that is on its way down, `by` px a frame, cut there: the first steps of the fall beside the last one of the jump.
async function cutGoingDown(by, putsDown) {
  const world = await desk(), me = world.me('bit');
  try {
    world.runtime.commands.run(me, async g => {
      try { for (let high = HIGH * 2; high > 0; high -= by) { me.jump = high; await tick(g); } } finally { if (putsDown) me.jump = 0; }
    });
    await world.until(() => me.jump > HIGH - by && me.jump <= HIGH, 3000);
    world.runtime.commands.activate('bit');
    const steps = [];
    let last = feet(me);
    for (let k = 0; k < 3; k++) { await world.frame(); steps.push(feet(me) - last); last = feet(me); }
    await world.until(() => on(me) && me.jump === 0 && !me.fall, 3000);
    assert.deepEqual([on(me), world.errors], ['window', []]);
    return steps;
  } finally { await world.close(); }
}
for (const putsDown of [false, true]) test(`cut on its way down it goes on falling as fast as it was, after a move that ${putsDown ? 'puts it down' : 'leaves its jump'}`, async () => {
  for (const by of [4, 9, 16]) {
    const steps = await cutGoingDown(by, putsDown), moved = steps.filter(step => step > 0);
    assert.ok(moved[0] >= by / 2 && moved[0] < by * 2, `${by} px a frame, then ${steps.map(step => step.toFixed(1))}`);
  }
});
test('put lower in one go by its move and cut just then, it falls from there as ever', async () => {
  const steps = await cutGoingDown(100, false);
  assert.ok(Math.max(...steps) < STEP, `${steps.map(step => step.toFixed(1))}`);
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

// ---------- once it is down, or on its way down ----------

test('one that has landed by itself meanwhile stays down when a third one of the group is clicked', async () => {
  const world = await desk(['bit', 'clawd', 'dino']), [A, B, C] = ['bit', 'clawd', 'dino'].map(world.me);
  try {
    await world.play(1200);                                    // (all three have settled in: they are free to play)
    let landed = false;
    world.runtime.commands.run(A, async () => {
      hooks.playWith(A, [B, C], async ([gA, gB, gC]) => {
        B.jump = 80;
        while (isCurrent(gC)) await tick(gB);
        B.jump = 40; await tick(gB);
        B.jump = 0; landed = true; await tick(gA);             // (a frame on its feet, and the group ends)
      });
    });
    await world.until(() => B.jump === 80 && B.bbox?.b < 540, 2000);
    world.runtime.commands.activate('dino');
    await world.until(() => landed, 1000);
    let highest = 600;
    for (let k = 0; k < 40; k++) { await world.frame(); highest = Math.min(highest, feet(B)); }
    assert.deepEqual([highest, on(B), world.errors], [600, 'window', []]);
  } finally { await world.close(); }
});

for (const later of [16, 80, 240]) test(`clicked again ${later} ms later, the cat goes on falling the same way`, async () => {
  const world = await desk(['cat']), me = world.me('cat');
  try {
    world.runtime.commands.run(me, leap(HIGH, true));
    await world.until(() => me.jump === HIGH && me.bbox?.b < 540, 1000);
    world.runtime.commands.activate('cat');
    await world.play(later);
    const before = feet(me);
    assert.ok(before < 600, 'still in the air');
    world.runtime.commands.activate('cat');
    const { drop, landed } = await follows(world, me);
    assert.ok(feet(me) >= before && drop < STEP, `${drop} px in one frame`);
    assert.ok(landed !== null && landed * 16 + later < 1000, `${landed} frames`);
    assert.deepEqual([on(me), world.errors], ['window', []]);
  } finally { await world.close(); }
});

// (Between the end of the first fall and the beginning of the next one there can be a picture, however far that has come.)
test('a picture is drawn while the second click still takes over: the cat goes on falling the same way', async () => {
  for (let turns = 0; turns < 24; turns++) {
    const world = await desk(['cat']), me = world.me('cat');
    try {
      world.runtime.commands.run(me, leap(HIGH, true));
      await world.until(() => me.jump === HIGH && me.bbox?.b < 540, 1000);
      world.runtime.commands.activate('cat');
      await world.play(80);
      world.runtime.commands.activate('cat');
      for (let k = 0; k < turns; k++) await null;
      const { drop, landed } = await follows(world, me);
      assert.ok(drop < STEP && landed !== null && landed * 16 < 1000, `after ${turns} turns: ${drop} px in one frame, ${landed} frames`);
    } finally { await world.close(); }
  }
});

for (const [what, leaves] of Object.entries({
  'is clicked': world => world.runtime.commands.activate('bit'),
  'is picked up': world => { world.pickUp('bit'); },
  'is taken off the screen': world => world.runtime.setOnScreen('bit', false),
})) test(`the cat is up in the air as the friend it plays with ${what}: it is back on its feet in less than a second`, async () => {
  const world = await desk(['bit', 'cat']), [A, B] = ['bit', 'cat'].map(world.me);
  try {
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { while (true) { B.jump = HIGH; await tick(gB); await tick(gA); } } finally { B.jump = 0; } });
    await world.until(() => B.jump === HIGH && B.bbox?.b < 540, 1000);
    leaves(world);
    const { drop, landed } = await follows(world, B, 300);
    assert.ok(drop < STEP, `${drop} px in one frame`);
    assert.ok(landed !== null && landed * 16 < 1000, `${landed} frames`);
    assert.deepEqual([on(B), world.errors], ['window', []]);
  } finally { await world.close(); }
});

// ---------- onto what it jumped from ----------

const HAND = { id: 'by hand', kind: 'edge', x1: 100, x2: 1500, y: 420, byHand: true, near: 8 };
async function putByHand() {
  const world = await desk(['bit']), me = world.me('bit');
  world.screen.surfaces.push({ ...HAND });
  await world.frame();
  world.runtime.commands.drop('bit', { x: 700, y: 423 - (me.shape.bh + me.shape.leg) * me.s });
  await world.until(() => on(me) === 'by hand' && me.idle, 3000);
  return { world, me };
}
const upAgain = async (world, me) => {
  world.runtime.commands.run(me, leap(HIGH, true));
  await world.until(() => me.jump === HIGH && me.bbox?.b < me.y - HIGH / 2, 1000);
};

test('on a place that a person put it on, it comes down there again, and the place stays its own', async () => {
  const { world, me } = await putByHand();
  try {
    assert.equal(me.put?.id, 'by hand');
    await upAgain(world, me);
    let began = null;
    world.runtime.commands.run(me, async g => { began = [on(me), feet(me), me.put?.id]; await tick(g); });
    await world.until(() => began, 3000);
    assert.deepEqual([began, world.errors], [['by hand', 420, 'by hand'], []]);
  } finally { await world.close(); }
});

test('that place is gone while it falls: it goes on down to the next one below', async () => {
  const { world, me } = await putByHand();
  try {
    await upAgain(world, me);
    world.runtime.commands.activate('bit');
    await world.play(80);
    world.screen.surfaces.splice(world.screen.surfaces.findIndex(s => s.id === 'by hand'), 1);
    const { drop, landed } = await follows(world, me);
    assert.ok(landed !== null && drop < STEP, `${drop} px in one frame`);
    assert.deepEqual([on(me), me.put, world.errors], ['window', null, []]);
  } finally { await world.close(); }
});

for (const [what, y] of [['a line of text', 420], ['a window with another one above it', 600]]) test(`from ${what} it comes down on that again`, async () => {
  const world = await desk(['bit']), me = world.me('bit'), text = y === 420;
  try {
    world.screen.surfaces.push(text ? { id: 'line', kind: 'text', x1: 100, x2: 1500, y } : { id: 'above', kind: 'edge', x1: 100, x2: 1500, y: 600 - HIGH / 2 });
    await world.frame();
    if (text) world.place('bit', 'line', 500);
    await world.play(100);
    await upAgain(world, me);
    world.runtime.commands.activate('bit');
    const { drop } = await follows(world, me);
    assert.ok(drop < STEP, `${drop} px in one frame`);
    assert.deepEqual([on(me), feet(me), world.errors], [text ? 'line' : 'window', y, []]);
  } finally { await world.close(); }
});

test('leaping along a line of text, it comes down on that line', async () => {
  const world = await desk(['bit']), me = world.me('bit');
  try {
    world.screen.surfaces.push({ id: 'line', kind: 'text', x1: 100, x2: 1500, y: 420 });
    await world.frame();
    world.place('bit', 'line', 500);
    const line = me.anchor.ledge;
    await world.play(100);
    world.runtime.commands.run(me, async g => {
      me.along = alongEdge(line); me.anchor = null; me.moving = true;
      while (true) { me.jump = HIGH; me.x += 2; await tick(g); }
    });
    await world.until(() => me.jump === HIGH && me.bbox?.b < 420 - HIGH / 2, 1000);
    world.runtime.commands.activate('bit');
    const { drop } = await follows(world, me);
    assert.ok(drop < STEP, `${drop} px in one frame`);
    assert.deepEqual([on(me), feet(me), me.anchor.ledge === line, world.errors], ['line', 420, true, []]);
  } finally { await world.close(); }
});
