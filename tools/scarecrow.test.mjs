// He loses his straw and gets it back, is put together the wrong way round, hangs on a pole and has birds on him: all of that has to be
// as it was when a move is cut short, and what lies or stands beside him goes where he goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, hooks, env, FLOOR } from './lib/pretend-stage.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { live } from './lib/live.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const straw = read('scarecrow'), man = read('tin-man'), spider = read('spider'), whale = read('docker');
await loadAbilities([straw, man, spider, whale]);
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { stuffed } = await import('../engine/abilities/toomuchstraw.js');
const { OUTFITS } = await import('../engine/outfits.js');
const WINDOW = [{ id: 'w', x1: 110, x2: 170, rise: 42 }];
const there = (stage, id, x) => ({ ledge: id ? stage.ledge(id) : FLOOR, dx: x * stage.s, rest: 'stand' });
const moves = {
  walk: (g, stage) => travelTo(there(stage, null, 130), g, 'walk'),
  birdlift: (g, stage) => travelTo(there(stage, 'w', 30), g, 'birdlift'),
  sleep: (g, stage) => { const from = stage.now(); return sleep(g, () => stage.now() - from > 9000, { bed: false }); },
  haystack: async g => { const pest = spawnPest(g, g.me.anchor, 'bug'); await pestAppears(g, pest); await ability('haystack').attack(g, pest); assert.equal(pest.alive, false); },
};
for (const name of straw.moves.idle) moves[name] = g => ability(name).idle(g);
const kinds = () => [...props].map(o => o.kind), thing = kind => [...props].find(o => o.kind === kind);
// As he always is.
function asEver(me, when) {
  const { variant, armR, armL, legs, nod, legTurns, armsFront } = me.pose, { bw, bh, leg } = me.shapes.normal;
  assert.deepEqual([variant, armR, armL, legs, nod || 0, legTurns || null, !!armsFront, !!me.think], [null, 'side', 'side', 'stand', 0, null, false, false], when);
  assert.deepEqual([me.rot, me.bob, me.jump, me.moving, me.napGear || null], [0, 0, 0, false, null], when);
  assert.deepEqual([me.target.bw, me.target.bh, me.target.leg], [bw, bh, leg], `${when}: as tall as ever`);
  assert.deepEqual(kinds(), [], when);
}

for (const [name, run] of Object.entries(moves)) test(`${name}: nothing of it stays, at the end and cut short at any moment`, async () => {
  const whole = async cut => {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: WINDOW, seed: 'straw' }), me = stage.add(straw, 'floor', 60);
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

test('chewing on a straw takes between 7 and 14 seconds, and he stays where he is', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'straw' }), me = stage.add(straw, 'floor', 60), from = stage.now(), { x } = me;
  try {
    stage.run(me, g => ability('chewsstraw').idle(g));
    await stage.play(30000, () => { assert.equal(me.x, x); return !me.busy; });
    const s = (stage.now() - from) / 1000;
    assert.ok(s > 7 && s < 14, `${s} seconds`);
  } finally { stage.done(); }
});

// ---------- where things are ----------
// Where that is drawn now: the box around it.
function boxOf(o, now) {
  const before = env.ctx, canvas = new BoundsCanvas();
  try { env.ctx = canvas.getContext('2d'); o.draw?.(now); o.drawFront?.(now); const [l, t, r, b] = env.ctx.bounds; return l < r ? { l, t, r, b } : null; } finally { env.ctx = before; }
}

test('the haystack, the pole, the birds on him and the light over his hat go along when the window moves', async () => {
  const what = { haystack: 'haystack', sleep: 'pole', birdscare: 'bird', brightidea: 'bulb', chewsstraw: 'straw', toomuchstraw: 'haystack' };
  for (const [name, kind] of Object.entries(what)) {
    const places = async (by, after) => {
      const stage = makeStage({ s: 3, fps: 30, w: 400, h: 140, windows: [{ id: 'w', x1: 60, x2: 160, rise: 40 }], seed: 'straw' }), me = stage.add(straw, 'w', 90), seen = [], from = stage.now();
      try {
        stage.run(me, g => moves[name](g, stage));
        await stage.play(30000, () => {
          const ms = Math.round(stage.now() - from), o = thing(kind), q = o && boxOf(o, stage.now());
          if (by && ms >= after && stage.wins[0].x1 === 60) { stage.wins[0].x1 += by / 3; stage.wins[0].x2 += by / 3; }
          if (q) seen.push([ms, ...[q.l - me.x, q.t - me.y, q.r - me.x, q.b - me.y].map(Math.round)].join());
          return !me.busy;
        });
        assert.deepEqual(stage.errors, []);
        assert.equal(me.busy, false, name);
      } finally { stage.done(); }
      return { seen, ms: stage.now() - from };
    };
    const { seen: still, ms } = await places(0);
    assert.ok(still.length > 5, `${name}: ${kind} is seen`);
    for (const by of [220, 50]) for (const part of [0.35, 0.5, 0.65]) {
      // (One frame is drawn from where the window was.)
      const moved = new Set((await places(by, Math.round(ms * part))).seen), off = still.filter(one => !moved.has(one));
      assert.ok(off.length <= 2, `${name}, moved by ${by} after ${Math.round(ms * part)} ms: ${off.length} of ${still.length} elsewhere, ${off.slice(0, 4)}`);
    }
  }
});

