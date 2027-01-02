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

// A window can be moved, and the host can put somebody somewhere else, in the middle of a move.
const WINS = [{ id: 'a', x1: 30, x2: 190, rise: 40 }, { id: 'b', x1: 210, x2: 300, rise: 70 }];
const first = kind => [...props].find(o => o.kind === kind);
async function onWindow(move, look, { x = 100, others = [], play = g => ability(move).idle(g) } = {}) {
  const stage = makeStage({ s: 3, fps: 30, w: 320, h: 150, windows: WINS.map(q => ({ ...q })) }), me = stage.add(puss, 'a', x);
  const friends = others.map(([design, at]) => stage.add(design, 'a', at));
  // Until something is there, and then a while on.
  const until = async (cond, what) => assert.ok(await stage.play(30000, cond), what);
  const moves = (dx, dy) => { Object.assign(stage.wins[0], { x1: stage.wins[0].x1 + dx, x2: stage.wins[0].x2 + dx, rise: stage.wins[0].rise + dy }); };
  try { stage.run(me, play); await look({ stage, me, friends, until, moves }); assert.deepEqual(stage.errors, []); } finally { stage.done(); }
}

test('his boots and his hat stay beside him when the window moves while he polishes', async () => {
  await onWindow('bootshine', async ({ stage, me, until, moves }) => {
    const spare = () => { const b = first('puss-boots').boots[1]; return [b.x - me.x, b.y - me.y].map(Math.round); };
    await until(() => first('puss-held'), 'he holds one');
    const before = spare();
    moves(20, 15); await stage.play(300);
    assert.deepEqual(spare(), before, 'the other one, while he polishes');
    await until(() => first('puss-hat') && me.pose.eyes === 'closed', 'he lifts his hat');
    await stage.play(200);
    const hat = () => [first('puss-hat').x - me.x, first('puss-hat').y - me.y].map(Math.round), was = hat();
    moves(-25, -10); await stage.play(200);
    assert.deepEqual(hat(), was, 'the hat he has lifted');
    assert.deepEqual(spare(), before, 'and the other boot, still');
  });
});

test('his boots stay under him when the window moves as he jumps out of them to sleep', async () => {
  await onWindow('bootnap', async ({ stage, me, until, moves }) => {
    await until(() => first('puss-boots'), 'out of them');
    const at = () => first('puss-boots').boots.map(b => [b.x - me.x, b.y - me.y].map(Math.round)), before = at();
    moves(20, 10); await stage.play(70);
    assert.deepEqual(at(), before);
  }, { play: g => sleep(g, () => true, { minMs: 3000, bed: false }) });
});

test('the mouse sits where the ogre stood last, also when the window moves while he shakes', async () => {
  await onWindow('ogremouse', async ({ me, until, moves }) => {
    let last = null;
    await until(() => { const c = first('puss-ogre')?.c; return c?.pose.eyes === 'closed' && c.rot; }, 'he shakes');
    const { c } = first('puss-ogre'), before = c.x;
    moves(20, 12);
    await until(() => { if (first('puss-ogre')) last = [c.x, c.y].map(Math.round); return first('puss-mouse'); }, 'the mouse is there');
    const q = first('puss-mouse').at();
    assert.equal(Math.round(c.x - before), 60, 'the ogre went along');
    assert.deepEqual([q.x, q.y].map(Math.round), last);
    assert.equal(Math.round(q.y), Math.round(me.y));
  });
});

test('a friend put on another window while he bows gets no crown, and is free again at once', async () => {
  await onWindow('carabas', async ({ stage, me, friends: [friend], until }) => {
    await until(() => first('puss-hat'), 'he has his hat in his hand');
    assert.ok(me.metAt && !friend.idle, 'the friend is in it');
    stage.stand(friend, { ledge: stage.ledge('b'), dx: 40 * stage.s, rest: 'stand' });
    let crowns = 0, free = false;
    await stage.play(300, () => { crowns += count('worn'); });
    free = friend.idle;
    await stage.play(6000, () => { crowns += count('worn'); return !me.busy; });
    assert.deepEqual({ crowns, free }, { crowns: 0, free: true });
    assert.deepEqual([...crooked(me), ...crooked(friend), ...[...props].map(o => o.kind)], []);
  }, { others: [[bit, 130]] });
});

test('he goes on with neither ogre nor sign when he is put on another window', async () => {
  for (const [move, thing] of [['ogremouse', 'puss-ogre'], ['ogremouse', 'puss-mouse'], ['claimsit', 'puss-sign']]) await onWindow(move, async ({ stage, me, until }) => {
    await until(() => first(thing), thing);
    await stage.play(300);
    stage.stand(me, { ledge: stage.ledge('b'), dx: 40 * stage.s, rest: 'stand' });
    await stage.play(100);
    assert.deepEqual([...props].map(o => o.kind), [], `${thing} is gone`);
    await stage.play(300);
    assert.deepEqual(crooked(me), []);
  });
});

test('a hat chosen in the middle counts, and his own one goes', async () => {
  for (const move of ['carabas', 'bootshine']) await onWindow(move, async ({ stage, me, until }) => {
    await until(() => first('puss-hat'), 'his own one is off');
    me.outfit = { ...me.outfit, head: 'tophat' };
    await stage.play(70);
    assert.equal(count('puss-hat'), 0, move);
    // And back to his own: it's on his head.
    me.outfit = { ...me.outfit, head: 'none' };
    await stage.play(70);
    assert.equal(hats(me), 1, move);
    await until(() => !me.busy, 'done');
    assert.deepEqual([...crooked(me), ...[...props].map(o => o.kind)], []);
  });
});

test('a pest finds the bag, and the bag his belt, when the window moves meanwhile', async () => {
  for (const [name, when] of [['as it comes', (pest, bag) => bag && !bag.tied && Math.abs(pest.x - bag.at().x) > 20], ['as he takes it back', (pest, bag) => bag?.k > 0]]) {
    let pest;
    await onWindow('bagtrap', async ({ stage, me, until, moves }) => {
      await until(() => pest && when(pest, first('puss-bag')), name);
      moves(-20, 10);
      if (name === 'as it comes') {
        await until(() => pest.hit === 1, 'caught');
        assert.ok(Math.abs(pest.x - first('puss-bag').at().x) < 3 * stage.s, `${name}: ${pest.x - first('puss-bag').at().x}`);
      } else {
        let off = null;
        await stage.play(200, () => { const bag = first('puss-bag'); if (bag) off = [bag.k, bag.at().x - me.x]; });
        assert.ok(off && Math.abs(off[1]) <= 12 * stage.s * (1 - off[0]) + 2, `${name}: ${off}`);
      }
      await until(() => !me.busy, 'done');
      assert.equal(props.size, 0);
    }, { play: async g => { pest = spawnPest(g, g.me.anchor, 'bug'); await pestAppears(g, pest); await ability('bagtrap').attack(g, pest); } });
  }
});
