// Humpty Dumpty never falls. Whatever happens instead ends with all of him in one piece, the right way up; and wherever a move is cut short,
// nothing of the wall, the King's men, the horse or the egg cup stays behind, and he can be seen.
//   node --test tools/humpty-dumpty.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, hooks, props, FLOOR } from './lib/pretend-stage.mjs';

const { travelTo } = await import('../engine/travel.js');
const { asOne } = await import('../engine/abilities/company.js');
const { fall } = await import('../engine/abilities/greatfall.js');
const { lesson } = await import('../engine/abilities/paysextra.js');
const { BROKEN, OPENED, TALL } = await import('../engine/abilities/humptyparts.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const [egg, duck, fox] = ['humpty-dumpty', 'duck', 'fox'].map(read);
await loadAbilities([egg, duck, fox]);

const whole = me => [me.alpha, me.sink, me.jump, me.bob, me.rot, me.moving, me.tint ?? null, me.pose.variant, me.pose.patch ?? null, me.pose.sit, me.pose.legs, me.pose.armL, me.pose.armR];
const RIGHT = [1, 0, 0, 0, 0, false, null, null, null, false, 'stand', 'side', 'side'];
const kinds = () => [...props].map(p => p.kind);

test('his pieces are all of him', () => {
  for (const cuts of [BROKEN, OPENED]) {
    const rows = Object.values(cuts).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k));
    assert.deepEqual(rows, Array.from({ length: TALL }, (_, k) => k));
  }
  assert.equal(egg.body.art.length + egg.body.legs.length, TALL);
});

for (const [name, friends] of [['alone', 0], ['with a friend', 1], ['with two', 2]]) test(`he falls, ${name}, and is put together again where he was`, async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: name });
  try {
    const me = stage.add(egg, 'floor', 200), others = [duck, fox].slice(0, friends).map((d, k) => stage.add(d, 'floor', k ? 250 : 160)), home = me.x, seen = new Map();
    if (friends) assert.ok(hooks.playWith(me, others, asOne(fall))); else stage.run(me, g => fall([g]));
    let pieces = false;
    assert.ok(await stage.play(60000, () => { const now = kinds(); if (now.includes('shell')) pieces = true; for (const k of new Set(now)) seen.set(k, Math.max(seen.get(k) || 0, now.filter(q => q === k).length)); return pieces && me.idle && !me.busy; }), 'it ends');
    assert.equal(seen.get('toast') || 0, 2 - friends, "the King's men come for the friends who aren't there");
    assert.deepEqual([me.x, whole(me), kinds(), stage.errors], [home, RIGHT, [], []]);
  } finally { stage.done(); }
});

test('right under the top of the screen he falls without a wall', async () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'low', windows: [{ id: 'high', x1: 150, x2: 260, rise: 172 }] });
  try {
    const me = stage.add(egg, 'high', 200);
    let over = false, highest = 0;
    stage.run(me, async g => { await fall([g]); over = true; });
    await stage.play(60000, () => { highest = Math.max(highest, me.jump); return over; });
    assert.ok(highest < 6 * me.s, `${highest / me.s} pixels up`);           // (half as wide as he is, when he lies over on his side)
    assert.deepEqual([over, whole(me), kinds(), stage.errors], [true, RIGHT, [], []]);
  } finally { stage.done(); }
});

// Each of his moves cut short at many moments (as the runtime does it: for everybody in it at once).
const CUTS = {
  greatfall: [500, 24000, 800, (me, [F, G]) => hooks.playWith(me, [F, G], asOne(fall))],
  'greatfall alone': [500, 22000, 800, (me, _, stage) => stage.run(me, g => fall([g]))],
  paysextra: [300, 20000, 700, (me, [F]) => hooks.playWith(me, [F], gs => lesson(gs))],
  grinmeets: [300, 11000, 500, (me, _, stage) => stage.run(me, g => ability('grinmeets').idle(g))],
  kingshorse: [100, 6000, 300, (me, _, stage) => stage.run(me, g => travelTo({ ledge: FLOOR, dx: 1000, rest: 'stand' }, g, 'kingshorse'))],
};
for (const [name, [from, to, step, begin]] of Object.entries(CUTS)) test(`${name}: cut short anywhere, nothing stays behind`, async () => {
  for (let at = from; at < to; at += step) {
    const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'cut' }), what = `after ${at} ms`;
    try {
      const me = stage.add(egg, 'floor', 200), others = [stage.add(duck, 'floor', 160), stage.add(fox, 'floor', 250)];
      begin(me, others, stage);
      await stage.play(at);
      for (const o of [me, ...others]) stage.run(o, async () => {});
      await stage.play(1200);
      assert.deepEqual([whole(me), kinds(), stage.errors], [RIGHT, [], []], what);
      for (const o of others) assert.deepEqual([o.alpha, o.sink, o.jump, o.rot, o.moving], [1, 0, 0, 0, false], what);
    } finally { stage.done(); }
  }
});