test('the straw lies only where there is something to lie on', async () => {
  // (The pest sits at the very end of his window.)
  const stage = makeStage({ s: 3, fps: 30, w: 400, h: 140, windows: [{ id: 'w', x1: 60, x2: 160, rise: 40 }], seed: 'straw' }), me = stage.add(straw, 'w', 110), ends = [];
  try {
    stage.run(me, async g => { const pest = spawnPest(g, me.anchor, 'bug'); await pestAppears(g, pest); pest.dx = 100 * 3; await ability('haystack').attack(g, pest); });
    await stage.play(30000, () => { const o = thing('haystack'), q = o && boxOf(o, stage.now()); if (q) ends.push(Math.round(q.r)); return !me.busy; });
    assert.deepEqual(stage.errors, []);
    assert.ok(ends.length > 20);
    assert.equal(Math.max(...ends), 160 * 3, 'as far as the window goes, and no further');
  } finally { stage.done(); }
});

test('the birds hold him by the top of whatever hat he has on', async () => {
  for (const head of Object.keys(OUTFITS.head)) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 140, windows: WINDOW, seed: 'straw' }), me = stage.add(straw, 'floor', 60);
    me.outfit = { ...me.outfit, head };
    try {
      let seen = 0;
      stage.run(me, g => moves.birdlift(g, stage));
      await stage.play(20000, () => {
        const o = thing('flock');
        if (o?.phase === 'holds' && Math.abs(me.rot) < 0.02) { seen++; const top = Math.min(...me.rig.px.map(q => q[1])), q = boxOf(o, stage.now()); assert.ok(q.t < me.y - me.jump + (top + 1) * me.s, `${head}: the upper one is at ${q.t}, the hat at ${me.y - me.jump + top * me.s}`); }
        return !me.busy;
      });
      assert.ok(seen > 2, head);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('with another hat on he is never put together the wrong way round, as his own would have to be on his feet', async () => {
  for (const [head, most] of [['none', 1], ['crown', 0]]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: WINDOW, seed: 'straw' }), me = stage.add(straw, 'floor', 60), looks = new Set();
    me.outfit = { ...me.outfit, head };
    try {
      stage.run(me, g => moves.birdlift(g, stage));
      await stage.play(20000, () => { looks.add(me.pose.variant); return !me.busy; });
      assert.ok(looks.has('heap'));
      assert.equal(looks.has('mixed'), most === 1, head);
    } finally { stage.done(); }
  }
});

// ---------- with somebody else ----------
test('the friend who stuffs him is let go of when somebody picks him or that friend up, and no rust stays', async () => {
  for (const design of [man, spider]) for (const taken of ['him', 'the friend']) for (const ms of [1500, 3000, 4500, 6000, 7500, 9000]) {
    const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'straw' }), me = stage.add(straw, 'floor', 60), friend = stage.add(design, 'floor', 92), when = `${design.id}, ${taken}, after ${ms} ms`;
    try {
      assert.ok(hooks.playWith(me, [friend], stuffed));
      await stage.play(ms);
      stage.pickUp(taken === 'him' ? me : friend);
      await stage.play(500);
      const left = taken === 'him' ? friend : me;
      assert.deepEqual([left.pose.eyes, left.bob, friend.pose.swap || null], ['center', 0, null], when);
      assert.deepEqual(kinds(), [], when);
      if (left === me) asEver(me, when);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('the Tin Woodman is dry and without rust at the end, and where there is no room for two he does it by himself', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'straw' }), me = stage.add(straw, 'floor', 60), friend = stage.add(man, 'floor', 92), rusts = [];
  try {
    assert.ok(hooks.playWith(me, [friend], stuffed));
    await stage.play(30000, () => { const n = Object.keys(friend.pose.swap || {}).length; if (n !== rusts.at(-1)) rusts.push(n); return !me.busy; });
    assert.deepEqual([rusts[0], Math.max(...rusts), rusts.at(-1)], [1, 3, 0], `${rusts}`);
    asEver(me, 'at the end');
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
  const narrow = makeStage({ s: 3, fps: 30, w: 200, h: 110, windows: [{ id: 'w', x1: 100, x2: 126, rise: 30 }], seed: 'straw' }), he = narrow.add(straw, 'w', 109), other = narrow.add(whale, 'w', 117);
  try {
    const { x } = he;
    assert.ok(hooks.playWith(he, [other], stuffed));
    await narrow.play(30000, () => { assert.equal(Math.round(he.x), Math.round(x)); return !he.busy; });
    asEver(he, 'alone');
    assert.deepEqual(narrow.errors, []);
  } finally { narrow.done(); }
});

