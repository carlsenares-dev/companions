// The axe is in his hand, over his shoulder or on the ground beside him, the funnel on his head, in the air or upside down, and the rust
// and the glow of his heart are letters drawn as others: all of that stays as it is when a move is cut short, unless the move sees to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, hooks, FLOOR } from './lib/pretend-stage.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const man = read('tin-man'), spider = read('spider'), whale = read('docker');
await loadAbilities([man, spider, whale]);
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { mended } = await import('../engine/abilities/silkheart.js');
const { RUSTED, rust, glow, GLOWS } = await import('../engine/abilities/tinparts.js');
const WINDOW = [{ id: 'w', x1: 110, x2: 170, rise: 42 }];
const there = (stage, id, x) => ({ ledge: id ? stage.ledge(id) : FLOOR, dx: x * stage.s, rest: 'stand' });
const moves = {
  walk: (g, stage) => travelTo(there(stage, null, 130), g, 'walk'),
  kindtree: (g, stage) => travelTo(there(stage, 'w', 30), g, 'kindtree'),
  sleep: (g, stage) => { const from = stage.now(); return sleep(g, () => stage.now() - from > 33000, { bed: false }); },
  funnelcatch: async g => { const pest = spawnPest(g, g.me.anchor, 'bug'); await pestAppears(g, pest); await ability('funnelcatch').attack(g, pest); assert.equal(pest.alive, false); },
};
for (const name of man.moves.idle) moves[name] = g => ability(name).idle(g);
// As he always is.
function asEver(me, when) {
  const { swap, patch, variant, grip, armR, armL, legs, nod, legTurns } = me.pose;
  assert.deepEqual([swap || null, patch || null, variant, grip, armR, armL, legs, nod || 0, legTurns || null], [null, null, null, null, 'side', 'side', 'stand', 0, null], when);
  assert.deepEqual([me.rot, me.bob, me.jump, me.moving, me.napGear || null], [0, 0, 0, false, null], when);
  assert.deepEqual([...props].map(o => o.kind), [], when);
}

for (const [name, run] of Object.entries(moves)) test(`${name}: nothing of it stays, at the end and cut short at any moment`, async () => {
  const whole = async cut => {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: WINDOW, seed: 'tin' }), me = stage.add(man, 'floor', 60);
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
        assert.ok(await stage.play(60000, () => !me.busy), 'it comes to an end');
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

test('every letter that rusts or glows has a color, in all his skins', () => {
  const me = { pose: {} }, { body, skins } = man, art = [...body.art, ...body.side.art].join('');
  for (const [set, most] of [[rust, RUSTED], [glow, GLOWS]]) for (let n = 1; n <= most; n++) {
    set(me, n);
    for (const [from, to] of Object.entries(me.pose.swap)) {
      assert.ok(art.includes(from), `${from} is in his drawing`);
      assert.ok(body.palette[to], `${to} has a color`);
    }
    // (One that looks the same before and after shows nothing.)
    for (const [id, { colors }] of [['plain', { colors: {} }], ...Object.entries(skins)]) {
      const of = letter => colors[letter] ?? body.palette[letter];
      assert.ok(Object.entries(me.pose.swap).some(([from, to]) => of(from) !== of(to)), `step ${n} shows in ${id}`);
    }
  }
});

test('he rusts while he sleeps, a step at a time, and is clean when he is up again', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'tin' }), me = stage.add(man, 'floor', 60), seen = [];
  try {
    const from = stage.now();
    stage.run(me, g => sleep(g, () => stage.now() - from > 40000, { bed: false }));
    await stage.play(70000, () => { const now = Object.keys(me.pose.swap || {}).length; if (now !== seen.at(-1)) seen.push(now); return !me.busy; });
    assert.ok(seen.indexOf(1) > 0 && seen.indexOf(3) > seen.indexOf(1) && Math.max(...seen) === 6, `${seen}`);
    assert.equal(seen.at(-1), 0);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('the friend who sews is let go of when somebody picks him or that friend up', async () => {
  for (const taken of ['him', 'the friend']) for (const ms of [1500, 3500, 5000, 8000]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'tin' }), me = stage.add(man, 'floor', 60), friend = stage.add(spider, 'floor', 90);
    try {
      assert.ok(hooks.playWith(me, [friend], mended));
      await stage.play(ms);
      stage.pickUp(taken === 'him' ? me : friend);
      await stage.play(500);
      const left = taken === 'him' ? friend : me;
      assert.equal(left.pose.eyes, 'center', `${taken}, after ${ms} ms`);
      assert.equal(left.bob, 0);
      assert.deepEqual([...props].map(o => o.kind), [], `${taken}, after ${ms} ms`);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('where there is no room for two he sews it himself, and stays where he is', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: [{ id: 'w', x1: 100, x2: 126, rise: 30 }], seed: 'tin' }), me = stage.add(man, 'w', 109), friend = stage.add(whale, 'w', 117);
  try {
    const x = me.x;
    assert.ok(hooks.playWith(me, [friend], mended));
    await stage.play(30000, () => { assert.equal(Math.round(me.x), Math.round(x)); return !me.busy; });
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('the funnel over a pest and the tree that bows go along when the window moves', async () => {
  const where = { funnelcatch: o => o.kind === 'funnel' && !o.hidden && (o.at?.() ?? null), kindtree: o => o.kind === 'tree' && o.grown > 0.9 && !o.holds && o.crown };
  for (const [name, at] of Object.entries(where)) {
    const places = async move => {
      const stage = makeStage({ s: 3, fps: 30, w: 400, h: 140, windows: [{ id: 'w', x1: 60, x2: 160, rise: 40 }], seed: 'tin' }), me = stage.add(man, 'w', 90), seen = [], from = stage.now();
      try {
        stage.run(me, g => (name === 'kindtree' ? travelTo(there(stage, null, 260), g, 'kindtree') : moves[name](g, stage)));
        await stage.play(20000, () => {
          const ms = Math.round(stage.now() - from), q = [...props].map(at).find(Boolean);
          if (move && ms >= move && stage.wins[0].x1 === 60) { stage.wins[0].x1 += 70; stage.wins[0].x2 += 70; }
          if (q && me.y === stage.ledge('w').geom().y) seen.push([ms, Math.round(q.x - me.x), Math.round(q.y - me.y)].join());
          return !me.busy;
        });
        assert.deepEqual(stage.errors, []);
        assert.equal(me.busy, false, name);
      } finally { stage.done(); }
      return seen;
    };
    const still = await places(0);
    assert.ok(still.length > 5, name);
    for (const move of name === 'kindtree' ? [1000, 2500] : [3000, 3500, 4000, 4700]) {
      // (One frame is drawn from where the window was.)
      const moved = new Set(await places(move)), off = still.filter(one => !moved.has(one));
      assert.ok(off.length <= 2, `${name}, moved after ${move} ms: ${off.length} of ${still.length} elsewhere, ${off.slice(0, 4)}`);
    }
  }
});
