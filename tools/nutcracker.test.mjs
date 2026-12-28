// The jaw and the missing moustache use pose.patch, which survives resetPose. Check the
// actual moves at the moments when a pickup could otherwise leave a permanent change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, FLOOR } from './lib/pretend-stage.mjs';
import { cleanDesign } from '../engine/design-check.js';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const soldier = read('nutcracker'), bit = read('bit');
await loadAbilities([soldier, bit]);
const { sleep, wave } = await import('../engine/acts.js');
const { rigOf } = await import('../engine/companion.js');
const { turnTo } = await import('../engine/abilities/jump.js');
const { spawnPest, pestAppears } = await import('../engine/pests.js');
const { travelTo } = await import('../engine/travel.js');
const has = kind => [...props].some(o => o.kind === kind);

test('raised arm looks belong to the front drawing and must exist', () => {
  const design = structuredClone(soldier);
  design.body.arms.wave = 'missing';
  assert.equal(cleanDesign(design, { made: false }).design.body.arms.wave, undefined);
  const { arms } = cleanDesign(soldier, { made: false }).design.body;
  assert.deepEqual([arms.wave, arms.up], ['salute', 'armsUp']);
});

test('a wave touches the brim three times, then both arms can stand clear of the face', async () => {
  const stage = makeStage({ s: 3 }), me = stage.add(soldier, 'floor', 80);
  // Read the last square painted at each place, so an arm hidden behind the head cannot pass.
  const drawing = () => {
    const { px, L0, top } = rigOf(me, stage.now());
    const seen = new Map(px.map(([x, y, tag]) => [[x - L0, y - top].join(), tag]));
    return (c, r) => seen.get([c, r].join());
  };
  try {
    stage.run(me, wave);
    for (let k = 0; k < 3; k++) {
      assert.ok(await stage.play(400, () => me.pose.armR === 'up'));
      const salute = drawing();
      assert.deepEqual([salute(9, 4), salute(10, 4), salute(12, 8)], ['@L', '@W', '@R']);
      assert.equal(salute(-2, 8), undefined);
      assert.ok(await stage.play(400, () => me.pose.armR === 'side'));
      assert.equal(drawing()(12, 8), undefined);
    }
    assert.ok(await stage.play(400, () => !me.busy));
    assert.deepEqual(stage.errors, []);
    me.pose.armL = me.pose.armR = 'up';
    const up = drawing();
    for (const c of [-2, 12]) {
      assert.equal(up(c, 4), '@W');
      assert.equal(up(c, 6), '@G');
      for (let r = 7; r <= 12; r++) assert.equal(up(c, r), '@R');
    }
    assert.deepEqual([up(0, 9), up(10, 9)], ['@K', '@K']);
    me.pose.hold = 'swordUp';
    assert.equal(drawing()(12, 8), undefined);
    me.pose.hold = null;
    turnTo(me, 1);
    assert.equal(drawing()(12, 8), undefined);
  } finally { stage.done(); }
});

test('the scarf hangs from the coat on both profiles', () => {
  const stage = makeStage({ s: 3 }), me = stage.add(soldier, 'floor', 80);
  try {
    me.outfit.body = 'scarf';
    for (const dir of [-1, 1]) {
      turnTo(me, dir);
      const { px, ar, bottom } = rigOf(me, stage.now());
      const scarf = px.filter(([, , color]) => color === '#D8343F' || color === '#F4F1EA');
      const ends = scarf.filter(([, y]) => y === bottom);
      assert.equal(ends.length, 1);
      const [[end]] = ends;
      for (let r = ar; r <= bottom; r++) {
        assert.ok(scarf.some(([x, y]) => x === end && y === r), 'continuous from the collar');
        assert.ok(px.some(([x, y, tag]) => x === end && y === r && ['@R', '@G', '@K'].includes(tag)), 'on the coat');
      }
    }
  } finally { stage.done(); }
});

const scenes = {
  mouseking: g => ability('mouseking').idle(g),
  walnut: g => ability('walnut').idle(g),
  nap: g => sleep(g, () => true, { minMs: 6400, bed: false }),
};
for (const kind of ['bug', 'glitch']) scenes[kind] = async g => {
  const pest = spawnPest(g, g.me.anchor, kind);
  await pestAppears(g, pest);
  await ability('walnutshot').attack(g, pest);
};

for (const [name, run] of Object.entries(scenes)) test(`${name} ends cleanly, also if picked up with the face changed`, async () => {
  for (const cut of [false, true]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(soldier, 'floor', 80);
    try {
      stage.run(me, run);
      assert.ok(await stage.play(8000, () => !!me.pose.patch), 'the jaw drops or the moustache goes');
      if (name === 'mouseking') assert.ok(has('mouseking'));
      else {
        assert.ok(me.pose.tail > 0);
        assert.ok(has(name === 'nap' ? 'snore' : 'walnut'));
      }
      if (cut) stage.pickUp(me);
      assert.ok(await stage.play(14000, () => !me.busy));
      assert.deepEqual(stage.errors, []);
      assert.equal(me.pose.patch, null);
      assert.equal(me.pose.tail, 0);
      assert.equal(props.size, 0);
    } finally { stage.done(); }
  }
});

test('the snore only asks for drifting frames while it shows', async () => {
  const stage = makeStage({ s: 3 }), me = stage.add(soldier, 'floor', 80);
  try {
    stage.run(me, g => sleep(g, () => false, { bed: false }));
    assert.ok(await stage.play(4000, () => me.sleeping));
    const snore = me.napGear;
    const redraw = () => typeof snore.redraw === 'function' ? snore.redraw(stage.now()) : snore.redraw;
    assert.equal(redraw(), 'still');
    assert.ok(await stage.play(3200, () => snore.t > 0.4));
    assert.equal(redraw(), 'drift');
    assert.ok(await stage.play(3200, () => snore.t > 0.95));
    assert.deepEqual([redraw(), me.pose.patch, me.pose.tail, stage.errors], ['still', null, 0, []]);
  } finally { stage.done(); }
});

test('the cracked nut travels to the friend, on either side', async () => {
  for (const dir of [-1, 1]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(soldier, 'floor', 100);
    const friend = stage.add(bit, 'floor', 100 + dir * 36);
    try {
      stage.run(me, scenes.walnut);
      assert.ok(await stage.play(7000, () => [...props].some(o => o.kind === 'walnut' && o.cracked && o.x > 34)));
      assert.equal(me.face, dir);
      assert.ok(await stage.play(1000, () => !has('walnut') && friend.pose.eyes === 'closed'));
      assert.ok(await stage.play(5000, () => !me.busy && !friend.busy));
      assert.deepEqual(stage.errors, []);
      assert.equal(props.size, 0);
    } finally { stage.done(); }
  }
});

test('a march swings both ways, then the boots come together at the destination', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(soldier, 'floor', 120);
  try {
    stage.run(me, g => travelTo({ ledge: FLOOR, dx: 60 * stage.s, rest: 'stand' }, g, 'walk'));
    for (const sign of [1, -1]) assert.ok(await stage.play(1600, () => me.pose.stride * sign > 1));
    assert.ok(await stage.play(6000, () => !me.busy));
    assert.deepEqual(stage.errors, []);
    assert.deepEqual([me.x, me.bob, me.pose.stride, me.pose.tail], [60 * stage.s, 0, 0, 0]);
  } finally { stage.done(); }
});