test('the two let go of each other as soon as there is no room for both', async () => {
  const changes = {
    'the friend is put right beside him': ({ world, me }) => world.place('tin-man', 'src', me.x + 5),
    'the friend has grown': ({ friend }) => Object.assign(friend, { size: 5, s: 8 }),
    'he has grown': ({ me }) => Object.assign(me, { size: 5, s: 8 }),
  };
  const moments = { 'with straw in his hand': () => thing('handful') && thing('haystack').high === 0, 'while he is stuffed': friend => friend.bob && thing('haystack') };
  for (const [what, change] of Object.entries(changes)) for (const [when, now] of Object.entries(moments)) {
    const world = await live(['scarecrow', 'tin-man'], { size: 3, surfaces: [{ id: 'src', kind: 'edge', x1: 150, x2: 650, y: 500 }] });
    try {
      const me = world.me('scarecrow'), friend = world.me('tin-man');
      world.place('scarecrow', 'src', 350); world.place('tin-man', 'src', 560);
      await world.play(400);
      world.runtime.commands.run(me, async () => { assert.ok(hooks.playWith(me, [friend], stuffed)); });
      await world.until(() => now(friend), 16000);
      change({ world, me, friend });
      await world.play(240);
      assert.deepEqual([kinds(), me.idle, friend.idle, friend.bob, friend.pose.eyes, friend.pose.swap || null, me.pose.variant], [[], true, true, 0, 'center', null, null], `${what}, ${when}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// ---------- in a duel ----------
// The straw in a duel. after(stage, other): what happens once it is in the air.
async function buried({ sizes: [mine, its] = [3, 3], other = whale, fate = 'hit', after = () => {} } = {}) {
  const { attackOnce } = await import('../engine/fights.js');
  const stage = makeStage({ s: 3, w: 460, h: 180, fps: 60, seed: 'duel' }), me = stage.add(straw, 'floor', 80), foe = stage.add(other, 'floor', 230), said = { blow: null };
  Object.assign(me, { s: mine, size: mine - 3 }); Object.assign(foe, { s: its, size: its - 3 });
  try {
    let hits, flew = false;
    hooks.playWith(me, [foe], async ([g, gF]) => {
      hits = await attackOnce(g, gF, { move: 'haystack', fate, way: fate === 'out' ? 'back' : null, began({ S }) {
        const alive = Object.getOwnPropertyDescriptor(S, 'alive');
        Object.defineProperty(S, 'alive', { ...alive, set(v) {
          const o = thing('haystack');
          if (!v) said.blow = { heap: o && boxOf(o, stage.now()), foe: { ...foe.bbox } };
          alive.set.call(S, v);
        } });
      } });
    });
    await stage.play(12000, () => {
      if (!flew && thing('strawstream')) { flew = true; after(stage, foe, me); }
      return hits !== undefined || stage.errors.length > 0;
    });
    assert.deepEqual(stage.errors, []);
    return { hits, ...said, ground: stage.ledge('floor').geom().y };
  } finally { stage.done(); }
}
const meet = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const goesAside = by => (stage, foe) => stage.stand(foe, { ledge: FLOOR, dx: foe.anchor.dx + by, rest: 'stand' });

test('the haystack hits in a duel where it lies over the other one, and lies on the ground in any case', async () => {
  for (const sizes of [[3, 3], [2, 8], [8, 2]]) assert.equal((await buried({ sizes })).hits, 1, `who stands there is hit, ${sizes}`);
  assert.equal((await buried({ after: goesAside(130) })).hits, 0, 'who has gone 130 pixels away is not');
  assert.equal((await buried({ fate: 'out' })).hits, 0, 'nor who jumps back');
  // However far somebody has gone meanwhile, and however large: it only hits whom it touches.
  for (const sizes of [[3, 3], [2, 7], [6, 2]]) for (const by of [-400, -200, -90, -45, -24, -9, 9, 24, 45, 90, 200]) {
    const { hits, blow, ground } = await buried({ sizes, other: spider, after: goesAside(by) }), when = `${by} pixels aside, ${sizes}: ${JSON.stringify(blow)}`;
    assert.ok(blow.heap && Math.abs(blow.heap.b - ground) <= 2, when);
    if (hits) assert.ok(meet(blow.heap, blow.foe), when);
    else assert.ok(Math.abs(by) >= 24, `${when}: that near it is still hit`);
  }
});

test('asleep on his pole nothing of it asks for a picture', async () => {
  const stage = makeStage({ s: 3, fps: 30, w: 200, h: 110, seed: 'straw' }), me = stage.add(straw, 'floor', 60), from = stage.now();
  try {
    let slept = 0;
    stage.run(me, g => sleep(g, () => stage.now() - from > 20000, { bed: false }));
    await stage.play(40000, () => {
      if (me.sleeping && stage.now() - from > 9000 && stage.now() - from < 19000) { slept++; assert.deepEqual([...props].map(o => o.redraw), ['still', 'still'], kinds().join()); }
      return !me.busy;
    });
    assert.ok(slept > 100, `${slept}`);
    asEver(me, 'in the morning');
  } finally { stage.done(); }
});
