// A new action for a companion that is on its way: walking, it goes on from where it is; in the air it lands where it was
// going.   node --test tools/no-jump.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';

const { travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');

let live = null;
afterEach(async () => { await live?.stop(); live = null; });

// Bit, on its way along the floor from the left to the right (`way`), a third of it behind it.
async function onItsWay(way, reached) {
  live = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never' } });
  await live.step(60);
  const me = live.cast[0], spot = x => ({ ledge: FLOOR, dx: x, rest: 'stand' });
  live.runtime.commands.run(live.cast[0], g => travelTo(spot(200), g, 'walk'));
  assert.ok(await live.until(() => !me.moving && Math.abs(me.x - 200) < 1), 'it is at the left');
  live.runtime.commands.run(live.cast[0], g => travelTo(spot(1000), g, way));
  assert.ok(await live.until(() => reached(me)), 'it is on its way');
  assert.ok(me.moving && me.x > 200 && me.x < 900);
  return me;
}
// How far it went at most from one of the next frames to the next.
async function largestStep(me, frames = 40) {
  let most = 0;
  for (let i = 0; i < frames; i++) { const { x, y } = me; await live.step(); most = Math.max(most, Math.hypot(me.x - x, me.y - y)); }
  return most;
}

test('walking, it goes on from where it is when a new action starts', async () => {
  const me = await onItsWay('walk', c => c.x > 500);
  const x = me.x;
  live.runtime.commands.run(live.cast[0], async () => {});
  assert.ok(await largestStep(me) < 8, 'no jump');
  assert.ok(Math.abs(me.x - x) < 8 && me.anchor && !me.moving, `it stands where it was: ${x} and ${me.x}`);
  assert.deepEqual(live.errors, []);
});

test('nor does it jump when Show me asks for something', async () => {
  const me = await onItsWay('walk', c => c.x > 500);
  const x = me.x;
  let answer = null;
  live.runtime.showMe.play('bit', 'think').then(a => { answer = a; });
  assert.ok(await largestStep(me) < 8, 'no jump');
  assert.ok(await live.until(() => answer, 2000));
  assert.equal(answer.played, true);
  assert.ok(Math.abs(me.x - x) < 8, `it did it where it was: ${x} and ${me.x}`);
  assert.deepEqual(live.errors, []);
});

test('paused right after something was asked of it, it stays where it is', async () => {
  const me = await onItsWay('walk', c => c.x > 500);
  live.runtime.commands.run(live.cast[0], async () => {});
  live.runtime.pause();
  const x = me.x;
  await new Promise(done => setTimeout(done, 400));      // (longer than a new action waits for the one before)
  assert.ok(Math.abs(me.x - x) < 1, `${x} and ${me.x}`);
  live.runtime.resume();
  assert.ok(await largestStep(me) < 8, 'nor does it jump afterwards');
});

test('in the air, it lands where it was going', async () => {
  const me = await onItsWay('jetpack', c => c.y < 760);
  live.runtime.commands.run(live.cast[0], async () => {});
  await live.step(20);
  assert.ok(Math.abs(me.x - 1000) < 30 && me.anchor?.ledge === FLOOR && !me.moving, `${me.x},${me.y}`);
});
