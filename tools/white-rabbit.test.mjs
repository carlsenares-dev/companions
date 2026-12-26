// The White Rabbit: his watch tells the real time, whatever he loses he has again at the end, and wherever a move with the well, the
// trumpet or the umbrella is cut short, nobody stays in the ground, unseen or small, and nothing of his stays behind.
//   node --test tools/white-rabbit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, hooks, props, FLOOR } from './lib/pretend-stage.mjs';

const { travelTo } = await import('../engine/travel.js');
const { asOne } = await import('../engine/pointer.js');
const { cleanDesign } = await import('../engine/design-check.js');
const { timeOf } = await import('../engine/abilities/lateparts.js');
const { followed } = await import('../engine/abilities/fallin.js');
const { trial } = await import('../engine/abilities/herald.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const [rabbit, duck] = ['white-rabbit', 'duck'].map(read);
await loadAbilities([rabbit, duck]);

const whole = me => [me.alpha, me.sink, me.jump, me.bob, me.rot, me.moving, me.pose.variant, me.pose.grip, me.pose.legs, me.pose.armL, me.pose.armR];
const RIGHT = [1, 0, 0, 0, 0, false, null, null, 'stand', 'side', 'side'];
const kinds = () => [...props].map(p => p.kind);

test('his watch says what time it is, as a watch without morning and evening does', () => {
  assert.match(timeOf({ design: rabbit }), /^(1[0-2]|[1-9]):[0-5]\d$/);
});

test('he runs back for the glove and for the watch, and has both at the end, where he was', async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'late' });
  try {
    const me = stage.add(rabbit, 'floor', 200), home = me.x;
    let lying = 0, far = 0, over = false, was = false;
    stage.run(me, async g => { await ability('bylate').idle(g); over = true; });
    await stage.play(40000, () => { const now = kinds().includes('lateglove'); if (now && !was) lying++; was = now; far = Math.max(far, Math.abs(me.x - home)); return over; });
    assert.ok(over, 'it ends');
    assert.equal(lying, 2, 'the glove, and then the watch');
    assert.ok(far > 12 * me.s, `he ran ${far / me.s} pixels`);
    assert.ok(Math.abs(me.x - home) < 1.5 * me.s, `he is back: ${(me.x - home) / me.s}`);
    assert.deepEqual([whole(me), kinds(), stage.errors], [RIGHT, [], []]);
  } finally { stage.done(); }
});

test('without room to run he runs where he is, and stays on what he stands on', async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'narrow', windows: [{ id: 'win', x1: 100, x2: 122, rise: 60 }] });
  try {
    const me = stage.add(rabbit, 'win', 111);
    let over = false;
    stage.run(me, async g => { await ability('bylate').idle(g); over = true; });
    await stage.play(40000, () => { assert.ok(me.x >= 100 * 3 && me.x <= 122 * 3, `at ${me.x / 3}`); return over; });
    assert.deepEqual([over, whole(me), kinds(), stage.errors], [true, RIGHT, [], []]);
  } finally { stage.done(); }
});

for (const [name, scene] of [['down the well', followed], ['at court', trial]]) test(`a friend ${name}: cut short anywhere, both are there, whole and as large as before`, async () => {
  for (let at = 300; at < 19000; at += 450) {
    const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'scene' }), what = `over for both after ${at} ms`;
    try {
      const me = stage.add(rabbit, 'floor', 180), F = stage.add(duck, 'floor', 220), sizes = [me.s, F.s];
      assert.ok(hooks.playWith(me, [F], scene));
      await stage.play(at);
      for (const o of [me, F]) stage.run(o, async () => {});       // (as the runtime does it when either has something else to do)
      await stage.play(1200);
      assert.deepEqual([whole(me), whole(F).slice(0, 6), [me.s, F.s]], [RIGHT, RIGHT.slice(0, 6), sizes], what);
      assert.deepEqual([kinds(), stage.errors], [[], []], what);
    } finally { stage.done(); }
  }
});

for (const [name, scene, nudging] of [
  ['over the hole', followed, friend => friend.jump > 0],
  ['in court', trial, () => kinds().includes('parchment')],
]) test(`a friend cut short mid-wobble ${name} keeps its place`, async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'scene' });
  const me = stage.add(rabbit, 'floor', 180), friend = stage.add(duck, 'floor', 220);
  let seat = friend.anchor.dx;
  try {
    assert.ok(hooks.playWith(me, [friend], asOne(scene)));
    assert.ok(await stage.play(12000, () => {
      const dx = friend.anchor?.dx;
      if (dx == null || friend.moving) return false;
      if (nudging(friend)) return Math.abs(dx - seat) > 0.1;
      seat = dx;
      return false;
    }), 'the friend wobbles');
    stage.run(friend, async () => {});
    await stage.play(300);
    assert.equal(friend.anchor.dx, seat);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('on his way through the well, cut short anywhere, he can be seen again and is whole', async () => {
  for (let at = 100; at < 7000; at += 450) {
    const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'way' }), what = `after ${at} ms`;
    try {
      const me = stage.add(rabbit, 'floor', 60);
      stage.run(me, g => travelTo({ ledge: FLOOR, dx: 900, rest: 'stand' }, g, 'downwell'));
      await stage.play(at);
      stage.run(me, async () => {});
      await stage.play(300);
      assert.deepEqual([whole(me), kinds(), stage.errors], [RIGHT, [], []], what);
    } finally { stage.done(); }
  }
});

test('where there is no room for a well he comes out of a hole', async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'low', windows: [{ id: 'high', x1: 200, x2: 300, rise: 176 }] });
  try {
    const me = stage.add(rabbit, 'floor', 60), seen = new Set();
    let over = false;
    stage.run(me, async g => { await travelTo({ ledge: stage.ledge('high'), dx: 150, rest: 'stand' }, g, 'downwell'); over = true; });
    await stage.play(20000, () => { for (const k of kinds()) seen.add(k); return over; });
    assert.deepEqual([over, seen.has('latehole'), seen.has('well'), me.x, whole(me), stage.errors], [true, true, false, 750, RIGHT, []]);
  } finally { stage.done(); }
});

test('the table of designs takes him as he is', () => {
  const { design } = cleanDesign(rabbit, { made: false });
  assert.deepEqual(design.moves, rabbit.moves);
  assert.ok(rabbit.about.split(' ').length <= 60);
});
