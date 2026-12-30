import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, props, cast, ability, env, fx, FLOOR } from './lib/pretend-stage.mjs';
import { recordings, smallIdles, skins } from './lib/player-reach.mjs';
import { setMode } from '../engine/modes.js';
import { admit, open } from '../engine/records.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';
import { idleFitsRoom } from '../engine/idle-room.js';
import { travelTo } from '../engine/travel.js';
import { ledgesFor } from '../engine/companion.js';
import { surfaceBelow } from '../engine/world.js';

const windows = [{ id: 'a', x1: 10, x2: 100, rise: 34 }, { id: 'b', x1: 120, x2: 175, rise: 34 }];
const blocks = () => [...props].find(p => p.kind === 'blocks');

async function releasing(move, check) {
  const stage = makeStage({ windows, s: 3, fps: 50, seed: move });
  try {
    setMode('ambient', cast);
    const me = stage.add(skins[0], 'a', move === 'bridge' ? 91 : 42);
    stage.run(me, g => {
      if (move === 'bridge') return travelTo({ ledge: stage.ledge('b'), dx: 9 * me.s, rest: 'stand' }, g, 'playerbridge', false, 'life');
      open([g], admit(me, 'playerlikeness'));
      return ability('playerlikeness').idle(g);
    });
    const started = await stage.play(12000, () => blocks()?.done || !me.busy);
    assert.deepEqual(stage.errors, []);
    assert.ok(started && blocks()?.done, 'still drawn as it starts to go');
    await check(stage, me, blocks());
    assert.deepEqual(stage.errors, []);
    assert.equal(blocks(), undefined);
  } finally { setMode(null); stage.done(); }
}

// Draw just the cushions, at the same instant, in companion pixels.
function edges(stage, work) {
  assert.ok(work.list.every(b => !b.loose));
  env.ctx.reset();
  work.draw(stage.now());
  const [l, , r] = env.ctx.bounds;
  return [l / stage.s, r / stage.s];
}

test('the bridge shrinks from the starting side once its builder is across', () =>
  releasing('bridge', async (stage, me, work) => {
    assert.ok(me.x >= 120 * me.s && !me.jump);
    assert.deepEqual(edges(stage, work), [100, 120]);
    assert.equal(fx.count(), 0);
    await stage.play(100);
    const [left, right] = edges(stage, work);
    assert.ok(left > 102 && left < 103);
    assert.equal(right, 120);
    await stage.play(100);
    assert.equal(work.list.length, 1);
    const [l, r] = edges(stage, work);
    assert.ok(l > 110 && r < 120 && r - l > 4 && r - l < 7);
    await stage.play(120);
    assert.equal(work.list.length, 0);
    assert.equal(fx.count(), 0);
    assert.equal(me.anchor.ledge.id, 'b');
  }));

test('the figure takes off as its cushion shrinks into its middle', () =>
  releasing('figure', async (stage, me, work) => {
    const [left, right] = edges(stage, work);
    assert.ok(Math.abs(right - left - 10) < 0.01);
    await stage.play(100);
    assert.ok([...props].some(p => p.kind === 'likeness' && p.hop > 0));
    const [l, r] = edges(stage, work);
    assert.ok(Math.abs((l + r) - (left + right)) < 1);
    assert.ok(Math.abs(r - l - 5) < 0.01);
    await stage.play(100);
    assert.equal(work.list.length, 0);
    assert.equal(blocks(), undefined);
    await stage.play(200);
    assert.equal(fx.count(), 0);
    await stage.play(400);
    assert.equal(me.busy, false);
  }));

for (const move of ['bridge', 'figure']) for (const cut of ['pick up', 'close a', ...(move === 'bridge' ? ['close b'] : [])]) {
  test(move + ' clears during release on ' + cut, () =>
    releasing(move, async (stage, me, work) => {
      await stage.play(60);
      assert.ok(work.list.length);
      if (cut === 'pick up') stage.pickUp(me);
      else stage.wins.splice(cut === 'close a' ? 0 : 1, 1);
      await stage.play(60);
      assert.equal(work.list.length, 0);
      assert.equal(props.has(work), false);
      await stage.play(1600);
      assert.equal([...props].some(p => p.kind === 'likeness'), false);
    }));
}

for (const mode of [null, 'ambient']) test('another companion falls through the gap with a ' + (mode || 'regular') + ' bridge', async () => {
  const stage = makeStage({ windows, s: 3, fps: 50 });
  try {
    setMode(mode, cast);
    const me = stage.add(skins[0], 'a', 91), other = stage.add(skins[1], 'floor', 110);
    stage.run(me, g => travelTo({ ledge: stage.ledge('b'), dx: 9 * me.s, rest: 'stand' }, g, 'playerbridge', false, 'life'));
    const below = () => surfaceBelow(110 * me.s, me.y - 2 * me.s, ledgesFor(other)).ledge;
    assert.ok(await stage.play(9000, () => blocks()?.list.length === 2));
    assert.equal(below(), FLOOR);
    assert.ok(await stage.play(4000, () => blocks()?.done));
    assert.equal(below(), FLOOR);
    stage.pickUp(other);
    other.y = me.y - 2 * me.s;
    stage.letGo(other);
    await stage.play(4000);
    assert.deepEqual(stage.errors, []);
    assert.equal(other.anchor.ledge, FLOOR);
  } finally { setMode(null); stage.done(); }
});

for (const id of smallIdles) test(id + ' fits its Ambient reach facing either way', async () => {
  const room = IDLE_REACH.player[id].small;
  assert.ok(room?.local);
  for await (const bounds of recordings(id)) {
    for (const [side, n] of Object.entries(bounds)) {
      // The table was measured on one skin alone. Another's hat or armor may reach a pixel further, and two who swap three.
      const most = room[side] + (id === 'playerswap' ? 3 : 1);
      assert.ok(n > 0 && n <= most, `${id} reaches ${n} ${side}, allowed ${most}`);
    }
  }
});

// (Without a mode, or in a livelier one, what brings others in waits there until nobody else is around: its table was measured alone.)
for (const [mode, fits] of [['ambient', true], [null, false]]) test((mode ?? 'without a mode') + ' under a ceiling with others around', () => {
  const stage = makeStage({ windows: [{ id: 'a', x1: 10, x2: 120, rise: 34 }], s: 3 });
  try {
    setMode(mode, cast);
    const me = stage.add(skins[0], 'a', 60), geom = me.anchor.ledge.geom;
    stage.add(skins[1], 'a', 85);
    me.anchor.ledge.geom = () => ({ ...geom(), room: 60 * me.s });
    for (const id of ['playerbows', 'playercake', 'playerswap']) assert.equal(idleFitsRoom(me, id), fits, id);
  } finally { setMode(null); stage.done(); }
});
