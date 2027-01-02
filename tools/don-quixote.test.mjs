// The basin is on his head, in his hand, on the ground or on the tip of his lance, and slips over his eyes: part of that is a look
// and a number that stay as they are when a move is cut short. And the lance has to be back in his hand each time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, FLOOR } from './lib/pretend-stage.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const knight = read('don-quixote'), duck = read('duck');
await loadAbilities([knight, duck]);
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const WINDOW = [{ id: 'w', x1: 110, x2: 170, rise: 42 }];
const there = (stage, id, x) => ({ ledge: id ? stage.ledge(id) : FLOOR, dx: x * stage.s, rest: 'stand' });
const moves = {
  windmill: (g, stage) => travelTo(there(stage, 'w', 30), g, 'windmill'),
  walk: (g, stage) => travelTo(there(stage, null, 100), g, 'walk'),
  vigil: (g, stage) => { const from = stage.now(); return sleep(g, () => stage.now() - from > 7000, { bed: false }); },
  lanceround: async g => { const pest = spawnPest(g, g.me.anchor, 'bug'); await pestAppears(g, pest); await ability('lanceround').attack(g, pest); assert.equal(pest.alive, false); },
};
for (const name of ['helmettest', 'smallgiant', 'dulcinea', 'bigbook']) moves[name] = g => ability(name).idle(g);
const kinds = () => [...props].map(o => o.kind);
// As he always is: the basin on his head, the lance in his hand, nothing of his lying about.
function asEver(me, when) {
  const { hatDrop, variant, grip, armR, armL, legs } = me.pose;
  assert.deepEqual([hatDrop || 0, variant, grip, armR, armL, legs], [0, null, null, 'side', 'side', 'stand'], when);
  assert.deepEqual([me.rot, me.bob, me.jump, me.moving], [0, 0, 0, false], when);
  assert.deepEqual(kinds(), [], when);
}

for (const [name, run] of Object.entries(moves)) test(`${name}: basin and lance are back, at the end and cut short at any moment`, async () => {
  const whole = async cut => {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: WINDOW, seed: 'quixote' }), me = stage.add(knight, 'floor', 60);
    try {
      const from = stage.now();
      stage.run(me, g => run(g, stage));
      if (cut) {
        await stage.play(cut);
        stage.run(me, async () => {});
        await stage.play(400);
        // (In the air he is the runtime's: it puts him down.)
        asEver(Object.assign(me, me.moving ? { moving: false, rot: 0, jump: 0 } : {}), `cut short after ${cut} ms`);
      } else {
        assert.ok(await stage.play(40000, () => !me.busy), 'it comes to an end');
        await stage.play(100);
        asEver(me, 'at the end');
      }
      assert.deepEqual(stage.errors, []);
      return stage.now() - from;
    } finally { stage.done(); }
  };
  const ms = await whole();
  for (let k = 1; k < 20; k++) await whole(Math.round(ms * k / 20));
});

test('another hat stays where it is, and the basin never shows beside it', async () => {
  for (const name of ['windmill', 'dulcinea', 'smallgiant', 'vigil']) for (const from of ['his choice', 'his skin']) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: WINDOW, seed: 'hat' }), me = stage.add(knight, 'floor', 60);
    try {
      if (from === 'his skin') me.look = { ...me.look, wear: { head: 'tophat' } };
      else me.outfit = { ...me.outfit, head: 'tophat' };
      stage.run(me, g => moves[name](g, stage));
      assert.ok(await stage.play(40000, () => {
        assert.ok(!me.pose.hatDrop, `${name}: the hat slips (${from})`);
        assert.ok(![...props].some(o => o.kind === 'basin' && !o.hidden), `${name}: a second one (${from})`);
        return !me.busy;
      }));
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('he gets the pest on either side, with room beyond it and without', async () => {
  for (const x of [60, 14, 186]) for (const kind of ['bug', 'glitch']) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 80, seed: `pest ${x}` }), me = stage.add(knight, 'floor', x);
    try {
      let pest;
      stage.run(me, async g => { pest = spawnPest(g, g.me.anchor, kind); await pestAppears(g, pest); await ability('lanceround').attack(g, pest); });
      assert.ok(await stage.play(15000, () => !me.busy));
      assert.deepEqual([pest.alive, stage.errors], [false, []]);
      assert.ok(me.x > 5 * stage.s && me.x < 195 * stage.s, 'he stays on the screen');
      asEver(me, `${kind} at ${x}`);
    } finally { stage.done(); }
  }
});

test('a giant takes room: on a small window there is none', () => {
  for (const [wide, fits] of [[40, false], [90, true]]) {
    const stage = makeStage({ s: 3, w: 200, h: 110, windows: [{ id: 'w', x1: 60, x2: 60 + wide, rise: 42 }] }), me = stage.add(knight, 'w', 60 + wide / 2);
    try { assert.equal(ability('smallgiant').room(me), fits, `${wide} wide`); } finally { stage.done(); }
  }
});

test('his lady hears it from in front of her, on either side, and he is off before she can ask', async () => {
  for (const dir of [-1, 1]) {
    const stage = makeStage({ s: 3, fps: 30, w: 240, h: 96, seed: 'lady' }), me = stage.add(knight, 'floor', 120), friend = stage.add(duck, 'floor', 120 + dir * 44);
    try {
      stage.run(me, moves.dulcinea);
      assert.ok(await stage.play(9000, () => me.pose.variant === 'kneel'), 'down on his knee');
      assert.equal(me.face, dir);
      const near = Math.abs(friend.x - me.x);
      assert.ok(await stage.play(12000, () => !me.busy && !friend.busy));
      assert.ok(Math.abs(friend.x - me.x) > near);
      asEver(me, 'at the end');
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});
