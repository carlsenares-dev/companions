// Still begins while somebody is up in the air: nobody falls there (web/still.js), each is on a place at once. In the real runtime.
//   node --test tools/web-still-leap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { createStill } from '../web/still.js';
import { discoverLedges } from '../engine/world.js';

const { tick } = await import('../engine/core.js'), { baseOf, fallDown } = await import('../engine/travel.js'), { hooks } = await import('../engine/hooks.js');
const HIGH = 160, feet = me => me.y - me.jump;
// A move out of its own life (one that a person asked for goes on in Still): somebody plays where it is, so it does this.
const does = (me, move) => hooks.makeRoom([{ x: me.x, y: me.y }], 100, move);

// As the website does it (setMotion in web/embed.js): their own lives stop, then Still places whoever can't stay.
async function page(play) {
  let on = false;
  const still = createStill({ on: () => on });
  const world = await live(['bit'], { width: 1600, height: 900, size: 4, alive: true, seed: 'still-leap', options: { gatherings: 'never', place: still.place },
    surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 600 }] });
  still.attach(world.runtime);
  world.place('bit', 'window', 700);
  await world.play(200);
  const me = world.me('bit');
  // Every place where it shows, from now on, and whether it fell.
  const begin = async ms => {
    on = true;
    world.runtime.setOptions({ alive: false });
    still.enter();
    const shown = [];
    let fell = false;
    for (const end = world.now + ms; world.now < end;) {
      await world.frame();
      still.frame(world.now);
      fell ||= !!me.fall;
      const at = { x: Math.round(me.x), y: Math.round(feet(me)) }, last = shown.at(-1);
      if (me.alpha > 0 && (last?.x !== at.x || last?.y !== at.y)) shown.push(at);
    }
    return { shown, fell };
  };
  try { await play(world, me, begin); assert.deepEqual(world.errors, []); } finally { await world.close(); still.destroy(); }
}
const isDown = (me, { shown, fell }) => {
  assert.equal(fell, false, `no fall: ${JSON.stringify(shown)}`);
  assert.deepEqual([shown.length, shown[0]?.y, baseOf(me.anchor).id, me.jump], [1, 600, 'window', 0], JSON.stringify(shown));
};

for (const putsDown of [false, true]) {
  const how = putsDown ? 'a move that puts it down as it stops' : 'a move that leaves its jump as it is';
  test(`at the top of a jump on its spot, in ${how}`, () => page(async (world, me, begin) => {
    does(me, async g => { try { while (true) { me.jump = HIGH; await tick(g); } } finally { if (putsDown) me.jump = 0; } });
    await world.until(() => me.jump === HIGH, 1000);
    await world.play(50);
    isDown(me, await begin(2500));
  }));

  test(`in the middle of a leap along the window, in ${how}`, () => page(async (world, me, begin) => {
    does(me, async g => {
      const ledge = discoverLedges().find(l => l.id === 'window');
      Object.assign(me, { moving: true, dest: { ledge, dx: 1000, rest: 'stand' }, along: ledge });
      try { while (true) { me.x += 4; me.jump = HIGH; await tick(g); } } finally { if (putsDown) me.jump = 0; }
    });
    await world.until(() => me.jump === HIGH, 1000);
    await world.play(50);
    isDown(me, await begin(2500));
  }));
}

test('in the middle of a fall', () => page(async (world, me, begin) => {
  does(me, async g => { me.anchor = null; me.y = 250; await fallDown(g); });
  await world.until(() => me.fall, 1000);
  await world.play(100);
  assert.ok(me.fall && feet(me) < 500, 'it is still well up');
  isDown(me, await begin(2500));
}));

test('a move that only ends a moment later, on something other than pictures, leaves nobody up there', () => page(async (world, me, begin) => {
  does(me, async g => { try { while (true) { me.jump = HIGH; await tick(g); } } finally { await new Promise(r => setTimeout(r, 150)); } });
  await world.until(() => me.jump === HIGH, 1000);
  await world.play(50);
  isDown(me, await begin(2500));
}));

// (Nothing is drawn while the page is paused. What is asked for then finds whoever fades in: canCome in web/directed.js.)
test('whoever Still puts down anew is there at once, though it only fades in', () => page(async (world, me, begin) => {
  does(me, async g => { me.moving = true; for (;;) await tick(g); });
  await world.until(() => me.moving, 1000);
  await world.play(50);
  await begin(0);
  assert.ok(me.alpha > 0 && me.alpha < 0.05, `no part of the fade is missing, and it isn't out of sight: ${me.alpha}`);
  // (Nor in any picture of the fade: a page can pause in each of them.)
  let least = 1;
  for (const end = world.now + 1000; world.now < end;) { await world.frame(); least = Math.min(least, me.alpha); }
  assert.ok(least > 0, 'out of sight in the middle of it');
  assert.equal(me.alpha, 1);
}));
