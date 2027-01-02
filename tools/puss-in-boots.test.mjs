// What nobody would see go wrong at once with Puss in Boots: his boots, his hat and his crown are always there once, on him or off him,
// also where he is taken away in the middle of something or the place he sent his boots to has gone.
//   node --test tools/puss-in-boots.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, crooked, FLOOR } from './lib/pretend-stage.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const puss = read('puss-in-boots'), bit = read('bit');
await loadAbilities([puss, bit]);
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { sideFor } = await import('../engine/abilities/wolfparts.js');
const count = kind => [...props].filter(o => o.kind === kind).length;

// The pairs of boots that are to be seen: on his legs, off him, grown, or in the look he sleeps in.
const pairs = me => (me.pose.legs !== 'none' && me.pose.variant !== 'unshod' ? 1 : 0) + count('puss-boots') + count('puss-boot') + (me.pose.variant === 'nap' ? 1 : 0);
const hats = me => (/bare/.test(me.pose.variant ?? '') ? 0 : 1) + count('puss-hat');

const scenes = {
  'the boots go first': (g, stage) => travelTo({ ledge: stage.ledge('a'), dx: 30 * stage.s, rest: 'stand' }, g, 'bootsfirst'),
  'asleep in a boot': g => sleep(g, () => true, { minMs: 3000, bed: false }),
  'shines a boot': g => ability('bootshine').idle(g),
  'bows': g => ability('carabas').idle(g),
};
for (const [name, run] of Object.entries(scenes)) test(`${name}: one pair of boots and one hat all the while, and both on him in the end`, async () => {
  for (const cut of [null, 700, 1500, 2600, 4200]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 120, windows: [{ id: 'a', x1: 110, x2: 180, rise: 40 }] }), me = stage.add(puss, 'floor', 60);
    try {
      stage.run(me, g => run(g, stage));
      const begun = stage.now(), wrong = [];
      await stage.play(40000, () => {
        if (pairs(me) !== 1) wrong.push(`${pairs(me)} pairs at ${stage.now() - begun}`);
        if (hats(me) !== 1) wrong.push(`${hats(me)} hats at ${stage.now() - begun}`);
        return !me.busy || (cut && stage.now() - begun > cut);
      });
      if (cut) { stage.pickUp(me); await stage.play(300); }
      assert.deepEqual(wrong, []);
      assert.deepEqual(stage.errors, []);
      assert.deepEqual([...props].map(o => o.kind), []);
      assert.deepEqual([pairs(me), hats(me), me.pose.legTurns ?? null, me.pose.hatDrop ?? 0], [1, 1, null, 0]);
      if (!cut) assert.deepEqual(crooked(me), []);
    } finally { stage.done(); }
  }
});

test('another hat stays on while he bows and while he lifts it', async () => {
  for (const move of ['carabas', 'bootshine']) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(puss, 'floor', 90);
    me.outfit = { ...me.outfit, head: 'tophat' };
    try {
      stage.run(me, g => ability(move).idle(g));
      let taken = 0;
      await stage.play(40000, () => { taken += count('puss-hat'); return !me.busy; });
      assert.equal(taken, 0, move);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('the friend he names keeps one crown, whoever goes away in the middle', async () => {
  for (const leaves of [null, 'him', 'the friend']) {
    const stage = makeStage({ s: 3, fps: 30, w: 220, h: 96 }), me = stage.add(puss, 'floor', 90), friend = stage.add(bit, 'floor', 130);
    try {
      stage.run(me, g => ability('carabas').idle(g));
      assert.ok(await stage.play(12000, () => count('worn') === 1), 'the crown is on');
      if (leaves) stage.pickUp(leaves === 'him' ? me : friend);
      assert.ok(await stage.play(12000, () => !me.busy && !friend.busy));
      assert.equal(count('worn'), 1);
      assert.equal(count('puss-hat'), 0);
      assert.deepEqual(stage.errors, []);
      assert.ok(await stage.play(60000, () => !count('worn')), 'it is gone again after a while');
    } finally { stage.done(); }
  }
});

test('the ogre comes only where there is room for him, and he is either an ogre or a mouse', async () => {
  const small = makeStage({ s: 3, fps: 30, w: 200, h: 96, windows: [{ id: 'a', x1: 80, x2: 104, rise: 30 }] }), he = small.add(puss, 'a', 12);
  try { assert.equal(ability('ogremouse').room(he), false); } finally { small.done(); }
  for (const x of [20, 100, 180]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(puss, 'floor', x);
    try {
      assert.ok(ability('ogremouse').room(me) && sideFor(me, 19, 1, 9));
      stage.run(me, g => ability('ogremouse').idle(g));
      let most = 0, both = 0;
      await stage.play(30000, () => { most = Math.max(most, count('puss-ogre')); both = Math.max(both, count('puss-ogre') + count('puss-mouse')); return !me.busy; });
      assert.deepEqual([most, both, props.size, stage.errors], [1, 1, 0, []]);
      assert.deepEqual(crooked(me), []);
    } finally { stage.done(); }
  }
});

test('a pest walks into the bag by itself, and neither is there any more in the end', async () => {
  for (const kind of ['bug', 'glitch']) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 96 }), me = stage.add(puss, 'floor', 90);
    let pest;
    try {
      stage.run(me, async g => { pest = spawnPest(g, me.anchor, kind); await pestAppears(g, pest); await ability('bagtrap').attack(g, pest); });
      assert.ok(await stage.play(20000, () => pest?.hit === 1), 'caught');
      assert.ok(Math.abs(pest.x - me.x) < 16 * me.s);
      assert.ok(await stage.play(20000, () => !me.busy));
      assert.deepEqual([pest.alive, props.size, stage.errors], [false, 0, []]);
    } finally { stage.done(); }
  }
});

test('his walk ends with both boots under him, exactly where he was going', async () => {
  for (const far of [-50, -4, 3, 47]) {
    const stage = makeStage({ s: 3, fps: 30, w: 240, h: 96 }), me = stage.add(puss, 'floor', 120);
    try {
      stage.run(me, g => travelTo({ ledge: FLOOR, dx: (120 + far) * stage.s, rest: 'stand' }, g, 'walk'));
      assert.ok(await stage.play(9000, () => !me.busy));
      assert.deepEqual([me.x, me.rot, me.bob, me.pose.legTurns ?? null, stage.errors], [(120 + far) * stage.s, 0, 0, null, []]);
    } finally { stage.done(); }
  }
});
