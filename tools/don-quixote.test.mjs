// The basin is on his head, in his hand, on the ground or on the tip of his lance, and slips over his eyes: part of that is a look
// and a number that stay as they are when a move is cut short. And the lance has to be back in his hand each time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, env, FLOOR } from './lib/pretend-stage.mjs';
import { live } from './lib/live.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const knight = read('don-quixote'), duck = read('duck');
await loadAbilities([knight, duck]);
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { attackOnce } = await import('../engine/fights.js');
const { airBeside, outline } = await import('../engine/bodies.js');
const { spanOf } = await import('../engine/companion.js');
const { along, fist, gripAngle } = await import('../engine/abilities/weapons.js');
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

// The basin is on his head or on the tip of his lance, and with a hat on it is nowhere.
test('a hat chosen in the night takes the place of the basin, and without it that is back', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'night' }), me = stage.add(knight, 'floor', 60);
  const wears = head => { me.outfit = { ...me.outfit, head }; }, basins = () => [...props].filter(o => o.kind === 'basin' && !o.hidden).length;
  try {
    let awake = false;
    stage.run(me, g => sleep(g, () => awake, { bed: false, minMs: 0 }));
    assert.ok(await stage.play(20000, () => me.sleeping), 'asleep');
    await stage.play(500);
    for (const round of [1, 2]) {
      assert.deepEqual([basins(), ['bare', 'snore'].includes(me.pose.variant)], [1, true], `on the lance, not on his head (${round})`);
      wears('tophat');
      await stage.play(100);
      assert.deepEqual([basins(), me.pose.variant], [0, null], `only the hat (${round})`);
      if (round === 2) break;
      wears('none');
      await stage.play(100);
    }
    // Awake again, he has nothing to take off the lance.
    awake = true;
    assert.ok(await stage.play(20000, () => { assert.equal(basins(), 0, 'waking up'); return !me.busy; }));
    wears('none');
    asEver(me, 'in the morning');
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

// How much air there is between two, as they are drawn (below 0: so far they are over each other).
const airOf = (a, b, now) => airBeside(...[a, b].sort((p, q) => p.x - q.x).map(o => outline(o, now)));
test('he never kneels inside the friend he speaks to, however narrow the window and whatever their sizes', async () => {
  let together = 0;
  // (The first: a window 100 pixels wide, he at 25 on it and the duck at 72.)
  for (const [wide, at, off] of [[25, 6.25, 11.75], [25, 18.75, -11.75], [34, 9, 15], [44, 22, 14], [60, 14, 30], [90, 20, 50]]) for (const [mine, its] of [[0, 0], [2, -2], [-2, 2]]) {
    const stage = makeStage({ s: 4, fps: 30, w: 200, h: 110, windows: [{ id: 'w', x1: 25, x2: 25 + wide, rise: 42 }], seed: 'narrow' }), me = stage.add(knight, 'w', 25 + at), friend = stage.add(duck, 'w', 25 + at + off);
    try {
      for (const [o, size] of [[me, mine], [friend, its]]) { o.size = size; stage.stand(o, o.anchor); }
      // (The lance he carries upright may be over somebody that close as they stand there.)
      let before = 0;
      await stage.play(3000, () => { before = Math.min(before, airOf(me, friend, stage.now())); });
      const says = `${wide} wide, he at ${at} and the duck ${off} from him, sizes ${mine} and ${its}`;
      let knelt = false;
      stage.run(me, moves.dulcinea);
      assert.ok(await stage.play(20000, () => {
        if (!/^kneel/.test(me.pose.variant ?? '')) return !me.busy && !friend.busy;
        if (!knelt && friend.busy) together++;
        knelt = true;
        const air = airOf(me, friend, stage.now());
        assert.ok(air >= -1, `${says}: ${-air} pixels over each other on his knee`);
        const held = [...props].find(o => o.kind === 'basin' && !o.hidden);
        assert.ok(Math.abs(me.x + held.x * me.s - friend.x) >= 5 * me.s + 6 * friend.s, `${says}: the basin in the duck`);
      }));
      assert.ok(knelt, says);
      await stage.play(300);
      const after = airOf(me, friend, stage.now());
      assert.ok(after >= before, `${says}: ${-after} pixels over each other at the end, ${-before} before`);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
  assert.ok(together >= 3, `with the duck ${together} times`);
});

// From the fist to the middle of its last square: whether the lance is on the other one, as both are drawn.
function lies(me, foe, now) {
  const { rows } = outline(foe, now), from = fist(me), a = gripAngle(me);
  for (let n = 0; n <= 16; n += 0.25) {
    const p = along(me, from, a, n), row = rows.get(Math.floor(p.y / env.S));
    if (row && p.x >= row[0] - 1 && p.x <= row[1] + 1) return true;
  }
  return false;
}
// That attack from where he stands: so far from the other (screen pixels, middle to middle, or a function that says it). Returns how often it landed.
async function strikes(who, [mine, its], far, dir) {
  const world = await live(['don-quixote', who], { size: 4, seed: 'lance' });
  try {
    const me = world.me('don-quixote'), foe = world.me(who);
    await world.play(1500);
    Object.assign(me, { size: mine }); Object.assign(foe, { size: its });
    world.place('don-quixote', 'floor', 800); world.place(who, 'floor', 800);
    const off = typeof far === 'function' ? far(me, foe) : far;
    world.place(who, 'floor', 800 + dir * off);
    await world.play(100);
    let hits = null, over = false, on = null;
    // (`began`: he begins it right there, without a run up to the other first.)
    world.runtime.commands.runPair(me, foe, async (g, gF) => { try { hits = await attackOnce(g, gF, { began: () => {} }); } finally { over = true; } });
    await world.until(() => { if (foe.tint) on ??= lies(me, foe, world.now); return over; }, 9000);
    assert.deepEqual(world.errors, []);
    if (hits) assert.ok(on, `${who}, sizes ${mine} and ${its}, ${off} apart, toward ${dir}: a hit with air between the lance and the other one`);
    return hits;
  } finally { await world.close(); }
}
const wideOf = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
test('in a duel the lance is on the other one when it lands, whatever their sizes', async () => {
  for (const dir of [1, -1]) {
    await strikes('bit', [-2, 2], 90, dir);
    // (The capybara is low: a large lance passes over it.)
    for (const who of ['bit', 'capybara']) for (const sizes of [[0, 0], [-2, 2], [2, -2], [-2, -2], [2, 2]]) {
      await strikes(who, sizes, (me, foe) => wideOf(me) + wideOf(foe) + 11 * env.S, dir);      // (as far off as a blow of anybody's lands)
      assert.equal(await strikes(who, sizes, (me, foe) => wideOf(me) + wideOf(foe) + 3 * env.S, dir), 1, `${who}, sizes ${sizes}, right in front of him, toward ${dir}`);
    }
  }
});
